// 서버(supabase/v2.sql)와 같은 규칙을 화면에 보여주기 위한 값들.
// 실제 판정은 항상 서버가 하므로, 여기 값이 틀려도 재화가 잘못 바뀌지는 않습니다.
import { CHARACTER_BY_ID, type CharacterDef, type Rarity } from './characters';

/** 캐릭터 조각 이름에 쓰는 짧은 이름 */
export const fragName = (id: string) => CHARACTER_BY_ID[id]?.name.split(' ').pop() ?? id;
/** 하드 스테이지가 주는 조각의 주인 (supabase/v5.sql _hard_char와 같음) */
export const HARD_CHAR = ['c01', 'c02', 'c03', 'c04', 'c05', 'c06', 'c07', 'c08', 'c07', 'c08', 'c01', 'c02', 'c03', 'c04', 'c08', 'c05', 'c06', 'c07', 'c01', 'c08'];
export const hardChar = (stage: number) => HARD_CHAR[stage - 1];
export const HARD_STAMINA = 20;
export const HARD_DAILY = 3;
export const hardParSeconds = (stage: number) => 60 + 8 * stage;
export const HARD_MUL = 1.6; // 하드 몬스터 체력·공격 배율
export const FRAG_RECRUIT = 30;
export const FRAG_SHARD = 10;
export const PITY_HARD = 100; // 이 횟수째 SSR 확정
/** 피로가 이 이상이면 공격력 -10% */
export const TIRED_ATK = 0.9;

// ---------- 서버에서 받는 상태 ----------
export type Reward = {
  gems?: number;
  credits?: number;
  stamina?: number;
  items?: Record<string, number>;
};

export type OwnedChar = {
  id: string;
  count: number;
  level: number;
  exp: number;
  breakthrough: number;
  shards: number;
  weapon_level: number;
};

export type Mission = {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  target: number;
  progress: number;
  claimed: boolean;
  reward: Reward;
};

export type Banner = {
  id: string;
  name: string;
  kind: 'standard' | 'pickup';
  pickup_id: string | null;
  ends_at: string | null;
  points: number;
};

export type ServerState = {
  now: string;
  profile: {
    gems: number;
    credits: number;
    stamina: number;
    stamina_max: number;
    stamina_sec: number;
    stamina_at: string;
    att_count: number;
    att_claimed_today: boolean;
    /** 첫 진입 흐름 단계: 0 오프닝 → 1 전투 → 2 우편 → 3 첫 모집 → 4 마무리 → 99 끝 */
    tutorial: number;
  };
  attendance_rewards: Reward[];
  items: Record<string, number>;
  characters: OwnedChar[];
  stages: Record<string, number>; // 스테이지 → 별
  missions: Mission[];
  mail_unread: number;
  banners: Banner[];
  // ---- supabase/v3.sql 이후에만 옴 ----
  v3?: boolean;
  bonds?: Record<string, { aff: number; fatigue: number; taps: number }>;
  pity?: Record<string, { count: number; guarantee: boolean }>;
  hard?: Record<string, { stars: number; wins_today: number }>;
};

export type Mail = {
  id: number;
  title: string;
  body: string;
  rewards: Reward;
  created_at: string;
  expires_at: string | null;
  claimed: boolean;
};

// ---------- 아이템 ----------
export const ITEMS: Record<string, { name: string; short: string; color: string; desc: string }> = {
  exp_s: { name: '경험치 물약(소)', short: '물약S', color: '#7dd3fc', desc: '캐릭터 경험치 +200' },
  exp_m: { name: '경험치 물약(중)', short: '물약M', color: '#a78bfa', desc: '캐릭터 경험치 +1000' },
  snack: { name: '간식', short: '간식', color: '#f9a8d4', desc: '캐릭터 한 명의 피로 -50' },
  wmat: { name: '무기 강화석', short: '강화석', color: '#fb923c', desc: '전용 무기 해금·강화' },
};

// ---------- 규칙 ----------
export const STAMINA_COST = 10;
export const PITY_POINTS = 200;
export const MAX_LEVEL = 60;
export const MAX_BT: Record<Rarity, number> = { R: 5, SR: 6, SSR: 8 };
export const WEAPON_UNLOCK_BT = 5;
export const MAX_WEAPON = 10;
export const EXP_PER = { exp_s: 200, exp_m: 1000 } as const;

