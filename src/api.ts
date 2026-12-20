import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isServerConfigured } from './config';
import type { Rarity } from './game/characters';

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
  const sb = supabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await sb.auth.signInAnonymously();
  if (error || !signed.user) throw new Error(`로그인 실패: ${error?.message ?? '알 수 없음'}`);
  return signed.user.id;
}

export async function fetchGems(): Promise<number> {
  const { data, error } = await supabase().from('profiles').select('gems').maybeSingle();
  if (error) throw new Error(error.message);
  return data?.gems ?? 0;
}

export type Owned = Record<string, number>; // character_id → 보유 수

export async function fetchOwned(): Promise<Owned> {
  const { data, error } = await supabase().from('user_characters').select('character_id, count');
  if (error) throw new Error(error.message);
  const owned: Owned = {};
  for (const row of data ?? []) owned[row.character_id] = row.count;
  return owned;
}

export type PullResult = { character_id: string; rarity: Rarity; is_new: boolean };

const SERVER_ERRORS: Record<string, string> = {
  'not enough gems': '보석이 부족해요.',
  'reward cooldown': '보상은 20초에 한 번만 받을 수 있어요.',
  'too fast': '클리어 기록이 확인되지 않았어요.',
  'not signed in': '로그인이 필요해요.',
};

function friendly(message: string): string {
  for (const key of Object.keys(SERVER_ERRORS)) {
    if (message.includes(key)) return SERVER_ERRORS[key];
  }
  return message;
}

export async function pullGacha(count: 1 | 10): Promise<PullResult[]> {
  const { data, error } = await supabase().rpc('pull_gacha', { p_count: count });
  if (error) throw new Error(friendly(error.message));
  return data as PullResult[];
}

export async function claimStageReward(stage: number, clearMs: number): Promise<number> {
  const { data, error } = await supabase().rpc('claim_stage_reward', {
    p_stage: stage,
    p_clear_ms: Math.round(clearMs),
  });
  if (error) throw new Error(friendly(error.message));
  return data as number;
}
