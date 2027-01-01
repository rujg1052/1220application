import { HARD_CHAR } from './game/economy';
// 화면 확인용 가짜 서버. 웹에서 주소 뒤에 ?mock 을 붙였을 때만 쓰임 (휴대폰 앱에서는 절대 안 씀)
import { Platform } from 'react-native';
import type { Mail, ServerState } from './game/economy';

export const useMock =
  Platform.OS === 'web' && typeof location !== 'undefined' && location.search.includes('mock');

const now = () => new Date().toISOString();
// 주소에 &tut 를 붙이면 처음 시작(튜토리얼)부터 미리보기
const tut = useMock && location.search.includes('tut');
// 주소에 &old 를 붙이면 v3.sql을 아직 안 돌린 서버처럼 (새 함수 없음)
const old = useMock && location.search.includes('old');

const state: ServerState = {
  now: now(),
  profile: {
    gems: 4230,
    credits: 18450,
    stamina: 74,
    stamina_max: 120,
    stamina_sec: 180,
    stamina_at: new Date(Date.now() - 70_000).toISOString(),
    att_count: 3,
    att_claimed_today: false,
    tutorial: tut ? 0 : 99,
  },
  attendance_rewards: [
    { gems: 100 },
    { credits: 5000 },
    { items: { exp_m: 3 } },
    { gems: 150 },
    { stamina: 60 },
    { items: { wmat: 3 } },
    { gems: 500 },
  ],
  items: { exp_s: 23, exp_m: 6, wmat: 4, snack: 2, frag_c02: 12, frag_c08: 27 },
  characters: tut ? [] : [
    { id: 'c01', count: 3, level: 12, exp: 120, breakthrough: 1, shards: 1, weapon_level: 0 },
    { id: 'c02', count: 1, level: 5, exp: 0, breakthrough: 0, shards: 0, weapon_level: 0 },
    { id: 'c05', count: 2, level: 20, exp: 300, breakthrough: 0, shards: 1, weapon_level: 0 },
    { id: 'c07', count: 7, level: 34, exp: 800, breakthrough: 5, shards: 1, weapon_level: 2 },
  ],
  // ?mock&ch3 이면 1·2장, ?mock&ch4 면 1~3장을 다 깬 상태 (새 장 확인용)
  stages:
    typeof location !== 'undefined' && /ch[34]/.test(location.search)
      ? Object.fromEntries(Array.from({ length: location.search.includes('ch4') ? 15 : 10 }, (_, i) => [String(i + 1), 3]))
      : { '1': 3, '2': 3, '3': 2, '4': 1 },
  missions: [
    { id: 'd_login', period: 'daily', title: '접속하기', target: 1, progress: 1, claimed: true, reward: { stamina: 20 } },
    { id: 'd_stage', period: 'daily', title: '스테이지 3회 클리어(소탕 포함)', target: 3, progress: 3, claimed: false, reward: { credits: 3000 } },
    { id: 'd_gacha', period: 'daily', title: '모집 1회', target: 1, progress: 0, claimed: false, reward: { gems: 30 } },
    { id: 'd_level', period: 'daily', title: '캐릭터 레벨 1 올리기', target: 1, progress: 0, claimed: false, reward: { items: { exp_s: 5 } } },
    { id: 'd_all', period: 'daily', title: '일일 임무 모두 완료', target: 4, progress: 1, claimed: false, reward: { gems: 100, stamina: 30 } },
    { id: 'w_stage', period: 'weekly', title: '스테이지 30회 클리어', target: 30, progress: 12, claimed: false, reward: { gems: 200 } },
    { id: 'w_daily', period: 'weekly', title: '일일 임무 5일 완료', target: 5, progress: 2, claimed: false, reward: { gems: 400 } },
  ],
  mail_unread: 1,
  banners: [
    { id: 'pickup_c07', name: '용기사 카이 픽업', kind: 'pickup', pickup_id: 'c07', ends_at: new Date(Date.now() + 9 * 86400000).toISOString(), points: 137 },
    { id: 'standard', name: '상시 모집', kind: 'standard', pickup_id: null, ends_at: null, points: 40 },
  ],
  ...(old
    ? {}
    : {
        v3: true,
        bonds: { c01: { aff: 12, fatigue: 80, taps: 0 }, c07: { aff: 35, fatigue: 10, taps: 0 } },
        pity: { pickup_c07: { count: 63, guarantee: true } },
        hard: { '1': { stars: 2, wins_today: 1 } },
      }),
};

