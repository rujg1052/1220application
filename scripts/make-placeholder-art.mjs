// 임시 그림 생성기. art/ 폴더에 PNG를 만듭니다 (이미 있는 파일은 건드리지 않음, --force면 덮어씀).
// 나중에 같은 이름·같은 배치의 PNG로 바꿔 넣으면 게임에 그대로 반영됩니다. 배치 규칙은 art/README.md 참고.
import { PNG } from 'pngjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
// --heroes: 걷기 그림(art/heroes)만 다시 만듦 (다른 그림은 건드리지 않음)
const forceHeroes = process.argv.includes('--heroes');

const HEROES = {
  c01: { hair: '#8a5a2b', skin: '#f6d2b0', outfit: '#3b6fd8', accent: '#d9d9d9', weapon: 'sword' },
  c02: { hair: '#e0b040', skin: '#f6d2b0', outfit: '#3f9a4a', accent: '#7a4e22', weapon: 'bow' },
  c03: { hair: '#5b3fa8', skin: '#f6d2b0', outfit: '#7b4fd6', accent: '#ffcc33', weapon: 'staff' },
  c04: { hair: '#3a3a3a', skin: '#e8b996', outfit: '#8a8f99', accent: '#c9a23a', weapon: 'shield' },
  c05: { hair: '#7fd6c2', skin: '#f6d2b0', outfit: '#2a9d8f', accent: '#ffffff', weapon: 'staff' },
  c06: { hair: '#cfe8ff', skin: '#f6d2b0', outfit: '#3d7bd8', accent: '#9fe3ff', weapon: 'staff' },
  c07: { hair: '#c0392b', skin: '#f2c7a0', outfit: '#2c2c3a', accent: '#e67e22', weapon: 'spear' },
  c08: { hair: '#f7e08a', skin: '#f9dcc0', outfit: '#ffffff', accent: '#f1c40f', weapon: 'staff' },
};
const RARITY_BG = { c01: 'R', c02: 'R', c03: 'R', c04: 'R', c05: 'SR', c06: 'SR', c07: 'SSR', c08: 'SSR' };

// ---------- 그리기 도구 ----------
function hex(c) {
  const n = parseInt(c.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255];
}
function shade(c, f) {
  const [r, g, b] = hex(c);
  const k = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return '#' + [k(r), k(g), k(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
class Canvas {
  constructor(w, h) {
    this.png = new PNG({ width: w, height: h });
    this.w = w;
    this.h = h;
  }
  px(x, y, color) {
    if (!color || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b, a] = hex(color);
    const i = (y * this.w + x) * 4;
    this.png.data[i] = r;
    this.png.data[i + 1] = g;
    this.png.data[i + 2] = b;
    this.png.data[i + 3] = a;
  }
  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color);
  }
  /** 문자 격자를 scale배로 찍음 */
  grid(rows, palette, ox, oy, scale = 1, mirror = false) {
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const c = palette[ch];
        if (!c) return;
        const xx = mirror ? row.length - 1 - x : x;
        this.rect(ox + xx * scale, oy + y * scale, scale, scale, c);
      });
    });
  }
  save(rel, overwrite = force) {
    const file = join(root, rel);
    if (existsSync(file) && !overwrite) return console.log('keep ', rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, PNG.sync.write(this.png));
    console.log('write', rel);
  }
}

