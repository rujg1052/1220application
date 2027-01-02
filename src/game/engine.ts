// 탑다운 전투 규칙. 화면과 분리된 순수 로직이라 step()만 반복 호출하면 됩니다.
// 좌표 단위는 타일(1 = 한 칸), 시간 단위는 초.
//
// 파티: 최대 3명. party[leader]를 조이스틱으로, 나머지는 auto.ts가 만든 입력으로 움직임.
//   리더가 쓰러지면 살아 있는 다음 동료가 리더가 되고, 모두 쓰러지면 패배.
// 손맛: 치명타(12%, 1.8배), 스킬·치명타 적중 시 멈칫(hitstop), 적 밀려남, 처치 시 튕겨 나감(화면 연출용 방향)
// 밸런스: 근접(사거리 2 미만)은 받는 피해 25% 감소 + 준 피해의 12% 흡혈
// 연계: 얼린 적에게 회전베기·용의 숨결 강화, 표식(연사)·화상(불꽃 고리) 같은 상태를 다른 캐릭터가 이어 받음
import type { CharacterDef } from './characters';
import type { StageDef } from './stages';

export type MonsterKind = 's' | 'b' | 'k' | 'a' | 'c' | 'm' | 'h' | 'K' | 'Q' | 'Z';

export const MONSTER_KINDS: MonsterKind[] = ['s', 'b', 'k', 'a', 'c', 'm', 'h', 'K', 'Q', 'Z'];

type MonsterStat = {
  name: string;
  hp: number;
  atk: number;
  speed: number;
  size: number;
  sprite: 's' | 'b' | 'k';
  boss?: boolean;
  tint?: number;
  /** 화면에 보여 줄 행동 설명 (도감·출격 화면용) */
  desc?: string;
};

export const MONSTER_STATS: Record<MonsterKind, MonsterStat> = {
  s: { name: '슬라임', hp: 40, atk: 6, speed: 1.2, size: 1, sprite: 's', desc: '다가와 몸통 박치기' },
  b: { name: '박쥐', hp: 26, atk: 5, speed: 2.2, size: 1, sprite: 'b', desc: '빠르게 날아와 물기' },
  k: { name: '해골기사', hp: 80, atk: 10, speed: 1.0, size: 1, sprite: 'k', desc: '느리지만 단단함' },
  // 행동이 다른 적 (그림은 임시로 기존 적에 색을 입힘)
  a: { name: '해골 궁수', hp: 50, atk: 8, speed: 1.1, size: 1, sprite: 'k', tint: 0x9fe39f, desc: '거리를 두고 화살을 쏨' },
  c: { name: '돌진 박쥐', hp: 44, atk: 9, speed: 1.6, size: 1.1, sprite: 'b', tint: 0xffa860, desc: '잠깐 멈췄다가 일직선으로 돌진' },
  m: { name: '큰 슬라임', hp: 70, atk: 8, speed: 0.9, size: 1.4, sprite: 's', tint: 0x7fc8ff, desc: '쓰러뜨리면 둘로 나뉨' },
  h: { name: '치유 박쥐', hp: 36, atk: 4, speed: 1.5, size: 1, sprite: 'b', tint: 0x9fffcf, desc: '뒤에서 주변 적을 치료함' },
  // 보스: 스테이지 배율을 덜 받음. 모두 붉은 원 내려찍기 + 고유 패턴, 체력 50% 아래에서 광폭화
  K: { name: '해골 왕', hp: 360, atk: 12, speed: 0.8, size: 1.7, sprite: 'k', boss: true, tint: 0xff9a9a, desc: '내려찍기 · 해골기사 소환 · 광폭화' },
  Q: { name: '재의 사제', hp: 420, atk: 13, speed: 0.9, size: 1.8, sprite: 'k', boss: true, tint: 0xb79cff, desc: '내려찍기 · 부채꼴 불길 · 광폭화' },
  Z: { name: '별을 삼킨 자', hp: 520, atk: 14, speed: 1.0, size: 2.0, sprite: 'k', boss: true, tint: 0xffe7a0, desc: '내려찍기 · 부채꼴 · 별똥 탄막 · 광폭화' },
};

/** 지나갈 수 없는 칸: # 벽, T 나무, R 바위, ~ 물, ^ 낭떠러지 */
export const BLOCKING = new Set(['#', 'T', 'R', 't', '~', '^']);

