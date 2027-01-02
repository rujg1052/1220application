// 전투 지도 그리기: 바닥 한 장(풀·길·물·벽을 자연스러운 경계로 섞음)과 나무·소품 배치.
// 그림은 art/map/<테마>/ (ComfyUI로 만듦, scripts/comfy-map). 규칙(못 지나가는 칸)은 stages.ts·engine.ts 그대로이고 여기서는 보이는 것만 담당.
// 모든 그림은 캐릭터 시트와 같은 도트 크기(DOT)로 그려서 해상도가 맞음.
import type Phaser from 'phaser';
import type { StageDef } from '../stages';
import { ART } from './artData';

export type Theme = 'forest' | 'autumn' | 'ruin' | 'sky';
export const themeOf = (s: StageDef): Theme => (s.floor === 'cloud' ? 'sky' : s.floor === 'stone' ? 'ruin' : s.chapter === 2 ? 'autumn' : 'forest');

const T = 32;
/** 도트 하나의 크기(게임 단위): 캐릭터 칸 96px을 74로 그리는 것과 같음 */
export const DOT = 74 / 96;
const PX = T / DOT; // 타일 한 칸 = 약 41.5 도트
const M = 8; // 지도 밖 여백(칸)

type Frame = readonly [number, number, number, number];
type MapArt = { atlas: string; frames: Record<string, Frame>; ground: string; path: string; wall?: string; face?: string; water?: string };
const MAPS = ART.maps as unknown as Record<Theme, MapArt>;

/** 테마마다 쓰는 그림 이름 (atlas의 frames) */
const KIT: Record<Theme, {
  /** 벽(#) 자리에 빽빽하게 */ woods: string[];
  /** 벽 자리 가장자리 */ edge: string[];
  /** 전투 땅 위의 나무·기둥 */ stand: string[];
  /** 전투 땅 위의 한 칸 소품 */ props: string[];
  /** 2×2 바위 자리 */ big: string[];
  /** 밟고 지나가는 것: 꽃·풀 */ low: string[]; tall: string[]; bits: string[];
  /** 빛나는 것: 이름 → 빛 색 */ glow: Record<string, number>;
}> = {
  forest: {
    woods: ['tree1', 'tree2', 'tree4', 'tree1', 'tree3', 'tree4', 'tree2', 'tree5'], edge: ['bush1', 'bush2', 'bush3', 'fern', 'tall', 'sapling'],
    stand: ['tree2', 'tree3', 'tree5', 'tree1', 'tree4'], props: ['stump', 'rock', 'log', 'lamp', 'sign', 'mush', 'shrine', 'bush2', 'bush3', 'crate', 'barrel', 'cart', 'fence'], big: ['bigrock'],
    low: ['flower1', 'flower2', 'flower3', 'flower4'], tall: ['tall', 'fern', 'tuft'], bits: ['tuft', 'pebble', 'tuft', 'mush2'], glow: { lamp: 0xffc86a },
  },
  autumn: {
    woods: ['tree1', 'tree2', 'tree5', 'tree3', 'tree1', 'tree4', 'tree2'], edge: ['bush1', 'bush2', 'bush3', 'fern', 'tall', 'sapling'],
    stand: ['tree2', 'tree1', 'tree3', 'tree5', 'tree1', 'tree4', 'tree2'], props: ['stump', 'rock', 'log', 'lamp', 'sign', 'pumpkins', 'pumpkin', 'bush1', 'bush3', 'lamp'], big: ['bigrock'],
    low: ['leaves1', 'flower1', 'leaves2'], tall: ['tall', 'fern', 'tuft'], bits: ['tuft', 'pebble', 'tuft', 'mush', 'leaves1'], glow: { lamp: 0xffb04a },
  },
  ruin: {
    woods: ['tree1', 'tree2', 'rubble'], edge: ['fern', 'moss', 'ivy', 'rubble'],
    stand: ['tree1', 'tree2', 'tree3', 'tree5', 'tree4'], props: ['brazier', 'crystal', 'rubble', 'urn', 'barrel', 'block', 'brazier'], big: ['bigcrystal', 'bigrubble'],
    low: ['moss', 'mush', 'ivy', 'reed'], tall: ['reed', 'fern'], bits: ['chips', 'chips', 'moss', 'ivy'], glow: { brazier: 0xff9a3a, crystal: 0x5ab8ff, bigcrystal: 0x5ab8ff, mush: 0x4a9aff },
  },
  sky: {
    woods: ['puff', 'tree1', 'puff', 'tree3'], edge: ['bush', 'puff'],
    stand: ['tree1', 'tree3', 'tree2', 'tree4', 'tree5'], props: ['lamp', 'crystal', 'bush', 'block', 'star', 'lamp'], big: ['bigcrystal'],
    low: ['flower1', 'flower2', 'flower1'], tall: ['grass'], bits: ['grass', 'shard', 'chips'], glow: { lamp: 0xffe9a0, crystal: 0xffd257, bigcrystal: 0xffd257, star: 0xffe9a0 },
  },
};

