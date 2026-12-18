import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const clean = (v: unknown, max = 180) => String(v ?? "").trim().slice(0, max);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ success: false, error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return respond({ success: false, error: "Admin service is not configured." }, 500);

    const auth = req.headers.get("Authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return respond({ success: false, error: "Sign in is required." }, 401);

    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await db.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return respond({ success: false, error: "Your session is invalid. Please sign in again." }, 401);

    // The existing NEMORIS owner role is profiles.role = super_admin.
    const { data: profile, error: profileError } = await db
      .from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError) {
      console.error("NEMORIS admin role lookup failed:", profileError.message);
      return respond({ success: false, error: "Could not verify store-owner access." }, 503);
    }
    if (String(profile?.role || "").toLowerCase() !== "super_admin") {
      return respond({ success: false, error: "You are not authorized to access NEMORIS Orders." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = clean(body.action || "list", 20);
    if (action === "check") return respond({ success: true, is_owner: true });
    if (action !== "list") return respond({ success: false, error: "Unsupported admin action." }, 400);

    const { data: orders, error: ordersError } = await db
      .from("store_orders")
      .select("id,order_number,qikink_order_id,order_status,gateway,total_order_value,customer_name,customer_phone,customer_email,shipping_address,line_items,created_at,updated_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (ordersError) {
      console.error("NEMORIS order list query failed:", ordersError.message);
      return respond({ success: false, error: "Could not load orders. Run the order-management SQL setup first." }, 503);
    }
    return respond({ success: true, orders: orders || [] });
  } catch (error) {
    console.error("NEMORIS Store Admin error:", error instanceof Error ? error.message : "Unknown error");
    return respond({ success: false, error: "The admin request could not be completed." }, 500);
  }
});
