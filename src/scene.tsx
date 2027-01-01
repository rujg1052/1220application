// 화면 전체를 한 장면으로 쓰기 위한 공통 부품.
//   Scene      배경 그림(art/backgrounds)이 화면을 꽉 채우고, 그 위에 모든 UI가 떠 있음
//   TopBar     맨 위 얇은 줄: 뒤로 + 제목 + 재화
//   EdgeIcon   가장자리 작은 아이콘 버튼 (art/ui)
//   Standing   크게 서 있는 캐릭터 (art/standing, 없으면 초상화)
//   Shade      아래·위로 옅게 어두워지는 그늘 (칸을 나누지 않고 글자를 읽히게)
// 그림은 src/game/artIndex.ts(자동 생성)에서 찾습니다. art/ 폴더의 파일만 바꾸면 그대로 반영돼요.
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  ImageStyle,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BACKGROUNDS, EXPRESSIONS, PORTRAITS, STANDING, UI_ICONS } from './game/artIndex';
import type { Mood } from './game/bond';
import { useGame, useStamina } from './game/GameContext';
import { brass, C, Dot, onColor } from './ui';

export type BgName =
  | 'lobby'
  | 'title'
  | 'gacha'
  | 'roster'
  | 'detail'
  | 'adventure'
  | 'adventure2'
  | 'missions'
  | 'mail'
  | `story_${string}`;

const SHADE = require('../assets/ui/shade.png');

/** 글자가 어떤 배경 위에서도 읽히게 하는 그림자 */
export const shadow: TextStyle = {
  textShadowColor: '#000000d0',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
};

// ---------------- 배경 ----------------
export function Scene({
  bg,
  fallback = 'title',
  dim = 0,
  children,
  style,
}: {
  bg: BgName;
  fallback?: BgName;
  /** 0~1, 배경을 얼마나 어둡게 */
  dim?: number;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const img = BACKGROUNDS[bg] ?? BACKGROUNDS[fallback];
  return (
    <View style={[styles.scene, style]}>
      {img && <Image source={img.src} style={styles.bgImage} resizeMode="cover" />}
      {dim > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0e0b26', opacity: dim }]} pointerEvents="none" />}
      {children}
    </View>
  );
}

/** 옅은 그늘. side='bottom'이면 아래로 갈수록 어두워짐 */
export function Shade({
  side = 'bottom',
  height,
  opacity = 0.9,
  style,
}: {
  side?: 'top' | 'bottom';
  height: number | `${number}%`;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      pointerEvents="none"
      style={[{ position: 'absolute', left: 0, right: 0, height, opacity }, side === 'bottom' ? { bottom: 0 } : { top: 0 }, style]}
    >
      <Image
        source={SHADE}
        resizeMode="stretch"
        style={[{ width: '100%', height: '100%' }, side === 'top' && { transform: [{ scaleY: -1 }] }]}
      />
    </View>
  );
}

// ---------------- 아이콘 ----------------
export function UiIcon({ name, size = 28, style }: { name: string; size?: number; style?: StyleProp<ImageStyle> }) {
  const img = UI_ICONS[name];
  if (!img) return <View style={{ width: size, height: size }} />;
  return <Image source={img.src} style={[{ width: size, height: size }, style]} resizeMode="contain" />;
}

/** 가장자리 아이콘 버튼: 그림 + 작은 이름 */
export function EdgeIcon({
  icon,
  label,
  dot,
  onPress,
  size = 40,
  disabled,
  style,
  testID,
}: {
  icon: string;
  label?: string;
  dot?: boolean;
  onPress: () => void;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** 자동 검사(Maestro·웹 테스트)가 찾는 이름 */
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.edge, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }, pressed && { transform: [{ scale: 0.92 }] }, style]}
    >
      <View>
        <UiIcon name={icon} size={size} />
        <Dot show={!!dot} style={{ top: 0, right: 0 }} />
      </View>
      {label ? <Text style={[styles.edgeLabel, size >= 52 && { fontSize: 13 }]}>{label}</Text> : null}
    </Pressable>
  );
}

