-- IR AI recommendation history
-- Run this once in Supabase SQL Editor.
-- No user UUID placeholder is needed. The Edge Function writes rows using
-- the authenticated member ID after verifying the Supabase access token.

create table if not exists public.ir_ai_recommendation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_key text not null,
  product_name text not null,
  brand text not null default 'Unknown',
  category text not null default 'General',
  product_type text not null default 'General',
  created_at timestamptz not null default now(),
  constraint ir_ai_recommendation_history_user_product_unique
    unique (user_id, product_key)
);

create index if not exists ir_ai_recommendation_history_user_created_idx
  on public.ir_ai_recommendation_history (user_id, created_at desc);

alter table public.ir_ai_recommendation_history enable row level security;

-- Members cannot read or modify recommendation history from the browser.
-- Only the Edge Function's service-role client can access this table.
revoke all on table public.ir_ai_recommendation_history from anon, authenticated;
grant all on table public.ir_ai_recommendation_history to service_role;
