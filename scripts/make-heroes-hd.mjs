// 캐릭터 임시 그림 (고해상도 도트): 한 칸 96×96 (예전 32×32 칸의 9배 픽셀)
// 만드는 것 (이미 있어도 덮어씀 — 직접 그린 그림이 있으면 이 스크립트를 돌리지 마세요):
//   art/heroes/<id>.png    384×768  전투 걷기 그림. 가로 4칸(걷기 프레임) × 세로 8줄(방향)
//   art/standing/<id>.png  정면 그림을 8배로 키운 것 (로비·모집·캐릭터 화면)
//   art/portraits/<id>.png 256×256 얼굴 그림 (등급 배경)
// 사용: node scripts/make-heroes-hd.mjs [c01 c02 ...]   (아무것도 안 주면 8명 전부)
import { PNG } from 'pngjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const K = 2; // 48칸 설계를 몇 배 픽셀로 그릴지
const F = 48 * K; // 한 칸 (96×96)
const DIRS = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right'];
// 오른쪽을 보는 기준 각도 (0 정면, 90 오른쪽 측면, 180 뒤). 왼쪽은 좌우 반전
const ANGLE = { down: 0, down_right: 45, right: 90, up_right: 135, up: 180 };

// ---------- 캐릭터 ----------
// hair 스타일: short, pony(뒤로 묶음), side(옆으로 묶음), long, spiky
// hat: wizard, witch, helm, halo / outfit: tunic, robe, dress, armor
const HEROES = {
  c01: { hair: '#8a5a2b', eye: '#6b3d1e', outfit: '#3b6fd8', accent: '#e8e2d0', trim: '#c9a23a', style: 'short', wear: 'tunic', weapon: 'sword', rarity: 'R' },
  c02: { hair: '#e8b84a', eye: '#2f8a4a', outfit: '#3f9a4a', accent: '#7a4e22', trim: '#d9c27a', style: 'pony', wear: 'tunic', weapon: 'bow', rarity: 'R' },
  c03: { hair: '#6b4fc0', eye: '#7b4fd6', outfit: '#7b4fd6', accent: '#ffcc33', trim: '#ffcc33', style: 'short', wear: 'robe', hat: 'wizard', weapon: 'staff', rarity: 'R' },
  c04: { hair: '#3a3a3a', eye: '#3a4a6a', outfit: '#8a8f99', accent: '#c9a23a', trim: '#c9a23a', style: 'short', wear: 'armor', hat: 'helm', weapon: 'shield', rarity: 'R' },
  c05: { hair: '#7fd6c2', eye: '#1f8a7a', outfit: '#2a9d8f', accent: '#ffffff', trim: '#ffffff', style: 'side', wear: 'dress', weapon: 'fan', rarity: 'SR' },
  c06: { hair: '#cfe8ff', eye: '#3d7bd8', outfit: '#3d5fb8', accent: '#9fe3ff', trim: '#9fe3ff', style: 'long', wear: 'dress', hat: 'witch', weapon: 'ice', rarity: 'SR' },
  c07: { hair: '#c0392b', eye: '#d97a1e', outfit: '#2c2c3a', accent: '#e67e22', trim: '#e67e22', style: 'spiky', wear: 'armor', cape: '#a8282b', weapon: 'spear', rarity: 'SSR' },
  c08: { hair: '#f7e08a', eye: '#c08a2a', outfit: '#fbfbff', accent: '#f1c40f', trim: '#f1c40f', style: 'long', wear: 'robe', hat: 'halo', weapon: 'star', rarity: 'SSR' },
};
const SKIN = '#f8d8bc';

