// 자동전투: 모든 스테이지에서 길을 잃지 않는지 (예전 봇은 4-2에서 벽에 붙어 멈췄음)
import { createBattle, step } from '../src/game/engine';
import { autoInput } from '../src/game/auto';
import { CHARACTERS } from '../src/game/characters';
import { STAGES } from '../src/game/stages';

function auto(heroId: string, stageId: number, mul: number) {
  const h = CHARACTERS.find((c) => c.id === heroId)!;
  const s = createBattle({ ...h, hp: Math.round(h.hp * mul), atk: Math.round(h.atk * mul) }, STAGES[stageId - 1]);
  while (s.status === 'playing' && s.t < 240) step(s, 1 / 30, autoInput(s));
  return s;
}

test.each(['c01', 'c02', 'c04', 'c07'])('%s 자동전투: 충분히 키우면 1~20 스테이지를 모두 깸 (시간 초과 없음)', (id) => {
  const res = STAGES.map((st) => auto(id, st.id, 1 + st.id * 0.25).status);
  expect(res.filter((r) => r !== 'won')).toEqual([]);
});

test('자동전투는 보스의 붉은 원을 피함', () => {
  const arena = { id: 99, chapter: 9, name: 'test', map: ['###########', '#.........#', '#....K....#', '#.........#', '#....P....#', '#.........#', '#.........#', '###########'] };
  const h = CHARACTERS.find((c) => c.id === 'c04')!;
  const s = createBattle({ ...h, hp: 99999, atk: 0, skill: 'spin' }, arena);
  let warns = 0;
  let hitsInside = 0;
  let seen = new Set<number>();
  while (s.t < 30) {
    const before = s.player.hp;
    const w = s.effects.find((e) => e.kind === 'warn');
    if (w && !seen.has(w.id)) { seen.add(w.id); warns++; }
    step(s, 1 / 30, autoInput(s));
    const boom = s.effects.find((e) => e.kind === 'ring' && e.color === '#ff5a4a' && Math.abs(e.until - 0.4 - s.t) < 0.001);
    if (boom && before - s.player.hp > s.monsters[0].atk * 1.5) hitsInside++;
  }
  expect(warns).toBeGreaterThanOrEqual(4);
  expect(hitsInside).toBeLessThanOrEqual(1);
});
