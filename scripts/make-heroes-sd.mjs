// SD 전투 캐릭터 (2.2등신, 큰 머리·큰 눈) + 동작별 그림
// 만드는 것 (이미 있어도 덮어씀 — 직접 그린 그림이 있으면 돌리지 말거나 id를 적으세요):
//   art/heroes/<id>.png  1728×768: 한 칸 96×96, 가로 18칸 × 세로 8줄(방향)
//     칸: 0~3 걷기 · 4~7 대기(숨쉬기·눈 깜빡) · 8~11 공격 · 12~15 스킬 · 16~17 맞음
//     줄: 정면 · 왼쪽 아래 · 왼쪽 · 왼쪽 위 · 뒤 · 오른쪽 위 · 오른쪽 · 오른쪽 아래
// 서 있는 그림(standing)·얼굴(portraits)은 건드리지 않음 (로비·스토리 일러스트 그대로)
// 사용: node scripts/make-heroes-sd.mjs [c01 c02 ...]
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

// ---------- 동작 (칸 번호 → 자세) ----------
// lean: 몸 기울기(앞+), oy: 몸 위아래(아래+), wa: 무기 각도(0 위, 90 앞), hand: 손 높이(몸 위 기준), eyes: 눈 모양
const POSES = [
  // 걷기 0~3
  ...[0, 1, 2, 3].map((f) => ({ kind: 'walk', step: [0, 1, 0, -1][f], oy: f % 2, lean: 0.5, wa: 0, hand: 7, eyes: 'open' })),
  // 대기 4~7: 천천히 숨쉬기, 마지막에 눈 깜빡
  ...[0, 1, 2, 3].map((f) => ({ kind: 'idle', step: 0, oy: [0, 0, 1, 1][f], lean: 0, wa: 0, hand: 7 + [0, 0, 1, 1][f], eyes: f === 3 ? 'blink' : 'open' })),
  // 공격 8~11: 들어올림 → 휘두름 → 끝까지 → 돌아옴
  { kind: 'attack', step: 0, oy: 0, lean: -1, wa: -70, hand: 2, eyes: 'focus' },
  { kind: 'attack', step: 1, oy: 1, lean: 2.5, wa: 95, hand: 6, eyes: 'focus', swing: true },
  { kind: 'attack', step: 1, oy: 1, lean: 2, wa: 140, hand: 8, eyes: 'focus' },
  { kind: 'attack', step: 0, oy: 0, lean: 0.5, wa: 30, hand: 7, eyes: 'open' },
  // 스킬 12~15: 웅크림 → 뛰어올라 무기 높이 → 빛 터짐 → 착지
  { kind: 'skill', step: 0, oy: 2, lean: 0, wa: -25, hand: 6, eyes: 'focus' },
  { kind: 'skill', step: 0, oy: -3, lean: 0, wa: 0, hand: -4, eyes: 'focus', aura: 1 },
  { kind: 'skill', step: 0, oy: -2, lean: 0, wa: 10, hand: -3, eyes: 'shine', aura: 2 },
  { kind: 'skill', step: 0, oy: 0, lean: 0.5, wa: 25, hand: 5, eyes: 'open', aura: 0.5 },
  // 맞음 16~17
  { kind: 'hit', step: 0, oy: 0, lean: -2.5, wa: -30, hand: 4, eyes: 'hurt' },
  { kind: 'hit', step: 0, oy: 1, lean: -1, wa: -10, hand: 6, eyes: 'squint' },
];