// ---------- 색 도구 ----------
const hex = (c) => {
  const n = parseInt(c.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mul = (c, f) => toHex(hex(c).map((v) => v * f));
const mix = (a, b, t) => {
  const A = hex(a);
  const B = hex(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};
const lighten = (c, t) => mix(c, '#ffffff', t);
const INK = '#221c2e';

// ---------- 한 칸 그리기 (칸 안 좌표, 라벨 붙여 칠함) ----------
class Cell {
  // 그리는 좌표는 48칸 기준(논리), 실제 픽셀은 K배(96). 곡선·외곽선·그림자·눈은 실제 픽셀로 섬세하게
  constructor() {
    this.c = new Array(F * F).fill(null); // 색
    this.l = new Array(F * F).fill(null); // 라벨 (그림자·외곽선 계산용)
  }
  px(x, y, color, label) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= F || y >= F || !color) return;
    this.c[y * F + x] = color;
    this.l[y * F + x] = label;
  }
  set(x, y, color, label) {
    const X = Math.round(x) * K;
    const Y = Math.round(y) * K;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) this.px(X + i, Y + j, color, label);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= F || y >= F) return null;
    return this.c[y * F + x];
  }
  lab(x, y) {
    if (x < 0 || y < 0 || x >= F || y >= F) return null;
    return this.l[y * F + x];
  }
  ellipse(cx, cy, rx, ry, color, label, clip) {
    for (let Y = Math.floor((cy - ry) * K); Y <= Math.ceil((cy + ry) * K); Y++)
      for (let X = Math.floor((cx - rx) * K); X <= Math.ceil((cx + rx) * K); X++) {
        const dx = ((X + 0.5) / K - cx) / rx;
        const dy = ((Y + 0.5) / K - cy) / ry;
        if (dx * dx + dy * dy <= 1 && (!clip || clip((X + 0.5) / K, (Y + 0.5) / K))) this.px(X, Y, color, label);
      }
  }
  rect(x0, y0, w, h, color, label) {
    for (let Y = Math.round(y0 * K); Y < Math.round((y0 + h) * K); Y++)
      for (let X = Math.round(x0 * K); X < Math.round((x0 + w) * K); X++) this.px(X, Y, color, label);
  }
  /** 위 너비 w0, 아래 너비 w1인 사다리꼴 (가운데 cx) */
  trap(cx, y0, y1, w0, w1, color, label) {
    for (let Y = y0 * K; Y < (y1 + 1) * K; Y++) {
      const t = Math.min(1, (Y / K - y0) / Math.max(1, y1 - y0));
      const w = w0 + (w1 - w0) * t;
      for (let X = Math.round((cx - w / 2) * K); X < Math.round((cx + w / 2) * K); X++) this.px(X, Y, color, label);
    }
  }
  line(x0, y0, x1, y1, color, label, thick = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * K * 2 + 1;
    for (let i = 0; i <= n; i++) {
      const x = (x0 + ((x1 - x0) * i) / n) * K;
      const y = (y0 + ((y1 - y0) * i) / n) * K;
      for (let k = 0; k < thick * K; k++) for (let j = 0; j < K; j++) this.px(x + k, y + j, color, label);
    }
  }
  /** 입체감: 빛이 왼쪽 위에서 → 오른쪽·아래 가장자리는 어둡게, 왼쪽 위 가장자리는 밝게 */
  shade(labels) {
    const out = this.c.slice();
    for (let y = 0; y < F; y++)
      for (let x = 0; x < F; x++) {
        const L = this.l[y * F + x];
        if (!L || !labels.includes(L)) continue;
        const same = (dx, dy) => this.lab(x + dx, y + dy) === L;
        const base = this.c[y * F + x];
        if (!same(3, 0) || !same(2, 2) || !same(0, 3)) out[y * F + x] = mul(base, 0.8);
        else if (!same(-2, 0) || !same(0, -2)) out[y * F + x] = lighten(base, L === 'hair' ? 0.28 : 0.15);
      }
    this.c = out;
  }
  /** 바깥 외곽선: 빈 칸 중 그림과 맞닿은 곳을 옆 색보다 아주 어둡게 */
  outline() {
    const out = this.c.slice();
    for (let y = 0; y < F; y++)
      for (let x = 0; x < F; x++) {
        if (this.c[y * F + x]) continue;
        const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)].find(Boolean);
        if (n) out[y * F + x] = mix(mul(n, 0.35), INK, 0.5);
      }
    this.c = out;
  }
  /** 서로 다른 부위 사이 안쪽 선 (머리카락·얼굴, 옷·피부 등) */
  inner(pairs) {
    const out = this.c.slice();
    for (let y = 0; y < F; y++)
      for (let x = 0; x < F; x++) {
        const L = this.l[y * F + x];
        if (!L) continue;
        for (const [a, b] of pairs) {
          if (L !== a) continue;
          if ([this.lab(x, y + 1), this.lab(x + 1, y), this.lab(x - 1, y)].includes(b)) {
            out[y * F + x] = mix(this.c[y * F + x], INK, 0.55);
          }
        }
      }
    this.c = out;
  }
}

