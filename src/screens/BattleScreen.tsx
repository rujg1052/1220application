import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { claimStageReward } from '../api';
import { useGame } from '../game/GameContext';
import { STAGES } from '../game/stages';
import BattleView from '../game/web/BattleView';
import { Button, C } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Battle'>;

type Result = { won: boolean; ms: number };
type Reward = { status: 'idle' | 'sending' | 'done' | 'error'; message?: string };

export default function BattleScreen({ route, navigation }: Props) {
  const { selectedId, setGems } = useGame();
  const stage = STAGES.find((s) => s.id === route.params.stageId) ?? STAGES[0];
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [reward, setReward] = useState<Reward>({ status: 'idle' });

  // 웹뷰(Phaser) 쪽에서 전투가 끝나면 불림
  const onFinish = useCallback(
    async (r: Result) => {
      setResult(r);
      if (!r.won) return;
      setReward({ status: 'sending' });
      try {
        const gems = await claimStageReward(stage.id, r.ms);
        setGems(gems);
        setReward({ status: 'done', message: `보석 +${stage.reward}` });
      } catch (e) {
        setReward({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    },
    [stage, setGems]
  );

  const retry = () => {
    setResult(null);
    setReward({ status: 'idle' });
    setAttempt((a) => a + 1);
  };

  if (!selectedId) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>출전할 캐릭터가 없어요.</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <BattleView
        heroId={selectedId}
        stageId={stage.id}
        attempt={attempt}
        onFinish={onFinish}
        dom={{ style: { flex: 1 }, scrollEnabled: false, bounces: false } as never}
      />

      <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
        <Pressable onPress={() => navigation.goBack()} style={styles.exit} hitSlop={10}>
          <Text style={styles.exitText}>✕</Text>
        </Pressable>
      </SafeAreaView>

      {result && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={[styles.title, { color: result.won ? C.primary : C.danger }]}>
              {result.won ? '클리어!' : '쓰러졌어요…'}
            </Text>
            <Text style={styles.text}>
              {stage.id}. {stage.name} · {Math.round(result.ms / 1000)}초
            </Text>
            {result.won && (
              <Text style={[styles.reward, reward.status === 'error' && { color: C.danger }]}>
                {reward.status === 'sending' ? '보상 받는 중…' : reward.message ?? ''}
              </Text>
            )}
            <View style={styles.buttons}>
              <Button label="다시 하기" onPress={retry} style={{ flex: 1 }} />
              <Button label="나가기" color="#8fb3ff" onPress={() => navigation.goBack()} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  topBar: { position: 'absolute', left: 0, right: 0, top: 0 },
  exit: {
    marginTop: 30,
    marginLeft: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#00000066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#000000aa',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: C.panel,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 22,
    gap: 10,
    alignItems: 'center',
  },
  title: { fontSize: 28, fontWeight: '900' },
  text: { color: C.text, fontSize: 14 },
  reward: { color: C.gem, fontSize: 18, fontWeight: '900' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
});
