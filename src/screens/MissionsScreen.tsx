import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { Reward, sumRewards } from '../game/economy';
import { Bar, Button, C, Dot, Popup, RewardChips } from '../ui';

function untilReset(period: 'daily' | 'weekly') {
  // 한국 시간 자정(일일) / 월요일 자정(주간)
  const now = new Date(Date.now() + 9 * 3600000); // KST를 UTC처럼 다룸
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  if (period === 'weekly') {
    const dow = (now.getUTCDay() + 6) % 7; // 월=0
    next.setUTCDate(next.getUTCDate() + (6 - dow));
  }
  const ms = next.getTime() - now.getTime();
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return d > 0 ? `${d}일 ${h}시간 후 초기화` : `${h}시간 ${m}분 후 초기화`;
}

export default function MissionsScreen() {
  const { state, apply } = useGame();
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!state) return null;

  const list = state.missions.filter((m) => m.period === tab);
  const ready = (p: 'daily' | 'weekly') =>
    state.missions.some((m) => m.period === p && !m.claimed && m.progress >= m.target);

  const claim = async (id: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.missionClaim(id);
      apply(r.state);
      setGot(sumRewards(r.rewards));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.tabs}>
        {(['daily', 'weekly'] as const).map((p) => (
          <Pressable key={p} onPress={() => setTab(p)} style={[styles.tab, tab === p && styles.tabOn]}>
            <Text style={[styles.tabText, tab === p && { color: '#1b1d2b' }]}>{p === 'daily' ? '일일' : '주간'}</Text>
            <Dot show={ready(p)} />
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Button small label="모두 받기" disabled={busy || !ready('daily') && !ready('weekly')} onPress={() => claim(null)} />
      </View>
      <Text style={styles.reset}>{untilReset(tab)}</Text>
      {error && <Text style={styles.error}>{error}</Text>}

      <ScrollView contentContainerStyle={styles.body}>
        {list.map((m) => {
          const done = m.progress >= m.target;
          return (
            <View key={m.id} style={[styles.item, m.claimed && { opacity: 0.45 }]}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.title}>{m.title}</Text>
                <View style={styles.row}>
                  <Bar ratio={m.progress / m.target} color={done ? C.ok : C.primary} style={{ flex: 1 }} />
                  <Text style={styles.count}>
                    {m.progress}/{m.target}
                  </Text>
                </View>
                <RewardChips reward={m.reward} size="s" />
              </View>
              <Button
                small
                label={m.claimed ? '완료' : done ? '받기' : '진행 중'}
                disabled={busy || m.claimed || !done}
                onPress={() => claim(m.id)}
                style={{ minWidth: 72 }}
              />
            </View>
          );
        })}
      </ScrollView>

      <Popup visible={!!got} title="보상 받음" onClose={() => setGot(null)}>
        {got && <RewardChips reward={got} />}
      </Popup>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  tab: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
  },
  tabOn: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { color: C.text, fontWeight: '900' },
  reset: { color: C.sub, fontSize: 12, paddingHorizontal: 14 },
  error: { color: C.danger, textAlign: 'center' },
  body: { padding: 12, gap: 10, paddingBottom: 30 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
  },
  title: { color: C.text, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { color: C.sub, fontSize: 12, fontWeight: '800', minWidth: 40, textAlign: 'right' },
});