export const hash = (x: number, y: number, k = 0) => Math.abs(Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453) % 1;

export function loadMapArt(scene: Phaser.Scene, theme: Theme) {
  const a = MAPS[theme];
  scene.load.image(`map-${theme}`, a.atlas);
  for (const k of ['ground', 'path', 'wall', 'face', 'water'] as const) if (a[k]) scene.load.image(`map-${theme}-${k}`, a[k]!);
}

export type MapViews = {
  /** 앞을 가리면 흐려지는 큰 것들 (발밑 y가 기준) */
  tall: { img: Phaser.GameObjects.Image; x0: number; x1: number; y0: number; y1: number }[];
  glows: { x: number; y: number; r: number; color: number }[];
  /** 벽에 거는 횃불 자리 */
  torches: [number, number][];
};

type Pix = { d: Uint8ClampedArray; w: number; h: number };
function pixels(scene: Phaser.Scene, key: string): Pix | null {
  if (!scene.textures.exists(key)) return null;
  const img = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return { d: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height };
}

/** 이어 붙는 부드러운 노이즈 256×256 (0~1) */
let noiseCache: Float32Array | null = null;
function noise(): Float32Array {
  if (noiseCache) return noiseCache;
  const out = new Float32Array(65536);
  for (const [cells, amp, k] of [[16, 0.6, 1], [32, 0.28, 2], [64, 0.12, 3]] as const) {
    const s = 256 / cells;
    for (let y = 0; y < 256; y++) {
      const gy = Math.floor(y / s), fy = y / s - gy, v = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < 256; x++) {
        const gx = Math.floor(x / s), fx = x / s - gx, u = fx * fx * (3 - 2 * fx);
        const p = (i: number, j: number) => hash((gx + i) % cells, (gy + j) % cells, k);
        out[y * 256 + x] += amp * ((p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - v) + (p(0, 1) * (1 - u) + p(1, 1) * u) * v);
      }
    }
  }
  return (noiseCache = out);
}

const WALK = (c: string) => c !== '#' && c !== '~' && c !== '^';

