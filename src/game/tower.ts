// 별등의 탑: 층마다 조금씩 강해지는 무한 층. 지도는 본편 스테이지를 돌려 쓰고, 5층마다 보스 층.
// 보상은 층을 처음 깰 때만 (supabase/v6.sql _tower_reward와 같음). 스태미나를 쓰지 않음.
import { STAGES, StageDef } from './stages';
import type { Reward } from './economy';

const BOSS = STAGES.filter((s) => s.id % 5 === 0);
const NORMAL = STAGES.filter((s) => s.id % 5 !== 0);

export type TowerStage = StageDef & { mul: number; towerFloor: number };

/** 적 배율: 1층 1.2배, 층마다 +0.22 (20층 ≈ 본편 20스테이지보다 조금 셈) */
export const towerMul = (floor: number) => 1 + 0.22 * floor;

export function towerStage(floor: number): TowerStage {
  const f = Math.max(1, Math.floor(floor));
  const base = f % 5 === 0 ? BOSS[(f / 5 - 1) % BOSS.length] : NORMAL[(f - 1 - Math.floor(f / 5)) % NORMAL.length];
  return { ...base, name: `별등의 탑 ${f}층`, mul: towerMul(f), towerFloor: f };
}

export function towerReward(floor: number): Reward {
  return {
    gems: 30 + (floor % 5 === 0 ? 70 : 0),
    credits: 300 + 50 * floor,
    items: { exp_s: 2 + Math.floor(floor / 5) },
  };
}
