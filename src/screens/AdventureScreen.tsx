// 모험: 지도 장면 위에 스테이지 마디가 길로 이어져 있음. 마디를 누르면 아래에 출격 정보가 떠오름.
import { Frame } from '../frames';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Updates from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api, starRule } from '../api';
import { HIT_STAR_LIMIT } from '../game/engine';
import { useGame, useStamina } from '../game/GameContext';
import { CHARACTER_BY_ID } from '../game/characters';
import { firstClearGems, fragName, HARD_DAILY, HARD_STAMINA, hardChar, hardParSeconds, parSeconds, power, Reward, STAMINA_COST, stageReward } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { CHAPTERS, STAGES } from '../game/stages';
import { BACKGROUNDS } from '../game/artIndex';
import { C, Popup, RewardChips, Stars } from '../ui';
import { bondOf, TIRED } from '../game/bond';
import { Chip, EdgeIcon, Scene, SceneButton, Shade, shadow, Standing, TopBar } from '../scene';
import { CHAPTER_END, loadSeen, markSeen, STAGE_STORY, STORY_TITLE } from '../game/mainStory';
import type { StoryLine } from '../game/story';
import StoryView from './StoryView';

type Props = NativeStackScreenProps<RootStackParamList, 'Adventure'>;

// 배경 그림(art/backgrounds/adventure, adventure2) 속 길 위의 마디 자리 (그림 가로·세로 비율). 아래에서 위로
const SPOTS = [
  { x: 0.344, y: 0.655 },
  { x: 0.667, y: 0.57 },
  { x: 0.333, y: 0.485 },
  { x: 0.644, y: 0.4 },
  { x: 0.467, y: 0.32 },
];

// 엄폐 사격전 시안은 개발용 앱과 웹에서만 보임 (본 앱에는 안 나옴)
const SHOW_COVER = Platform.OS === 'web' || Updates.channel === 'dev';

