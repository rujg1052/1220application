# 자동 QA

push(dev·main)나 PR마다 GitHub Actions(`.github/workflows/deploy.yml`)가 아래를 돌리고, **하나라도 실패하면 OTA 배포를 하지 않아요.**
실패하면 디스코드로 스크린샷과 로그 요약이 와요.

```
[test] [db-test] [web-smoke] ──> [review] ──> [migrate] ──> [update(OTA)]
                         실패하면 ──> [notify(디스코드)]
```

| 단계 | 하는 일 | 로컬에서 돌리기 |
|---|---|---|
| test | tsc, Jest (`tests/`): 모집 확률 20만 회 시뮬레이션, 천장 100회, 픽업 보장, 10연차 SR 보장, 지도·스토리 무결성, 전투 엔진, 화면 규칙(TS)과 서버 규칙(SQL)이 같은지, migrations가 원본 SQL과 같은지 | `npx jest` · `npx tsc --noEmit -p tests` |
| db-test | 빈 Postgres 16에 schema → v2 → migrations(두 번)를 깔고 pgTAP (`supabase/tests/`): 보석 차감, 3000회 확률, 천장, 픽업 보장, 보석 부족 거절, RLS, 직접 수정 금지, 로그인 없이 호출 금지 | `bash scripts/qa/db-test.sh` (psql·pg_prove·pgtap 필요) |
| web-smoke | 웹 빌드를 Playwright로 열어 가짜 서버(?mock)로 로비·모험·전투·모집·캐릭터·튜토리얼을 눌러 보고 스크린샷. 화면 오류·빈 화면·안 보이는 버튼이면 실패 | `npx expo export -p web --output-dir qa-dist && node scripts/qa/web-smoke.mjs qa-dist qa-out/web` |
| review | **만든 쪽과 분리된 검수**: 소스를 받지 않고 `docs/qa/ACCEPTANCE.md`(완료 기준)와 스크린샷 결과만 보고 판단 | `node scripts/qa/review.mjs docs/qa/ACCEPTANCE.md qa-out/web` |
| migrate | `supabase/migrations`를 실제 DB에 `supabase db push` (적용된 것은 다시 안 함). Secret이 없으면 건너뜀 | — |
| update | EAS Update (dev → 시험용 앱, main → 실제 앱) | — |
| notify | 실패 시 디스코드 웹훅으로 실패 단계·로그 요약·스크린샷(실패 화면 먼저, 최대 8장) | `DISCORD_WEBHOOK=... bash scripts/qa/discord.sh 제목 본문 폴더` |

스크린샷·로그는 Actions 실행 화면 아래 **Artifacts**(qa-web 등)에서 받을 수 있고, 결과 표는 실행 요약(Summary)에 나와요.

## Ringo님이 직접 할 일 (GitHub → 저장소 Settings → Secrets and variables → Actions → New repository secret)

| 이름 | 값 | 없으면 |
|---|---|---|
| `DISCORD_WEBHOOK` | 디스코드 채널 설정 → 연동 → 웹후크 → 새 웹후크 → **웹후크 URL 복사** | 알림만 건너뜀 (경고 표시) |
| `SUPABASE_DB_URL` | Supabase 대시보드 → 프로젝트 → 상단 **Connect** → Connection string → **Session pooler** URI를 복사하고 `[YOUR-PASSWORD]`를 DB 비밀번호로 바꾼 것 (`postgresql://postgres.jurhylfgttloxanscpjf:비밀번호@aws-...pooler.supabase.com:5432/postgres`) | DB 자동 적용만 건너뜀. 그동안은 SQL Editor에서 손으로 실행 |

- DB 비밀번호를 모르면 Supabase → Project Settings → Database → **Reset database password**로 새로 정할 수 있어요 (앱은 비밀번호를 쓰지 않아서 바꿔도 앱은 그대로).
- 디스코드 알림을 휴대폰으로 받으려면 그 채널의 알림 설정을 "모든 메시지"로.

## 주의: dev와 실제 앱이 같은 DB

`SUPABASE_DB_URL`을 넣으면 **dev에 push해도 실제 DB가 바뀌어요** (사람 손 없이). 그래서:
- migration은 **여러 번 실행해도 안전하게**(create or replace, if not exists) 써야 하고, db-test가 두 번 실행해서 확인해요.
- 기존 함수·표를 지우거나 바꾸는 migration은 실제 앱이 깨질 수 있으니 넣지 마세요. 새 함수(_v4 등)를 더하는 방식으로.
- 안전하게 하려면 나중에 dev용 Supabase 프로젝트를 따로 만들고, dev 브랜치는 그쪽 URL을 쓰도록 나누는 걸 추천해요.

## 새 SQL을 추가할 때

1. `supabase/vN.sql`을 쓰고 (사람이 SQL Editor로 실행할 수도 있게 원본 유지)
2. 똑같은 내용을 `supabase/migrations/<날짜시각>_vN.sql`로 복사 (Jest가 둘이 같은지 검사)
3. 필요하면 `supabase/tests/`에 pgTAP 테스트 추가
- `schema.sql`, `v2.sql`은 이미 실제 DB에 있으므로 migrations에 넣지 않았어요 (db-test는 미리 깔고 시작).
- `dev.sql`(개발자 모드 비밀번호 포함)은 자동 적용하지 않아요.

## 휴대폰 화면 검사 (Maestro) — CI에서는 안 돌림

`.maestro/smoke.yaml`: 시험용 앱에서 로비 → 모험 → 1-1 출격 → 전투 → 캐릭터 → 모집 화면을 testID로 눌러 보고 스크린샷.
PC에 Maestro를 설치하고 휴대폰을 USB로 연결한 뒤 `maestro test .maestro/smoke.yaml`.

CI에 넣지 않은 이유:
- Android 에뮬레이터 + APK가 필요한데, APK를 매번 EAS로 빌드하면 무료 플랜(월 15회)을 금방 씀
- 에뮬레이터 부팅·실행에 한 번에 10분 이상, 자주 불안정함
- 같은 화면 흐름은 웹 빌드(web-smoke)로 매번 검사하고 있음. 네이티브만의 문제(설치, 권한, 성능)는 새 APK를 만들 때 Maestro로 한 번 돌려 확인하는 게 비용 대비 좋음
