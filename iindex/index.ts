import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ success: false, error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) {
      console.error("IR AI Admin is missing Supabase server configuration.");
      return respond({ success: false, error: "Admin service is not configured." }, 500);
    }

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return respond({ success: false, error: "Sign in is required." }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Verify the actual JWT with Supabase. Never trust a user_id supplied by the browser.
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return respond({ success: false, error: "Your session is invalid. Please sign in again." }, 401);

    const { data: owner, error: ownerError } = await admin
      .from("ir_ai_owners")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (ownerError) {
      console.error("IR AI owner lookup failed:", ownerError.message);
      return respond({ success: false, error: "Admin authorization is not configured yet." }, 503);
    }
    if (!owner) return respond({ success: false, error: "You are not authorized to access IR AI Admin." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "overview");

    if (action === "check") return respond({ success: true, is_owner: true });
    if (action !== "overview") return respond({ success: false, error: "Unsupported admin action." }, 400);

    const now = new Date();
    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    // Fetch in pages so the project's API max-rows setting does not silently
    // truncate the dashboard to its first page.
    const rows: Array<{
      user_id: string;
      feature: string;
      category: string;
      status: string;
      duration_ms: number;
      created_at: string;
    }> = [];
    const pageSize = 1000;
    const hardLimit = 10000;
    for (let offset = 0; offset < hardLimit; offset += pageSize) {
      const { data: page, error: pageError } = await admin
        .from("ir_ai_usage_events")
        .select("user_id, feature, category, status, duration_ms, created_at")
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (pageError) {
        console.error("IR AI analytics query failed:", pageError.message);
        return respond({ success: false, error: "Could not read analytics. Check the database setup." }, 503);
      }
      rows.push(...(page || []));
      if (!page || page.length < pageSize) break;
    }
    const todayKey = now.toISOString().slice(0, 10);
    const uniqueUsers = new Set(rows.map((row) => row.user_id).filter(Boolean));
    const successful = rows.filter((row) => row.status === "success").length;
    const failed = rows.filter((row) => row.status !== "success").length;
    const todayCount = rows.filter((row) => String(row.created_at).slice(0, 10) === todayKey).length;
    const totalDuration = rows.reduce((sum, row) => sum + (Number(row.duration_ms) || 0), 0);

    function countBy(key: "feature" | "category") {
      const counts = new Map<string, number>();
      for (const row of rows) {
        const label = String(row[key] || "unknown");
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      return [...counts.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 12);
    }

    const dailyMap = new Map<string, number>();
    for (const row of rows) {
      const day = String(row.created_at).slice(0, 10);
      dailyMap.set(day, (dailyMap.get(day) || 0) + 1);
    }
    const dailyActivity = [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([label, value]) => ({ label, value }));

    return respond({
      success: true,
      analytics: {
        unique_members: uniqueUsers.size,
        total_requests: rows.length,
        requests_today: todayCount,
        successful_requests: successful,
        failed_requests: failed,
        success_rate: rows.length ? (successful / rows.length) * 100 : 0,
        average_duration_ms: rows.length ? totalDuration / rows.length : 0,
        by_feature: countBy("feature"),
        by_category: countBy("category"),
        daily_activity: dailyActivity,
        period_days: 30,
      },
    });
  } catch (error) {
    console.error("IR AI Admin error:", error);
    return respond({ success: false, error: "The admin request could not be completed." }, 500);
  }
});
