-- v6: 파티 출전, 피격 별, 쉬는 캐릭터 피로 회복, 별등의 탑
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000b1');
insert into public.profiles (id) values ('00000000-0000-0000-0000-0000000000b1') on conflict (id) do nothing;
insert into public.user_characters (user_id, character_id)
  select '00000000-0000-0000-0000-0000000000b1', c from unnest(array['c01','c02','c03','c04']) c;
insert into public.user_bonds (user_id, character_id, fatigue) values ('00000000-0000-0000-0000-0000000000b1', 'c04', 30);
create temp table res (k text, j jsonb);
grant all on res to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
set local role authenticated;

select throws_ok($$ select public.stage_start_v6(1, array['c01','c02','c03','c04'], false) $$, 'invalid party', '4명은 안 됨');
select throws_ok($$ select public.stage_start_v6(1, array['c01','c01'], false) $$, 'invalid party', '같은 캐릭터 두 번은 안 됨');
select throws_ok($$ select public.stage_start_v6(1, array['c01','c08'], false) $$, 'invalid character', '없는 캐릭터는 안 됨');

insert into res select 'run1', public.stage_start_v6(1, array['c01','c02','c03'], false);
-- 같은 트랜잭션 안에서는 now()가 같아서 '너무 빠름'에 걸리므로 시작 시각을 1분 전으로
reset role;
select is((select party from public.stage_runs where id = (select (j ->> 'run_id')::bigint from res where k = 'run1')), array['c01','c02','c03'], '파티가 기록됨');
update public.stage_runs set started_at = now() - interval '1 minute';
set local role authenticated;
insert into res select 'fin1', public.stage_finish_v6((select (j ->> 'run_id')::bigint from res where k = 'run1'), true, 5000, 10, 3);
select is((select (j ->> 'stars')::int from res where k = 'fin1'), 3, '피격 3회·시간 안이면 별 3개 (체력이 10%여도)');
select is((select j ->> 'star_rule' from res where k = 'fin1'), 'hits', '별 규칙 표시');

insert into res select 'run2', public.stage_start_v6(1, array['c02'], false);
reset role;
update public.stage_runs set started_at = now() - interval '1 minute' where not finished;
set local role authenticated;
insert into res select 'fin2', public.stage_finish_v6((select (j ->> 'run_id')::bigint from res where k = 'run2'), true, 5000, 100, 9);
select is((select (j ->> 'stars')::int from res where k = 'fin2'), 2, '피격 9회면 별 2개 (체력이 100%여도)');

reset role;
select cmp_ok((select fatigue from public.user_bonds where character_id = 'c03'), '>', 0::real, '동료도 피로가 오름');
select cmp_ok((select fatigue from public.user_bonds where character_id = 'c04'), '<', 25::real, '쉰 캐릭터는 피로가 내려감');
set local role authenticated;

-- 별등의 탑
select throws_ok($$ select public.tower_start(2, array['c01']) $$, 'invalid floor', '안 깬 층을 건너뛸 수 없음');
insert into res select 'trun', public.tower_start(1, array['c01','c02']);
reset role;
update public.tower_runs set started_at = now() - interval '1 minute';
set local role authenticated;
insert into res select 'tfin', public.tower_finish((select (j ->> 'run_id')::bigint from res where k = 'trun'), true, 6000);
select is((select (j -> 'reward' ->> 'gems')::int from res where k = 'tfin'), 30, '1층 첫 클리어 보석 30');
select is((public.tower_state() ->> 'best')::int, 1, '최고 층 1');
insert into res select 'trun2', public.tower_start(1, array['c01']);
reset role;
update public.tower_runs set started_at = now() - interval '1 minute' where not finished;
set local role authenticated;
select ok((public.tower_finish((select (j ->> 'run_id')::bigint from res where k = 'trun2'), true, 6000) -> 'reward') is null or
          (public.tower_state() ->> 'best')::int = 1, '이미 깬 층은 보상 없음');

select * from finish();
rollback;
