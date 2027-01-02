// 엄폐 사격전(시안) 규칙. 화면·그림과 상관없는 순수 계산만 (그리기는 web/CoverView.tsx)
// 아군은 화면 아래 바리케이드 뒤, 적은 위쪽(멀리)에서 다가옴. 누르고 있으면 사격, 떼면 엄폐·장전.
// 좌표: 가로 390짜리 세로 화면 기준. 적은 x(-1~1)와 거리 z(1 멀리 ~ 0 바리케이드 앞)로 움직이고 project()로 화면에 옮김
import type { CharacterDef } from './characters';

export const CW = 390;
export const PARTY_SLOTS = 5;
export const MAX_AMMO = 30;
const FIRE_GAP = 0.11; // 초에 9발쯤
const RELOAD = 1.3;
const RAISE = 0.16; // 엄폐 → 사격 자세
const BURST_WINDOW = 10; // 다음 단계를 누를 수 있는 시간
export const FULL_BURST = 8;

export type BurstStage = 1 | 2 | 3;
export type BurstSkill = { stage: BurstStage; name: string; desc: string; effect: 'focus' | 'guard' | 'slash' };
/** 캐릭터별 버스트. 시안은 루 혼자라 세 단계를 모두 맡음 (나중에 동료가 들어오면 단계를 나눔) */
export const COVER_BURSTS: Record<string, BurstSkill[]> = {
  c01: [
    { stage: 1, name: '집중 호흡', desc: '바로 장전하고 12초 동안 더 빨리 쏴요', effect: 'focus' },
    { stage: 2, name: '수호의 망토', desc: '엄폐물을 고치고 10초 동안 피해를 40% 줄여요', effect: 'guard' },
    { stage: 3, name: '회전베기 · 검기', desc: '모든 적에게 검기를 날려요', effect: 'slash' },
  ],
};

export type FoeKind = 'slime' | 'bat' | 'knight' | 'archer' | 'boss';
type FoeStat = { hp: number; speed: number; dmg: number; w: number; h: number; stop: number; every: number; fly?: number; core?: boolean };
// w·h는 바로 앞(z=0)에 왔을 때의 화면 크기
export const FOES: Record<FoeKind, FoeStat> = {
  slime: { hp: 110, speed: 0.14, dmg: 5, w: 120, h: 105, stop: 0.03, every: 1.7 },
  bat: { hp: 65, speed: 0.19, dmg: 4, w: 150, h: 100, stop: 0.06, every: 1.6, fly: 130 },
  knight: { hp: 300, speed: 0.1, dmg: 9, w: 130, h: 190, stop: 0.03, every: 2 },
  archer: { hp: 150, speed: 0.18, dmg: 7, w: 125, h: 165, stop: 0.5, every: 3 },
  boss: { hp: 7000, speed: 0.07, dmg: 8, w: 330, h: 370, stop: 0.34, every: 3, core: true },
};

export type Foe = {
  id: number; kind: FoeKind; x: number; z: number; hp: number; maxHp: number; t: number;
  nextAt: number; hitAt: number; attackAt: number; deadAt: number | null;
  /** 보스: 강공격을 모으는 중(코어가 열림). 끝나는 시각과 지금까지 코어에 준 피해 */
  charge: { from: number; until: number; dmg: number } | null; stunUntil: number; attacks: number;
};
export type Shot = { id: number; x: number; z: number; big: boolean; dmg: number; hp: number; x0: number; y0: number; s0: number };
export type CoverPop = { id: number; x: number; y: number; n: number; kind: 'hit' | 'weak' | 'hurt' | 'wall'; t: number };
export type CoverEvent =
  | { kind: 'fire'; x: number; y: number; hit: boolean } | { kind: 'kill'; foe: FoeKind; x: number; y: number }
  | { kind: 'hurt' | 'wall' | 'reload' | 'wave' | 'warn' | 'break' | 'bigHit' | 'wallBroken' | 'full' | 'won' | 'lost' }
  | { kind: 'burst'; slot: number; stage: BurstStage };

