// 파티 편성: 최대 3명. 맨 앞(리더)은 직접 조작, 나머지 둘은 자동으로 싸우고 얼굴 버튼으로 스킬을 씀.
// 출전하지 않은 캐릭터는 전투가 끝날 때마다 피로가 조금씩 풀림.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, CHARACTERS, ROLE_COLOR } from '../game/characters';
import { power } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { bondOf, TIRED } from '../game/bond';
import { Scene, shadow, TopBar } from '../scene';
import { C } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Party'>;

export default function PartyScreen(_: Props) {
  const { owned, party, setParty } = useGame();
  const insets = useSafeAreaInsets();
  const mine = CHARACTERS.filter((c) => owned[c.id]);
  const total = party.reduce((a, id) => a + power(CHARACTER_BY_ID[id], owned[id]), 0);

  const toggle = (id: string) => {
    if (party.includes(id)) {
      if (party.length > 1) setParty(party.filter((x) => x !== id));
    } else if (party.length < 3) setParty([...party, id]);
    else setParty([...party.slice(0, 2), id]);
  };
  const lead = (id: string) => setParty([id, ...party.filter((x) => x !== id)]);

  return (
    <Scene bg="adventure" dim={0.55}>
      <TopBar title="파티 편성" sub={`전투력 합계 ${total.toLocaleString()}`} />
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 70, paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.help}>리더는 직접 조작하고, 동료 둘은 자동으로 싸워요. 동료 스킬은 전투 화면 오른쪽 아래 얼굴 버튼으로 써요.</Text>
        <View style={styles.slots}>
          {[0, 1, 2].map((i) => {
            const id = party[i];
            const c = id ? CHARACTER_BY_ID[id] : null;
            return (
              <Pressable key={i} testID={`party-slot-${i}`} style={[styles.slot, i === 0 && styles.leadSlot]} onPress={() => id && i > 0 && lead(id)}>
                <Text style={[styles.slotTag, i === 0 && { color: '#ffd34d' }]}>{i === 0 ? '★ 리더' : `동료 ${i}`}</Text>
                {c ? (
                  <>
                    <Portrait id={c.id} size={58} />
                    <Text style={styles.name}>{c.name}</Text>
                    <Text style={[styles.role, { color: ROLE_COLOR[c.role] }]}>{c.role}</Text>
                    <Text style={styles.link} numberOfLines={3}>{c.link}</Text>
                    {i > 0 && <Text style={styles.tiny}>눌러서 리더로</Text>}
                  </>
                ) : (
                  <Text style={styles.empty}>비어 있음{'\n'}아래에서 고르기</Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.section}>보유 캐릭터 · 눌러서 넣기/빼기</Text>
        <View style={styles.grid}>
          {mine.map((c) => {
            const idx = party.indexOf(c.id);
            const tired = bondOf(c.id).fatigue >= TIRED;
            return (
              <Pressable key={c.id} testID={`party-pick-${c.id}`} style={[styles.card, idx >= 0 && styles.cardOn]} onPress={() => toggle(c.id)}>
                <Portrait id={c.id} size={46} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>
                    {c.name} <Text style={[styles.role, { color: ROLE_COLOR[c.role] }]}>{c.role}</Text>
                  </Text>
                  <Text style={styles.tiny}>전투력 {power(c, owned[c.id]).toLocaleString()} · 피로 {Math.round(bondOf(c.id).fatigue)}</Text>
                  {tired && <Text style={[styles.tiny, { color: '#ff9a7a' }]}>지쳐 있어요 · 쉬게 하면 회복</Text>}
                </View>
                {idx >= 0 && <Text style={styles.badge}>{idx === 0 ? '리더' : `동료${idx}`}</Text>}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.help}>연계: 표식(미아)·화상(토토)·얼리기(리나)가 걸린 적에게는 특정 동료의 스킬이 더 강해져요. 예: 표식 → 토토의 불꽃 고리, 화상 → 세라의 질풍, 얼림 → 루의 회전베기.</Text>
      </ScrollView>
    </Scene>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 14, gap: 12 },
  help: { color: '#ffffffcc', fontSize: 12, lineHeight: 17, ...shadow },
  slots: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, minHeight: 190, borderRadius: 10, backgroundColor: '#17113acc', borderWidth: 2, borderColor: '#ffffff22', padding: 8, alignItems: 'center', gap: 4 },
  leadSlot: { borderColor: '#ffd34d' },
  slotTag: { color: '#ffffffaa', fontSize: 11, fontWeight: '900' },
  name: { color: C.text, fontSize: 14, fontWeight: '900' },
  role: { fontSize: 12, fontWeight: '900' },
  link: { color: '#ffffffbb', fontSize: 10, textAlign: 'center', lineHeight: 14 },
  empty: { color: '#ffffff66', fontSize: 12, textAlign: 'center', marginTop: 40 },
  tiny: { color: '#ffffff99', fontSize: 10 },
  section: { color: C.text, fontSize: 14, fontWeight: '900', marginTop: 6, ...shadow },
  grid: { gap: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, backgroundColor: '#17113aaa', borderWidth: 2, borderColor: 'transparent' },
  cardOn: { borderColor: '#ffd34d', backgroundColor: '#2a1f5acc' },
  badge: { color: '#3a2300', backgroundColor: '#ffc93c', fontSize: 11, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
});