const mails: Mail[] = [
  {
    id: 1,
    title: '아르투아에 오신 걸 환영해요',
    body: '모험을 시작하는 데 쓰세요. 레벨업·돌파·전용 무기로 캐릭터를 키워 보세요.',
    rewards: { gems: 3000, credits: 20000, items: { exp_m: 10, wmat: 5 } },
    created_at: now(),
    expires_at: new Date(Date.now() + 29 * 86400000).toISOString(),
    claimed: false,
  },
];

let devUnlocked = false;
let mockRun: { char: string; hard: boolean; stage: number } | null = null;
let mockParty: string[] = [];
let mockTower = typeof location !== 'undefined' && /[?&]tower=(\d+)/.test(location.search) ? Number(RegExp.$1) : 0;
let mockTowerRun = 1;

export async function mockRpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 150));
  const snap = () => JSON.parse(JSON.stringify({ ...state, now: now() })) as ServerState;
  const s = snap();
  if (old && (name.endsWith('_v3') || name.startsWith('bond_') || name === 'frag_use')) {
    throw new Error(`Could not find the function public.${name}`);
  }
  const bond = (id: string, aff: number, fat: number) => {
    const b = (state.bonds![id] = state.bonds![id] ?? { aff: 0, fatigue: 0, taps: 0 });
    b.aff += aff;
    b.fatigue = Math.max(0, Math.min(100, b.fatigue + fat));
  };
  switch (name) {
    case 'get_state_v3':
      return s;
    case 'gacha_pull_v3': {
      const p = (state.pity![String(args.p_banner)] = state.pity![String(args.p_banner)] ?? { count: 0, guarantee: false });
      const n = Number(args.p_count);
      const ids = ['c03', 'c01', 'c05', 'c07', 'c02', 'c04', 'c01', 'c06', 'c03', 'c02'].slice(0, n);
      p.count = ids.includes('c07') ? n - 1 - ids.indexOf('c07') : p.count + n;
      if (ids.includes('c07')) p.guarantee = false;
      state.profile.gems -= n === 10 ? 900 : 100;
      return {
        state: snap(),
        results: ids.map((id, i) => ({
          character_id: id,
          rarity: id === 'c07' ? 'SSR' : id === 'c05' || id === 'c06' ? 'SR' : 'R',
          is_new: i % 3 === 0,
          pity: false,
        })),
      };
    }
    case 'stage_start_v3':
      mockRun = { char: String(args.p_char), hard: !!args.p_hard, stage: Number(args.p_stage) };
      state.profile.stamina -= args.p_hard ? 20 : 10;
      return { state: snap(), run_id: 1 };
    case 'stage_finish_v3': {
      const won = !!args.p_won;
      if (mockRun) bond(mockRun.char, won ? (mockRun.hard ? 4 : 3) : 1, won ? (mockRun.hard ? 22 : 18) : 26);
      if (mockRun?.hard && won) {
        const k = String(mockRun.stage);
        const h = (state.hard![k] = state.hard![k] ?? { stars: 0, wins_today: 0 });
        h.stars = Math.max(h.stars, 3);
        h.wins_today++;
        const frag = 'frag_' + HARD_CHAR[mockRun.stage - 1];
        state.items[frag] = (state.items[frag] ?? 0) + 3;
        state.items.snack = (state.items.snack ?? 0) + 1;
        return { state: snap(), won, stars: 3, reward: { credits: 600, items: { [frag]: 3, snack: 1 } } };
      }
      return { state: snap(), won, stars: 2, reward: { gems: 170, credits: 450, items: { exp_s: 2 } } };
    }
    // v6: 파티·피격 별·별등의 탑
    case 'stage_start_v6': {
      const party = (args.p_chars as string[]) ?? [];
      mockParty = party;
      return mockRpc('stage_start_v3', { ...args, p_char: party[0] });
    }
    case 'stage_finish_v6': {
      const won = !!args.p_won;
      const r = (await mockRpc('stage_finish_v3', args)) as Record<string, unknown>;
      for (const id of mockParty.slice(1)) bond(id, won ? 2 : 1, won ? 12 : 18);
      for (const id of Object.keys(state.bonds!)) if (!mockParty.includes(id)) bond(id, 0, -8);
      const stars = won ? 1 + (Number(args.p_hits) <= 5 ? 1 : 0) + 1 : undefined;
      return { ...r, stars: mockRun?.hard ? r.stars : stars, star_rule: 'hits', state: snap() };
    }
    case 'tower_state':
      return { best: mockTower };
    case 'tower_start': {
      const f = Number(args.p_floor);
      if (f < 1 || f > mockTower + 1) throw new Error('invalid floor');
      mockTowerRun = f;
      return { run_id: 7, best: mockTower };
    }
    case 'tower_finish': {
      const won = !!args.p_won;
      let reward: Record<string, unknown> | undefined;
      if (won && mockTowerRun > mockTower) {
        mockTower = mockTowerRun;
        reward = { gems: 30 + (mockTowerRun % 5 === 0 ? 70 : 0), credits: 300 + 50 * mockTowerRun, items: { exp_s: 2 + Math.floor(mockTowerRun / 5) } };
        state.profile.gems += reward.gems as number;
      }
      return { won, floor: mockTowerRun, best: mockTower, reward, state: snap() };
    }
    case 'bond_tap': {
      const id = String(args.p_char);
      const b = state.bonds![id];
      if (b && b.taps >= 5) return { counted: false };
      bond(id, 1, 0);
      state.bonds![id].taps++;
      return { counted: true, state: snap() };
    }
    case 'bond_rest': {
      if ((state.items.snack ?? 0) < 1) throw new Error('not enough items');
      state.items.snack--;
      bond(String(args.p_char), 1, -50);
      return { state: snap() };
    }
    case 'frag_use': {
      const id = String(args.p_char);
      const k = 'frag_' + id;
      const has = state.characters.find((c) => c.id === id);
      const need = has ? 10 : 30;
      if ((state.items[k] ?? 0) < need) throw new Error('not enough items');
      state.items[k] -= need;
      if (has) has.shards++;
      else state.characters.push({ id, count: 1, level: 1, exp: 0, breakthrough: 0, shards: 0, weapon_level: 0 });
      return { state: snap(), recruited: !has };
    }
    case 'tutorial_advance': {
      const from = Number(args.p_from);
      const next: Record<number, number> = { 0: 1, 1: 2, 2: 3, 4: 99 };
      if (state.profile.tutorial === from && next[from] !== undefined) state.profile.tutorial = next[from];
      return { state: snap() };
    }
    case 'tutorial_gacha': {
      const ids = ['c02', 'c01', 'c03', 'c05', 'c04', 'c02', 'c06', 'c03', 'c01', 'c08'];
      const rar = (id: string) => (id === 'c07' || id === 'c08' ? 'SSR' : id === 'c05' || id === 'c06' ? 'SR' : 'R');
      const results = ids.map((id) => {
        const has = state.characters.find((c) => c.id === id);
        if (has) { has.count++; has.shards++; }
        else state.characters.push({ id, count: 1, level: 1, exp: 0, breakthrough: 0, shards: 0, weapon_level: 0 });
        return { character_id: id, rarity: rar(id), is_new: !has };
      });
      state.profile.tutorial = 4;
      return { state: snap(), results };
    }
    case 'mail_claim': {
      if (mails.some((m) => !m.claimed)) {
        mails.forEach((m) => (m.claimed = true));
        state.profile.gems += 3000;
        state.profile.credits += 20000;
        state.mail_unread = 0;
      }
      return { state: snap(), mails, rewards: [{ gems: 3000, credits: 20000, items: { exp_m: 10, wmat: 5 } }] };
    }
    case 'get_state':
      return s;
    case 'dev_status':
      return { is_dev: devUnlocked };
    case 'dev_unlock':
      if (args.p_code !== '1234') throw new Error('비밀번호가 틀렸어요. (미리보기 비밀번호: 1234)');
      devUnlocked = true;
      return { is_dev: true };
    case 'dev_grant': {
      const r = (args.p_reward ?? {}) as { gems?: number; credits?: number; stamina?: number; items?: Record<string, number> };
      state.profile.gems += r.gems ?? 0;
      state.profile.credits += r.credits ?? 0;
      state.profile.stamina += r.stamina ?? 0;
      for (const [k, v] of Object.entries(r.items ?? {})) state.items[k] = (state.items[k] ?? 0) + v;
      return { state: snap() };
    }
    case 'mail_list':
      return mails;
    case 'gacha_pull':
      return {
        state: s,
        results: ['c03', 'c01', 'c05', 'c07', 'c02', 'c04', 'c01', 'c06', 'c03', 'c02'].map((id, i) => ({
          character_id: id,
          rarity: id === 'c07' ? 'SSR' : id === 'c05' || id === 'c06' ? 'SR' : 'R',
          is_new: i % 3 === 0,
        })),
      };
    case 'stage_start':
      return { state: s, run_id: 1 };
    case 'stage_finish':
      return { state: s, won: true, stars: 2, reward: { gems: 170, credits: 450, items: { exp_s: 2 } } };
    default:
      return { state: s, rewards: [{ gems: 30 }], reward: { gems: 100 }, day: 4, level: 13, breakthrough: 2 };
  }
}
