// 캐릭터: 대기실 장면에 고른 캐릭터가 크게 서 있고, 아래 가장자리에 보유 캐릭터 얼굴이 줄지어 있음.
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, CHARACTERS, RARITY_COLOR } from '../game/characters';
import { FRAG_RECRUIT, HARD_CHAR, MAX_BT, power } from '../game/economy';
import { api } from '../api';
import { Portrait } from '../game/Portrait';
import { C, Dot, Stars } from '../ui';
import { Chip, Scene, SceneButton, Shade, shadow, Standing, TopBar } from '../scene';

type Props = NativeStackScreenProps<RootStackParamList, 'Collection'>;
type Sort = 'power' | 'rarity' | 'level';

export default function CollectionScreen({ navigation }: Props) {
  const { state, owned, selectedId, select, apply } = useGame();
  const [busy, setBusy] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [sort, setSort] = useState<Sort>('power');
  const [viewId, setViewId] = useState<string | null>(selectedId);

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
  const c = viewId ? CHARACTER_BY_ID[viewId] : list[0];
  const o = c ? owned[c.id] : undefined;
  const thumb = 58;
  const stripH = thumb + 64;

  return (
    <Scene bg="roster">
      {c && (
        <View style={[styles.stand, { bottom: stripH + insets.bottom + height * 0.04 }]} pointerEvents="none">
          <Standing key={c.id} id={c.id} height={height * 0.52} maxWidth={width * 0.62} dark={!o} />
        </View>
      )}

      <TopBar title="캐릭터" sub={`보유 ${count}/${CHARACTERS.length}`} only={['credits', 'gems']} />

      {/* 오른쪽 위: 고른 캐릭터 정보 (칸 없이 글자만) */}
      {c && (
        <View style={[styles.info, { top: insets.top + 56 }]}>
          <Text style={[styles.rarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
          <Text style={styles.name}>{o ? c.name : '???'}</Text>
          {o ? (
            <>
              <Stars n={o.breakthrough} max={MAX_BT[c.rarity]} size={14} style={shadow} />
              <Text style={styles.meta}>Lv.{o.level}</Text>
              <Text style={styles.power}>전투력 {power(c, o).toLocaleString()}</Text>
              <Text style={styles.skill}>
                {c.skillName} · <Text style={styles.meta}>{c.skillDesc}</Text>
              </Text>
              <View style={styles.actions}>
                <SceneButton testID="roster-detail" small label="육성" onPress={() => navigation.navigate('CharacterDetail', { id: c.id })} />
                <SceneButton
                  small
                  label={selectedId === c.id ? '대표 캐릭터' : '대표로 정하기'}
                  color={C.quiet}
                  disabled={selectedId === c.id}
                  onPress={() => select(c.id)}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.meta}>아직 만나지 못했어요. 모집에서 만날 수 있어요.</Text>
              {state?.v3 && (
                <>
                  <Text style={styles.meta}>
                    조각 {state.items['frag_' + c.id] ?? 0}/{FRAG_RECRUIT}
                    {HARD_CHAR.includes(c.id) ? ' · 하드 스테이지에서 모아요' : ''}
                  </Text>
                  <View style={styles.actions}>
                    <SceneButton
                      small
                      label="조각으로 영입"
                      color="#c4b5fd"
                      disabled={busy || (state.items['frag_' + c.id] ?? 0) < FRAG_RECRUIT}
                      onPress={async () => {
                        setBusy(true);
                        try {
                          const r = await api.fragUse(c.id);
                          apply(r.state);
                        } catch (e) {
                          Alert.alert('영입할 수 없어요', e instanceof Error ? e.message : String(e));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </View>
                </>
              )}
            </>
          )}
        </View>
      )}

      {/* 아래 가장자리: 캐릭터 줄 */}
      <Shade side="bottom" height={stripH + insets.bottom + 60} />
      <View style={[styles.strip, { paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.sorts}>
          {(['power', 'rarity', 'level'] as Sort[]).map((s) => (
            <Chip key={s} label={s === 'power' ? '전투력순' : s === 'rarity' ? '등급순' : '레벨순'} on={sort === s} onPress={() => setSort(s)} />
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
          {list.map((ch) => {
            const oc = owned[ch.id];
            const canBt = !!oc && oc.shards > 0 && oc.breakthrough < MAX_BT[ch.rarity];
            const on = c?.id === ch.id;
            return (
              <Pressable
                key={ch.id}
                onPress={() => setViewId(ch.id)}
                onLongPress={() => oc && navigation.navigate('CharacterDetail', { id: ch.id })}
                style={[styles.thumb, { borderColor: on ? '#fff' : oc ? RARITY_COLOR[ch.rarity] : '#ffffff30' }, on && styles.thumbOn]}
              >
                <Portrait id={ch.id} size={thumb} locked={!oc} />
                <Text style={styles.thumbLv}>{oc ? `Lv.${oc.level}` : '미보유'}</Text>
                {selectedId === ch.id && (
                  <View style={styles.leader}>
                    <Text style={styles.leaderText}>대표</Text>
                  </View>
                )}
                <Dot show={canBt} style={{ top: -3, right: -3 }} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Scene>
  );
}

const styles = StyleSheet.create({
  stand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  info: { position: 'absolute', right: 14, left: '42%', alignItems: 'flex-end', gap: 2 },
  rarity: { fontWeight: '900', fontSize: 13, ...shadow },
  name: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'right', ...shadow },
  meta: { color: '#e0def0', fontSize: 12, fontWeight: '700', textAlign: 'right', ...shadow },
  power: { color: C.primary, fontSize: 15, fontWeight: '900', ...shadow },
  skill: { color: '#d7b8ff', fontSize: 12, fontWeight: '900', textAlign: 'right', marginTop: 4, ...shadow },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  strip: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 8 },
  sorts: { flexDirection: 'row', gap: 6, paddingHorizontal: 12 },
  thumbs: { gap: 8, paddingHorizontal: 12, paddingTop: 4 },
  thumb: { alignItems: 'center', borderWidth: 2, borderRadius: 8, padding: 2, backgroundColor: '#0b0a12aa' },
  thumbOn: { transform: [{ translateY: -4 }] },
  thumbLv: { color: '#fff', fontSize: 10, fontWeight: '900', marginTop: 1, ...shadow },
  leader: { position: 'absolute', top: 2, left: 2, backgroundColor: C.primary, borderRadius: 3, paddingHorizontal: 3 },
  leaderText: { color: C.ink, fontWeight: '900', fontSize: 9 },
});
