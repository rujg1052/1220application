import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { Mail, Reward, sumRewards } from '../game/economy';
import { Button, C, Popup, RewardChips } from '../ui';

function left(expires: string | null) {
  if (!expires) return '';
  const d = Math.ceil((Date.parse(expires) - Date.now()) / 86400000);
  return d > 0 ? `${d}일 남음` : '곧 만료';
}

export default function MailScreen() {
  const { apply } = useGame();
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
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={styles.count}>받지 않은 우편 {unclaimed}개</Text>
        <Button small label="모두 받기" disabled={busy || unclaimed === 0} onPress={() => claim(null)} />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      {!mails ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : mails.length === 0 ? (
        <Text style={styles.empty}>우편이 없어요.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {mails.map((m) => (
            <View key={m.id} style={[styles.mail, m.claimed && { opacity: 0.45 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.title}>{m.title}</Text>
                {m.body ? <Text style={styles.text}>{m.body}</Text> : null}
                <RewardChips reward={m.rewards} size="s" />
                <Text style={styles.small}>{m.claimed ? '받음' : left(m.expires_at)}</Text>
              </View>
              {!m.claimed && <Button small label="받기" disabled={busy} onPress={() => claim(m.id)} />}
            </View>
          ))}
        </ScrollView>
      )}

      <Popup visible={!!got} title="우편 보상" onClose={() => setGot(null)}>
        {got && <RewardChips reward={got} />}
      </Popup>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 },
  count: { color: C.text, fontWeight: '900' },
  error: { color: C.danger, textAlign: 'center' },
  empty: { color: C.sub, textAlign: 'center', marginTop: 40 },
  body: { padding: 12, gap: 10, paddingBottom: 30 },
  mail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
  },
  title: { color: C.text, fontWeight: '900', fontSize: 15 },
  text: { color: C.sub, fontSize: 12, lineHeight: 18 },
  small: { color: C.sub, fontSize: 11 },
});
