-- NEMORIS FITNESS CLOUD + LEADERBOARD MIGRATION
-- Run in Supabase SQL Editor after backing up your database.
-- Existing Fitness tables and user history are retained.
begin;

-- Add idempotency identifiers to legacy tables. Existing rows receive IDs so they
-- can be matched during the first upgraded login without re-inserting old activity.
alter table public.fitness_workouts add column if not exists activity_id uuid;
update public.fitness_workouts set activity_id=gen_random_uuid() where activity_id is null;
alter table public.fitness_workouts alter column activity_id set not null;
create unique index if not exists fitness_workouts_user_activity_uidx
  on public.fitness_workouts(user_id,activity_id);

alter table public.fitness_runs add column if not exists run_id uuid;
update public.fitness_runs set run_id=gen_random_uuid() where run_id is null;
alter table public.fitness_runs alter column run_id set not null;
create unique index if not exists fitness_runs_user_run_uidx
  on public.fitness_runs(user_id,run_id);

create table if not exists public.fitness_private_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  app_state jsonb not null default '{}'::jsonb,
  trainer_profile jsonb,
  updated_at timestamptz not null default now()
);
alter table public.fitness_private_state enable row level security;

-- Drop all old policies on these tables. A permissive legacy FOR ALL policy would
-- otherwise continue allowing clients to edit XP despite a new SELECT-only policy.
do $$
declare p record;
begin
  for p in select schemaname,tablename,policyname from pg_policies
    where schemaname='public' and tablename in
      ('fitness_profiles','fitness_workouts','fitness_missions','fitness_achievements','fitness_runs','fitness_private_state')
  loop
    execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename);
  end loop;
end $$;

create policy fitness_profiles_read_authenticated on public.fitness_profiles
  for select to authenticated using (true);
create policy fitness_workouts_read_own on public.fitness_workouts
  for select to authenticated using (auth.uid()=user_id);
create policy fitness_missions_read_own on public.fitness_missions
  for select to authenticated using (auth.uid()=user_id);
create policy fitness_achievements_read_own on public.fitness_achievements
  for select to authenticated using (auth.uid()=user_id);
create policy fitness_achievements_insert_own on public.fitness_achievements
  for insert to authenticated with check (auth.uid()=user_id);
create policy fitness_runs_read_own on public.fitness_runs
  for select to authenticated using (auth.uid()=user_id);
create policy fitness_private_state_owner on public.fitness_private_state
  for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);

revoke insert,update,delete on public.fitness_profiles from anon,authenticated;
revoke insert,update,delete on public.fitness_workouts from anon,authenticated;
revoke insert,update,delete on public.fitness_runs from anon,authenticated;
revoke insert,update,delete on public.fitness_missions from anon,authenticated;
revoke insert,update,delete on public.fitness_achievements from anon,authenticated;
grant select on public.fitness_profiles,public.fitness_workouts,public.fitness_missions,public.fitness_runs to authenticated;
grant select,insert on public.fitness_achievements to authenticated;
grant select,insert,update,delete on public.fitness_private_state to authenticated;

