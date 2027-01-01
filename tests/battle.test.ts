// 전투 규칙: 파티, 손맛, 새 적 행동, 보스 패턴
import { createBattle, step, aliveMonsters, Input } from '../src/game/engine';
import { autoStep } from '../src/game/auto';
import { CHARACTER_BY_ID } from '../src/game/characters';
import { STAGES } from '../src/game/stages';

const idle: Input = { dx: 0, dy: 0, attack: false, skill: false };
const arena = (rows: string[]) => ({ id: 99, chapter: 9, name: 'test', map: ['#############', ...rows.map((r) => '#' + r.padEnd(11, '.') + '#'), '#############'] });
const tank = (id = 'c04', atk = 0) => ({ ...CHARACTER_BY_ID[id], hp: 99999, atk });

test('파티 3명이 나가고, 리더가 쓰러지면 다음 동료가 리더가 됨', () => {
  const s = createBattle([CHARACTER_BY_ID.c01, CHARACTER_BY_ID.c02, CHARACTER_BY_ID.c03], STAGES[0]);
  expect(s.party).toHaveLength(3);
  expect(s.player).toBe(s.party[0]);
  s.party[0].hp = 1;
  const m = s.monsters[0];
  m.x = s.party[0].x; m.y = s.party[0].y; m.aggro = true;
  for (let i = 0; i < 30 && !s.party[0].down; i++) step(s, 1 / 30, idle);
  expect(s.party[0].down).toBe(true);
  expect(s.leader).toBe(1);
  expect(s.player).toBe(s.party[1]);
});

test('치명타·밀려남·흡혈: 근접은 때리면 체력이 참', () => {
  const s = createBattle({ ...CHARACTER_BY_ID.c01, hp: 1000 }, arena(['.....P.....', '...........', '.....s.....']));
  s.player.hp = 500;
  const m = s.monsters[0];
  m.maxHp = m.hp = 99999;
  m.y = s.player.y + 1;
  let crit = false, pushed = false;
  for (let i = 0; i < 300; i++) {
    const y0 = m.y;
    step(s, 1 / 30, idle);
    if (s.pops.some((p) => p.kind === 'crit')) crit = true;
    if (m.y > y0 + 0.01) pushed = true;
    m.y = s.player.y + 1; // 사거리 안에 붙잡아 둠
  }
  expect(crit).toBe(true);
  expect(pushed).toBe(true);
  expect(s.player.hp).toBeGreaterThan(500);
});

test('큰 슬라임은 쓰러지면 둘로 나뉨', () => {
  const s = createBattle({ ...tank('c07', 9999) }, arena(['.....P.....', '.....m.....']));
  for (let i = 0; i < 20; i++) step(s, 1 / 30, idle);
  expect(s.monsters.filter((m) => m.kind === 's')).toHaveLength(2);
});

test('궁수는 거리를 두고 화살을 쏨', () => {
  const s = createBattle(tank(), arena(['P..........', '...........', '....a......']));
  let shot = false;
  for (let i = 0; i < 150; i++) { step(s, 1 / 30, idle); if (s.shots.length) shot = true; }
  expect(shot).toBe(true);
  expect(s.party[0].hits).toBeGreaterThan(0);
});

test('돌진 박쥐는 예고선을 그은 뒤 돌진함', () => {
  const s = createBattle(tank(), arena(['P..........', '...........', '..c........']));
  let aim = false;
  for (let i = 0; i < 90; i++) { step(s, 1 / 30, idle); if (s.effects.some((e) => e.kind === 'aim')) aim = true; }
  expect(aim).toBe(true);
  expect(s.party[0].hits).toBeGreaterThan(0);
});

test('치유 박쥐는 다친 동료 적을 치료함', () => {
  const s = createBattle(tank(), arena(['P..........', '...........', '...........', '.......kh..']));
  const k = s.monsters.find((m) => m.kind === 'k')!;
  k.aggro = true;
  s.monsters.find((m) => m.kind === 'h')!.aggro = true;
  k.hp = 10;
  for (let i = 0; i < 150; i++) step(s, 1 / 30, idle);
  expect(k.hp).toBeGreaterThan(10);
});

