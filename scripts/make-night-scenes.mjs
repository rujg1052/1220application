// 화면 배경(art/backgrounds) 임시 그림: 별등이 켜진 밤 (남보라 + 놋쇠빛).
// 이미 있는 파일은 건드리지 않음(바꿔 넣은 일러스트 보호). --force 면 덮어씀.
import { PNG } from 'pngjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const force = process.argv.includes('--force');
const W = 180, H = 400, UP = 3;
mkdirSync('art/backgrounds', { recursive: true });

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

class Scene {
  constructor(seed) { this.b = new Float32Array(W * H * 3); this.r = rng(seed); }
  px(x, y, c, a = 1) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    for (let k = 0; k < 3; k++) this.b[i + k] += (c[k] - this.b[i + k]) * a;
  }
  rect(x, y, w, h, c, a = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, a); }
  sky(stops) {
    for (let y = 0; y < H; y++) {
      const t = y / H; let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
      const c = mix(rgb(c0), rgb(c1), clamp((t - t0) / (t1 - t0)));
      for (let x = 0; x < W; x++) this.px(x, y, c);
    }
  }
  stars(n, maxY, c = [255, 244, 214]) {
    for (let i = 0; i < n; i++) {
      const x = this.r() * W, y = this.r() * maxY, a = 0.25 + this.r() * 0.7;
      this.px(x, y, c, a);
      if (this.r() > 0.9) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.px(x + dx, y + dy, c, a * 0.4);
    }
  }
  /** 더해지는 빛 */
  glow(cx, cy, rad, c, p, sy = 1) {
    for (let y = Math.max(0, cy - rad * sy | 0); y < Math.min(H, cy + rad * sy); y++)
      for (let x = Math.max(0, cx - rad | 0); x < Math.min(W, cx + rad); x++) {
        const d = Math.hypot(x - cx, (y - cy) / sy) / rad;
        if (d >= 1) continue;
        const a = (1 - d) ** 2 * p, i = (y * W + x) * 3;
        for (let k = 0; k < 3; k++) this.b[i + k] = Math.min(255, this.b[i + k] + c[k] * a);
      }
  }
  moon(cx, cy, r, c) {
    this.glow(cx, cy, r * 4.5, c, 0.4);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r) {
        const crater = (Math.hypot(x + r * .3, y + r * .2) < r * .22 || Math.hypot(x - r * .35, y - r * .3) < r * .28) ? 0.88 : 1;
        this.px(cx + x, cy + y, c.map((v) => v * crater * (1 - 0.12 * (x + y + r) / r / 2)));
      }
  }
  /** 능선: 여러 사인파 */
  ridge(base, amp, freq, c, c2, jag = 0) {
    const p = [this.r() * 9, this.r() * 9, this.r() * 9]; let j = 0;
    for (let x = 0; x < W; x++) {
      j = j * 0.7 + (this.r() - 0.5) * jag;
      const y0 = base + Math.sin(x * freq + p[0]) * amp + Math.sin(x * freq * 2.3 + p[1]) * amp * .45 + Math.sin(x * freq * 5.1 + p[2]) * amp * .15 + j;
      for (let y = y0 | 0; y < H; y++) this.px(x, y, mix(rgb(c), rgb(c2), clamp((y - y0) / 90)));
    }
  }
  cloud(cx, cy, w, c, a) {
    for (let i = 0; i < w / 2; i++) {
      const t = this.r() * 2 - 1, x = cx + t * w, y = cy + (this.r() - .5) * 5 * (1 - t * t), l = 8 + this.r() * 22 * (1 - Math.abs(t));
      this.rect(x - l / 2, y, l | 0, 1 + (this.r() * 2 | 0), c, a);
    }
  }
  pines(base, n, hMin, hMax, c) {
    const col = rgb(c);
    for (let i = 0; i < n; i++) {
      const x = this.r() * W, h = hMin + this.r() * (hMax - hMin), y = base + this.r() * 6;
      for (let j = 0; j < h; j++) {
        const w = (j / h) * h * .3 * (0.65 + 0.35 * ((j % 7) / 7));
        this.rect(x - w, y - h + j, Math.max(1, w * 2 | 0), 1, col.map((v) => v * (0.85 + .3 * (1 - j / h))));
      }
    }
  }
  castle(cx, base, c, win, s = 1) {
    const col = rgb(c), hi = col.map((v) => v * 1.35 + 6);
    const tower = (x, w, h, roof) => {
      x = cx + x * s | 0; w = w * s | 0; h = h * s | 0; roof = roof * s | 0;
      this.rect(x, base - h, w, h + 40, col); this.rect(x, base - h, 1, h, hi);
      for (let j = 0; j < roof; j++) { const ww = (j / roof) * (w / 2 + 2); this.rect(x + w / 2 - ww, base - h - roof + j, ww * 2 | 0, 1, col.map((v) => v * .8)); }
      if (!roof) for (let i = 0; i < w; i += 4) this.rect(x + i, base - h - 3, 2, 3, col);
      for (let y = base - h + 6; y < base - 4; y += 9) for (let i = 3; i < w - 2; i += 5)
        if (this.r() > .45) { this.rect(x + i, y, 1, 3, win); this.glow(x + i, y + 1, 7, win, .25); }
    };
    tower(-46, 14, 34, 14); tower(-32, 26, 24, 0); tower(-9, 20, 66, 26); tower(-20, 11, 46, 18); tower(12, 12, 50, 20); tower(24, 24, 27, 0); tower(46, 13, 40, 16);
  }
  /** 돌바닥: 원근 줄눈 */
  floor(y0, c, c2, line) {
    for (let y = y0; y < H; y++) this.rect(0, y, W, 1, mix(rgb(c), rgb(c2), (y - y0) / (H - y0)));
    let row = 0;
    for (let y = y0, h = 4; y < H; y += h, h *= 1.32, row++) {
      this.rect(0, y | 0, W, 1, rgb(line), .7); this.rect(0, (y | 0) + 1, W, 1, [255, 240, 210], .07);
      const k = 0.35 + (y - y0) / (H - y0) * 1.1;
      for (let i = -8; i <= 8; i++) {
        const o = row % 2 ? .5 : 0;
        for (let j = 0; j < h && y + j < H; j++) { const kk = 0.35 + (y + j - y0) / (H - y0) * 1.1; this.px(W / 2 + (i + o) * 34 * kk, y + j, rgb(line), .6); }
      }
      for (let i = 0; i < 7; i++) this.rect(this.r() * W, y + this.r() * h, 2 + this.r() * 5 * k | 0, 1, rgb(line), .3);
    }
  }
  /** 별등: 놋쇠 기둥 + 유리 등 */
  lantern(x, base, h, s = 1) {
    const d = rgb('#3a2816'), m = rgb('#8a6130'), l = rgb('#e2b368'), g = [255, 214, 130];
    this.glow(x, base - h, 62 * s, [255, 176, 84], .5); this.glow(x, base, 40 * s, [255, 170, 80], .28, .3);
    this.rect(x - 1 * s, base - h + 10 * s, 3 * s | 0, h - 10 * s, m); this.rect(x - s, base - h + 10 * s, 1, h - 10 * s, l); this.rect(x + 2 * s - 1, base - h + 10 * s, 1, h - 10 * s, d);
    this.rect(x - 5 * s, base - 4 * s, 11 * s | 0, 4 * s | 0, m); this.rect(x - 7 * s, base - 1, 15 * s | 0, 3, d); this.rect(x - 5 * s, base - 4 * s, 11 * s | 0, 1, l);
    const hw = 6 * s, y = base - h;
    this.rect(x - hw, y - 8 * s, hw * 2 + 1 | 0, 17 * s | 0, d); this.rect(x - hw + 2, y - 7 * s, hw * 2 - 3 | 0, 15 * s | 0, g);
    this.rect(x - 1, y - 4 * s, 3, 8 * s | 0, [255, 250, 226]); this.rect(x, y - 7 * s, 1, 15 * s | 0, m, .5);
    for (let j = 0; j < 7 * s; j++) this.rect(x - j * 1.15 - 1, y - 15 * s + j, j * 2.3 + 3 | 0, 1, j < 2 ? l : m);
    this.rect(x - hw - 1, y - 8 * s, hw * 2 + 3 | 0, 2, l); this.rect(x - hw - 1, y + 8 * s, hw * 2 + 3 | 0, 2, m);
    this.glow(x, y, 20 * s, [255, 220, 150], .55);
  }
  motes(n, c, y0, y1) { for (let i = 0; i < n; i++) { const x = this.r() * W, y = y0 + this.r() * (y1 - y0); this.px(x, y, c, .5 + this.r() * .5); this.glow(x, y, 4, c, .22); } }
  fog(y0, y1, c, a) { for (let y = y0; y < y1; y++) { const t = Math.sin((y - y0) / (y1 - y0) * Math.PI); for (let x = 0; x < W; x++) this.px(x, y, c, a * t * (.75 + .25 * Math.sin(x * .05 + y * .11))); } }
  grass(y0, c, c2) {
    for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) this.px(x, y, mix(rgb(c), rgb(c2), (y - y0) / (H - y0)));
    for (let i = 0; i < 900; i++) { const y = y0 + this.r() ** .8 * (H - y0), l = 1 + (y - y0) / 28; this.rect(this.r() * W, y - l, 1, l + 1 | 0, mix(rgb(c), [255, 240, 170], .1 + this.r() * .2), .6); }
  }
  path(y0, w0, w1, c) {
    for (let y = y0; y < H; y++) { const t = (y - y0) / (H - y0), w = w0 + (w1 - w0) * t, cx = W / 2 + Math.sin(t * 5) * 22 * (1 - t); for (let x = cx - w; x < cx + w; x++) this.px(x, y, rgb(c).map((v) => v * (.88 + this.r() * .2)), .92); }
  }
  save(name) {
    const file = `art/backgrounds/${name}.png`;
    if (existsSync(file) && !force) return console.log('keep', file);
    const png = new PNG({ width: W * UP, height: H * UP });
    const Q = 10; // 색 단계 폭 → 도트풍 디더링
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3, d = BAYER[(y & 3) * 4 + (x & 3)] * Q;
      const v = [0, 1, 2].map((k) => clamp(Math.round((this.b[i + k] + d) / Q) * Q, 0, 255));
      for (let j = 0; j < UP; j++) for (let q = 0; q < UP; q++) { const o = ((y * UP + j) * W * UP + x * UP + q) * 4; png.data[o] = v[0]; png.data[o + 1] = v[1]; png.data[o + 2] = v[2]; png.data[o + 3] = 255; }
    }
    writeFileSync(file, PNG.sync.write(png, { colorType: 2 }));
    console.log('write', file);
  }
}

