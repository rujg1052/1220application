// 탑다운 전투 규칙. 화면과 분리된 순수 로직이라 step()만 반복 호출하면 됩니다.
// 좌표 단위는 타일(1 = 한 칸), 시간 단위는 초.
import type { CharacterDef } from './characters';
import type { StageDef } from './stages';

export type MonsterKind = 's' | 'b' | 'k' | 'K' | 'Q' | 'Z';

export const MONSTER_KINDS: MonsterKind[] = ['s', 'b', 'k', 'K', 'Q', 'Z'];

export const MONSTER_STATS: Record<
  MonsterKind,
  { name: string; hp: number; atk: number; speed: number; size: number; sprite: 's' | 'b' | 'k'; boss?: boolean; tint?: number }
> = {
  s: { name: '슬라임', hp: 40, atk: 6, speed: 1.2, size: 1, sprite: 's' },
  b: { name: '박쥐', hp: 26, atk: 5, speed: 2.2, size: 1, sprite: 'b' },
  k: { name: '해골기사', hp: 80, atk: 10, speed: 1.0, size: 1, sprite: 'k' },
  // 보스(boss): 스테이지 배율을 덜 받고, 붉은 원으로 예고하는 내려찍기를 씀
  K: { name: '해골 왕', hp: 360, atk: 12, speed: 0.8, size: 1.7, sprite: 'k', boss: true, tint: 0xff9a9a },
  Q: { name: '재의 사제', hp: 420, atk: 13, speed: 0.9, size: 1.8, sprite: 'k', boss: true, tint: 0xb79cff },
  Z: { name: '별을 삼킨 자', hp: 520, atk: 14, speed: 1.0, size: 2.0, sprite: 'k', boss: true, tint: 0xffe7a0 },
};

/** 지나갈 수 없는 칸: # 벽, T 나무, R 바위 */
export const BLOCKING = new Set(['#', 'T', 'R', '~', '^']);

export type Monster = {
  id: number;
  kind: MonsterKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  touchReadyAt: number;
  frozenUntil: number;
  hitUntil: number;
  aggro: boolean; // 플레이어를 쫓는 중인지
  /** 보스 내려찍기: 다음에 쓸 시각, 예고 중인 자리 */
  slamReadyAt?: number;
  slam?: { x: number; y: number; at: number };
};

export type Effect = {
  id: number;
  x: number;
  y: number;
  r: number;
  color: string;
  until: number;
  // 'ring' 범위 표시, 'hit' 타격 지점, 'line' 원거리 공격(x2,y2까지), 'warn' 보스 공격 예고(until에 터짐)
  kind: 'ring' | 'hit' | 'line' | 'warn';
  x2?: number;
  y2?: number;
};

export type Player = {
  /** 자동 이동: 다음에 갈 칸 중심 (길찾기 결과) */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  faceX: number;
  faceY: number;
  attackReadyAt: number;
  skillReadyAt: number;
  shieldUntil: number;
  hitUntil: number;
};

export type BattleState = {
  t: number;
  hero: CharacterDef;
  stage: StageDef;
  walls: boolean[][];
  cols: number;
  rows: number;
  player: Player;
  monsters: Monster[];
  effects: Effect[];
  status: 'playing' | 'won' | 'lost';
  nextId: number;
};

/**
 * dx,dy: 조이스틱(직접 이동). 기본 공격은 사거리 안에 적이 있으면 항상 자동.
 * 스킬은 버튼으로 직접 씀.
 */
export type Input = { dx: number; dy: number; attack: boolean; skill: boolean };

const BODY = 0.32; // 몸 반지름(타일)
const ATTACK_CD = 0.45;
const TOUCH_CD = 1.0;
const AGGRO_RANGE = 4.5;
/** 보스 내려찍기: 예고 시간, 범위, 간격, 피해 배율 */
const SLAM_WARN = 1.1;
const SLAM_GAP = { K: 5.5, Q: 4.2, Z: 3.6 } as Partial<Record<MonsterKind, number>>;
const SLAM_R = { K: 1.6, Q: 2.0, Z: 2.2 } as Partial<Record<MonsterKind, number>>;
const SLAM_MUL = 1.8;
const MIN_CLEAR = 3.2; // supabase/v2.sql stage_finish의 'too fast'(3초)보다 조금 길게 // 이 거리 안에 들어오거나 맞으면 쫓아옴

