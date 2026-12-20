-- 아르투아 v2: 재화·스태미나·출석·임무·우편함·배너/천장·레벨·돌파·전용무기
-- Supabase SQL Editor에 통째로 붙여넣어 실행 (schema.sql을 먼저 실행한 프로젝트 기준).
-- 여러 번 실행해도 안전하고, 기존 보석·캐릭터는 그대로 남습니다.
-- 원칙: 모든 재화 변경·판정은 서버 함수 안에서만. 앱은 get_state()로 받은 결과를 보여주기만 함.

-- ============ 1. 표 ============
alter table public.profiles add column if not exists credits integer not null default 0;
alter table public.profiles add column if not exists stamina integer not null default 120;
alter table public.profiles add column if not exists stamina_at timestamptz not null default now();
alter table public.profiles add column if not exists att_count integer not null default 0;
alter table public.profiles add column if not exists att_last date;

-- 첫 진입 흐름(튜토리얼) 단계: 0 오프닝 → 1 튜토리얼 전투 → 2 우편 → 3 첫 모집 → 4 마무리 → 99 끝
-- 이미 캐릭터가 있는 기존 플레이어는 처음 한 번 '끝'으로 처리
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'profiles' and column_name = 'tutorial'
  ) then
    alter table public.profiles add column tutorial integer not null default 0;
    update public.profiles p set tutorial = 99
     where exists (select 1 from public.user_characters uc where uc.user_id = p.id);
  end if;
end $$;

-- 중복 캐릭터는 돌파 재료(shards)로: 처음 한 번만 기존 중복 수를 옮김
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'user_characters' and column_name = 'shards'
  ) then
    alter table public.user_characters add column shards integer not null default 0;
    update public.user_characters set shards = greatest(count - 1, 0);
  end if;
end $$;
alter table public.user_characters add column if not exists level integer not null default 1;
alter table public.user_characters add column if not exists exp integer not null default 0;
alter table public.user_characters add column if not exists breakthrough integer not null default 0;
alter table public.user_characters add column if not exists weapon_level integer not null default 0;

create table if not exists public.user_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, item_id)
);

create table if not exists public.stage_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  stage integer not null,
  stars integer not null default 0,
  clears integer not null default 0,
  primary key (user_id, stage)
);

create table if not exists public.stage_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  stage integer not null,
  started_at timestamptz not null default now(),
  finished boolean not null default false
);

create table if not exists public.mission_defs (
  id text primary key,
  period text not null check (period in ('daily', 'weekly')),
  kind text not null,
  target integer not null,
  title text not null,
  reward jsonb not null,
  sort integer not null default 0
);

create table if not exists public.user_missions (
  user_id uuid not null references auth.users (id) on delete cascade,
  mission_id text not null references public.mission_defs (id) on delete cascade,
  period_key text not null,
  progress integer not null default 0,
  claimed boolean not null default false,
  primary key (user_id, mission_id, period_key)
);

