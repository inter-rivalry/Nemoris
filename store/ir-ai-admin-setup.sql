-- IR AI Admin analytics setup
-- IMPORTANT: Replace the UUID below with YOUR authenticated Supabase user UUID.
-- Find it in Supabase Dashboard -> Authentication -> Users -> your account -> User UID.
-- Do not use your email, project URL, anon key, or service-role key here.

create table if not exists public.ir_ai_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.ir_ai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  category text not null default 'any',
  status text not null check (status in ('success', 'error')),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  created_at timestamptz not null default now()
);

create index if not exists ir_ai_usage_events_created_at_idx
  on public.ir_ai_usage_events (created_at desc);
create index if not exists ir_ai_usage_events_user_created_idx
  on public.ir_ai_usage_events (user_id, created_at desc);
create index if not exists ir_ai_usage_events_feature_idx
  on public.ir_ai_usage_events (feature, created_at desc);

alter table public.ir_ai_owners enable row level security;
alter table public.ir_ai_usage_events enable row level security;

-- No client-side policies are created. Browser clients cannot read or write these tables.
revoke all on table public.ir_ai_owners from anon, authenticated;
revoke all on table public.ir_ai_usage_events from anon, authenticated;
grant all on table public.ir_ai_owners to service_role;
grant all on table public.ir_ai_usage_events to service_role;
grant usage, select on sequence public.ir_ai_usage_events_id_seq to service_role;

-- Replace the UUID text below before running this statement.
insert into public.ir_ai_owners (user_id)
values ('YOUR_AUTH_USER_UUID_HERE'::uuid)
on conflict (user_id) do nothing;