/** 숲의 오솔길: 시작점 → 지도의 길(=) 가운데 → 위쪽 끝, 그리고 옆으로 한 갈래. 못 지나가는 칸을 피해 구불구불하게 (보이는 것만, 규칙과 무관) */
function makeTrail(map: string[], id: number): (u: number, v: number) => number {
  const rows = map.length, cols = map[0].length;
  const solid = (x: number, y: number) => '#TRt~^'.includes(map[y]?.[x] ?? '#');
  let start: [number, number] = [cols >> 1, rows - 3];
  let sx = 0, sy = 0, sn = 0, top = rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (map[y][x] === 'P') start = [x, y];
    if (map[y][x] === '=' && y < rows * 0.6) { sx += x; sy += y; sn++; top = Math.min(top, y); }
  }
  // 칸마다 비용을 달리한 최단 경로라 곧지 않고 굽음
  const walk = (a: [number, number], b: [number, number], k: number): [number, number][] => {
    const cost = new Float32Array(rows * cols).fill(Infinity), prev = new Int32Array(rows * cols).fill(-1), done = new Uint8Array(rows * cols);
    cost[a[1] * cols + a[0]] = 0;
    for (;;) {
      let c = -1;
      for (let i = 0; i < cost.length; i++) if (!done[i] && cost[i] < (c < 0 ? Infinity : cost[c])) c = i;
      if (c < 0) break;
      done[c] = 1;
      const x = c % cols, y = (c - x) / cols;
      if (x === b[0] && y === b[1]) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || solid(nx, ny)) continue;
        const near = solid(nx + 1, ny) || solid(nx - 1, ny) || solid(nx, ny + 1) || solid(nx, ny - 1) ? 2.5 : 0;
        const w = cost[c] + Math.hypot(dx, dy) * (1 + near + 5 * hash(Math.floor(nx / 3), Math.floor(ny / 3), k + id));
        if (w < cost[ny * cols + nx]) { cost[ny * cols + nx] = w; prev[ny * cols + nx] = c; }
      }
    }
    const out: [number, number][] = [];
    for (let c = b[1] * cols + b[0]; c >= 0; c = prev[c]) out.push([(c % cols) + 0.5, Math.floor(c / cols) + 0.5]);
    return out;
  };
  const free = (x: number, y: number): [number, number] => {
    for (let d = 0; d < 9; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (!solid(Math.round(x) + i, Math.round(y) + j)) return [Math.round(x) + i, Math.round(y) + j];
    return start;
  };
  const mid = free(sn ? sx / sn : cols * (0.3 + 0.4 * hash(id, 1)), sn ? sy / sn : rows * 0.45);
  const lines = [walk(start, mid, 3), walk(mid, free(cols * (0.25 + 0.5 * hash(id, 2)), 1), 5), walk(mid, free(hash(id, 3) < 0.5 ? 1 : cols - 2, rows * (0.35 + 0.3 * hash(id, 4))), 7)];
  // 1/4칸 격자에 길까지의 거리를 적어 둠
  const Q = 4, gw = cols * Q, gh = rows * Q, dist = new Float32Array(gw * gh).fill(9);
  for (const raw of lines) {
    let l = raw;
    for (let t = 0; t < 4; t++) l = l.map((p, i) => (i === 0 || i === l.length - 1 ? p : [(l[i - 1][0] + p[0] * 2 + l[i + 1][0]) / 4, (l[i - 1][1] + p[1] * 2 + l[i + 1][1]) / 4]));
    for (let i = 0; i + 1 < l.length; i++) for (let t = 0; t < 1; t += 0.25) {
      const cx = l[i][0] * (1 - t) + l[i + 1][0] * t, cy = l[i][1] * (1 - t) + l[i + 1][1] * t;
      for (let y = Math.max(0, Math.floor((cy - 2) * Q)); y < Math.min(gh, (cy + 2) * Q); y++)
        for (let x = Math.max(0, Math.floor((cx - 2) * Q)); x < Math.min(gw, (cx + 2) * Q); x++) {
          const d = Math.hypot((x + 0.5) / Q - cx, (y + 0.5) / Q - cy);
          if (d < dist[y * gw + x]) dist[y * gw + x] = d;
        }
    }
  }
  return (u, v) => {
    const x = u * Q - 0.5, y = v * Q - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const g = (i: number, j: number) => (i < 0 || j < 0 || i >= gw || j >= gh ? 9 : dist[j * gw + i]);
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };
}

