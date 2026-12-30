// 검수 단계: docs/qa/ACCEPTANCE.md 표와 스크린샷 폴더만 보고 판단 (소스 코드는 안 봄, 의존성 없음)
//   사용: node scripts/qa/review.mjs <docs/qa/ACCEPTANCE.md> <qa-out/web>
import { readFileSync, readdirSync, statSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const [doc = 'docs/qa/ACCEPTANCE.md', dir = 'qa-out/web'] = process.argv.slice(2);
const rows = readFileSync(doc, 'utf8')
  .split('\n')
  .filter((l) => /^\| A\d+ /.test(l))
  .map((l) => l.split('|').map((c) => c.trim()))
  .map(([, id, flow, rule, shots]) => ({ id, flow, rule, shots: shots.split(',').map((s) => s.trim()).filter(Boolean) }));

const files = existsSync(dir) ? readdirSync(dir) : [];
let report = [];
try { report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')); } catch {}

const lines = ['## 검수 (완료 기준 문서 + 스크린샷만으로 판단)', '', '| 번호 | 기준 | 결과 |', '|---|---|---|'];
let ok = rows.length > 0;
for (const r of rows) {
  const problems = [];
  const flowResult = report.find((x) => x.name === r.flow);
  if (!flowResult) problems.push('흐름 결과 없음');
  else if (!flowResult.ok) problems.push('흐름 실패: ' + String(flowResult.error).split('\n')[0]);
  for (const s of r.shots) {
    const f = files.find((x) => x.startsWith(s) && x.endsWith('.png'));
    if (!f) problems.push(`스크린샷 없음: ${s}`);
    else if (statSync(join(dir, f)).size < 8000) problems.push(`빈 화면 의심: ${f}`);
  }
  if (problems.length) ok = false;
  lines.push(`| ${r.id} | ${r.rule} | ${problems.length ? '❌ ' + problems.join(' / ') : '✅'} |`);
}
if (!rows.length) lines.push('| - | 기준 표를 읽지 못함 | ❌ |');
const md = lines.join('\n') + '\n';
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
process.exit(ok ? 0 : 1);