export default function AdventureScreen({ navigation }: Props) {
  const { state, owned, selectedId, party, apply } = useGame();
  const [, bump] = useState(0);
  useEffect(() => {
    // 서버에 v6(피격 별)이 있는지 한 번 확인해서 별 조건 문구를 맞춤
    api.towerState().catch(() => {}).finally(() => bump((n) => n + 1));
  }, []);
  const star2 = starRule() === 'hits' ? `리더 피격 ${HIT_STAR_LIMIT}회 이하` : '체력 50% 이상';
  // 메인 스토리: 처음 출격하는 스테이지는 장면부터, 본 장면은 '이야기'에서 다시 보기
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [story, setStory] = useState<{ lines: StoryLine[]; then?: () => void } | null>(null);
  const [archive, setArchive] = useState(false);
  useEffect(() => {
    const f = () => loadSeen().then((s) => setSeen(new Set(s)));
    f();
    return navigation.addListener('focus', f);
  }, [navigation]);
  const sortie = (stageId: number) => {
    const go = () => navigation.navigate('Battle', { stageId });
    const key = `s${stageId}`;
    if (STAGE_STORY[stageId] && !seen.has(key)) {
      setStory({
        lines: STAGE_STORY[stageId],
        then: () => {
          markSeen(key);
          setSeen((x) => new Set(x).add(key));
          go();
        },
      });
    } else go();
  };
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
  const [area, setArea] = useState({ w: width, h: height });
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

  // 배경은 화면을 꽉 채우게(cover) 가운데 기준으로 잘리니, 같은 계산으로 마디를 길 위에 맞춤
  const bg = ch.id > 1 && BACKGROUNDS[`adventure${ch.id}`] ? (`adventure${ch.id}` as 'adventure2') : 'adventure';
  const img = BACKGROUNDS[bg] ?? { w: 9, h: 20 };
  const k = Math.max(area.w / img.w, area.h / img.h);
  const pos = (i: number) => ({
    x: area.w / 2 + (SPOTS[i % SPOTS.length].x - 0.5) * img.w * k,
    y: area.h / 2 + (SPOTS[i % SPOTS.length].y - 0.5) * img.h * k,
  });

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
    <Scene bg={bg}>
      {/* 지도를 누르면 열린 정보 닫기 */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setOpenStage(null)}
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      />

      {/* 마디 */}
      {list.map((s, i) => {
        const p = pos(i);
        const st = shownStars(s.id);
        const open = unlocked(s.id);
        const isCur = !hard && s.id === current.id;
        const boss = i === list.length - 1;
        const h = boss ? 46 : 38;
        return (
          <View key={s.id} style={[styles.nodeWrap, { left: p.x - 60, top: p.y - h / 2 }]} pointerEvents="box-none">
            {isCur && hero && (
              <View style={styles.heroOnMap} pointerEvents="none">
                <Standing id={hero.id} height={56} maxWidth={52} />
              </View>
            )}
            <Animated.View style={isCur ? { transform: [{ scale }] } : undefined}>
              <Pressable
                testID={`stage-${s.id}`}
                disabled={!open}
                onPress={() => setOpenStage(s.id)}
                style={[
                  styles.node,
                  { width: boss ? 64 : 54, height: h },
                  !open && { opacity: 0.85 },
                ]}
              >
                <Frame name={!open ? 'gray' : st > 0 ? 'gold' : boss || hard ? 'red' : 'violet'} />
                {openStage === s.id && <View style={styles.nodeOn} />}
                <Text style={[styles.nodeText, boss && { fontSize: 16 }, open && st > 0 && { color: C.ink, textShadowColor: 'transparent' }]}>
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
      <View style={[styles.storyBtn, { top: insets.top + 96 }]}>
        <EdgeIcon testID="adventure-story" icon="info" label="이야기" size={30} onPress={() => setArchive(true)} />
        <EdgeIcon testID="adventure-tower" icon="star" label="별등의 탑" size={30} onPress={() => navigation.navigate('Tower')} style={{ marginTop: 8 }} />
        {SHOW_COVER && <EdgeIcon testID="adventure-cover" icon="sword" label="사격전 시안" size={30} onPress={() => navigation.navigate('Cover')} style={{ marginTop: 8 }} />}
      </View>

      {/* 장 이름 + 넘기기 */}
      <View style={[styles.chapter, { top: insets.top + 48 }]} pointerEvents="box-none">
        <Pressable disabled={chIdx === 0} onPress={() => { setChapter(CHAPTERS[chIdx - 1].id); setOpenStage(null); }} hitSlop={12}>
          <Text style={[styles.arrow, chIdx === 0 && { opacity: 0.25 }]}>◀</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <View style={styles.chapterPlate}>
            <Frame name="plate" />
            <Text style={styles.chapterName}>{ch.name}</Text>
          </View>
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
        <Pressable testID="adventure-party" style={[styles.heroBtn, { bottom: insets.bottom + 14 }]} onPress={() => navigation.navigate('Party')}>
          <Portrait id={hero.id} size={44} />
          {party.slice(1).map((id) => (
            <Portrait key={id} id={id} size={32} />
          ))}
          <View>
            <Text style={styles.heroName}>{party.length > 1 ? `${hero.name} 외 ${party.length - 1}명` : hero.name}</Text>
            <Text style={styles.small}>
              전투력 {party.reduce((a, id) => a + power(CHARACTER_BY_ID[id], owned[id]), 0).toLocaleString()} · 파티 편성 ›
            </Text>
            {party.some((id) => bondOf(id).fatigue >= TIRED) && <Text style={[styles.small, { color: '#ff9a7a' }]}>지친 캐릭터가 있어요 · 공격력 -10%</Text>}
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
                  별 조건: ① 클리어 ② {star2} ③ {hardParSeconds(sel.id)}초 안에 · 적이 1.6배 강해요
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
            <Text style={styles.small}>별 조건: ① 클리어 ② {star2} ③ {parSeconds(sel.id)}초 안에</Text>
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
                testID="btn-sortie"
                label="출격"
                sub={`스태미나 ${STAMINA_COST}`}
                disabled={!hero || stamina.value < STAMINA_COST}
                onPress={() => sortie(sel.id)}
                style={{ flex: 1.4 }}
              />
              {stars(sel.id) >= 3 && (
                <>
                  <SceneButton
                    label="소탕 1"
                    color={C.quiet}
                    disabled={busy || stamina.value < STAMINA_COST}
                    onPress={() => sweep(sel.id, 1)}
                    style={{ flex: 1 }}
                  />
                  <SceneButton
                    label="소탕 5"
                    color={C.quiet}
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
      {/* 다시 보기 목록 */}
      <Popup visible={archive} title="이야기 다시 보기" onClose={() => setArchive(false)} closeLabel="닫기">
        {Object.keys(STORY_TITLE).filter((k) => seen.has(k)).length === 0 ? (
          <Text style={styles.small}>아직 본 이야기가 없어요. 스테이지에 처음 출격하면 이야기가 열려요.</Text>
        ) : (
          Object.entries(STORY_TITLE)
            .filter(([k]) => seen.has(k))
            .map(([k, title]) => (
              <Pressable
                key={k}
                style={styles.storyRow}
                onPress={() => {
                  const n = Number(k.slice(1));
                  setArchive(false);
                  setStory({ lines: k.startsWith('e') ? CHAPTER_END[n] : STAGE_STORY[n] });
                }}
              >
                <Text style={styles.storyRowText}>▶ {title}</Text>
              </Pressable>
            ))
        )}
      </Popup>

      {story && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}>
          <StoryView
            lines={story.lines}
            onDone={() => {
              const t = story.then;
              setStory(null);
              t?.();
            }}
          />
        </View>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  storyBtn: { position: 'absolute', left: 8 },
  storyRow: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#ffffff14', alignSelf: 'stretch' },
  storyRowText: { color: C.text, fontSize: 14, fontWeight: '700' },
  nodeWrap: { position: 'absolute', width: 120, alignItems: 'center' },
  heroOnMap: { position: 'absolute', bottom: '100%', marginBottom: -6 },
  node: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  /** 고른 스테이지: 흰 테두리 */
  nodeOn: { position: 'absolute', left: -4, right: -4, top: -4, bottom: -4, borderColor: '#fff', borderWidth: 3, borderRadius: 8 },
  nodeText: { color: '#fff', fontWeight: '900', fontSize: 13, ...shadow },
  nodeName: { color: '#fff', fontSize: 11, fontWeight: '900', marginTop: 1, ...shadow },
  chapter: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  chapterPlate: { paddingHorizontal: 26, paddingVertical: 10 },
  chapterName: { color: C.glow, fontSize: 18, fontWeight: '900', ...shadow },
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
