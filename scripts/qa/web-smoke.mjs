// 웹 화면 검사: `expo export -p web` 결과를 띄우고, 가짜 서버(?mock)로 주요 흐름을 눌러 보며 스크린샷을 남김.
//   사용: node scripts/qa/web-smoke.mjs <웹 빌드 폴더> [출력 폴더]
//   기계 검사(실패하면 exit 1): 화면 오류(pageerror) 없음, 단계마다 기대한 글자/버튼이 보임, 스크린샷이 빈 화면이 아님
//   통과 기준 문서: docs/qa/ACCEPTANCE.md (단계 이름이 같아요)
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { PNG } = require('pngjs');

const DIST = resolve(process.argv[2] ?? 'dist');
const OUT = resolve(process.argv[3] ?? 'qa-out/web');
const PORT = 4173;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };

// 정적 파일 서버 (없는 주소는 index.html → 앱 안 화면 이동)
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || path.endsWith('/')) file = join(DIST, path.endsWith('/') && existsSync(join(DIST, path, 'index.html')) ? join(path, 'index.html') : 'index.html');
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(PORT, r));
await mkdir(OUT, { recursive: true });

/** 스크린샷이 거의 한 색이면 빈 화면으로 봄 */
function looksBlank(buf) {
  const png = PNG.sync.read(buf);
  let n = 0, sum = 0, sq = 0;
  for (let i = 0; i < png.data.length; i += 4 * 97) {
    const v = (png.data[i] + png.data[i + 1] + png.data[i + 2]) / 3;
    sum += v; sq += v * v; n++;
  }
  const mean = sum / n;
  return Math.sqrt(sq / n - mean * mean) < 6;
}

const results = [];
const browser = await chromium.launch();

async function flow(name, query, fn) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const shots = [];
  const shot = async (label) => {
    const file = `${name}-${String(shots.length + 1).padStart(2, '0')}-${label}.png`;
    const buf = await page.screenshot({ path: join(OUT, file) });
    shots.push(file);
    if (looksBlank(buf)) throw new Error(`빈 화면처럼 보임: ${file}`);
  };
  const see = async (testIdOrText, timeout = 20000) => {
    // 앞 화면이 뒤에 숨은 채 남아 있으므로 보이는 것만 고름
    const byId = page.getByTestId(testIdOrText);
    const loc = ((await byId.count()) ? byId : page.getByText(testIdOrText, { exact: false })).filter({ visible: true });
    await loc.first().waitFor({ state: 'visible', timeout });
    return loc.first();
  };
  const tap = async (t) => (await see(t)).click();
  const started = Date.now();
  try {
    await page.goto(`http://localhost:${PORT}/${query}`, { waitUntil: 'load', timeout: 60000 });
    // 첫 화면의 환영 팝업 등은 닫기
    // 출석 팝업이 조금 늦게 뜨므로 최대 6초 기다렸다 닫음
    const close = page.getByText('닫기', { exact: true });
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(500);
      if (await close.first().isVisible().catch(() => false)) {
        await close.first().click().catch(() => {});
        await page.waitForTimeout(500);
        break;
      }
    }
    await fn({ page, see, tap, shot });
    if (errors.length) throw new Error('화면 오류:\n' + errors.slice(0, 5).join('\n'));
    results.push({ name, ok: true, ms: Date.now() - started, shots });
  } catch (e) {
    const file = `${name}-FAIL.png`;
    await page.screenshot({ path: join(OUT, file) }).catch(() => {});
    results.push({ name, ok: false, ms: Date.now() - started, shots: [...shots, file], error: String(e.message ?? e), pageErrors: errors });
  } finally {
    await page.close();
  }
}

await flow('lobby', '?mock', async ({ see, shot }) => {
  await see('lobby-adventure');
  await see('lobby-gacha');
  await see('lobby-roster');
  await shot('lobby');
});

