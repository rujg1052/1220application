// 탑다운 전투 규칙. 화면과 분리된 순수 로직이라 step()만 반복 호출하면 됩니다.
// 좌표 단위는 타일(1 = 한 칸), 시간 단위는 초.
import type { CharacterDef } from './characters';
import type { StageDef } from './stages';

export type MonsterKind = 's' | 'b' | 'k' | 'K';

export const MONSTER_KINDS: MonsterKind[] = ['s', 'b', 'k', 'K'];

export const MONSTER_STATS: Record<
  MonsterKind,
  { name: string; hp: number; atk: number; speed: number; size: number; sprite: 's' | 'b' | 'k' }
> = {
  s: { name: '슬라임', hp: 40, atk: 6, speed: 1.2, size: 1, sprite: 's' },
  b: { name: '박쥐', hp: 26, atk: 5, speed: 2.2, size: 1, sprite: 'b' },
  k: { name: '해골기사', hp: 80, atk: 10, speed: 1.0, size: 1, sprite: 'k' },
  K: { name: '해골 왕', hp: 360, atk: 12, speed: 0.8, size: 1.7, sprite: 'k' }, // 보스: 스테이지 배율 없음
};

/** 지나갈 수 없는 칸: # 벽, T 나무, R 바위 */
export const BLOCKING = new Set(['#', 'T', 'R']);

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
};

export type Effect = {
  id: number;
  x: number;
  y: number;
  r: number;
  color: string;
  until: number;
  // 'ring' 범위 표시, 'hit' 타격 지점, 'line' 원거리 공격(x2,y2까지)
  kind: 'ring' | 'hit' | 'line';
  x2?: number;
  y2?: number;
};

export type Player = {
  /** 자동 이동: 다음에 갈 칸 중심 (길찾기 결과) */
  path?: { x: number; y: number }[];
  pathAt?: number;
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
 * auto: 켜면 조이스틱을 놓고 있을 때 가까운 적에게 알아서 다가가고, 스킬도 알아서 씀.
 */
export type Input = { dx: number; dy: number; attack: boolean; skill: boolean; auto: boolean };

const BODY = 0.32; // 몸 반지름(타일)
const ATTACK_CD = 0.45;
const TOUCH_CD = 1.0;
const AGGRO_RANGE = 4.5;
const MIN_CLEAR = 3.2; // supabase/v2.sql stage_finish의 'too fast'(3초)보다 조금 길게 // 이 거리 안에 들어오거나 맞으면 쫓아옴

export function createBattle(hero: CharacterDef, stage: StageDef): BattleState {
  const rows = stage.map.length;
  const cols = stage.map[0].length;
  const walls: boolean[][] = [];
  const monsters: Monster[] = [];
  let px = 1.5;
  let py = rows - 1.5;
  let nextId = 1;
  const mul = 1 + (stage.id - 1) * 0.2;

  for (let y = 0; y < rows; y++) {
    walls.push([]);
    for (let x = 0; x < cols; x++) {
      const ch = stage.map[y][x];
      walls[y].push(BLOCKING.has(ch));
      if (ch === 'P') {
        px = x + 0.5;
        py = y + 0.5;
      } else if (ch === 's' || ch === 'b' || ch === 'k' || ch === 'K') {
        const st = MONSTER_STATS[ch];
        const m = ch === 'K' ? Math.max(1, mul * 0.55) : mul; // 보스는 배율을 덜 받음
        const hp = Math.round(st.hp * m);
        monsters.push({
          id: nextId++,
          kind: ch,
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

// ---------------- 자동 전투 ----------------

/** 칸 단위 길찾기(BFS): 플레이어 칸 → 목표 칸까지 지나갈 칸 중심 목록 */
function findPath(s: BattleState, to: { x: number; y: number }): { x: number; y: number }[] {
  const sx = Math.floor(s.player.x);
  const sy = Math.floor(s.player.y);
  const gx = Math.floor(to.x);
  const gy = Math.floor(to.y);
  const key = (x: number, y: number) => y * s.cols + x;
  const prev = new Map<number, number>([[key(sx, sy), -1]]);
  const queue: [number, number][] = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    if (x === gx && y === gy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= s.cols || ny >= s.rows || s.walls[ny][nx]) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, key(x, y));
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(key(gx, gy))) return [];
  const out: { x: number; y: number }[] = [];
  let k = key(gx, gy);
  while (k !== key(sx, sy) && k !== -1) {
    out.unshift({ x: (k % s.cols) + 0.5, y: Math.floor(k / s.cols) + 0.5 });
    k = prev.get(k) ?? -1;
  }
  return out;
}

/** 자동 이동 방향 (없으면 0,0) */
function autoMove(s: BattleState): { dx: number; dy: number } {
  const p = s.player;
  const [target] = nearest(s, 99, 1);
  if (!target) return { dx: 0, dy: 0 };
  const d = dist(target, p);
  // 근접은 붙고, 원거리는 사거리 안쪽 적당한 거리에서 멈춤
  const want = s.hero.range > 2 ? s.hero.range * 0.75 : Math.max(0.7, s.hero.range * 0.7);
  if (d <= want) {
    p.path = undefined;
    return { dx: 0, dy: 0 };
  }
  // 바로 보이는 곳은 직선, 아니면 0.4초마다 길을 다시 찾음
  if (!p.path || (p.pathAt ?? -1) + 0.4 < s.t) {
    p.path = findPath(s, target);
    p.pathAt = s.t;
  }
  while (p.path.length && dist(p.path[0], p) < 0.12) p.path.shift();
  const next = p.path.length > 1 ? p.path[0] : target;
  const len = dist(next, p);
  if (len < 0.01) return { dx: 0, dy: 0 };
  return { dx: (next.x - p.x) / len, dy: (next.y - p.y) / len };
}

/** 자동 스킬: 쓸 만한 때만 */
function autoSkillReady(s: BattleState): boolean {
  const p = s.player;
  const close = (r: number) => nearest(s, r, 1).length > 0;
  switch (s.hero.skill) {
    case 'heal':
      return p.hp < p.maxHp * 0.6 || close(2.3);
    case 'shield':
      return close(1.4);
    case 'spin':
      return close(1.6);
    case 'nova':
      return close(2.6);
    case 'volley':
      return close(5);
    case 'dash':
      return close(2.5);
    case 'freeze':
    case 'breath':
      return alive(s).some((m) => m.aggro) || close(5);
  }
}

export function step(s: BattleState, dt: number, input: Input): void {
  if (s.status !== 'playing') return;
  s.t += dt;
  const p = s.player;
  const hero = s.hero;

  // 플레이어 이동: 조이스틱이 우선, 놓고 있으면 AUTO일 때 알아서
  let mx = input.dx;
  let my = input.dy;
  if (mx === 0 && my === 0 && input.auto) ({ dx: mx, dy: my } = autoMove(s));
  else p.path = undefined;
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
  if (s.t >= p.skillReadyAt && (input.skill || (input.auto && autoSkillReady(s)))) useSkill(s);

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
