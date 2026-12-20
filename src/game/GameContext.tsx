import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureSession, fetchGems, fetchOwned, Owned } from '../api';
import { isServerConfigured } from '../config';

type Status = 'unconfigured' | 'loading' | 'ready' | 'error';

type GameState = {
  status: Status;
  error: string | null;
  gems: number;
  owned: Owned;
  selectedId: string | null;
  refresh: () => Promise<void>;
  setGems: (gems: number) => void;
  setOwned: (updater: (prev: Owned) => Owned) => void;
  select: (id: string) => void;
};

const GameContext = createContext<GameState | null>(null);
const SELECTED_KEY = 'game:selectedCharacter';

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>(isServerConfigured ? 'loading' : 'unconfigured');
  const [error, setError] = useState<string | null>(null);
  const [gems, setGems] = useState(0);
  const [owned, setOwnedState] = useState<Owned>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isServerConfigured) return;
    setStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      await ensureSession();
      const [g, o] = await Promise.all([fetchGems(), fetchOwned()]);
      setGems(g);
      setOwnedState(o);
      setError(null);
      setStatus('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(SELECTED_KEY).then((id) => id && setSelectedId(id));
    refresh();
  }, [refresh]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    AsyncStorage.setItem(SELECTED_KEY, id).catch(() => {});
  }, []);

  const setOwned = useCallback((updater: (prev: Owned) => Owned) => {
    setOwnedState(updater);
  }, []);

  const value = useMemo(
    () => ({ status, error, gems, owned, selectedId, refresh, setGems, setOwned, select }),
    [status, error, gems, owned, selectedId, refresh, setOwned, select]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameState {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
