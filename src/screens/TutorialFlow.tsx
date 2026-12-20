// 처음 시작 → 오프닝 스토리 → 튜토리얼 전투 → 우편(보급품) → 첫 모집 → 마무리 스토리 → 로비
// 단계는 서버(profiles.tutorial)에 저장되어, 도중에 앱을 꺼도 이어서 진행돼요.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, PullResult } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { Mail, Reward, sumRewards } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { STORY } from '../game/story';
import BattleView from '../game/web/BattleView';
import { Button, C, RewardChips } from '../ui';
import StoryView from './StoryView';

const TUTORIAL_HERO = 'c01';
const TUTORIAL_STAGE = 1;

export default function TutorialFlow() {
  const { state, apply, select } = useGame();
  const step = state?.profile.tutorial ?? 0;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 첫 모집에서 나온 SSR (마무리 스토리용)
  const [ssrId, setSsrId] = useState<string | undefined>(() => {
    const ssr = state?.characters.find((c) => CHARACTER_BY_ID[c.id]?.rarity === 'SSR');
    return ssr?.id;
  });

  const advance = useCallback(
    async (from: number) => {
      setBusy(true);
      setError(null);
      try {
        const r = await api.tutorialAdvance(from);
        apply(r.state);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [apply]
  );

  if (!state) return null;

  let body: React.ReactNode = null;
  if (step === 0) body = <StoryView key="s0" lines={STORY.prologue} onDone={() => advance(0)} />;
  else if (step === 1) body = <TutorialBattle onWin={() => advance(1)} />;
  else if (step === 2) body = <MailStep busy={busy} onDone={() => advance(2)} />;
  else if (step === 3)
    body = (
      <GachaStep
        onDone={(results, next) => {
          const ssr = results.find((r) => r.rarity === 'SSR');
          if (ssr) {
            setSsrId(ssr.character_id);
            select(ssr.character_id);
          }
          apply(next);
        }}
      />
    );
  else if (step === 4)
    body = <StoryView key="s4" lines={STORY.afterGacha} ssrId={ssrId} onDone={() => advance(4)} />;

  return (
    <View style={styles.root}>
      {body}
      {(busy || error) && (
        <View style={styles.overlay}>
          {busy ? (
            <ActivityIndicator color={C.primary} size="large" />
          ) : (
            <View style={styles.card}>
              <Text style={styles.errorText}>{error}</Text>
              <Button label="다시 시도" onPress={() => advance(step)} style={{ alignSelf: 'stretch' }} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ---------- 1단계: 튜토리얼 전투 (루로 1-1, 스태미나·보상 없음) ----------
function TutorialBattle({ onWin }: { onWin: () => void }) {
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<null | boolean>(null);

  const onFinish = useCallback(async (r: { won: boolean }) => {
    setResult(r.won);
  }, []);

  return (
    <View style={styles.root}>
      <BattleView
        heroId={TUTORIAL_HERO}
        stageId={TUTORIAL_STAGE}
        attempt={attempt}
        onFinish={onFinish}
        dom={{ style: { flex: 1 }, scrollEnabled: false, bounces: false } as never}
      />
      <SafeAreaView style={styles.hintWrap} edges={['top']} pointerEvents="none">
        <View style={styles.hint}>
          <Text style={styles.hintText}>튜토리얼 · 왼쪽을 끌어 이동, 오른쪽 아래 버튼으로 공격</Text>
        </View>
      </SafeAreaView>
      {result !== null && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={[styles.title, { color: result ? C.primary : C.danger }]}>
              {result ? '승리!' : '쓰러졌어요…'}
            </Text>
            <Text style={styles.text}>
              {result ? '안개 속 적들을 물리쳤어요.' : '괜찮아요. 적과 거리를 두고, 스킬을 아끼지 마세요!'}
            </Text>
            {result ? (
              <Button label="계속" onPress={onWin} style={{ alignSelf: 'stretch' }} />
            ) : (
              <View style={styles.row}>
                <Button
                  label="다시 도전"
                  onPress={() => {
                    setResult(null);
                    setAttempt((a) => a + 1);
                  }}
                  style={{ flex: 1 }}
                />
                <Button label="넘어가기" color="#8fb3ff" onPress={onWin} style={{ flex: 1 }} />
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

// ---------- 2단계: 스토리 → 우편함에서 보급품 받기 ----------
function MailStep({ busy, onDone }: { busy: boolean; onDone: () => void }) {
  const { apply } = useGame();
  const [phase, setPhase] = useState<'story' | 'mail'>('story');
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [got, setGot] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (phase !== 'mail') return;
    api.mailList().then(setMails, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, [phase]);

  if (phase === 'story') return <StoryView key="s2" lines={STORY.afterBattle} onDone={() => setPhase('mail')} />;

  const unclaimed = mails?.filter((m) => !m.claimed) ?? [];
  const claim = async () => {
    setClaiming(true);
    setError(null);
    try {
      const r = await api.mailClaim(null);
      apply(r.state);
      setMails(r.mails);
      setGot(sumRewards(r.rewards));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setClaiming(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, styles.center]}>
      <Text style={styles.heading}>우편함</Text>
      <Text style={styles.sub}>성채에 도착한 보급품이에요.</Text>
      {error && <Text style={styles.errorText}>{error}</Text>}
      {!mails ? (
        <ActivityIndicator color={C.primary} style={{ margin: 30 }} />
      ) : got ? (
        <View style={styles.card}>
          <Text style={styles.title}>받았어요!</Text>
          <RewardChips reward={got} />
          <Button label="계속" onPress={onDone} disabled={busy} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <View style={styles.card}>
          {unclaimed.length === 0 ? (
            <Text style={styles.text}>새 우편이 없어요.</Text>
          ) : (
            unclaimed.map((m) => (
              <View key={m.id} style={styles.mail}>
                <Text style={styles.mailTitle}>{m.title}</Text>
                {m.body ? <Text style={styles.small}>{m.body}</Text> : null}
                <RewardChips reward={m.rewards} size="s" />
              </View>
            ))
          )}
          {unclaimed.length > 0 ? (
            <Button label="모두 받기" onPress={claim} disabled={claiming} style={{ alignSelf: 'stretch' }} />
          ) : (
            <Button label="계속" onPress={onDone} disabled={busy} style={{ alignSelf: 'stretch' }} />
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

// ---------- 3단계: 스토리 → 부름의 종(무료 10회, SSR 보장) → 결과 ----------
function GachaStep({ onDone }: { onDone: (results: PullResult[], next: NonNullable<ReturnType<typeof useGame>['state']>) => void }) {
  const [phase, setPhase] = useState<'story' | 'bell' | 'result'>('story');
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.tutorialGacha>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ringing, setRinging] = useState(false);
  const swing = useRef(new Animated.Value(0)).current;
  const [revealed, setRevealed] = useState(0);

  // 종이 살랑살랑
  useEffect(() => {
    if (phase !== 'bell') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(swing, { toValue: -1, duration: 1400, useNativeDriver: true }),
        Animated.timing(swing, { toValue: 0, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [phase, swing]);

  // 결과 카드가 하나씩 뒤집힘
  useEffect(() => {
    if (phase !== 'result' || !res) return;
    setRevealed(0);
    const t = setInterval(() => {
      setRevealed((n) => {
        if (n >= res.results.length) {
          clearInterval(t);
          return n;
        }
        return n + 1;
      });
    }, 180);
    return () => clearInterval(t);
  }, [phase, res]);

  if (phase === 'story') return <StoryView key="s3" lines={STORY.beforeGacha} onDone={() => setPhase('bell')} />;

  const ring = async () => {
    setRinging(true);
    setError(null);
    try {
      const r = await api.tutorialGacha();
      setRes(r);
      setPhase('result');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRinging(false);
    }
  };

  if (phase === 'bell' || !res) {
    const rotate = swing.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });
    return (
      <SafeAreaView style={[styles.root, styles.center, { backgroundColor: '#1a1424' }]}>
        <Text style={styles.heading}>부름의 종</Text>
        <Text style={styles.sub}>별빛이 닿은 영웅을 불러와요</Text>
        <Animated.View style={[styles.bell, { transform: [{ rotate }] }]}>
          <View style={styles.bellTop} />
          <View style={styles.bellBody} />
          <View style={styles.bellLip} />
          <View style={styles.bellClapper} />
        </Animated.View>
        <Text style={styles.blessing}>첫 모집 축복 · 10회 무료 · SSR 1명 보장</Text>
        {error && <Text style={styles.errorText}>{error}</Text>}
        <Button
          label={ringing ? '울리는 중…' : '종 울리기 (무료 10회)'}
          onPress={ring}
          disabled={ringing}
          style={{ alignSelf: 'stretch', marginHorizontal: 24 }}
        />
      </SafeAreaView>
    );
  }

  const allShown = revealed >= res.results.length;
  return (
    <SafeAreaView style={[styles.root, styles.center, { backgroundColor: '#1a1424' }]}>
      <Text style={styles.heading}>모집 결과</Text>
      <Pressable style={styles.grid} onPress={() => setRevealed(res.results.length)}>
        {res.results.map((r, i) => {
          const c = CHARACTER_BY_ID[r.character_id];
          const open = i < revealed;
          return (
            <View
              key={i}
              style={[
                styles.cell,
                { borderColor: open ? RARITY_COLOR[r.rarity] : C.border },
                open && r.rarity === 'SSR' && styles.ssrCell,
              ]}
            >
              {open ? (
                <>
                  <Portrait id={r.character_id} size={52} />
                  <Text style={[styles.rarity, { color: RARITY_COLOR[r.rarity] }]}>{r.rarity}</Text>
                  <Text style={styles.cellName} numberOfLines={1}>
                    {c?.name.split(' ').pop()}
                  </Text>
                </>
              ) : (
                <Text style={styles.back}>?</Text>
              )}
            </View>
          );
        })}
      </Pressable>
      <Button
        label={allShown ? '계속' : '모두 보기'}
        onPress={() => (allShown ? onDone(res.results, res.state) : setRevealed(res.results.length))}
        style={{ alignSelf: 'stretch', marginHorizontal: 24 }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 16 },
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
    maxWidth: 380,
    backgroundColor: C.panel,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    gap: 12,
    alignItems: 'center',
  },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  title: { color: C.primary, fontSize: 26, fontWeight: '900' },
  heading: { color: C.text, fontSize: 24, fontWeight: '900' },
  sub: { color: C.sub, fontSize: 13 },
  text: { color: C.text, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  small: { color: C.sub, fontSize: 12, lineHeight: 18 },
  errorText: { color: C.danger, textAlign: 'center' },
  hintWrap: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  hint: { marginTop: 36, backgroundColor: '#00000088', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  hintText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  mail: {
    alignSelf: 'stretch',
    gap: 6,
    backgroundColor: C.panelLight,
    borderRadius: 12,
    padding: 12,
  },
  mailTitle: { color: C.text, fontWeight: '900', fontSize: 15 },
  bell: { alignItems: 'center', marginVertical: 24 },
  bellTop: { width: 22, height: 16, borderRadius: 8, borderWidth: 4, borderColor: '#d9c27a', marginBottom: -2 },
  bellBody: {
    width: 120,
    height: 120,
    backgroundColor: '#e8d48a',
    borderTopLeftRadius: 60,
    borderTopRightRadius: 60,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  bellLip: { width: 150, height: 18, backgroundColor: '#c9a94f', borderRadius: 9, marginTop: -4 },
  bellClapper: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#8a6d2b', marginTop: 2 },
  blessing: { color: C.primary, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 380 },
  cell: {
    width: 66,
    height: 96,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: C.panel,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  ssrCell: { backgroundColor: '#3a2f14', shadowColor: '#f0b429', shadowOpacity: 0.9, shadowRadius: 10, elevation: 8 },
  rarity: { fontSize: 11, fontWeight: '900' },
  cellName: { color: C.text, fontSize: 11, fontWeight: '700' },
  back: { color: C.sub, fontSize: 28, fontWeight: '900' },
});