test('보스 패턴: 해골 왕 소환, 재의 사제 부채꼴, 별을 삼킨 자 탄막, 체력 절반에서 광폭화', () => {
  const run = (boss: string) => {
    const s = createBattle(tank(), arena(['.....P.....', '...........', '.....' + boss + '.....']));
    const b = s.monsters[0];
    const seen = new Set<string>();
    for (let i = 0; i < 30 * 16; i++) {
      step(s, 1 / 30, idle);
      if (aliveMonsters(s).some((m) => m.minion)) seen.add('summon');
      if (s.effects.some((e) => e.kind === 'cone')) seen.add('cone');
      if (s.shots.length >= 8) seen.add('burst');
      if (s.effects.some((e) => e.kind === 'warn')) seen.add('slam');
      if (i === 30 * 8) b.hp = Math.floor(b.maxHp * 0.4);
    }
    if (b.enraged) seen.add('rage');
    return seen;
  };
  expect([...run('K')].sort()).toEqual(expect.arrayContaining(['rage', 'slam', 'summon']));
  expect([...run('Q')].sort()).toEqual(expect.arrayContaining(['cone', 'rage', 'slam']));
  expect([...run('Z')].sort()).toEqual(expect.arrayContaining(['burst', 'cone', 'rage', 'slam']));
});

test('연계: 얼어붙은 적에게 회전베기는 2배', () => {
  const dmg = (frozen: boolean) => {
    const s = createBattle({ ...CHARACTER_BY_ID.c01, atk: 100 }, arena(['.....P.....', '.....k.....']));
    const m = s.monsters[0];
    m.maxHp = m.hp = 99999;
    m.y = s.player.y + 0.8;
    if (frozen) m.frozenUntil = 99;
    s.player.attackReadyAt = 99;
    s.player.skillReadyAt = 0;
    s.seed = 1;
    step(s, 1 / 30, { ...idle, skill: true });
    return 99999 - m.hp;
  };
  const a = dmg(false), b = dmg(true);
  expect(b / a).toBeGreaterThan(1.9);
});

test('파티 자동전투로 20 스테이지 모두 시간 초과 없음', () => {
  for (const st of STAGES) {
    const s = createBattle(['c01', 'c02', 'c08'].map((i) => ({ ...CHARACTER_BY_ID[i], hp: CHARACTER_BY_ID[i].hp * 6, atk: CHARACTER_BY_ID[i].atk * 6 })), st);
    while (s.status === 'playing' && s.t < 240) autoStep(s, 1 / 30);
    expect([st.id, s.status]).toEqual([st.id, 'won']);
  }
});

// ---------------- 별등의 탑 ----------------
import { towerReward, towerStage, towerMul } from '../src/game/tower';
import { readFileSync } from 'fs';
import { join } from 'path';

test('별등의 탑: 5층마다 보스 지도, 층마다 강해짐', () => {
  for (const f of [5, 10, 15, 20, 25, 100]) expect(towerStage(f).id % 5).toBe(0);
  for (const f of [1, 2, 3, 4, 6, 9, 11, 99]) expect(towerStage(f).id % 5).not.toBe(0);
  expect(towerMul(10)).toBeGreaterThan(towerMul(9));
  const a = createBattle(CHARACTER_BY_ID.c01, towerStage(1));
  const b = createBattle(CHARACTER_BY_ID.c01, towerStage(11));
  expect(b.monsters[0].maxHp).toBeGreaterThan(a.monsters[0].maxHp);
});

test('별등의 탑 보상 = supabase/v6.sql', () => {
  const sql = readFileSync(join(__dirname, '..', 'supabase', 'v6.sql'), 'utf8');
  expect(sql).toContain("'gems', 30 + case when p_floor % 5 = 0 then 70 else 0 end");
  expect(sql).toContain("'credits', 300 + 50 * p_floor");
  expect(sql).toContain("'exp_s', 2 + p_floor / 5");
  expect(towerReward(5)).toEqual({ gems: 100, credits: 550, items: { exp_s: 3 } });
  expect(towerReward(4)).toEqual({ gems: 30, credits: 500, items: { exp_s: 2 } });
});
