-- NEMORIS private order management
create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  qikink_order_id text not null unique,
  order_status text not null default 'created',
  gateway text not null default 'COD',
  total_order_value numeric(12,2) not null check (total_order_value >= 0),
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  shipping_address jsonb not null,
  line_items jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists store_orders_created_at_idx
  on public.store_orders (created_at desc);

alter table public.store_orders enable row level security;

-- No browser-facing policies: only trusted Edge Functions using the service role
-- can read or write this table. Do not add public/authenticated SELECT policies.
revoke all on table public.store_orders from anon, authenticated;
grant all on table public.store_orders to service_role;
