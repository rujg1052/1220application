import { LoadingScene } from '../LoadingScene';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api, starRule } from '../api';
import { useGame } from '../game/GameContext';
import { afterPartyBattle, bondOf, noteBattle, TIRED } from '../game/bond';
import { growthMul, hardChar, fragName, hardParSeconds, parSeconds, Reward, TIRED_ATK } from '../game/economy';
import { STAGES } from '../game/stages';
import { HIT_STAR_LIMIT } from '../game/engine';
import { towerStage } from '../game/tower';
import { CHARACTER_BY_ID } from '../game/characters';
import BattleView, { type BattleEvent } from '../game/web/BattleView';
import { BattleCast, BattleCastHandle } from './BattleCast';
import { CHAPTER_END, loadSeen, markSeen } from '../game/mainStory';
import StoryView from './StoryView';
import { Frame } from '../frames';
import { HUD } from '../game/artIndex';
import { Button, C, RewardChips, Stars } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Battle'>;

type Phase =
  | { kind: 'starting' }
  | { kind: 'playing'; runId: number }
  | { kind: 'sending' }
  | { kind: 'result'; won: boolean; ms: number; hpPct: number; hits: number; stars?: number; reward?: Reward; refund?: number; affGems?: number; best?: number }
  | { kind: 'error'; message: string };