/** 바닥에 합쳐 그릴 것 (그림자·작은 풀꽃): 화면에 띄우는 그림 수를 줄여 가볍게 */
type Stamp = { shadow: [number, number, number, number] } | { frame: Frame; x: number; y: number; flip: boolean };

/** 바닥 한 장을 그려 텍스처로 만듦 */
function paintGround(scene: Phaser.Scene, stage: StageDef, theme: Theme, key: string, deep: (x: number, y: number) => number, trail: ((u: number, v: number) => number) | null, stamps: Stamp[]) {
  const rows = stage.map.length, cols = stage.map[0].length;
  const at = (x: number, y: number) => (y < 0 || y >= rows || x < 0 || x >= cols ? '#' : stage.map[y][x]);
  const W = Math.round((cols + 2 * M) * PX), H = Math.round((rows + 2 * M) * PX);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(W, H);
  const out = new Uint32Array(img.data.buffer);
  const src = (k: string) => pixels(scene, `map-${theme}-${k}`);
  const ground = src('ground')!, path = src('path')!, wall = src('wall'), face = src('face'), water = src('water');
  const N = noise();
  const GW = cols + 2 * M, GH = rows + 2 * M;
  // 칸 종류별 0/1 지도. 시작점은 둘레에 길이 있으면 길로
  const isPath = (x: number, y: number) => at(x, y) === '=' || (at(x, y) === 'P' && [at(x - 1, y), at(x + 1, y), at(x, y - 1)].includes('='));
  const grid = (f: (x: number, y: number) => boolean) => {
    const g = new Uint8Array(GW * GH);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) g[y * GW + x] = f(x - M, y - M) ? 1 : 0;
    return g;
  };
  const gp = grid(isPath);
  const gw = grid((x, y) => at(x, y) === '~' || at(x, y) === '^');
  const gb = grid((x, y) => at(x, y) === '#');
  const gd = new Float32Array(GW * GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) gd[y * GW + x] = deep(x - M, y - M);
  const clampG = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  // 칸 가운데 값들을 부드럽게 이은 값 (경계가 둥글어짐)
  const field = (g: Uint8Array | Float32Array, u: number, v: number) => {
    const x = u - 0.5, y = v - 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const xa = clampG(x0, GW), xb = clampG(x0 + 1, GW), ya = clampG(y0, GH) * GW, yb = clampG(y0 + 1, GH) * GW;
    return (g[ya + xa] * (1 - fx) + g[ya + xb] * fx) * (1 - fy) + (g[yb + xa] * (1 - fx) + g[yb + xb] * fx) * fy;
  };
  // 둘레 3×3칸에 그 종류가 하나도 없으면 계산을 건너뜀
  const around = (g: Uint8Array) => {
    const r = new Uint8Array(GW * GH);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++)
      for (let j = -1; j <= 1 && !r[y * GW + x]; j++) for (let i = -1; i <= 1; i++) if (g[clampG(y + j, GH) * GW + clampG(x + i, GW)]) { r[y * GW + x] = 1; break; }
    return r;
  };
  if (trail) gp.fill(0);
  const ap = around(gp), aw = around(gw), ab = around(gb);
  const woods = theme === 'forest' || theme === 'autumn';
  const ruin = theme === 'ruin';
  const pick = (p: Pix, x: number, y: number) => ((y % p.h) * p.w + (x % p.w)) * 4;
  const FACE = 1.55; // 벽 앞면 높이(칸)
  for (let y = 0; y < H; y++) {
    const v = y / PX, ty = Math.min(GH - 1, Math.floor(v));
    for (let x = 0; x < W; x++) {
      const u = x / PX, tx = Math.min(GW - 1, Math.floor(u)), t = ty * GW + tx;
      const n1 = N[((y & 255) << 8) | (x & 255)], n2 = N[(((y * 2 + 91) & 255) << 8) | ((x * 2 + 37) & 255)];
      // 큰 명암 얼룩: 같은 바닥이 되풀이되는 느낌을 없앰
      let k = 0.9 + 0.2 * N[(((y >> 2) & 255) << 8) | ((x >> 2) & 255)];
      let p = ground, i = pick(ground, x, y);
      let lift = 0;
      if (trail) {
        // 오솔길: 폭이 들쭉날쭉하고 가장자리에 풀이 파고듦
        const dd = trail(u - M, v - M);
        if (dd < 2.2) {
          const e = dd + (n1 - 0.5) * 1.1 + (n2 - 0.5) * 0.5;
          if (e < 0.92) { p = path; i = pick(path, x, y); k = e > 0.84 ? 0.7 : e > 0.72 ? 0.88 : 1; }
          else if (e < 1.04) k *= 0.82;
        }
      } else if (ap[t]) {
        // 융단·별길: 반듯한 가장자리에 금빛 테두리
        const f = field(gp, u, v);
        if (f > 0.5) {
          p = path; i = pick(path, x, y); k = 1;
          const e = Math.min(1, (f - 0.5) * 2);
          if (e < 0.1) k = 0.5;
          else if (e < 0.24) { out[y * W + x] = ruin ? 0xff4a86b8 : 0xfffaf4ee; continue; }
          else if (e < 0.32) k = 0.62;
        } else if (f > 0.42) k *= 0.74;
      }
      if (aw[t] && water) {
        const wob = (n1 - 0.5) * 0.35;
        const f = field(gw, u, v) + wob;
        if (f > 0.5) {
          // 물·하늘: 위쪽 땅의 옆면(두께)이 보이게
          const up = field(gw, u, v - (ruin ? 0.3 : 0.7)) + wob;
          if (up <= 0.5) { k = ruin ? 0.42 : 0.62 - 0.25 * (f - 0.5); if (!ruin && ((y + (x >> 3)) & 15) < 2) k *= 0.85; }
          else { p = water; i = pick(water, x, y); k = f < 0.56 ? 1.18 : ruin ? 0.95 : 1; if (f < 0.56) lift = ruin ? 26 : 30; }
        } else if (f > 0.44) { k *= ruin ? 1.16 : 1.05; lift = 10; }
      }
      if (ab[t]) {
        if (ruin && wall && face) {
          if (gb[t]) {
            // 벽: 아래쪽에 땅이 있으면 앞면(벽돌), 아니면 윗면
            let dn = 9;
            for (let j = 1; j <= 2; j++) if (ty + j < GH && !gb[t + GW * j]) { dn = ty + j - v; break; }
            if (dn < FACE) {
              p = face; i = pick(face, x, y); k = 0.72 + 0.28 * (dn / FACE) + (FACE - dn < 0.1 ? 0.35 : 0);
            } else {
              p = wall; i = pick(wall, x, y); k = 0.92;
              if (ty > 0 && !gb[t - GW] && v - ty < 0.12) k = 1.3;
            }
          } else {
            // 벽 바로 아래 바닥에 그늘
            if (ty > 0 && gb[t - GW] && v - ty < 0.5) k *= 0.62 + 0.76 * (v - ty);
          }
        } else if (theme === 'sky' && wall) {
          const f = field(gb, u, v) + (n1 - 0.5) * 0.6;
          if (f > 0.5) { p = wall; i = pick(wall, x, y); k = f < 0.55 ? 0.86 : 1; }
          else if (f > 0.42) k *= 0.86;
        }
      }
      // 숲 안쪽·벽 너머로 갈수록 어둡게
      if (theme !== 'sky') {
        const d = field(gd, u, v);
        if (d > 0) k *= Math.max(ruin ? 0.3 : 0.34, 1 - (d + (n2 - 0.5) * 0.5 * Math.min(1, d)) * (woods ? 0.2 : 0.16));
      }
      const d = p.d;
      const r = d[i] * k + lift, g = d[i + 1] * k + lift, b = d[i + 2] * k + lift;
      out[y * W + x] = 0xff000000 | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r);
    }
  }
  ctx.putImageData(img, 0, 0);
  const atlas = scene.textures.get(`map-${theme}`).getSourceImage() as HTMLImageElement;
  const gx = (x: number) => Math.round((x / T + M) * PX), gy = (y: number) => Math.round((y / T + M) * PX);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(5,8,16,0.3)';
  for (const st of stamps) if ('shadow' in st) {
    const [x, y, w, h] = st.shadow;
    ctx.beginPath();
    ctx.ellipse(gx(x), gy(y), w / DOT / 2, h / DOT / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const st of stamps) if ('frame' in st) {
    const [fx, fy, w, h] = st.frame;
    ctx.save();
    ctx.translate(gx(st.x), gy(st.y));
    if (st.flip) ctx.scale(-1, 1);
    ctx.drawImage(atlas, fx, fy, w, h, -Math.round(w / 2), -h, w, h);
    ctx.restore();
  }
  tex.refresh();
  scene.add.image(-M * T, -M * T, key).setOrigin(0, 0).setScale(DOT).setDepth(-2000);
}

