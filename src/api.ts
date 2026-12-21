import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isServerConfigured } from './config';
import type { Rarity } from './game/characters';
import type { Mail, Reward, ServerState } from './game/economy';
import { mockRpc, useMock } from './devMock';

let client: SupabaseClient | null = null;

function supabase(): SupabaseClient {
  if (!isServerConfigured) throw new Error('서버 설정이 아직 없어요 (src/config.ts).');
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

/** 기기마다 익명 계정 하나를 만들어 계속 씀 (앱을 지우면 새 계정) */
export async function ensureSession(): Promise<string> {
  if (useMock) return 'mock';
  const sb = supabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await sb.auth.signInAnonymously();
  if (error || !signed.user) throw new Error(`로그인 실패: ${error?.message ?? '알 수 없음'}`);
  return signed.user.id;
}

const SERVER_ERRORS: Record<string, string> = {
  'not enough gems': '보석이 부족해요.',
  'not enough credits': '크레딧이 부족해요.',
  'not enough items': '재료가 부족해요.',
  'not enough stamina': '스태미나가 부족해요.',
  'not enough shards': '돌파 재료가 부족해요. 같은 캐릭터를 더 모집하세요.',
  'not enough points': '모집 포인트가 부족해요.',
  'already checked in': '오늘은 이미 출석했어요.',
  'nothing to claim': '받을 보상이 없어요.',
  'stage locked': '앞 스테이지를 먼저 클리어하세요.',
  'need 3 stars': '별 3개로 클리어해야 소탕할 수 있어요.',
  'max level': '이미 최대 레벨이에요.',
  'max breakthrough': '이미 최대 돌파예요.',
  'max weapon': '무기가 이미 최대 강화예요.',
  'weapon locked': '5돌파하면 전용 무기가 열려요.',
  'banner closed': '끝난 모집이에요.',
  'invalid run': '전투 기록이 확인되지 않았어요.',
  'too fast': '클리어 기록이 확인되지 않았어요.',
  'not signed in': '로그인이 필요해요.',
  'dev too many tries': '비밀번호를 여러 번 틀렸어요. 1시간 뒤에 다시 해 주세요.',
  'dev passcode not set': '서버에 개발자 비밀번호가 아직 없어요 (supabase/dev.sql 실행 필요).',
  'dev wrong passcode': '비밀번호가 틀렸어요.',
  'dev only': '개발자 모드가 열린 계정만 쓸 수 있어요.',
  'dev amount too big': '한 번에 넣을 수 있는 양을 넘었어요 (보석·크레딧 100만, 스태미나 1000).',
  'dev unknown character': '없는 캐릭터예요.',
  'Could not find the function': '서버가 아직 새 버전이 아니에요 (supabase/v2.sql 실행 필요).',
};

function friendly(message: string): string {
  for (const key of Object.keys(SERVER_ERRORS)) {
    if (message.includes(key)) return SERVER_ERRORS[key];
  }
  return message;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (useMock) return (await mockRpc(name, args)) as T;
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

type WithState = { state: ServerState };

export const api = {
  getState: () => rpc<ServerState>('get_state'),
  attendance: () => rpc<WithState & { day: number; reward: Reward }>('claim_attendance'),
  stageStart: (stage: number) => rpc<WithState & { run_id: number }>('stage_start', { p_stage: stage }),
  stageFinish: (run: number, won: boolean, clearMs: number, hpPct: number) =>
    rpc<
      WithState & {
        won: boolean;
        stars?: number;
        prev_stars?: number;
        par_sec?: number;
        reward?: Reward;
        refund?: number;
        expired?: boolean;
      }
    >('stage_finish', {
      p_run: run,
      p_won: won,
      p_clear_ms: Math.round(clearMs),
      p_hp_pct: Math.round(hpPct),
    }),
  stageSweep: (stage: number, times: number) =>
    rpc<WithState & { reward: Reward }>('stage_sweep', { p_stage: stage, p_times: times }),
  gachaPull: (banner: string, count: 1 | 10) =>
    rpc<WithState & { results: PullResult[] }>('gacha_pull', { p_banner: banner, p_count: count }),
  gachaExchange: (banner: string, char: string) =>
    rpc<WithState & { character_id: string; is_new: boolean }>('gacha_exchange', {
      p_banner: banner,
      p_char: char,
    }),
  levelUp: (char: string, expS: number, expM: number) =>
    rpc<WithState & { level: number; gained: number }>('char_level_up', {
      p_char: char,
      p_exp_s: expS,
      p_exp_m: expM,
    }),
  breakthrough: (char: string) => rpc<WithState & { breakthrough: number }>('char_breakthrough', { p_char: char }),
  weapon: (char: string) => rpc<WithState & { weapon_level: number }>('weapon_enhance', { p_char: char }),
  missionClaim: (id: string | null) => rpc<WithState & { rewards: Reward[] }>('mission_claim', { p_id: id }),
  mailList: () => rpc<Mail[]>('mail_list'),
  tutorialAdvance: (from: number) => rpc<WithState>('tutorial_advance', { p_from: from }),
  tutorialGacha: () => rpc<WithState & { results: PullResult[] }>('tutorial_gacha'),
  mailClaim: (id: number | null) =>
    rpc<WithState & { rewards: Reward[]; mails: Mail[] }>('mail_claim', { p_id: id }),
};

// 개발자 모드 (supabase/dev.sql)
export const devApi = {
  status: () => rpc<{ is_dev: boolean }>('dev_status'),
  unlock: (code: string) => rpc<{ is_dev: boolean }>('dev_unlock', { p_code: code }),
  grant: (reward: Reward, char?: string) => rpc<WithState>('dev_grant', { p_reward: reward, p_char: char ?? null }),
};

export type PullResult = { character_id: string; rarity: Rarity; is_new: boolean };
