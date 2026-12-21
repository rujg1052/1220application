// 화면 배경·서 있는 캐릭터·UI 아이콘 임시 그림 생성기 (도트).
//   node scripts/make-scene-art.mjs          없는 파일만 만듦
//   node scripts/make-scene-art.mjs --force  전부 다시 만듦 (바꿔 넣은 그림도 덮어씀!)
//
// 만들어지는 것
//   art/backgrounds/<이름>.png  화면 전체 배경 (세로 1:2, 1080×2160). 일러스트로 바꿀 땐 9:16~9:20 세로 그림 아무거나
//   art/standing/<id>.png       로비·모집·캐릭터 화면에 크게 서는 캐릭터 (투명 배경, 발이 그림 맨 아래)
//   art/ui/<이름>.png            가장자리 아이콘 (투명 배경, 정사각형)
// 서 있는 캐릭터는 art/heroes/<id>.png의 정면 첫 칸을 크게 키운 것이라, 걷기 그림을 바꿨다면 --force로 다시 만드세요.
import { PNG } from 'pngjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

// ---------------- 그리기 도구 ----------------
function hex(c) {
  const n = parseInt(c.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255];
}
function mix(a, b, t) {
  const A = hex(a);
  const B = hex(b);
  return '#' + [0, 1, 2].map((i) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0')).join('');
}
function noise(x, y, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
// 값 노이즈 (부드러운 언덕·구름용)
function smooth(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const a = noise(i, 0, seed);
  const b = noise(i + 1, 0, seed);
  return a + (b - a) * (f * f * (3 - 2 * f));
}
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Float32Array(w * h * 4); // 0~255, 알파 0~1
  }
  /** 알파 섞어서 찍기 */
  px(x, y, color, alpha = 1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!color || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b, a8] = hex(color);
    const a = alpha * (a8 / 255);
    const i = (y * this.w + x) * 4;
    const da = this.d[i + 3];
    const oa = a + da * (1 - a);
    if (oa <= 0) return;
    this.d[i] = (r * a + this.d[i] * da * (1 - a)) / oa;
    this.d[i + 1] = (g * a + this.d[i + 1] * da * (1 - a)) / oa;
    this.d[i + 2] = (b * a + this.d[i + 2] * da * (1 - a)) / oa;
    this.d[i + 3] = oa;
  }
  get(x, y) {
    const i = (y * this.w + x) * 4;
    return this.d[i + 3];
  }
  rect(x, y, w, h, color, alpha = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color, alpha);
  }
  disc(cx, cy, r, color, alpha = 1) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.px(x, y, color, alpha);
  }
  ellipse(cx, cy, rx, ry, color, alpha = 1) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.px(x, y, color, alpha);
  }
  /** 도트풍 빛무리: 계단식으로 옅어지는 원 */
  glow(cx, cy, r, color, strength = 0.35, steps = 4) {
    for (let s = 0; s < steps; s++) {
      const rr = r * (1 - s / steps);
      this.ellipse(cx, cy, rr, rr, color, strength / steps);
    }
  }
  /** 세로 그라데이션 (바이어 디더링으로 띠를 섞음) */
  vgrad(y0, y1, stops, x0 = 0, x1 = this.w) {
    const n = stops.length - 1;
    for (let y = y0; y < y1; y++) {
      const t = ((y - y0) / Math.max(1, y1 - y0 - 1)) * n;
      const k = Math.min(n - 1, Math.floor(t));
      const f = t - k;
      for (let x = x0; x < x1; x++) {
        const th = (BAYER[y & 3][x & 3] + 0.5) / 16;
        this.px(x, y, f > th ? stops[k + 1] : stops[k]);
      }
    }
  }
  grid(rows, pal, ox, oy, scale = 1) {
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (pal[ch]) this.rect(ox + x * scale, oy + y * scale, scale, scale, pal[ch]);
      })
    );
  }
  /** 다른 PNG의 일부를 찍기 (step: 축소 간격) */
  blit(src, sx, sy, sw, sh, dx, dy, step = 1) {
    for (let y = 0; y < sh; y += step)
      for (let x = 0; x < sw; x += step) {
        const i = ((sy + y) * src.width + sx + x) * 4;
        const a = src.data[i + 3] / 255;
        if (a === 0) continue;
        const c = '#' + [0, 1, 2].map((k) => src.data[i + k].toString(16).padStart(2, '0')).join('');
        this.px(dx + x / step, dy + y / step, c, a);
      }
  }
  /** 픽셀을 scale배로 키워 PNG로 저장 */
  save(rel, scale) {
    const file = join(root, rel);
    if (existsSync(file) && !force) return console.log('keep ', rel);
    const png = new PNG({ width: this.w * scale, height: this.h * scale });
    for (let y = 0; y < png.height; y++)
      for (let x = 0; x < png.width; x++) {
        const i = (Math.floor(y / scale) * this.w + Math.floor(x / scale)) * 4;
        const o = (y * png.width + x) * 4;
        png.data[o] = Math.round(this.d[i]);
        png.data[o + 1] = Math.round(this.d[i + 1]);
        png.data[o + 2] = Math.round(this.d[i + 2]);
        png.data[o + 3] = Math.round(this.d[i + 3] * 255);
      }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, PNG.sync.write(png, { colorType: 6 }));
    console.log('write', rel, `${png.width}x${png.height}`);
  }
}

const readPng = (rel) => PNG.sync.read(readFileSync(join(root, rel)));
const TILES = readPng('art/tiles.png');
// 타일(32px)을 반으로 줄여 16px로 깔기. 0 풀 1 풀무늬 2 꽃 3 흙길 4 벽윗면 5 벽앞면 6 나무 7 바위
function tile(cv, t, x, y) {
  cv.blit(TILES, t * 32, 0, 32, 32, x, y, 2);
}

