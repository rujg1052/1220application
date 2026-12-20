import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api } from '../api';
import { useGame, useStamina } from '../game/GameContext';
import { CHARACTER_BY_ID } from '../game/characters';
import { firstClearGems, parSeconds, power, Reward, STAMINA_COST, stageReward } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { CHAPTERS, STAGES } from '../game/stages';
import { Button, C, Popup, RewardChips, Stars } from '../ui';
import { ResourceBar } from './HomeScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'Adventure'>;

export default function AdventureScreen({ navigation }: Props) {
  const { state, owned, selectedId, apply } = useGame();
  const stamina = useStamina();
  const [busy, setBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openStage, setOpenStage] = useState<number | null>(null);

  if (!state) return null;
  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : null;
  const stars = (id: number) => state.stages[String(id)] ?? 0;
  const unlocked = (id: number) => id === 1 || stars(id - 1) > 0;

  const sweep = async (stage: number, times: number) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.stageSweep(stage, times);
      apply(r.state);
      setSweepResult(r.reward);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        {hero && (
          <Pressable style={styles.heroRow} onPress={() => navigation.navigate('Collection')}>
            <Portrait id={hero.id} size={40} />
            <View>
              <Text style={styles.heroName}>{hero.name}</Text>
              <Text style={styles.small}>
                전투력 {power(hero, owned[hero.id]).toLocaleString()} · 바꾸기
              </Text>
            </View>
          </Pressable>
        )}
        <ResourceBar />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}

      <ScrollView contentContainerStyle={styles.body}>
        {CHAPTERS.map((ch) => (
          <View key={ch.id} style={{ gap: 10 }}>
            <Text style={styles.chapter}>{ch.name}</Text>
            {STAGES.filter((s) => s.chapter === ch.id).map((s) => {
              const st = stars(s.id);
              const open = unlocked(s.id);
              const expanded = openStage === s.id;
              return (
                <Pressable
                  key={s.id}
                  disabled={!open}
                  onPress={() => setOpenStage(expanded ? null : s.id)}
                  style={[styles.stage, !open && { opacity: 0.4 }, expanded && { borderColor: C.primary }]}
                >
                  <View style={styles.stageHead}>
                    <View style={styles.num}>
                      <Text style={styles.numText}>
                        {ch.id}-{((s.id - 1) % 5) + 1}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stageName}>{s.name}</Text>
                      <Text style={styles.small}>{open ? (st ? '클리어' : '첫 클리어 보너스 있음') : '잠김'}</Text>
                    </View>
                    <Stars n={st} />
                  </View>

                  {expanded && (
                    <View style={styles.detail}>
                      <Text style={styles.small}>
                        별 조건: ① 클리어 ② 체력 50% 이상 ③ {parSeconds(s.id)}초 안에
                      </Text>
                      <Text style={styles.label}>보상</Text>
                      <RewardChips reward={stageReward(s.id)} size="s" />
                      {st === 0 && (
                        <Text style={[styles.small, { color: C.gem }]}>
                          첫 클리어 보석 {firstClearGems(s.id)} · 첫 별 3개 보석 50
                        </Text>
                      )}
                      <View style={styles.row}>
                        <Button
                          small
                          label={`출격 · 스태미나 ${STAMINA_COST}`}
                          disabled={!hero || stamina.value < STAMINA_COST}
                          onPress={() => navigation.navigate('Battle', { stageId: s.id })}
                          style={{ flex: 1.4 }}
                        />
                        {st >= 3 && (
                          <>
                            <Button
                              small
                              label="소탕 1"
                              color="#8fb3ff"
                              disabled={busy || stamina.value < STAMINA_COST}
                              onPress={() => sweep(s.id, 1)}
                              style={{ flex: 1 }}
                            />
                            <Button
                              small
                              label="소탕 5"
                              color="#8fb3ff"
                              disabled={busy || stamina.value < STAMINA_COST * 5}
                              onPress={() => sweep(s.id, 5)}
                              style={{ flex: 1 }}
                            />
                          </>
                        )}
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text style={styles.small}>스태미나는 3분마다 1씩 차요. 패배하면 절반을 돌려받아요.</Text>
      </ScrollView>

      <Popup visible={!!sweepResult} title="소탕 완료" onClose={() => setSweepResult(null)}>
        {sweepResult && <RewardChips reward={sweepResult} />}
      </Popup>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 8,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  heroName: { color: C.text, fontWeight: '900' },
  body: { padding: 12, gap: 18, paddingBottom: 30 },
  chapter: { color: C.primary, fontSize: 18, fontWeight: '900' },
  stage: {
    backgroundColor: C.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    gap: 10,
  },
  stageHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: C.panelLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { color: C.text, fontWeight: '900' },
  stageName: { color: C.text, fontWeight: '900', fontSize: 16 },
  detail: { gap: 8, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10 },
  label: { color: C.text, fontWeight: '800', fontSize: 12 },
  small: { color: C.sub, fontSize: 12 },
  error: { color: C.danger, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