const WARM = [255, 196, 110];
function terrace(name, seed, sky, m1, m2, m3, moonC, opt = {}) {
  const s = new Scene(seed);
  s.sky(sky);
  if (opt.stars !== 0) s.stars(opt.stars ?? 170, 190);
  s.moon(opt.mx ?? 132, opt.my ?? 74, opt.mr ?? 15, rgb(moonC));
  for (let i = 0; i < 6; i++) s.cloud(s.r() * W, 70 + i * 20, 50, rgb(opt.cloud ?? '#5a5a96'), .3);
  s.ridge(192, 15, .035, m1[0], m1[1], 2);
  s.castle(opt.cx ?? 78, 220, m2[0], WARM, 1);
  s.fog(190, 246, rgb(opt.fog ?? '#6a6aa8'), opt.fogA ?? .35);
  s.ridge(228, 6, .05, m2[0], m2[1], 1);
  s.pines(248, 34, 16, 40, m3);
  return s;
}

// 로비: 성채가 보이는 밤의 테라스
{
  const s = terrace('lobby', 11, [[0, '#0f1440'], [.3, '#2c2f78'], [.5, '#7a5a9c'], [.62, '#d58f8a'], [1, '#d58f8a']], ['#4a4684', '#5d5490'], ['#2c2a5a', '#25234c'], '#1b1c3e', '#fff1cf', { cx: 82 });
  s.rect(0, 258, W, 4, rgb('#8f7a86')); s.rect(0, 262, W, 3, rgb('#4b4060'));
  for (let x = 3; x < W; x += 11) { s.rect(x, 265, 5, 17, rgb('#6d5f78')); s.rect(x, 265, 1, 17, rgb('#a08c94')); s.rect(x + 4, 265, 1, 17, rgb('#3f365a')); }
  s.rect(0, 282, W, 4, rgb('#7b6a7e')); s.rect(0, 286, W, 2, rgb('#352c4c'));
  s.floor(288, '#6b5a70', '#2e2748', '#2a2342');
  s.glow(90, 338, 95, WARM, .34, .32);
  s.lantern(20, 304, 92, 1.25); s.lantern(161, 304, 92, 1.25);
  s.motes(26, [255, 222, 150], 150, 380);
  s.save('lobby'); s.save('title');
}
// 모집: 별빛 제단
{
  const s = new Scene(23);
  s.sky([[0, '#120c38'], [.4, '#3a2378'], [.62, '#8a4aa0'], [1, '#2a1a4e']]);
  s.stars(300, 280); s.ridge(262, 8, .05, '#2a1a56', '#1d1240', 2);
  s.glow(90, 150, 130, [150, 110, 255], .4); s.glow(90, 150, 70, WARM, .45);
  for (const [r, a] of [[72, .8], [68, .4], [50, .7], [30, .5]]) for (let t = 0; t < 6.283; t += .004) s.px(90 + Math.cos(t) * r, 150 + Math.sin(t) * r, [255, 226, 160], a);
  for (let i = 0; i < 12; i++) { const t = i / 12 * 6.283; for (let k = 50; k < 72; k++) s.px(90 + Math.cos(t) * k, 150 + Math.sin(t) * k, [255, 226, 160], .6); s.rect(90 + Math.cos(t) * 72 - 1, 150 + Math.sin(t) * 72 - 1, 3, 3, [255, 246, 214]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 3) / 8 * 6.283; for (let t = 0; t < 1; t += .008) s.px(90 + (Math.cos(a) * (1 - t) + Math.cos(b) * t) * 50, 150 + (Math.sin(a) * (1 - t) + Math.sin(b) * t) * 50, [255, 214, 140], .45); }
  for (const x of [4, 152]) { s.rect(x, 96, 24, 206, rgb('#3c2a66')); s.rect(x, 96, 3, 206, rgb('#7d61a8')); s.rect(x + 18, 96, 6, 206, rgb('#251848')); for (let y = 110; y < 300; y += 26) s.rect(x, y, 24, 1, rgb('#251848')); s.rect(x - 4, 88, 32, 9, rgb('#6a4f94')); s.rect(x - 4, 88, 32, 1, rgb('#b391cf')); }
  s.floor(300, '#5a3f80', '#22153f', '#24163f');
  s.glow(90, 336, 92, WARM, .5, .3);
  for (const r of [66, 60, 34]) for (let t = 0; t < 6.283; t += .005) s.px(90 + Math.cos(t) * r, 336 + Math.sin(t) * r * .27, [255, 226, 160], .75);
  s.lantern(16, 316, 70, 1); s.lantern(165, 316, 70, 1);
  s.motes(40, [255, 226, 170], 60, 380); s.save('gacha');
}
// 캐릭터 방: 성채 홀. F = 벽과 바닥이 만나는 높이 (육성 화면은 아래에 글이 많아 바닥이 높음)
function hall(seed, F, names) {
  const s = new Scene(seed), top = F > 250 ? 46 : 22, bot = F - 72, cy = top + 42;
  s.sky([[0, '#2a2146'], [.7, '#4a3558'], [1, '#4a3558']]);
  for (let y = 0; y < F; y += 11) for (let x = -10; x < W; x += 22) { const o = (y / 11) % 2 ? 11 : 0, k = .9 + s.r() * .22; s.rect(x + o, y, 21, 10, rgb('#41325a').map((v) => v * k)); s.rect(x + o, y, 21, 1, rgb('#5d4a74'), .6); }
  const inside = (x, y, r) => y > cy || Math.hypot(x - 90, y - cy) < r;
  for (let y = top; y < bot; y++) for (let x = 48; x < 133; x++) {
    if (!inside(x, y, 42)) continue;
    const edge = x < 53 || x > 127 || y > bot - 6 || !inside(x, y, 37);
    s.px(x, y, edge ? rgb('#8a6c5e') : mix(rgb('#1c2360'), rgb('#a874a8'), (y - top) / (bot - top)));
  }
  for (let i = 0; i < 40; i++) { const x = 56 + s.r() * 68, y = top + 14 + s.r() * (bot - top) * .55; if (inside(x, y, 35)) s.px(x, y, [255, 244, 214], .7); }
  s.moon(108, top + 52, 9, rgb('#fff1cf'));
  for (const x of [71, 89, 108]) s.rect(x, top + 8, 2, bot - top - 12, rgb('#6e5450'));
  for (const y of [top + 74, top + 120]) if (y < bot - 12) s.rect(53, y, 75, 2, rgb('#6e5450'));
  const by = top - 6, bh = F > 250 ? 100 : 66;
  for (const x of [8, 148]) { s.rect(x, by, 24, bh, rgb('#7c2f48')); s.rect(x, by, 3, bh, rgb('#a84a5e')); s.rect(x + 2, by + 4, 20, 1, rgb('#e2b368')); s.rect(x + 9, by + 38, 6, 6, rgb('#e2b368')); s.rect(x + 11, by + 30, 2, 22, rgb('#e2b368')); s.rect(x + 3, by + 40, 18, 2, rgb('#e2b368')); for (let j = 0; j < 12; j++) s.rect(x + 12 - j, by + bh + 11 - j, j * 2, 1, rgb('#7c2f48')); s.rect(x - 2, by - 2, 28, 3, rgb('#e2b368')); }
  s.rect(0, F, W, 8, rgb('#6a4a44')); s.rect(0, F, W, 1, rgb('#b98a62'));
  s.floor(F + 8, '#7a5648', '#33213a', '#38242e');
  for (let y = F + 8; y < H; y++) { const k = 30 + (y - F - 8) * .55; s.rect(90 - k, y, k * 2 | 0, 1, rgb('#6a2740'), .85); s.rect(90 - k + 2, y, 2, 1, rgb('#e2b368')); s.rect(90 + k - 4, y, 2, 1, rgb('#e2b368')); }
  s.glow(90, (top + bot) / 2 + 18, 110, [130, 130, 230], .22); s.lantern(18, F + 22, F > 250 ? 84 : 44, F > 250 ? 1.1 : .9); s.lantern(163, F + 22, F > 250 ? 84 : 44, F > 250 ? 1.1 : .9);
  s.motes(18, [255, 222, 150], 90, 370);
  for (const n of names) s.save(n);
}
hall(37, 284, ['roster', 'story_fort']);
hall(41, 204, ['detail']);
// 모험: 안개 낀 초원 길
{
  const s = terrace('adv', 51, [[0, '#1d3560'], [.3, '#4a7a9c'], [.52, '#e0b48c'], [1, '#e0b48c']], ['#5a7c96', '#6d8f98'], ['#3c5c68', '#345058'], '#24423e', '#fff0c8', { stars: 40, my: 100, cloud: '#ffe2c0', fog: '#f0d8b8', fogA: .45, cx: 96 });
  s.grass(256, '#5a8050', '#1f3a30'); s.path(256, 4, 44, '#a88a60');
  s.lantern(34, 300, 58, .9); s.lantern(150, 330, 74, 1.1); s.motes(24, [255, 236, 160], 230, 390); s.save('story_field');
}
// 모험 지도: 길이 스테이지 자리(AdventureScreen의 SPOTS와 같은 좌표)를 지나감
const SPOTS = [[62, 262], [120, 228], [60, 194], [116, 160], [84, 128]];
function worldMap(name, seed, c) {
  const s = new Scene(seed);
  s.sky(c.sky); s.stars(c.stars, 80); s.moon(140, 44, 10, rgb(c.moon));
  for (let i = 0; i < 4; i++) s.cloud(s.r() * W, 40 + i * 12, 44, rgb(c.cloud), .3);
  s.ridge(88, 7, .05, c.far[0], c.far[1], 1.5);
  s.castle(84, 108, c.castle, WARM, .72);
  s.fog(84, 122, rgb(c.fog), .5);
  // 앞으로 올수록 진해지는 언덕 다섯 겹
  const hill = (i) => { s.ridge(108 + i * 36, 5, .03 + i * .004, c.hill[i], c.hill[i + 1], .6); };
  for (let i = 0; i < 6; i++) {
    hill(i);
    const y0 = 108 + i * 36;
    for (let k = 0; k < 170; k++) { const y = y0 + 8 + s.r() * 40; s.rect(s.r() * W, y, 1, 2, mix(rgb(c.hill[i]), rgb(c.tuft), .3 + s.r() * .3), .6); }
  }
  // 길: 스테이지 자리를 잇는 부드러운 곡선
  const pts = [[96, 104], ...[...SPOTS].reverse(), [92, 330], [90, 410]];
  const road = (grow, col, a) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let t = 0; t < 1; t += .01) {
        const q = [0, 1].map((k) => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t));
        const w = 2 + (q[1] - 100) * .045 + grow;
        for (let y = -w * .6; y <= w * .6; y++) for (let x = -w; x <= w; x++) if ((x / w) ** 2 + (y / (w * .6)) ** 2 <= 1) s.px(q[0] + x, q[1] + y, col, a);
      }
    }
  };
  road(1.6, rgb(c.edge), 1); road(0, rgb(c.road), 1);
  for (let k = 0; k < 500; k++) { const x = s.r() * W | 0, y = 110 + s.r() * 280 | 0, i = (y * W + x) * 3, r = rgb(c.road); if (Math.abs(s.b[i] - r[0]) < 2) s.rect(x, y, 2, 1, r.map((v) => v * (.8 + s.r() * .35)), .7); }
  // 스테이지 자리의 돌 받침과 불빛
  for (const [x, y] of SPOTS) { s.glow(x, y + 4, 26, WARM, .4, .5); for (let j = -5; j <= 5; j++) for (let i = -17; i <= 17; i++) if ((i / 17) ** 2 + (j / 5) ** 2 <= 1) s.px(x + i, y + 8 + j, rgb(j < -2 ? c.stone[0] : c.stone[1])); }
  // 길을 피해 나무 심기 (뒤에서 앞으로)
  const trees = Array.from({ length: 90 }, () => [s.r() * W, 118 + s.r() * 270]).sort((a, b) => a[1] - b[1]);
  for (const [x, y] of trees) {
    const onRoad = pts.slice(0, -1).some((p, i) => { const q = pts[i + 1]; for (let t = 0; t <= 1; t += .1) if (Math.hypot(x - (p[0] + (q[0] - p[0]) * t), (y - (p[1] + (q[1] - p[1]) * t)) * .8) < 19 + (y - 100) * .04) return true; return false; });
    if (onRoad) continue;
    const h = 9 + (y - 100) * .085, col = rgb(c.tree).map((v) => v * (1.25 - (y - 118) / 520));
    s.rect(x - h * .3, y - 1, h * .7 | 0, 2, [10, 12, 30], .3);
    for (let j = 0; j < h; j++) { const w = j * .32 * (.7 + .3 * ((j % 5) / 5)); s.rect(x - w, y - h + j, Math.max(1, w * 2 | 0), 1, col); s.rect(x - w, y - h + j, 1, 1, mix(col, rgb(c.tuft), .35)); }
  }
  s.lantern(152, 276, 34, .7); s.lantern(26, 226, 28, .6);
  s.motes(26, [255, 236, 170], 110, 380); s.save(name);
}
worldMap('adventure', 61, { sky: [[0, '#1d3560'], [.13, '#4a7a9c'], [.25, '#f0b88c'], [1, '#f0b88c']], stars: 50, moon: '#fff0c8', cloud: '#ffe2c0', far: ['#5a7c96', '#6d8f98'], castle: '#3c5470', fog: '#f0d8b8',
  hill: ['#7f9c62', '#64894f', '#547c48', '#466c42', '#3a5c3c', '#2e4c36', '#203a2e'], tuft: '#e8e08a', road: '#cda873', edge: '#8a6a48', stone: ['#d8c8a8', '#a08c74'], tree: '#2c5644' });
