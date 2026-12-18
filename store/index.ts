import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, message: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clientId = Deno.env.get("QIKINK_CLIENT_ID");
  const clientSecret = Deno.env.get("QIKINK_CLIENT_SECRET");
  if (!supabaseUrl || !serviceKey || !clientId || !clientSecret) {
    return json({ success: false, message: "Server configuration is incomplete. Check Supabase and Qikink function secrets." }, 500);
  }

  try {
    const input = await req.json();
    const customer = input?.customer ?? {};
    const items = input?.items;
    if (!Array.isArray(items) || items.length < 1 || items.length > 10) {
      return json({ success: false, message: "Your bag must contain between 1 and 10 product lines." }, 400);
    }

    const name = clean(customer.name, 100);
    const phone = clean(customer.phone, 20);
    const email = clean(customer.email, 254);
    const address1 = clean(customer.address1, 90);
    const address2 = clean(customer.address2, 90);
    const city = clean(customer.city, 60);
    const province = clean(customer.state, 60);
    const zip = clean(customer.pincode, 6);
    const country = clean(customer.country, 60).toLowerCase();
    if (!name || !phone || !email || !address1 || !city || !province || !/^\d{6}$/.test(zip) || country !== "india") {
      return json({ success: false, message: "Please provide a valid name, phone, email and complete Indian delivery address." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ success: false, message: "Please enter a valid email address." }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const productIds = [...new Set(items.map((x: any) => clean(x?.product_id, 80)))];
    if (productIds.some((id: string) => !/^[0-9a-f-]{36}$/i.test(id))) {
      return json({ success: false, message: "A product in your bag is invalid. Please refresh the store and try again." }, 400);
    }
    const { data: products, error: productError } = await supabase
      .from("store_products")
      .select("id,name,price,variants,is_active")
      .in("id", productIds)
      .eq("is_active", true);
    if (productError) throw new Error("Could not validate products against the store catalogue.");
    if (!products || products.length !== productIds.length) {
      return json({ success: false, message: "A product is no longer available. Please refresh your bag." }, 400);
    }

    const lines: any[] = [];
    const storedLines: any[] = [];
    let total = 0;
    for (const requested of items) {
      const product = products.find((p: any) => p.id === requested.product_id);
      const sku = clean(requested.sku, 50);
      const quantity = Number(requested.quantity);
      if (!product || !sku || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return json({ success: false, message: "A product option or quantity is invalid." }, 400);
      }
      const variants = Array.isArray(product.variants) ? product.variants : [];
      const variant = variants.find((v: any) => clean(v?.sku, 50) === sku && clean(v?.qikink_store_sku, 50));
      if (!variant) return json({ success: false, message: `The selected variant for ${product.name} is unavailable. Please select it again.` }, 400);
      const storeSku = clean(variant.qikink_store_sku, 50);
      const unitPrice = Number(product.price);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new Error("A product has an invalid catalogue price.");
      total += unitPrice * quantity;
      lines.push({ search_from_my_products: 1, quantity, sku: storeSku, price: unitPrice.toFixed(2) });
      storedLines.push({
        product_id: product.id,
        product_name: clean(product.name, 120),
        variant_sku: sku,
        qikink_store_sku: storeSku,
        quantity,
        unit_price: Number(unitPrice.toFixed(2)),
        line_total: Number((unitPrice * quantity).toFixed(2)),
      });
    }

    const orderNumber = `NM${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
    const tokenResponse = await fetch("https://sandbox.qikink.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ClientId: clientId, client_secret: clientSecret }),
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData?.Accesstoken) {
      return json({ success: false, message: "Qikink Sandbox authentication failed. Please try again later." }, 502);
    }

    const nameParts = name.split(/\s+/);
    const firstName = nameParts.shift() || name;
    const lastName = nameParts.join(" ");
    const shippingAddress = {
      first_name: firstName,
      ...(lastName ? { last_name: lastName } : {}),
      address1,
      ...(address2 ? { address2 } : {}),
      phone, email, city, zip, province, country_code: "IN",
    };
    const orderPayload = {
      order_number: orderNumber,
      qikink_shipping: 1,
      gateway: "COD",
      total_order_value: total.toFixed(2),
      line_items: lines,
      shipping_address: shippingAddress,
    };
    const orderResponse = await fetch("https://sandbox.qikink.com/api/order/create", {
      method: "POST",
      headers: {
        "ClientId": clientId,
        "Accesstoken": tokenData.Accesstoken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(orderPayload),
    });
    const orderData = await orderResponse.json().catch(() => ({}));
    if (!orderResponse.ok || !orderData?.order_id) {
      const reason = clean(orderData?.error || orderData?.message, 240);
      return json({ success: false, message: reason ? `Qikink rejected the order: ${reason}` : `Qikink order creation failed (HTTP ${orderResponse.status}).` }, 502);
    }

    // Save only after Qikink confirms creation. Customer data stays server-side.
    const { error: saveError } = await supabase.from("store_orders").insert({
      order_number: orderNumber,
      qikink_order_id: String(orderData.order_id),
      order_status: clean(orderData.status || "created", 40),
      gateway: "COD",
      total_order_value: Number(total.toFixed(2)),
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      shipping_address: shippingAddress,
      line_items: storedLines,
    });
    if (saveError) {
      // Qikink has already accepted the order; never misreport it as failed.
      console.error("Order accepted by Qikink but private order record could not be saved:", saveError.message);
      return json({
        success: true,
        message: "Qikink Sandbox accepted the order, but the admin record could not be saved. Contact the store owner with this reference.",
        order_id: orderData.order_id,
        order_number: orderNumber,
        admin_record_saved: false,
      });
    }

    return json({
      success: true,
      message: "Qikink Sandbox order created.",
      order_id: orderData.order_id,
      order_number: orderNumber,
      admin_record_saved: true,
    });
  } catch (error) {
    console.error("Qikink order function error:", error instanceof Error ? error.message : "Unknown error");
    return json({ success: false, message: error instanceof Error ? error.message : "Unexpected order error." }, 500);
  }
});
