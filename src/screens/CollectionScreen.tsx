import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../game/GameContext';
import { CHARACTERS, HERO_PIXELS, RARITY_COLOR, heroPalette } from '../game/characters';
import { Sprite } from '../game/Sprite';
import { C } from '../ui';

const SILHOUETTE: Record<string, string> = { H: '#3a3d55', S: '#3a3d55', E: '#3a3d55', O: '#3a3d55', A: '#3a3d55', L: '#3a3d55' };

export default function CollectionScreen() {
  const { owned, selectedId, select } = useGame();

  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.body}>
      <Text style={styles.hint}>캐릭터를 누르면 모험에 데려갈 캐릭터로 정해져요.</Text>
      {CHARACTERS.map((c) => {
        const count = owned[c.id] ?? 0;
        const has = count > 0;
        const selected = selectedId === c.id && has;
        return (
          <Pressable
            key={c.id}
            disabled={!has}
            onPress={() => select(c.id)}
            style={[
              styles.row,
              { borderColor: selected ? C.primary : C.border },
              !has && { opacity: 0.6 },
            ]}
          >
            <Sprite pixels={HERO_PIXELS} palette={has ? heroPalette(c) : SILHOUETTE} size={56} />
            <View style={styles.info}>
              <View style={styles.nameLine}>
                <Text style={[styles.rarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
                <Text style={styles.name}>{has ? c.name : '???'}</Text>
                {has && <Text style={styles.count}>×{count}</Text>}
              </View>
              {has ? (
                <>
                  <Text style={styles.stats}>
                    체력 {c.hp} · 공격 {c.atk} · 이동 {c.speed} · 사거리 {c.range}
                  </Text>
                  <Text style={styles.skill}>
                    {c.skillName} ({c.skillCd}초): {c.skillDesc}
                  </Text>
                </>
              ) : (
                <Text style={styles.stats}>아직 만나지 못한 동료</Text>
              )}
            </View>
            {selected && <Text style={styles.selected}>출전</Text>}
          </Pressable>
        );
      })}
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
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 2,
    padding: 10,
    gap: 12,
  },
  info: { flex: 1, gap: 3 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rarity: { fontWeight: '900', fontSize: 13 },
  name: { color: C.text, fontWeight: '800', fontSize: 15, flexShrink: 1 },
  count: { color: C.sub, fontSize: 13 },
  stats: { color: C.sub, fontSize: 12 },
  skill: { color: '#cfd3ea', fontSize: 12 },
  selected: { color: C.primary, fontWeight: '900', fontSize: 13 },
});
