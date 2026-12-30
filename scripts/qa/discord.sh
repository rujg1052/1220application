#!/usr/bin/env bash
# 디스코드 웹훅으로 실패 알림 + 스크린샷 (최대 8장). 웹훅 주소는 Secret DISCORD_WEBHOOK.
#   사용: DISCORD_WEBHOOK=... bash scripts/qa/discord.sh "<제목>" "<본문 파일 또는 문자열>" [스크린샷 폴더...]
set -uo pipefail
if [ -z "${DISCORD_WEBHOOK:-}" ]; then
  echo "::warning::DISCORD_WEBHOOK Secret이 없어 디스코드 알림을 건너뜀"
  exit 0
fi
title="$1"; body="$2"; shift 2
[ -f "$body" ] && body=$(cat "$body")
# 디스코드 메시지 한도 2000자
content=$(printf '%s\n%s' "$title" "$body" | head -c 1900)
args=()
i=0
# 실패 화면을 먼저, 그다음 나머지 스크린샷
for f in $(ls -1 "$@" 2>/dev/null | grep -i 'FAIL.*\.png$'; ls -1 "$@" 2>/dev/null | grep -iv 'FAIL' | grep '\.png$'); do
  [ $i -ge 8 ] && break
  path=$(for d in "$@"; do [ -f "$d/$f" ] && echo "$d/$f" && break; done)
  [ -n "$path" ] || continue
  args+=(-F "files[$i]=@$path")
  i=$((i + 1))
done
payload=$(jq -n --arg c "$content" '{content: $c, username: "아르투아 QA"}')
code=$(curl -sS -o /tmp/discord.out -w '%{http_code}' --form-string "payload_json=$payload" "${args[@]}" "$DISCORD_WEBHOOK")
echo "discord: HTTP $code (스크린샷 ${i}장)"
