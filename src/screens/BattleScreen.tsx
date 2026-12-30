import { LoadingScene } from '../LoadingScene';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { afterBattle, bondOf, noteBattle, TIRED } from '../game/bond';
import { growthMul, hardChar, fragName, hardParSeconds, parSeconds, Reward, TIRED_ATK } from '../game/economy';
import { STAGES } from '../game/stages';
import BattleView, { type BattleEvent } from '../game/web/BattleView';
import { BattleCast, BattleCastHandle } from './BattleCast';
import { CHAPTER_END, loadSeen, markSeen } from '../game/mainStory';
import StoryView from './StoryView';
import { Button, C, RewardChips, Stars } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Battle'>;

type Phase =
  | { kind: 'starting' }
  | { kind: 'playing'; runId: number }
  | { kind: 'sending' }
  | { kind: 'result'; won: boolean; ms: number; hpPct: number; stars?: number; reward?: Reward; refund?: number; affGems?: number }
  | { kind: 'error'; message: string };

export default function BattleScreen({ route, navigation }: Props) {
  const { selectedId, owned, apply } = useGame();
  const stage = STAGES.find((s) => s.id === route.params.stageId) ?? STAGES[0];
  const hard = !!route.params.hard;
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' });
  const runRef = useRef<number | null>(null);
  // 장 마지막 스테이지를 처음 깨면 마무리 이야기
  const [ending, setEnding] = useState<'ready' | 'playing' | null>(null);
  const endKey = `e${stage.id}`;

  const o = selectedId ? owned[selectedId] : undefined;
  // 전투 중 성장 정보가 바뀌어도 배율은 시작 때 값으로 고정
  const [tired] = useState(() => !!selectedId && bondOf(selectedId).fatigue >= TIRED);
  const [mul] = useState(() => {
    const m = growthMul(o ?? { level: 1, breakthrough: 0, weapon_level: 0 });
    // 지친 캐릭터는 공격력 -10%
    return tired ? { ...m, atk: m.atk * TIRED_ATK } : m;
  });

  // 출격: 서버가 스태미나를 쓰고 전투 번호를 줌
  const start = useCallback(async () => {
    setPhase({ kind: 'starting' });
    try {
      if (!selectedId) throw new Error('출전할 캐릭터가 없어요.');
      const r = await api.stageStart(stage.id, selectedId, hard);
      apply(r.state);
      runRef.current = r.run_id;
      setAttempt((a) => a + 1);
      setPhase({ kind: 'playing', runId: r.run_id });
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }, [stage.id, apply, selectedId, hard]);

  useEffect(() => {
    start();
  }, [start]);

  // 초상·컷인: 전투 쪽 알림을 받아 표정을 바꿈
  const cast = useRef<BattleCastHandle>(null);
  const onEvent = useCallback(async (e: BattleEvent) => cast.current?.event(e), []);

  // 웹뷰(Phaser) 쪽에서 전투가 끝나면 불림
  const onFinish = useCallback(
    async (r: { won: boolean; ms: number; hpPct: number }) => {
      const run = runRef.current;
      if (run === null) return;
      runRef.current = null;
      setPhase({ kind: 'sending' });
      try {
        const res = await api.stageFinish(run, r.won, r.ms, r.hpPct);
        apply(res.state);
        if (selectedId) {
          afterBattle(selectedId, r.won);
          noteBattle(selectedId, r.won, r.hpPct / 100); // 로비에서 전투 이야기·다친 표정
        }
        if (r.won && !hard && CHAPTER_END[stage.id]) {
          loadSeen().then((seen) => !seen.has(endKey) && setEnding('ready'));
        }
        setPhase({ kind: 'result', ...r, stars: res.stars, reward: res.reward, refund: res.refund, affGems: res.aff_gems });
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    },
    [apply, selectedId, hard, stage.id, endKey]
  );

  if (!selectedId) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>출전할 캐릭터가 없어요.</Text>
      </View>
    );
  }

  const leave = () => {
    // 전투 도중 나가면 패배로 처리(스태미나 절반 돌려받음)
    const run = runRef.current;
    if (run !== null) {
      runRef.current = null;
      api.stageFinish(run, false, 0, 0).then((r) => apply(r.state)).catch(() => {});
    }
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      {attempt > 0 && (
        <BattleView
          heroId={selectedId}
          stageId={stage.id}
          hard={hard}
          attempt={attempt}
          hpMul={mul.hp}
          atkMul={mul.atk}
          cdMul={mul.skillCd}
          onFinish={onFinish}
          onEvent={onEvent}
          dom={{ style: { flex: 1 }, scrollEnabled: false, bounces: false } as never}
        />
      )}

      {attempt > 0 && selectedId && <BattleCast key={attempt} ref={cast} heroId={selectedId} bottom={22} />}

      <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
        <Pressable onPress={leave} style={styles.exit} hitSlop={10}>
          <Text style={styles.exitText}>✕</Text>
        </Pressable>
        {tired && <Text style={styles.tired}>지쳐 있어서 공격력 -10%</Text>}
      </SafeAreaView>

      {phase.kind === 'starting' && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
          <LoadingScene message="출격 준비 중…" />
        </View>
      )}
      {phase.kind === 'sending' && (
        <View style={styles.overlay}>
          <ActivityIndicator color={C.primary} size="large" />
          <Text style={styles.text}>결과 확인 중…</Text>
        </View>
      )}

      {phase.kind === 'error' && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={[styles.title, { color: C.danger }]}>진행할 수 없어요</Text>
            <Text style={styles.text}>{phase.message}</Text>
            <Button label="돌아가기" onPress={() => navigation.goBack()} style={{ alignSelf: 'stretch' }} />
          </View>
        </View>
      )}

      {phase.kind === 'result' && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={[styles.title, { color: phase.won ? C.primary : C.danger }]}>
              {phase.won ? '클리어!' : '쓰러졌어요…'}
            </Text>
            <Text style={styles.text}>
              {stage.name} · {Math.round(phase.ms / 1000)}초 · 체력 {Math.round(phase.hpPct)}%
            </Text>
            {phase.won && phase.stars !== undefined && (
              <>
                <Stars n={phase.stars} size={34} />
                <Text style={styles.small}>
                  ① 클리어 ② 체력 50% 이상 ③ {hard ? hardParSeconds(stage.id) : parSeconds(stage.id)}초 안에
                </Text>
              </>
            )}
            {phase.reward && <RewardChips reward={phase.reward} />}
            {phase.affGems ? <Text style={[styles.small, { color: '#ff8fb3' }]}>♥ 호감도 단계가 올라 보석 {phase.affGems}를 받았어요!</Text> : null}
            {hard && phase.won ? <Text style={styles.small}>{fragName(hardChar(stage.id))} 조각은 캐릭터 정보에서 쓸 수 있어요.</Text> : null}
            {!phase.won && phase.refund ? (
              <Text style={styles.small}>스태미나 {phase.refund}를 돌려받았어요. 캐릭터를 키우고 다시 도전해요!</Text>
            ) : null}
            <View style={styles.buttons}>
              <Button label="다시 하기" onPress={start} style={{ flex: 1 }} />
              {ending === 'ready' ? (
                <Button label="이야기 보기" color={C.gem} onPress={() => setEnding('playing')} style={{ flex: 1 }} />
              ) : (
                <Button label="나가기" color={C.quiet} onPress={() => navigation.goBack()} style={{ flex: 1 }} />
              )}
            </View>
          </View>
        </View>
      )}

      {ending === 'playing' && CHAPTER_END[stage.id] && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}>
          <StoryView
            lines={CHAPTER_END[stage.id]}
            onDone={() => {
              markSeen(endKey);
              setEnding(null);
              navigation.goBack();
            }}
          />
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
  tired: { alignSelf: 'flex-start', marginLeft: 10, marginTop: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden', backgroundColor: '#000000aa', color: '#ff9a7a', fontSize: 11, fontWeight: '800' },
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
    gap: 12,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#17113af5',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#0f0b26',
    padding: 22,
    gap: 10,
    alignItems: 'center',
  },
  title: { fontSize: 28, fontWeight: '900' },
  text: { color: C.text, fontSize: 14, textAlign: 'center' },
  small: { color: C.sub, fontSize: 12, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
});