-- New activity events receive fixed rewards from the database, not client XP values.
create or replace function public.fitness_record_event(
  p_activity_id uuid,p_title text,p_kind text,p_details jsonb default '{}'::jsonb,
  p_occurred_at timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_kind text:=upper(coalesce(p_kind,'MISSION'));
  v_details jsonb:=coalesce(p_details,'{}'::jsonb);
  v_reward integer:=0;
  v_distance numeric:=0;
  v_steps integer:=0;
  v_xp bigint;
  v_level integer;
  v_rank text;
  v_days integer;
  v_inserted integer;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_activity_id is null then raise exception 'Activity ID is required'; end if;
  if v_kind not in ('MISSION','SESSION','RUN','RECOVERY','ADJUSTMENT') then raise exception 'Unsupported activity type'; end if;
  if v_kind='MISSION' then
    v_reward:=case lower(coalesce(v_details->>'difficulty','easy')) when 'hard' then 15 when 'medium' then 12 else 10 end;
  elsif v_kind='SESSION' then
    v_reward:=case when v_details->>'source'='PERSONAL_TRAINER' then 15 else 0 end;
  elsif v_kind='RUN' then
    v_distance:=greatest(0,least(100,coalesce((v_details->>'distance')::numeric,0)));
    v_steps:=greatest(0,least(200000,coalesce((v_details->>'steps')::integer,0)));
    if v_distance<=0 then raise exception 'A run must have a positive distance'; end if;
    v_reward:=case when v_distance<=1 then 10 when v_distance<=3 then 12 else 15 end;
  end if;

  insert into public.fitness_workouts(user_id,activity_id,workout_name,completed_at,xp_earned,details)
  values(v_uid,p_activity_id,left(coalesce(nullif(p_title,''),'Fitness activity'),180),now(),v_reward,
         jsonb_set(v_details,'{kind}',to_jsonb(v_kind),true))
  on conflict(user_id,activity_id) do nothing;
  get diagnostics v_inserted=row_count;

  if v_kind='RUN' and v_inserted=1 then
    insert into public.fitness_runs(user_id,run_id,distance_km,duration_minutes,steps,recorded_at)
    values(v_uid,p_activity_id,v_distance,0,v_steps,now())
    on conflict(user_id,run_id) do nothing;
  end if;

  select coalesce(sum(xp_earned),0),count(distinct completed_at::date)
    into v_xp,v_days from public.fitness_workouts where user_id=v_uid;
  v_level:=greatest(1,floor(greatest(v_xp,0)::numeric/250)::integer+1);
  v_rank:=case when v_level>=56 then 'NATIONAL' when v_level>=41 then 'SS' when v_level>=31 then 'S'
    when v_level>=23 then 'A' when v_level>=16 then 'B' when v_level>=10 then 'C'
    when v_level>=5 then 'D' else 'E' end;
  insert into public.fitness_profiles(user_id,total_xp,level,rank,active_days,updated_at)
  values(v_uid,greatest(v_xp,0),v_level,v_rank,v_days,now())
  on conflict(user_id) do update set total_xp=excluded.total_xp,level=excluded.level,
    rank=excluded.rank,active_days=excluded.active_days,updated_at=now();
  return jsonb_build_object('inserted',v_inserted=1,'total_xp',greatest(v_xp,0),
    'level',v_level,'rank',v_rank,'active_days',v_days);
end;
$$;
revoke all on function public.fitness_record_event(uuid,text,text,jsonb,timestamptz) from public,anon;
grant execute on function public.fitness_record_event(uuid,text,text,jsonb,timestamptz) to authenticated;

create or replace function public.fitness_leaderboard(p_period text default 'global')
returns table(player_name text,total_xp bigint,level integer,rank text,active_days integer)
language sql stable security definer set search_path=public,pg_temp
as $$
  select coalesce(nullif(p.full_name,''),'NEMORIS PLAYER')::text,
    case when lower(coalesce(p_period,'global'))='weekly' then
      coalesce((select sum(w.xp_earned)::bigint from public.fitness_workouts w where w.user_id=fp.user_id and w.completed_at>=now()-interval '7 days'),0)
    when lower(coalesce(p_period,'global'))='monthly' then
      coalesce((select sum(w.xp_earned)::bigint from public.fitness_workouts w where w.user_id=fp.user_id and w.completed_at>=now()-interval '30 days'),0)
    else fp.total_xp::bigint end,
    fp.level,fp.rank,fp.active_days
  from public.fitness_profiles fp join public.profiles p on p.id=fp.user_id
  where lower(coalesce(p_period,'global')) in ('global','weekly','monthly')
  order by 2 desc,p.full_name asc limit 100;
$$;
revoke all on function public.fitness_leaderboard(text) from public,anon;
grant execute on function public.fitness_leaderboard(text) to authenticated;

commit;
