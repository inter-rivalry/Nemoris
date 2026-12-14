import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-120b";
const HISTORY_DAYS = 30;
const HISTORY_LIMIT = 60;
const TARGET_PRODUCTS = 5;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Product = Record<string, unknown>;
type HistoryRow = {
  product_name: string;
  brand: string;
  category: string;
  product_type: string;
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

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function getProductName(product: Product): string {
  return safeLabel(product.name ?? product.title ?? product.product_name, "Unnamed suggestion", 120);
}

function getBrand(product: Product): string {
  return safeLabel(product.brand, "Unknown", 60);
}

function getCategory(product: Product, fallback: string): string {
  return safeLabel(product.category, fallback || "General", 60);
}

function getProductType(product: Product): string {
  return safeLabel(
    product.product_type ?? product.subcategory ?? product.category,
    "General",
    60,
  );
}

function productKey(product: Product): string {
  return normalizeText(`${getBrand(product)} ${getProductName(product)}`).slice(0, 180);
}

function tokenSimilarity(a: string, b: string): number {
  const aTokens = new Set(normalizeText(a).split(" ").filter((x) => x.length > 1));
  const bTokens = new Set(normalizeText(b).split(" ").filter((x) => x.length > 1));
  if (!aTokens.size || !bTokens.size) return 0;
  let intersection = 0;
  for (const token of aTokens) if (bTokens.has(token)) intersection++;
  return intersection / (aTokens.size + bTokens.size - intersection);
}

function isDuplicate(candidate: Product, previous: Product | HistoryRow): boolean {
  const candidateName = getProductName(candidate);
  const previousName = getProductName(previous as Product);
  const candidateBrand = normalizeText(getBrand(candidate));
  const previousBrand = normalizeText(getBrand(previous as Product));

  if (productKey(candidate) === productKey(previous as Product)) return true;

  const nameSimilarity = tokenSimilarity(candidateName, previousName);
  if (nameSimilarity >= 0.72) return true;

  const sameKnownBrand =
    candidateBrand !== "unknown" &&
    previousBrand !== "unknown" &&
    candidateBrand === previousBrand;

  return sameKnownBrand && nameSimilarity >= 0.48;
}

function uniqueProducts(products: Product[], exclusions: Array<Product | HistoryRow>): Product[] {
  const accepted: Product[] = [];
  const seen: Array<Product | HistoryRow> = [...exclusions];

  for (const product of products) {
    if (!product || typeof product !== "object") continue;
    if (seen.some((old) => isDuplicate(product, old))) continue;
    accepted.push(product);
    seen.push(product);
    if (accepted.length >= TARGET_PRODUCTS) break;
  }
  return accepted;
}

async function getUserId(req: Request, admin: ReturnType<typeof createClient>) {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

async function loadRecentRecommendations(
  admin: ReturnType<typeof createClient>,
  userId: string,
): Promise<{ items: HistoryRow[]; enabled: boolean }> {
  const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from("ir_ai_recommendation_history")
    .select("product_name, brand, category, product_type")
    .eq("user_id", userId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (error) {
    console.error("IR AI recommendation history is unavailable. Run the history SQL migration:", error.message);
    return { items: [], enabled: false };
  }
  return { items: (data ?? []) as HistoryRow[], enabled: true };
}

async function saveRecommendations(
  admin: ReturnType<typeof createClient>,
  userId: string,
  products: Product[],
  fallbackCategory: string,
) {
  if (!products.length) return;
  const rows = products.map((product) => ({
    user_id: userId,
    product_key: productKey(product),
    product_name: getProductName(product),
    brand: getBrand(product),
    category: getCategory(product, fallbackCategory),
    product_type: getProductType(product),
    created_at: new Date().toISOString(),
  }));

  const { error } = await admin
    .from("ir_ai_recommendation_history")
    .upsert(rows, { onConflict: "user_id,product_key" });

  if (error) {
    console.error("IR AI recommendation history save failed:", error.message);
  }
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

async function askGroq(
  apiKey: string,
  systemPrompt: string,
  userPayload: Record<string, unknown>,
  retryInstruction?: string,
) {
  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: JSON.stringify(userPayload) },
  ];
  if (retryInstruction) {
    messages.push({ role: "assistant", content: "I will avoid the repeated ideas and provide genuinely different alternatives." });
    messages.push({ role: "user", content: retryInstruction });
  }

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature: 0.78,
      top_p: 0.92,
      max_completion_tokens: 3000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Groq API error:", response.status, errorText);
    throw new Error(`Groq returned status ${response.status}.`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Groq returned an empty response.");
  return extractJSON(content);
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

    const recent = await loadRecentRecommendations(adminClient, userId);
    const recentNames = recent.items.slice(0, 35).map((item) => ({
      name: item.product_name,
      brand: item.brand,
      category: item.category,
      product_type: item.product_type,
    }));

    const systemPrompt = `
You are IR AI, the intelligent shopping assistant inside INTER RIVALRY.
Your job is to understand the user's shopping needs and suggest useful, distinct product ideas.

CORE RULES:
1. Follow the user's requested category, use case, colour, style, budget and priorities. Never change the requested category just to create variety.
2. Return up to ${TARGET_PRODUCTS} distinct product ideas. Prefer five genuinely different ideas when the request allows it.
3. Each card must represent a meaningfully different product, model, or product type—not merely another colour, wording variation, bundle, or near-identical version.
4. Do not repeat the same product or close substitute from the user's recent recommendation history supplied in the request. Treat those as exclusions unless the user explicitly asks for that exact named product/model.
5. Do not recommend one brand for every card when credible alternatives exist. Vary brands and product types naturally, but do not invent brands.
6. If the user asks for a specific item type, stay within that type while varying models/features. Do not drift into unrelated categories.
7. Respect the maximum budget. If a realistic match is not possible, say so instead of inventing prices or specifications.
8. Recommend plausible products. Do not claim live stock, current prices, testing, or availability.
9. Do not invent product URLs, affiliate links, seller links, or image URLs. Return null for unverified URLs.
10. Provide a useful search_query for each idea. Prices must be null unless verified; any estimated range must be clearly labelled as an estimate.
11. Do not force fashion recommendations. Products may come from electronics, accessories, home and living, beauty, sports and fitness, books, furniture, lighting, kitchen, gifts, stationery and other relevant categories.

Return ONLY valid JSON in this structure:
{
  "analysis": "Short explanation of the user's requirements and selection logic.",
  "products": [
    {
      "name": "Distinct product or model name",
      "brand": "Brand name or Unknown",
      "category": "Category",
      "product_type": "Specific product type",
      "price": null,
      "estimated_price_range": "Estimated range or Unknown",
      "currency": "INR",
      "store": "Suggested store or Unknown",
      "description": "Short description",
      "match_reason": "Why it fits",
      "search_query": "Useful product search phrase",
      "product_url": null,
      "image_url": null,
      "affiliate_url": null
    }
  ]
}
`;

    const initialPayload = {
      shopping_request: shoppingBrief,
      recent_recommendations_to_avoid: recentNames,
      instruction: "Generate a fresh set of distinct recommendations. Do not repeat the recent products unless the user explicitly requests one.",
    };

    const firstResult = await askGroq(groqApiKey, systemPrompt, initialPayload);
    const firstProducts = Array.isArray(firstResult.products) ? firstResult.products as Product[] : [];
    let finalProducts = uniqueProducts(firstProducts, recent.items);

    // If recent-history filtering removes too many suggestions, ask once for replacements.
    if (finalProducts.length < 3) {
      const alreadySuggested = [...recentNames, ...firstProducts.slice(0, TARGET_PRODUCTS).map((p) => ({
        name: getProductName(p),
        brand: getBrand(p),
        category: getCategory(p, categoryForLog),
        product_type: getProductType(p),
      }))];

      const retryResult = await askGroq(
        groqApiKey,
        systemPrompt,
        {
          shopping_request: shoppingBrief,
          recent_recommendations_to_avoid: recentNames,
          products_already_returned_in_this_search: firstProducts.map((p) => ({
            name: getProductName(p),
            brand: getBrand(p),
            product_type: getProductType(p),
          })),
          instruction: "The first attempt repeated previous recommendations. Return genuinely different alternatives that still match the exact shopping request.",
        },
        `Replace repeated ideas with different products. Do not return any of these names or close substitutes: ${alreadySuggested.map((p) => `${p.brand} ${p.name}`).join("; ")}. Keep the user's category and requirements unchanged.`,
      );

      const retryProducts = Array.isArray(retryResult.products) ? retryResult.products as Product[] : [];
      const retryUnique = uniqueProducts(retryProducts, [...recent.items, ...firstProducts]);
      finalProducts = [...finalProducts, ...retryUnique].slice(0, TARGET_PRODUCTS);
    }

    // Save only final recommendations, not the user's free-text shopping request.
    await saveRecommendations(adminClient, userId, finalProducts, categoryForLog);
    await recordUsage(adminClient, userId, categoryForLog, "success", Date.now() - startedAt);

    const analysis = String(finalProducts.length ? (firstResult.analysis ?? "") : (firstResult.analysis ?? ""))
      .slice(0, 1200);

    return jsonResponse({
      success: true,
      analysis,
      products: finalProducts,
      recommendations: finalProducts,
      recommendation_history_enabled: recent.enabled,
      recommendation_history_days: HISTORY_DAYS,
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