// ---------- SD 캐릭터 한 칸 ----------
function drawSD(cell, h, angle, pose) {
  const rad = (angle * Math.PI) / 180;
  const s = Math.sin(rad); // 오른쪽으로 돌아간 정도
  const c = Math.cos(rad); // 앞을 보는 정도
  const back = c < -0.2;
  const side = Math.abs(c) < 0.3;
  const cx0 = 24;
  const step = pose.step;
  // 기울기: 옆을 볼 때는 앞(+x)으로, 정면·뒤에서는 위아래로만
  const lx = pose.lean * s;
  const ly = pose.lean * (1 - Math.abs(s)) * 0.3;
  const cx = cx0 + lx;
  const feet = 43;
  const legH = 5;
  const legY = feet - legH;
  const by = 30 + pose.oy + ly; // 몸 위
  const bodyH = Math.max(6, legY - by + 1);
  const hy = 17.5 + pose.oy + ly; // 머리 가운데
  const hair = h.hair;
  const out = h.outfit;
  const boot = '#5a3a24';
  const longSkirt = h.wear === 'robe' || h.wear === 'dress';
  const hand = { x: side ? cx + 2 + s * 2 : cx + s * 1.5 + 9, y: by + pose.hand };
  if (pose.kind === 'skill' && !side) hand.x = cx + s * 2 + 7;
  const weaponBehind = back || (side && pose.kind !== 'attack' && pose.kind !== 'skill');

  // 1) 뒤쪽: 긴 머리, 망토, 꽁지머리
  if (h.style === 'long') {
    const w = back ? 26 : 23 - Math.abs(s) * 5;
    cell.trap(cx - s * 2, hy, by + 7, w, w + 1, hair, 'hair');
  }
  if (h.cape) {
    const w = back ? 17 : 13;
    cell.trap(cx - s * 3 - pose.lean * 0.5 * s, by + 1, feet - 2, w - 4, w + 3, h.cape, 'cape');
  }
  if (h.style === 'pony' && !back) cell.ellipse(cx - s * 13, hy + 5, 4, 7.5, hair, 'hair');
  if (weaponBehind) drawWeapon(cell, h, hand, pose.wa, s, true);

  // 2) 짧은 다리
  if (side) {
    cell.rect(Math.round(cx0 - 2 + step * 2), legY - (step < 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
    cell.rect(Math.round(cx0 - 2 - step * 2), legY - (step > 0 ? 1 : 0), 4, legH, '#4a3f50', 'leg');
  } else {
    const spread = 3 - Math.abs(s);
    cell.rect(Math.round(cx0 - spread - 2), legY - (step > 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
    cell.rect(Math.round(cx0 + spread - 2), legY - (step < 0 ? 1 : 0), 4, legH, '#3a2f3f', 'leg');
  }
  for (let y = (feet - 2) * K; y < feet * K; y++)
    for (let x = 0; x < F; x++) if (cell.lab(x, y) === 'leg') cell.px(x, y, boot, 'boot');

  // 3) 작은 몸통
  const bw = 13 - Math.abs(s) * 3;
  if (longSkirt) cell.trap(cx + s * 0.5, by, by + bodyH, bw - 2, bw + 6, out, 'cloth');
  else cell.trap(cx + s * 0.5, by, by + bodyH - 1, bw - 1, bw + 1, out, 'cloth');
  if (!back) {
    const mx = cx + s * 3;
    if (h.wear === 'armor') {
      cell.trap(mx, by + 1, by + 4, bw - 5, bw - 6, mix(out, '#ffffff', 0.3), 'plate');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 5, Math.round(bw - 2), 2, h.trim, 'trim');
    } else if (h.wear === 'robe') {
      cell.rect(Math.round(mx - 1), by, 2, bodyH, h.trim, 'trim');
    } else if (h.wear === 'dress') {
      cell.trap(mx, by, by + 2, 6, 4, h.accent, 'trim');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 4, Math.round(bw - 2), 1, mul(out, 0.7), 'cloth2');
    } else {
      cell.trap(mx, by, by + 2, 5, 3, h.accent, 'trim');
      cell.rect(Math.round(mx - bw / 2 + 1), by + 5, Math.round(bw - 1), 2, '#5a3a24', 'belt');
      cell.rect(Math.round(mx - 1), by + 5, 2, 2, h.trim, 'trim');
    }
  }

  // 4) 팔: 무기 든 손은 손 위치까지, 다른 팔은 흔들기
  const armColor = h.wear === 'armor' ? mix(out, '#ffffff', 0.15) : out;
  const shoulder = { x: side ? cx + s : cx + s * 1.5 + bw / 2, y: by + 1.5 };
  const otherSh = { x: cx + s * 1.5 - bw / 2, y: by + 1.5 };
  const arm = (a, b, color) => {
    cell.line(a.x - 1.2, a.y, b.x - 1.2, b.y, color, 'arm', 3);
    cell.ellipse(b.x, b.y + 0.5, 2, 2, back ? mul(SKIN, 0.9) : SKIN, 'skin');
  };
  if (!side) {
    const sw = pose.kind === 'walk' ? step : 0;
    const raise = pose.kind === 'skill' && pose.hand < 0 ? -9 : pose.kind === 'hit' ? -5 : 0;
    arm(otherSh, { x: otherSh.x - 1.5, y: by + 6 - sw + raise }, armColor);
  }
  if (!weaponBehind || !side) arm(shoulder, hand, armColor);

  // 5) 큰 머리
  const RX = 13.5;
  const RY = 12.5;
  const headClip = (x, y) => {
    const dx = (x + 0.5 - cx) / RX;
    const dy = (y + 0.5 - hy) / RY;
    return dx * dx + dy * dy <= 1;
  };
  cell.ellipse(cx, hy, RX, RY, hair, 'hair');
  const fx = cx + s * (side ? 5 : 6.5);
  if (c > -0.35) {
    const rx = side ? 9 : 10.5 - Math.abs(s) * 2.5;
    cell.ellipse(fx, hy + 3.5, rx, 9, SKIN, 'skin', headClip);
    for (let x = 0; x < F; x++)
      for (let y = 0; y < F; y++) {
        if (cell.lab(x, y) !== 'skin' || y / K > hy + 3) continue;
        const k = (x + 0.5) / K - fx;
        // 옆모습은 앞머리를 짧게 (얼굴이 보이게), 뒤통수 쪽만 덮음
        const fringe = side
          ? (k < -2 ? hy + 4 : hy - 5 + Math.abs(Math.sin(k * 0.8)) * 2)
          : hy - 3.5 + Math.abs(Math.sin(k * 0.62)) * 3.6 + (h.style === 'spiky' ? 1 : 0);
        if ((y + 0.5) / K < fringe) cell.px(x, y, hair, 'hair');
      }
    for (const d of [-1, 1]) {
      if (side && d > 0) continue;
      const sx = fx + d * (rx - 0.5);
      cell.rect(Math.round(sx - (d < 0 ? 1 : 2)), hy - 2, 3, 10 + (h.style === 'long' ? 5 : 0), hair, 'hair');
    }
  } else {
    cell.ellipse(cx + s * 12, hy + 4, 1.8, 3.5, SKIN, 'skin', headClip);
  }
  if (h.style === 'spiky') {
    for (let i = -3; i <= 3; i++) {
      const x0 = cx + i * 4 - s * 2;
      cell.line(x0, hy - 10, x0 + (i - s * 2) * 1.1, hy - 16 + Math.abs(i) * 1.3, hair, 'hair', 2);
    }
  }
  if (h.style === 'pony' && back) cell.ellipse(cx, hy + 10, 4, 7.5, hair, 'hair');
  if (h.style === 'side') cell.ellipse(cx + 13.5 - s * 3, hy + 6, 3.5, 7, hair, 'hair');
  // 머리카락 윤기 고리
  for (let Y = Math.round((hy - 8.5) * K); Y < Math.round((hy - 7.5) * K) + 1; Y++)
    for (let X = Math.round((cx - 9) * K); X < Math.round((cx + 7) * K); X++)
      if (cell.lab(X, Y) === 'hair' && (X + Y) % 5 !== 0) cell.px(X, Y, lighten(hair, 0.38), 'hair_hi');

  // 6) 큰 눈·입·볼
  if (c > -0.2) {
    const eyes = [];
    if (side) eyes.push({ x: fx + 2, w: 4 });
    else if (Math.abs(s) > 0.3) eyes.push({ x: fx - 5, w: 3 }, { x: fx + 2.5, w: 4 });
    else eyes.push({ x: fx - 6, w: 4 }, { x: fx + 2, w: 4 });
    const ey = hy + 0.5;
    for (const e of eyes) {
      const X = Math.round(e.x * K);
      const Y = Math.round(ey * K);
      const W = e.w * 2;
      const left = e.x < fx;
      if (pose.eyes === 'blink' || pose.eyes === 'squint') {
        // 감은 눈: 아래로 휜 선
        for (let i = 0; i < W; i++) {
          const yy = Y + 7 + (pose.eyes === 'blink' ? (i === 0 || i === W - 1 ? -1 : 0) : 0);
          cell.px(X + i, yy, INK, 'eye');
          cell.px(X + i, yy + 1, INK, 'eye');
        }
      } else if (pose.eyes === 'hurt') {
        // > < 눈
        for (let j = 0; j < 9; j++) {
          const off = Math.round(Math.abs(j - 4) * (W / 2 - 1) / 4);
          const xx = left ? X + off : X + W - 1 - off;
          cell.px(xx, Y + 2 + j, INK, 'eye');
          cell.px(xx + (left ? 1 : -1), Y + 2 + j, INK, 'eye');
        }
      } else {
        const H = 13;
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            // 둥근 모서리
            if ((j === 0 || j === H - 1) && (i === 0 || i === W - 1)) continue;
            let col;
            if (j < 2) col = INK;
            else if (j < 5) col = mul(h.eye, 0.45);
            else if (j < 10) col = h.eye;
            else col = lighten(h.eye, 0.45);
            if (j >= 4 && j <= 8 && i >= W / 2 - 1 && i < W / 2 + 1) col = mul(h.eye, 0.25);
            cell.px(X + i, Y + j, col, 'eye');
          }
        // 속눈썹 끝
        cell.px(X + (left ? -1 : W), Y, INK, 'eye');
        cell.px(X + (left ? -1 : W), Y - 1, INK, 'eye');
        cell.px(X + (left ? -2 : W + 1), Y - 1, INK, 'eye');
        // 반짝임
        for (const [a, b] of [[1, 2], [2, 2], [1, 3], [2, 3], [3, 2], [1, 4], [2, 4]]) cell.px(X + a, Y + b, '#ffffff', 'eye');
        cell.px(X + W - 2, Y + 9, '#ffffff', 'eye');
        cell.px(X + W - 3, Y + 9, '#ffffff', 'eye');
        if (pose.eyes === 'shine') for (const [a, b] of [[W - 3, 5], [W - 2, 6], [W - 3, 6]]) cell.px(X + a, Y + b, '#fff6c0', 'eye');
      }
      // 눈썹 (집중하면 안쪽이 내려감)
      const focus = pose.eyes === 'focus' || pose.eyes === 'shine';
      const hurt = pose.eyes === 'hurt' || pose.eyes === 'squint';
      for (let i = 0; i < W; i++) {
        const inner = left ? i / (W - 1) : 1 - i / (W - 1);
        const tilt = focus ? Math.round(inner * 2) : hurt ? -Math.round(inner * 2) : 0;
        cell.px(X + i, Y - 4 + tilt, mul(h.hair, 0.55), 'brow');
      }
      // 볼터치
      const bx = X + (left ? -3 : W - 3);
      for (let i = 0; i < 6; i++) {
        cell.px(bx + i, Y + 15, i % 2 ? '#f6b4b0' : '#f2a0a0', 'skin');
        if (i > 0 && i < 5) cell.px(bx + i, Y + 16, '#f6c0bc', 'skin');
      }
    }
    // 입
    const MX = Math.round((fx + (side ? 3.5 : 0)) * K);
    const MY = Math.round((hy + 8.5) * K);
    if (pose.eyes === 'focus' || pose.kind === 'attack') {
      for (let i = -2; i <= 2; i++) cell.px(MX + i, MY, '#8a3a40', 'mouth');
    } else if (pose.eyes === 'hurt' || pose.eyes === 'shine') {
      // 벌린 입
      for (let j = 0; j < 3; j++) for (let i = -1 - (j === 1 ? 1 : 0); i <= 1 + (j === 1 ? 1 : 0); i++) cell.px(MX + i, MY + j - 1, j === 0 ? '#8a3a40' : '#d9606a', 'mouth');
    } else {
      cell.px(MX - 2, MY - 1, '#b5545a', 'mouth');
      cell.px(MX - 1, MY, '#b5545a', 'mouth');
      cell.px(MX, MY, '#b5545a', 'mouth');
      cell.px(MX + 1, MY, '#b5545a', 'mouth');
      cell.px(MX + 2, MY - 1, '#b5545a', 'mouth');
    }
  }

  // 7) 모자
  if (h.hat === 'wizard' || h.hat === 'witch') {
    const hatC = h.hat === 'wizard' ? '#5a3aa8' : '#2a3466';
    cell.ellipse(cx, hy - 8.5, 17, 3, hatC, 'hat');
    cell.trap(cx - s * 2, hy - 20, hy - 8.5, 2, 15, hatC, 'hat');
    cell.line(cx - s * 2, hy - 20, cx - s * 2 + 5, hy - 22, hatC, 'hat', 2);
    cell.rect(Math.round(cx - 7), Math.round(hy - 11), 14, 2, h.hat === 'wizard' ? '#ffcc33' : '#9fe3ff', 'trim');
  } else if (h.hat === 'helm') {
    for (let x = 0; x < F; x++)
      for (let y = 0; y < (hy - 1.5) * K; y++) if (['hair', 'hair_hi'].includes(cell.lab(x, y))) cell.px(x, y, '#9aa2ad', 'hat');
    cell.rect(Math.round(cx - 13), Math.round(hy - 3.5), 26, 2, h.trim, 'trim');
    if (!back) cell.rect(Math.round(fx - 1), Math.round(hy - 12), 2, 8, h.trim, 'trim');
  } else if (h.hat === 'halo') {
    for (let a = 0; a < 360; a += 5) {
      const x = cx + Math.cos((a * Math.PI) / 180) * 9;
      const y = hy - 15.5 + Math.sin((a * Math.PI) / 180) * 2.2;
      cell.set(x, y, '#ffe27a', 'halo');
    }
  }
  if (h.style === 'pony' || h.style === 'side') {
    const tx = h.style === 'side' ? cx + 12.5 - s * 3 : back ? cx : cx - s * 12;
    if (h.style === 'side' || back || Math.abs(s) > 0.5) cell.rect(Math.round(tx - 1), Math.round(hy), 3, 2, h.trim, 'trim');
  }

  // 8) 앞쪽 무기
  if (!weaponBehind) drawWeapon(cell, h, hand, pose.wa, s, false);
}

// 무기는 따로 그려서 손을 중심으로 돌림 (0도 = 위, 앞으로 갈수록 +)
function drawWeapon(cell, h, hand, deg, s, behind) {
  const w = new Cell();
  const hx = 24;
  const hy = 30; // 무기 칸에서의 손 위치
  const metal = '#e4eaf3';
  const wood = '#8a5a2b';
  switch (h.weapon) {
    case 'sword':
      w.rect(hx - 1, hy - 17, 3, 16, metal, 'weapon');
      w.rect(hx - 1, hy - 17, 1, 16, '#ffffff', 'weapon');
      w.trap(hx + 0.5, hy - 19, hy - 17, 1, 3, metal, 'weapon');
      w.rect(hx - 3, hy - 2, 7, 2, h.trim, 'weapon');
      w.rect(hx - 1, hy, 3, 3, '#5a3a24', 'weapon');
      break;
    case 'spear':
      w.rect(hx - 1, hy - 20, 2, 27, '#6a4a2a', 'weapon');
      w.trap(hx, hy - 27, hy - 20, 1, 6, metal, 'weapon');
      w.rect(hx - 2, hy - 20, 4, 2, h.accent, 'weapon');
      break;
    case 'staff':
    case 'ice':
    case 'star': {
      w.rect(hx - 1, hy - 17, 2, 23, wood, 'weapon');
      const top = hy - 20;
      if (h.weapon === 'ice') w.trap(hx, top - 5, top + 3, 1, 7, '#bff0ff', 'gem');
      else if (h.weapon === 'star') {
        w.ellipse(hx, top + 1, 4, 4, '#ffe27a', 'gem');
        w.rect(hx - 1, top - 5, 2, 12, '#fff6c0', 'gem');
        w.rect(hx - 6, top, 12, 2, '#fff6c0', 'gem');
      } else {
        w.ellipse(hx, top + 1, 3.5, 3.5, h.accent, 'gem');
        w.set(hx - 1, top, '#ffffff', 'gem');
      }
      break;
    }
    case 'bow':
      for (let y = -10; y <= 10; y++) {
        const x = hx + 1 + Math.round(Math.cos((y / 10) * (Math.PI / 2)) * 4);
        w.set(x, hy - 3 + y, '#7a4e22', 'weapon');
        w.set(x + 1, hy - 3 + y, '#7a4e22', 'weapon');
      }
      w.rect(hx, hy - 13, 1, 21, '#eeeeee', 'weapon');
      break;
    case 'shield':
      w.ellipse(hx, hy - 3, 7, 9, '#8a8f99', 'shield');
      w.ellipse(hx, hy - 3, 5.5, 7.5, h.accent, 'shield2');
      w.rect(hx - 1, hy - 9, 2, 12, '#fff2b0', 'shield2');
      deg = Math.max(-20, Math.min(30, deg)); // 방패는 크게 돌리지 않음
      break;
    case 'fan':
      for (let a = -65; a <= 65; a += 3) {
        const r = (a * Math.PI) / 180;
        for (let k = 2; k < 10; k++) w.set(hx + Math.sin(r) * k, hy - 3 - Math.cos(r) * k, k > 7 ? h.accent : '#5fd3c0', 'weapon');
      }
      break;
  }
  // 오른쪽(+x)이 앞. 정면을 볼 때는 앞으로 휘두르는 걸 조금만 기울여 보여 줌
  const side = Math.abs(s);
  const a = ((deg * (0.45 + 0.55 * side)) * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const HX = hand.x * K;
  const HY = (hand.y + 1) * K;
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      // 목적지 → 무기 칸 (역회전)
      const dx = x + 0.5 - HX;
      const dy = y + 0.5 - HY;
      const sx = Math.floor(cos * dx + sin * dy + hx * K);
      const sy = Math.floor(-sin * dx + cos * dy + hy * K);
      const col = w.get(sx, sy);
      if (!col) continue;
      if (behind && cell.get(x, y)) continue;
      cell.px(x, y, col, w.lab(sx, sy));
    }
}

/** 스킬 빛: 외곽선을 그린 뒤 위에 얹음 */
function drawAura(cell, h, level, seed) {
  if (!level) return;
  const color = h.accent === '#ffffff' ? '#bff7ee' : h.accent;
  // 몸 둘레 빛 테두리
  const out = cell.c.slice();
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      if (cell.c[y * F + x]) continue;
      let near = false;
      for (let j = -3; j <= 3 && !near; j++) for (let i = -3; i <= 3 && !near; i++) if (cell.get(x + i, y + j) && i * i + j * j <= 9) near = true;
      if (near && (x + y + seed) % (level >= 2 ? 2 : 3) === 0) out[y * F + x] = lighten(color, 0.35);
    }
  cell.c = out;
  // 반짝이 별
  const stars = level >= 2 ? 6 : level >= 1 ? 4 : 2;
  for (let i = 0; i < stars; i++) {
    const a = (i / stars) * Math.PI * 2 + seed;
    const r = 15 + (i % 2) * 4;
    const x = Math.round((24 + Math.cos(a) * r) * K);
    const y = Math.round((26 + Math.sin(a) * r * 0.9) * K);
    const L = i % 2 ? 2 : 3;
    for (let k = -L; k <= L; k++) {
      cell.px(x + k, y, '#ffffff', 'fx');
      cell.px(x, y + k, '#ffffff', 'fx');
    }
    cell.px(x + 1, y + 1, color, 'fx');
    cell.px(x - 1, y - 1, color, 'fx');
  }
}

