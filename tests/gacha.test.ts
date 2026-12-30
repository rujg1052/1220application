// 모집 확률·천장·픽업 보장 (src/game/gacha.ts = supabase/v3.sql gacha_pull_v3 규칙)
import { pull, seeded, PITY_AT, PityState, RATE_SSR, RATE_SR_OR_BETTER } from '../src/game/gacha';

const N = 200_000;

test('1회 뽑기 확률이 3% / 17% / 80% 근처 (천장 영향 제외)', () => {
  const rng = seeded(1);
  let ssr = 0, sr = 0;
  for (let i = 0; i < N; i++) {
    const s: PityState = { count: 0, guarantee: false }; // 매번 천장 0 → 순수 확률
    const [r] = pull(s, 1, false, rng);
    if (r.rarity === 'SSR') ssr++;
    else if (r.rarity === 'SR') sr++;
  }
  // 허용 오차: 표준편차의 5배 정도
  expect(Math.abs(ssr / N - RATE_SSR)).toBeLessThan(0.002);
  expect(Math.abs(sr / N - (RATE_SR_OR_BETTER - RATE_SSR))).toBeLessThan(0.005);
});

test('천장: 마지막 SSR 이후 100번째에는 반드시 SSR', () => {
  const rng = seeded(2);
  const s: PityState = { count: 0, guarantee: false };
  let since = 0;
  let maxGap = 0;
  let pityHits = 0;
  for (let i = 0; i < N; i++) {
    const [r] = pull(s, 1, false, rng);
    since++;
    if (r.rarity === 'SSR') {
      maxGap = Math.max(maxGap, since);
      if (r.pity) {
        pityHits++;
        expect(since).toBe(PITY_AT);
      }
      since = 0;
    }
  }
  expect(maxGap).toBeLessThanOrEqual(PITY_AT);
  expect(pityHits).toBeGreaterThan(0);
});

test('천장을 넣은 실제 SSR 비율은 약 3.15% (평균 31.75회에 1번)', () => {
  const rng = seeded(3);
  const s: PityState = { count: 0, guarantee: false };
  let ssr = 0;
  for (let i = 0; i < N; i++) if (pull(s, 1, false, rng)[0].rarity === 'SSR') ssr++;
  expect(ssr / N).toBeGreaterThan(0.0305);
  expect(ssr / N).toBeLessThan(0.0325);
});

test('픽업: 50%로 놓쳐도 다음 SSR은 반드시 픽업', () => {
  const rng = seeded(4);
  const s: PityState = { count: 0, guarantee: false };
  let lastLost = false;
  let pickups = 0, ssrs = 0;
  for (let i = 0; i < N; i++) {
    const [r] = pull(s, 1, true, rng);
    if (r.rarity !== 'SSR') continue;
    ssrs++;
    if (lastLost) expect(r.pickup).toBe(true);
    lastLost = !r.pickup;
    if (r.pickup) pickups++;
  }
  // 놓치면 확정이라 전체 픽업 비율은 약 2/3
  expect(pickups / ssrs).toBeGreaterThan(0.62);
  expect(pickups / ssrs).toBeLessThan(0.71);
});

test('10연차에는 SR 이상이 하나 이상', () => {
  const rng = seeded(5);
  for (let i = 0; i < 20_000; i++) {
    const s: PityState = { count: 0, guarantee: false };
    const rs = pull(s, 10, false, rng);
    expect(rs).toHaveLength(10);
    expect(rs.some((r) => r.rarity !== 'R')).toBe(true);
  }
});

test('천장 카운트는 10연차를 넘나들어도 이어짐', () => {
  const s: PityState = { count: 95, guarantee: false };
  const rs = pull(s, 10, false, () => 0.99); // 전부 R이 나오는 난수
  expect(rs[4].rarity).toBe('SSR'); // 100번째
  expect(rs[4].pity).toBe(true);
  expect(s.count).toBe(5);
});
