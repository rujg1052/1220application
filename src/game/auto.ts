// 자동전투: 지금 전투 상태를 보고 조이스틱·스킬 입력을 만들어 줌 (순수 함수, 엔진 규칙은 그대로)
//   - 길찾기: 칸 단위 너비 우선 탐색(BFS)으로 벽을 돌아 가장 가까운(걸어서) 적에게
//     (예전 시험용 봇은 적 쪽으로 직선으로만 가서 4-2 같은 굽은 길에서 벽에 붙어 멈췄음)
//   - 보스의 붉은 원 안에 있으면 원 밖으로 피함
//   - 원거리 캐릭터는 너무 붙은 적에게서 조금 물러남
//   - 스킬은 맞힐 적이 있을 때(회복은 체력이 줄었을 때) 씀
//   - 일부러 사람보다 조금 둔하게: 붉은 원은 0.45초 늦게 알아채고, 부채꼴·돌진 예고는 안 피함,
//     스킬은 준비되고 1초 뒤에 씀 (직접 조작하면 더 잘할 수 있게)
//   - 동료(리더가 아닌 파티원)는 리더 근처 적을 노리고, 적이 없으면 리더를 따라감
import { BattleState, Input, step } from './engine';

const REACT = 0.45; // 원 예고를 알아채는 데 걸리는 시간
const SKILL_LAG = 1.0;

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
] as const;

type Cell = { x: number; y: number };

function tileOf(p: { x: number; y: number }): Cell {
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/** 플레이어 칸에서 모든 칸까지 걸음 수와 바로 앞 칸 */
function bfs(s: BattleState, from: Cell): { dist: Int32Array; prev: Int32Array } {
  const n = s.cols * s.rows;
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const q = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const start = from.y * s.cols + from.x;
  dist[start] = 0;
  q[tail++] = start;
  while (head < tail) {
    const cur = q[head++];
    const cx = cur % s.cols;
    const cy = (cur - cx) / s.cols;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= s.cols || ny >= s.rows || s.walls[ny][nx]) continue;
      const k = ny * s.cols + nx;
      if (dist[k] >= 0) continue;
      dist[k] = dist[cur] + 1;
      prev[k] = cur;
      q[tail++] = k;
    }
  }
  return { dist, prev };
}

/** 직선으로 가도 벽에 안 걸리는지 (몸 두께를 생각해 조금씩 확인) */
function clearLine(s: BattleState, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.ceil(d / 0.2);
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const y = a.y + ((b.y - a.y) * i) / n;
    for (const [ox, oy] of [[0.34, 0.34], [-0.34, 0.34], [0.34, -0.34], [-0.34, -0.34]]) {
      const tx = Math.floor(x + ox);
      const ty = Math.floor(y + oy);
      if (tx < 0 || ty < 0 || tx >= s.cols || ty >= s.rows || s.walls[ty][tx]) return false;
    }
  }
  return true;
}

function walkable(s: BattleState, x: number, y: number) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < s.cols && ty < s.rows && !s.walls[ty][tx];
}

