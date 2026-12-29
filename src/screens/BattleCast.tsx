// 전투 화면 위에 겹치는 캐릭터 연출 (앱 쪽 그림, 전투 엔진과 따로)
// - 아래 가운데 초상: 체력·맞음·회복·승패에 따라 표정이 바뀜
// - 스킬 컷인: 스킬을 쓰면 일러스트가 옆에서 미끄러져 들어오며 스킬 이름과 외침
// 그림은 art/expressions/<캐릭터>/<표정>.png (없으면 지금 그림). 파일만 바꾸면 그대로 바뀜
import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { Animated, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Mood } from '../game/bond';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { Portrait } from '../game/Portrait';
import { isBust, standingImage } from '../scene';
import type { BattleEvent } from '../game/web/BattleView';

// 스킬 쓸 때 외침
const SHOUT: Record<string, string> = {
  c01: '돌아라, 목검아!',
  c02: '바람아, 화살을 실어 줘!',
  c03: '불씨야, 크게 피어라!',
  c04: '이 방패를 넘어갈 수 없다!',
  c05: '그림자 사이로!',
  c06: '…얼어붙어.',
  c07: '용의 숨결을 받아라!',
  c08: '별빛이여, 상처를 닫아 주세요.',
};
// 스킬 컷인 표정: 기합(angry) 또는 차분한 미소(smile)
const SKILL_MOOD: Record<string, Mood> = { c03: 'happy', c06: 'neutral', c08: 'smile' };

export type BattleCastHandle = { event: (e: BattleEvent) => void };

/** 체력에 따른 평소 표정 */
const baseMood = (hp: number): Mood => (hp <= 0.3 ? 'damaged' : hp <= 0.6 ? 'sad' : 'neutral');

export const BattleCast = forwardRef<BattleCastHandle, { heroId: string; bottom: number }>(function BattleCast({ heroId, bottom }, ref) {
  const { width, height } = useWindowDimensions();
  const hero = CHARACTER_BY_ID[heroId];
  const [mood, setMood] = useState<Mood>('neutral');
  const hpRef = useRef(1);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ended = useRef(false);
  const shake = useRef(new Animated.Value(0)).current;
  // 컷인
  const [cut, setCut] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;

  const flash = (m: Mood, ms: number) => {
    if (ended.current) return;
    setMood(m);
    if (moodTimer.current) clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => !ended.current && setMood(baseMood(hpRef.current)), ms);
  };

  useImperativeHandle(ref, () => ({
    event: (e) => {
      hpRef.current = e.hp;
      if (e.kind === 'won' || e.kind === 'lost') {
        ended.current = true;
        if (moodTimer.current) clearTimeout(moodTimer.current);
        setMood(e.kind === 'won' ? 'happy' : 'damaged');
        return;
      }
      if (e.kind === 'hit') {
        flash(e.hp <= 0.3 ? 'damaged' : 'angry', 700);
        shake.setValue(0);
        Animated.sequence([
          Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: -1, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
      } else if (e.kind === 'heal') flash('smile', 900);
      else if (e.kind === 'skill') {
        flash(SKILL_MOOD[heroId] ?? 'angry', 1200);
        setCut((n) => n + 1);
      }
    },
  }));

  // 컷인 애니메이션: 들어옴 → 잠깐 멈춤 → 나감
  useEffect(() => {
    if (!cut) return;
    slide.setValue(0);
    Animated.sequence([
      Animated.timing(slide, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(800),
      Animated.timing(slide, { toValue: 2, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [cut, slide]);

  useEffect(() => () => {
    if (moodTimer.current) clearTimeout(moodTimer.current);
  }, []);

  if (!hero) return null;
  const color = RARITY_COLOR[hero.rarity];
  const bust = isBust(heroId);
  const box = Math.min(118, width * 0.3);

  // 초상: 일러스트의 얼굴~가슴 부분만 네모 틀 안에
  const { img } = standingImage(heroId, mood);
  const face = bust && img ? (
    <Image
      source={img.src}
      style={{ position: 'absolute', width: box * 1.7, height: (box * 1.7 * img.h) / img.w, left: -box * 0.35, top: -box * 0.06 }}
      resizeMode="contain"
    />
  ) : (
    <Portrait id={heroId} size={box} />
  );

  const cutImg = standingImage(heroId, SKILL_MOOD[heroId] ?? 'angry').img;
  const cutH = height * 0.5;
  const cutW = cutImg ? Math.min(width * 0.75, (cutH * cutImg.w) / cutImg.h) : 0;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* 스킬 컷인 */}
      {cut > 0 && (
        <Animated.View
          style={[
            styles.cutBand,
            {
              top: height * 0.22,
              height: cutH * 0.62,
              borderColor: color,
              opacity: slide.interpolate({ inputRange: [0, 0.3, 1, 1.7, 2], outputRange: [0, 1, 1, 1, 0] }),
              transform: [{ scaleY: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [0.2, 1, 0.6] }) }],
            },
          ]}
        />
      )}
      {cut > 0 && cutImg && bust && (
        <Animated.Image
          source={cutImg.src}
          resizeMode="contain"
          style={{
            position: 'absolute',
            top: height * 0.22 + cutH * 0.62 - cutH,
            height: cutH,
            width: cutW,
            right: width * 0.02,
            opacity: slide.interpolate({ inputRange: [0, 0.5, 1, 1.6, 2], outputRange: [0, 1, 1, 1, 0] }),
            transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [width * 0.6, 0, -width * 0.25] }) }],
          }}
        />
      )}
      {cut > 0 && (
        <Animated.View
          style={[
            styles.cutText,
            {
              top: height * 0.22 + cutH * 0.62 - 64,
              opacity: slide.interpolate({ inputRange: [0, 0.6, 1, 1.6, 2], outputRange: [0, 0, 1, 1, 0] }),
              transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [-width * 0.4, 0, width * 0.1] }) }],
            },
          ]}
        >
          <Text style={[styles.skillName, { color }]}>{hero.skillName}</Text>
          <Text style={styles.shout}>{SHOUT[heroId] ?? '간다!'}</Text>
        </Animated.View>
      )}

      {/* 아래 가운데 초상 */}
      <Animated.View
        style={[
          styles.frame,
          {
            width: box,
            height: box,
            bottom,
            left: (width - box) / 2,
            borderColor: color,
            transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-4, 4] }) }],
          },
        ]}
      >
        <View style={styles.frameBg} />
        {face}
        {mood === 'damaged' && <View style={styles.hurt} />}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1b1530',
  },
  frameBg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#2a2148' },
  hurt: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#ff3b3b', opacity: 0.18 },
  cutBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: '#0d0a1ccc',
    borderTopWidth: 2,
    borderBottomWidth: 2,
  },
  cutText: { position: 'absolute', left: 18 },
  skillName: { fontSize: 30, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 6 },
  shout: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 2, textShadowColor: '#000', textShadowRadius: 4 },
});