export type CoverHero = { def: CharacterDef; hp: number; maxHp: number; atk: number };
export type CoverState = {
  h: number; t: number; status: 'playing' | 'won' | 'lost';
  party: (CoverHero | null)[]; leader: number;
  aim: { x: number; y: number }; stance: 'cover' | 'raise' | 'fire' | 'reload'; stanceAt: number;
  ammo: number; reloadEnd: number; nextShot: number; firedAt: number; needReload: boolean;
  wall: number; maxWall: number;
  foes: Foe[]; shots: Shot[]; pops: CoverPop[]; events: CoverEvent[];
  wave: number; waveAt: number; queue: { at: number; kind: FoeKind; x: number }[];
  gauge: number; burst: { stage: 0 | BurstStage; until: number }; fullUntil: number; focusUntil: number; guardUntil: number;
  kills: number; shotsFired: number; shotsHit: number; hurtAt: number;
  seed: number; nextId: number;
};
export type CoverInput = { hold: boolean; x: number; y: number; burst: number | null };

/** 한 판: 물결마다 [나오는 때(초), 종류, 가로 위치] */
export const WAVES: [number, FoeKind, number][][] = [
  [[0, 'slime', -0.4], [0.7, 'slime', 0.45], [1.8, 'slime', 0], [3, 'bat', -0.7], [3.6, 'bat', 0.7]],
  [[0, 'knight', 0], [0.8, 'archer', -0.75], [1.4, 'archer', 0.75], [3, 'slime', -0.3], [3.6, 'slime', 0.35], [5, 'bat', 0.1]],
  [[0, 'bat', -0.8], [0.3, 'bat', 0], [0.6, 'bat', 0.8], [2, 'knight', -0.5], [2.4, 'knight', 0.5], [4, 'archer', 0], [6, 'slime', -0.7], [6.3, 'slime', 0.7]],
  [[0, 'boss', 0], [9, 'slime', -0.8], [9.5, 'slime', 0.8], [20, 'bat', -0.8], [20.4, 'bat', 0.8], [32, 'archer', -0.85], [32.4, 'archer', 0.85]],
];

export function createCover(defs: (CharacterDef | null)[], h = 844, seed = 7): CoverState {
  const party = Array.from({ length: PARTY_SLOTS }, (_, i) => {
    const d = defs[i];
    return d ? { def: d, hp: d.hp, maxHp: d.hp, atk: d.atk } : null;
  });
  const s: CoverState = {
    h, t: 0, status: 'playing', party, leader: party.findIndex(Boolean),
    aim: { x: CW / 2, y: h * 0.45 }, stance: 'cover', stanceAt: 0,
    ammo: MAX_AMMO, reloadEnd: 0, nextShot: 0, firedAt: -9, needReload: false, wall: 200, maxWall: 200,
    foes: [], shots: [], pops: [], events: [], wave: -1, waveAt: 0, queue: [],
    gauge: 0, burst: { stage: 0, until: 0 }, fullUntil: 0, focusUntil: 0, guardUntil: 0,
    kills: 0, shotsFired: 0, shotsHit: 0, hurtAt: -9, seed, nextId: 1,
  };
  nextWave(s, 1.2);
  return s;
}

const rnd = (s: CoverState) => {
  s.seed = (s.seed * 1103515245 + 12345) % 2147483648;
  return s.seed / 2147483648;
};
function nextWave(s: CoverState, delay: number) {
  s.wave++;
  s.waveAt = s.t + delay;
  s.queue = WAVES[s.wave].map(([at, kind, x]) => ({ at: s.waveAt + at, kind, x }));
  s.events.push({ kind: 'wave' });
}