worldMap('adventure2', 77, { sky: [[0, '#0a0c2c'], [.14, '#2a2060'], [.25, '#8a4a7c'], [1, '#8a4a7c']], stars: 160, moon: '#ffd0c0', cloud: '#7a4a86', far: ['#332a60', '#3c3068'], castle: '#221a44', fog: '#7a5a94',
  hill: ['#4c4478', '#40396c', '#363060', '#2d2854', '#252248', '#1d1c3c', '#14142e'], tuft: '#a898e0', road: '#8a789c', edge: '#4a3c66', stone: ['#b0a0c4', '#6c5c84'], tree: '#1c1a40' });
// 스토리용
{
  const s = terrace('n', 71, [[0, '#070a20'], [.4, '#161c48'], [.62, '#3a3a6a'], [1, '#3a3a6a']], ['#1e2248', '#262a50'], ['#10132e', '#0e1028'], '#0a0c20', '#cfd8ff', { fogA: .2 });
  s.grass(256, '#1a2440', '#080a1a'); s.save('story_night');
}
{
  const s = terrace('f', 83, [[0, '#2a3040'], [.5, '#6a7486'], [1, '#8a92a0']], ['#6a7484', '#79828f'], ['#4a5262', '#4a5262'], '#363e4c', '#dfe6ee', { stars: 0, fog: '#a8b0bc', fogA: .85, cloud: '#9aa2b0' });
  s.grass(256, '#4c5a5a', '#232c34'); s.fog(236, 360, rgb('#a8b0bc'), .55); s.lantern(90, 296, 84, 1.2); s.save('story_fog');
}
{
  const s = terrace('d', 97, [[0, '#3a3a7c'], [.25, '#a86a9c'], [.45, '#f0a07c'], [.6, '#ffd898'], [1, '#ffd898']], ['#a8708c', '#b8808c'], ['#6a4a74', '#5e446c'], '#45365c', '#fff6da', { stars: 30, mx: 90, my: 186, mr: 20, cloud: '#ffd0a8', fog: '#ffd8a8', fogA: .5 });
  s.grass(256, '#8a7a58', '#3a3048'); s.path(256, 4, 44, '#c8a070'); s.lantern(36, 304, 66, 1); s.lantern(146, 304, 66, 1); s.save('story_dawn');
}