-- user_id가 비어 있으면 모든 플레이어에게 보내는 우편
create table if not exists public.mails (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  rewards jsonb not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists public.mail_claims (
  user_id uuid not null references auth.users (id) on delete cascade,
  mail_id bigint not null references public.mails (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (user_id, mail_id)
);

create table if not exists public.banners (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('standard', 'pickup')),
  pickup_id text references public.characters (id),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  sort integer not null default 0
);

create table if not exists public.user_banners (
  user_id uuid not null references auth.users (id) on delete cascade,
  banner_id text not null references public.banners (id) on delete cascade,
  points integer not null default 0,
  primary key (user_id, banner_id)
);

-- 새 표는 앱이 직접 읽지 않음(모두 get_state()로). RLS만 켜 두고 정책은 두지 않음.
alter table public.user_items enable row level security;
alter table public.stage_progress enable row level security;
alter table public.stage_runs enable row level security;
alter table public.mission_defs enable row level security;
alter table public.user_missions enable row level security;
alter table public.mails enable row level security;
alter table public.mail_claims enable row level security;
alter table public.banners enable row level security;
alter table public.user_banners enable row level security;

-- ============ 2. 내부 도우미 (앱에서 직접 호출 불가) ============

-- 스태미나: 최대 120, 3분에 1 회복. 현재 값을 계산해 저장하고 돌려줌
create or replace function public._stamina(p_uid uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c_max constant integer := 120;
  c_sec constant integer := 180;
  v_s integer;
  v_at timestamptz;
  v_ticks integer;
begin
  select stamina, stamina_at into v_s, v_at from public.profiles where id = p_uid for update;
  if v_s >= c_max then
    update public.profiles set stamina_at = now() where id = p_uid;
    return v_s;
  end if;
  v_ticks := floor(extract(epoch from now() - v_at) / c_sec);
  if v_ticks > 0 then
    if v_s + v_ticks >= c_max then
      v_s := c_max;
      v_at := now();
    else
      v_s := v_s + v_ticks;
      v_at := v_at + make_interval(secs => v_ticks * c_sec);
    end if;
    update public.profiles set stamina = v_s, stamina_at = v_at where id = p_uid;
  end if;
  return v_s;
end $$;

-- 보상 지급: {"gems":n,"credits":n,"stamina":n,"items":{"exp_s":n,...}}
create or replace function public._grant(p_uid uuid, p_r jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_val integer;
begin
  if p_r is null or jsonb_typeof(p_r) <> 'object' then
    return;
  end if;
  update public.profiles
     set gems = gems + coalesce((p_r ->> 'gems')::integer, 0),
         credits = credits + coalesce((p_r ->> 'credits')::integer, 0)
   where id = p_uid;
  if p_r ? 'stamina' then
    perform public._stamina(p_uid);
    update public.profiles set stamina = stamina + (p_r ->> 'stamina')::integer where id = p_uid;
  end if;
  if jsonb_typeof(p_r -> 'items') = 'object' then
    for v_key, v_val in select key, value::integer from jsonb_each_text(p_r -> 'items') loop
      insert into public.user_items as ui (user_id, item_id, count)
      values (p_uid, v_key, v_val)
      on conflict (user_id, item_id) do update set count = ui.count + excluded.count;
    end loop;
  end if;
end $$;

create or replace function public._take_item(p_uid uuid, p_item text, p_n integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_n <= 0 then
    return;
  end if;
  update public.user_items set count = count - p_n
   where user_id = p_uid and item_id = p_item and count >= p_n;
  if not found then
    raise exception 'not enough items';
  end if;
end $$;

create or replace function public._spend_credits(p_uid uuid, p_n integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_n <= 0 then
    return;
  end if;
  update public.profiles set credits = credits - p_n where id = p_uid and credits >= p_n;
  if not found then
    raise exception 'not enough credits';
  end if;
end $$;

-- 임무 기간 (한국 시간 기준 하루 / ISO 주)
create or replace function public._period_key(p_period text)
returns text language sql stable set search_path = '' as $$
  select case when p_period = 'daily'
    then 'd' || to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD')
    else 'w' || to_char((now() at time zone 'Asia/Seoul')::date, 'IYYY-IW') end
$$;

-- 임무 진행도 올리기
create or replace function public._bump(p_uid uuid, p_kind text, p_n integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_n <= 0 then
    return;
  end if;
  insert into public.user_missions as um (user_id, mission_id, period_key, progress)
  select p_uid, d.id, public._period_key(d.period), least(d.target, p_n)
    from public.mission_defs d
   where d.kind = p_kind
  on conflict (user_id, mission_id, period_key) do update
    set progress = least(
      (select d2.target from public.mission_defs d2 where d2.id = um.mission_id),
      um.progress + excluded.progress
    );
end $$;

-- 스테이지 1회 보상 (보석은 첫 클리어·첫 3성에만 따로)
create or replace function public._stage_reward(p_stage integer)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'credits', 300 + 150 * p_stage,
    'items', jsonb_strip_nulls(jsonb_build_object(
      'exp_s', 2 + p_stage / 2,
      'exp_m', case when p_stage >= 6 then 1 + (p_stage - 6) / 2 end,
      'wmat', case when p_stage >= 8 then 2 when p_stage >= 4 then 1 end
    ))
  )
$$;

create or replace function public._att_rewards()
returns jsonb language sql immutable set search_path = '' as $$
  select '[
    {"gems":100},
    {"credits":5000},
    {"items":{"exp_m":3}},
    {"gems":150},
    {"stamina":60},
    {"items":{"wmat":3}},
    {"gems":500}
  ]'::jsonb
$$;

create or replace function public._max_bt(p_rarity text)
returns integer language sql immutable set search_path = '' as $$
  select case p_rarity when 'SSR' then 8 when 'SR' then 6 else 5 end
$$;

-- 캐릭터 1명 지급 (이미 있으면 돌파 재료 +1)
create or replace function public._give_character(p_uid uuid, p_char text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_new boolean;
begin
  insert into public.user_characters as uc (user_id, character_id)
  values (p_uid, p_char)
  on conflict (user_id, character_id) do update
    set count = uc.count + 1, shards = uc.shards + 1
  returning (xmax = 0) into v_new;
  return v_new;
end $$;

-- ============ 3. 앱이 부르는 함수 ============

-- 내 상태 전부 (접속 임무도 여기서 처리)
create or replace function public.get_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_st integer;
  p record;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  perform public._bump(v_uid, 'login', 1);
  v_st := public._stamina(v_uid);
  select * into p from public.profiles where id = v_uid;

  return jsonb_build_object(
    'now', now(),
    'profile', jsonb_build_object(
      'gems', p.gems,
      'credits', p.credits,
      'stamina', v_st,
      'stamina_max', 120,
      'stamina_sec', 180,
      'stamina_at', p.stamina_at,
      'att_count', p.att_count,
      'att_claimed_today', p.att_last is not null and p.att_last >= v_today,
      'tutorial', p.tutorial
    ),
    'attendance_rewards', public._att_rewards(),
    'items', coalesce((
      select jsonb_object_agg(item_id, count) from public.user_items where user_id = v_uid
    ), '{}'::jsonb),
    'characters', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', character_id, 'count', count, 'level', level, 'exp', exp,
        'breakthrough', breakthrough, 'shards', shards, 'weapon_level', weapon_level
      ) order by character_id)
      from public.user_characters where user_id = v_uid
    ), '[]'::jsonb),
    'stages', coalesce((
      select jsonb_object_agg(stage::text, stars) from public.stage_progress where user_id = v_uid
    ), '{}'::jsonb),
    'missions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'period', d.period, 'title', d.title, 'target', d.target, 'reward', d.reward,
        'progress', coalesce(um.progress, 0), 'claimed', coalesce(um.claimed, false)
      ) order by d.period, d.sort)
      from public.mission_defs d
      left join public.user_missions um
        on um.mission_id = d.id and um.user_id = v_uid and um.period_key = public._period_key(d.period)
    ), '[]'::jsonb),
    'mail_unread', (
      select count(*) from public.mails m
       where (m.user_id = v_uid or m.user_id is null)
         and (m.expires_at is null or m.expires_at > now())
         and not exists (select 1 from public.mail_claims c where c.mail_id = m.id and c.user_id = v_uid)
    ),
    'banners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'name', b.name, 'kind', b.kind, 'pickup_id', b.pickup_id,
        'ends_at', b.ends_at, 'points', coalesce(ub.points, 0)
      ) order by b.sort, b.id)
      from public.banners b
      left join public.user_banners ub on ub.banner_id = b.id and ub.user_id = v_uid
      where b.starts_at <= now() and (b.ends_at is null or b.ends_at > now())
    ), '[]'::jsonb)
  );