export type Monster = {
  id: number;
  kind: MonsterKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  size: number;
  touchReadyAt: number;
  frozenUntil: number;
  hitUntil: number;
  aggro: boolean;
  /** 표식(받는 피해 +25%), 화상(초당 피해) */
  markedUntil: number;
  burnUntil: number;
  burnTick: number;
  burnDmg: number;
  /** 밀려나는 속도 (초당 타일, 점점 줄어듦) */
  kbx: number;
  kby: number;
  /** 처치된 방향 (화면에서 튕겨 나가는 연출) */
  killDx?: number;
  killDy?: number;
  /** 소환된 졸개 */
  minion?: boolean;
  enraged?: boolean;
  /** 행동 시각들 */
  slamReadyAt?: number;
  slam?: { x: number; y: number; at: number };
  actAt?: number; // 궁수 사격, 치유, 돌진 준비
  mode?: 'wind' | 'dash';
  modeUntil?: number;
  dashX?: number;
  dashY?: number;
  dashHit?: boolean;
  summonAt?: number;
  fanAt?: number;
  fan?: { angle: number; at: number };
  burstAt?: number;
};

export type Effect = {
  id: number;
  x: number;
  y: number;
  r: number;
  color: string;
  until: number;
  /** 만든 시각 (자동전투 반응 속도 계산용) */
  born: number;
  // 'ring' 범위, 'hit' 타격 지점, 'line' 원거리 공격(x2,y2까지), 'warn' 보스 원 예고(until에 터짐),
  // 'cone' 부채꼴 예고(angle 방향, spread 폭), 'aim' 돌진 예고 선(x2,y2)
  kind: 'ring' | 'hit' | 'line' | 'warn' | 'cone' | 'aim';
  x2?: number;
  y2?: number;
  angle?: number;
  spread?: number;
  crit?: boolean;
};

/** 날아가는 투사체 (궁수 화살, 별똥 탄막) */
export type Shot = { id: number; x: number; y: number; vx: number; vy: number; dmg: number; until: number; color: string; r: number };

/** 화면에 띄울 숫자 */
export type Pop = { id: number; x: number; y: number; amount: number; kind: 'dmg' | 'crit' | 'hurt' | 'heal'; t: number };

export type Hero = {
  def: CharacterDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  faceX: number;
  faceY: number;
  attackReadyAt: number;
  skillReadyAt: number;
  skillCd: number;
  shieldUntil: number;
  tauntUntil: number;
  hitUntil: number;
  /** 맞은 횟수 (별 조건: 리더 피격 5회 이하) */
  hits: number;
  lastAttackAt: number;
  lastSkillAt: number;
  down: boolean;
  melee: boolean;
};
/** 예전 이름 (리더) */
export type Player = Hero;

export type BattleState = {
  t: number;
  stage: StageDef;
  walls: boolean[][];
  cols: number;
  rows: number;
  party: Hero[];
  leader: number;
  /** party[leader] (리더가 바뀌면 같이 바뀜) */
  player: Hero;
  /** 리더의 캐릭터 정보 */
  hero: CharacterDef;
  monsters: Monster[];
  effects: Effect[];
  shots: Shot[];
  pops: Pop[];
  status: 'playing' | 'won' | 'lost';
  nextId: number;
  /** 화면이 잠깐 멈춰야 할 시간(초). 화면 쪽이 읽고 0으로 돌림 */
  hitstop: number;
  /** 치명타용 난수 (재현 가능) */
  seed: number;
};

/** dx,dy: 이동 방향(조이스틱). 기본 공격은 사거리 안에 적이 있으면 항상 자동. 스킬은 skill=true일 때 */
export type Input = { dx: number; dy: number; attack: boolean; skill: boolean };

export const HIT_STAR_LIMIT = 5; // 별 조건: 리더 피격 이 횟수 이하
const BODY = 0.32;
const ATTACK_CD = 0.45;
const TOUCH_CD = 1.0;
const AGGRO_RANGE = 4.5;
const CRIT_RATE = 0.12;
const CRIT_MUL = 1.8;
const MELEE_GUARD = 0.75;
const MELEE_LEECH = 0.12;
const HEAL_PCT = 0.4;
const SLAM_WARN = 1.1;
const SLAM_GAP: Partial<Record<MonsterKind, number>> = { K: 5.5, Q: 4.2, Z: 3.6 };
const SLAM_R: Partial<Record<MonsterKind, number>> = { K: 1.6, Q: 2.0, Z: 2.2 };
const SLAM_MUL = 1.8;
const FAN_WARN = 0.9;
const FAN_R = 4.5;
const FAN_SPREAD = (70 * Math.PI) / 180;
const MIN_CLEAR = 3.2; // 서버 stage_finish의 'too fast'(3초)보다 조금 길게

