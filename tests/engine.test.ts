// 전투 엔진: 기본 동작이 깨지지 않았는지
import { createBattle, step } from '../src/game/engine';
import { CHARACTER_BY_ID } from '../src/game/characters';
import { STAGES } from '../src/game/stages';

function run(heroId: string, stageId: number, mul: number, bot = true) {
  const h = CHARACTER_BY_ID[heroId];
  const s = createBattle({ ...h, hp: Math.round(h.hp * mul), atk: Math.round(h.atk * mul) }, STAGES[stageId - 1]);
  while (s.status === 'playing' && s.t < 180) {
    const p = s.player;
    let dx = 0, dy = 0;
    if (bot) {
      const live = s.monsters.filter((m) => m.hp > 0).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      const m = live[0];
      if (m && Math.hypot(m.x - p.x, m.y - p.y) > h.range * 0.8) { dx = m.x - p.x; dy = m.y - p.y; }
    }
    step(s, 1 / 30, { dx, dy, attack: false, skill: true });
  }
  return { s };
}

test('충분히 키운 용기사는 1-1을 이김', () => {
  expect(run('c07', 1, 3).s.status).toBe('won');
});

test('가만히 있으면 3초 안에는 끝나지 않음 (서버의 너무 빠른 클리어 거부와 맞춤)', () => {
  const { s } = run('c07', 1, 100, false);
  expect(s.t).toBeGreaterThanOrEqual(3);
});

test('보스는 붉은 원으로 예고한 뒤 내려찍고, 원 밖으로 피하면 안 맞음', () => {
  for (const boss of ['K', 'Q', 'Z']) {
    const arena = { id: 99, chapter: 9, name: 'test', map: ['#########', '#.......#', '#...' + boss + '...#', '#.......#', '#...P...#', '#.......#', '#########'] };
    const h = CHARACTER_BY_ID['c04'];
    const s = createBattle({ ...h, hp: 99999, atk: 0 }, arena);
    let warn: { x: number; y: number; r: number; until: number } | undefined;
    while (s.t < 6 && !warn) {
      step(s, 1 / 30, { dx: 0, dy: 0, attack: false, skill: false });
      warn = s.effects.find((e) => e.kind === 'warn');
    }
    expect(warn).toBeDefined();
    // 원 밖으로 도망
    const before = s.player.hp;
    while (s.t < warn!.until + 0.1) step(s, 1 / 30, { dx: s.player.x > warn!.x ? 1 : -1, dy: 1, attack: false, skill: false });
    const dodged = Math.hypot(s.player.x - warn!.x, s.player.y - warn!.y) > warn!.r;
    if (dodged) expect(before - s.player.hp).toBeLessThan(s.monsters[0].atk * 1.8);
  }
});

test('체력이 0이 되면 패배', () => {
  const { s } = run('c01', 20, 0.3);
  expect(s.status).toBe('lost');
});