end $$;

-- 출석 (하루 한 번, 7일 주기)
create or replace function public.claim_attendance()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  p record;
  v_idx integer;
  v_reward jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  select * into p from public.profiles where id = v_uid for update;
  if p.att_last is not null and p.att_last >= v_today then
    raise exception 'already checked in';
  end if;
  v_idx := p.att_count % 7;
  v_reward := public._att_rewards() -> v_idx;
  update public.profiles set att_count = att_count + 1, att_last = v_today where id = v_uid;
  perform public._grant(v_uid, v_reward);
  return jsonb_build_object('day', v_idx + 1, 'reward', v_reward, 'state', public.get_state());
end $$;

-- 스테이지 시작: 스태미나 10 소모, 앞 스테이지를 깨야 열림
create or replace function public.stage_start(p_stage integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_run bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_stage < 1 or p_stage > 10 then raise exception 'invalid stage'; end if;
  if p_stage > 1 and not exists (
    select 1 from public.stage_progress where user_id = v_uid and stage = p_stage - 1 and stars > 0
  ) then
    raise exception 'stage locked';
  end if;
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  if public._stamina(v_uid) < 10 then raise exception 'not enough stamina'; end if;
  update public.profiles set stamina = stamina - 10 where id = v_uid;
  update public.stage_runs set finished = true where user_id = v_uid and not finished;
  insert into public.stage_runs (user_id, stage) values (v_uid, p_stage) returning id into v_run;
  return jsonb_build_object('run_id', v_run, 'state', public.get_state());
end $$;

-- 스테이지 끝: 별(클리어 / 체력 50% 이상 / 제한 시간 안) 판정과 보상
create or replace function public.stage_finish(p_run bigint, p_won boolean, p_clear_ms integer, p_hp_pct integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_par integer;
  v_stars integer;
  v_prev integer;
  v_reward jsonb;
  v_bonus integer := 0;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into r from public.stage_runs where id = p_run and user_id = v_uid for update;
  if not found or r.finished then raise exception 'invalid run'; end if;
  if r.started_at < now() - interval '30 minutes' then
    update public.stage_runs set finished = true where id = p_run;
    return jsonb_build_object('won', false, 'expired', true, 'state', public.get_state());
  end if;

  if not p_won then
    update public.stage_runs set finished = true where id = p_run;
    update public.profiles set stamina = stamina + 5 where id = v_uid; -- 패배 시 절반 돌려줌
    return jsonb_build_object('won', false, 'refund', 5, 'state', public.get_state());
  end if;

  -- 너무 빠른 클리어 거부 (게임 시간이 실제 시간보다 빠를 수 없음)
  if p_clear_ms < 3000
     or extract(epoch from now() - r.started_at) * 1000 < p_clear_ms * 0.8 - 2000 then
    raise exception 'too fast';
  end if;
  update public.stage_runs set finished = true where id = p_run;

  v_par := 40 + 8 * r.stage;
  v_stars := 1
    + case when p_hp_pct >= 50 then 1 else 0 end
    + case when p_clear_ms <= v_par * 1000 then 1 else 0 end;

  select stars into v_prev from public.stage_progress where user_id = v_uid and stage = r.stage;
  insert into public.stage_progress as sp (user_id, stage, stars, clears)
  values (v_uid, r.stage, v_stars, 1)
  on conflict (user_id, stage) do update
    set stars = greatest(sp.stars, excluded.stars), clears = sp.clears + 1;

  v_reward := public._stage_reward(r.stage);
  if v_prev is null then
    v_bonus := v_bonus + 100 + 20 * r.stage; -- 첫 클리어
  end if;
  if v_stars = 3 and coalesce(v_prev, 0) < 3 then
    v_bonus := v_bonus + 50; -- 첫 3성
  end if;
  if v_bonus > 0 then
    v_reward := v_reward || jsonb_build_object('gems', v_bonus);
  end if;
  perform public._grant(v_uid, v_reward);
  perform public._bump(v_uid, 'stage_clear', 1);

  return jsonb_build_object(
    'won', true, 'stars', v_stars, 'prev_stars', coalesce(v_prev, 0), 'par_sec', v_par,
    'reward', v_reward, 'state', public.get_state()
  );
end $$;

-- 소탕: 3성 스테이지를 전투 없이 여러 번
create or replace function public.stage_sweep(p_stage integer, p_times integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_one jsonb;
  v_total jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_times < 1 or p_times > 10 then raise exception 'invalid count'; end if;
  if not exists (
    select 1 from public.stage_progress where user_id = v_uid and stage = p_stage and stars >= 3
  ) then
    raise exception 'need 3 stars';
  end if;
  if public._stamina(v_uid) < 10 * p_times then raise exception 'not enough stamina'; end if;
  update public.profiles set stamina = stamina - 10 * p_times where id = v_uid;

  v_one := public._stage_reward(p_stage);
  v_total := jsonb_build_object(
    'credits', (v_one ->> 'credits')::integer * p_times,
    'items', (select jsonb_object_agg(key, value::integer * p_times) from jsonb_each_text(v_one -> 'items'))
  );
  perform public._grant(v_uid, v_total);
  update public.stage_progress set clears = clears + p_times where user_id = v_uid and stage = p_stage;
  perform public._bump(v_uid, 'stage_clear', p_times);
  return jsonb_build_object('reward', v_total, 'state', public.get_state());
end $$;

-- 모집(뽑기): 1회 100, 10회 900. SSR 3% / SR 17% / R 80%, 10회는 SR 이상 1개 보장.
-- 픽업 배너는 SSR이 나오면 50% 확률로 픽업 캐릭터. 1회마다 모집 포인트 1 (200이면 교환)
create or replace function public.gacha_pull(p_banner text, p_count integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b record;
  v_cost integer;
  v_roll double precision;
  v_rarity text;
  v_char text;
  v_has_sr boolean := false;
  v_new boolean;
  v_results jsonb := '[]'::jsonb;
  i integer;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into b from public.banners
   where id = p_banner and starts_at <= now() and (ends_at is null or ends_at > now());
  if not found then raise exception 'banner closed'; end if;
  if p_count = 1 then v_cost := 100;
  elsif p_count = 10 then v_cost := 900;
  else raise exception 'invalid count';
  end if;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  update public.profiles set gems = gems - v_cost where id = v_uid and gems >= v_cost;
  if not found then raise exception 'not enough gems'; end if;

  for i in 1..p_count loop
    v_roll := random();
    if v_roll < 0.03 then v_rarity := 'SSR';
    elsif v_roll < 0.20 then v_rarity := 'SR';
    else v_rarity := 'R';
    end if;
    if p_count = 10 and i = 10 and not v_has_sr and v_rarity = 'R' then
      v_rarity := 'SR';
    end if;
    if v_rarity <> 'R' then v_has_sr := true; end if;

    if v_rarity = 'SSR' and b.kind = 'pickup' and b.pickup_id is not null and random() < 0.5 then
      v_char := b.pickup_id;
    else
      select c.id into v_char from public.characters c where c.rarity = v_rarity order by random() limit 1;
    end if;

    v_new := public._give_character(v_uid, v_char);
    insert into public.pull_log (user_id, character_id, rarity) values (v_uid, v_char, v_rarity);
    v_results := v_results || jsonb_build_array(
      jsonb_build_object('character_id', v_char, 'rarity', v_rarity, 'is_new', v_new)
    );
  end loop;

  insert into public.user_banners as ub (user_id, banner_id, points)
  values (v_uid, p_banner, p_count)
  on conflict (user_id, banner_id) do update set points = ub.points + excluded.points;
  perform public._bump(v_uid, 'gacha_pull', p_count);

  return jsonb_build_object('results', v_results, 'state', public.get_state());
end $$;

-- 튜토리얼 다음 단계로 (보상이 없는 단계만: 0 오프닝, 1 전투, 2 우편, 4 마무리)
create or replace function public.tutorial_advance(p_from integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_next integer;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  v_next := case p_from when 0 then 1 when 1 then 2 when 2 then 3 when 4 then 99 end;
  if v_next is null then raise exception 'invalid step'; end if;
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  update public.profiles set tutorial = v_next where id = v_uid and tutorial = p_from;
  return jsonb_build_object('state', public.get_state());
end $$;

-- 튜토리얼 첫 모집: 무료 10회, SSR 1명 보장. 한 번만
create or replace function public.tutorial_gacha()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_roll double precision;
  v_rarity text;
  v_char text;
  v_has_ssr boolean := false;
  v_new boolean;
  v_results jsonb := '[]'::jsonb;
  i integer;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  update public.profiles set tutorial = 4 where id = v_uid and tutorial = 3;
  if not found then raise exception 'tutorial done'; end if;

  for i in 1..10 loop
    v_roll := random();
    if v_roll < 0.03 then v_rarity := 'SSR';
    elsif v_roll < 0.20 then v_rarity := 'SR';
    else v_rarity := 'R';
    end if;
    if i = 10 and not v_has_ssr then v_rarity := 'SSR'; end if;
    if v_rarity = 'SSR' then v_has_ssr := true; end if;
    select c.id into v_char from public.characters c where c.rarity = v_rarity order by random() limit 1;
    v_new := public._give_character(v_uid, v_char);
    insert into public.pull_log (user_id, character_id, rarity) values (v_uid, v_char, v_rarity);
    v_results := v_results || jsonb_build_array(
      jsonb_build_object('character_id', v_char, 'rarity', v_rarity, 'is_new', v_new)
    );
  end loop;

  return jsonb_build_object('results', v_results, 'state', public.get_state());
end $$;

-- 천장 교환: 모집 포인트 200 → 픽업 캐릭터(상시 배너는 원하는 SSR)
create or replace function public.gacha_exchange(p_banner text, p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b record;
  v_new boolean;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into b from public.banners where id = p_banner;
  if not found then raise exception 'banner closed'; end if;
  if b.kind = 'pickup' and p_char is distinct from b.pickup_id then raise exception 'invalid character'; end if;
  if b.kind = 'standard' and not exists (
    select 1 from public.characters where id = p_char and rarity = 'SSR'
  ) then
    raise exception 'invalid character';
  end if;
  update public.user_banners set points = points - 200
   where user_id = v_uid and banner_id = p_banner and points >= 200;
  if not found then raise exception 'not enough points'; end if;
  v_new := public._give_character(v_uid, p_char);
  return jsonb_build_object('character_id', p_char, 'is_new', v_new, 'state', public.get_state());
end $$;

-- 레벨업: 경험치 아이템(소 200, 중 1000) 사용, 경험치 2당 크레딧 1. 최대 60레벨, 다음 레벨까지 50×레벨
create or replace function public.char_level_up(p_char text, p_exp_s integer, p_exp_m integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record;
  v_gain integer;
  v_level integer;
  v_exp integer;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_exp_s < 0 or p_exp_m < 0 or p_exp_s + p_exp_m = 0 then raise exception 'invalid amount'; end if;
  select * into c from public.user_characters where user_id = v_uid and character_id = p_char for update;
  if not found then raise exception 'not owned'; end if;
  if c.level >= 60 then raise exception 'max level'; end if;

  v_gain := p_exp_s * 200 + p_exp_m * 1000;
  perform public._take_item(v_uid, 'exp_s', p_exp_s);
  perform public._take_item(v_uid, 'exp_m', p_exp_m);
  perform public._spend_credits(v_uid, (v_gain + 1) / 2);

  v_level := c.level;
  v_exp := c.exp + v_gain;
  while v_level < 60 and v_exp >= 50 * v_level loop
    v_exp := v_exp - 50 * v_level;
    v_level := v_level + 1;
  end loop;
  if v_level >= 60 then v_exp := 0; end if;

  update public.user_characters set level = v_level, exp = v_exp
   where user_id = v_uid and character_id = p_char;
  perform public._bump(v_uid, 'level_up', v_level - c.level);
  return jsonb_build_object('level', v_level, 'gained', v_level - c.level, 'state', public.get_state());
end $$;

-- 돌파: 돌파 재료 1 + 크레딧 3000×(다음 단계). 최대 R 5 / SR 6 / SSR 8
create or replace function public.char_breakthrough(p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record;
  v_rarity text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into c from public.user_characters where user_id = v_uid and character_id = p_char for update;
  if not found then raise exception 'not owned'; end if;
  select rarity into v_rarity from public.characters where id = p_char;
  if c.breakthrough >= public._max_bt(v_rarity) then raise exception 'max breakthrough'; end if;
  if c.shards < 1 then raise exception 'not enough shards'; end if;
  perform public._spend_credits(v_uid, 3000 * (c.breakthrough + 1));
  update public.user_characters set breakthrough = breakthrough + 1, shards = shards - 1
   where user_id = v_uid and character_id = p_char;
  perform public._bump(v_uid, 'breakthrough', 1);
  return jsonb_build_object('breakthrough', c.breakthrough + 1, 'state', public.get_state());
end $$;

-- 전용 무기: 5돌파에 해금(무기 재료 5 + 크레딧 10000), 이후 강화(재료 2×레벨+2, 크레딧 3000×레벨), 최대 10
create or replace function public.weapon_enhance(p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into c from public.user_characters where user_id = v_uid and character_id = p_char for update;
  if not found then raise exception 'not owned'; end if;
  if c.breakthrough < 5 then raise exception 'weapon locked'; end if;
  if c.weapon_level >= 10 then raise exception 'max weapon'; end if;
  if c.weapon_level = 0 then
    perform public._take_item(v_uid, 'wmat', 5);
    perform public._spend_credits(v_uid, 10000);
  else
    perform public._take_item(v_uid, 'wmat', 2 * c.weapon_level + 2);
    perform public._spend_credits(v_uid, 3000 * c.weapon_level);
  end if;
  update public.user_characters set weapon_level = weapon_level + 1
   where user_id = v_uid and character_id = p_char;
  return jsonb_build_object('weapon_level', c.weapon_level + 1, 'state', public.get_state());
end $$;

-- 임무 보상 받기 (p_id가 null이면 받을 수 있는 것 전부)
create or replace function public.mission_claim(p_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d record;
  v_rewards jsonb := '[]'::jsonb;
  v_pass integer;
  v_done boolean;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  -- 일일 임무를 받으면 '일일 모두 완료'가 이어서 받을 수 있게 되므로 몇 번 반복
  for v_pass in 1..3 loop
    v_done := true;
    for d in
      select md.* from public.mission_defs md
        join public.user_missions um
          on um.mission_id = md.id and um.user_id = v_uid and um.period_key = public._period_key(md.period)
       where um.progress >= md.target and not um.claimed
         and (p_id is null or md.id = p_id)
       order by md.period, md.sort
    loop
      update public.user_missions set claimed = true
       where user_id = v_uid and mission_id = d.id and period_key = public._period_key(d.period);
      perform public._grant(v_uid, d.reward);
      v_rewards := v_rewards || jsonb_build_array(d.reward);
      if d.kind = 'daily_claim' then
        perform public._bump(v_uid, 'daily_all', 1);
      elsif d.period = 'daily' then
        perform public._bump(v_uid, 'daily_claim', 1);
      end if;
      v_done := false;
    end loop;
    exit when v_done or p_id is not null;
  end loop;
  if jsonb_array_length(v_rewards) = 0 then raise exception 'nothing to claim'; end if;
  return jsonb_build_object('rewards', v_rewards, 'state', public.get_state());
end $$;

-- 우편함 목록 (최근 50개)
create or replace function public.mail_list()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  return coalesce((
    select jsonb_agg(x order by x.created_at desc) from (
      select m.id, m.title, m.body, m.rewards, m.created_at, m.expires_at,
             exists (select 1 from public.mail_claims c where c.mail_id = m.id and c.user_id = v_uid) as claimed
        from public.mails m
       where (m.user_id = v_uid or m.user_id is null)
         and (m.expires_at is null or m.expires_at > now())
       order by m.created_at desc
       limit 50
    ) x
  ), '[]'::jsonb);
end $$;

-- 우편 받기 (p_id가 null이면 전부)
create or replace function public.mail_claim(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  m record;
  v_rewards jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  for m in
    select * from public.mails ml
     where (ml.user_id = v_uid or ml.user_id is null)
       and (ml.expires_at is null or ml.expires_at > now())
       and (p_id is null or ml.id = p_id)
       and not exists (select 1 from public.mail_claims c where c.mail_id = ml.id and c.user_id = v_uid)
  loop
    insert into public.mail_claims (user_id, mail_id) values (v_uid, m.id);
    perform public._grant(v_uid, m.rewards);
    v_rewards := v_rewards || jsonb_build_array(m.rewards);
  end loop;
  if jsonb_array_length(v_rewards) = 0 then raise exception 'nothing to claim'; end if;
  return jsonb_build_object('rewards', v_rewards, 'mails', public.mail_list(), 'state', public.get_state());
end $$;

-- ============ 4. 권한 ============
-- 내부 도우미는 아무도 직접 못 부름 (서버 함수 안에서만 사용)
revoke all on function public._stamina(uuid) from public, anon, authenticated;
revoke all on function public._grant(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._take_item(uuid, text, integer) from public, anon, authenticated;
revoke all on function public._spend_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public._period_key(text) from public, anon, authenticated;
revoke all on function public._bump(uuid, text, integer) from public, anon, authenticated;
revoke all on function public._stage_reward(integer) from public, anon, authenticated;
revoke all on function public._att_rewards() from public, anon, authenticated;
revoke all on function public._max_bt(text) from public, anon, authenticated;
revoke all on function public._give_character(uuid, text) from public, anon, authenticated;

-- 앱(로그인한 플레이어)이 부르는 함수
revoke all on function public.get_state() from public, anon;
revoke all on function public.claim_attendance() from public, anon;
revoke all on function public.stage_start(integer) from public, anon;
revoke all on function public.stage_finish(bigint, boolean, integer, integer) from public, anon;
revoke all on function public.stage_sweep(integer, integer) from public, anon;
revoke all on function public.gacha_pull(text, integer) from public, anon;
revoke all on function public.gacha_exchange(text, text) from public, anon;
revoke all on function public.char_level_up(text, integer, integer) from public, anon;
revoke all on function public.char_breakthrough(text) from public, anon;
revoke all on function public.weapon_enhance(text) from public, anon;
revoke all on function public.mission_claim(text) from public, anon;
revoke all on function public.mail_list() from public, anon;
revoke all on function public.mail_claim(bigint) from public, anon;
revoke all on function public.tutorial_advance(integer) from public, anon;
revoke all on function public.tutorial_gacha() from public, anon;
grant execute on function public.tutorial_advance(integer) to authenticated;
grant execute on function public.tutorial_gacha() to authenticated;
grant execute on function public.get_state() to authenticated;
grant execute on function public.claim_attendance() to authenticated;
grant execute on function public.stage_start(integer) to authenticated;
grant execute on function public.stage_finish(bigint, boolean, integer, integer) to authenticated;
grant execute on function public.stage_sweep(integer, integer) to authenticated;
grant execute on function public.gacha_pull(text, integer) to authenticated;
grant execute on function public.gacha_exchange(text, text) to authenticated;
grant execute on function public.char_level_up(text, integer, integer) to authenticated;
grant execute on function public.char_breakthrough(text) to authenticated;
grant execute on function public.weapon_enhance(text) to authenticated;
grant execute on function public.mission_claim(text) to authenticated;
grant execute on function public.mail_list() to authenticated;
grant execute on function public.mail_claim(bigint) to authenticated;

-- 예전 앱용 보상 함수는 막음(쿨타임만 있어 반복 획득이 가능했음). 새 앱은 stage_start/finish 사용
revoke all on function public.claim_stage_reward(integer, integer) from authenticated;

-- ============ 5. 데이터 ============
insert into public.mission_defs (id, period, kind, target, title, reward, sort) values
  ('d_login', 'daily', 'login', 1, '접속하기', '{"stamina":20}', 1),
  ('d_stage', 'daily', 'stage_clear', 3, '스테이지 3회 클리어(소탕 포함)', '{"credits":3000}', 2),
  ('d_gacha', 'daily', 'gacha_pull', 1, '모집 1회', '{"gems":30}', 3),
  ('d_level', 'daily', 'level_up', 1, '캐릭터 레벨 1 올리기', '{"items":{"exp_s":5}}', 4),
  ('d_all', 'daily', 'daily_claim', 4, '일일 임무 모두 완료', '{"gems":100,"stamina":30}', 9),
  ('w_stage', 'weekly', 'stage_clear', 30, '스테이지 30회 클리어', '{"gems":200}', 1),
  ('w_gacha', 'weekly', 'gacha_pull', 20, '모집 20회', '{"gems":200}', 2),
  ('w_level', 'weekly', 'level_up', 10, '캐릭터 레벨 10 올리기', '{"items":{"exp_m":5}}', 3),
  ('w_bt', 'weekly', 'breakthrough', 1, '돌파 1회', '{"items":{"wmat":5}}', 4),
  ('w_daily', 'weekly', 'daily_all', 5, '일일 임무 5일 완료', '{"gems":400}', 9)
on conflict (id) do update set
  period = excluded.period, kind = excluded.kind, target = excluded.target,
  title = excluded.title, reward = excluded.reward, sort = excluded.sort;

insert into public.banners (id, name, kind, pickup_id, starts_at, ends_at, sort) values
  ('standard', '상시 모집', 'standard', null, now(), null, 2),
  ('pickup_c07', '용기사 카이 픽업', 'pickup', 'c07', now(), now() + interval '14 days', 1)
on conflict (id) do nothing;

insert into public.mails (user_id, title, body, rewards, expires_at)
select null, '아르투아에 오신 걸 환영해요',
       '모험을 시작하는 데 쓰세요. 레벨업·돌파·전용 무기로 캐릭터를 키워 보세요.',
       '{"gems":3000,"credits":20000,"items":{"exp_m":10,"wmat":5}}'::jsonb,
       now() + interval '30 days'
 where not exists (select 1 from public.mails where title = '아르투아에 오신 걸 환영해요');