function rand(s: BattleState): number {
  // mulberry32
  let t = (s.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeHero(def: CharacterDef, x: number, y: number): Hero {
  return {
    def,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    atk: def.atk,
    faceX: 0,
    faceY: -1,
    attackReadyAt: 0,
    skillReadyAt: def.skillCd / 2,
    skillCd: def.skillCd,
    shieldUntil: 0,
    tauntUntil: 0,
    hitUntil: 0,
    hits: 0,
    lastAttackAt: -1,
    lastSkillAt: -1,
    down: false,
    melee: def.range < 2,
  };
}

function makeMonster(s: BattleState, kind: MonsterKind, x: number, y: number, mulHp: number, mulAtk = mulHp): Monster {
  const st = MONSTER_STATS[kind];
  const hp = Math.max(1, Math.round(st.hp * mulHp));
  return {
    id: s.nextId++,
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    atk: Math.round(st.atk * mulAtk),
    speed: st.speed,
    size: st.size,
    touchReadyAt: 0,
    frozenUntil: 0,
    hitUntil: 0,
    aggro: false,
    markedUntil: 0,
    burnUntil: 0,
    burnTick: 0,
    burnDmg: 0,
    kbx: 0,
    kby: 0,
  };
}

/** 스테이지 적 배율: 스테이지마다 +20% (탑 등은 stage.mul로 직접) */
export function stageMul(stage: StageDef & { mul?: number }): number {
  return (stage.mul ?? 1 + (stage.id - 1) * 0.2) * (stage.hardMul ?? 1);
}

export function createBattle(heroes: CharacterDef | CharacterDef[], stage: StageDef & { mul?: number }): BattleState {
  const list = (Array.isArray(heroes) ? heroes : [heroes]).slice(0, 3);
  const rows = stage.map.length;
  const cols = stage.map[0].length;
  const walls: boolean[][] = [];
  let px = 1.5;
  let py = rows - 1.5;
  const spawns: { kind: MonsterKind; x: number; y: number }[] = [];
  for (let y = 0; y < rows; y++) {
    walls.push([]);
    for (let x = 0; x < cols; x++) {
      const ch = stage.map[y][x];
      walls[y].push(BLOCKING.has(ch));
      if (ch === 'P') {
        px = x + 0.5;
        py = y + 0.5;
      } else if (ch in MONSTER_STATS) spawns.push({ kind: ch as MonsterKind, x: x + 0.5, y: y + 0.5 });
    }
  }
  const s: BattleState = {
    t: 0,
    stage,
    walls,
    cols,
    rows,
    party: [],
    leader: 0,
    player: undefined as unknown as Hero,
    hero: list[0],
    monsters: [],
    effects: [],
    shots: [],
    pops: [],
    status: 'playing',
    nextId: 1,
    hitstop: 0,
    seed: stage.id * 7919 + list.length,
  };
  // 동료는 시작 위치 근처의 걸을 수 있는 칸에
  const spots = [[0, 0], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1]];
  const used = new Set<string>();
  for (const def of list) {
    let placed = false;
    for (const [dx, dy] of spots) {
      const x = px + dx;
      const y = py + dy;
      const key = `${x},${y}`;
      if (used.has(key) || blocked(s, x, y)) continue;
      used.add(key);
      s.party.push(makeHero(def, x, y));
      placed = true;
      break;
    }
    if (!placed) s.party.push(makeHero(def, px, py));
  }
  s.player = s.party[0];
  const mul = stageMul(stage);
  for (const sp of spawns) {
    const boss = MONSTER_STATS[sp.kind].boss;
    // 보스는 배율을 덜 받음. 파티 인원이 늘면 적 체력도 조금(1명당 +35%) 늘림
    const partyMul = 1 + 0.35 * (list.length - 1);
    const m = boss ? Math.max(1, mul * 0.55) : mul;
    s.monsters.push(makeMonster(s, sp.kind, sp.x, sp.y, m * partyMul, m));
  }
  return s;
}

function isWall(s: BattleState, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= s.cols || ty >= s.rows) return true;
  return s.walls[ty][tx];
}

function blocked(s: BattleState, x: number, y: number, body = BODY): boolean {
  return isWall(s, x - body, y - body) || isWall(s, x + body, y - body) || isWall(s, x - body, y + body) || isWall(s, x + body, y + body);
}

/** 축마다 따로 움직여 벽을 따라 미끄러지게 함 */
function moveWithCollision(s: BattleState, e: { x: number; y: number }, dx: number, dy: number) {
  if (dx !== 0 && !blocked(s, e.x + dx, e.y)) e.x += dx;
  if (dy !== 0 && !blocked(s, e.x, e.y + dy)) e.y += dy;
}