// ---------------- 서 있는 캐릭터 ----------------
export function standingImage(id: string, mood: Mood) {
  const ex = EXPRESSIONS[id];
  // 비슷한 표정으로 대신: smile↔happy, surprised → neutral
  const exact = ex?.[mood] ?? (mood === 'smile' ? ex?.happy : mood === 'happy' ? ex?.smile : undefined);
  return { img: exact ?? ex?.neutral ?? STANDING[id] ?? PORTRAITS[id], exact };
}
/** 상반신 일러스트가 있는 캐릭터 (art/expressions). 화면 아래 끝에 붙여 크게 세움 */
export const isBust = (id: string) => !!EXPRESSIONS[id]?.neutral;
/** 실제로 그려지는 크기. 일러스트(세로로 긴 그림)는 높이대로, 도트(정사각형에 가까움)는 너비 제한에 걸려 적당히 작아짐 */
export function standingSize(id: string, mood: Mood, wantH: number, maxWidth?: number) {
  const { img } = standingImage(id, mood);
  if (!img) return { width: 0, height: 0 };
  const height = maxWidth ? Math.min(wantH, (maxWidth * img.h) / img.w) : wantH;
  return { width: (height * img.w) / img.h, height };
}
/** 발이 아래쪽 가운데에 오도록 세움. 높이를 정하면 너비는 그림 비율대로 (maxWidth를 넘으면 그만큼 작게) */
export function Standing({
  id,
  height: wantH,
  maxWidth,
  breathe = false,
  dark,
  mood = 'neutral',
  style,
}: {
  id: string;
  height: number;
  /** 표정: art/expressions/<id>/<표정>.png. 없으면 neutral, 그것도 없으면 지금 그림 + 감정 표시 */
  mood?: Mood;
  maxWidth?: number;
  /** 숨 쉬듯 살짝 움직임 (기본 끔: 제자리에 가만히) */
  breathe?: boolean;
  /** 실루엣(아직 못 얻은 캐릭터) */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { img, exact } = standingImage(id, mood);
  // 그 표정 그림이 없으면 머리 위에 작은 감정 표시
  const emote = !exact && !dark && mood !== 'neutral' ? EMOTE[mood] : null;
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!breathe) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [breathe, anim]);
  if (!img) return null;
  const { width, height } = standingSize(id, mood, wantH, maxWidth);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.008] });
  return (
    <View style={[{ width, height, alignItems: 'center', justifyContent: 'flex-end' }, style]} pointerEvents="none">
      {/* 발밑 그림자 (상반신 그림은 없음) */}
      {!isBust(id) && <View style={[styles.foot, { width: width * 0.7, height: height * 0.06, borderRadius: height, bottom: -height * 0.02 }]} />}
      <Animated.Image
        source={img.src}
        style={{ width, height, transform: [{ translateY }], opacity: dark ? 0.85 : 1 }}
        tintColor={dark ? '#0b0a12' : undefined}
        resizeMode="contain"
      />
      {emote && (
        <Animated.View
          style={[
            styles.emote,
            { top: height * 0.02, right: width * 0.08, transform: [{ translateY }] },
          ]}
        >
          <Text style={[styles.emoteText, { color: emote.color, fontSize: Math.max(14, Math.min(30, height * 0.07)) }]}>{emote.mark}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const EMOTE: Record<Exclude<Mood, 'neutral'>, { mark: string; color: string }> = {
  smile: { mark: '♪', color: '#ffd34d' },
  happy: { mark: '♪', color: '#ffd34d' },
  surprised: { mark: '!', color: '#ffe27a' },
  angry: { mark: '💢', color: '#ff5a5a' },
  sad: { mark: '💧', color: '#7cc4ff' },
  damaged: { mark: '…', color: '#ffffff' },
};

// ---------------- 위쪽 얇은 줄 ----------------
function fmtTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** 재화 한 칸: 아이콘 + 숫자 (배경 칸 없이) */
function Coin({ icon, value, sub }: { icon: string; value: string; sub?: string }) {
  return (
    <View style={styles.coin}>
      <UiIcon name={icon} size={18} />
      <Text style={styles.coinText}>{value}</Text>
      {sub ? <Text style={styles.coinSub}>{sub}</Text> : null}
    </View>
  );
}

export function Currencies({ only }: { only?: ('stamina' | 'credits' | 'gems')[] }) {
  const { state } = useGame();
  const st = useStamina();
  if (!state) return null;
  const show = (k: 'stamina' | 'credits' | 'gems') => !only || only.includes(k);
  return (
    <View style={styles.coins}>
      {show('stamina') && (
        <Coin icon="stamina" value={`${st.value}/${st.max}`} sub={st.nextSec !== null ? fmtTime(st.nextSec) : undefined} />
      )}
      {show('credits') && <Coin icon="coin" value={state.profile.credits.toLocaleString()} />}
      {show('gems') && <Coin icon="gem" value={state.profile.gems.toLocaleString()} />}
    </View>
  );
}

/** 맨 위 얇은 줄. back을 주면 뒤로 버튼, title을 주면 제목 */
export function TopBar({
  title,
  sub,
  back = true,
  only,
  right,
}: {
  title?: string;
  sub?: string;
  back?: boolean;
  only?: ('stamina' | 'credits' | 'gems')[];
  right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  return (
    <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
      <Shade side="top" height={insets.top + 64} opacity={0.75} />
      {back && (
        <Pressable testID="topbar-back" onPress={() => nav.goBack()} hitSlop={10} style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
          <UiIcon name="back" size={26} />
        </Pressable>
      )}
      {title ? (
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {sub ? <Text style={styles.titleSub}>{sub}</Text> : null}
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {right}
      <Currencies only={only} />
    </View>
  );
}

// ---------------- 장면 위 버튼 ----------------
/** 도트 느낌의 네모 버튼 (장면 위에 떠 있음) */
export function SceneButton({
  label,
  sub,
  onPress,
  disabled,
  color = C.primary,
  style,
  small,
  testID,
}: {
  label: string;
  sub?: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: disabled ? '#3a3850' : color, opacity: pressed ? 0.8 : 1 },
        !disabled && color === C.primary && brass,
        pressed && { transform: [{ translateY: 2 }] },
        style,
      ]}
    >
      <View style={styles.btnShine} pointerEvents="none" />
      <Text style={[styles.btnText, small && { fontSize: 13 }, { color: onColor(color) }, disabled && { color: '#8d8aa3' }]}>{label}</Text>
      {sub ? <Text style={[styles.btnSub, { color: onColor(color) + 'cc' }, disabled && { color: '#8d8aa3' }]}>{sub}</Text> : null}
    </Pressable>
  );
}

/** 작은 알약 모양 선택 버튼 (탭·정렬) */
export function Chip({ label, on, onPress, dot }: { label: string; on: boolean; onPress: () => void; dot?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && { color: C.ink, textShadowRadius: 0 }]}>{label}</Text>
      <Dot show={!!dot} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scene: { flex: 1, backgroundColor: C.bg, overflow: 'hidden' },
  bgImage: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  edge: { alignItems: 'center', minWidth: 52 },
  edgeLabel: { color: C.text, fontSize: 11, fontWeight: '900', marginTop: 1, ...shadow },
  foot: { position: 'absolute', backgroundColor: '#000000', opacity: 0.35 },
  emote: { position: 'absolute', backgroundColor: 'rgba(20,16,32,0.55)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  emoteText: { fontWeight: '800', textShadowColor: '#000', textShadowRadius: 3 },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 6,
    gap: 8,
    zIndex: 10,
  },
  back: { padding: 2 },
  title: { color: C.text, fontSize: 17, fontWeight: '900', ...shadow },
  titleSub: { color: '#d8d6e8', fontSize: 11, fontWeight: '700', ...shadow },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coin: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  coinText: { color: C.text, fontSize: 13, fontWeight: '900', ...shadow },
  coinSub: { color: '#bfe9cf', fontSize: 10, fontWeight: '800', ...shadow },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#0f0b26',
    borderRadius: 6,
    borderBottomWidth: 4,
    overflow: 'hidden',
  },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12 },
  btnShine: { position: 'absolute', left: 0, right: 0, top: 0, height: 3, backgroundColor: '#ffffff55' },
  btnText: { color: C.ink, fontSize: 16, fontWeight: '900' },
  btnSub: { color: C.ink, fontSize: 11, fontWeight: '800', marginTop: 1 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#00000066',
    borderWidth: 1,
    borderColor: '#ffffff40',
  },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { color: '#fff', fontWeight: '900', fontSize: 12, ...shadow },
});

/** 게시판에 붙은 종이 한 장 (임무·우편 목록) */
export function Paper({
  children,
  pin = '#e5534b',
  tilt = 0,
  faded,
  style,
}: {
  children: React.ReactNode;
  pin?: string;
  /** 살짝 기울기 (도) */
  tilt?: number;
  faded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[paper.sheet, { transform: [{ rotate: `${tilt}deg` }] }, faded && { opacity: 0.55 }, style]}>
      <View style={[paper.pin, { backgroundColor: pin }]} />
      {children}
    </View>
  );
}

export const paperText = StyleSheet.create({
  title: { color: '#3a2a1a', fontWeight: '900', fontSize: 15 },
  body: { color: '#5a4630', fontSize: 12, lineHeight: 18 },
  small: { color: '#7a6448', fontSize: 11, fontWeight: '700' },
});

const paper = StyleSheet.create({
  sheet: {
    backgroundColor: '#f3e6c4',
    borderWidth: 2,
    borderColor: '#0f0b26',
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  pin: {
    position: 'absolute',
    top: -5,
    alignSelf: 'center',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#0f0b26',
  },
});
