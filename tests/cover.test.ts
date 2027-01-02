// 엄폐 사격전(시안) 규칙
import { CHARACTER_BY_ID } from '../src/game/characters';
import { autoCover, burstSlots, coreOf, createCover, CoverInput, foeBox, MAX_AMMO, project, stepCover } from '../src/game/cover';

const ru = CHARACTER_BY_ID.c01;
const DT = 1 / 60;
const idle: CoverInput = { hold: false, x: 195, y: 300, burst: null };
const fresh = (h = 844) => createCover([null, null, ru, null, null], h);
const run = (s: ReturnType<typeof fresh>, sec: number, f: (s: ReturnType<typeof fresh>) => CoverInput) => {
  for (let t = 0; t < sec && s.status === 'playing'; t += DT) stepCover(s, DT, f(s));
};

test('루 혼자 자동으로 한 판을 끝까지 깬다 (화면 비율이 달라도)', () => {
  for (const h of [640, 844, 900]) {
    const s = fresh(h);
    run(s, 240, (q) => autoCover(q, DT));
    console.log(h, s.status, s.t.toFixed(1), s.party[2]!.hp.toFixed(0), s.wall.toFixed(0), s.kills);
    expect(s.status).toBe('won');
    expect(s.t).toBeGreaterThan(40);
    expect(s.t).toBeLessThan(180);
  }
});
test('아무것도 안 하면 바리케이드가 부서지고 진다', () => {
  const s = fresh();
  run(s, 240, () => idle);
  expect(s.wall).toBe(0);
  expect(s.status).toBe('lost');
});
test('누르면 쏘고, 떼면 숨어서 장전한다', () => {
  const s = fresh();
  run(s, 1, () => ({ ...idle, hold: true }));
  expect(s.stance).toBe('fire');
  expect(s.ammo).toBeLessThan(MAX_AMMO);
  run(s, 0.1, () => idle);
  expect(s.stance).toBe('reload');
  run(s, 1.5, () => idle);
  expect(s.ammo).toBe(MAX_AMMO);
  expect(s.stance).toBe('cover');
});
test('다 쏘면 계속 눌러도 장전한 뒤 다시 쏜다', () => {
  const s = fresh();
  const seen = new Set<string>();
  run(s, 7, (q) => (seen.add(q.stance), { ...idle, hold: true }));
  expect(seen.has('reload')).toBe(true);
  expect(s.shotsFired).toBeGreaterThan(MAX_AMMO);
});
test('버스트는 1→2→3 순서로 이어지고 풀 버스트가 된다', () => {
  const s = fresh();
  run(s, 2, () => idle);
  expect(burstSlots(s)).toEqual([]);
  s.burst = { stage: 1, until: Infinity };
  expect(burstSlots(s)).toEqual([2]);
  stepCover(s, DT, { ...idle, burst: 0 }); // 빈 자리는 못 씀
  expect(s.burst.stage).toBe(1);
  for (const n of [2, 3]) {
    stepCover(s, DT, { ...idle, burst: 2 });
    expect(s.burst.stage).toBe(n);
  }
  stepCover(s, DT, { ...idle, burst: 2 });
  expect(s.burst.stage).toBe(0);
  expect(s.fullUntil).toBeGreaterThan(s.t);
});
test('버스트를 이어 누르지 않으면 연쇄가 끊긴다', () => {
  const s = fresh();
  s.burst = { stage: 2, until: 1 };
  run(s, 1.2, () => idle);
  expect(s.burst.stage).toBe(0);
  expect(s.gauge).toBe(50);
});
test('보스가 힘을 모을 때 코어를 쏘면 끊긴다', () => {
  const s = fresh();
  s.queue = [{ at: 0, kind: 'boss', x: 0 }];
  stepCover(s, DT, idle);
  const b = s.foes[0];
  b.charge = { from: s.t, until: s.t + 60, dmg: 0 };
  run(s, 8, (q) => ({ hold: true, burst: null, ...(({ x, y }) => ({ x, y }))(coreOf(foeBox(q, q.foes[0]))) }));
  expect(b.stunUntil).toBeGreaterThan(0);
});
test('가까이 올수록 크고 아래에 보인다', () => {
  const a = project(844, 0, 1), b = project(844, 0, 0);
  expect(b.y).toBeGreaterThan(a.y);
  expect(b.s).toBeGreaterThan(a.s);
});