// ---------- 캐릭터 한 칸 ----------
function drawHero(cell, h, angle, frame) {
  const rad = (angle * Math.PI) / 180;
  const s = Math.sin(rad); // 오른쪽으로 돌아간 정도
  const c = Math.cos(rad); // 앞을 보는 정도 (뒤면 음수)
  const back = c < -0.2;
  const side = Math.abs(c) < 0.3;
  const step = [0, 1, 0, -1][frame]; // 걸음
  const bob = frame % 2 === 1 ? 1 : 0;
  const cx = 24;
  const hy = 15 + bob; // 머리 중심
  const by = 26 + bob; // 몸 위
  const hair = h.hair;
  const out = h.outfit;
  const boot = '#5a3a24';
  const longSkirt = h.wear === 'robe' || h.wear === 'dress';

  // 1) 뒤쪽: 긴 머리, 망토, 뒤로 묶은 머리
  if (h.style === 'long') {
    const w = back ? 22 : 20 - Math.abs(s) * 4;
    cell.trap(cx - s * 2, hy, by + 10, w, w + 2, hair, 'hair');
  }
  if (h.cape) {
    const w = back ? 18 : 14;
    cell.trap(cx - s * 3, by + 1, by + 15, w - 4, w + 2, h.cape, 'cape');
  }
  if (h.style === 'pony' && !back) {
    // 측면·정면에서는 머리 뒤로 늘어진 꼬리
    cell.ellipse(cx - s * 10, hy + 6, 3.5, 7, hair, 'hair');
  }
  // 뒤를 볼 때 무기는 몸 뒤
  const weaponBehind = back || side;
  if (weaponBehind) drawWeapon(cell, h, cx, by, s, c, step, true);

  // 2) 다리
  const legY = by + 11;
  const legH = 7;
  if (side) {
    cell.rect(Math.round(cx - 2 + step * 2), legY - (step < 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
    cell.rect(Math.round(cx - 2 - step * 2), legY - (step > 0 ? 1 : 0), 4, legH, '#4a3f50', 'leg');
  } else {
    const spread = 3.5 - Math.abs(s) * 1.5;
    cell.rect(Math.round(cx - spread - 2), legY - (step > 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
    cell.rect(Math.round(cx + spread - 2), legY - (step < 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
  }
  // 신발
  for (let y = (legY + legH - 3) * K; y < (legY + legH) * K; y++)
    for (let x = 0; x < F; x++) if (cell.lab(x, y) === 'leg') cell.px(x, y, boot, 'boot');

  // 3) 몸통·치마
  const bw = 15 - Math.abs(s) * 4; // 몸 너비 (옆이면 좁음)
  if (longSkirt) {
    cell.trap(cx + s, by, by + 13 - (h.wear === 'dress' ? 2 : 0), bw - 1, bw + 6, out, 'cloth');
  } else {
    cell.trap(cx + s, by, by + 11, bw, bw + 1, out, 'cloth');
  }
  // 옷 무늬: 가운데 장식 띠, 허리띠
  if (!back) {
    const mx = cx + s * 3;
    if (h.wear === 'armor') {
      cell.trap(mx, by + 1, by + 7, bw - 5, bw - 6, mix(out, '#ffffff', 0.25), 'plate');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 8, Math.round(bw - 2), 2, h.trim, 'trim');
    } else if (h.wear === 'robe') {
      cell.rect(Math.round(mx - 1), by, 3, 13, h.trim, 'trim');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 6, Math.round(bw - 2), 1, h.trim, 'trim');
    } else if (h.wear === 'dress') {
      cell.trap(mx, by, by + 3, 7, 5, h.accent, 'trim');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 6, Math.round(bw - 2), 2, mul(out, 0.7), 'cloth2');
    } else {
      cell.trap(mx, by, by + 3, 6, 3, h.accent, 'trim');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 8, Math.round(bw - 1), 2, '#5a3a24', 'belt');
      cell.rect(Math.round(mx - 1), by + 8, 2, 2, h.trim, 'trim');
    }
  }

  // 4) 팔 (걸을 때 흔들림)
  const armColor = h.wear === 'armor' ? mix(out, '#ffffff', 0.15) : out;
  if (side) {
    const ax = cx + s * 1 - step * 2;
    cell.rect(Math.round(ax - 1.5), by + 1, 3, 8, armColor, 'arm');
    cell.rect(Math.round(ax - 1.5), by + 9, 3, 2, SKIN, 'skin');
  } else {
    const off = bw / 2 + 1.5;
    for (const [dir, sw] of [[-1, step], [1, -step]]) {
      const ax = cx + s + dir * off;
      cell.rect(Math.round(ax - 1.5), by + 1 + (sw > 0 ? -1 : 0), 3, 8, armColor, 'arm');
      cell.rect(Math.round(ax - 1.5), by + 9 + (sw > 0 ? -1 : 0), 3, 2, back ? mul(SKIN, 0.9) : SKIN, 'skin');
    }
  }

  // 5) 머리
  const headClip = (x, y) => {
    const dx = (x + 0.5 - cx) / 11;
    const dy = (y + 0.5 - hy) / 10.5;
    return dx * dx + dy * dy <= 1;
  };
  cell.ellipse(cx, hy, 11, 10.5, hair, 'hair');
  const fx = cx + s * 5.5; // 얼굴 가운데
  if (c > -0.35) {
    // 얼굴
    const rx = 8.5 - Math.abs(s) * 2;
    cell.ellipse(fx, hy + 3, rx, 7.5, SKIN, 'skin', headClip);
    // 앞머리: 지그재그
    for (let x = 0; x < F; x++)
      for (let y = 0; y < F; y++) {
        if (cell.lab(x, y) !== 'skin' || y / K > hy + 4) continue;
        const k = (x + 0.5) / K - fx;
        const fringe = hy - 3 + Math.abs(Math.sin(k * 0.75)) * 3.2 + (h.style === 'spiky' ? 1 : 0);
        if ((y + 0.5) / K < fringe) cell.px(x, y, hair, 'hair');
      }
    // 옆머리 (얼굴 양쪽을 덮음)
    for (const d of [-1, 1]) {
      const sx = fx + d * (rx - 0.5);
      if (side && d > 0) continue; // 옆모습: 얼굴 쪽은 비움
      cell.rect(Math.round(sx - (d < 0 ? 1 : 2)), hy - 2, 3, 9 + (h.style === 'long' ? 4 : 0), hair, 'hair');
    }
  } else {
    // 뒤: 볼만 살짝
    cell.ellipse(cx + s * 10, hy + 4, 1.8, 3.5, SKIN, 'skin', headClip);
  }
  // 머리 모양
  if (h.style === 'spiky') {
    for (let i = -3; i <= 3; i++) {
      const x0 = cx + i * 3.4 - s * 2;
      cell.line(x0, hy - 8, x0 + (i - s * 2) * 0.9, hy - 14 + Math.abs(i) * 1.2, hair, 'hair', 2);
    }
  }
  if (h.style === 'pony' && back) cell.ellipse(cx, hy + 9, 3.5, 7, hair, 'hair');
  if (h.style === 'side') cell.ellipse(cx + 11 - s * 3, hy + 6, 3, 6.5, hair, 'hair');

  // 머리카락 윤기 (천사 고리)
  for (let Y = (hy - 7) * K; Y < (hy - 6) * K + 1; Y++)
    for (let X = (cx - 8) * K; X < (cx + 6) * K; X++)
      if (cell.lab(X, Y) === 'hair' && (X + Y) % 5 !== 0) cell.px(X, Y, lighten(hair, 0.35), 'hair_hi');
  // 6) 얼굴 그리기 (눈·입·볼)
  if (c > -0.2) {
    const eyes = [];
    if (side) eyes.push({ x: fx + 2.5, w: 2 });
    else if (Math.abs(s) > 0.3) eyes.push({ x: fx - 4, w: 2 }, { x: fx + 3, w: 3 });
    else eyes.push({ x: fx - 4.5, w: 3 }, { x: fx + 2, w: 3 });
    const ey = hy;
    for (const e of eyes) {
      const X = Math.round(e.x * K);
      const Y = ey * K;
      const W = e.w === 3 ? 6 : 4;
      const left = e.x < fx;
      for (let j = 0; j < 10; j++)
        for (let i = 0; i < W; i++) {
          let col;
          if (j < 2) col = INK;
          else if (j < 4) col = mul(h.eye, 0.5);
          else if (j < 8) col = h.eye;
          else col = lighten(h.eye, 0.4);
          if (j >= 3 && j <= 6 && i >= W / 2 - 1 && i < W / 2 + 1) col = mul(h.eye, 0.3); // 눈동자
          cell.px(X + i, Y + j, col, 'eye');
        }
      cell.px(X + (left ? -1 : W), Y, INK, 'eye'); // 속눈썹 끝
      cell.px(X + (left ? -1 : W), Y - 1, INK, 'eye');
      cell.px(X + 1, Y + 2, '#ffffff', 'eye'); // 큰 반짝임
      cell.px(X + 2, Y + 2, '#ffffff', 'eye');
      cell.px(X + 1, Y + 3, '#ffffff', 'eye');
      cell.px(X + 2, Y + 3, '#ffffff', 'eye');
      cell.px(X + W - 2, Y + 7, '#ffffff', 'eye'); // 작은 반짝임
      // 눈썹
      for (let i = 0; i < W; i++) cell.px(X + i, Y - 4 + (left ? (i === 0 ? 1 : 0) : i === W - 1 ? 1 : 0), mul(h.hair, 0.6), 'brow');
      // 볼터치
      const bx = X + (left ? -2 : W - 2);
      for (let i = 0; i < 4; i++) cell.px(bx + i, Y + 12, i % 2 ? '#f6b4b0' : '#f2a0a0', 'skin');
    }
    // 입
    const MX = Math.round((fx + (side ? 3 : 0)) * K);
    const MY = (hy + 7) * K;
    cell.px(MX - 1, MY, '#b5545a', 'mouth');
    cell.px(MX, MY, '#b5545a', 'mouth');
    cell.px(MX + 1, MY, '#b5545a', 'mouth');
    cell.px(MX, MY + 1, '#e08a8a', 'mouth');
  }

  // 7) 모자
  if (h.hat === 'wizard' || h.hat === 'witch') {
    const hatC = h.hat === 'wizard' ? '#5a3aa8' : '#2a3466';
    cell.ellipse(cx, hy - 7, 14, 2.6, hatC, 'hat');
    cell.trap(cx - s * 2, hy - 17, hy - 7, 2, 13, hatC, 'hat');
    cell.line(cx - s * 2, hy - 17, cx - s * 2 + 4, hy - 19, hatC, 'hat', 2);
    cell.rect(cx - 6, hy - 9, 12, 2, h.hat === 'wizard' ? '#ffcc33' : '#9fe3ff', 'trim');
  } else if (h.hat === 'helm') {
    for (let x = 0; x < F; x++)
      for (let y = 0; y < (hy - 1) * K; y++) if (['hair', 'hair_hi'].includes(cell.lab(x, y))) cell.px(x, y, '#9aa2ad', 'hat');
    cell.rect(cx - 11, hy - 3, 22, 2, h.trim, 'trim');
    if (!back) cell.rect(Math.round(fx - 1), hy - 10, 2, 7, h.trim, 'trim');
  } else if (h.hat === 'halo') {
    for (let a = 0; a < 360; a += 6) {
      const x = cx + Math.cos((a * Math.PI) / 180) * 8;
      const y = hy - 13 + Math.sin((a * Math.PI) / 180) * 2;
      cell.set(x, y, '#ffe27a', 'halo');
    }
  }
  if (h.style === 'pony' || h.style === 'side') {
    // 머리끈
    const tx = h.style === 'side' ? cx + 10 - s * 3 : back ? cx : cx - s * 9;
    if (h.style === 'side' || back || Math.abs(s) > 0.5) cell.rect(Math.round(tx - 1), hy, 3, 2, h.trim, 'trim');
  }

  // 8) 앞쪽 무기
  if (!weaponBehind) drawWeapon(cell, h, cx, by, s, c, step, false);
}

function drawWeapon(cell, h, cx, by, s, c, step, behind) {
  // 오른손(그림 오른쪽)에 듦. 옆모습이면 몸 앞
  const side = Math.abs(c) < 0.3;
  const hx = side ? cx + 3 - step * 2 : cx + s + 10.5;
  const hy = by + 9;
  const metal = '#dfe5ee';
  const wood = '#8a5a2b';
  switch (h.weapon) {
    case 'sword':
      cell.rect(Math.round(hx), hy - 15, 2, 15, metal, 'weapon');
      cell.rect(Math.round(hx), hy - 15, 1, 15, '#ffffff', 'weapon');
      cell.rect(Math.round(hx - 2), hy - 1, 6, 2, h.trim, 'weapon');
      cell.rect(Math.round(hx), hy + 1, 2, 3, '#5a3a24', 'weapon');
      break;
    case 'spear':
      cell.rect(Math.round(hx), hy - 20, 2, 26, '#6a4a2a', 'weapon');
      cell.trap(hx + 1, hy - 26, hy - 20, 1, 5, metal, 'weapon');
      cell.rect(Math.round(hx - 1), hy - 20, 4, 2, h.accent, 'weapon');
      break;
    case 'staff':
    case 'ice':
    case 'star': {
      cell.rect(Math.round(hx), hy - 16, 2, 22, wood, 'weapon');
      const top = hy - 19;
      if (h.weapon === 'ice') {
        cell.trap(hx + 1, top - 4, top + 3, 1, 6, '#bff0ff', 'gem');
      } else if (h.weapon === 'star') {
        cell.ellipse(hx + 1, top + 1, 3.5, 3.5, '#ffe27a', 'gem');
        cell.rect(Math.round(hx), top - 4, 2, 10, '#fff6c0', 'gem');
        cell.rect(Math.round(hx - 4), top, 10, 2, '#fff6c0', 'gem');
      } else {
        cell.ellipse(hx + 1, top + 1, 3, 3, h.accent, 'gem');
        cell.set(hx, top, '#ffffff', 'gem');
      }
      break;
    }
    case 'bow':
      for (let y = -9; y <= 9; y++) {
        const x = hx + 2 + Math.round(Math.cos((y / 9) * (Math.PI / 2)) * 3);
        cell.set(x, hy - 4 + y, '#7a4e22', 'weapon');
        cell.set(x + 1, hy - 4 + y, '#7a4e22', 'weapon');
      }
      cell.rect(Math.round(hx + 1), hy - 13, 1, 19, '#eeeeee', 'weapon');
      break;
    case 'shield':
      cell.ellipse(hx + (behind ? 0 : 1), hy - 3, 6, 8, '#8a8f99', 'shield');
      cell.ellipse(hx + (behind ? 0 : 1), hy - 3, 4.5, 6.5, h.accent, 'shield2');
      cell.rect(Math.round(hx), hy - 8, 2, 10, '#fff2b0', 'shield2');
      break;
    case 'fan':
      for (let a = -60; a <= 60; a += 4) {
        const r = (a * Math.PI) / 180;
        for (let k = 2; k < 9; k++) cell.set(hx + 1 + Math.sin(r) * k, hy - 3 - Math.cos(r) * k, k > 6 ? h.accent : '#5fd3c0', 'weapon');
      }
      break;
  }
}

function renderCell(h, dir, frame) {
  const base = dir.replace('left', 'right');
  const mirror = dir.endsWith('left');
  const cell = new Cell();
  drawHero(cell, h, ANGLE[base], frame);
  cell.shade(['hair', 'cloth', 'cape', 'arm', 'hat', 'leg', 'plate', 'shield']);
  cell.inner([
    ['hair', 'skin'],
    ['cloth', 'skin'],
    ['arm', 'cloth'],
    ['hat', 'hair'],
    ['cloth', 'leg'],
  ]);
  cell.outline();
  if (mirror) {
    const flipped = new Array(F * F);
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) flipped[y * F + x] = cell.c[y * F + (F - 1 - x)];
    cell.c = flipped;
  }
  return cell.c;
}

// ---------- PNG ----------
function blit(png, colors, ox, oy, scale = 1) {
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      const col = colors[y * F + x];
      if (!col) continue;
      const [r, g, b] = hex(col);
      for (let j = 0; j < scale; j++)
        for (let i = 0; i < scale; i++) {
          const px = ox + x * scale + i;
          const py = oy + y * scale + j;
          if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
          const k = (py * png.width + px) * 4;
          png.data[k] = r;
          png.data[k + 1] = g;
          png.data[k + 2] = b;
          png.data[k + 3] = 255;
        }
    }
}
const save = (rel, png) => {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG.sync.write(png));
  console.log('write', rel, `${png.width}x${png.height}`);
};
function bbox(colors) {
  let x0 = F, y0 = F, x1 = -1, y1 = -1;
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++)
      if (colors[y * F + x]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return { x0, y0, x1, y1 };
}