// ---------- 주인공 (16x16 도트를 2배로 → 32x32 한 칸) ----------
// H 머리 h 머리그림자 S 피부 E 눈 O 옷 o 옷그림자 A 장식 K 외곽선
const HEAD_DOWN = [
  '....KKKKKKKK....',
  '...KHHHHHHHHK...',
  '..KHHHHHHHHHHK..',
  '..KHHhSSSShHHK..',
  '..KHSSESSESSHK..',
  '..KhSSSSSSSShK..',
  '...KSSSSSSSSK...',
];
const HEAD_UP = [
  '....KKKKKKKK....',
  '...KHHHHHHHHK...',
  '..KHHHHHHHHHHK..',
  '..KHHHHHHHHHHK..',
  '..KhHHHHHHHHhK..',
  '..KhhHHHHHHhhK..',
  '...KhhhhhhhhK...',
];
const HEAD_SIDE = [
  '....KKKKKKK.....',
  '...KHHHHHHHK....',
  '..KHHHHHHHHHK...',
  '..KHHHhSSSSSK...',
  '..KHHhSSSESSK...',
  '..KhhSSSSSSSK...',
  '...KKSSSSSSK....',
];
// 반측면(오른쪽 아래를 봄): 얼굴이 오른쪽으로 치우치고 두 눈이 다 보임
const HEAD_3Q_FRONT = [
  '....KKKKKKKK....',
  '...KHHHHHHHHK...',
  '..KHHHHHHHHHHK..',
  '..KHHhhSSSSShK..',
  '..KHhSSESSSESK..',
  '..KhhSSSSSSSSK..',
  '...KKSSSSSSSK...',
];
// 반측면 뒷모습(오른쪽 위를 봄): 거의 머리카락, 오른쪽에 볼이 조금
const HEAD_3Q_BACK = [
  '....KKKKKKKK....',
  '...KHHHHHHHHK...',
  '..KHHHHHHHHHHK..',
  '..KHHHHHHHHHSK..',
  '..KhHHHHHHHhSK..',
  '..KhhHHHHHhhSK..',
  '...KhhhhhhhKK...',
];
const BODY_3Q = [
  '...KOOOOAAOOK...',
  '...KOOOOAAOOSK..',
  '...KoOOOOOOOSK..',
  '...KoOOOOOOoK...',
  '....KooooooK....',
];
const BODY_3Q_BACK = [
  '...KOOOOOOOOK...',
  '...KOOOOOOOOSK..',
  '...KoOOOOOOOSK..',
  '...KoOOOOOOoK...',
  '....KooooooK....',
];
const BODY_FRONT = [
  '...KOOOAAOOOK...',
  '..KSOOOAAOOOSK..',
  '..KSoOOOOOOoSK..',
  '...KoOOOOOOoK...',
  '....KooooooK....',
];
const BODY_SIDE = [
  '....KOOAAOOK....',
  '....KOOAAOSK....',
  '....KoOOOOSK....',
  '....KoOOOOoK....',
  '....KooooooK....',
];

function drawHero(cv, ox, oy, c, dir, frame) {
  const pal = {
    K: '#1d1a26',
    H: c.hair,
    h: shade(c.hair, 0.72),
    S: c.skin,
    E: '#1d1a26',
    O: c.outfit,
    o: shade(c.outfit, 0.7),
    A: c.accent,
  };
  const bob = frame === 1 || frame === 3 ? 1 : 0; // 걸을 때 위아래로 살짝
  // 그림은 오른쪽을 보는 쪽으로 그리고, 왼쪽 방향은 좌우를 뒤집음
  const mirror = dir.endsWith('left');
  const base = dir.replace('left', 'right'); // down, up, right, down_right, up_right
  const head = { down: HEAD_DOWN, up: HEAD_UP, right: HEAD_SIDE, down_right: HEAD_3Q_FRONT, up_right: HEAD_3Q_BACK }[base];
  const body = { down: BODY_FRONT, up: BODY_FRONT.map((r) => r.replace(/A/g, 'O')), right: BODY_SIDE, down_right: BODY_3Q, up_right: BODY_3Q_BACK }[base];
  const s = 2;
  const y0 = oy + 2 + bob * s;
  cv.grid(head, pal, ox, y0, s, mirror);
  cv.grid(body, pal, ox, y0 + head.length * s, s, mirror);
  // 다리: 프레임마다 앞뒤로
  const legY = y0 + (head.length + body.length) * s;
  const legs =
    dir === 'down' || dir === 'up'
      ? [
          ['.....KK..KK.....', '.....KK..KK.....'],
          ['.....KK...KK....', '.....KK.........'],
          ['.....KK..KK.....', '.....KK..KK.....'],
          ['....KK...KK.....', '.........KK.....'],
        ][frame]
      : [
          ['......KKK.......', '......KKK.......'],
          ['.....KK..KK.....', '....KK....KK....'],
          ['......KKK.......', '......KKK.......'],
          ['......KKKK......', '.....KK..K......'],
        ][frame];
  cv.grid(legs, { K: '#3a2a1a' }, ox, legY, s, mirror);
  // 무기
  if (!dir.startsWith('up')) {
    const wx = mirror ? ox + 2 : ox + 26;
    const wy = y0 + 14;
    if (c.weapon === 'sword' || c.weapon === 'spear') {
      cv.rect(wx, wy - (c.weapon === 'spear' ? 12 : 8), 2, c.weapon === 'spear' ? 18 : 12, '#d8dde6');
      cv.rect(wx - 1, wy + 2, 4, 2, c.accent);
    } else if (c.weapon === 'staff') {
      cv.rect(wx, wy - 8, 2, 16, '#8a5a2b');
      cv.rect(wx - 1, wy - 11, 4, 4, c.accent);
    } else if (c.weapon === 'bow') {
      cv.rect(wx, wy - 6, 2, 12, '#7a4e22');
      cv.rect(wx + 2, wy - 7, 1, 14, '#e8e8e8');
    } else if (c.weapon === 'shield') {
      cv.rect(wx - 3, wy - 3, 7, 9, '#8a8f99');
      cv.rect(wx - 2, wy - 2, 5, 7, c.accent);
    }
  }
}

