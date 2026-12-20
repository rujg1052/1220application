-- 가챠 게임 서버 스키마 (Supabase SQL Editor에 통째로 붙여넣어 한 번 실행)
-- 원칙: 재화 변경과 뽑기 결과는 모두 서버 함수(security definer) 안에서만 일어남.
--       클라이언트는 자기 데이터를 읽기만 할 수 있음(RLS).

-- 1) 캐릭터 도감 (등급만 서버가 관리, 능력치/그림은 앱이 가짐)
create table if not exists public.characters (
  id text primary key,
  name text not null,
  rarity text not null check (rarity in ('R', 'SR', 'SSR'))
);

-- 2) 플레이어 정보
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  gems integer not null default 1000 check (gems >= 0),
  last_reward_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3) 보유 캐릭터
create table if not exists public.user_characters (
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null references public.characters (id),
  count integer not null default 1,
  obtained_at timestamptz not null default now(),
  primary key (user_id, character_id)
);

-- 4) 뽑기 기록
create table if not exists public.pull_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null references public.characters (id),
  rarity text not null,
  created_at timestamptz not null default now()
);

-- 앱(anon/authenticated)에 읽기 권한만 부여 (새 프로젝트는 자동으로 주지 않음)
grant usage on schema public to anon, authenticated;
grant select on public.characters to anon, authenticated;
grant select on public.profiles, public.user_characters, public.pull_log to authenticated;

-- RLS: 읽기만 허용, 쓰기 정책은 두지 않음
alter table public.characters enable row level security;
alter table public.profiles enable row level security;
alter table public.user_characters enable row level security;
alter table public.pull_log enable row level security;

drop policy if exists "characters readable" on public.characters;
create policy "characters readable" on public.characters
  for select to anon, authenticated using (true);

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "own characters" on public.user_characters;
create policy "own characters" on public.user_characters
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own pulls" on public.pull_log;
create policy "own pulls" on public.pull_log
  for select to authenticated using ((select auth.uid()) = user_id);

-- 새 계정이 생기면 프로필(시작 재화 1000)을 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 뽑기: 1회 100, 10회 900. 확률 SSR 3% / SR 17% / R 80%. 10회는 SR 이상 1개 보장.
create or replace function public.pull_gacha(p_count integer)
returns table (character_id text, rarity text, is_new boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_cost integer;
  v_roll double precision;
  v_rarity text;
  v_char text;
  v_has_sr boolean := false;
  v_new boolean;
  i integer;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;

  if p_count = 1 then
    v_cost := 100;
  elsif p_count = 10 then
    v_cost := 900;
  else
    raise exception 'invalid count';
  end if;

  -- 예전 계정에 프로필이 없으면 만들어 둠
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;

  update public.profiles set gems = gems - v_cost
   where id = v_uid and gems >= v_cost;
  if not found then
    raise exception 'not enough gems';
  end if;

  for i in 1..p_count loop
    v_roll := random();
    if v_roll < 0.03 then
      v_rarity := 'SSR';
    elsif v_roll < 0.20 then
      v_rarity := 'SR';
    else
      v_rarity := 'R';
    end if;

    if p_count = 10 and i = 10 and not v_has_sr and v_rarity = 'R' then
      v_rarity := 'SR';
    end if;
    if v_rarity <> 'R' then
      v_has_sr := true;
    end if;

    select c.id into v_char
      from public.characters c
     where c.rarity = v_rarity
     order by random()
     limit 1;

    insert into public.user_characters as uc (user_id, character_id)
    values (v_uid, v_char)
    on conflict (user_id, character_id) do update set count = uc.count + 1
    returning (xmax = 0) into v_new;

    insert into public.pull_log (user_id, character_id, rarity)
    values (v_uid, v_char, v_rarity);

    character_id := v_char;
    rarity := v_rarity;
    is_new := v_new;
    return next;
  end loop;
end;
$$;

-- 스테이지 보상: 스테이지별 고정 보상, 20초에 한 번만, 너무 빠른 클리어는 거부
create or replace function public.claim_stage_reward(p_stage integer, p_clear_ms integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_reward integer;
  v_gems integer;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if p_stage < 1 or p_stage > 5 then
    raise exception 'invalid stage';
  end if;
  if p_clear_ms < 3000 then
    raise exception 'too fast';
  end if;

  v_reward := 50 + p_stage * 30;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;

  update public.profiles
     set gems = gems + v_reward, last_reward_at = now()
   where id = v_uid
     and (last_reward_at is null or last_reward_at < now() - interval '20 seconds')
  returning gems into v_gems;

  if not found then
    raise exception 'reward cooldown';
  end if;
  return v_gems;
end;
$$;

revoke all on function public.pull_gacha(integer) from public, anon;
revoke all on function public.claim_stage_reward(integer, integer) from public, anon;
grant execute on function public.pull_gacha(integer) to authenticated;
grant execute on function public.claim_stage_reward(integer, integer) to authenticated;

-- 캐릭터 도감 (앱의 src/game/characters.ts와 id가 같아야 함)
insert into public.characters (id, name, rarity) values
  ('c01', '견습 검사 루', 'R'),
  ('c02', '숲의 궁수 미아', 'R'),
  ('c03', '견습 마법사 토토', 'R'),
  ('c04', '방패병 단', 'R'),
  ('c05', '바람술사 세라', 'SR'),
  ('c06', '얼음 마녀 리나', 'SR'),
  ('c07', '용기사 카이', 'SSR'),
  ('c08', '별빛 성녀 아리', 'SSR')
on conflict (id) do update set name = excluded.name, rarity = excluded.rarity;