await flow('adventure', '?mock', async ({ page, see, tap, shot }) => {
  await tap('lobby-adventure');
  await see('1장');
  await shot('map');
  await tap('stage-1');
  await tap('btn-sortie');
  // 처음 출격이면 이야기부터 (이미 봤으면 바로 전투)
  const skip = page.getByTestId('story-skip');
  if (await skip.first().isVisible().catch(() => false)) {
    await shot('story');
    await skip.first().click();
  }
  await page.waitForTimeout(5000);
  const canvases = (await page.locator('canvas').count()) + (await Promise.all(page.frames().map((f) => f.locator('canvas').count()))).reduce((a, b) => a + b, 0);
  if (!canvases) throw new Error('전투 화면(canvas)이 안 보임');
  await shot('battle');
});

// 자동전투 + 2배속으로 1-1을 끝까지 (손대지 않고 클리어 창까지 가는지)
await flow('autobattle', '?mock', async ({ page, see, tap, shot }) => {
  await page.evaluate(() => localStorage.setItem('battle:prefs:v1', JSON.stringify({ auto: true, speed: 2 })));
  await tap('lobby-adventure');
  await tap('stage-1');
  await tap('btn-sortie');
  const skip = page.getByTestId('story-skip');
  await page.waitForTimeout(1200);
  if (await skip.first().isVisible().catch(() => false)) await skip.first().click();
  await page.waitForTimeout(2500);
  await shot('auto');
  await see('클리어!', 40000);
  await shot('clear');
});

await flow('party', '?mock&tower=4', async ({ page, see, tap, shot }) => {
  await page.evaluate(() => localStorage.setItem('battle:prefs:v1', JSON.stringify({ auto: true, speed: 2 })));
  await tap('lobby-adventure');
  await tap('adventure-party');
  await see('파티 편성');
  await tap('party-pick-c07');
  await tap('party-pick-c02');
  await see('동료 2');
  await shot('picker');
  await tap('topbar-back');
  await tap('adventure-tower');
  await see('5층');
  await shot('tower');
  await tap('tower-go');
  await page.waitForTimeout(3000);
  await shot('battle');
  await see('클리어!', 60000);
  await shot('clear');
});

// 엄폐 사격전 시안: 모험 화면에서 들어가 전투 화면이 뜨고, 나가면 모험으로 돌아오는지
await flow('cover', '?mock', async ({ page, see, tap, shot }) => {
  await page.evaluate(() => localStorage.setItem('cover:prefs:v1', JSON.stringify({ auto: true, sound: false })));
  await tap('lobby-adventure');
  await tap('adventure-cover');
  await page.waitForFunction(() => window.__cover?.shared.state?.shotsFired > 3, null, { timeout: 40000 });
  await shot('battle');
  await tap('cover-exit');
  await see('adventure-cover');
});

await flow('gacha', '?mock', async ({ page, tap, see, shot }) => {
  await tap('lobby-gacha');
  await see('gacha-10');
  await shot('banner');
  await tap('gacha-10');
  await page.waitForTimeout(3500);
  await shot('result');
});

await flow('roster', '?mock', async ({ tap, see, shot }) => {
  await tap('lobby-roster');
  await see('견습 검사 루');
  await shot('list');
  await tap('roster-detail');
  await see('능력치');
  await shot('detail');
});

await flow('tutorial', '?mock&tut', async ({ see, shot }) => {
  await see('story-skip');
  await shot('prologue');
});

await browser.close();
server.close();

const ok = results.every((r) => r.ok);
const md = [
  `# 웹 화면 검사 ${ok ? '통과' : '실패'}`,
  '',
  '| 흐름 | 결과 | 시간 | 스크린샷 |',
  '|---|---|---|---|',
  ...results.map((r) => `| ${r.name} | ${r.ok ? '✅' : '❌ ' + r.error.split('\n')[0]} | ${(r.ms / 1000).toFixed(1)}s | ${r.shots.join(', ')} |`),
].join('\n');
await writeFile(join(OUT, 'report.md'), md + '\n');
await writeFile(join(OUT, 'report.json'), JSON.stringify(results, null, 2));
console.log(md);
process.exit(ok ? 0 : 1);