export default function BattleScreen({ route, navigation }: Props) {
  const { selectedId, party: liveParty, owned, apply } = useGame();
  const floor = route.params.floor;
  const stage = floor ? towerStage(floor) : (STAGES.find((s) => s.id === route.params.stageId) ?? STAGES[0]);
  const hard = !floor && !!route.params.hard;
  // 파티는 출격 때 값으로 고정 (리더가 맨 앞)
  const [party] = useState(() => (liveParty.length ? liveParty : selectedId ? [selectedId] : []));
  const [rule, setRule] = useState(starRule());
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' });
  const runRef = useRef<number | null>(null);
  // 장 마지막 스테이지를 처음 깨면 마무리 이야기
  const [ending, setEnding] = useState<'ready' | 'playing' | null>(null);
  const endKey = `e${stage.id}`;

  // 전투 중 성장 정보가 바뀌어도 배율은 시작 때 값으로 고정
  const [tiredIds] = useState(() => party.filter((id) => bondOf(id).fatigue >= TIRED));
  const [muls] = useState(() =>
    party.map((id) => {
      const m = growthMul(owned[id] ?? { level: 1, breakthrough: 0, weapon_level: 0 });
      // 지친 캐릭터는 공격력 -10%
      return { hp: m.hp, atk: tiredIds.includes(id) ? m.atk * TIRED_ATK : m.atk, cd: m.skillCd };
    })
  );
  const tired = tiredIds.length > 0;
  const leaderId = party[0];

  // 출격: 서버가 스태미나를 쓰고 전투 번호를 줌
  const start = useCallback(async () => {
    setPhase({ kind: 'starting' });
    try {
      if (!party.length) throw new Error('출전할 캐릭터가 없어요.');
      if (floor) {
        const r = await api.towerStart(floor, party);
        runRef.current = r.run_id;
      } else {
        const r = await api.stageStart(stage.id, party, hard);
        apply(r.state);
        runRef.current = r.run_id;
      }
      setRule(starRule());
      setAttempt((a) => a + 1);
      setPhase({ kind: 'playing', runId: runRef.current ?? 0 });
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.id, apply, floor, hard]);

  useEffect(() => {
    start();
  }, [start]);

  // 초상·컷인: 전투 쪽 알림을 받아 표정을 바꿈
  const cast = useRef<BattleCastHandle>(null);
  const onEvent = useCallback(async (e: BattleEvent) => cast.current?.event(e), []);

  // 웹뷰(Phaser) 쪽에서 전투가 끝나면 불림
  const onFinish = useCallback(
    async (r: { won: boolean; ms: number; hpPct: number; hits: number }) => {
      const run = runRef.current;
      if (run === null) return;
      runRef.current = null;
      setPhase({ kind: 'sending' });
      try {
        if (floor) {
          const res = await api.towerFinish(run, r.won, r.ms);
          apply(res.state);
          setPhase({ kind: 'result', ...r, reward: res.reward, best: res.best });
          return;
        }
        const res = await api.stageFinish(run, r.won, r.ms, r.hpPct, r.hits);
        apply(res.state);
        afterPartyBattle(party, r.won, Object.keys(owned));
        noteBattle(party[0], r.won, r.hpPct / 100); // 로비에서 전투 이야기·다친 표정
        if (r.won && !hard && CHAPTER_END[stage.id]) {
          loadSeen().then((seen) => !seen.has(endKey) && setEnding('ready'));
        }
        setPhase({ kind: 'result', ...r, stars: res.stars, reward: res.reward, refund: res.refund, affGems: res.aff_gems });
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apply, hard, stage.id, endKey, floor]
  );

  if (!leaderId) {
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
      if (floor) api.towerFinish(run, false, 0).catch(() => {});
      else api.stageFinish(run, false, 0, 0, 99).then((r) => apply(r.state)).catch(() => {});
    }
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      {attempt > 0 && (
        <BattleView
          heroIds={party}
          stageId={stage.id}
          floor={floor}
          hard={hard}
          attempt={attempt}
          muls={muls}
          starRule={rule}
          onFinish={onFinish}
          onEvent={onEvent}
          dom={{ style: { flex: 1 }, scrollEnabled: false, bounces: false } as never}
        />
      )}

      {attempt > 0 && <BattleCast key={attempt} ref={cast} heroId={leaderId} bottom={22} />}

      <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
        <Pressable onPress={leave} style={styles.exit} hitSlop={10}>
          <Image source={HUD.stick.src} style={{ position: 'absolute', width: 38, height: 38 }} />
          <Text style={styles.exitText}>✕</Text>
        </Pressable>
        {tired && <Text style={styles.tired}>지침: {tiredIds.map((id) => CHARACTER_BY_ID[id]?.name ?? id).join(', ')} 공격력 -10%</Text>}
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
            <Frame name="panel" />
            <Text style={[styles.title, { color: C.danger }]}>진행할 수 없어요</Text>
            <Text style={styles.text}>{phase.message}</Text>
            <Button label="돌아가기" onPress={() => navigation.goBack()} style={{ alignSelf: 'stretch' }} />
          </View>
        </View>
      )}

      {phase.kind === 'result' && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Frame name="panel" />
            <Text style={[styles.title, { color: phase.won ? C.primary : C.danger }]}>
              {phase.won ? '클리어!' : '쓰러졌어요…'}
            </Text>
            <Text style={styles.text}>
              {stage.name} · {Math.round(phase.ms / 1000)}초 · {rule === 'hits' ? `리더 피격 ${phase.hits}회` : `체력 ${Math.round(phase.hpPct)}%`}
            </Text>
            {floor && phase.won ? (
              <Text style={styles.small}>{phase.reward ? `${floor}층 첫 돌파 보상!` : '이미 돌파한 층이라 보상은 없어요.'} 최고 {phase.best ?? floor}층</Text>
            ) : null}
            {phase.won && phase.stars !== undefined && (
              <>
                <Stars n={phase.stars} size={34} />
                <Text style={styles.small}>
                  ① 클리어 ② {rule === 'hits' ? `리더 피격 ${HIT_STAR_LIMIT}회 이하` : '체력 50% 이상'} ③ {hard ? hardParSeconds(stage.id) : parSeconds(stage.id)}초 안에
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
              {floor && phase.won ? (
                <Button label={`${floor + 1}층으로`} onPress={() => navigation.replace('Battle', { stageId: 0, floor: floor + 1 })} style={{ flex: 1 }} />
              ) : (
                <Button label="다시 하기" onPress={start} style={{ flex: 1 }} />
              )}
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
    padding: 26,
    gap: 10,
    alignItems: 'center',
  },
  title: { fontSize: 28, fontWeight: '900' },
  text: { color: C.text, fontSize: 14, textAlign: 'center' },
  small: { color: C.sub, fontSize: 12, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
});