export const horizonY = (h: number) => h * 0.335;
export const nearY = (h: number) => h * 0.655;
/** (x, z) → 화면의 발 위치와 크기 배율. 멀수록 지평선에 붙고 작아짐 */
export function project(h: number, x: number, z: number) {
  const t = Math.max(0, 1 - z);
  return { x: CW / 2 + x * (62 + 110 * t), y: horizonY(h) + 12 + (nearY(h) - horizonY(h) - 12) * Math.pow(t, 1.55), s: 0.3 + 0.7 * Math.pow(t, 1.5) };
}
/** 적이 화면에서 차지하는 칸 (맞음 판정과 그리기에 같이 씀) */
export function foeBox(s: CoverState, f: Foe) {
  const st = FOES[f.kind];
  const p = project(s.h, f.x, f.z);
  const sway = st.fly ? Math.sin(f.t * 3.2 + f.id) * 26 * p.s : 0;
  const lift = st.fly ? (st.fly + Math.sin(f.t * 5 + f.id) * 10) * p.s : 0;
  return { x: p.x + sway, y: p.y - lift, w: st.w * p.s, h: st.h * p.s, s: p.s };
}
/** 보스 가슴의 수정 (art/cover/boss.webp 속 자리) */
export const coreOf = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w * 0.01, y: b.y - b.h * 0.675, r: b.w * 0.12 });
export const shotPos = (s: CoverState, b: Shot) => {
  const k = 1 - b.z;
  return { x: b.x0 + (b.x - b.x0) * k, y: b.y0 + (s.h * 0.76 - b.y0) * k - Math.sin(k * Math.PI) * 46, r: (b.big ? 15 : 8) * (b.s0 + (2.1 - b.s0) * k) };
};

const alive = (f: Foe) => f.deadAt === null;
const pop = (s: CoverState, x: number, y: number, n: number, kind: CoverPop['kind']) => {
  s.pops.push({ id: s.nextId++, x, y, n: Math.round(n), kind, t: s.t });
  if (s.pops.length > 40) s.pops.shift();
};
/** 모으던 강공격을 끊는 데 필요한 코어 피해 */
export const breakNeed = (f: Foe) => f.maxHp * 0.05;

function damage(s: CoverState, f: Foe, n: number, weak: boolean, x: number, y: number) {
  f.hp -= n;
  f.hitAt = s.t;
  pop(s, x, y, n, weak ? 'weak' : 'hit');
  if (f.charge && weak) {
    f.charge.dmg += n;
    if (f.charge.dmg >= breakNeed(f)) {
      f.charge = null;
      f.stunUntil = s.t + 3;
      f.nextAt = s.t + 4.5;
      s.events.push({ kind: 'break' });
    }
  }
  if (f.hp <= 0) {
    f.hp = 0;
    f.deadAt = s.t;
    s.kills++;
    const b = foeBox(s, f);
    s.events.push({ kind: 'kill', foe: f.kind, x: b.x, y: b.y - b.h / 2 });
  }
}

/** 적 공격이 아군에게 닿음: 엄폐 중이면 바리케이드가 먼저 막음 */
function hurt(s: CoverState, n: number, big = false) {
  const hero = s.party[s.leader];
  if (!hero || s.status !== 'playing') return;
  if (s.t < s.guardUntil) n *= 0.6;
  const hidden = s.stance === 'cover' || s.stance === 'reload';
  if (hidden && s.wall > 0) {
    s.wall = Math.max(0, s.wall - n);
    pop(s, CW / 2, s.h * 0.69, n, 'wall');
    s.events.push({ kind: s.wall > 0 ? 'wall' : 'wallBroken' });
    return;
  }
  hero.hp = Math.max(0, hero.hp - n);
  s.hurtAt = s.t;
  pop(s, CW / 2, s.h * 0.62, n, 'hurt');
  s.events.push({ kind: big ? 'bigHit' : 'hurt' });
  if (hero.hp <= 0) {
    s.status = 'lost';
    s.events.push({ kind: 'lost' });
  }
}

function fire(s: CoverState) {
  const hero = s.party[s.leader]!;
  const full = s.t < s.fullUntil;
  const { x, y } = s.aim;
  s.shotsFired++;
  s.firedAt = s.t;
  if (!full) s.ammo--;
  // 날아오는 화살·바위는 쏴서 떨어뜨릴 수 있음
  const b = s.shots.find((q) => { const p = shotPos(s, q); return Math.hypot(p.x - x, p.y - y) < p.r + 16; });
  let hit = !!b;
  if (b && --b.hp <= 0) s.shots = s.shots.filter((q) => q !== b);
  if (!b) {
    // 겹쳐 있으면 가까운 적부터
    for (const f of s.foes.filter(alive).sort((p, q) => p.z - q.z)) {
      const box = foeBox(s, f);
      const pad = 7; // 손가락 조준이라 조금 넉넉하게
      if (Math.abs(x - box.x) > box.w / 2 + pad || y > box.y + pad || y < box.y - box.h - pad) continue;
      const c = coreOf(box);
      const weak = FOES[f.kind].core ? Math.hypot(x - c.x, y - c.y) < c.r + pad : y < box.y - box.h * 0.62;
      const n = hero.atk * (weak ? 1.6 : 1) * (full ? 1.6 : 1) * (f.stunUntil > s.t ? 1.5 : 1) * (0.92 + rnd(s) * 0.16);
      damage(s, f, n, weak, x + (rnd(s) - 0.5) * 24, y - 8);
      hit = true;
      if (!full && s.burst.stage === 0) {
        s.gauge = Math.min(100, s.gauge + (weak ? 1.5 : 1));
        if (s.gauge >= 100) s.burst = { stage: 1, until: Infinity };
      }
      break;
    }
  }
  if (hit) s.shotsHit++;
  s.events.push({ kind: 'fire', x, y, hit });
}

