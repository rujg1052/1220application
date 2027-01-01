-- 아르투아 v6: 파티 출전(3명) · 피격 별 조건 · 별등의 탑
-- Supabase SQL Editor에 통째로 붙여넣어 실행 (v5.sql까지 실행한 프로젝트 기준). 여러 번 실행해도 안전합니다.
-- (GitHub Secret SUPABASE_DB_URL이 있으면 push할 때 supabase/migrations 사본이 자동으로 적용돼요)
--
-- ★ 기존 함수는 바꾸지 않고 새 함수(_v6, tower_*)만 더합니다. 지금 앱은 그대로 돌아가요.
--   - 별 ②: "체력 50% 이상" 대신 "리더 피격 5회 이하" (보상 계산은 stage_finish_v3를 그대로 씀)
--   - 파티: 리더 외 동료도 호감도·피로가 오르고, 이번에 쉬는 캐릭터는 피로가 8 내려감
--   - 별등의 탑: 층마다 강해지는 무한 층. 스태미나 없이, 층을 처음 깰 때만 보상

-- ============ 1. 표 ============
alter table public.stage_runs add column if not exists party text[];

create table if not exists public.tower_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  best integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.tower_runs (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  floor integer not null,
  party text[] not null,
  started_at timestamptz not null default now(),
  finished boolean not null default false
);

alter table public.tower_progress enable row level security;
alter table public.tower_runs enable row level security;
drop policy if exists "own tower progress" on public.tower_progress;
create policy "own tower progress" on public.tower_progress for select using (auth.uid() = user_id);
drop policy if exists "own tower runs" on public.tower_runs;
create policy "own tower runs" on public.tower_runs for select using (auth.uid() = user_id);

-- ============ 2. 파티 확인 ============
create or replace function public._check_party(p_uid uuid, p_chars text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_chars is null or coalesce(array_length(p_chars, 1), 0) < 1 or array_length(p_chars, 1) > 3 then
    raise exception 'invalid party';
  end if;
  if (select count(distinct c) from unnest(p_chars) c) <> array_length(p_chars, 1) then
    raise exception 'invalid party';
  end if;
  if (select count(*) from public.user_characters where user_id = p_uid and character_id = any(p_chars)) <> array_length(p_chars, 1) then
    raise exception 'invalid character';
  end if;
end $$;

-- ============ 3. 스테이지 (파티) ============
create or replace function public.stage_start_v6(p_stage integer, p_chars text[], p_hard boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  perform public._check_party(v_uid, p_chars);
  v := public.stage_start_v3(p_stage, p_chars[1], p_hard);
  update public.stage_runs set party = p_chars where id = (v ->> 'run_id')::bigint and user_id = v_uid;
  return v;
end $$;

create or replace function public.stage_finish_v6(p_run bigint, p_won boolean, p_clear_ms integer, p_hp_pct integer, p_hits integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_party text[];
  v jsonb;
  v_gems integer := 0;
  c text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select party into v_party from public.stage_runs where id = p_run and user_id = v_uid;
  if not found then raise exception 'invalid run'; end if;
  -- 별 ②는 피격 횟수로: stage_finish_v3의 체력 칸에 100/0을 넘겨 같은 보상 계산을 씀
  v := public.stage_finish_v3(p_run, p_won, p_clear_ms, case when coalesce(p_hits, 99) <= 5 then 100 else 0 end);
  if v_party is not null and not coalesce((v ->> 'expired')::boolean, false) then
    -- 동료(리더는 v3가 이미 반영)
    foreach c in array v_party[2:3] loop
      v_gems := v_gems + public._bond_add(v_uid, c, case when p_won then 2 else 1 end, case when p_won then 12 else 18 end);
    end loop;
    -- 쉬는 캐릭터는 피로 -8
    update public.user_bonds
      set fatigue = greatest(0, public._fatigue(v_uid, character_id) - 8), fatigue_at = now()
      where user_id = v_uid and not (character_id = any(v_party));
  end if;
  return v || jsonb_build_object(
    'aff_gems', coalesce((v ->> 'aff_gems')::integer, 0) + v_gems,
    'star_rule', 'hits',
    'state', public.get_state_v3()
  );
end $$;

-- ============ 4. 별등의 탑 ============
create or replace function public._tower_reward(p_floor integer)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'gems', 30 + case when p_floor % 5 = 0 then 70 else 0 end,
    'credits', 300 + 50 * p_floor,
    'items', jsonb_build_object('exp_s', 2 + p_floor / 5)
  )
$$;

create or replace function public.tower_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  return jsonb_build_object('best', coalesce((select best from public.tower_progress where user_id = v_uid), 0));
end $$;

create or replace function public.tower_start(p_floor integer, p_chars text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_best integer;
  v_run bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  perform public._check_party(v_uid, p_chars);
  v_best := coalesce((select best from public.tower_progress where user_id = v_uid), 0);
  if p_floor < 1 or p_floor > v_best + 1 or p_floor > 999 then raise exception 'invalid floor'; end if;
  update public.tower_runs set finished = true where user_id = v_uid and not finished;
  insert into public.tower_runs (user_id, floor, party) values (v_uid, p_floor, p_chars) returning id into v_run;
  return jsonb_build_object('run_id', v_run, 'best', v_best);
end $$;

create or replace function public.tower_finish(p_run bigint, p_won boolean, p_clear_ms integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_best integer;
  v_reward jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into r from public.tower_runs where id = p_run and user_id = v_uid for update;
  if not found or r.finished then raise exception 'invalid run'; end if;
  update public.tower_runs set finished = true where id = p_run;
  v_best := coalesce((select best from public.tower_progress where user_id = v_uid), 0);
  if r.started_at < now() - interval '30 minutes' or not p_won then
    return jsonb_build_object('won', false, 'best', v_best, 'state', public.get_state_v3());
  end if;
  if p_clear_ms < 3000
     or extract(epoch from now() - r.started_at) * 1000 < p_clear_ms * 0.8 - 2000 then
    raise exception 'too fast';
  end if;
  if r.floor > v_best then
    v_reward := public._tower_reward(r.floor);
    perform public._grant(v_uid, v_reward);
    insert into public.tower_progress as tp (user_id, best, updated_at) values (v_uid, r.floor, now())
    on conflict (user_id) do update set best = greatest(tp.best, excluded.best), updated_at = now();
    v_best := r.floor;
  end if;
  perform public._bump(v_uid, 'stage_clear', 1);
  return jsonb_build_object('won', true, 'floor', r.floor, 'best', v_best, 'reward', v_reward, 'state', public.get_state_v3());
end $$;

-- ============ 5. 권한 ============
revoke all on function public._check_party(uuid, text[]) from public, anon, authenticated;
revoke all on function public._tower_reward(integer) from public, anon, authenticated;
revoke all on function public.stage_start_v6(integer, text[], boolean) from public, anon;
revoke all on function public.stage_finish_v6(bigint, boolean, integer, integer, integer) from public, anon;
revoke all on function public.tower_state() from public, anon;
revoke all on function public.tower_start(integer, text[]) from public, anon;
revoke all on function public.tower_finish(bigint, boolean, integer) from public, anon;
grant execute on function public.stage_start_v6(integer, text[], boolean) to authenticated;
grant execute on function public.stage_finish_v6(bigint, boolean, integer, integer, integer) to authenticated;
grant execute on function public.tower_state() to authenticated;
grant execute on function public.tower_start(integer, text[]) to authenticated;
grant execute on function public.tower_finish(bigint, boolean, integer) to authenticated;