function renderCell(h, dir, pose, idx) {
  const base = dir.replace('left', 'right');
  const mirror = dir.endsWith('left');
  const cell = new Cell();
  drawSD(cell, h, ANGLE[base], pose);
  cell.shade(['hair', 'cloth', 'cape', 'arm', 'hat', 'leg', 'plate', 'shield']);
  cell.inner([
    ['hair', 'skin'],
    ['cloth', 'skin'],
    ['arm', 'cloth'],
    ['hat', 'hair'],
    ['cloth', 'leg'],
  ]);
  cell.outline();
  drawAura(cell, h, pose.aura || 0, idx);
  if (pose.swing) {
    // 휘두른 자리 잔상 (앞쪽 위 호)
    // 머리 위에서 앞 아래로 지나간 호 (정면이면 몸 앞을 비스듬히)
    const s = Math.sin((ANGLE[base] * Math.PI) / 180);
    const sideK = s > 0.6 ? 1 : 0.55;
    for (let a = -15; a <= 135; a += 2) {
      const r = (a * Math.PI) / 180;
      for (let k = 0; k < 3; k++) {
        const R = 19 - k * 0.7;
        const x = (24 + s * 4 + Math.sin(r) * R * sideK) * K;
        const y = (31 - Math.cos(r) * R * 0.8) * K;
        if (!cell.get(Math.round(x), Math.round(y))) cell.px(x, y, k === 0 ? '#ffffff' : '#dff4ff', 'fx');
      }
    }
  }
  if (mirror) {
    const flipped = new Array(F * F);
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) flipped[y * F + x] = cell.c[y * F + (F - 1 - x)];
    cell.c = flipped;
  }
  return cell.c;
}

// ---------- PNG ----------
function blit(png, colors, ox, oy) {
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      const col = colors[y * F + x];
      if (!col) continue;
      const [r, g, b] = hex(col);
      const k = ((oy + y) * png.width + ox + x) * 4;
      png.data[k] = r;
      png.data[k + 1] = g;
      png.data[k + 2] = b;
      png.data[k + 3] = 255;
    }
}

const only = process.argv.slice(2).filter((a) => /^c\d\d$/.test(a));
for (const [id, h] of Object.entries(HEROES)) {
  if (only.length && !only.includes(id)) continue;
  const sheet = new PNG({ width: F * POSES.length, height: F * DIRS.length });
  DIRS.forEach((dir, row) => POSES.forEach((pose, col) => blit(sheet, renderCell(h, dir, pose, col), col * F, row * F)));
  const file = join(root, `art/heroes/${id}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG.sync.write(sheet, { colorType: 6 }));
  console.log('write', `art/heroes/${id}.png`, `${sheet.width}x${sheet.height}`);
}