/** 지금 단계의 버스트를 쓸 수 있는 자리 번호들 */
export const burstSlots = (s: CoverState) =>
  s.burst.stage === 0 ? [] : s.party.flatMap((h, i) => (h && h.hp > 0 && COVER_BURSTS[h.def.id]?.some((b) => b.stage === s.burst.stage) ? [i] : []));

function useBurst(s: CoverState, slot: number) {
  const stage = s.burst.stage;
  const hero = s.party[slot];
  if (!stage || !hero || !burstSlots(s).includes(slot)) return;
  const sk = COVER_BURSTS[hero.def.id].find((b) => b.stage === stage)!;
  s.events.push({ kind: 'burst', slot, stage });
  if (sk.effect === 'focus') {
    s.ammo = MAX_AMMO;
    s.needReload = false;
    s.focusUntil = s.t + 12;
  } else if (sk.effect === 'guard') {
    s.wall = Math.min(s.maxWall, s.wall + s.maxWall * 0.6);
    s.guardUntil = s.t + 10;
  } else {
    s.shots = [];
    for (const f of s.foes.filter(alive)) {
      const b = foeBox(s, f);
      damage(s, f, hero.atk * 14, !!f.charge, b.x, b.y - b.h * 0.56);
    }
  }
  if (stage < 3) s.burst = { stage: (stage + 1) as BurstStage, until: s.t + BURST_WINDOW };
  else {
    s.burst = { stage: 0, until: 0 };
    s.gauge = 0;
    s.fullUntil = s.t + FULL_BURST;
    s.ammo = MAX_AMMO;
    s.needReload = false;
    s.events.push({ kind: 'full' });
  }
}

function setStance(s: CoverState, v: CoverState['stance']) {
  if (s.stance === v) return;
  s.stance = v;
  s.stanceAt = s.t;
}