export function drawBattleMap(scene: Phaser.Scene, stage: StageDef, theme: Theme): MapViews {
  const rows = stage.map.length, cols = stage.map[0].length;
  const at = (x: number, y: number) => (y < 0 || y >= rows || x < 0 || x >= cols ? '#' : stage.map[y][x]);
  const kit = KIT[theme];
  const woods = theme === 'forest' || theme === 'autumn';
  const views: MapViews = { tall: [], glows: [], torches: [] };
  const sid = stage.id;
  const h = (x: number, y: number, k: number) => hash(x + sid * 3.1, y + sid * 1.7, k);

  // 걸을 수 있는 땅에서 몇 칸 떨어졌는지 (벽 안쪽 깊이)
  const deep = (x: number, y: number) => {
    if (at(x, y) !== '#') return 0;
    for (let d = 1; d <= 6; d++)
      for (let i = -d; i <= d; i++) if (at(x + i, y - d) !== '#' || at(x + i, y + d) !== '#' || at(x - d, y + i) !== '#' || at(x + d, y + i) !== '#') return d - 0.5;
    return 6;
  };

  // 그림 한 벌을 프레임으로 등록
  const key = `map-${theme}`;
  const tex = scene.textures.get(key);
  for (const [name, [x, y, w, hh]] of Object.entries(MAPS[theme].frames)) if (!tex.has(name)) tex.add(name, 0, x, y, w, hh);
  const trail = woods ? makeTrail(stage.map, sid) : null;
  const stamps: Stamp[] = [];

  const shade = (d: number) => {
    const k = Math.max(0.4, 1 - Math.max(0, d - 0.5) * 0.15);
    return ((255 * k) << 16) | ((255 * k) << 8) | Math.min(255, 255 * k + 14);
  };
  /** 발밑 가운데가 (x, y)에 오게 놓기 */
  const put = (name: string, x: number, y: number, o: { depth?: number; flip?: boolean; tint?: number; shadow?: boolean; fade?: boolean } = {}) => {
    const f = MAPS[theme].frames[name];
    if (!f) return null;
    const w = f[2] * DOT, hh = f[3] * DOT;
    const big = hh > 62;
    if (o.shadow !== false) stamps.push({ shadow: [x, y - 2, big ? Math.min(64, w * 0.62) : w * 0.86, big ? 17 : Math.max(5, w * 0.24)] });
    const img = scene.add.image(x, y, key, name).setOrigin(0.5, big ? 0.97 : 0.95).setScale(DOT).setDepth(o.depth ?? y - 12); // 캐릭터는 발보다 12 위가 기준이라 맞춤
    if (o.flip) img.setFlipX(true);
    if (o.tint !== undefined) img.setTint(o.tint);
    if (big && o.fade !== false) views.tall.push({ img, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - hh * 0.95, y1: y - 6 });
    const gl = kit.glow[name];
    if (gl !== undefined) views.glows.push({ x, y: y - hh * 0.68, r: name.startsWith('big') ? 130 : name === 'mush' ? 50 : 110, color: gl });
    return img;
  };
  /** 밟고 지나가는 작은 것은 바닥에 그려 넣음 */
  const stamp = (name: string, x: number, y: number, flip: boolean) => {
    const frame = MAPS[theme].frames[name];
    if (!frame) return;
    stamps.push({ frame, x, y, flip });
    const gl = kit.glow[name];
    if (gl !== undefined) views.glows.push({ x, y: y - 10, r: 50, color: gl });
  };
  const choose = (list: string[], r: number) => list[Math.floor(r * list.length) % list.length];
  /** 자리마다 노이즈로 무리 짓기 (꽃밭·풀숲) */
  const patch = (x: number, y: number, k: number, s: number) => {
    const gx = Math.floor(x / s), gy = Math.floor(y / s), fx = x / s - gx, fy = y / s - gy;
    return (h(gx, gy, k) * (1 - fx) + h(gx + 1, gy, k) * fx) * (1 - fy) + (h(gx, gy + 1, k) * (1 - fx) + h(gx + 1, gy + 1, k) * fx) * fy;
  };

  let stood = 0;
  for (let y = -M; y < rows + M; y++) {
    for (let x = -M; x < cols + M; x++) {
      const ch = at(x, y);
      const px = x * T + T / 2, py = y * T + T / 2;
      const n = h(x, y, 0);
      const jx = (h(x, y, 6) - 0.5) * 18, jy = (h(x, y, 7) - 0.5) * 12;
      const flip = h(x, y, 8) < 0.5;
      if (ch === '#') {
        const d = deep(x, y);
        const below = at(x, y + 1) !== '#';
        if (woods) {
          // 숲 가장자리는 덤불·고사리, 안쪽은 여러 종류의 나무가 빽빽하게. 멀수록 어둡게
          if (d < 1) {
            if (n < 0.8) put(choose(kit.edge, h(x, y, 9)), px + jx * 0.5, py + T * 0.45 + jy * 0.3, { flip });
          } else if ((x + y * 2) % 3 === 0 && n < 0.94) put(choose(kit.woods, h(x, y, 5)), px + jx, py + T * 0.45 + jy, { flip, tint: shade(d) });
          else if (d < 2 && n < 0.5) put(choose(kit.edge, h(x, y, 9)), px + jx, py + T * 0.4, { flip, tint: shade(d) });
        } else if (theme === 'ruin') {
          if (below) {
            if ((x + 100) % 5 === 0 && n < 0.85) views.torches.push([px, py - 4]);
            else if (n < 0.3) put('ivy', px + jx * 0.4, py - 2, { shadow: false, flip, depth: -1700 });
          } else if (d >= 1.5 && d < 5 && (x + y * 2) % 4 === 0 && n < 0.45) put(choose(kit.woods, h(x, y, 5)), px + jx, py + T * 0.4, { flip, tint: shade(d + 1), shadow: false });
          else if (at(x, y - 1) !== '#' && n < 0.3) put(choose(kit.edge, h(x, y, 9)), px, py + 8, { flip, shadow: false });
        } else if (WALK(at(x, y + 1)) || WALK(at(x, y - 1)) || WALK(at(x - 1, y)) || WALK(at(x + 1, y))) {
          if (n < 0.45) put(choose(kit.edge, h(x, y, 9)), px + jx * 0.5, py + T * 0.4, { flip, shadow: false });
        } else if ((x + y * 2) % 4 === 0 && n < 0.5) put(choose(kit.woods, h(x, y, 5)), px + jx, py + T * 0.4, { flip, shadow: false });
        continue;
      }
      if (ch === '~' || ch === '^') {
        // 물가의 갈대·수정, 하늘에 뜬 구름
        const shore = WALK(at(x - 1, y)) || WALK(at(x + 1, y)) || WALK(at(x, y - 1)) || WALK(at(x, y + 1));
        if (theme === 'ruin' && shore && n < 0.32) put('reed', px + jx * 0.4, py + 8, { flip, shadow: false });
        else if (theme === 'ruin' && !shore && n < 0.05) put('tree2', px, py + 14, { flip, shadow: false });
        else if (theme !== 'ruin' && n < 0.13) put('puff', px + jx, py + jy, { flip, shadow: false, depth: -1800 })?.setAlpha(0.85);
        else if (theme === 'ruin' && ch === '^' && n > 0.96) put('crystal', px, py + 10, { flip, shadow: false });
        continue;
      }
      if (ch === 'T' || ch === 'R') {
        // 2×2칸: 왼쪽 위 칸에서 하나
        if (at(x - 1, y) !== ch && at(x, y - 1) !== ch) {
          const bx = px + T / 2, by = py + T * 1.35;
          if (ch === 'R') put(choose(kit.big, n), bx, by, { flip });
          else {
            put(choose(kit.stand, h(x, y, 5)), bx, by, { flip });
            put(choose(kit.edge, h(x, y, 9)), bx + (flip ? 24 : -24), by + 4, { flip });
          }
        }
        continue;
      }
      if (ch === 't') {
        // 빈 땅에 흩어진 것: 나무 6할, 나머지는 소품
        const tree = stood++ % 5 < 3;
        put(tree ? kit.stand[(stood + sid) % kit.stand.length] : kit.props[(stood * 5 + sid * 3) % kit.props.length], px, py + T * 0.38, { flip: tree && flip });
        if (tree && n < 0.7) put(choose(kit.low, h(x, y, 9)), px + (flip ? 17 : -17), py + T * 0.5, { flip });
        continue;
      }
      if (ch === 'P' || (trail ? trail(x + 0.5, y + 0.5) < 1.15 : ch === '=')) {
        if (trail && n < 0.1) stamp('pebble', px + jx, py + jy, flip);
        continue;
      }
      // 밟고 지나가는 장식: 꽃밭·키 큰 풀숲은 무리 지어, 잔풀·자갈은 고르게. 길가에는 풀이 조금 더
      const nearWall = !WALK(at(x - 1, y)) || !WALK(at(x + 1, y)) || !WALK(at(x, y - 1));
      const byTrail = !!trail && trail(x + 0.5, y + 0.5) < 2;
      const fl = patch(x, y, 31, 4), gr = patch(x, y, 47, 3.3);
      const lively = theme === 'forest' ? 1 : theme === 'autumn' ? 0.7 : 0.5;
      if (ch === '*' || (fl > 0.66 && n < 0.72 * lively)) {
        stamp(kit.low[Math.floor(patch(x, y, 53, 6) * 7 + (n < 0.2 ? 1 : 0)) % kit.low.length], px + jx, py + 12 + jy, flip);
        if (n < 0.3) stamp(choose(kit.bits, h(x, y, 12)), px - jx, py + 4 - jy, flip);
      } else if (gr > 0.68 && n < 0.75 * lively) put(choose(kit.tall, h(x, y, 9)), px + jx, py + 12 + jy * 0.5, { flip, shadow: false });
      else if ((nearWall || byTrail) && n < 0.36) put(choose(kit.tall, h(x, y, 9)), px + jx, py + 10 + jy, { flip, shadow: false });
      else if (n < (woods ? 0.24 : 0.16)) stamp(choose(kit.bits, h(x, y, 9)), px + jx, py + 10 + jy, flip);
    }
  }
  paintGround(scene, stage, theme, 'battle-ground', deep, trail, stamps);
  return views;
}
