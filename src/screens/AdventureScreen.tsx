// 모험: 지도 장면 위에 스테이지 마디가 길로 이어져 있음. 마디를 누르면 아래에 출격 정보가 떠오름.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api } from '../api';
import { useGame, useStamina } from '../game/GameContext';
import { CHARACTER_BY_ID } from '../game/characters';
import { firstClearGems, fragName, HARD_DAILY, HARD_STAMINA, hardChar, hardParSeconds, parSeconds, power, Reward, STAMINA_COST, stageReward } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { CHAPTERS, STAGES } from '../game/stages';
import { C, Popup, RewardChips, Stars } from '../ui';
import { bondOf, TIRED } from '../game/bond';
import { Chip, Scene, SceneButton, Shade, shadow, Standing, TopBar } from '../scene';

type Props = NativeStackScreenProps<RootStackParamList, 'Adventure'>;

// 장 안에서 마디 자리 (화면 비율). 아래(성채)에서 위(안개)로 올라가는 길
const SPOTS = [
  { x: 0.5, y: 0.78 },
  { x: 0.26, y: 0.65 },
  { x: 0.64, y: 0.53 },
  { x: 0.34, y: 0.41 },
  { x: 0.58, y: 0.27 },
];

export default function AdventureScreen({ navigation }: Props) {
  const { state, owned, selectedId, apply } = useGame();
  const stamina = useStamina();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openStage, setOpenStage] = useState<number | null>(null);
  // 하드: 노멀 별 3개면 열림, 캐릭터 조각을 줌 (supabase/v3.sql 필요)
  const [hardMode, setHardMode] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;

  const stars = (id: number) => state?.stages[String(id)] ?? 0;
  const normalOpen = (id: number) => id === 1 || stars(id - 1) > 0;
  const hardInfo = (id: number) => state?.hard?.[String(id)] ?? { stars: 0, wins_today: 0 };
  const hard = hardMode && !!state?.v3;
  const unlocked = (id: number) => (hard ? stars(id) >= 3 : normalOpen(id));
  const shownStars = (id: number) => (hard ? hardInfo(id).stars : stars(id));
  // 지금 도전할 곳: 열렸지만 아직 못 깬 첫 스테이지 (모두 깼으면 마지막)
  const current = STAGES.find((s) => normalOpen(s.id) && stars(s.id) === 0) ?? STAGES[STAGES.length - 1];
  const [chapter, setChapter] = useState(current.chapter);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  if (!state) return null;
  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : null;
  const ch = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0];
  const chIdx = CHAPTERS.indexOf(ch);
  const list = STAGES.filter((s) => s.chapter === ch.id);
  const chapterOpen = list.length > 0 && unlocked(list[0].id);
  const sel = openStage ? STAGES.find((s) => s.id === openStage) : null;

  const pos = (i: number) => ({ x: SPOTS[i % SPOTS.length].x * width, y: SPOTS[i % SPOTS.length].y * height });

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

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Scene bg="adventure">
      {/* 지도를 누르면 열린 정보 닫기 */}
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpenStage(null)} />

      {/* 마디 사이 길 (점선) */}
      {list.slice(1).map((s, i) => {
        const a = pos(i);
        const b = pos(i + 1);
        const n = Math.max(3, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 14));
        const lit = unlocked(s.id);
        return Array.from({ length: n - 1 }, (_, k) => {
          const t = (k + 1) / n;
          return (
            <View
              key={`${s.id}-${k}`}
              pointerEvents="none"
              style={[styles.pathDot, { left: a.x + (b.x - a.x) * t - 3, top: a.y + (b.y - a.y) * t - 3 }, !lit && styles.pathDotOff]}
            />
          );
        });
      })}

      {/* 마디 */}
      {list.map((s, i) => {
        const p = pos(i);
        const st = shownStars(s.id);
        const open = unlocked(s.id);
        const isCur = !hard && s.id === current.id;
        const boss = i === list.length - 1;
        const size = boss ? 58 : 46;
        return (
          <View key={s.id} style={[styles.nodeWrap, { left: p.x - 60, top: p.y - size / 2 }]} pointerEvents="box-none">
            {isCur && hero && (
              <View style={styles.heroOnMap} pointerEvents="none">
                <Standing id={hero.id} height={56} maxWidth={52} />
              </View>
            )}
            <Animated.View style={isCur ? { transform: [{ scale }] } : undefined}>
              <Pressable
                disabled={!open}
                onPress={() => setOpenStage(s.id)}
                style={[
                  styles.node,
                  { width: size, height: size, borderRadius: size / 2 },
                  boss && styles.nodeBoss,
                  hard && styles.nodeHard,
                  st > 0 && styles.nodeClear,
                  !open && styles.nodeLocked,
                  openStage === s.id && styles.nodeOn,
                ]}
              >
                <Text style={[styles.nodeText, boss && { fontSize: 15 }]}>
                  {open ? `${ch.id}-${(i % 5) + 1}` : '?'}
                </Text>
              </Pressable>
            </Animated.View>
            {open && st > 0 && <Stars n={st} size={12} style={shadow} />}
            <Text style={[styles.nodeName, !open && { opacity: 0.6 }]} numberOfLines={1}>
              {s.name}
            </Text>
          </View>
        );
      })}

      <TopBar title="모험" only={['stamina']} />

      {/* 장 이름 + 넘기기 */}
      <View style={[styles.chapter, { top: insets.top + 48 }]}>
        <Pressable disabled={chIdx === 0} onPress={() => { setChapter(CHAPTERS[chIdx - 1].id); setOpenStage(null); }} hitSlop={12}>
          <Text style={[styles.arrow, chIdx === 0 && { opacity: 0.25 }]}>◀</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.chapterName}>{ch.name}</Text>
          {!hard && !chapterOpen && <Text style={styles.small}>앞 장을 클리어하면 열려요</Text>}
          {state.v3 && (
            <View style={styles.modeRow}>
              <Chip label="노멀" on={!hardMode} onPress={() => { setHardMode(false); setOpenStage(null); }} />
              <Chip label="하드" on={hardMode} onPress={() => { setHardMode(true); setOpenStage(null); }} />
            </View>
          )}
          {hard && <Text style={styles.small}>노멀 별 3개면 열려요 · 캐릭터 조각 · 하루 {HARD_DAILY}번</Text>}
        </View>
        <Pressable
          disabled={chIdx >= CHAPTERS.length - 1}
          onPress={() => { setChapter(CHAPTERS[chIdx + 1].id); setOpenStage(null); }}
          hitSlop={12}
        >
          <Text style={[styles.arrow, chIdx >= CHAPTERS.length - 1 && { opacity: 0.25 }]}>▶</Text>
        </Pressable>
      </View>

      {/* 왼쪽 아래: 출전 캐릭터 (바꾸러 가기) */}
      {hero && !sel && (
        <Pressable style={[styles.heroBtn, { bottom: insets.bottom + 14 }]} onPress={() => navigation.navigate('Collection')}>
          <Portrait id={hero.id} size={44} />
          <View>
            <Text style={styles.heroName}>{hero.name}</Text>
            <Text style={styles.small}>전투력 {power(hero, owned[hero.id]).toLocaleString()} · 바꾸기 ›</Text>
            {bondOf(hero.id).fatigue >= TIRED && <Text style={[styles.small, { color: '#ff9a7a' }]}>지쳐 있어요 · 공격력 -10%</Text>}
          </View>
        </Pressable>
      )}
      {!sel && (
        <Text style={[styles.hint, { bottom: insets.bottom + 18 }]}>스태미나 3분에 1 · 패배하면 절반 돌려받음</Text>
      )}

      {/* 고른 스테이지: 아래에서 떠오르는 정보 (칸 없이 그늘 위) */}
      {sel && (
        <>
          <Shade side="bottom" height={height * 0.42} opacity={0.97} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetName}>{hard ? '하드 · ' : ''}{sel.name}</Text>
              <Stars n={shownStars(sel.id)} size={16} style={shadow} />
            </View>
            {hard ? (
              <>
                <Text style={styles.small}>
                  별 조건: ① 클리어 ② 체력 50% 이상 ③ {hardParSeconds(sel.id)}초 안에 · 적이 1.6배 강해요
                </Text>
                <View style={{ alignItems: 'flex-start' }}>
                  <RewardChips reward={{ credits: 500 + 100 * sel.id, items: { ['frag_' + hardChar(sel.id)]: 2, snack: 1 } }} size="s" />
                </View>
                <Text style={[styles.small, { color: '#c4b5fd' }]}>
                  {fragName(hardChar(sel.id))} 조각 · 별 3개면 3개 · 오늘 {hardInfo(sel.id).wins_today}/{HARD_DAILY}
                </Text>
                {error && <Text style={styles.error}>{error}</Text>}
                <View style={styles.row}>
                  <SceneButton
                    label="출격"
                    sub={`스태미나 ${HARD_STAMINA}`}
                    color="#ff9a7a"
                    disabled={!hero || stamina.value < HARD_STAMINA || hardInfo(sel.id).wins_today >= HARD_DAILY}
                    onPress={() => navigation.navigate('Battle', { stageId: sel.id, hard: true })}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : (
            <>
            <Text style={styles.small}>별 조건: ① 클리어 ② 체력 50% 이상 ③ {parSeconds(sel.id)}초 안에</Text>
            <View style={{ alignItems: 'flex-start' }}>
              <RewardChips reward={stageReward(sel.id)} size="s" />
            </View>
            {stars(sel.id) === 0 && (
              <Text style={[styles.small, { color: C.gem }]}>
                첫 클리어 보석 {firstClearGems(sel.id)} · 첫 별 3개 보석 50
              </Text>
            )}
            {error && <Text style={styles.error}>{error}</Text>}
            <View style={styles.row}>
              <SceneButton
                label="출격"
                sub={`스태미나 ${STAMINA_COST}`}
                disabled={!hero || stamina.value < STAMINA_COST}
                onPress={() => navigation.navigate('Battle', { stageId: sel.id })}
                style={{ flex: 1.4 }}
              />
              {stars(sel.id) >= 3 && (
                <>
                  <SceneButton
                    label="소탕 1"
                    color="#8fb3ff"
                    disabled={busy || stamina.value < STAMINA_COST}
                    onPress={() => sweep(sel.id, 1)}
                    style={{ flex: 1 }}
                  />
                  <SceneButton
                    label="소탕 5"
                    color="#8fb3ff"
                    disabled={busy || stamina.value < STAMINA_COST * 5}
                    onPress={() => sweep(sel.id, 5)}
                    style={{ flex: 1 }}
                  />
                </>
              )}
            </View>
            </>
            )}
          </View>
        </>
      )}

      <Popup visible={!!sweepResult} title="소탕 완료" onClose={() => setSweepResult(null)}>
        {sweepResult && <RewardChips reward={sweepResult} />}
      </Popup>
    </Scene>
  );
}