// ---------------- 배경 (180×360 도트 → 6배) ----------------
const W = 180;
const H = 360;
const BG_SCALE = 6;

function stars(cv, count, y1, seed, color = '#ffffff') {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(noise(i, 1, seed) * W);
    const y = Math.floor(noise(i, 2, seed) * y1);
    const b = noise(i, 3, seed);
    cv.px(x, y, color, 0.35 + b * 0.65);
    if (b > 0.93) {
      cv.px(x - 1, y, color, 0.4);
      cv.px(x + 1, y, color, 0.4);
      cv.px(x, y - 1, color, 0.4);
      cv.px(x, y + 1, color, 0.4);
    }
  }
}
/** 산·언덕 실루엣 */
function ridge(cv, base, amp, freq, seed, color, bottom = H) {
  for (let x = 0; x < W; x++) {
    const h = base - (smooth(x / freq, seed) * 0.7 + smooth(x / (freq / 3), seed + 9) * 0.3) * amp;
    for (let y = Math.floor(h); y < bottom; y++) cv.px(x, y, color);
  }
}
/** 성채 실루엣 (가운데) */
function castle(cv, cx, baseY, body, light, scale = 1) {
  const s = scale;
  const R = (x, y, w, h, c) => cv.rect(Math.round(cx + x * s), Math.round(baseY + y * s), Math.ceil(w * s), Math.ceil(h * s), c);
  // 성벽
  R(-60, -22, 120, 22, body);
  for (let i = -60; i < 60; i += 8) R(i, -26, 5, 4, body);
  // 탑들
  for (const [x, w, h] of [[-52, 14, 46], [38, 14, 46], [-24, 12, 58], [12, 12, 58]]) {
    R(x, -h, w, h, body);
    for (let i = 0; i < w; i += 4) R(x + i, -h - 3, 2, 3, body);
  }
  // 가운데 큰 탑 + 뾰족 지붕
  R(-9, -84, 18, 84, body);
  for (let i = 0; i < 16; i++) R(-9 + i * 0.55, -84 - i, 18 - i * 1.1, 1, body);
  R(-0.5, -104, 1, 6, body);
  // 불 켜진 창문
  const win = [[-48, -36], [-44, -36], [42, -36], [46, -36], [-20, -46], [16, -46], [-3, -64], [1, -64], [-3, -40], [1, -40], [-36, -12], [28, -12]];
  for (const [x, y] of win) R(x, y, 2, 3, light);
  // 성문
  R(-6, -12, 12, 12, '#00000066');
}
/** 별등(가로등) */
function starLamp(cv, x, groundY, h = 46) {
  cv.glow(x + 1, groundY - h - 2, 26, '#ffd27a', 0.5, 5);
  cv.rect(x, groundY - h, 3, h, '#2a2433');
  cv.rect(x - 2, groundY - 3, 7, 3, '#2a2433');
  cv.rect(x - 3, groundY - h - 2, 9, 2, '#2a2433');
  cv.rect(x - 2, groundY - h - 9, 7, 7, '#2a2433');
  cv.rect(x - 1, groundY - h - 8, 5, 5, '#ffe9a8');
  cv.px(x + 1, groundY - h - 6, '#ffffff');
  cv.rect(x - 1, groundY - h - 11, 5, 2, '#2a2433');
}
/** 잔디+꽃 바닥과 돌길 */
function courtyard(cv, top, seed) {
  for (let y = top; y < H; y += 16) for (let x = -8; x < W; x += 16) tile(cv, noise(x, y, seed) > 0.8 ? 2 : noise(x, y, seed + 1) > 0.5 ? 1 : 0, x, y);
  // 원근감 있는 돌길 (가운데로 좁아짐)
  for (let y = top; y < H; y++) {
    const t = (y - top) / (H - top);
    const half = 14 + t * 46;
    for (let x = Math.floor(W / 2 - half); x < W / 2 + half; x++) {
      const row = Math.floor((y - top) / (3 + t * 5));
      const brick = Math.floor((x + row * 5) / (6 + t * 8));
      const edge = (y - top) % Math.floor(3 + t * 5) === 0;
      const n = noise(brick, row, seed);
      cv.px(x, y, edge ? '#6b6577' : n < 0.3 ? '#8f899b' : n > 0.8 ? '#b4aec0' : '#a29cb0');
    }
  }
  // 바닥 위로 어둡게 (캐릭터가 돋보이게)
  for (let y = top; y < top + 10; y++) cv.rect(0, y, W, 1, '#000000', 0.25 * (1 - (y - top) / 10));
}
/** 깔린 안개 */
function fogBand(cv, y, h, color, a, seed) {
  for (let yy = y; yy < y + h; yy++)
    for (let x = 0; x < W; x++) {
      const t = 1 - Math.abs((yy - y) / h - 0.5) * 2;
      const n = smooth(x / 18 + yy / 9, seed);
      const th = (BAYER[yy & 3][x & 3] + 0.5) / 16;
      if (t * n * 1.6 > th) cv.px(x, yy, color, a);
    }
}

