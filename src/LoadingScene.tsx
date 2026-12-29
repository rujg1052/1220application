// 로딩 화면: art/loading 그림 한 장을 꽉 채우고, 아래에 세계관 한 줄과 진행 문구.
// 그림을 바꾸거나 더하려면 art/loading 폴더에 세로 그림을 넣으면 돼요.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LOADING } from './game/artIndex';

const TIPS = [
  '별등은 하늘의 별빛을 땅에 묶어 두는 등불이에요.',
  '부름의 종은 길잡이만 울릴 수 있어요.',
  '안개 속 슬라임은 물을 먹으면 더 커진대요.',
  '피로가 쌓인 동료는 간식을 주면 기운을 차려요.',
  '별 3개를 받은 스테이지는 소탕할 수 있어요.',
  '하드 스테이지에서는 캐릭터 조각이 나와요.',
  '로비에서 대표 캐릭터의 머리를 쓰다듬어 보세요.',
  '호감도가 오르면 인연 이야기가 열려요.',
  '모험 화면의 "이야기"에서 본 장면을 다시 볼 수 있어요.',
];

const IMAGES = Object.values(LOADING);

export function LoadingScene({ message }: { message: string }) {
  const { width, height } = useWindowDimensions();
  const img = useMemo(() => IMAGES[Math.floor(Math.random() * IMAGES.length)], []);
  const tip = useMemo(() => TIPS[Math.floor(Math.random() * TIPS.length)], []);
  const dot = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(dot, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(dot, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [dot]);

  return (
    <View style={styles.root}>
      {img && <Image source={img.src} style={[styles.bg, { width, height }]} resizeMode="cover" />}
      <View style={styles.shade} pointerEvents="none" />
      <View style={styles.bottom}>
        <Text style={styles.tip}>{tip}</Text>
        <View style={styles.row}>
          <Animated.View style={[styles.star, { opacity: dot }]} />
          <Text style={styles.msg}>{message}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a1020' },
  bg: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 180, backgroundColor: '#000', opacity: 0.45 },
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 44, gap: 10 },
  tip: { color: '#e8ecff', fontSize: 14, lineHeight: 20, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  star: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ffd36b' },
  msg: { color: '#b9c2e0', fontSize: 13 },
});
