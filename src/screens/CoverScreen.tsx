// 엄폐 사격전 시안: 지금의 탑다운 전투와 비교해 보는 별도 모드.
// 서버에 아무것도 보내지 않아요 (스태미나를 쓰지 않고 보상도 없음)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { CHARACTER_BY_ID } from '../game/characters';
import { COVER_BURSTS } from '../game/cover';
import CoverView, { type CoverViewEvent } from '../game/web/CoverView';
import { HUD } from '../game/artIndex';
import { Frame } from '../frames';
import { standingImage } from '../scene';
import { Button, C } from '../ui';

type Result = { won: boolean; sec: number; hpPct: number; kills: number; acc: number };
// 다섯 자리 중 가운데에 루 (시안은 루 그림만 있음)
const SLOTS = [null, null, 'c01', null, null];
const SHOUT = ['', '숨을 고르고… 지금!', '내 뒤로 숨어!', '이 한 번에 끝낼게!'];

export default function CoverScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Cover'>) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [cut, setCut] = useState<(CoverViewEvent & { n: number }) | null>(null);
  const slide = useRef(new Animated.Value(0)).current;

  const onFinish = useCallback(async (r: Result) => setResult(r), []);
  const onEvent = useCallback(async (e: CoverViewEvent) => setCut((c) => ({ ...e, n: (c?.n ?? 0) + 1 })), []);

  // 버스트 컷인: 옆에서 들어왔다가 나감 (조준을 가리지 않게 가운데는 비움)
  useEffect(() => {
    if (!cut) return;
    slide.setValue(0);
    const a = Animated.sequence([
      Animated.timing(slide, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(650),
      Animated.timing(slide, { toValue: 2, duration: 180, useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [cut, slide]);

  const img = cut ? standingImage(cut.hero, 'angry').img : null;
  const w = Math.min(170, width * 0.38);
  const skill = cut ? COVER_BURSTS[cut.hero]?.find((b) => b.stage === cut.stage) : null;
  const fade = slide.interpolate({ inputRange: [0, 0.4, 1.6, 2], outputRange: [0, 1, 1, 0] });

  return (
    <View style={styles.root}>
      <CoverView slots={SLOTS} attempt={attempt} onFinish={onFinish} onEvent={onEvent} dom={{ style: { flex: 1 }, scrollEnabled: false, bounces: false } as never} />

      {cut && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Animated.View
            style={[styles.cut, { left: 0, width: w, height: w * 1.35, top: height * 0.34, borderRightWidth: 3, opacity: fade, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [-w, 0, -w * 0.5] }) }] }]}
          >
            {img && <Image source={img.src} resizeMode="contain" style={{ position: 'absolute', width: w * 1.7, height: (w * 1.7 * img.h) / img.w, left: -w * 0.36, top: -w * 0.03 }} />}
          </Animated.View>
          <Animated.View style={[styles.cutText, { right: 0, top: height * 0.46, opacity: fade, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [120, 0, 60] }) }] }]}>
            <Text style={styles.skill}>{skill?.name}</Text>
            <Text style={styles.shout}>{SHOUT[cut.stage]}</Text>
          </Animated.View>
        </View>
      )}

      <Pressable testID="cover-exit" onPress={() => navigation.goBack()} hitSlop={10} style={[styles.exit, { top: insets.top + 10 }]}>
        <Image source={HUD.stick.src} style={{ position: 'absolute', width: 38, height: 38 }} />
        <Text style={styles.exitText}>✕</Text>
      </Pressable>

      {result && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Frame name="panel" />
            <Text style={[styles.title, { color: result.won ? C.primary : C.danger }]}>{result.won ? '방어 성공!' : '뚫렸어요…'}</Text>
            <Text style={styles.text}>
              {Math.round(result.sec)}초 · 체력 {Math.round(result.hpPct)}% · 처치 {result.kills} · 명중 {Math.round(result.acc)}%
            </Text>
            <Text style={styles.small}>{CHARACTER_BY_ID.c01.name} 혼자 싸우는 시안이에요. 스태미나와 보상은 없어요.</Text>
            <View style={styles.buttons}>
              <Button
                label="다시 하기"
                style={{ flex: 1 }}
                onPress={() => {
                  setResult(null);
                  setCut(null);
                  setAttempt((a) => a + 1);
                }}
              />
              <Button label="나가기" color={C.quiet} style={{ flex: 1 }} onPress={() => navigation.goBack()} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  exit: { position: 'absolute', left: 10, width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  exitText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  cut: { position: 'absolute', overflow: 'hidden', backgroundColor: '#0d0a1cd9', borderColor: '#7fd8ff' },
  cutText: { position: 'absolute', paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#0d0a1cd9', borderLeftWidth: 3, borderColor: '#7fd8ff', maxWidth: 170 },
  skill: { color: '#9fe3ff', fontSize: 17, fontWeight: '900' },
  shout: { color: '#fff', fontSize: 12, fontWeight: '800', marginTop: 2 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000000aa', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, padding: 26, gap: 10, alignItems: 'center' },
  title: { fontSize: 28, fontWeight: '900' },
  text: { color: C.text, fontSize: 14, textAlign: 'center' },
  small: { color: C.sub, fontSize: 12, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
});