const LANDSCAPES = {
  // 로비: 해질녘 성채 앞마당
  lobby: {
    sky: ['#241a3d', '#4b2f63', '#8a4a6e', '#d9786a', '#f2b27a'],
    skyEnd: 230,
    stars: 50,
    moon: { x: 140, y: 52, r: 11, c: '#fff1d0' },
    far: '#5a3a64',
    near: '#3d2a4f',
    castle: { body: '#2b2040', light: '#ffd27a', y: 236, s: 1 },
    ground: 'court',
    lamps: true,
  },
  // 첫 화면·밤 이야기
  title: {
    sky: ['#070914', '#0f1430', '#1d2450', '#2e3870'],
    skyEnd: 240,
    stars: 160,
    moon: { x: 46, y: 70, r: 14, c: '#e8ecff' },
    far: '#1d2348',
    near: '#141833',
    castle: { body: '#0c0f22', light: '#ffd27a', y: 250, s: 1.25 },
    ground: 'dark',
  },
  story_night: {
    sky: ['#05060d', '#0d1126', '#1a1f45', '#262d5e'],
    skyEnd: 260,
    stars: 180,
    moon: null,
    far: '#161b3a',
    near: '#0e1229',
    ground: 'dark',
    lamp: true,
  },
  story_fog: {
    sky: ['#14161e', '#272a36', '#3c4050', '#555a6c'],
    skyEnd: 260,
    stars: 0,
    far: '#363a4a',
    near: '#262935',
    ground: 'dark',
    fog: '#9aa0b4',
  },
  story_field: {
    sky: ['#2f6fb0', '#5a9ad4', '#9bc8ea', '#d8ecf5'],
    skyEnd: 230,
    stars: 0,
    clouds: true,
    far: '#5d8fa3',
    near: '#4f8a5a',
    ground: 'grass',
  },
  story_fort: {
    sky: ['#2a1d18', '#4d3020', '#7a4a2a', '#b06a3a'],
    skyEnd: 250,
    stars: 0,
    far: '#4a3024',
    near: '#33231a',
    castle: { body: '#22180f', light: '#ffcf6a', y: 270, s: 1.6 },
    ground: 'court',
    lamps: true,
  },
  story_dawn: {
    sky: ['#2a1f45', '#6a3f6e', '#c4677a', '#f0a35e', '#fbd38d'],
    skyEnd: 240,
    stars: 20,
    sun: { x: 90, y: 228, r: 20, c: '#ffe7a3' },
    far: '#6a4466',
    near: '#46304d',
    ground: 'grass',
  },
};

function landscape(name, o) {
  const cv = new Canvas(W, H);
  cv.vgrad(0, o.skyEnd + 40, o.sky);
  if (o.stars) stars(cv, o.stars, o.skyEnd - 30, name.length);
  if (o.moon) {
    cv.glow(o.moon.x, o.moon.y, o.moon.r * 3, o.moon.c, 0.3, 5);
    cv.disc(o.moon.x, o.moon.y, o.moon.r, o.moon.c);
    cv.disc(o.moon.x + 3, o.moon.y - 2, 3, '#00000014');
    cv.disc(o.moon.x - 4, o.moon.y + 4, 2, '#00000014');
  }
  if (o.sun) {
    cv.glow(o.sun.x, o.sun.y, o.sun.r * 4, o.sun.c, 0.45, 6);
    cv.disc(o.sun.x, o.sun.y, o.sun.r, o.sun.c);
  }
  if (o.clouds)
    for (let i = 0; i < 7; i++) {
      const cx = noise(i, 5, 3) * W;
      const cy = 30 + noise(i, 6, 3) * 140;
      for (let k = 0; k < 5; k++) cv.ellipse(cx + k * 7 - 14, cy - (k % 2) * 3, 9, 5, '#ffffff', 0.85);
      cv.rect(cx - 22, cy + 2, 44, 3, '#dfeef8');
    }
  ridge(cv, o.skyEnd - 10, 40, 40, 3, o.far);
  if (o.castle) castle(cv, W / 2, o.castle.y, o.castle.body, o.castle.light, o.castle.s);
  ridge(cv, o.skyEnd + 22, 18, 26, 7, o.near);
  if (o.fog) {
    fogBand(cv, o.skyEnd - 40, 60, o.fog, 0.35, 2);
    fogBand(cv, o.skyEnd + 40, 90, o.fog, 0.45, 4);
  }
  const top = o.skyEnd + 30;
  if (o.ground === 'court') courtyard(cv, top, 11);
  else if (o.ground === 'grass') {
    for (let y = top; y < H; y += 16) for (let x = -8; x < W; x += 16) tile(cv, noise(x, y, 4) > 0.82 ? 2 : noise(x, y, 5) > 0.5 ? 1 : 0, x, y);
    for (let x = 0; x < W; x += 34) tile(cv, 6, x + (noise(x, 1, 2) * 10 - 5), top - 10);
  } else {
    // 어두운 들판
    cv.vgrad(top, H, [o.near, '#0a0c18']);
    for (let i = 0; i < 90; i++) cv.px(noise(i, 7, 1) * W, top + noise(i, 8, 1) * (H - top), '#ffffff', 0.08);
  }
  if (o.lamps) {
    starLamp(cv, 22, top + 34, 50);
    starLamp(cv, W - 25, top + 34, 50);
  }
  if (o.lamp) starLamp(cv, 128, top + 20, 64);
  if (o.fog) fogBand(cv, top + 20, 70, o.fog, 0.3, 6);
  cv.save(`art/backgrounds/${name}.png`, BG_SCALE);
}
for (const [name, o] of Object.entries(LANDSCAPES)) landscape(name, o);