export const expToNext = (level: number) => 50 * level;
export const levelUpCredits = (exp: number) => Math.ceil(exp / 2);
export const breakthroughCost = (bt: number) => 3000 * (bt + 1);
export const weaponCost = (wl: number) =>
  wl === 0 ? { wmat: 5, credits: 10000 } : { wmat: 2 * wl + 2, credits: 3000 * wl };

/** 레벨업 미리보기 (서버와 같은 계산) */
export function previewLevel(level: number, exp: number, gain: number) {
  let l = level;
  let e = exp + gain;
  while (l < MAX_LEVEL && e >= expToNext(l)) {
    e -= expToNext(l);
    l++;
  }
  if (l >= MAX_LEVEL) e = 0;
  return { level: l, exp: e };
}

/** 성장 반영한 능력치 */
export function growthMul(o: Pick<OwnedChar, 'level' | 'breakthrough' | 'weapon_level'>) {
  const lv = 1 + 0.03 * (o.level - 1);
  const bt = 1 + 0.06 * o.breakthrough;
  return {
    hp: lv * bt * (1 + 0.02 * o.weapon_level),
    atk: lv * bt * (1 + 0.05 * o.weapon_level),
    // 3돌파·6돌파마다 스킬 재사용 대기 10% 감소
    skillCd: 1 - 0.1 * ((o.breakthrough >= 3 ? 1 : 0) + (o.breakthrough >= 6 ? 1 : 0)),
  };
}

export function effectiveStats(c: CharacterDef, o: OwnedChar | undefined) {
  const m = growthMul(o ?? { level: 1, breakthrough: 0, weapon_level: 0 });
  return {
    hp: Math.round(c.hp * m.hp),
    atk: Math.round(c.atk * m.atk),
    skillCd: +(c.skillCd * m.skillCd).toFixed(1),
    mul: m,
  };
}

/** 전투력: 목록에서 비교용 */
export function power(c: CharacterDef, o: OwnedChar | undefined) {
  const s = effectiveStats(c, o);
  return Math.round(s.hp * 0.5 + s.atk * 12 + (c.rarity === 'SSR' ? 80 : c.rarity === 'SR' ? 40 : 0));
}

// 스테이지 보상 미리보기 (서버 _stage_reward와 같음)
export function stageReward(stage: number): Reward {
  const items: Record<string, number> = { exp_s: 2 + Math.floor(stage / 2) };
  if (stage >= 6) items.exp_m = 1 + Math.floor((stage - 6) / 2);
  if (stage >= 8) items.wmat = 2;
  else if (stage >= 4) items.wmat = 1;
  return { credits: 300 + 150 * stage, items };
}
export const firstClearGems = (stage: number) => 100 + 20 * stage;
export const parSeconds = (stage: number) => 40 + 8 * stage;

/** 보상 여러 개 합치기 */
export function sumRewards(list: Reward[]): Reward {
  const out: Reward = {};
  for (const r of list) {
    if (r.gems) out.gems = (out.gems ?? 0) + r.gems;
    if (r.credits) out.credits = (out.credits ?? 0) + r.credits;
    if (r.stamina) out.stamina = (out.stamina ?? 0) + r.stamina;
    for (const [k, v] of Object.entries(r.items ?? {})) {
      out.items = out.items ?? {};
      out.items[k] = (out.items[k] ?? 0) + v;
    }
  }
  return out;
}

export function rewardParts(r: Reward): { label: string; color: string }[] {
  const parts: { label: string; color: string }[] = [];
  if (r.gems) parts.push({ label: `보석 ${r.gems.toLocaleString()}`, color: '#5fd3f3' });
  if (r.credits) parts.push({ label: `크레딧 ${r.credits.toLocaleString()}`, color: '#facc15' });
  if (r.stamina) parts.push({ label: `스태미나 ${r.stamina}`, color: '#4cc38a' });
  for (const [k, v] of Object.entries(r.items ?? {})) {
    if (k.startsWith('frag_')) {
      parts.push({ label: `${fragName(k.slice(5))} 조각 ${v}`, color: '#c4b5fd' });
      continue;
    }
    parts.push({ label: `${ITEMS[k]?.short ?? k} ${v}`, color: ITEMS[k]?.color ?? '#ddd' });
  }
  return parts;
}
