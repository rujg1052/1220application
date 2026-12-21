// 우편: 우편실 장면. 편지 하나하나가 종이 한 장.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { Mail, Reward, sumRewards } from '../game/economy';
import { C, Popup, RewardChips } from '../ui';
import { Paper, paperText, Scene, SceneButton, shadow, TopBar } from '../scene';

function left(expires: string | null) {
  if (!expires) return '';
  const d = Math.ceil((Date.parse(expires) - Date.now()) / 86400000);
  return d > 0 ? `${d}일 남음` : '곧 만료';
}

export default function MailScreen() {
  const { apply } = useGame();
  const insets = useSafeAreaInsets();
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMails(await api.mailList());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const claim = async (id: number | null) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.mailClaim(id);
      apply(r.state);
      setMails(r.mails);
      setGot(sumRewards(r.rewards));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const unclaimed = mails?.filter((m) => !m.claimed).length ?? 0;

  return (
    <Scene bg="mail">
      <TopBar title="우편함" sub={`받지 않은 우편 ${unclaimed}개`} only={['credits', 'gems']} />
      <View style={[styles.head, { marginTop: insets.top + 54 }]}>
        <View style={{ flex: 1 }} />
        <SceneButton small label="모두 받기" disabled={busy || unclaimed === 0} onPress={() => claim(null)} />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      {!mails ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : mails.length === 0 ? (
        <Text style={styles.empty}>우편이 없어요.</Text>
      ) : (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 30 }]}>
          {mails.map((m, i) => (
            <Paper key={m.id} pin={m.claimed ? '#9aa0b4' : '#e5534b'} tilt={i % 2 ? 0.5 : -0.4} faded={m.claimed}>
              <View style={styles.mail}>
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={paperText.title}>{m.title}</Text>
                  {m.body ? <Text style={paperText.body}>{m.body}</Text> : null}
                  <View style={{ alignItems: 'flex-start' }}>
                    <RewardChips reward={m.rewards} size="s" solid />
                  </View>
                  <Text style={paperText.small}>{m.claimed ? '받음' : left(m.expires_at)}</Text>
                </View>
                {!m.claimed && <SceneButton small label="받기" disabled={busy} onPress={() => claim(m.id)} />}
              </View>
            </Paper>
          ))}
        </ScrollView>
      )}

      <Popup visible={!!got} title="우편 보상" onClose={() => setGot(null)}>
        {got && <RewardChips reward={got} />}
      </Popup>
    </Scene>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 6 },
  error: { color: '#ff8a80', textAlign: 'center', fontWeight: '800', ...shadow },
  empty: { color: '#e0def0', textAlign: 'center', marginTop: 60, fontWeight: '800', ...shadow },
  body: { paddingHorizontal: 18, paddingTop: 12, gap: 16 },
  mail: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