// 8방향: 정면 → 반측면 → 측면 → 반측면 뒤 → 뒤 … (시계 방향)
const DIRS = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right'];
for (const [id, c] of Object.entries(HEROES)) {
  const cv = new Canvas(32 * 4, 32 * DIRS.length);
  DIRS.forEach((dir, row) => {
    for (let f = 0; f < 4; f++) drawHero(cv, f * 32, row * 32, c, dir, f);
  });
  cv.save(`art/heroes/${id}.png`, force || forceHeroes);

  // 초상화 256x256: 등급 배경 + 정면 그림 8배
  const bg = { R: ['#3a4a63', '#25304a'], SR: ['#5a3a7a', '#2e1f45'], SSR: ['#8a6420', '#3d2a0c'] }[RARITY_BG[id]];
  const pv = new Canvas(256, 256);
  for (let y = 0; y < 256; y++) pv.rect(0, y, 256, 1, y < 128 ? bg[0] : bg[1]);
  for (let i = 0; i < 40; i++) pv.rect((i * 53) % 256, (i * 97) % 256, 4, 4, '#ffffff22');
  const tmp = new Canvas(32, 32);
  drawHero(tmp, 0, 0, c, 'down', 0);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4;
      if (tmp.png.data[i + 3] === 0) continue;
      const col = '#' + [0, 1, 2].map((k) => tmp.png.data[i + k].toString(16).padStart(2, '0')).join('');
      pv.rect(x * 7 + 16, y * 7 + 16, 7, 7, col);
    }
  pv.save(`art/portraits/${id}.png`);
}

