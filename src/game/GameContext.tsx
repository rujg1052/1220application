import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { setServerBonds } from './bond';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ensureSession } from '../api';
import { isServerConfigured } from '../config';
import type { OwnedChar, ServerState } from './economy';

type Status = 'unconfigured' | 'loading' | 'ready' | 'error';

type GameCtx = {
  status: Status;
  error: string | null;
  state: ServerState | null;
  /** 보유 캐릭터 id → 정보 */
  owned: Record<string, OwnedChar>;
  selectedId: string | null;
  /** 출전 파티 (리더가 맨 앞, 1~3명). selectedId = party[0] */
  party: string[];
  setParty: (ids: string[]) => void;
  refresh: () => Promise<void>;
  /** 서버 함수가 돌려준 새 상태 반영 */
  apply: (s: ServerState) => void;
  select: (id: string) => void;
  /** state를 받은 순간의 기기 시각 (스태미나 타이머용) */
  receivedAt: number;
};

const GameContext = createContext<GameCtx | null>(null);
const SELECTED_KEY = 'game:selectedCharacter';
const PARTY_KEY = 'game:party:v1';

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>(isServerConfigured ? 'loading' : 'unconfigured');
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<ServerState | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [partyIds, setPartyIds] = useState<string[]>([]);
  const [receivedAt, setReceivedAt] = useState(0);
  const loaded = useRef(false);

  const apply = useCallback((s: ServerState) => {
    // 예전 함수(출석·우편 등)가 돌려준 상태엔 v3 칸이 없으니 앞의 값을 유지
    setState((prev) =>
      s.v3 || !prev?.v3 ? s : { ...s, v3: prev.v3, bonds: prev.bonds, pity: prev.pity, hard: prev.hard }
    );
    setReceivedAt(Date.now());
    setServerBonds(s.bonds, Date.now());
  }, []);

  const refresh = useCallback(async () => {
    if (!isServerConfigured) return;
    if (!loaded.current) setStatus('loading');
    try {
      await ensureSession();
      const s = await api.getState();
      apply(s);
      setError(null);
      setStatus('ready');
      loaded.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (!loaded.current) setStatus('error');
    }
  }, [apply]);

  useEffect(() => {
    AsyncStorage.getItem(SELECTED_KEY).then((id) => id && setSelectedId(id));
    AsyncStorage.getItem(PARTY_KEY).then((v) => {
      try {
        const ids = JSON.parse(v || '[]');
        if (Array.isArray(ids)) setPartyIds(ids.filter((x) => typeof x === 'string').slice(0, 3));
      } catch {}
    });
    refresh();
    // 앱으로 돌아올 때마다 (스태미나·날짜가 바뀌었을 수 있으니) 다시 받기
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const saveParty = useCallback((ids: string[]) => {
    setPartyIds(ids);
    AsyncStorage.setItem(PARTY_KEY, JSON.stringify(ids)).catch(() => {});
  }, []);

  // 캐릭터 고르기(목록 화면) = 리더로. 이미 파티에 있으면 맨 앞으로
  const select = useCallback((id: string) => {
    setSelectedId(id);
    AsyncStorage.setItem(SELECTED_KEY, id).catch(() => {});
    setPartyIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 3);
      AsyncStorage.setItem(PARTY_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const setParty = useCallback(
    (ids: string[]) => {
      const clean = [...new Set(ids)].slice(0, 3);
      if (!clean.length) return;
      saveParty(clean);
      setSelectedId(clean[0]);
      AsyncStorage.setItem(SELECTED_KEY, clean[0]).catch(() => {});
    },
    [saveParty]
  );

  const owned = useMemo(() => {
    const out: Record<string, OwnedChar> = {};
    for (const c of state?.characters ?? []) out[c.id] = c;
    return out;
  }, [state]);

  // 선택한 캐릭터가 없으면 보유 중 첫 캐릭터로
  const effectiveSelected =
    selectedId && owned[selectedId] ? selectedId : (state?.characters[0]?.id ?? null);
  // 파티: 가진 캐릭터만, 리더(effectiveSelected)가 맨 앞
  const party = useMemo(() => {
    if (!effectiveSelected) return [];
    return [effectiveSelected, ...partyIds.filter((id) => id !== effectiveSelected && owned[id])].slice(0, 3);
  }, [effectiveSelected, partyIds, owned]);

  const value = useMemo(
    () => ({
      status,
      error,
      state,
      owned,
      selectedId: effectiveSelected,
      party,
      setParty,
      refresh,
      apply,
      select,
      receivedAt,
    }),
    [status, error, state, owned, effectiveSelected, party, setParty, refresh, apply, select, receivedAt]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameCtx {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}

/** 스태미나 실시간 표시 (서버 값 + 경과 시간) */
export function useStamina(): { value: number; max: number; nextSec: number | null } {
  const { state, receivedAt } = useGame();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!state) return { value: 0, max: 120, nextSec: null };
  const p = state.profile;
  if (p.stamina >= p.stamina_max) return { value: p.stamina, max: p.stamina_max, nextSec: null };
  // 서버 시각 = 받을 때의 서버 시각 + 그 뒤 흐른 시간 (기기 시계가 틀려도 정확)
  const serverNow = Date.parse(state.now) + (Date.now() - receivedAt);
  const elapsed = (serverNow - Date.parse(p.stamina_at)) / 1000;
  const ticks = Math.max(0, Math.floor(elapsed / p.stamina_sec));
  const value = Math.min(p.stamina_max, p.stamina + ticks);
  const nextSec = value >= p.stamina_max ? null : Math.ceil(p.stamina_sec - (elapsed % p.stamina_sec));
  return { value, max: p.stamina_max, nextSec };
}