// 모집: 별의 제단
{
  const cv = new Canvas(W, H);
  cv.vgrad(0, H, ['#05030c', '#140a2a', '#2a1450', '#3d1c64', '#22103a', '#0b0618']);
  // 성운
  for (let i = 0; i < 2600; i++) {
    const x = noise(i, 1, 21) * W;
    const y = noise(i, 2, 21) * 230;
    const v = smooth(x / 30 + y / 50, 4) * smooth(y / 25, 8);
    if (v > 0.35) cv.px(x, y, v > 0.55 ? '#c084fc' : '#6d3fb0', 0.25);
  }
  stars(cv, 220, 260, 5);
  stars(cv, 30, 240, 6, '#9fe3ff');
  // 빛기둥
  for (let y = 0; y < 300; y++) {
    const half = 10 + y * 0.09;
    for (let x = Math.floor(W / 2 - half); x <= W / 2 + half; x++) {
      const d = Math.abs(x - W / 2) / half;
      const th = (BAYER[y & 3][x & 3] + 0.5) / 16;
      if (1 - d > th * 1.4) cv.px(x, y, '#ffe9b0', 0.12 + (1 - d) * 0.15);
    }
  }
  // 제단 (타원 세 겹 + 룬 고리)
  const cx = W / 2;
  const cy = 300;
  cv.ellipse(cx, cy + 14, 84, 24, '#120a20');
  cv.ellipse(cx, cy + 8, 80, 22, '#3a2d52');
  cv.ellipse(cx, cy, 78, 20, '#5a4a78');
  cv.ellipse(cx, cy, 70, 17, '#463863');
  for (let a = 0; a < Math.PI * 2; a += 0.025) {
    const x = cx + Math.cos(a) * 60;
    const y = cy + Math.sin(a) * 14;
    cv.px(x, y, '#ffd27a', 0.9);
    if (Math.floor(a * 40) % 9 === 0) cv.rect(x - 1, y - 1, 3, 2, '#9fe3ff');
  }
  for (let a = 0; a < Math.PI * 2; a += 0.04) cv.px(cx + Math.cos(a) * 40, cy + Math.sin(a) * 9, '#c084fc', 0.8);
  cv.glow(cx, cy, 70, '#c084fc', 0.25, 5);
  // 떠 있는 수정
  for (const [x, y, s] of [[28, 170, 1], [150, 140, 1.3], [40, 250, 0.8], [146, 236, 0.9], [22, 96, 0.7]]) {
    cv.glow(x, y, 14 * s, '#9fe3ff', 0.3, 3);
    for (let j = 0; j < 12 * s; j++) {
      const w = Math.round((j < 5 * s ? j / (5 * s) : 1 - (j - 5 * s) / (7 * s)) * 4 * s);
      cv.rect(x - w, y - 6 * s + j, w * 2 + 1, 1, j < 5 * s ? '#d8f6ff' : '#5fd3f3');
    }
  }
  // 아래쪽 돌기둥 두 개
  for (const x of [8, W - 22]) {
    cv.rect(x, 220, 14, 140, '#1c1530');
    cv.rect(x + 2, 220, 3, 140, '#2c2346');
    cv.rect(x - 2, 216, 18, 5, '#2c2346');
  }
  cv.save('art/backgrounds/gacha.png', BG_SCALE);
}