// ---------- 몬스터 (한 줄 4프레임, 32x32) ----------
const MONSTERS = {
  s: {
    pal: { K: '#183a22', G: '#56c271', g: '#3c9a54', W: '#d8ffe0', E: '#183a22' },
    rows: [
      '................',
      '................',
      '................',
      '......KKKK......',
      '....KKGGGGKK....',
      '...KGGWGGGGGK...',
      '..KGGWGGGGGGGK..',
      '..KGGGEGGEGGGK..',
      '.KGGGGEGGEGGGGK.',
      '.KGGGGGGGGGGGGK.',
      '.KgGGGGGGGGGGgK.',
      '.KggGGGGGGGGggK.',
      '..KKggggggggKK..',
      '....KKKKKKKK....',
      '................',
      '................',
    ],
  },
  b: {
    pal: { K: '#1e1430', W: '#6b4c9a', w: '#4d3672', B: '#3f2d5c', E: '#ff5577' },
    rows: [
      '................',
      '................',
      '................',
      'K..............K',
      'KW....KKKK....WK',
      'KWW..KBBBBK..WWK',
      'KwWWKBEBBEBKWWwK',
      '.KwWKBBBBBBKWwK.',
      '..KwwKBBBBKwwK..',
      '...KK.KBBK.KK...',
      '.......KK.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  k: {
    pal: { K: '#2a2622', B: '#e8e4d8', b: '#b9b3a3', E: '#c0392b', A: '#6d6f7a', a: '#4c4e57' },
    rows: [
      '.....KKKKKK.....',
      '....KBBBBBBK....',
      '...KBBBBBBBBK...',
      '...KBEEBBEEBK...',
      '...KBBBbbBBBK...',
      '....KBbBBbBK....',
      '.....KBBBBK.....',
      '...KKAAAAAAKK...',
      '..KAAAaAAaAAAK..',
      '..KBKAAAAAAKBK..',
      '..KBKAAaaAAKBK..',
      '....KAAAAAAK....',
      '....KbK..KbK....',
      '....KbK..KbK....',
      '...KKKK..KKKK...',
      '................',
    ],
  },
};
for (const [id, m] of Object.entries(MONSTERS)) {
  const cv = new Canvas(32 * 4, 32);
  for (let f = 0; f < 4; f++) {
    const dy = [0, 1, 2, 1][f] * 2 * (id === 'b' ? -1 : 1);
    cv.grid(m.rows, m.pal, f * 32, dy + (id === 'b' ? 4 : 0), 2);
  }
  cv.save(`art/monsters/${id}.png`);
}

// ---------- 타일 (가로 8칸, 32x32) ----------
// 0 풀 1 풀(무늬) 2 꽃 3 흙길 4 벽 윗면 5 벽 앞면 6 나무 7 바위
function noise(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
const tiles = new Canvas(32 * 8, 32);
for (let t = 0; t < 8; t++) {
  const ox = t * 32;
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const n = noise(x, y, t);
      let c;
      if (t <= 2) c = n < 0.15 ? '#4f8a3f' : n > 0.9 ? '#78b85c' : '#62a04c';
      else if (t === 3) c = n < 0.2 ? '#9a7a4f' : n > 0.85 ? '#c4a374' : '#b08d5e';
      else if (t === 4) c = n < 0.2 ? '#6b6f7d' : '#7f8494';
      else if (t === 5) c = (y % 8 === 0 || (x + (Math.floor(y / 8) % 2) * 8) % 16 === 0) ? '#3d3f4a' : n < 0.25 ? '#555866' : '#62656f';
      else c = n < 0.15 ? '#4f8a3f' : '#62a04c';
      tiles.px(ox + x, y, c);
    }
}
// 풀 무늬
for (const [x, y] of [[6, 8], [20, 14], [12, 24], [26, 26]]) {
  tiles.rect(32 + x, y, 1, 3, '#86c766');
  tiles.rect(32 + x + 2, y + 1, 1, 2, '#86c766');
}
// 꽃
for (const [x, y, c] of [[7, 7, '#ff6b81'], [22, 11, '#ffd93d'], [12, 22, '#ffffff'], [25, 25, '#ff6b81']]) {
  tiles.rect(64 + x, y, 3, 3, c);
  tiles.px(64 + x + 1, y + 1, '#ffb703');
}
// 벽 윗면 테두리
tiles.rect(128, 0, 32, 2, '#9aa0b0');
tiles.rect(128, 30, 32, 2, '#4a4d58');
// 나무
tiles.rect(192 + 14, 20, 4, 10, '#6b4423');
for (let y = 2; y < 22; y++)
  for (let x = 4; x < 28; x++) if ((x - 16) ** 2 + (y - 12) ** 2 < 110) tiles.px(192 + x, y, noise(x, y, 9) < 0.3 ? '#2e6b34' : '#3f8a45');
// 바위
for (let y = 6; y < 28; y++)
  for (let x = 4; x < 28; x++) if ((x - 16) ** 2 / 1.4 + (y - 18) ** 2 < 100) tiles.px(224 + x, y, y < 14 ? '#a9adb8' : noise(x, y, 3) < 0.3 ? '#6f7380' : '#8a8f9c');
tiles.save('art/tiles.png');

// ---------- 전용 무기 아이콘 (64x64) ----------
for (const [id, c] of Object.entries(HEROES)) {
  const cv = new Canvas(64, 64);
  // 배경 원
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 31.5, y - 31.5);
      if (d < 30) cv.px(x, y, d > 27 ? shade(c.accent, 0.6) : d < 18 ? '#3a3f5c' : '#2b2f47');
    }
  // 대각선으로 놓인 무기 (아래 왼쪽 → 위 오른쪽)
  const diag = (from, to, w, color) => {
    for (let t = from; t <= to; t++)
      for (let k = -w; k <= w; k++) cv.rect(t + k, 63 - t, 2, 2, color);
  };
  if (c.weapon === 'sword') {
    diag(14, 20, 1, '#8a5a2b');
    cv.rect(17, 40, 10, 3, c.accent);
    diag(22, 50, 1, '#e5e9f0');
  } else if (c.weapon === 'spear') {
    diag(10, 46, 0, '#6b4423');
    diag(46, 54, 2, '#e5e9f0');
    cv.rect(42, 18, 6, 4, c.accent);
  } else if (c.weapon === 'staff') {
    diag(12, 44, 0, '#8a5a2b');
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) if (Math.hypot(x - 48, y - 15) < 7) cv.px(x, y, c.accent);
    cv.rect(45, 12, 3, 3, '#ffffff');
  } else if (c.weapon === 'bow') {
    for (let a = -1.2; a <= 1.2; a += 0.02) {
      const x = Math.round(26 + Math.cos(a) * 22);
      const y = Math.round(32 + Math.sin(a) * 22);
      cv.rect(x, y, 3, 3, '#7a4e22');
    }
    cv.rect(33, 13, 1, 39, '#e8e8e8');
    cv.rect(14, 31, 30, 2, '#cfd6e0');
    cv.rect(44, 29, 5, 6, c.accent);
  } else if (c.weapon === 'shield') {
    for (let y = 14; y < 52; y++)
      for (let x = 16; x < 48; x++) {
        const inside = y < 36 || Math.abs(x - 31.5) < (52 - y) * 0.95;
        if (inside) cv.px(x, y, x < 19 || x > 44 || y < 17 ? '#5d6270' : '#8a8f99');
      }
    cv.rect(28, 20, 8, 22, c.accent);
    cv.rect(21, 27, 22, 7, c.accent);
  }
  // 특수 무기: 장식만 바꿈
  if (id === 'c08') {
    cv.rect(24, 20, 16, 12, '#f1c40f');
    cv.rect(28, 32, 8, 10, '#f1c40f');
    cv.rect(22, 42, 20, 4, '#f1c40f');
  }
  cv.save(`art/weapons/${id}.png`);
}
