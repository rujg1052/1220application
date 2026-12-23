-- 아르투아 v3: 확정 천장 · 픽업 확정 · 하드 스테이지(캐릭터 조각) · 호감도/피로도 · 간식
-- Supabase SQL Editor에 통째로 붙여넣어 실행 (v2.sql을 먼저 실행한 프로젝트 기준). 여러 번 실행해도 안전합니다.
--
-- ★ 지금 쓰는 함수(get_state, gacha_pull, stage_start, stage_finish …)는 하나도 바꾸지 않고, 새 함수(_v3)만 더합니다.
--   그래서 실행해도 휴대폰의 지금 앱(main)은 그대로 돌아가고, 새 기능은 이 함수를 부르는 새 앱(dev)에서만 보입니다.
--   표도 새로 만들거나 칸을 더하기만 해서 기존 데이터는 그대로예요.
--   (dev 앱과 실제 앱이 같은 서버를 써서, dev에서 얻은 보석·캐릭터는 실제 앱 계정에도 그대로 남습니다)

-- ============ 1. 표 ============
-- 배너별 천장: 마지막 SSR 이후 횟수, 픽업을 놓쳤는지(다음 SSR 픽업 확정)
create table if not exists public.user_pity (
  user_id uuid not null references auth.users (id) on delete cascade,
  banner_id text not null references public.banners (id) on delete cascade,
  count integer not null default 0,
  guarantee boolean not null default false,
  primary key (user_id, banner_id)
);

-- 호감도·피로도
create table if not exists public.user_bonds (
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null references public.characters (id),
  aff integer not null default 0,
  aff_paid integer not null default 1, -- 보상을 받은 ♥ 단계
  fatigue real not null default 0,
  fatigue_at timestamptz not null default now(),
  tap_day date,
  taps integer not null default 0,
  primary key (user_id, character_id)
);

-- 하드 스테이지 (1~10, 노멀 별 3개면 열림, 하루 3번 승리까지)
create table if not exists public.hard_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  stage integer not null,
  stars integer not null default 0,
  clears integer not null default 0,
  day date,
  wins_today integer not null default 0,
  primary key (user_id, stage)
);

alter table public.stage_runs add column if not exists char_id text;
alter table public.stage_runs add column if not exists hard boolean not null default false;

alter table public.user_pity enable row level security;
alter table public.user_bonds enable row level security;
alter table public.hard_progress enable row level security;
revoke all on public.user_pity, public.user_bonds, public.hard_progress from public, anon, authenticated;

-- ============ 2. 도우미 ============
create or replace function public._aff_level(p_aff integer)
returns integer language sql immutable set search_path = '' as $$
  select case when p_aff >= 100 then 5 when p_aff >= 60 then 4 when p_aff >= 30 then 3 when p_aff >= 10 then 2 else 1 end
$$;

-- 지금 피로 (시간당 12 회복)
create or replace function public._fatigue(p_uid uuid, p_char text)
returns real language sql stable set search_path = '' as $$
  select coalesce((
    select greatest(0, fatigue - extract(epoch from now() - fatigue_at) / 3600.0 * 12)::real
      from public.user_bonds where user_id = p_uid and character_id = p_char
  ), 0)::real
$$;

-- 호감도·피로 더하기. ♥ 단계가 처음 오르면 보석(♥2 50, ♥3 100, ♥4 150, ♥5 200). 받은 보석 수를 돌려줌
create or replace function public._bond_add(p_uid uuid, p_char text, p_aff integer, p_fatigue real)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_f real := public._fatigue(p_uid, p_char);
  b record;
  v_lv integer;
  v_gems integer := 0;
  i integer;
begin
  insert into public.user_bonds as ub (user_id, character_id, aff, fatigue, fatigue_at)
  values (p_uid, p_char, greatest(0, p_aff), least(100, greatest(0, p_fatigue)), now())
  on conflict (user_id, character_id) do update
    set aff = ub.aff + greatest(0, p_aff),
        fatigue = least(100, greatest(0, v_f + p_fatigue)),
        fatigue_at = now()
  returning * into b;
  v_lv := public._aff_level(b.aff);
  if v_lv > b.aff_paid then
    for i in (b.aff_paid + 1)..v_lv loop
      v_gems := v_gems + 50 * (i - 1);
    end loop;
    update public.user_bonds set aff_paid = v_lv where user_id = p_uid and character_id = p_char;
    perform public._grant(p_uid, jsonb_build_object('gems', v_gems));
  end if;
  return v_gems;
end $$;