export function createBattle(hero: CharacterDef, stage: StageDef): BattleState {
  const rows = stage.map.length;
  const cols = stage.map[0].length;
  const walls: boolean[][] = [];
  const monsters: Monster[] = [];
  let px = 1.5;
  let py = rows - 1.5;
  let nextId = 1;
  const mul = (1 + (stage.id - 1) * 0.2) * (stage.hardMul ?? 1);

  for (let y = 0; y < rows; y++) {
    walls.push([]);
    for (let x = 0; x < cols; x++) {
      const ch = stage.map[y][x];
      walls[y].push(BLOCKING.has(ch));
      if (ch === 'P') {
        px = x + 0.5;
        py = y + 0.5;
      } else if (ch in MONSTER_STATS) {
        const st = MONSTER_STATS[ch as MonsterKind];
        const m = st.boss ? Math.max(1, mul * 0.55) : mul; // 보스는 배율을 덜 받음
        const hp = Math.round(st.hp * m);
        monsters.push({
          id: nextId++,
          kind: ch as MonsterKind,
          x: x + 0.5,
          y: y + 0.5,
          hp,
          maxHp: hp,
          atk: Math.round(st.atk * m),
          speed: st.speed,
          touchReadyAt: 0,
          frozenUntil: 0,
          hitUntil: 0,
          aggro: false,
        });
      }
    }
  }

  return {
    t: 0,
    hero,
    stage,
    walls,
    cols,
    rows,
    player: {
      x: px,
      y: py,
      hp: hero.hp,
      maxHp: hero.hp,
      faceX: 0,
      faceY: -1,
      attackReadyAt: 0,
      skillReadyAt: hero.skillCd / 2, // 시작 직후엔 스킬 대기
      shieldUntil: 0,
      hitUntil: 0,
    },
    monsters,
    effects: [],
    status: 'playing',
    nextId,
  };
}

function isWall(s: BattleState, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= s.cols || ty >= s.rows) return true;
  return s.walls[ty][tx];
}

function blocked(s: BattleState, x: number, y: number): boolean {
  return (
    isWall(s, x - BODY, y - BODY) ||
    isWall(s, x + BODY, y - BODY) ||
    isWall(s, x - BODY, y + BODY) ||
    isWall(s, x + BODY, y + BODY)
  );
}

