-- 아르투아 v5: 3장 '가라앉은 성'(11~15) + 4장 '하늘의 끝'(16~20)
-- Supabase SQL Editor에 통째로 붙여넣어 실행 (v2.sql, v3.sql을 먼저 실행한 프로젝트 기준). 여러 번 실행해도 안전합니다.
-- v4.sql의 내용을 모두 포함하므로 v4는 실행하지 않아도 됩니다 (이미 실행했어도 괜찮아요).
--
-- 바꾸는 것: 출격할 수 있는 스테이지를 20까지 늘리고, 하드 11~20이 주는 조각 주인을 정합니다.
-- 보상·별 판정(stage_finish, _stage_reward)은 스테이지 번호로 계산하는 식이라 그대로 둡니다.
-- 실행 전에도 앱은 정상이고, 3·4장 출격만 "서버 업데이트가 필요해요"로 막힙니다.

-- 노멀 출격 (v2의 stage_start와 같고 최대 스테이지만 20)
create or replace function public.stage_start(p_stage integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_run bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_stage < 1 or p_stage > 20 then raise exception 'invalid stage'; end if;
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

-- 출격 v3 (v3의 stage_start_v3와 같고 최대 스테이지만 20)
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

  if p_stage < 1 or p_stage > 20 then raise exception 'invalid stage'; end if;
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

-- 하드 스테이지가 주는 조각의 주인 (11~15: 루·미아·토토·단·아리, 16~20: 세라·리나·카이·루·아리)
create or replace function public._hard_char(p_stage integer)
returns text language sql immutable set search_path = '' as $$
  select (array['c01','c02','c03','c04','c05','c06','c07','c08','c07','c08','c01','c02','c03','c04','c08','c05','c06','c07','c01','c08'])[p_stage]
$$;

revoke all on function public._hard_char(integer) from public, anon, authenticated;
revoke all on function public.stage_start(integer) from public, anon;
revoke all on function public.stage_start_v3(integer, text, boolean) from public, anon;
grant execute on function public.stage_start(integer) to authenticated;
grant execute on function public.stage_start_v3(integer, text, boolean) to authenticated;
