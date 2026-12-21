// 임무: 수비대 게시판 장면. 임무 하나하나가 게시판에 붙은 종이.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { Reward, sumRewards } from '../game/economy';
import { Bar, C, Popup, RewardChips } from '../ui';
import { Chip, Paper, paperText, Scene, SceneButton, shadow, TopBar } from '../scene';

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

const PINS = ['#e5534b', '#5fd3f3', '#f0b429', '#4cc38a'];

export default function MissionsScreen() {
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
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
    <Scene bg="missions">
      <TopBar title="임무" only={['gems']} />
      <View style={[styles.tabs, { marginTop: insets.top + 54 }]}>
        <Chip label="일일" on={tab === 'daily'} dot={ready('daily')} onPress={() => setTab('daily')} />
        <Chip label="주간" on={tab === 'weekly'} dot={ready('weekly')} onPress={() => setTab('weekly')} />
        <Text style={styles.reset}>{untilReset(tab)}</Text>
        <View style={{ flex: 1 }} />
        <SceneButton small label="모두 받기" disabled={busy || (!ready('daily') && !ready('weekly'))} onPress={() => claim(null)} />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 30 }]}>
        {list.map((m, i) => {
          const done = m.progress >= m.target;
          return (
            <Paper key={m.id} pin={PINS[i % PINS.length]} tilt={i % 2 ? 0.6 : -0.5} faded={m.claimed}>
              <View style={styles.item}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={paperText.title}>{m.title}</Text>
                  <View style={styles.row}>
                    <Bar ratio={m.progress / m.target} color={done ? C.ok : '#c89b5a'} style={{ flex: 1, backgroundColor: '#00000022' }} />
                    <Text style={styles.count}>
                      {Math.min(m.progress, m.target)}/{m.target}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-start' }}>
                    <RewardChips reward={m.reward} size="s" solid />
                  </View>
                </View>
                {m.claimed ? (
                  <View style={styles.stamp}>
                    <Text style={styles.stampText}>완료</Text>
                  </View>
                ) : (
                  <SceneButton small label={done ? '받기' : '진행 중'} disabled={busy || !done} onPress={() => claim(m.id)} style={{ minWidth: 72 }} />
                )}
              </View>
            </Paper>
          );
        })}
      </ScrollView>

      <Popup visible={!!got} title="보상 받음" onClose={() => setGot(null)}>
        {got && <RewardChips reward={got} />}
      </Popup>
    </Scene>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: 6 },
  reset: { color: '#e8e2d0', fontSize: 11, fontWeight: '700', ...shadow },
  error: { color: '#ff8a80', textAlign: 'center', fontWeight: '800', ...shadow },
  body: { paddingHorizontal: 18, paddingTop: 12, gap: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { color: '#5a4630', fontSize: 12, fontWeight: '900', minWidth: 40, textAlign: 'right' },
  stamp: { borderWidth: 2, borderColor: '#b23a34', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3, transform: [{ rotate: '-10deg' }] },
  stampText: { color: '#b23a34', fontWeight: '900', fontSize: 14 },
});
