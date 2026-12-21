-- 아르투아 개발자 모드 + 시험용 보석 우편
-- Supabase SQL Editor에 통째로 붙여넣어 실행 (v2.sql을 먼저 실행한 프로젝트 기준). 여러 번 실행해도 안전합니다.
--
-- ★ 실행 전에 아래 '여기에-비밀번호' 를 나만 아는 비밀번호로 바꾸세요. (바꾸지 않으면 개발자 모드가 열리지 않아요)
--   앱 로비 왼쪽 아래의 버전 글자를 5번 누르면 비밀번호 창이 뜨고, 맞히면 그 기기(계정)가 개발자가 됩니다.
--   개발자 계정만 보석·크레딧·스태미나·재료·캐릭터를 자유롭게 넣을 수 있어요. 다른 플레이어는 못 써요.
--   비밀번호를 바꾸려면 이 파일의 값을 바꿔 다시 실행하면 됩니다(이미 개발자인 계정은 그대로).

-- ============ 1. 표 (앱에서는 읽을 수도 없음) ============
create table if not exists public.dev_config (
  key text primary key,
  value text not null
);
create table if not exists public.dev_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.dev_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.dev_config enable row level security;
alter table public.dev_users enable row level security;
alter table public.dev_attempts enable row level security;
revoke all on public.dev_config, public.dev_users, public.dev_attempts from public, anon, authenticated;

insert into public.dev_config (key, value) values ('passcode', '여기에-비밀번호')
on conflict (key) do update set value = excluded.value;

-- ============ 2. 함수 ============
-- 이 계정이 개발자인지
create or replace function public.dev_status()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return jsonb_build_object('is_dev', exists (select 1 from public.dev_users where user_id = auth.uid()));
end $$;

-- 비밀번호로 개발자 모드 열기 (틀리면 1시간에 5번까지)
create or replace function public.dev_unlock(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_pass text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.dev_users where user_id = v_uid) then
    return jsonb_build_object('is_dev', true);
  end if;
  if (select count(*) from public.dev_attempts where user_id = v_uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'dev too many tries';
  end if;
  select value into v_pass from public.dev_config where key = 'passcode';
  if v_pass is null or v_pass = '여기에-비밀번호' or length(v_pass) < 4 then
    raise exception 'dev passcode not set';
  end if;
  if p_code is distinct from v_pass then
    insert into public.dev_attempts (user_id) values (v_uid);
    raise exception 'dev wrong passcode';
  end if;
  insert into public.dev_users (user_id) values (v_uid) on conflict do nothing;
  return jsonb_build_object('is_dev', true);
end $$;

-- 개발자 계정에 재화·재료 넣기. p_reward 형식은 우편 보상과 같음:
--   {"gems":n,"credits":n,"stamina":n,"items":{"exp_s":n,"exp_m":n,"wmat":n}}
-- p_char를 주면 그 캐릭터도 하나 줌 (이미 있으면 돌파 재료 +1)
create or replace function public.dev_grant(p_reward jsonb, p_char text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.dev_users where user_id = v_uid) then
    raise exception 'dev only';
  end if;
  -- 실수로 숫자가 넘치지 않게 한 번에 100만까지
  if coalesce((p_reward ->> 'gems')::bigint, 0) not between 0 and 1000000
     or coalesce((p_reward ->> 'credits')::bigint, 0) not between 0 and 1000000
     or coalesce((p_reward ->> 'stamina')::bigint, 0) not between 0 and 1000 then
    raise exception 'dev amount too big';
  end if;
  perform public._grant(v_uid, p_reward);
  if p_char is not null then
    if not exists (select 1 from public.characters where id = p_char) then raise exception 'dev unknown character'; end if;
    perform public._give_character(v_uid, p_char);
  end if;
  return jsonb_build_object('state', public.get_state());
end $$;

revoke all on function public.dev_status() from public, anon;
revoke all on function public.dev_unlock(text) from public, anon;
revoke all on function public.dev_grant(jsonb, text) from public, anon;
grant execute on function public.dev_status() to authenticated;
grant execute on function public.dev_unlock(text) to authenticated;
grant execute on function public.dev_grant(jsonb, text) to authenticated;

-- ============ 3. 시험용 보석 우편 (모든 플레이어, 한 번만 들어감) ============
insert into public.mails (user_id, title, body, rewards, expires_at)
select null,
       '새 화면 기념 시험용 보급품',
       '화면이 새로 바뀌었어요. 모집·육성을 마음껏 시험해 보세요.',
       '{"gems": 30000, "credits": 200000, "stamina": 120, "items": {"exp_m": 30, "wmat": 20}}'::jsonb,
       now() + interval '30 days'
 where not exists (select 1 from public.mails where title = '새 화면 기념 시험용 보급품');