export function autoInput(s: BattleState, idx: number = s.leader): Input {
  const p = s.party[idx];
  const hero = p.def;
  const out: Input = { dx: 0, dy: 0, attack: false, skill: false };
  if (!p || p.down) return out;
  const lead = s.party[s.leader];
  const isAlly = idx !== s.leader;
  let live = s.monsters.filter((m) => m.hp > 0);
  // 동료: 리더 6칸 안의 적만 노림, 없으면 리더 곁으로
  if (isAlly) {
    live = live.filter((m) => Math.hypot(m.x - lead.x, m.y - lead.y) < 6 || Math.hypot(m.x - p.x, m.y - p.y) < hero.range + 0.5);
    if (!live.length) {
      const d = Math.hypot(lead.x - p.x, lead.y - p.y);
      if (d > 1.6) return { ...pathTo(s, p, lead), attack: false, skill: false };
      return out;
    }
  }
  if (!live.length) return out;

  // 1) 보스 예고 원 피하기 (조금 늦게 알아챔)
  const warn = s.effects.find((e) => e.kind === 'warn' && s.t - e.born >= REACT && Math.hypot(p.x - e.x, p.y - e.y) < e.r + 0.45);
  if (warn && s.t >= p.shieldUntil) {
    let best: [number, number] | null = null;
    let bestScore = -Infinity;
    for (let a = 0; a < 16; a++) {
      const ux = Math.cos((a / 16) * Math.PI * 2);
      const uy = Math.sin((a / 16) * Math.PI * 2);
      // 0.9칸 앞이 걸을 수 있어야 함
      if (!walkable(s, p.x + ux * 0.9, p.y + uy * 0.9)) continue;
      const score = Math.hypot(p.x + ux - warn.x, p.y + uy - warn.y);
      if (score > bestScore) {
        bestScore = score;
        best = [ux, uy];
      }
    }
    if (best) {
      out.dx = best[0];
      out.dy = best[1];
      return out;
    }
  }

  // 2) 걸어서 가장 가까운 적
  const from = tileOf(p);
  const { dist, prev } = bfs(s, from);
  let target = live[0];
  let targetSteps = Infinity;
  for (const m of live) {
    const t = tileOf(m);
    const k = t.y * s.cols + t.x;
    const steps = dist[k] >= 0 ? dist[k] : 9999 + Math.hypot(m.x - p.x, m.y - p.y);
    if (steps < targetSteps) {
      targetSteps = steps;
      target = m;
    }
  }
  const d = Math.hypot(target.x - p.x, target.y - p.y);

  // 3) 스킬 (준비되고 조금 뒤에)
  if (s.t >= p.skillReadyAt + SKILL_LAG) {
    const near = (r: number) => live.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) <= r).length;
    switch (hero.skill) {
      case 'spin': out.skill = near(1.8) >= 1; break;
      case 'nova': out.skill = near(3) >= 1; break;
      case 'volley': out.skill = near(6) >= 1; break;
      case 'shield': out.skill = near(1.6) >= 1 || !!warn; break;
      case 'dash': out.skill = d < 3 && clearLine(s, p, target); break;
      case 'freeze': out.skill = near(5) >= 2 || (near(4) >= 1 && live.length <= 2); break;
      case 'breath': out.skill = near(7) >= 1; break;
      case 'heal': out.skill = s.party.some((o) => !o.down && o.hp < o.maxHp * 0.6) || (near(2.5) >= 2 && p.hp < p.maxHp * 0.9); break;
    }
  }

  // 4) 사거리 안이면 멈춰서 자동 공격 (원거리는 너무 붙으면 물러남)
  const ranged = hero.range > 2;
  if (d <= hero.range * 0.85 && clearLine(s, p, target)) {
    if (ranged && d < 1.3) {
      const ux = (p.x - target.x) / Math.max(d, 0.01);
      const uy = (p.y - target.y) / Math.max(d, 0.01);
      if (walkable(s, p.x + ux * 0.8, p.y + uy * 0.8)) {
        out.dx = ux;
        out.dy = uy;
      }
    }
    // dash는 바라보는 방향으로 나가므로 적을 보게
    if (out.skill && hero.skill === 'dash' && d > 0) {
      out.dx = out.dx || (target.x - p.x) / d;
      out.dy = out.dy || (target.y - p.y) / d;
    }
    return out;
  }

  // 5) 길 따라가기
  const mv = pathTo(s, p, target);
  out.dx = mv.dx;
  out.dy = mv.dy;
  return out;
}

/** 칸 단위 길찾기로 target 쪽 이동 방향 (직선으로 보이는 가장 먼 길 칸으로) */
function pathTo(s: BattleState, p: { x: number; y: number }, target: { x: number; y: number }): { dx: number; dy: number } {
  const from = tileOf(p);
  const { dist, prev } = bfs(s, from);
  const goal = tileOf(target);
  let k = goal.y * s.cols + goal.x;
  const d = Math.hypot(target.x - p.x, target.y - p.y) || 1;
  if (dist[k] < 0) return { dx: (target.x - p.x) / d, dy: (target.y - p.y) / d };
  const path: Cell[] = [];
  while (k >= 0 && k !== from.y * s.cols + from.x) {
    const x = k % s.cols;
    path.push({ x, y: (k - x) / s.cols });
    k = prev[k];
  }
  path.reverse();
  let aim: { x: number; y: number } = path.length ? { x: path[0].x + 0.5, y: path[0].y + 0.5 } : target;
  for (let i = Math.min(path.length - 1, 8); i >= 0; i--) {
    const c = { x: path[i].x + 0.5, y: path[i].y + 0.5 };
    if (clearLine(s, p, c)) {
      aim = c;
      break;
    }
  }
  if (!path.length || clearLine(s, p, target)) aim = target;
  const ax = aim.x - p.x;
  const ay = aim.y - p.y;
  const al = Math.hypot(ax, ay);
  return al > 0.02 ? { dx: ax / al, dy: ay / al } : { dx: 0, dy: 0 };
}

/** 리더는 leaderInput(없으면 자동), 동료는 자동으로 한 번 진행 (시험·화면 공용) */
export function autoStep(s: BattleState, dt: number, leaderInput?: Input): void {
  const allies = s.party.map((_, i) => (i === s.leader ? undefined : autoInput(s, i)));
  step(s, dt, leaderInput ?? autoInput(s), allies);
}