export function stepCover(s: CoverState, dt: number, input: CoverInput) {
  if (s.status !== 'playing') return;
  s.t += dt;
  s.aim.x = Math.max(6, Math.min(CW - 6, input.x));
  s.aim.y = Math.max(s.h * 0.12, Math.min(s.h * 0.68, input.y));
  if (input.burst !== null) useBurst(s, input.burst);
  if (s.burst.stage > 1 && s.t > s.burst.until) {
    s.burst = { stage: 0, until: 0 }; // 이어 누르지 못하면 연쇄가 끊기고 게이지 절반만 남음
    s.gauge = 50;
  }

  // 자세: 누르면 일어나 사격, 떼거나 다 쏘면 숨어서 장전
  if (s.ammo <= 0) s.needReload = true;
  if (input.hold && !s.needReload) {
    if (s.stance === 'cover' || s.stance === 'reload') setStance(s, 'raise');
    if (s.stance === 'raise' && s.t - s.stanceAt >= RAISE) {
      setStance(s, 'fire');
      s.nextShot = s.t;
    }
    if (s.stance === 'fire' && s.t >= s.nextShot) {
      fire(s);
      s.nextShot = s.t + FIRE_GAP * (s.t < s.focusUntil ? 0.7 : 1);
    }
  } else if (s.ammo < MAX_AMMO) {
    if (s.stance !== 'reload') {
      setStance(s, 'reload');
      s.reloadEnd = s.t + RELOAD;
      s.events.push({ kind: 'reload' });
    } else if (s.t >= s.reloadEnd) {
      s.ammo = MAX_AMMO;
      s.needReload = false;
      setStance(s, 'cover');
    }
  } else setStance(s, 'cover');

  // 적 등장
  while (s.queue.length && s.queue[0].at <= s.t) {
    const q = s.queue.shift()!;
    const hp = FOES[q.kind].hp;
    s.foes.push({ id: s.nextId++, kind: q.kind, x: q.x, z: 1, hp, maxHp: hp, t: 0, nextAt: s.t + 1, hitAt: -9, attackAt: -9, deadAt: null, charge: null, stunUntil: 0, attacks: 0 });
  }
  for (const f of s.foes) {
    if (!alive(f)) continue;
    f.t += dt;
    if (f.stunUntil > s.t) continue;
    const st = FOES[f.kind];
    if (f.z > st.stop) {
      f.z = Math.max(st.stop, f.z - st.speed * dt);
      if (f.kind !== 'boss') {
        f.nextAt = Math.max(f.nextAt, s.t + 0.5);
        continue;
      } // 보스는 걸어오면서도 공격
    }
    if (f.charge) {
      if (s.t >= f.charge.until) {
        f.charge = null;
        f.attackAt = s.t;
        f.nextAt = s.t + st.every;
        hurt(s, 45, true);
      }
      continue;
    }
    if (s.t < f.nextAt) continue;
    f.nextAt = s.t + st.every;
    f.attackAt = s.t;
    if (f.kind === 'boss' && ++f.attacks % 3 === 0) {
      f.charge = { from: s.t, until: s.t + 4, dmg: 0 };
      s.events.push({ kind: 'warn' });
    } else if (f.kind === 'boss' || f.kind === 'archer') {
      const b = foeBox(s, f);
      const big = f.kind === 'boss';
      for (const k of big ? [-1, 1] : [0])
        s.shots.push({ id: s.nextId++, x: CW / 2 + k * 30, z: 1, big, dmg: st.dmg, hp: big ? 3 : 1, x0: b.x + k * b.w * 0.34, y0: b.y - b.h * 0.6, s0: b.s });
    } else hurt(s, st.dmg);
  }
  for (const b of s.shots) b.z -= dt / (b.big ? 2.2 : 1.7);
  const landed = s.shots.filter((b) => b.z <= 0);
  s.shots = s.shots.filter((b) => b.z > 0);
  for (const b of landed) hurt(s, b.dmg);

  s.foes = s.foes.filter((f) => f.deadAt === null || s.t - f.deadAt < 0.6);
  s.pops = s.pops.filter((p) => s.t - p.t < 0.8);
  if ((s.status as string) === 'playing' && !s.queue.length && !s.foes.some(alive)) {
    if (s.wave >= WAVES.length - 1) {
      s.status = 'won';
      s.events.push({ kind: 'won' });
    } else {
      // 물결 사이에 숨 고르기
      for (const h of s.party) if (h && h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.15);
      nextWave(s, 1.6);
    }
  }
}

/** 자동 조작: 조준선을 사람처럼 일정한 빠르기로 옮기고, 못 끊을 강공격은 숨어서 막음 */
export function autoCover(s: CoverState, dt: number): CoverInput {
  const burst = burstSlots(s)[0] ?? null;
  const foes = s.foes.filter(alive);
  const near = s.shots.find((b) => b.z < 0.7);
  const boss = foes.find((f) => f.charge);
  let to: { x: number; y: number } | null = null;
  if (boss) to = coreOf(foeBox(s, boss));
  else if (near) to = shotPos(s, near);
  else if (foes.length) {
    const f = foes.reduce((a, b) => (a.z <= b.z ? a : b));
    const b = foeBox(s, f);
    to = FOES[f.kind].core ? coreOf(b) : { x: b.x, y: b.y - b.h * 0.72 };
  }
  if (!to) return { hold: false, x: s.aim.x, y: s.aim.y, burst };
  const dx = to.x - s.aim.x, dy = to.y - s.aim.y, d = Math.hypot(dx, dy), k = d ? Math.min(1, (620 * dt) / d) : 0;
  const hide = !!boss?.charge && boss.charge.until - s.t < 0.45;
  return { hold: !hide, x: s.aim.x + dx * k, y: s.aim.y + dy * k, burst };
}