-- 하드 스테이지가 주는 조각의 주인
create or replace function public._hard_char(p_stage integer)
returns text language sql immutable set search_path = '' as $$
  select (array['c01','c02','c03','c04','c05','c06','c07','c08','c07','c08'])[p_stage]
$$;

-- ============ 3. 앱이 부르는 함수 ============
create or replace function public.get_state_v3()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v jsonb;
begin
  v := public.get_state(); -- 로그인 확인·접속 임무도 여기서
  return v || jsonb_build_object(
    'v3', true,
    'bonds', coalesce((
      select jsonb_object_agg(character_id, jsonb_build_object(
        'aff', aff, 'fatigue', round(public._fatigue(v_uid, character_id)::numeric, 1),
        'taps', case when tap_day = v_today then taps else 0 end
      )) from public.user_bonds where user_id = v_uid
    ), '{}'::jsonb),
    'pity', coalesce((
      select jsonb_object_agg(banner_id, jsonb_build_object('count', count, 'guarantee', guarantee))
        from public.user_pity where user_id = v_uid
    ), '{}'::jsonb),
    'hard', coalesce((
      select jsonb_object_agg(stage::text, jsonb_build_object(
        'stars', stars, 'wins_today', case when day = v_today then wins_today else 0 end
      )) from public.hard_progress where user_id = v_uid
    ), '{}'::jsonb)
  );
end $$;