// 캐릭터: 성채 안 대기실 (돌벽, 창문, 깃발, 횃불, 나무 바닥)
function hall(name, banner) {
  const cv = new Canvas(W, H);
  const floorY = 262;
  // 돌벽
  for (let y = 0; y < floorY; y++)
    for (let x = 0; x < W; x++) {
      const row = Math.floor(y / 8);
      const off = (row % 2) * 8;
      const edge = y % 8 === 0 || (x + off) % 16 === 0;
      const n = noise(Math.floor((x + off) / 16), row, 3);
      cv.px(x, y, edge ? '#1e1b29' : n < 0.3 ? '#34304a' : n > 0.8 ? '#45405e' : '#3b3653');
    }
  // 위쪽 어둡게
  for (let y = 0; y < 90; y++) cv.rect(0, y, W, 1, '#0b0a12', 0.65 * (1 - y / 90));
  // 아치 창문 두 개 (밤하늘)
  for (const wx of [30, 118]) {
    const ww = 32;
    const top = 70;
    const bottom = 190;
    for (let y = top - ww / 2; y < bottom; y++)
      for (let x = wx; x < wx + ww; x++) {
        const inArch = y >= top || (x - (wx + ww / 2)) ** 2 + (y - top) ** 2 <= (ww / 2) ** 2;
        if (!inArch) continue;
        const t = (y - (top - ww / 2)) / (bottom - top + ww / 2);
        cv.px(x, y, mix('#0f1638', '#3a3f7a', t));
      }
    for (let i = 0; i < 14; i++) cv.px(wx + 3 + noise(i, 1, wx) * (ww - 6), top - 8 + noise(i, 2, wx) * 100, '#ffffff', 0.7);
    // 창틀
    cv.rect(wx + ww / 2 - 1, top - ww / 2, 2, bottom - top + ww / 2, '#1e1b29');
    cv.rect(wx, top + 40, ww, 2, '#1e1b29');
    cv.rect(wx - 3, bottom, ww + 6, 4, '#5a5470');
    // 창으로 들어오는 달빛
    for (let y = bottom + 4; y < floorY; y++) cv.rect(wx + (y - bottom) * 0.15, y, ww, 1, '#9fb4ff', 0.05);
  }
  cv.disc(48, 84, 7, '#e8ecff');
  // 깃발
  for (const [bx, c] of [[4, banner[0]], [80, banner[1]], [156, banner[0]]]) {
    cv.rect(bx - 2, 26, 24, 3, '#8a6a3a');
    for (let y = 29; y < 120; y++)
      for (let x = 0; x < 20; x++) {
        if (y > 106 && Math.abs(x - 9.5) < (y - 106) * 0.9) continue; // 아래 끝 V자로 자름
        cv.px(bx + x, y, x < 2 || x > 17 ? '#d9b45a' : c);
      }
    // 문장: 별
    const sx = bx + 10;
    const sy = 62;
    for (const [dx, dy] of [[0, -5], [0, -4], [0, -3], [-1, -2], [0, -2], [1, -2], [-5, -1], [-4, -1], [-3, -1], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [3, -1], [4, -1], [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [-3, 2], [-2, 2], [2, 2], [3, 2], [-4, 3], [-3, 3], [3, 3], [4, 3]])
      cv.px(sx + dx, sy + dy, '#ffd27a');
  }
  // 횃불
  for (const tx of [22, W - 25]) {
    cv.glow(tx + 1, 150, 34, '#ffb35a', 0.5, 5);
    cv.rect(tx - 1, 154, 5, 3, '#4a3a2a');
    cv.rect(tx, 150, 3, 14, '#6b4a2a');
    cv.rect(tx - 1, 144, 5, 6, '#ff8a3a');
    cv.rect(tx, 141, 3, 4, '#ffd27a');
    cv.px(tx + 1, 140, '#fff3c0');
  }
  // 바닥 (나무 판자, 원근)
  for (let y = floorY; y < H; y++) {
    const t = (y - floorY) / (H - floorY);
    const plank = 10 + t * 14;
    for (let x = 0; x < W; x++) {
      const px = (x - W / 2) / (0.6 + t * 0.8);
      const idx = Math.floor(px / plank);
      const edge = Math.abs(px - Math.round(px / plank) * plank) < 0.6;
      const n = noise(idx, Math.floor(y / 20), 7);
      cv.px(x, y, edge ? '#3a2616' : n < 0.3 ? '#6b4528' : n > 0.75 ? '#8a5c36' : '#7a512f');
    }
  }
  cv.rect(0, floorY, W, 3, '#2a1c12');
  // 양탄자
  for (let y = 292; y < H; y++) {
    const t = (y - 292) / (H - 292);
    const half = 34 + t * 40;
    for (let x = Math.floor(W / 2 - half); x < W / 2 + half; x++) {
      const border = Math.abs(x - W / 2) > half - 4 - t * 3;
      cv.px(x, y, border ? '#d9b45a' : banner[1]);
    }
  }
  cv.ellipse(W / 2, 300, 70, 26, '#ffd9a0', 0.08);
  cv.save(`art/backgrounds/${name}.png`, BG_SCALE);
}
hall('roster', ['#2f4f9a', '#8a2a3a']);
hall('detail', ['#5a2f7a', '#2f5a5a']);

// 모험: 위에서 본 지도 (길·마디는 화면에서 그림)
{
  const cv = new Canvas(W, H);
  for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) tile(cv, noise(x, y, 2) > 0.86 ? 2 : noise(x, y, 3) > 0.45 ? 1 : 0, x, y);
  // 물 (왼쪽 위 호수, 오른쪽 강)
  const water = (x, y) => {
    const lake = ((x - 18) / 34) ** 2 + ((y - 120) / 46) ** 2 < 1;
    const river = Math.abs(x - (150 + Math.sin(y / 30) * 12)) < 9 + Math.sin(y / 13) * 2 && y > 150;
    return lake || river;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!water(x, y)) continue;
      const shore = !water(x - 1, y) || !water(x + 1, y) || !water(x, y - 1) || !water(x, y + 1);
      const wave = (x + Math.floor(y / 3) * 3) % 11 === 0 && y % 3 === 0;
      cv.px(x, y, shore ? '#d9c38a' : wave ? '#9fd8f5' : noise(x, y, 1) < 0.2 ? '#3a78b8' : '#4a8ccc');
    }
  // 숲과 바위
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(noise(i, 1, 8) * 11) * 16;
    const y = Math.floor(noise(i, 2, 8) * 22) * 16;
    if (water(x + 8, y + 8) || Math.abs(x + 8 - W / 2) < 30) continue;
    tile(cv, noise(i, 3, 8) > 0.8 ? 7 : 6, x, y);
  }
  // 아래쪽 성채(출발점)
  castle(cv, W / 2, H - 6, '#5a5470', '#ffd27a', 0.45);
  // 위쪽은 안개(아직 못 간 곳)
  for (let y = 0; y < 110; y++)
    for (let x = 0; x < W; x++) {
      const t = 1 - y / 110;
      const th = (BAYER[y & 3][x & 3] + 0.5) / 16;
      if (t * (0.6 + smooth(x / 14 + y / 30, 3) * 0.6) > th) cv.px(x, y, '#c9cbd8', 0.55);
    }
  // 가장자리 어둡게
  for (let x = 0; x < 14; x++) {
    cv.rect(x, 0, 1, H, '#0b0a12', 0.35 * (1 - x / 14));
    cv.rect(W - 1 - x, 0, 1, H, '#0b0a12', 0.35 * (1 - x / 14));
  }
  cv.save('art/backgrounds/adventure.png', BG_SCALE);
}

// 임무: 수비대 게시판
{
  const cv = new Canvas(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = Math.floor(x / 15);
      const edge = x % 15 === 0;
      const n = noise(p, Math.floor(y / 4), 12);
      cv.px(x, y, edge ? '#2a1a10' : n < 0.25 ? '#5a3a22' : n > 0.85 ? '#7a5232' : '#6a452a');
    }
  for (let y = 0; y < 80; y++) cv.rect(0, y, W, 1, '#0b0a12', 0.6 * (1 - y / 80));
  // 게시판
  const bx = 14;
  const by = 70;
  const bw = W - 28;
  const bh = 230;
  cv.rect(bx - 5, by - 5, bw + 10, bh + 10, '#3a2414');
  cv.rect(bx - 3, by - 3, bw + 6, bh + 6, '#8a5c36');
  for (let y = by; y < by + bh; y++)
    for (let x = bx; x < bx + bw; x++) cv.px(x, y, noise(x, y, 4) < 0.3 ? '#a07848' : noise(x, y, 5) > 0.9 ? '#c69a62' : '#b38858');
  // 붙어 있는 종이
  for (let i = 0; i < 9; i++) {
    const px = bx + 6 + (i % 3) * 52 + noise(i, 1, 2) * 6;
    const py = by + 8 + Math.floor(i / 3) * 74 + noise(i, 2, 2) * 6;
    cv.rect(px + 2, py + 2, 40, 54, '#00000033');
    cv.rect(px, py, 40, 54, i % 4 === 0 ? '#f3e2b3' : '#efe6d2');
    for (let l = 0; l < 6; l++) cv.rect(px + 5, py + 12 + l * 7, 30 - (l % 3) * 6, 1, '#9b7b4c');
    cv.rect(px + 18, py - 1, 4, 4, ['#e5534b', '#5fd3f3', '#f0b429'][i % 3]);
  }
  // 촛불
  for (const cx of [10, W - 14]) {
    cv.glow(cx + 2, 318, 26, '#ffb35a', 0.45, 5);
    cv.rect(cx, 320, 5, 14, '#efe6d2');
    cv.rect(cx + 2, 315, 1, 5, '#ffd27a');
    cv.rect(cx - 2, 334, 9, 3, '#8a6a3a');
  }
  // 아래 탁자
  cv.rect(0, 336, W, 24, '#3a2414');
  cv.rect(0, 336, W, 3, '#6a452a');
  cv.save('art/backgrounds/missions.png', BG_SCALE);
}

