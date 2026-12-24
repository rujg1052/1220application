// 직업별 일러스트(art/standing_src/<직업>/<표정>.png)를 캐릭터 표정 그림(art/expressions/<캐릭터>/<표정>.png)으로 옮깁니다.
// `npm run art`가 자동으로 부릅니다. 따로 돌리려면 `node scripts/import-standing.mjs`.
//
// - 어느 직업 폴더를 어느 캐릭터에 쓸지는 art/standing_map.json (캐릭터마다 후보 폴더 이름을 순서대로, 먼저 있는 것을 씀)
// - 표정 이름: neutral(기본) happy angry sad damaged. 없는 표정은 neutral로, neutral도 없으면 지금 도트 그림으로 대체
// - 배경이 투명하지 않은 그림이면 네 귀퉁이와 이어진 비슷한 색 배경을 지움(간단한 누끼). 투명 PNG면 그대로
// - 투명한 둘레를 잘라 내고, 상반신만 남김(standing_map.json의 _bust: 위에서부터 남길 비율, 기본 0.68 = 무릎 바로 위), 아래 끝은 부드럽게
// - 높이가 1024px보다 크면 줄임(앱 용량)
// - neutral에서 얼굴 부분을 잘라 portrait.png(256×256)도 만듦 → 캐릭터 줄·모집 결과의 얼굴 그림
// - 원본이 바뀌지 않았으면 다시 만들지 않음
import { PNG } from 'pngjs';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'art');
export const MOODS = ['neutral', 'smile', 'happy', 'angry', 'sad', 'surprised', 'damaged'];
const MAX_H = 1024;

function readPng(file) {
  return PNG.sync.read(readFileSync(file));
}

/** 귀퉁이가 불투명하면 귀퉁이와 이어진 배경색을 지움 */
function removeBackground(png) {
  const { width: W, height: H, data } = png;
  const at = (x, y) => (y * W + x) * 4;
  const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)];
  if (corners.every((k) => data[k + 3] < 32)) return false; // 이미 투명 배경
  // 배경색 = 귀퉁이 색 평균
  const bg = [0, 1, 2].map((c) => corners.reduce((s, k) => s + data[k + c], 0) / 4);
  const dist = (k) => Math.hypot(data[k] - bg[0], data[k + 1] - bg[1], data[k + 2] - bg[2]);
  const TOL = 38;
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, 0, x, H - 1);
  for (let y = 0; y < H; y++) stack.push(0, y, W - 1, y);
  while (stack.length) {
    const y = stack.pop();
    const x = stack.pop();
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const i = y * W + x;
    if (seen[i]) continue;
    const k = i * 4;
    if (dist(k) > TOL) continue;
    seen[i] = 1;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  for (let i = 0; i < W * H; i++) if (seen[i]) data[i * 4 + 3] = 0;
  // 가장자리 부드럽게: 배경과 맞닿은 픽셀은 배경과 가까운 만큼 반투명
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (seen[i]) continue;
      if (!(seen[i - 1] || seen[i + 1] || seen[i - W] || seen[i + W])) continue;
      const d = dist(i * 4);
      data[i * 4 + 3] = Math.min(data[i * 4 + 3], Math.round(255 * Math.min(1, d / (TOL * 2.5))));
    }
  return true;
}

