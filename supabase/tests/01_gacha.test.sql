-- 모집: 보석 차감, 확률(대량), 천장 100회, 픽업 보장
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id) values ('00000000-0000-0000-0000-0000000000a1') on conflict (id) do nothing;
update public.profiles set gems = 2000000 where id = '00000000-0000-0000-0000-0000000000a1';
create temp table pulls (j jsonb);
grant all on pulls to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
set local role authenticated;

-- 1) 10연차는 보석 900
insert into pulls select public.gacha_pull_v3('standard', 10);
select is((select gems from public.profiles), 2000000 - 900, '10연차는 보석 900 차감');
select is(jsonb_array_length((select j -> 'results' from pulls)), 10, '10연차는 10명');

-- 2) 확률: 3000회 (10연차 300번)
truncate pulls;
do $$ begin for i in 1..300 loop insert into pulls select public.gacha_pull_v3('standard', 10); end loop; end $$;
create temp table rarities as select r ->> 'rarity' as rarity from pulls, jsonb_array_elements(j -> 'results') r;
select cmp_ok((select count(*) from rarities where rarity = 'SSR')::numeric / 3000, '>', 0.015, 'SSR 비율 1.5% 초과 (기대 약 3.15%)');
select cmp_ok((select count(*) from rarities where rarity = 'SSR')::numeric / 3000, '<', 0.05, 'SSR 비율 5% 미만');
select cmp_ok((select count(*) from rarities where rarity <> 'R')::numeric / 3000, '>', 0.15, 'SR 이상 비율 15% 초과 (기대 약 20% + 10연차 보정)');
select ok((select bool_and(exists (select 1 from jsonb_array_elements(j -> 'results') r where r ->> 'rarity' <> 'R')) from pulls), '모든 10연차에 SR 이상 하나 이상');

-- 3) 천장: 99회째까지 SSR이 없으면 100회째는 SSR
reset role;
update public.user_pity set count = 99, guarantee = false where banner_id = 'standard';
set local role authenticated;
select is((public.gacha_pull_v3('standard', 1) -> 'results' -> 0 ->> 'rarity'), 'SSR', '천장: 100회째 SSR 확정');

-- 4) 픽업 보장: 놓친 뒤에는 픽업 캐릭터 확정
reset role;
insert into public.user_pity (user_id, banner_id, count, guarantee)
values ('00000000-0000-0000-0000-0000000000a1', 'pickup_c07', 99, true)
on conflict (user_id, banner_id) do update set count = 99, guarantee = true;
set local role authenticated;
select is((public.gacha_pull_v3('pickup_c07', 1) -> 'results' -> 0 ->> 'character_id'), 'c07', '픽업을 놓친 다음 SSR은 픽업 캐릭터');

-- 5) 보석이 모자라면 거절, 보석은 그대로
reset role;
update public.profiles set gems = 50 where id = '00000000-0000-0000-0000-0000000000a1';
set local role authenticated;
select throws_ok($$ select public.gacha_pull_v3('standard', 1) $$, 'not enough gems', '보석이 모자라면 거절');
select is((select gems from public.profiles), 50, '거절되면 보석은 그대로');

select * from finish();
rollback;
