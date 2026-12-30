// 모집 규칙 (supabase/v3.sql gacha_pull_v3와 똑같은 규칙을 순수 함수로 옮긴 것)
// 실제 판정은 서버가 하고, 이 파일은 테스트(tests/gacha.test.ts)와 화면 안내에 씀.
// 숫자를 바꾸면 tests/sqlSync.test.ts가 SQL과 다르다고 알려 줘요.
import type { Rarity } from './characters';

/** 한 번 뽑을 때 확률: SSR 3%, SR 17%, 나머지 R */
export const RATE_SSR = 0.03;
export const RATE_SR_OR_BETTER = 0.2;
/** 이 횟수째(마지막 SSR 이후) SSR 확정 */
export const PITY_AT = 100;
/** 픽업 배너 SSR이 픽업 캐릭터일 확률 (놓치면 다음 SSR은 확정) */
export const PICKUP_RATE = 0.5;

export type PityState = { count: number; guarantee: boolean };
export type PullResult = { rarity: Rarity; pickup: boolean; pity: boolean };

/**
 * 뽑기 count번 (1 또는 10). rng는 0~1 난수 (테스트에서 고정 시드로 바꿔 끼움).
 * pickup: 픽업 배너면 true. 10연차의 마지막은 SR 이상이 하나도 없으면 SR로 올림.
 */
export function pull(state: PityState, count: 1 | 10, pickup: boolean, rng: () => number = Math.random): PullResult[] {
  const out: PullResult[] = [];
  let hasSR = false;
  for (let i = 1; i <= count; i++) {
    state.count += 1;
    let pity = false;
    const roll = rng();
    let rarity: Rarity = roll < RATE_SSR ? 'SSR' : roll < RATE_SR_OR_BETTER ? 'SR' : 'R';
    if (rarity !== 'SSR' && state.count >= PITY_AT) {
      rarity = 'SSR';
      pity = true;
    }
    if (count === 10 && i === 10 && !hasSR && rarity === 'R') rarity = 'SR';
    if (rarity !== 'R') hasSR = true;

    let isPickup = false;
    if (rarity === 'SSR' && pickup) {
      if (state.guarantee || rng() < PICKUP_RATE) {
        isPickup = true;
        state.guarantee = false;
      } else state.guarantee = true;
    }
    if (rarity === 'SSR') state.count = 0;
    out.push({ rarity, pickup: isPickup, pity });
  }
  return out;
}

/** 시드 고정 난수 (mulberry32) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