const styles = StyleSheet.create({
  pathDot: { position: 'absolute', width: 6, height: 6, backgroundColor: '#f7e3a8', borderWidth: 1, borderColor: '#4a3a1a' },
  pathDotOff: { backgroundColor: '#8a8a9a', opacity: 0.6 },
  nodeWrap: { position: 'absolute', width: 120, alignItems: 'center' },
  heroOnMap: { position: 'absolute', bottom: '100%', marginBottom: -6 },
  node: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3a3355',
    borderWidth: 3,
    borderColor: '#14121c',
  },
  nodeBoss: { backgroundColor: '#6a2430' },
  nodeHard: { borderColor: '#ff6a4a' },
  modeRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  nodeClear: { backgroundColor: '#b07a2a' },
  nodeLocked: { backgroundColor: '#2a2833', opacity: 0.75 },
  nodeOn: { borderColor: '#fff' },
  nodeText: { color: '#fff', fontWeight: '900', fontSize: 13, ...shadow },
  nodeName: { color: '#fff', fontSize: 11, fontWeight: '900', marginTop: 1, ...shadow },
  chapter: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  chapterName: { color: '#fff', fontSize: 18, fontWeight: '900', ...shadow },
  arrow: { color: '#fff', fontSize: 18, ...shadow },
  heroBtn: { position: 'absolute', left: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroName: { color: '#fff', fontWeight: '900', ...shadow },
  small: { color: '#e0def0', fontSize: 12, fontWeight: '700', ...shadow },
  hint: { position: 'absolute', right: 12, color: '#ffffffaa', fontSize: 10, fontWeight: '700', maxWidth: 120, textAlign: 'right', ...shadow },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, gap: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetName: { color: '#fff', fontSize: 20, fontWeight: '900', ...shadow },
  error: { color: '#ff8a80', textAlign: 'center', fontWeight: '800', ...shadow },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
