NEMORIS — UPDATED ORDER MANAGEMENT BUNDLE

Included:
- store-orders-setup.sql
- supabase/functions/qikink-order/index.ts
  Updated Qikink Sandbox order function with secure order persistence.
- supabase/functions/ir-store-admin/index.ts
  New owner-only Orders API.
- frontend/store-orders-integration.js
  Frontend integration additions for the exact store.js supplied in this chat.

IMPORTANT ABOUT THE FRONTEND
Your full original store.js and index.html were supplied as chat text, not as files
in the working folder. To avoid silently replacing or truncating your storefront,
this ZIP contains the exact integration additions rather than a fabricated
replacement store.js. Your existing index.html does not need changes.

Apply the frontend patch:
1. In your existing store.js, add:
       const ORDERS_FUNCTION_NAME = "ir-store-admin";
   directly below ADMIN_FUNCTION_NAME.
2. Copy the function declarations from frontend/store-orders-integration.js
   after the existing loadAdminDashboard() function.
3. In the existing adminTab click listener, add loadStoreOrders() after
   loadAdminDashboard().

Backend deployment:
1. Back up your current qikink-order Edge Function.
2. Run store-orders-setup.sql in Supabase SQL Editor.
3. Replace supabase/functions/qikink-order/index.ts with the included file
   and deploy qikink-order.
4. Create/deploy a new Edge Function named ir-store-admin using the included
   supabase/functions/ir-store-admin/index.ts.
5. Keep SUPABASE_SERVICE_ROLE_KEY, QIKINK_CLIENT_ID and QIKINK_CLIENT_SECRET
   in Edge Function secrets only. Never put them in store.js or index.html.
6. Keep JWT verification enabled.

Security and behaviour:
- store_orders has RLS enabled and no anon/authenticated policies.
- ir-store-admin verifies the signed-in Supabase user and checks
  profiles.role = 'super_admin' using profiles.id = auth user id.
- Order details are returned only after owner verification.
- Qikink endpoint remains SANDBOX. No live orders or payments are enabled.
- Deploying these files does not submit a test order.
- The existing IR AI admin analytics function remains separate and unchanged.

Schema assumption to verify:
The included ir-store-admin function expects public.profiles.id to equal the
authenticated user's UUID and public.profiles.role to contain 'super_admin'.
If your actual profiles table uses a different user-ID column, adjust that
lookup before deployment.