/** 축마다 따로 움직여 벽을 따라 미끄러지게 함 */
function moveWithCollision(s: BattleState, e: { x: number; y: number }, dx: number, dy: number) {
  if (dx !== 0 && !blocked(s, e.x + dx, e.y)) e.x += dx;
  if (dy !== 0 && !blocked(s, e.x, e.y + dy)) e.y += dy;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function addEffect(s: BattleState, e: Omit<Effect, 'id'>) {
  s.effects.push({ ...e, id: s.nextId++ });
}

function damage(s: BattleState, m: Monster, amount: number) {
  m.hp = Math.max(0, m.hp - amount);
  m.hitUntil = s.t + 0.15;
  m.aggro = true;
  addEffect(s, { kind: 'hit', x: m.x, y: m.y, r: 0.35, color: '#ffffff', until: s.t + 0.15 });
}

function alive(s: BattleState): Monster[] {
  return s.monsters.filter((m) => m.hp > 0);
}

function nearest(s: BattleState, range: number, count: number): Monster[] {
  return alive(s)
    .map((m) => ({ m, d: dist(m, s.player) }))
    .filter((o) => o.d <= range)
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((o) => o.m);
}

function basicAttack(s: BattleState) {
  const hero = s.hero;
  const p = s.player;
  const [target] = nearest(s, hero.range, 1);
  p.attackReadyAt = s.t + ATTACK_CD;
  if (!target) {
    // 허공 휘두르기 표시
    addEffect(s, {
      kind: 'hit', x: p.x + p.faceX * 0.7, y: p.y + p.faceY * 0.7, r: 0.3, color: '#ffffffaa', until: s.t + 0.1,
    });
    return;
  }
  if (hero.range > 2) {
    addEffect(s, { kind: 'line', x: p.x, y: p.y, x2: target.x, y2: target.y, r: 0.06, color: hero.colors.accent, until: s.t + 0.12 });
  }
  damage(s, target, hero.atk);
}

function useSkill(s: BattleState) {
  const hero = s.hero;
  const p = s.player;
  const atk = hero.atk;
  p.skillReadyAt = s.t + hero.skillCd;
  const ring = (r: number, color: string) =>
    addEffect(s, { kind: 'ring', x: p.x, y: p.y, r, color, until: s.t + 0.35 });

  switch (hero.skill) {
    case 'spin':
      ring(1.8, '#ffffff88');
      for (const m of alive(s)) if (dist(m, p) <= 1.8) damage(s, m, atk * 2);
      break;
    case 'volley':
      for (const m of nearest(s, 6, 3)) {
        addEffect(s, { kind: 'line', x: p.x, y: p.y, x2: m.x, y2: m.y, r: 0.07, color: '#c8f7a0', until: s.t + 0.2 });
        damage(s, m, Math.round(atk * 1.5));
      }
      break;
    case 'nova':
      ring(3, '#ff8a3d99');
      for (const m of alive(s)) if (dist(m, p) <= 3) damage(s, m, Math.round(atk * 2.5));
      break;
    case 'shield':
      p.shieldUntil = s.t + 3;
      ring(0.8, '#f1c40faa');
      break;
    case 'dash': {
      const hitIds = new Set<number>();
      for (let i = 0; i < 12; i++) {
        const bx = p.x;
        const by = p.y;
        moveWithCollision(s, p, p.faceX * 0.25, p.faceY * 0.25);
        if (bx === p.x && by === p.y) break;
        for (const m of alive(s)) {
          if (!hitIds.has(m.id) && dist(m, p) <= 1) {
            hitIds.add(m.id);
            damage(s, m, atk * 2);
          }
        }
      }
      ring(0.9, '#7fd6c2aa');
      break;
    }
    case 'freeze':
      for (const m of alive(s)) {
        m.frozenUntil = s.t + 3;
        damage(s, m, atk);
      }
      ring(6, '#9fe3ff66');
      break;
    case 'breath':
      ring(8, '#e67e2266');
      for (const m of alive(s)) damage(s, m, atk * 3);
      break;
    case 'heal':
      p.hp = p.maxHp;
      ring(2.5, '#f1c40f88');
      for (const m of alive(s)) if (dist(m, p) <= 2.5) damage(s, m, atk * 2);
      break;
  }
}

export function step(s: BattleState, dt: number, input: Input): void {
  if (s.status !== 'playing') return;
  s.t += dt;
  const p = s.player;
  const hero = s.hero;

  // 플레이어 이동: 조이스틱으로만
  const mx = input.dx;
  const my = input.dy;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    const nx = mx / len;
    const ny = my / len;
    p.faceX = nx;
    p.faceY = ny;
    moveWithCollision(s, p, nx * hero.speed * dt, ny * hero.speed * dt);
  }

  // 기본 공격: 사거리 안에 적이 있으면 자동 (버튼을 눌러도 됨)
  if (s.t >= p.attackReadyAt) {
    const [target] = nearest(s, hero.range, 1);
    if (target) {
      const d = dist(target, p);
      if (d > 0) {
        p.faceX = (target.x - p.x) / d;
        p.faceY = (target.y - p.y) / d;
      }
      basicAttack(s);
    } else if (input.attack) basicAttack(s);
  }
  if (s.t >= p.skillReadyAt && input.skill) useSkill(s);

  // 몬스터
  for (const m of s.monsters) {
    if (m.hp <= 0 || s.t < m.frozenUntil) continue;
    const d = dist(m, p);
    if (d < AGGRO_RANGE) m.aggro = true;
    if (m.aggro && d > 0.75 * MONSTER_STATS[m.kind].size) {
      const mx = ((p.x - m.x) / d) * m.speed * dt;
      const my = ((p.y - m.y) / d) * m.speed * dt;
      moveWithCollision(s, m, mx, my);
    }
    // 보스: 길잡이 발밑에 붉은 원으로 예고한 뒤 내려찍음 (원 밖으로 피하면 안 맞음)
    const gap = SLAM_GAP[m.kind];
    if (gap && m.aggro) {
      if (m.slam && s.t >= m.slam.at) {
        const r = SLAM_R[m.kind]!;
        addEffect(s, { kind: 'ring', x: m.slam.x, y: m.slam.y, r, color: '#ff5a4a', until: s.t + 0.4 });
        if (dist(p, m.slam) <= r && s.t >= p.shieldUntil) {
          p.hp = Math.max(0, p.hp - Math.round(m.atk * SLAM_MUL));
          p.hitUntil = s.t + 0.25;
        }
        m.slam = undefined;
      } else if (!m.slam && s.t >= (m.slamReadyAt ?? s.t)) {
        if (m.slamReadyAt === undefined) m.slamReadyAt = s.t + 2; // 처음 쫓기 시작하고 2초 뒤부터
        else {
          m.slam = { x: p.x, y: p.y, at: s.t + SLAM_WARN };
          m.slamReadyAt = s.t + gap;
          addEffect(s, { kind: 'warn', x: p.x, y: p.y, r: SLAM_R[m.kind]!, color: '#ff3b30', until: s.t + SLAM_WARN });
        }
      }
    }
    const reach = 0.85 * MONSTER_STATS[m.kind].size;
    if (d < reach && s.t >= m.touchReadyAt) {
      m.touchReadyAt = s.t + TOUCH_CD;
      if (s.t >= p.shieldUntil) {
        p.hp = Math.max(0, p.hp - m.atk);
        p.hitUntil = s.t + 0.2;
      }
    }
  }

  // 몬스터끼리 겹치지 않게 살짝 밀어냄
  const live = alive(s);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const d = dist(a, b);
      if (d > 0 && d < 0.6) {
        const push = (0.6 - d) / 2;
        const ux = (a.x - b.x) / d;
        const uy = (a.y - b.y) / d;
        moveWithCollision(s, a, ux * push, uy * push);
        moveWithCollision(s, b, -ux * push, -uy * push);
      }
    }
  }

  s.effects = s.effects.filter((e) => e.until > s.t);

  if (p.hp <= 0) s.status = 'lost';
  // 서버는 3초 안의 클리어를 거부하므로, 적을 다 잡아도 최소 MIN_CLEAR초까지는 전투가 이어짐
  else if (live.length === 0 && s.t >= MIN_CLEAR) s.status = 'won';
}
