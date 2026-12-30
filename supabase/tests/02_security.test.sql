-- 보안: 남의 데이터는 안 보이고, 재화는 함수로만 바뀌고, 로그인 없이는 못 씀
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000b2');
insert into public.profiles (id, gems) values ('00000000-0000-0000-0000-0000000000b1', 1000), ('00000000-0000-0000-0000-0000000000b2', 1000)
on conflict (id) do update set gems = 1000;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
set local role authenticated;

select is((select count(*) from public.profiles)::int, 1, 'RLS: 내 프로필만 보임');
select is((select id from public.profiles), '00000000-0000-0000-0000-0000000000b1'::uuid, 'RLS: 보이는 건 내 것');
select throws_ok($$ update public.profiles set gems = 999999 $$, '42501', null, '보석을 직접 바꿀 수 없음 (함수로만)');
select throws_ok($$ insert into public.user_characters (user_id, character_id) values ('00000000-0000-0000-0000-0000000000b1', 'c07') $$, '42501', null, '캐릭터를 직접 넣을 수 없음');

-- 남의 이름으로 부를 수 없음: 함수는 항상 auth.uid() 기준
select lives_ok($$ select public.gacha_pull_v3('standard', 1) $$, '내 보석으로 1회 뽑기');
reset role;
select is((select gems from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'), 1000, '다른 사람 보석은 그대로');

set local role anon;
select throws_ok($$ select public.gacha_pull_v3('standard', 1) $$, '42501', null, '로그인 안 한 사용자는 모집 함수를 못 부름');

select * from finish();
rollback;