export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function addEffect(s: BattleState, e: Omit<Effect, 'id' | 'born'>) {
  s.effects.push({ ...e, id: s.nextId++, born: s.t });
}

function pop(s: BattleState, x: number, y: number, amount: number, kind: Pop['kind']) {
  s.pops.push({ id: s.nextId++, x, y, amount, kind, t: s.t });
}

export function aliveMonsters(s: BattleState): Monster[] {
  return s.monsters.filter((m) => m.hp > 0);
}
export function aliveHeroes(s: BattleState): Hero[] {
  return s.party.filter((h) => !h.down);
}

function nearestMonsters(s: BattleState, from: { x: number; y: number }, range: number, count: number): Monster[] {
  return aliveMonsters(s)
    .map((m) => ({ m, d: dist(m, from) }))
    .filter((o) => o.d <= range)
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((o) => o.m);
}

/** 적이 노리는 영웅: 도발 중인 영웅(6칸 안) 또는 가장 가까운 영웅 */
function targetOf(s: BattleState, m: Monster): Hero | undefined {
  const alive = aliveHeroes(s);
  const taunt = alive.find((h) => h.tauntUntil > s.t && dist(h, m) < 6);
  if (taunt) return taunt;
  let best: Hero | undefined;
  let bd = Infinity;
  for (const h of alive) {
    const d = dist(h, m);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best;
}

// ---------- 피해 ----------
type HitOpt = { skill?: boolean; mul?: number; kb?: number; noCrit?: boolean };

function hitMonster(s: BattleState, h: Hero, m: Monster, base: number, o: HitOpt = {}) {
  if (m.hp <= 0) return;
  let mul = o.mul ?? 1;
  // 연계
  const id = h.def.id;
  if (m.markedUntil > s.t) mul *= id === 'c03' && o.skill ? 1.5 * 1.25 : 1.25;
  if (m.frozenUntil > s.t && o.skill && (h.def.skill === 'spin' || h.def.skill === 'breath')) mul *= h.def.skill === 'spin' ? 2 : 1.5;
  if (m.burnUntil > s.t && o.skill && h.def.skill === 'dash') mul *= 2;
  const crit = !o.noCrit && rand(s) < CRIT_RATE;
  if (crit) mul *= CRIT_MUL;
  const amount = Math.max(1, Math.round(base * mul));
  m.hp = Math.max(0, m.hp - amount);
  m.hitUntil = s.t + 0.15;
  m.aggro = true;
  pop(s, m.x, m.y, amount, crit ? 'crit' : 'dmg');
  addEffect(s, { kind: 'hit', x: m.x, y: m.y, r: crit ? 0.5 : 0.35, color: crit ? '#ffd34d' : '#ffffff', until: s.t + 0.15, crit });
  if (o.skill || crit) s.hitstop = Math.max(s.hitstop, o.skill ? 0.07 : 0.045);
  // 밀려남 (보스는 안 밀림)
  const d = Math.max(0.01, dist(m, h));
  const ux = (m.x - h.x) / d;
  const uy = (m.y - h.y) / d;
  if (!MONSTER_STATS[m.kind].boss) {
    const k = (o.kb ?? (o.skill ? 5 : 2.2)) * (crit ? 1.4 : 1);
    m.kbx += ux * k;
    m.kby += uy * k;
  }
  if (h.melee && !h.down) heal(s, h, Math.round(amount * MELEE_LEECH), false);
  if (m.hp <= 0) onKill(s, m, ux, uy);
}

function onKill(s: BattleState, m: Monster, ux: number, uy: number) {
  m.killDx = ux;
  m.killDy = uy;
  if (m.kind === 'm') {
    // 큰 슬라임: 작은 슬라임 둘로
    for (const side of [-1, 1]) {
      const c = makeMonster(s, 's', m.x, m.y, 1);
      c.maxHp = c.hp = Math.max(1, Math.round(m.maxHp * 0.4));
      c.atk = Math.max(1, Math.round(m.atk * 0.7));
      c.aggro = true;
      c.kbx = -uy * side * 4;
      c.kby = ux * side * 4;
      s.monsters.push(c);
    }
  }
}

function heal(s: BattleState, h: Hero, amount: number, show = true) {
  if (amount <= 0 || h.down) return;
  const before = h.hp;
  h.hp = Math.min(h.maxHp, h.hp + amount);
  if (show && h.hp > before) pop(s, h.x, h.y, h.hp - before, 'heal');
}

function hurtHero(s: BattleState, h: Hero, raw: number) {
  if (h.down || s.t < h.shieldUntil) return;
  const amount = Math.max(1, Math.round(raw * (h.melee ? MELEE_GUARD : 1)));
  h.hp = Math.max(0, h.hp - amount);
  h.hitUntil = s.t + 0.25;
  h.hits += 1;
  pop(s, h.x, h.y, amount, 'hurt');
  if (h.hp <= 0) {
    h.down = true;
    if (s.party[s.leader] === h) {
      const next = s.party.findIndex((o) => !o.down);
      if (next >= 0) setLeader(s, next);
    }
  }
}

export function setLeader(s: BattleState, idx: number) {
  if (!s.party[idx] || s.party[idx].down) return;
  s.leader = idx;
  s.player = s.party[idx];
  s.hero = s.party[idx].def;
}

// ---------- 영웅 행동 ----------
function basicAttack(s: BattleState, h: Hero) {
  const [target] = nearestMonsters(s, h, h.def.range, 1);
  h.attackReadyAt = s.t + ATTACK_CD;
  if (!target) return;
  const d = dist(target, h);
  if (d > 0) {
    h.faceX = (target.x - h.x) / d;
    h.faceY = (target.y - h.y) / d;
  }
  h.lastAttackAt = s.t;
  if (h.def.range > 2) addEffect(s, { kind: 'line', x: h.x, y: h.y, x2: target.x, y2: target.y, r: 0.06, color: h.def.colors.accent, until: s.t + 0.12 });
  hitMonster(s, h, target, h.atk);
}

function useSkill(s: BattleState, h: Hero) {
  const atk = h.atk;
  h.skillReadyAt = s.t + h.skillCd;
  h.lastSkillAt = s.t;
  const ring = (r: number, color: string) => addEffect(s, { kind: 'ring', x: h.x, y: h.y, r, color, until: s.t + 0.35 });
  const around = (r: number) => aliveMonsters(s).filter((m) => dist(m, h) <= r);
  switch (h.def.skill) {
    case 'spin':
      ring(1.8, '#ffffff88');
      for (const m of around(1.8)) hitMonster(s, h, m, atk * 2, { skill: true });
      break;
    case 'volley':
      for (const m of nearestMonsters(s, h, 6, 3)) {
        addEffect(s, { kind: 'line', x: h.x, y: h.y, x2: m.x, y2: m.y, r: 0.07, color: '#c8f7a0', until: s.t + 0.2 });
        m.markedUntil = s.t + 4; // 표식: 받는 피해 +25%
        hitMonster(s, h, m, Math.round(atk * 1.5), { skill: true, kb: 2 });
      }
      break;
    case 'nova':
      ring(3, '#ff8a3d99');
      for (const m of around(3)) {
        m.burnUntil = s.t + 3;
        m.burnDmg = Math.max(1, Math.round(atk * 0.3));
        hitMonster(s, h, m, Math.round(atk * 2.5), { skill: true });
      }
      break;
    case 'shield':
      // 파티 전원 보호막 + 3초 도발 (적이 단을 노림)
      for (const o of aliveHeroes(s)) if (dist(o, h) <= 5 || o === h) o.shieldUntil = s.t + 3;
      h.tauntUntil = s.t + 3;
      ring(1.2, '#f1c40faa');
      for (const m of around(1.5)) hitMonster(s, h, m, atk, { skill: true, kb: 6 });
      break;
    case 'dash': {
      const hitIds = new Set<number>();
      for (let i = 0; i < 12; i++) {
        const bx = h.x;
        const by = h.y;
        moveWithCollision(s, h, h.faceX * 0.25, h.faceY * 0.25);
        if (bx === h.x && by === h.y) break;
        for (const m of aliveMonsters(s)) {
          if (!hitIds.has(m.id) && dist(m, h) <= 1) {
            hitIds.add(m.id);
            hitMonster(s, h, m, atk * 2, { skill: true });
          }
        }
      }
      ring(0.9, '#7fd6c2aa');
      break;
    }
    case 'freeze':
      for (const m of aliveMonsters(s)) {
        m.frozenUntil = s.t + 3;
        hitMonster(s, h, m, atk, { skill: true, kb: 0 });
      }
      ring(6, '#9fe3ff66');
      break;
    case 'breath':
      ring(8, '#e67e2266');
      for (const m of around(8)) hitMonster(s, h, m, atk * 3, { skill: true });
      break;
    case 'heal':
      // 파티 전원 최대 체력의 40% 회복 + 주변 적 피해
      for (const o of aliveHeroes(s)) heal(s, o, Math.round(o.maxHp * HEAL_PCT));
      ring(2.5, '#f1c40f88');
      for (const m of around(2.5)) hitMonster(s, h, m, atk * 2, { skill: true });
      break;
  }
}

// ---------- 적 행동 ----------
function shoot(s: BattleState, from: { x: number; y: number }, angle: number, speed: number, dmg: number, color: string, r = 0.18) {
  s.shots.push({ id: s.nextId++, x: from.x, y: from.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, dmg, until: s.t + 3, color, r });
}

function moveToward(s: BattleState, m: Monster, tx: number, ty: number, speed: number, dt: number, away = false) {
  const d = Math.hypot(tx - m.x, ty - m.y);
  if (d < 0.01) return;
  const k = ((away ? -1 : 1) * speed * dt) / d;
  moveWithCollision(s, m, (tx - m.x) * k, (ty - m.y) * k);
}

function monsterAct(s: BattleState, m: Monster, dt: number) {
  const st = MONSTER_STATS[m.kind];
  // 밀려남
  if (m.kbx || m.kby) {
    moveWithCollision(s, m, m.kbx * dt, m.kby * dt);
    const decay = Math.exp(-10 * dt);
    m.kbx *= decay;
    m.kby *= decay;
    if (Math.abs(m.kbx) + Math.abs(m.kby) < 0.05) m.kbx = m.kby = 0;
  }
  // 화상
  if (m.burnUntil > s.t && s.t >= m.burnTick) {
    m.burnTick = s.t + 0.5;
    m.hp = Math.max(0, m.hp - m.burnDmg);
    m.hitUntil = s.t + 0.08;
    pop(s, m.x, m.y, m.burnDmg, 'dmg');
    if (m.hp <= 0) return onKill(s, m, 0, -1);
  }
  if (s.t < m.frozenUntil) return;
  const h = targetOf(s, m);
  if (!h) return;
  const d = dist(m, h);
  if (d < AGGRO_RANGE) m.aggro = true;
  if (!m.aggro) return;
  // 광폭화: 체력 50% 아래
  if (st.boss && !m.enraged && m.hp < m.maxHp * 0.5) {
    m.enraged = true;
    m.speed *= 1.35;
    addEffect(s, { kind: 'ring', x: m.x, y: m.y, r: 2.5, color: '#ff3b30', until: s.t + 0.5 });
  }
  const rage = m.enraged ? 0.7 : 1;
  const speed = m.speed;

  switch (m.kind) {
    case 'a': {
      // 궁수: 2.5~5칸 거리를 유지하며 2.4초마다 화살
      if (d < 2.5) moveToward(s, m, h.x, h.y, speed, dt, true);
      else if (d > 5) moveToward(s, m, h.x, h.y, speed, dt);
      if (m.actAt === undefined) m.actAt = s.t + 1;
      if (s.t >= m.actAt && d < 7) {
        m.actAt = s.t + 2.4;
        shoot(s, m, Math.atan2(h.y - m.y, h.x - m.x), 5.5, m.atk, '#d6ffb0');
      }
      break;
    }
    case 'c': {
      // 돌진 박쥐: 4칸 안에 들어오면 0.7초 노려보고(선 예고), 0.55초 일직선 돌진
      if (m.mode === 'wind') {
        if (s.t >= m.modeUntil!) {
          m.mode = 'dash';
          m.modeUntil = s.t + 0.55;
          m.dashHit = false;
        }
      } else if (m.mode === 'dash') {
        moveWithCollision(s, m, m.dashX! * 8 * dt, m.dashY! * 8 * dt);
        for (const o of aliveHeroes(s)) {
          if (!m.dashHit && dist(o, m) < 0.8) {
            m.dashHit = true;
            hurtHero(s, o, m.atk * 1.5);
          }
        }
        if (s.t >= m.modeUntil!) {
          m.mode = undefined;
          m.actAt = s.t + 2.5;
        }
      } else {
        if (d < 4 && s.t >= (m.actAt ?? 0)) {
          m.mode = 'wind';
          m.modeUntil = s.t + 0.7;
          m.dashX = (h.x - m.x) / Math.max(d, 0.01);
          m.dashY = (h.y - m.y) / Math.max(d, 0.01);
          addEffect(s, { kind: 'aim', x: m.x, y: m.y, x2: m.x + m.dashX * 4.4, y2: m.y + m.dashY * 4.4, r: 0.4, color: '#ff8a3d', until: s.t + 0.7 });
        } else if (d > 0.75) moveToward(s, m, h.x, h.y, speed, dt);
      }
      break;
    }
    case 'h': {
      // 치유 박쥐: 영웅과 3칸 이상 떨어져서, 3.5초마다 주변(3칸) 적을 최대 체력 20% 회복
      if (d < 3) moveToward(s, m, h.x, h.y, speed, dt, true);
      else if (d > 5) moveToward(s, m, h.x, h.y, speed, dt);
      if (m.actAt === undefined) m.actAt = s.t + 2;
      if (s.t >= m.actAt) {
        m.actAt = s.t + 3.5;
        let healed = false;
        for (const o of aliveMonsters(s)) {
          if (o !== m && dist(o, m) <= 3 && o.hp < o.maxHp) {
            const a = Math.round(o.maxHp * 0.2);
            o.hp = Math.min(o.maxHp, o.hp + a);
            pop(s, o.x, o.y, a, 'heal');
            healed = true;
          }
        }
        if (healed) addEffect(s, { kind: 'ring', x: m.x, y: m.y, r: 3, color: '#7dffa8', until: s.t + 0.45 });
      }
      break;
    }
    default:
      if (d > 0.75 * m.size) moveToward(s, m, h.x, h.y, speed, dt);
  }

  // 보스 패턴
  if (st.boss) bossAct(s, m, h, rage);

  // 몸통 박치기 (돌진 중이 아닐 때)
  if (m.mode !== 'dash') {
    const reach = 0.85 * m.size;
    for (const o of aliveHeroes(s)) {
      if (dist(o, m) < reach && s.t >= m.touchReadyAt) {
        m.touchReadyAt = s.t + TOUCH_CD;
        hurtHero(s, o, m.atk);
        break;
      }
    }
  }
}

function bossAct(s: BattleState, m: Monster, h: Hero, rage: number) {
  // 1) 내려찍기: 노리는 영웅 발밑에 붉은 원 → SLAM_WARN초 뒤 터짐
  const gap = SLAM_GAP[m.kind]! * rage;
  const r = SLAM_R[m.kind]!;
  if (m.slam && s.t >= m.slam.at) {
    addEffect(s, { kind: 'ring', x: m.slam.x, y: m.slam.y, r, color: '#ff5a4a', until: s.t + 0.4 });
    for (const o of aliveHeroes(s)) if (dist(o, m.slam) <= r) hurtHero(s, o, m.atk * SLAM_MUL);
    m.slam = undefined;
  } else if (!m.slam && !m.fan) {
    if (m.slamReadyAt === undefined) m.slamReadyAt = s.t + 2;
    else if (s.t >= m.slamReadyAt) {
      m.slam = { x: h.x, y: h.y, at: s.t + SLAM_WARN };
      m.slamReadyAt = s.t + gap;
      addEffect(s, { kind: 'warn', x: h.x, y: h.y, r, color: '#ff3b30', until: s.t + SLAM_WARN });
    }
  }
  // 2) 해골 왕: 해골기사 둘 소환 (살아 있는 졸개 4 이하)
  if (m.kind === 'K') {
    if (m.summonAt === undefined) m.summonAt = s.t + 6;
    if (s.t >= m.summonAt) {
      m.summonAt = s.t + 11 * rage;
      const minions = aliveMonsters(s).filter((o) => o.minion).length;
      if (minions <= 2) {
        for (const side of [-1, 1]) {
          const x = m.x + side * 1.4;
          const y = m.y + 0.6;
          if (blocked(s, x, y)) continue;
          const c = makeMonster(s, 'k', x, y, 1);
          c.maxHp = c.hp = Math.round(m.maxHp * 0.08);
          c.atk = Math.round(m.atk * 0.6);
          c.minion = true;
          c.aggro = true;
          s.monsters.push(c);
        }
        addEffect(s, { kind: 'ring', x: m.x, y: m.y, r: 1.8, color: '#b0a8ff', until: s.t + 0.5 });
      }
    }
  }
  // 3) 재의 사제·별을 삼킨 자: 부채꼴 불길 (바라본 방향 70도, 4.5칸)
  if (m.kind === 'Q' || m.kind === 'Z') {
    if (m.fan && s.t >= m.fan.at) {
      addEffect(s, { kind: 'cone', x: m.x, y: m.y, r: FAN_R, angle: m.fan.angle, spread: FAN_SPREAD, color: '#ff7a3d', until: s.t + 0.3 });
      for (const o of aliveHeroes(s)) {
        const d = dist(o, m);
        let da = Math.atan2(o.y - m.y, o.x - m.x) - m.fan.angle;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (d <= FAN_R && Math.abs(da) <= FAN_SPREAD / 2) hurtHero(s, o, m.atk * 1.4);
      }
      m.fan = undefined;
    } else if (!m.fan && !m.slam) {
      if (m.fanAt === undefined) m.fanAt = s.t + 4;
      if (s.t >= m.fanAt && dist(m, h) < FAN_R + 1) {
        m.fanAt = s.t + 6 * rage;
        const angle = Math.atan2(h.y - m.y, h.x - m.x);
        m.fan = { angle, at: s.t + FAN_WARN };
        addEffect(s, { kind: 'cone', x: m.x, y: m.y, r: FAN_R, angle, spread: FAN_SPREAD, color: '#ff3b30', until: s.t + FAN_WARN });
      }
    }
  }
  // 4) 별을 삼킨 자: 별똥 탄막 (사방 10발)
  if (m.kind === 'Z') {
    if (m.burstAt === undefined) m.burstAt = s.t + 7;
    if (s.t >= m.burstAt) {
      m.burstAt = s.t + 7 * rage;
      const n = m.enraged ? 14 : 10;
      const off = rand(s) * Math.PI;
      for (let i = 0; i < n; i++) shoot(s, m, off + (i / n) * Math.PI * 2, 3.6, Math.round(m.atk * 0.8), '#fff0a0', 0.22);
    }
  }
}

function stepShots(s: BattleState, dt: number) {
  for (const sh of s.shots) {
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    if (isWall(s, sh.x, sh.y)) sh.until = 0;
    for (const o of aliveHeroes(s)) {
      if (sh.until > s.t && dist(o, sh) < BODY + sh.r) {
        hurtHero(s, o, sh.dmg);
        sh.until = 0;
      }
    }
  }
  s.shots = s.shots.filter((sh) => sh.until > s.t);
}

/**
 * 한 번 진행. input은 리더, allies[i]는 party[i]의 입력(리더 칸은 무시).
 * allies가 없으면 동료는 제자리에서 기본 공격만 함.
 */
export function step(s: BattleState, dt: number, input: Input, allies?: (Input | undefined)[]): void {
  if (s.status !== 'playing') return;
  s.t += dt;

  s.party.forEach((h, i) => {
    if (h.down) return;
    const inp = i === s.leader ? input : allies?.[i];
    if (inp) {
      const len = Math.hypot(inp.dx, inp.dy);
      if (len > 0) {
        h.faceX = inp.dx / len;
        h.faceY = inp.dy / len;
        moveWithCollision(s, h, h.faceX * h.def.speed * dt, h.faceY * h.def.speed * dt);
      }
    }
    if (s.t >= h.attackReadyAt) basicAttack(s, h);
    if (inp?.skill && s.t >= h.skillReadyAt) useSkill(s, h);
  });

  for (const m of s.monsters) if (m.hp > 0) monsterAct(s, m, dt);
  stepShots(s, dt);

  // 동료끼리도 겹치지 않게 (리더는 그대로, 동료가 비켜 줌)
  const team = aliveHeroes(s);
  for (let i = 0; i < team.length; i++) {
    for (let j = i + 1; j < team.length; j++) {
      const a = team[i];
      const b = team[j];
      const d = dist(a, b);
      const min = 0.8;
      if (d < min) {
        const ux = d > 0 ? (a.x - b.x) / d : 1;
        const uy = d > 0 ? (a.y - b.y) / d : 0;
        const push = Math.min(min - d, 3 * dt);
        const aLead = a === s.party[s.leader];
        const bLead = b === s.party[s.leader];
        moveWithCollision(s, a, aLead ? 0 : ux * push * (bLead ? 1 : 0.5), aLead ? 0 : uy * push * (bLead ? 1 : 0.5));
        moveWithCollision(s, b, bLead ? 0 : -ux * push * (aLead ? 1 : 0.5), bLead ? 0 : -uy * push * (aLead ? 1 : 0.5));
      }
    }
  }

  // 적끼리 겹치지 않게 살짝 밀어냄
  const live = aliveMonsters(s);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const d = dist(a, b);
      const min = 0.3 * (a.size + b.size);
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const ux = (a.x - b.x) / d;
        const uy = (a.y - b.y) / d;
        moveWithCollision(s, a, ux * push, uy * push);
        moveWithCollision(s, b, -ux * push, -uy * push);
      }
    }
  }

  s.effects = s.effects.filter((e) => e.until > s.t);
  s.pops = s.pops.filter((p) => p.t > s.t - 1);

  if (aliveHeroes(s).length === 0) s.status = 'lost';
  // 서버는 3초 안의 클리어를 거부하므로, 적을 다 잡아도 최소 MIN_CLEAR초까지는 전투가 이어짐
  else if (aliveMonsters(s).length === 0 && s.t >= MIN_CLEAR) s.status = 'won';
}
