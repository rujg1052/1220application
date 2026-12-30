#!/usr/bin/env bash
# DB 테스트: 빈 Postgres에 schema → v2 → migrations(두 번: 다시 실행해도 안전한지) 를 깔고 pgTAP 테스트를 돌림.
#   사용: PGHOST=... PGPORT=... PGUSER=postgres bash scripts/qa/db-test.sh
#   필요: psql, pg_prove, pgtap 확장 (Ubuntu: apt install postgresql-16-pgtap)
# 실제 Supabase 프로젝트에서는 `supabase test db` 로 supabase/tests 를 그대로 돌릴 수 있어요.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${QA_DB:-artua_test}
LOG=${QA_LOG:-qa-out/db.log}
mkdir -p "$(dirname "$LOG")"
: > "$LOG"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >>"$LOG" 2>&1
run() { echo "== $1" >>"$LOG"; psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$1" >>"$LOG" 2>&1 || { echo "SQL 실패: $1 (자세한 내용: $LOG)"; tail -n 20 "$LOG"; exit 1; }; }
run scripts/qa/auth_stub.sql
psql -q -d "$DB" -c "create extension if not exists pgtap with schema extensions" >>"$LOG" 2>&1
psql -q -d "$DB" -c "alter database $DB set search_path = \"\$user\", public, extensions" >>"$LOG" 2>&1
run supabase/schema.sql
run supabase/v2.sql
for pass in 1 2; do
  for f in supabase/migrations/*.sql; do run "$f"; done
done
echo "스키마 적용 OK (migrations 두 번 실행)"
pg_prove -d "$DB" --ext .sql -r supabase/tests 2>&1 | tee -a "$LOG"
