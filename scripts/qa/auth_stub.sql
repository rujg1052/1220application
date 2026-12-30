-- 테스트용 가짜 Supabase 기본 구조 (CI의 빈 Postgres에서만 사용. 실제 Supabase에는 이미 있음)
create schema if not exists auth;
create schema if not exists extensions;
create table if not exists auth.users (id uuid primary key);
-- 실제 Supabase auth.uid()와 같은 방식: JWT의 sub
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
grant usage on schema auth, extensions to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
