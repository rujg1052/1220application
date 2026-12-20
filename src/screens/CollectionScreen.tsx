import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTERS, RARITY_COLOR } from '../game/characters';
import { MAX_BT, power } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { C, Dot } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Collection'>;
type Sort = 'power' | 'rarity' | 'level';

export default function CollectionScreen({ navigation }: Props) {
  const { owned, selectedId } = useGame();
  const [sort, setSort] = useState<Sort>('power');

  const list = useMemo(() => {
    const rank = { SSR: 3, SR: 2, R: 1 };
    return [...CHARACTERS].sort((a, b) => {
      const oa = owned[a.id];
      const ob = owned[b.id];
      if (!!oa !== !!ob) return oa ? -1 : 1;
      if (sort === 'power') return power(b, ob) - power(a, oa);
      if (sort === 'level') return (ob?.level ?? 0) - (oa?.level ?? 0);
      return rank[b.rarity] - rank[a.rarity];
    });
  }, [owned, sort]);

  const count = Object.keys(owned).length;

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={styles.count}>
          보유 {count}/{CHARACTERS.length}
        </Text>
        <View style={{ flex: 1 }} />
        {(['power', 'rarity', 'level'] as Sort[]).map((s) => (
          <Pressable key={s} onPress={() => setSort(s)} style={[styles.sort, sort === s && styles.sortOn]}>
            <Text style={[styles.sortText, sort === s && { color: '#1b1d2b' }]}>
              {s === 'power' ? '전투력' : s === 'rarity' ? '등급' : '레벨'}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.grid}>
        {list.map((c) => {
          const o = owned[c.id];
          // 돌파할 수 있으면 빨간 점
          const canBt = !!o && o.shards > 0 && o.breakthrough < MAX_BT[c.rarity];
          return (
            <Pressable
              key={c.id}
              disabled={!o}
              onPress={() => navigation.navigate('CharacterDetail', { id: c.id })}
              style={[styles.card, { borderColor: o ? RARITY_COLOR[c.rarity] : C.border }]}
            >
              <Portrait id={c.id} size={92} locked={!o} />
              <Text style={[styles.rarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {o ? c.name : '???'}
              </Text>
              {o ? (
                <>
                  <Text style={styles.meta}>
                    Lv.{o.level} · {o.breakthrough}/{MAX_BT[c.rarity]}돌파
                  </Text>
                  <Text style={styles.power}>{power(c, o).toLocaleString()}</Text>
                </>
              ) : (
                <Text style={styles.meta}>미보유</Text>
              )}
              {selectedId === c.id && (
                <View style={styles.leader}>
                  <Text style={styles.leaderText}>출전</Text>
                </View>
              )}
              <Dot show={canBt} style={{ top: 4, right: 4 }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12 },
  count: { color: C.text, fontWeight: '900' },
  sort: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: C.panel },
  sortOn: { backgroundColor: C.primary },
  sortText: { color: C.sub, fontWeight: '800', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 12, paddingBottom: 24 },
  card: {
    width: '31%',
    alignItems: 'center',
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  rarity: { fontWeight: '900', fontSize: 11, marginTop: 4 },
  name: { color: C.text, fontWeight: '800', fontSize: 12 },
  meta: { color: C.sub, fontSize: 10, marginTop: 2 },
  power: { color: C.primary, fontSize: 12, fontWeight: '900' },
  leader: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: C.primary,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  leaderText: { color: '#1b1d2b', fontWeight: '900', fontSize: 10 },
});
