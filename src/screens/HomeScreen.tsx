// 로비: 배경이 화면을 꽉 채우고 대표 캐릭터가 크게 서 있는 한 장면.
// 기능은 가장자리의 작은 아이콘으로 들어가고, 위에는 얇은 재화 줄만 있어요.
import { LoadingScene } from '../LoadingScene';
import { Frame } from '../frames';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { power } from '../game/economy';
import { affLevel, bondOf, idleMood, lobbyDuo, patReaction, pickCompanion, setStoryProgress, tapAffLocal, Talk, TIRED, useBond } from '../game/bond';
import { Button, C } from '../ui';
import { EdgeIcon, isBust, Scene, Shade, shadow, Standing, standingSize, TopBar } from '../scene';
import { Portrait } from '../game/Portrait';
import AppUpdateBanner from '../AppUpdateBanner';
import AttendancePopup from './AttendancePopup';
import DevPanel from './DevPanel';
import { api, devApi } from '../api';
import TutorialFlow from './TutorialFlow';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

function versionLabel(): string {
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return '설치 버전';
  const d = Updates.createdAt;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `✅ 업데이트 ${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HomeScreen({ navigation }: Props) {
  const { status, error, state, owned, selectedId, refresh, apply } = useGame();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [attOpen, setAttOpen] = useState(false);
  const [hidden, setHidden] = useState(false); // UI 숨기고 캐릭터만 보기
  const [talk, setTalk] = useState<Talk | null>(null);
  const talkQueue = useRef<ReturnType<typeof setTimeout>[]>([]);
  useBond();
  const talkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uiFade = useRef(new Animated.Value(1)).current;
  const autoOpened = useRef(false);
  const [isDev, setIsDev] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const versionTaps = useRef<number[]>([]);

  // 개발자 계정인지 (서버에 dev.sql이 없으면 조용히 넘어감)
  useEffect(() => {
    if (status !== 'ready') return;
    devApi.status().then((r) => setIsDev(!!r.is_dev), () => {});
  }, [status]);

  // 버전 글자를 3초 안에 5번 누르면 개발자 모드
  const tapVersion = () => {
    const now = Date.now();
    versionTaps.current = [...versionTaps.current.filter((t) => now - t < 3000), now];
    if (versionTaps.current.length >= 5) {
      versionTaps.current = [];
      setDevOpen(true);
    }
  };

  // 오늘 출석 안 했으면 처음 한 번 자동으로 띄움
  useEffect(() => {
    const inTutorial = (state?.profile.tutorial ?? 99) < 99;
    if (state && !inTutorial && !state.profile.att_claimed_today && !autoOpened.current) {
      autoOpened.current = true;
      setAttOpen(true);
    }
  }, [state]);

  useEffect(() => {
    Animated.timing(uiFade, { toValue: hidden ? 0 : 1, duration: 220, useNativeDriver: true }).start();
  }, [hidden, uiFade]);

  useEffect(() => () => {
    if (talkTimer.current) clearTimeout(talkTimer.current);
  }, []);

  if (status === 'loading' || (status === 'ready' && !state)) return <LoadingScene message="서버에 접속하는 중…" />;
  if (status !== 'ready' || !state) {
    return (
      <Scene bg="title">
        <View style={[styles.center, { paddingTop: insets.top }]}>
          <Text style={styles.logo}>아르투아</Text>
          <Text style={styles.message}>
            {status === 'unconfigured'
              ? '게임 서버가 아직 연결되지 않았어요.'
              : status === 'error'
                ? `접속 실패\n${error}`
                : '서버에 접속하는 중…'}
          </Text>
          {status === 'error' && <Button label="다시 시도" onPress={refresh} />}
        </View>
        <Text style={[styles.version, { bottom: insets.bottom + 8, alignSelf: 'center' }]}>{versionLabel()}</Text>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom }}>
          <AppUpdateBanner />
        </View>
      </Scene>
    );
  }

  // 처음 시작한 플레이어는 스토리·튜토리얼부터
  if ((state.profile.tutorial ?? 99) < 99) return <TutorialFlow />;

  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : null;
  const ho = selectedId ? owned[selectedId] : undefined;
  // 같이 서 있는 동료 (지친 동료가 있으면 그 동료)
  const mate = hero ? pickCompanion(hero.id, Object.keys(owned)) : null;
  const missionDot = state.missions.some((m) => !m.claimed && m.progress >= m.target);
  const standH = height * 0.58;
  const feet = height * 0.2; // 발 위치 (화면 아래에서)

  const moodOf = (id: string) => (talk?.who === id ? talk.mood : idleMood(id));
  // 상반신 일러스트면 한 사람만 화면 아래에 붙여 크게 (동료는 얼굴 말풍선으로만)
  const bust = !!hero && isBust(hero.id);
  const showMate = !!mate && !bust;
  const repH = bust ? height * 0.74 : standH;
  const repMaxW = bust ? width * 1.05 : width * (showMate ? 0.52 : 0.6);
  const repBottom = bust ? 0 : feet;
  const poke = (e: GestureResponderEvent) => {
    if (hidden) return setHidden(false);
    if (!hero) return;
    // 호감도: 서버(v3)가 있으면 서버에, 없으면 휴대폰에
    if (state.v3) api.bondTap(hero.id).then((r) => r.state && apply(r.state), () => {});
    else tapAffLocal(hero.id);
    // 대표 캐릭터 머리(그림 위쪽 30%)를 누르면 쓰다듬기
    const sz = standingSize(hero.id, moodOf(hero.id), repH, repMaxW);
    const cx = showMate ? width * 0.26 + (width * 0.74) / 2 : width / 2;
    const top = height - repBottom - sz.height;
    const { pageX: x, pageY: y } = e.nativeEvent;
    const onHead = y >= top - 10 && y <= top + sz.height * (bust ? 0.34 : 0.3) && Math.abs(x - cx) <= sz.width * (bust ? 0.3 : 0.4);
    setStoryProgress(state?.stages);
    const lines = onHead
      ? [patReaction(hero.id)]
      : mate
        ? lobbyDuo(hero.id, mate, Object.keys(owned))
        : lobbyDuo(hero.id, hero.id, Object.keys(owned)).slice(0, 1);
    if (talkTimer.current) clearTimeout(talkTimer.current);
    talkQueue.current.forEach(clearTimeout);
    talkQueue.current = [];
    setTalk(lines[0]);
    lines.slice(1).forEach((l, i) => talkQueue.current.push(setTimeout(() => setTalk(l), 2400 * (i + 1))));
    talkTimer.current = setTimeout(() => setTalk(null), 2400 * lines.length + 900);
  };

  return (
    <Scene bg="lobby">
      {/* 장면을 누르면 캐릭터가 말하거나, 숨긴 UI가 돌아옴 */}
      <Pressable style={StyleSheet.absoluteFill} onPress={poke} />

      {hero && mate && bust && talk?.who === mate && (
        <View style={[styles.mateChip, { top: height * 0.24, maxWidth: width * 0.78 }]} pointerEvents="none">
          <Portrait id={mate} size={46} />
          <View style={[styles.bubble, { flexShrink: 1, marginLeft: 8 }]}>
            <Text style={styles.bubbleText}>{talk.text}</Text>
          </View>
        </View>
      )}
      {hero && showMate && mate && (
        <View style={[styles.mate, { bottom: feet + height * 0.035, left: 4, width: width * 0.62 }, talk?.who === mate && { zIndex: 2 }]} pointerEvents="none">
          {talk && talk.who === mate && (
            <View style={[styles.bubble, { marginBottom: 6, maxWidth: width * 0.62 }]}>
              <Text style={styles.bubbleText}>{talk.text}</Text>
              <View style={styles.bubbleTail} />
            </View>
          )}
          <View style={{ width: width * 0.36, alignItems: 'center' }}>
            <Standing id={mate} height={standH * 0.5} maxWidth={width * 0.34} mood={moodOf(mate)} />
          </View>
        </View>
      )}
      {hero ? (
        <View style={[styles.stand, { bottom: repBottom }, showMate && { paddingLeft: width * 0.26 }]} pointerEvents="none">
          {talk && talk.who === hero.id && (
            <View style={[styles.bubble, { marginBottom: bust ? -height * 0.02 : 6, maxWidth: width * 0.8, zIndex: 2 }]}>
              <Text style={styles.bubbleText}>{talk.text}</Text>
              <View style={styles.bubbleTail} />
            </View>
          )}
          <Standing id={hero.id} height={repH} maxWidth={repMaxW} mood={moodOf(hero.id)} />
        </View>
      ) : (
        <View style={[styles.stand, { bottom: height * 0.4 }]} pointerEvents="none">
          <Text style={styles.message}>아직 캐릭터가 없어요.{'\n'}우편함 보상을 받고 모집해 보세요!</Text>
        </View>
      )}

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: uiFade }]} pointerEvents={hidden ? 'none' : 'box-none'}>
        <TopBar back={false} />
        <Shade side="bottom" height={height * 0.22} opacity={0.7} />

        {/* 왼쪽 위: 매일 챙기는 것 */}
        <View style={[styles.leftCol, { top: insets.top + 50 }]} pointerEvents="box-none">
          <EdgeIcon testID="lobby-attend" icon="attend" label="출석" dot={!state.profile.att_claimed_today} onPress={() => setAttOpen(true)} />
          <EdgeIcon testID="lobby-missions" icon="mission" label="임무" dot={missionDot} onPress={() => navigation.navigate('Missions')} />
          <EdgeIcon testID="lobby-mail" icon="mail" label="우편" dot={state.mail_unread > 0} onPress={() => navigation.navigate('Mail')} />
          {isDev && <EdgeIcon icon="dev" label="개발" size={34} onPress={() => setDevOpen(true)} />}
        </View>

        {/* 오른쪽 위: 화면만 보기 */}
        <View style={[styles.rightTop, { top: insets.top + 50 }]} pointerEvents="box-none">
          <EdgeIcon icon="eye" label="감상" size={30} onPress={() => setHidden(true)} />
        </View>

        {/* 오른쪽 아래: 주요 기능 */}
        <View style={[styles.rightCol, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
          <EdgeIcon testID="lobby-roster" icon="roster" label="캐릭터" onPress={() => navigation.navigate('Collection')} />
          <EdgeIcon testID="lobby-gacha" icon="gacha" label="모집" onPress={() => navigation.navigate('Gacha')} dot={state.profile.gems >= 900} />
          <EdgeIcon testID="lobby-adventure" icon="adventure" label="모험" size={60} disabled={!hero} onPress={() => navigation.navigate('Adventure')} />
        </View>

        {/* 왼쪽 아래: 지금 서 있는 캐릭터 */}
        {hero && (
          <Pressable
            style={[styles.plate, { bottom: insets.bottom + 26 }]}
            onPress={() => navigation.navigate('CharacterDetail', { id: hero.id })}
            hitSlop={8}
          >
            <Frame name="panel" corner={18} />
            <Text style={[styles.rarity, { color: RARITY_COLOR[hero.rarity] }]}>{hero.rarity}</Text>
            <Text style={styles.heroName}>{hero.name}</Text>
            {ho && (
              <Text style={styles.heroSub}>
                Lv.{ho.level} · 전투력 {power(hero, ho).toLocaleString()} ›
              </Text>
            )}
            {(() => {
              const b = bondOf(hero.id);
              return (
                <Text style={styles.heroSub}>
                  <Text style={{ color: '#ff8fb3' }}>{'♥'.repeat(affLevel(b.aff))}</Text>
                  {'  '}피로 <Text style={{ color: b.fatigue >= TIRED ? '#ff9a7a' : '#e0def0' }}>{Math.round(b.fatigue)}</Text>
                </Text>
              );
            })()}
          </Pressable>
        )}

        <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 40 }} pointerEvents="box-none">
          <AppUpdateBanner />
        </View>
      </Animated.View>

      <Pressable style={[styles.versionTap, { bottom: insets.bottom + 4 }]} onPress={tapVersion} hitSlop={8}>
        <Text style={styles.versionInline}>{versionLabel()}</Text>
      </Pressable>

      <AttendancePopup visible={attOpen} onClose={() => setAttOpen(false)} />
      <DevPanel visible={devOpen} isDev={isDev} onUnlocked={() => setIsDev(true)} onClose={() => setDevOpen(false)} />
    </Scene>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  logo: { color: C.glow, fontSize: 44, fontWeight: '900', letterSpacing: 6, ...shadow },
  message: { color: '#e8e6f4', fontSize: 14, textAlign: 'center', lineHeight: 21, ...shadow },
  version: { position: 'absolute', color: '#ffffff88', fontSize: 10, ...shadow },
  versionInline: { color: '#ffffff70', fontSize: 9, ...shadow },
  versionTap: { position: 'absolute', left: 14, paddingVertical: 4, paddingRight: 12 },
  stand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bubble: {
    backgroundColor: '#fbf6e9',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#0f0b26',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleText: { color: '#2a2433', fontSize: 13, fontWeight: '700', lineHeight: 19 },
  bubbleTail: {
    position: 'absolute',
    bottom: -7,
    alignSelf: 'center',
    width: 10,
    height: 10,
    backgroundColor: '#fbf6e9',
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#0f0b26',
    transform: [{ rotate: '45deg' }],
  },
  leftCol: { position: 'absolute', left: 8, gap: 14 },
  rightTop: { position: 'absolute', right: 8 },
  rightCol: { position: 'absolute', right: 8, flexDirection: 'row', gap: 4, alignItems: 'flex-end' },
  plate: { position: 'absolute', left: 10, maxWidth: '47%', paddingHorizontal: 14, paddingVertical: 11 },
  mateChip: { position: 'absolute', left: 10, flexDirection: 'row', alignItems: 'center', zIndex: 3 },
  mate: { position: 'absolute', alignItems: 'flex-start' },
  rarity: { fontWeight: '900', fontSize: 12, ...shadow },
  heroName: { color: C.text, fontSize: 19, fontWeight: '900', ...shadow },
  heroSub: { color: '#e0def0', fontSize: 12, fontWeight: '700', marginTop: 1, ...shadow },
});