const only = process.argv.slice(2).filter((a) => /^c\d\d$/.test(a));
for (const [id, h] of Object.entries(HEROES)) {
  if (only.length && !only.includes(id)) continue;
  // 걷기 그림
  const sheet = new PNG({ width: F * 4, height: F * DIRS.length });
  DIRS.forEach((dir, row) => {
    for (let f = 0; f < 4; f++) blit(sheet, renderCell(h, dir, f), f * F, row * F);
  });
  save(`art/heroes/${id}.png`, sheet);

  const front = renderCell(h, 'down', 0);
  const b = bbox(front);
  // 서 있는 그림: 정면을 잘라 8배 (휴대폰에서 크게 띄워도 흐려지지 않게)
  const S = 8;
  const w = b.x1 - b.x0 + 1;
  const hgt = b.y1 - b.y0 + 1;
  const stand = new PNG({ width: w * S, height: hgt * S });
  blit(stand, front, -b.x0 * S, -b.y0 * S, S);
  save(`art/standing/${id}.png`, stand);

  // 얼굴 그림 256: 등급 배경 + 머리·어깨를 3배
  const bg = { R: ['#3a4a63', '#25304a'], SR: ['#5a3a7a', '#2e1f45'], SSR: ['#8a6420', '#3d2a0c'] }[h.rarity];
  const pv = new PNG({ width: 256, height: 256 });
  for (let y = 0; y < 256; y++) {
    const [r, g, bl] = hex(mix(bg[0], bg[1], y / 255));
    for (let x = 0; x < 256; x++) {
      const k = (y * 256 + x) * 4;
      const sparkle = (x * 7 + y * 13) % 97 === 0;
      pv.data[k] = sparkle ? 255 : r;
      pv.data[k + 1] = sparkle ? 255 : g;
      pv.data[k + 2] = sparkle ? 255 : bl;
      pv.data[k + 3] = 255;
    }
  }
  const P = 3;
  const top = Math.max(0, b.y0 - 2);
  blit(pv, front, 128 - (F / 2) * P, 14 - top * P, P);
  save(`art/portraits/${id}.png`, pv);
}
