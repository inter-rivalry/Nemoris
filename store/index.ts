import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-120b";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function extractJSON(content: string) {
  const cleaned = content.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("AI returned invalid JSON.");
  }
}

function safeLabel(value: unknown, fallback: string, max = 60) {
  const cleaned = String(value ?? fallback).replace(/[<>]/g, "").trim().slice(0, max);
  return cleaned || fallback;
}

async function getUserId(req: Request, admin: ReturnType<typeof createClient>) {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

async function recordUsage(
  admin: ReturnType<typeof createClient>,
  userId: string | null,
  category: string,
  status: "success" | "error",
  durationMs: number,
) {
  if (!userId) return;
  const { error } = await admin.from("ir_ai_usage_events").insert({
    user_id: userId,
    feature: "shopping_assistant",
    category: safeLabel(category, "any", 40).toLowerCase(),
    status,
    duration_ms: Math.max(0, Math.min(300000, Math.round(durationMs))),
  });
  if (error) console.error("IR AI analytics write failed:", error.message);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed." }, 405);

  const startedAt = Date.now();
  let userId: string | null = null;
  let categoryForLog = "any";
  let adminClient: ReturnType<typeof createClient> | null = null;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const groqApiKey = Deno.env.get("GROQ_API_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Missing Supabase server configuration for IR AI.");
      return jsonResponse({ success: false, error: "AI configuration is incomplete. Please contact support." }, 500);
    }
    adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    userId = await getUserId(req, adminClient);
    if (!userId) return jsonResponse({ success: false, error: "Please sign in to use IR AI." }, 401);

    if (!groqApiKey) {
      console.error("Missing GROQ_API_KEY secret.");
      return jsonResponse({ success: false, error: "AI configuration is incomplete. Please contact support." }, 500);
    }

    const body = await req.json();
    const brief = body.brief ?? body;
    const requirements = String(brief.requirements ?? brief.need ?? "").trim();
    categoryForLog = safeLabel(brief.category, "any", 40);
    const maxBudget = brief.max_budget ?? null;
    const stores = Array.isArray(brief.stores) ? brief.stores.slice(0, 10) : [];
    const priority = safeLabel(brief.priority, "Best overall match", 40);

    if (!requirements) {
      return jsonResponse({ success: false, error: "Please describe what you are looking for." }, 400);
    }
    if (requirements.length > 1200) {
      return jsonResponse({ success: false, error: "Your request is too long. Please shorten it and try again." }, 400);
    }

    const shoppingBrief = {
      requirements,
      category: categoryForLog,
      max_budget: maxBudget,
      preferred_stores: stores,
      priority,
    };

    const systemPrompt = `
You are IR AI, the intelligent shopping assistant inside INTER RIVALRY.
Your job is to understand shopping requirements and recommend suitable products.

IMPORTANT RULES:
1. Understand the user's needs before recommending products.
2. Respect the user's maximum budget.
3. Consider the preferred stores if provided.
4. Explain why each product matches the user's requirements.
5. Recommend realistic products and avoid inventing specifications.
6. Do not pretend that you checked live inventory or current prices.
7. Do not invent product URLs, affiliate links, or image URLs.
8. If a product URL or image URL is not verified, return null.
9. Give useful search queries that users can use to find the products.
10. Clearly mention when prices are estimates.
11. Respect the requested category and colour. Do not repeatedly recommend the same product type or brand within one response.
12. Consider a broad range of categories, including electronics, accessories, home and living, beauty, sports and fitness, books, furniture, lighting, kitchen, gifts and stationery when relevant. Do not force fashion recommendations when another category is requested.

Return ONLY valid JSON in this exact structure:
{
  "analysis": "A short explanation of the user's requirements and shopping priorities.",
  "products": [
    {
      "name": "Product name",
      "brand": "Brand name or Unknown",
      "category": "Product category",
      "price": null,
      "estimated_price_range": "Estimated price range or Unknown",
      "currency": "INR",
      "store": "Suggested store",
      "description": "Short product description",
      "match_reason": "Why this product matches the user's needs",
      "search_query": "Useful product search phrase",
      "product_url": null,
      "image_url": null,
      "affiliate_url": null
    }
  ]
}
Recommend up to 5 products. If information is insufficient, explain what is missing in the analysis.
`;

    const groqResponse = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${groqApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(shoppingBrief) },
        ],
        temperature: 0.4,
        max_completion_tokens: 2500,
        response_format: { type: "json_object" },
      }),
    });

    if (!groqResponse.ok) {
      const errorText = await groqResponse.text();
      console.error("Groq API error:", groqResponse.status, errorText);
      await recordUsage(adminClient, userId, categoryForLog, "error", Date.now() - startedAt);
      return jsonResponse({
        success: false,
        error: "The AI service could not complete your request.",
        details: `Groq returned status ${groqResponse.status}.`,
      }, 502);
    }

    const groqData = await groqResponse.json();
    const content = groqData.choices?.[0]?.message?.content;
    if (!content) throw new Error("Groq returned an empty response.");

    const result = extractJSON(content);
    const products = Array.isArray(result.products) ? result.products : [];

    await recordUsage(adminClient, userId, categoryForLog, "success", Date.now() - startedAt);
    return jsonResponse({
      success: true,
      analysis: result.analysis ?? "",
      products,
      recommendations: products,
    });
  } catch (error) {
    console.error("IR AI function error:", error);
    if (adminClient && userId) {
      await recordUsage(adminClient, userId, categoryForLog, "error", Date.now() - startedAt);
    }
    return jsonResponse({
      success: false,
      error: "Something went wrong while processing your request.",
    }, 500);
  }
});
