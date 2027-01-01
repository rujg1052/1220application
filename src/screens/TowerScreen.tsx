// 별등의 탑: 스토리 뒤 반복 콘텐츠. 층마다 적이 강해지고 5층마다 보스. 스태미나 없이, 처음 깬 층만 보상.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { towerMul, towerReward, towerStage } from '../game/tower';
import { Portrait } from '../game/Portrait';
import { Scene, SceneButton, shadow, TopBar } from '../scene';
import { C, RewardChips } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Tower'>;

export default function TowerScreen({ navigation }: Props) {
  const { party } = useGame();
  const insets = useSafeAreaInsets();
  const [best, setBest] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<number | null>(null);

  useEffect(() => {
    const load = () =>
      api
        .towerState()
        .then((r) => {
          setBest(r.best);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    load();
    return navigation.addListener('focus', load);
  }, [navigation]);

  const next = (best ?? 0) + 1;
  const floor = pick ?? next;
  const st = towerStage(floor);
  const floors = Array.from({ length: Math.min(next, 30) }, (_, i) => next - i).filter((f) => f >= 1);

  return (
    <Scene bg="adventure2" dim={0.6}>
      <TopBar title="별등의 탑" sub={best === null ? '' : `최고 ${best}층`} />
      {best === null && !error ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.text}>{error}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 70, paddingBottom: insets.bottom + 24, paddingHorizontal: 14, gap: 10 }}>
          <Text style={styles.help}>
            이야기를 마친 여행자를 위한 끝없는 탑. 층마다 적이 강해지고 5층마다 수호자가 기다려요. 스태미나는 쓰지 않고, 처음 오른 층에서만 보상을 받아요.
          </Text>
          <View style={styles.card}>
            <Text style={styles.floor}>{floor}층{floor % 5 === 0 ? ' · 수호자' : ''}</Text>
            <Text style={styles.text}>적 강함 ×{towerMul(floor).toFixed(2)} · 지형 {st.chapter}장</Text>
            {floor > (best ?? 0) ? (
              <View style={{ alignItems: 'center' }}>
                <RewardChips reward={towerReward(floor)} size="s" />
              </View>
            ) : (
              <Text style={styles.small}>이미 오른 층 · 연습용 (보상 없음)</Text>
            )}
            <View style={styles.party}>
              {party.map((id, i) => (
                <View key={id} style={{ alignItems: 'center' }}>
                  <Portrait id={id} size={i === 0 ? 44 : 36} />
                  <Text style={styles.small}>{i === 0 ? '리더' : '동료'}</Text>
                </View>
              ))}
              <Pressable onPress={() => navigation.navigate('Party')} style={styles.edit} testID="tower-party">
                <Text style={styles.editText}>파티 편성 ›</Text>
              </Pressable>
            </View>
            <SceneButton
              testID="tower-go"
              label={`${floor}층 도전`}
              color="#ffd34d"
              disabled={!party.length}
              onPress={() => navigation.navigate('Battle', { stageId: 0, floor })}
              style={{ alignSelf: 'stretch' }}
            />
          </View>
          <Text style={styles.section}>층 고르기</Text>
          <View style={styles.grid}>
            {floors.map((f) => (
              <Pressable key={f} onPress={() => setPick(f)} style={[styles.chip, f === floor && styles.chipOn, f % 5 === 0 && { borderColor: '#ff9a7a' }]}>
                <Text style={[styles.chipText, f === floor && { color: '#3a2300' }]}>{f}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  help: { color: '#ffffffcc', fontSize: 12, lineHeight: 17, ...shadow },
  card: { backgroundColor: '#17113add', borderRadius: 12, borderWidth: 2, borderColor: '#ffd34d55', padding: 14, gap: 8, alignItems: 'center' },
  floor: { color: '#ffe27a', fontSize: 26, fontWeight: '900' },
  text: { color: C.text, fontSize: 13, textAlign: 'center' },
  small: { color: C.sub, fontSize: 11, textAlign: 'center' },
  party: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginVertical: 4 },
  edit: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#ffffff18' },
  editText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  section: { color: C.text, fontSize: 14, fontWeight: '900', ...shadow },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { width: 44, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17113aaa', borderWidth: 2, borderColor: '#ffffff22' },
  chipOn: { backgroundColor: '#ffc93c', borderColor: '#7a4a00' },
  chipText: { color: '#fff', fontWeight: '900' },
});
