// art/ 폴더의 PNG를 게임 화면(웹 엔진)이 읽을 수 있게 src/game/web/artData.ts로 묶습니다.
// 그림을 바꾼 뒤 `npm run art` (push하면 GitHub Actions도 자동으로 실행).
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importStanding, MOODS } from './import-standing.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'art');

function dataUri(file) {
  return 'data:image/png;base64,' + readFileSync(file).toString('base64');
}
function folder(name) {
  const dir = join(art, name);
  if (!existsSync(dir)) return {};
  const out = {};
  for (const f of readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.png')).sort()) {
    out[basename(f, '.png')] = dataUri(join(dir, f));
  }
  return out;
}

const data = {
  heroes: folder('heroes'),
  monsters: folder('monsters'),
  hud: folder('hud'), // 전투 화면 조작부 (scripts/comfy-map/bake_ui.py)
  // 전투 맵 (scripts/comfy-map): 테마마다 나무·소품 묶음(atlas + frames)과 이음매 없는 바닥
  maps: Object.fromEntries(
    readdirSync(join(art, 'map')).sort().map((t) => [t, { ...folder(`map/${t}`), frames: JSON.parse(readFileSync(join(art, 'map', t, 'frames.json'), 'utf8')) }])
  ),
};

const body =
  '// 자동 생성 파일: 직접 고치지 말고 art/ 폴더의 PNG를 바꾼 뒤 `npm run art`\n' +
  `export const ART = ${JSON.stringify(data, null, 1)} as const;\n`;
mkdirSync(join(root, 'src/game/web'), { recursive: true });
writeFileSync(join(root, 'src/game/web/artData.ts'), body);
console.log(
  `artData.ts: heroes ${Object.keys(data.heroes).length}, monsters ${Object.keys(data.monsters).length}, ${Math.round(body.length / 1024)} KB`
);

// ---------- 엄폐 사격전 그림 (src/game/web/coverArt.ts) ----------
// art/cover/*.webp (scripts/comfy-cover). 그 화면을 열 때만 읽도록 artData.ts와 나눔
const coverDir = join(art, 'cover');
const cover = Object.fromEntries(
  readdirSync(coverDir).filter((f) => f.endsWith('.webp')).sort().map((f) => [basename(f, '.webp'), 'data:image/webp;base64,' + readFileSync(join(coverDir, f)).toString('base64')])
);
const coverBody = '// 자동 생성 파일: 직접 고치지 말고 art/cover 폴더를 바꾼 뒤 `npm run art`\n' + `export const COVER_ART = ${JSON.stringify(cover, null, 1)} as const;\n`;
writeFileSync(join(root, 'src/game/web/coverArt.ts'), coverBody);
console.log(`coverArt.ts: ${Object.keys(cover).length}, ${Math.round(coverBody.length / 1024)} KB`);

// ---------- 화면용 그림 목록 (src/game/artIndex.ts) ----------
// 앱 화면(React Native)은 그림을 require로 불러야 해서, 폴더에 있는 파일 목록을 코드로 적어 둡니다.
// 그림 크기도 같이 적어서, 서 있는 캐릭터를 비율 그대로 세울 수 있게 합니다.
// png·jpg·webp 모두 됩니다. 같은 이름이 둘이면(예: lobby.png와 lobby.jpg) png가 아닌 쪽(일러스트)을 씁니다.
const EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

function imageSize(file) {
  const b = readFileSync(file);
  // PNG
  if (b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  // JPEG: SOF 마커 찾기
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  // WebP
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const n = b.readUInt32LE(21);
      return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`그림 크기를 읽을 수 없어요: ${file}`);
}

function listFolder(name) {
  const dir = join(art, name);
  if (!existsSync(dir)) return [];
  const byKey = new Map();
  for (const f of readdirSync(dir).sort()) {
    const ext = EXTS.find((e) => f.toLowerCase().endsWith(e));
    if (!ext) continue;
    const key = f.slice(0, -ext.length);
    const prev = byKey.get(key);
    if (prev && ext === '.png') continue; // 일러스트(jpg·webp)가 있으면 그쪽 우선
    byKey.set(key, f);
  }
  return [...byKey.entries()].map(([key, f]) => ({ key, f, ...imageSize(join(dir, f)) }));
}

// 직업별 일러스트 → 캐릭터 표정 그림 (art/standing_src → art/expressions)
importStanding();

const groups = { BACKGROUNDS: 'backgrounds', STANDING: 'standing', UI_ICONS: 'ui', PORTRAITS: 'portraits', WEAPONS: 'weapons', LOADING: 'loading', FRAMES: 'frames', HUD: 'hud' };
let index =
  '// 자동 생성 파일: 직접 고치지 말고 art/ 폴더에 그림을 넣거나 바꾼 뒤 `npm run art`\n' +
  '// (push하면 GitHub Actions가 다시 만들어요)\n' +
  'export type ArtImage = { src: number; w: number; h: number };\n\n';
const counts = [];
for (const [name, folderName] of Object.entries(groups)) {
  const items = listFolder(folderName);
  counts.push(`${folderName} ${items.length}`);
  index += `export const ${name}: Record<string, ArtImage> = {\n`;
  for (const it of items)
    index += `  ${JSON.stringify(it.key)}: { src: require('../../art/${folderName}/${it.f}'), w: ${it.w}, h: ${it.h} },\n`;
  index += '};\n\n';
}
// 캐릭터 표정 그림: art/expressions/<캐릭터>/<표정>.png  (portrait.png는 얼굴 그림으로 PORTRAITS보다 우선)
index += `export const EXPRESSIONS: Record<string, Partial<Record<${MOODS.map((m) => JSON.stringify(m)).join(' | ')}, ArtImage>>> = {\n`;
const exprDir = join(art, 'expressions');
const faces = [];
let exprCount = 0;
if (existsSync(exprDir)) {
  for (const cid of readdirSync(exprDir).sort()) {
    const items = listFolder(`expressions/${cid}`);
    const moods = items.filter((it) => MOODS.includes(it.key));
    if (moods.length) {
      index += `  ${JSON.stringify(cid)}: {\n`;
      for (const it of moods) index += `    ${it.key}: { src: require('../../art/expressions/${cid}/${it.f}'), w: ${it.w}, h: ${it.h} },\n`;
      index += '  },\n';
      exprCount += moods.length;
    }
    const face = items.find((it) => it.key === 'portrait');
    if (face) faces.push({ cid, ...face });
  }
}
index += '};\n\n';
index += 'export const FACES: Record<string, ArtImage> = {\n';
for (const f of faces) index += `  ${JSON.stringify(f.cid)}: { src: require('../../art/expressions/${f.cid}/${f.f}'), w: ${f.w}, h: ${f.h} },\n`;
index += '};\n';
counts.push(`expressions ${exprCount}`);
writeFileSync(join(root, 'src/game/artIndex.ts'), index.trimEnd() + '\n');
console.log(`artIndex.ts: ${counts.join(', ')}`);
