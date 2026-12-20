import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID } from '../game/characters';
import { STAGES } from '../game/stages';
import { MONSTER_STATS, MonsterKind } from '../game/engine';
import { C } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Adventure'>;

function monsterSummary(map: string[]): string {
  const counts: Partial<Record<MonsterKind, number>> = {};
  for (const row of map) for (const ch of row) if (ch === 's' || ch === 'b' || ch === 'k') counts[ch] = (counts[ch] ?? 0) + 1;
  return (Object.keys(counts) as MonsterKind[]).map((k) => `${MONSTER_STATS[k].name} ${counts[k]}`).join(' · ');
}

export default function AdventureScreen({ navigation }: Props) {
  const { selectedId } = useGame();
  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : null;

  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.body}>
      <Text style={styles.hint}>출전: {hero?.name ?? '없음'} · 클리어하면 보석을 받아요.</Text>
      {STAGES.map((s) => (
        <Pressable
          key={s.id}
          onPress={() => navigation.navigate('Battle', { stageId: s.id })}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.num}>
            <Text style={styles.numText}>{s.id}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{s.name}</Text>
            <Text style={styles.sub}>{monsterSummary(s.map)}</Text>
          </View>
          <Text style={styles.reward}>+{s.reward}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  body: { padding: 16, gap: 10 },
  hint: { color: C.sub, fontSize: 13, marginBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
  },
  num: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: C.panelLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { color: C.primary, fontWeight: '900', fontSize: 16 },
  name: { color: C.text, fontWeight: '800', fontSize: 16 },
  sub: { color: C.sub, fontSize: 12 },
  reward: { color: C.gem, fontWeight: '900', fontSize: 15 },
});
