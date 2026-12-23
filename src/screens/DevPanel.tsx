// 개발자 모드: 보석·크레딧·스태미나·재료·캐릭터를 자유롭게 넣기 (시험용).
// 서버(supabase/dev.sql)에서 비밀번호로 연 계정만 쓸 수 있어요. 로비의 버전 글자를 5번 누르면 열림.
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { devApi } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTERS, RARITY_COLOR } from '../game/characters';
import { ITEMS, Reward } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { C } from '../ui';
import { SceneButton, UiIcon } from '../scene';

const QUICK: { label: string; reward: Reward; color: string }[] = [
  { label: '보석 +1천', reward: { gems: 1000 }, color: C.gem },
  { label: '보석 +1만', reward: { gems: 10000 }, color: C.gem },
  { label: '보석 +10만', reward: { gems: 100000 }, color: C.gem },
  { label: '크레딧 +10만', reward: { credits: 100000 }, color: '#facc15' },
  { label: '크레딧 +100만', reward: { credits: 1000000 }, color: '#facc15' },
  { label: '스태미나 +120', reward: { stamina: 120 }, color: C.ok },
  { label: `${ITEMS.exp_s.short} +50`, reward: { items: { exp_s: 50 } }, color: ITEMS.exp_s.color },
  { label: `${ITEMS.exp_m.short} +50`, reward: { items: { exp_m: 50 } }, color: ITEMS.exp_m.color },
  { label: `${ITEMS.wmat.short} +50`, reward: { items: { wmat: 50 } }, color: ITEMS.wmat.color },
];

export default function DevPanel({
  visible,
  isDev,
  onUnlocked,
  onClose,
}: {
  visible: boolean;
  isDev: boolean;
  onUnlocked: () => void;
  onClose: () => void;
}) {
  const { apply, owned } = useGame();
  const [code, setCode] = useState('');
  const [gems, setGems] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ text: ok, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const grant = (reward: Reward, label: string, char?: string) =>
    run(async () => {
      const r = await devApi.grant(reward, char);
      apply(r.state);
    }, `${label} 넣었어요.`);

  const close = () => {
    setMsg(null);
    setCode('');
    onClose();
  };

  const customGems = Math.floor(Number(gems.replace(/[^0-9]/g, '')) || 0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <View style={styles.titleRow}>
            <UiIcon name="dev" size={28} />
            <Text style={styles.title}>개발자 모드</Text>
          </View>

          {!isDev ? (
            <>
              <Text style={styles.sub}>서버에 정해 둔 비밀번호를 넣으면 이 기기 계정이 개발자가 돼요.</Text>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="비밀번호"
                placeholderTextColor="#8d8aa3"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <SceneButton
                label="열기"
                disabled={busy || code.length === 0}
                onPress={() =>
                  run(async () => {
                    const r = await devApi.unlock(code);
                    if (r.is_dev) onUnlocked();
                  }, '개발자 모드가 열렸어요.')
                }
              />
            </>
          ) : (
            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 12 }}>
              <Text style={styles.sub}>누르면 바로 내 계정에 들어가요 (서버 기록에 남음).</Text>
              <View style={styles.grid}>
                {QUICK.map((q) => (
                  <Pressable
                    key={q.label}
                    disabled={busy}
                    onPress={() => grant(q.reward, q.label)}
                    style={({ pressed }) => [styles.quick, { borderColor: q.color }, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={[styles.quickText, { color: q.color }]}>{q.label}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.row}>
                <TextInput
                  value={gems}
                  onChangeText={setGems}
                  placeholder="보석 직접 입력 (최대 1000000)"
                  placeholderTextColor="#8d8aa3"
                  keyboardType="number-pad"
                  style={[styles.input, { flex: 1 }]}
                />
                <SceneButton
                  small
                  label="넣기"
                  disabled={busy || customGems <= 0 || customGems > 1000000}
                  onPress={() => grant({ gems: customGems }, `보석 ${customGems.toLocaleString()}`)}
                />
              </View>

              <Text style={styles.section}>캐릭터 받기 (이미 있으면 돌파 재료 +1)</Text>
              <View style={styles.chars}>
                {CHARACTERS.map((c) => (
                  <Pressable
                    key={c.id}
                    disabled={busy}
                    onPress={() => grant({}, c.name, c.id)}
                    style={({ pressed }) => [styles.char, { borderColor: RARITY_COLOR[c.rarity] }, pressed && { opacity: 0.6 }]}
                  >
                    <Portrait id={c.id} size={44} />
                    <Text style={styles.charText}>{owned[c.id] ? '+재료' : '받기'}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          )}

          {busy && <ActivityIndicator color={C.primary} />}
          {msg && <Text style={[styles.msg, { color: msg.ok ? '#7ee0a8' : '#ff8a80' }]}>{msg.text}</Text>}
          <SceneButton label="닫기" color={C.quiet} onPress={close} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#05040acc', alignItems: 'center', justifyContent: 'center', padding: 18 },
  box: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#17113af5',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#0f0b26',
    padding: 16,
    gap: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { color: C.text, fontSize: 20, fontWeight: '900' },
  sub: { color: C.sub, fontSize: 12, textAlign: 'center', lineHeight: 17 },
  section: { color: C.text, fontWeight: '900', fontSize: 13 },
  input: {
    backgroundColor: '#0b0a12',
    borderWidth: 2,
    borderColor: '#454a6b',
    borderRadius: 6,
    color: C.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { width: '31%', flexGrow: 1, paddingVertical: 10, borderWidth: 2, borderRadius: 6, alignItems: 'center', backgroundColor: '#00000044' },
  quickText: { fontWeight: '900', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  chars: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  char: { alignItems: 'center', borderWidth: 2, borderRadius: 6, padding: 3, backgroundColor: '#00000044' },
  charText: { color: C.text, fontSize: 10, fontWeight: '800', marginTop: 2 },
  msg: { textAlign: 'center', fontWeight: '900' },
});