-- 모집 v3: gacha_pull과 같은 확률 + 100회째 SSR 확정 + 픽업을 놓치면 다음 SSR은 픽업 확정.
-- 천장 횟수는 배너마다 따로, SSR이 나오면 0으로. 200포인트 교환은 그대로(gacha_exchange)
create or replace function public.gacha_pull_v3(p_banner text, p_count integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b record;
  pt record;
  v_cost integer;
  v_roll double precision;
  v_rarity text;
  v_char text;
  v_has_sr boolean := false;
  v_new boolean;
  v_results jsonb := '[]'::jsonb;
  v_count integer;
  v_guar boolean;
  v_pity boolean;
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

  insert into public.user_pity (user_id, banner_id) values (v_uid, p_banner) on conflict do nothing;
  select * into pt from public.user_pity where user_id = v_uid and banner_id = p_banner for update;
  v_count := pt.count;
  v_guar := pt.guarantee;

  for i in 1..p_count loop
    v_count := v_count + 1;
    v_pity := false;
    v_roll := random();
    if v_roll < 0.03 then v_rarity := 'SSR';
    elsif v_roll < 0.20 then v_rarity := 'SR';
    else v_rarity := 'R';
    end if;
    if v_rarity <> 'SSR' and v_count >= 100 then
      v_rarity := 'SSR';
      v_pity := true;
    end if;
    if p_count = 10 and i = 10 and not v_has_sr and v_rarity = 'R' then
      v_rarity := 'SR';
    end if;
    if v_rarity <> 'R' then v_has_sr := true; end if;

    if v_rarity = 'SSR' and b.kind = 'pickup' and b.pickup_id is not null then
      if v_guar or random() < 0.5 then
        v_char := b.pickup_id;
        v_guar := false;
      else
        select c.id into v_char from public.characters c
         where c.rarity = 'SSR' and c.id <> b.pickup_id order by random() limit 1;
        if v_char is null then v_char := b.pickup_id; else v_guar := true; end if;
      end if;
    else
      select c.id into v_char from public.characters c where c.rarity = v_rarity order by random() limit 1;
    end if;
    if v_rarity = 'SSR' then v_count := 0; end if;

    v_new := public._give_character(v_uid, v_char);
    insert into public.pull_log (user_id, character_id, rarity) values (v_uid, v_char, v_rarity);
    v_results := v_results || jsonb_build_array(
      jsonb_build_object('character_id', v_char, 'rarity', v_rarity, 'is_new', v_new, 'pity', v_pity)
    );
  end loop;

  update public.user_pity set count = v_count, guarantee = v_guar where user_id = v_uid and banner_id = p_banner;
  insert into public.user_banners as ub (user_id, banner_id, points)
  values (v_uid, p_banner, p_count)
  on conflict (user_id, banner_id) do update set points = ub.points + excluded.points;
  perform public._bump(v_uid, 'gacha_pull', p_count);

  return jsonb_build_object('results', v_results, 'state', public.get_state_v3());
end $$;

-- 출격 v3: 누가 나가는지 기록. 하드는 노멀 별 3개 필요, 스태미나 20, 하루 3번 승리까지
create or replace function public.stage_start_v3(p_stage integer, p_char text, p_hard boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_run bigint;
  v jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.user_characters where user_id = v_uid and character_id = p_char) then
    raise exception 'invalid character';
  end if;
  if not p_hard then
    v := public.stage_start(p_stage);
    update public.stage_runs set char_id = p_char where id = (v ->> 'run_id')::bigint;
    return jsonb_build_object('run_id', v -> 'run_id', 'state', public.get_state_v3());
  end if;

  if p_stage < 1 or p_stage > 10 then raise exception 'invalid stage'; end if;
  if not exists (
    select 1 from public.stage_progress where user_id = v_uid and stage = p_stage and stars >= 3
  ) then
    raise exception 'need 3 stars';
  end if;
  if exists (
    select 1 from public.hard_progress where user_id = v_uid and stage = p_stage and day = v_today and wins_today >= 3
  ) then
    raise exception 'hard limit';
  end if;
  if public._stamina(v_uid) < 20 then raise exception 'not enough stamina'; end if;
  update public.profiles set stamina = stamina - 20 where id = v_uid;
  update public.stage_runs set finished = true where user_id = v_uid and not finished;
  insert into public.stage_runs (user_id, stage, char_id, hard) values (v_uid, p_stage, p_char, true) returning id into v_run;
  return jsonb_build_object('run_id', v_run, 'state', public.get_state_v3());
end $$;

-- 전투 끝 v3: 노멀은 stage_finish 그대로 + 호감도·피로. 하드는 조각·간식 보상
create or replace function public.stage_finish_v3(p_run bigint, p_won boolean, p_clear_ms integer, p_hp_pct integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  r record;
  v jsonb;
  v_par integer;
  v_stars integer;
  v_prev integer;
  v_reward jsonb;
  v_gems integer := 0;
  v_aff_gems integer := 0;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into r from public.stage_runs where id = p_run and user_id = v_uid;
  if not found then raise exception 'invalid run'; end if;

  if not r.hard then
    v := public.stage_finish(p_run, p_won, p_clear_ms, p_hp_pct);
    if r.char_id is not null and not coalesce((v ->> 'expired')::boolean, false) then
      v_aff_gems := public._bond_add(v_uid, r.char_id, case when p_won then 3 else 1 end, case when p_won then 18 else 26 end);
    end if;
    return v || jsonb_build_object('aff_gems', v_aff_gems, 'state', public.get_state_v3());
  end if;

  -- 하드
  select * into r from public.stage_runs where id = p_run and user_id = v_uid for update;
  if r.finished then raise exception 'invalid run'; end if;
  if r.started_at < now() - interval '30 minutes' then
    update public.stage_runs set finished = true where id = p_run;
    return jsonb_build_object('won', false, 'expired', true, 'state', public.get_state_v3());
  end if;
  if not p_won then
    update public.stage_runs set finished = true where id = p_run;
    update public.profiles set stamina = stamina + 10 where id = v_uid;
    v_aff_gems := public._bond_add(v_uid, r.char_id, 1, 26);
    return jsonb_build_object('won', false, 'refund', 10, 'aff_gems', v_aff_gems, 'state', public.get_state_v3());
  end if;
  if p_clear_ms < 3000
     or extract(epoch from now() - r.started_at) * 1000 < p_clear_ms * 0.8 - 2000 then
    raise exception 'too fast';
  end if;
  update public.stage_runs set finished = true where id = p_run;

  v_par := 60 + 8 * r.stage;
  v_stars := 1
    + case when p_hp_pct >= 50 then 1 else 0 end
    + case when p_clear_ms <= v_par * 1000 then 1 else 0 end;
  select stars into v_prev from public.hard_progress where user_id = v_uid and stage = r.stage;
  insert into public.hard_progress as hp (user_id, stage, stars, clears, day, wins_today)
  values (v_uid, r.stage, v_stars, 1, v_today, 1)
  on conflict (user_id, stage) do update
    set stars = greatest(hp.stars, excluded.stars), clears = hp.clears + 1,
        wins_today = case when hp.day = v_today then hp.wins_today + 1 else 1 end,
        day = v_today;

  -- 조각 2개(별 3개면 3개) + 간식 1 + 크레딧. 첫 클리어 보석
  v_reward := jsonb_build_object(
    'credits', 500 + 100 * r.stage,
    'items', jsonb_build_object('frag_' || public._hard_char(r.stage), case when v_stars = 3 then 3 else 2 end, 'snack', 1)
  );
  if v_prev is null then v_gems := 50 + 10 * r.stage; end if;
  if v_gems > 0 then v_reward := v_reward || jsonb_build_object('gems', v_gems); end if;
  perform public._grant(v_uid, v_reward);
  perform public._bump(v_uid, 'stage_clear', 1);
  v_aff_gems := public._bond_add(v_uid, r.char_id, 4, 22);

  return jsonb_build_object(
    'won', true, 'stars', v_stars, 'prev_stars', coalesce(v_prev, 0), 'par_sec', v_par,
    'reward', v_reward, 'aff_gems', v_aff_gems, 'state', public.get_state_v3()
  );
end $$;

-- 로비에서 말 걸기: 하루 5번까지 호감도 +1
create or replace function public.bond_tap(p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  b record;
  v_gems integer;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.user_characters where user_id = v_uid and character_id = p_char) then
    raise exception 'invalid character';
  end if;
  insert into public.user_bonds (user_id, character_id) values (v_uid, p_char) on conflict do nothing;
  select * into b from public.user_bonds where user_id = v_uid and character_id = p_char for update;
  if b.tap_day = v_today and b.taps >= 5 then
    return jsonb_build_object('counted', false);
  end if;
  update public.user_bonds
     set taps = case when tap_day = v_today then taps + 1 else 1 end, tap_day = v_today
   where user_id = v_uid and character_id = p_char;
  v_gems := public._bond_add(v_uid, p_char, 1, 0);
  return jsonb_build_object('counted', true, 'aff_gems', v_gems, 'state', public.get_state_v3());
end $$;

-- 간식 1개로 쉬게 하기: 피로 -50
create or replace function public.bond_rest(p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.user_characters where user_id = v_uid and character_id = p_char) then
    raise exception 'invalid character';
  end if;
  perform public._take_item(v_uid, 'snack', 1);
  perform public._bond_add(v_uid, p_char, 1, -50);
  return jsonb_build_object('state', public.get_state_v3());
end $$;

-- 조각 쓰기: 없는 캐릭터는 조각 30개로 영입, 있는 캐릭터는 조각 10개 → 돌파 재료 1
create or replace function public.frag_use(p_char text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_owned boolean;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.characters where id = p_char) then raise exception 'invalid character'; end if;
  v_owned := exists (select 1 from public.user_characters where user_id = v_uid and character_id = p_char);
  if v_owned then
    perform public._take_item(v_uid, 'frag_' || p_char, 10);
    update public.user_characters set shards = shards + 1 where user_id = v_uid and character_id = p_char;
  else
    perform public._take_item(v_uid, 'frag_' || p_char, 30);
    perform public._give_character(v_uid, p_char);
  end if;
  return jsonb_build_object('recruited', not v_owned, 'state', public.get_state_v3());
end $$;

-- ============ 4. 권한 ============
revoke all on function public._aff_level(integer) from public, anon, authenticated;
revoke all on function public._fatigue(uuid, text) from public, anon, authenticated;
revoke all on function public._bond_add(uuid, text, integer, real) from public, anon, authenticated;
revoke all on function public._hard_char(integer) from public, anon, authenticated;

revoke all on function public.get_state_v3() from public, anon;
revoke all on function public.gacha_pull_v3(text, integer) from public, anon;
revoke all on function public.stage_start_v3(integer, text, boolean) from public, anon;
revoke all on function public.stage_finish_v3(bigint, boolean, integer, integer) from public, anon;
revoke all on function public.bond_tap(text) from public, anon;
revoke all on function public.bond_rest(text) from public, anon;
revoke all on function public.frag_use(text) from public, anon;
grant execute on function public.get_state_v3() to authenticated;
grant execute on function public.gacha_pull_v3(text, integer) to authenticated;
grant execute on function public.stage_start_v3(integer, text, boolean) to authenticated;
grant execute on function public.stage_finish_v3(bigint, boolean, integer, integer) to authenticated;
grant execute on function public.bond_tap(text) to authenticated;
grant execute on function public.bond_rest(text) to authenticated;
grant execute on function public.frag_use(text) to authenticated;

-- ============ 5. 데이터 ============
-- 간식 꾸러미 (한 번만)
insert into public.mails (user_id, title, body, rewards, expires_at)
select null, '간식 꾸러미',
       '지친 동료에게 간식을 주면 피로가 풀려요. 캐릭터 정보의 ''마음''에서 쓸 수 있어요.',
       '{"items":{"snack":5}}'::jsonb,
       now() + interval '30 days'
 where not exists (select 1 from public.mails where title = '간식 꾸러미');
