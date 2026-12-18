-- NEMORIS official store catalogue (Phase 1)
-- Run in Supabase SQL Editor for project qfkxvflyzucvkeyucbzn.
create table if not exists public.store_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  category text not null check (char_length(category) between 1 and 60),
  description text not null default '',
  image_url text not null check (image_url ~* '^https?://'),
  price numeric(10,2) not null check (price > 0),
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array'),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.store_products enable row level security;

-- Visitors can only read published products.
drop policy if exists "Public can view active store products" on public.store_products;
create policy "Public can view active store products"
  on public.store_products for select
  using (is_active = true);

-- The existing INTER RIVALRY super_admin role is the store-owner authority.
-- This check is enforced by Postgres RLS, not just by hiding admin UI.
drop policy if exists "Super admins manage store products" on public.store_products;
create policy "Super admins manage store products"
  on public.store_products for all
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(replace(replace(coalesce(p.role, ''), ' ', '_'), '-', '_')) = 'super_admin'
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(replace(replace(coalesce(p.role, ''), ' ', '_'), '-', '_')) = 'super_admin'
  ));

create index if not exists store_products_active_created_idx
  on public.store_products (is_active, created_at desc);

grant select on public.store_products to anon, authenticated;
grant insert, update, delete on public.store_products to authenticated;
