-- NEMORIS Talent Hub — Supabase setup
-- Run this entire script in Supabase Dashboard > SQL Editor.
-- Uses the existing Supabase Auth users table. The Storage bucket is private.

create extension if not exists pgcrypto;

create table if not exists public.talent_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'NEMORIS MEMBER',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint talent_profiles_display_name_length check (char_length(display_name) between 1 and 40)
);

create table if not exists public.talent_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.talent_profiles(id) on delete cascade,
  title text not null,
  caption text not null default '',
  category text not null,
  media_path text not null unique,
  media_type text not null,
  media_size bigint not null,
  video_duration numeric(6,2),
  created_at timestamptz not null default now(),
  constraint talent_posts_title_length check (char_length(trim(title)) between 1 and 90),
  constraint talent_posts_caption_length check (char_length(caption) <= 500),
  constraint talent_posts_category check (category in (
    'Art & Creativity','Music & Singing','Dance','Sports','Martial Arts',
    'Gaming','Technology','Video Editing','Photography','Other'
  )),
  constraint talent_posts_media_type check (media_type in ('image','video')),
  constraint talent_posts_media_size check (media_size > 0 and media_size <= 52428800),
  constraint talent_posts_video_duration check (
    (media_type = 'image' and video_duration is null) or
    (media_type = 'video' and video_duration is not null and video_duration > 0 and video_duration <= 30.15)
  ),
  constraint talent_posts_media_path_owner check (
    media_path like 'images/' || user_id::text || '/%' or
    media_path like 'videos/' || user_id::text || '/%'
  )
);

create table if not exists public.talent_likes (
  post_id uuid not null references public.talent_posts(id) on delete cascade,
  user_id uuid not null references public.talent_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.talent_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.talent_posts(id) on delete cascade,
  user_id uuid not null references public.talent_profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint talent_comments_body_length check (char_length(trim(body)) between 1 and 500)
);

create index if not exists talent_posts_created_at_idx on public.talent_posts(created_at desc);
create index if not exists talent_posts_category_created_idx on public.talent_posts(category, created_at desc);
create index if not exists talent_posts_user_created_idx on public.talent_posts(user_id, created_at desc);
create index if not exists talent_likes_post_idx on public.talent_likes(post_id);
create index if not exists talent_comments_post_created_idx on public.talent_comments(post_id, created_at);

-- Keep display names in a separate profile table, created from Auth metadata.
create or replace function public.handle_new_talent_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'NEMORIS MEMBER'
  );
  insert into public.talent_profiles (id, display_name)
  values (new.id, left(chosen_name, 40))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_talent on auth.users;
create trigger on_auth_user_created_talent
after insert on auth.users
for each row execute function public.handle_new_talent_user();

-- Backfill profiles for Auth users who existed before this setup was run.
insert into public.talent_profiles (id, display_name)
select
  u.id,
  left(coalesce(
    nullif(trim(p.full_name), ''),
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'NEMORIS MEMBER'
  ), 40)
from auth.users u
left join public.profiles p on p.id = u.id
on conflict (id) do nothing;

alter table public.talent_profiles enable row level security;
alter table public.talent_posts enable row level security;
alter table public.talent_likes enable row level security;
alter table public.talent_comments enable row level security;

-- Authenticated members only: no public/anonymous read policies.
drop policy if exists "Members can read talent profiles" on public.talent_profiles;
create policy "Members can read talent profiles"
on public.talent_profiles for select to authenticated using (true);

drop policy if exists "Members can update own talent profile" on public.talent_profiles;
create policy "Members can update own talent profile"
on public.talent_profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Members can read talent posts" on public.talent_posts;
create policy "Members can read talent posts"
on public.talent_posts for select to authenticated using (true);

drop policy if exists "Members can create own talent posts" on public.talent_posts;
create policy "Members can create own talent posts"
on public.talent_posts for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Members can delete own talent posts" on public.talent_posts;
create policy "Members can delete own talent posts"
on public.talent_posts for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Members can read talent likes" on public.talent_likes;
create policy "Members can read talent likes"
on public.talent_likes for select to authenticated using (true);

drop policy if exists "Members can like as themselves" on public.talent_likes;
create policy "Members can like as themselves"
on public.talent_likes for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Members can remove own likes" on public.talent_likes;
create policy "Members can remove own likes"
on public.talent_likes for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Members can read talent comments" on public.talent_comments;
create policy "Members can read talent comments"
on public.talent_comments for select to authenticated using (true);

drop policy if exists "Members can add comments as themselves" on public.talent_comments;
create policy "Members can add comments as themselves"
on public.talent_comments for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Members can delete own comments" on public.talent_comments;
create policy "Members can delete own comments"
on public.talent_comments for delete to authenticated
using (user_id = (select auth.uid()));

-- Private Storage bucket. Files are not accessible to logged-out visitors.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'talent-media',
  'talent-media',
  false,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Members can view talent media" on storage.objects;
create policy "Members can view talent media"
on storage.objects for select to authenticated
using (bucket_id = 'talent-media');

drop policy if exists "Members can upload own talent media" on storage.objects;
create policy "Members can upload own talent media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'talent-media'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and (storage.foldername(name))[1] in ('images','videos')
);

drop policy if exists "Members can delete own talent media" on storage.objects;
create policy "Members can delete own talent media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'talent-media'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and (storage.foldername(name))[1] in ('images','videos')
);

-- Important:
-- 1) Never expose the service_role key in talent.js or any browser code.
-- 2) This design allows authenticated members to view media; logged-out visitors cannot.
-- 3) Video duration is checked in the browser and validated again by the database field constraint.
--    For strict server-side duration verification, add a trusted server-side media inspection service later.