// 우편: 우편실 (편지 칸 선반, 책상)
{
  const cv = new Canvas(W, H);
  cv.vgrad(0, H, ['#1a1420', '#2a1f2e', '#3a2a30']);
  // 선반 칸
  const cols = 6;
  const rows = 10;
  const cw = 26;
  const ch = 22;
  const ox = (W - cols * cw) / 2;
  const oy = 20;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = ox + c * cw;
      const y = oy + r * ch;
      cv.rect(x, y, cw, ch, '#5a3a22');
      cv.rect(x + 2, y + 2, cw - 4, ch - 4, '#22160e');
      const n = noise(r, c, 3);
      if (n > 0.35) {
        const k = Math.floor(n * 3);
        for (let e = 0; e < k + 1; e++) cv.rect(x + 4 + e * 2, y + 6 - e, cw - 10, ch - 9 + e, e % 2 ? '#efe6d2' : '#d9cba8');
        if (n > 0.8) cv.rect(x + cw / 2 - 2, y + ch / 2, 4, 3, '#e5534b');
      }
    }
  for (let y = 0; y < 60; y++) cv.rect(0, y, W, 1, '#0b0a12', 0.55 * (1 - y / 60));
  // 등불
  cv.glow(W / 2, 250, 70, '#ffc070', 0.35, 6);
  cv.rect(W / 2 - 1, 236, 3, 10, '#2a2433');
  cv.rect(W / 2 - 4, 246, 9, 10, '#ffe9a8');
  cv.rect(W / 2 - 5, 244, 11, 2, '#2a2433');
  cv.rect(W / 2 - 5, 256, 11, 2, '#2a2433');
  // 책상
  cv.rect(0, 268, W, 92, '#4a2e1a');
  cv.rect(0, 268, W, 4, '#7a5232');
  for (let y = 272; y < H; y += 9) cv.rect(0, y, W, 1, '#3a2414');
  // 책상 위 편지 더미
  for (let i = 0; i < 5; i++) cv.rect(20 + i, 280 - i * 3, 46, 26, i % 2 ? '#efe6d2' : '#d9cba8');
  cv.rect(38, 272, 8, 5, '#e5534b');
  for (let i = 0; i < 3; i++) cv.rect(116 - i, 286 - i * 3, 44, 24, i % 2 ? '#efe6d2' : '#cfe0f0');
  cv.save('art/backgrounds/mail.png', BG_SCALE);
}

// ---------------- 서 있는 캐릭터 ----------------
// art/heroes/<id>.png 정면(첫 줄) 첫 칸을 잘라 24배로 키움
for (const id of ['c01', 'c02', 'c03', 'c04', 'c05', 'c06', 'c07', 'c08']) {
  const rel = `art/standing/${id}.png`;
  if (existsSync(join(root, rel)) && !force) {
    console.log('keep ', rel);
    continue;
  }
  const src = readPng(`art/heroes/${id}.png`);
  let x0 = 32;
  let y0 = 32;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++)
      if (src.data[(y * src.width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const cv = new Canvas(x1 - x0 + 1, y1 - y0 + 1);
  cv.blit(src, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0);
  cv.save(rel, 24);
}

// ---------------- UI 아이콘 (16×16 도트, 외곽선 자동, 8배) ----------------
const OUT = '#14121c';
function icon(name, draw) {
  const cv = new Canvas(18, 18);
  const g = new Canvas(16, 16);
  draw(g);
  // 외곽선: 그림 주변 1칸
  for (let y = -1; y < 17; y++)
    for (let x = -1; x < 17; x++) {
      const inside = x >= 0 && y >= 0 && x < 16 && y < 16 && g.get(x, y) > 0;
      if (inside) continue;
      let near = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < 16 && yy < 16 && g.get(xx, yy) > 0) near = true;
      }
      if (near) cv.px(x + 1, y + 1, OUT);
    }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const i = (y * 16 + x) * 4;
      if (g.d[i + 3] === 0) continue;
      const c = '#' + [0, 1, 2].map((k) => Math.round(g.d[i + k]).toString(16).padStart(2, '0')).join('');
      cv.px(x + 1, y + 1, c, g.d[i + 3]);
    }
  cv.save(`art/ui/${name}.png`, 8);
}
const G = (rows, pal) => (g) => g.grid(rows, pal, 0, 0);