function trim(png) {
  const { width: W, height: H, data } = png;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (data[(y * W + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return png;
  return crop(png, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function crop(png, x0, y0, w, h) {
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = x + x0;
      const sy = y + y0;
      const o = (y * w + x) * 4;
      if (sx < 0 || sy < 0 || sx >= png.width || sy >= png.height) continue;
      png.data.copy(out.data, o, (sy * png.width + sx) * 4, (sy * png.width + sx) * 4 + 4);
    }
  return out;
}

/** 위에서부터 ratio만 남기고(상반신), 아래 끝 6%는 점점 투명하게 */
function bust(png, ratio) {
  if (!(ratio > 0 && ratio < 1)) return png;
  const h = Math.round(png.height * ratio);
  const out = trim(crop(png, 0, 0, png.width, h));
  const fade = Math.round(out.height * 0.06);
  for (let y = out.height - fade; y < out.height; y++) {
    const k = (out.height - y) / fade;
    for (let x = 0; x < out.width; x++) out.data[(y * out.width + x) * 4 + 3] *= k;
  }
  return out;
}

/** 넓이 평균으로 줄이기 (알파 고려) */
function shrink(png, w, h) {
  if (w >= png.width && h >= png.height) return png;
  const out = new PNG({ width: w, height: h });
  const sx = png.width / w;
  const sy = png.height / h;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = Math.floor(y * sy); yy < Math.min(png.height, Math.ceil((y + 1) * sy)); yy++)
        for (let xx = Math.floor(x * sx); xx < Math.min(png.width, Math.ceil((x + 1) * sx)); xx++) {
          const k = (yy * png.width + xx) * 4;
          const al = png.data[k + 3];
          r += png.data[k] * al;
          g += png.data[k + 1] * al;
          b += png.data[k + 2] * al;
          a += al;
          n++;
        }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out.data[o] = r / a;
        out.data[o + 1] = g / a;
        out.data[o + 2] = b / a;
      }
      out.data[o + 3] = a / n;
    }
  return out;
}

/** 얼굴 그림: 위쪽 가운데를 정사각형으로 잘라 256×256 */
function portraitOf(png) {
  const side = Math.round(Math.min(png.width, png.height * 0.42));
  // 머리 가로 위치: 위쪽 줄마다 가장 넓게 이어진 불투명 구간의 가운데, 그 중앙값 (지팡이·무기에 안 끌려가게)
  const mids = [];
  for (let y = Math.round(png.height * 0.04); y < Math.round(png.height * 0.28); y += 2) {
    let best = 0, bestMid = -1, run = 0;
    for (let x = 0; x <= png.width; x++) {
      const on = x < png.width && png.data[(y * png.width + x) * 4 + 3] > 64;
      if (on) run++;
      else {
        if (run > best) {
          best = run;
          bestMid = x - run / 2;
        }
        run = 0;
      }
    }
    if (bestMid >= 0) mids.push(bestMid);
  }
  mids.sort((p, q) => p - q);
  const cx = mids.length ? mids[mids.length >> 1] : png.width / 2;
  const sq = crop(png, Math.round(cx - side / 2), Math.round(png.height * 0.02), side, side);
  return shrink(sq, 256, 256);
}

export function importStanding({ log = console.log } = {}) {
  const mapFile = join(art, 'standing_map.json');
  const srcRoot = join(art, 'standing_src');
  if (!existsSync(mapFile) || !existsSync(srcRoot)) return {};
  const map = JSON.parse(readFileSync(mapFile, 'utf8'));
  const mapTime = statSync(mapFile).mtimeMs;
  const keep = map._bust ?? 0.68;
  const folders = readdirSync(srcRoot).filter((f) => statSync(join(srcRoot, f)).isDirectory());
  const lower = new Map(folders.map((f) => [f.toLowerCase(), f]));
  const used = new Set();
  const chosen = {};
  for (const [cid, cands] of Object.entries(map)) {
    if (cid.startsWith('_')) continue;
    const hit = (Array.isArray(cands) ? cands : [cands]).map((c) => lower.get(String(c).toLowerCase())).find((f) => f && !used.has(f));
    if (!hit) continue;
    used.add(hit);
    chosen[cid] = hit;
    const outDir = join(art, 'expressions', cid);
    mkdirSync(outDir, { recursive: true });
    for (const file of readdirSync(join(srcRoot, hit))) {
      const m = file.toLowerCase().match(/^([a-z]+)\.png$/);
      if (!m || !MOODS.includes(m[1])) continue;
      const src = join(srcRoot, hit, file);
      const dst = join(outDir, `${m[1]}.png`);
      if (existsSync(dst) && statSync(dst).mtimeMs >= Math.max(statSync(src).mtimeMs, mapTime)) continue;
      let png = readPng(src);
      const cut = removeBackground(png);
      png = bust(trim(png), keep);
      if (png.height > MAX_H) png = shrink(png, Math.round((png.width * MAX_H) / png.height), MAX_H);
      writeFileSync(dst, PNG.sync.write(png));
      if (m[1] === 'neutral') writeFileSync(join(outDir, 'portrait.png'), PNG.sync.write(portraitOf(png)));
      log(`표정 그림: ${hit}/${file} → expressions/${cid}/${m[1]}.png ${png.width}×${png.height}${cut ? ' (배경 지움)' : ''}`);
    }
  }
  const left = folders.filter((f) => !used.has(f));
  if (left.length) log(`캐릭터에 연결되지 않은 직업 폴더: ${left.join(', ')} (art/standing_map.json에 추가하세요)`);
  return chosen;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const chosen = importStanding();
  console.log('연결:', chosen);
}
