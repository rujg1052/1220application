-- schema.sql을 이미 실행한 프로젝트에 추가로 한 번 실행 (앱이 자기 데이터를 읽을 수 있게 읽기 권한만 부여)
grant usage on schema public to anon, authenticated;
grant select on public.characters to anon, authenticated;
grant select on public.profiles, public.user_characters, public.pull_log to authenticated;