icon('attend', G(
  [
    '................',
    '..d.........d...',
    '.RdRRRRRRRRRdRR.',
    '.RRRRRRRRRRRRRR.',
    '.rrrrrrrrrrrrrr.',
    '.WWWWWWWWWWWWWW.',
    '.WWWWWWWWWWWGWW.',
    '.WWWWWWWWWWGGWW.',
    '.WWGWWWWWWGGWWW.',
    '.WWGGWWWWGGWWWW.',
    '.WWWGGWWGGWWWWW.',
    '.WWWWGGGGWWWWWW.',
    '.WWWWWGGWWWWWWW.',
    '.WWWWWWWWWWWWWW.',
    '.wwwwwwwwwwwwww.',
    '................',
  ],
  { d: '#5a5466', R: '#e5534b', r: '#b23a34', W: '#f4f1e8', w: '#c9c3b3', G: '#3fae6a' }
));
icon('mission', G(
  [
    '................',
    '..YYYYYYYYYYYY..',
    '.yYYYYYYYYYYYYy.',
    '..PPPPPPPPPPPP..',
    '..PGGPLLLLLLPP..',
    '..PGGPPPPPPPPP..',
    '..PPPPPPPPPPPP..',
    '..PGGPLLLLLPPP..',
    '..PGGPPPPPPPPP..',
    '..PPPPPPPPPPPP..',
    '..PRRPLLLLLLPP..',
    '..PRRPPPPPPPPP..',
    '..PPPPPPPPPPPP..',
    '.yYYYYYYYYYYYYy.',
    '..YYYYYYYYYYYY..',
    '................',
  ],
  { Y: '#c89b5a', y: '#8a6a3a', P: '#f3e2b3', L: '#9b7b4c', G: '#3fae6a', R: '#c9c3b3' }
));
icon('mail', G(
  [
    '................',
    '................',
    '................',
    '.WWWWWWWWWWWWWW.',
    '.wWWWWWWWWWWWWw.',
    '.WwWWWWWWWWWWwW.',
    '.WWwWWWWWWWWwWW.',
    '.WWWwWWWWWWwWWW.',
    '.WWWWwWRRWwWWWW.',
    '.WWWWWwRRwWWWWW.',
    '.WWWWWWWWWWWWWW.',
    '.WWWWWWWWWWWWWW.',
    '.WWWWWWWWWWWWWW.',
    '.ssssssssssssss.',
    '................',
    '................',
  ],
  { W: '#f4f1e8', w: '#b7ae9a', s: '#c9c3b3', R: '#e5534b' }
));
icon('roster', G(
  [
    '................',
    '......HHHH......',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '...HHhSSSShHH...',
    '...HSSESSESSH...',
    '...hSSSSSSSSh...',
    '....SSSSSSSS....',
    '.....SSSSSS.....',
    '....OOOAAOOO....',
    '...OOOOAAOOOO...',
    '..OOOOOAAOOOOO..',
    '..OOOOOOOOOOOO..',
    '..OOOOOOOOOOOO..',
    '..oooooooooooo..',
    '................',
  ],
  { H: '#8a5a2b', h: '#64411f', S: '#f6d2b0', E: '#1d1a26', O: '#3b6fd8', o: '#2a4f9a', A: '#f0d070' }
));
icon('gacha', G(
  [
    '..*.............',
    '.***...BB.......',
    '..*...B..B......',
    '......GGGG...*..',
    '.....GGGGGG.....',
    '....GGgGGGGG....',
    '....GgGGGGGG....',
    '....GgGGGGGG....',
    '...GGgGGGGGGG...',
    '...GGGGGGGGGG...',
    '..GGGGGGGGGGGG..',
    '.DDDDDDDDDDDDDD.',
    '................',
    '......CCCC....*.',
    '.......CC....***',
    '..............*.',
  ],
  { G: '#e8c45a', g: '#fff2b0', D: '#b08a2e', B: '#b08a2e', C: '#8a6d2b', '*': '#9fe3ff' }
));
icon('adventure', (g) => {
  // 엇갈린 두 자루 검
  for (let i = 0; i < 10; i++) {
    g.px(1 + i, 1 + i, '#e5e9f0');
    g.px(2 + i, 1 + i, '#aeb6c4');
    g.px(14 - i, 1 + i, '#e5e9f0');
    g.px(13 - i, 1 + i, '#aeb6c4');
  }
  for (const s of [1, -1]) {
    const bx = s > 0 ? 0 : 15;
    // 손잡이 가드
    for (let k = -2; k <= 2; k++) g.px(bx + s * (11 + k), 11 - k, '#f0b429');
    g.px(bx + s * 12, 12, '#7a4e22');
    g.px(bx + s * 13, 13, '#7a4e22');
    g.px(bx + s * 14, 14, '#f0b429');
  }
});
icon('back', G(
  [
    '................',
    '................',
    '.......WW.......',
    '......WWW.......',
    '.....WWW........',
    '....WWW.........',
    '...WWWWWWWWWWW..',
    '..WWWWWWWWWWWW..',
    '..WWWWWWWWWWWW..',
    '...WWWWWWWWWWW..',
    '....WWW.........',
    '.....WWW........',
    '......WWW.......',
    '.......WW.......',
    '................',
    '................',
  ],
  { W: '#f4f1e8' }
));
icon('home', G(
  [
    '................',
    '.......RR.......',
    '......RRRR..cc..',
    '.....RRRRRR.cc..',
    '....RRRRRRRRcc..',
    '...RRRRRRRRRRR..',
    '..RRRRRRRRRRRRR.',
    '.rrrrrrrrrrrrrrr',
    '...WWWWWWWWWWW..',
    '...WWDDWWWLLWW..',
    '...WWDDWWWLLWW..',
    '...WWDDWWWWWWW..',
    '...WWDDWWWWWWW..',
    '...wwDDwwwwwww..',
    '................',
    '................',
  ],
  { R: '#c0392b', r: '#8a2a20', c: '#6b6577', W: '#efe6d2', w: '#c9bfa8', D: '#6b4423', L: '#ffd27a' }
));
icon('eye', G(
  [
    '................',
    '................',
    '................',
    '.....WWWWWW.....',
    '...WWWWWWWWWW...',
    '..WWWWBBBBWWWW..',
    '.WWWWBBKKBBWWWW.',
    'WWWWWBKKKKBWWWWW',
    '.WWWWBBKKBBWWWW.',
    '..WWWWBBBBWWWW..',
    '...WWWWWWWWWW...',
    '.....WWWWWW.....',
    '................',
    '................',
    '................',
    '................',
  ],
  { W: '#f4f1e8', B: '#5fa8e0', K: '#14121c' }
));
icon('gem', G(
  [
    '................',
    '................',
    '....LLLLLLLL....',
    '...LWLLCLLCCL...',
    '..LWLLCCCLCCCL..',
    '.CCCCCCCCCCCCCC.',
    '..CCCCCCCCCCCC..',
    '...CCdCCCCdCC...',
    '....CCdCCdCC....',
    '.....CCddCC.....',
    '......CddC......',
    '.......dd.......',
    '................',
    '................',
    '................',
    '................',
  ],
  { L: '#b7f0ff', W: '#ffffff', C: '#5fd3f3', d: '#2a9ac0' }
));
icon('coin', G(
  [
    '................',
    '.....YYYYYY.....',
    '...YYyyyyyyYY...',
    '..YyyYYYYYYyyY..',
    '..YyYYYYYYYYyY..',
    '.YyYYYdddYYYYyY.',
    '.YyYYdYYYdYYYyY.',
    '.YyYYdYYYYYYYyY.',
    '.YyYYdYYYYYYYyY.',
    '.YyYYdYYYdYYYyY.',
    '.YyYYYdddYYYYyY.',
    '..YyYYYYYYYYyY..',
    '..YyyYYYYYYyyY..',
    '...YYyyyyyyYY...',
    '.....YYYYYY.....',
    '................',
  ],
  { Y: '#facc15', y: '#d9a30a', d: '#a87a06' }
));
icon('stamina', G(
  [
    '................',
    '.........GGG....',
    '........GGG.....',
    '.......GGG......',
    '......GGG.......',
    '.....GGG........',
    '....GGGGGGGG....',
    '...GGGGGGGG.....',
    '.......GGG......',
    '......GGG.......',
    '.....GGG........',
    '....GGG.........',
    '...GG...........',
    '..G.............',
    '................',
    '................',
  ],
  { G: '#4cc38a' }
));
icon('potion', G(
  [
    '................',
    '......CCCC......',
    '......cccc......',
    '.......GG.......',
    '.......GG.......',
    '......GGGG......',
    '.....GBBBBG.....',
    '....GBWBBBBG....',
    '...GBWBBBBBBG...',
    '...GBBBBBBBBG...',
    '...GBBBBBBBBG...',
    '...GbBBBBBBbG...',
    '....GbbbbbbG....',
    '.....GGGGGG.....',
    '................',
    '................',
  ],
  { C: '#8a5a2b', c: '#6b4423', G: '#cfe8ff', B: '#a78bfa', b: '#7c5fd0', W: '#ffffff' }
));
icon('star', G(
  [
    '................',
    '.......YY.......',
    '.......YY.......',
    '......YYYY......',
    '......YYYY......',
    '.YYYYYYWYYYYYYY.',
    '..YYYYYWYYYYYY..',
    '...YYYYYYYYYY...',
    '....YYYYYYYY....',
    '....YYYYYYYY....',
    '...YYYYyyYYYY...',
    '...YYYy..yYYY...',
    '..YYy......yYY..',
    '..Yy........yY..',
    '................',
    '................',
  ],
  { Y: '#f0b429', y: '#c08a10', W: '#fff2b0' }
));
icon('sword', (g) => {
  for (let i = 0; i < 10; i++) {
    g.px(5 + i, 10 - i, '#e5e9f0');
    g.px(5 + i, 11 - i, '#aeb6c4');
  }
  for (let k = -2; k <= 2; k++) g.px(4 + k, 11 + k, '#f0b429');
  g.px(3, 13, '#7a4e22');
  g.px(2, 14, '#7a4e22');
  g.px(1, 15, '#f0b429');
});
icon('info', G(
  [
    '................',
    '..BBBBBBBBBBB...',
    '..BWWWWWWWWWBb..',
    '..BWLLLLLLLWBb..',
    '..BWWWWWWWWWBb..',
    '..BWLLLLLLWWBb..',
    '..BWWWWWWWWWBb..',
    '..BWLLLLLLLWBb..',
    '..BWWWWWWWWWBb..',
    '..BWLLLLWWWWBb..',
    '..BWWWWWWWWWBb..',
    '..BWWWWWWWWWBb..',
    '..BBBBBBBBBBBb..',
    '...bbbbbbbbbbb..',
    '................',
    '................',
  ],
  { B: '#3b6fd8', b: '#24458a', W: '#f4f1e8', L: '#9aa0b4' }
));
icon('dev', (g) => {
  // 렌치
  const M = '#c9ced8';
  const m = '#8a92a3';
  for (let i = 0; i < 9; i++) {
    g.px(3 + i, 12 - i, M);
    g.px(4 + i, 12 - i, m);
  }
  for (const [x, y] of [[10, 1], [11, 1], [13, 3], [13, 4], [9, 2], [9, 3], [10, 4], [11, 5], [12, 5], [14, 2], [14, 3], [12, 1]]) g.px(x, y, M);
  for (const [x, y] of [[1, 12], [1, 13], [2, 14], [3, 14], [1, 14], [2, 11], [4, 14], [0, 13]]) g.px(x, y, M);
  g.px(2, 13, '#f0b429');
  g.px(12, 3, '#14121c');
});
