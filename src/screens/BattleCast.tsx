// 전투 화면 위에 겹치는 캐릭터 연출 (앱 쪽 그림, 전투 엔진과 따로)
// - 아래 가운데 초상: 체력·맞음·회복·승패에 따라 표정이 바뀜
// - 스킬 컷인: 스킬을 쓰면 일러스트가 옆에서 미끄러져 들어오며 스킬 이름과 외침
// 그림은 art/expressions/<캐릭터>/<표정>.png (없으면 지금 그림). 파일만 바꾸면 그대로 바뀜
import { Frame } from '../frames';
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
  // 표정 그림을 모두 미리 깔아 두고 지금 표정만 보이게 (바꿀 때마다 새로 불러오느라 잠깐 비는 일 없게)
  const { img } = standingImage(heroId, mood);
  const moods: Mood[] = ['neutral', 'smile', 'happy', 'angry', 'sad', 'damaged'];
  const face = bust && img ? (
    <>
      {moods.map((m) => {
        const im = standingImage(heroId, m).img;
        if (!im) return null;
        const on = im.src === img.src;
        return (
          <Image
            key={m}
            source={im.src}
            style={{ position: 'absolute', width: box * 1.7, height: (box * 1.7 * im.h) / im.w, left: -box * 0.35, top: -box * 0.06, opacity: on ? 1 : 0 }}
            resizeMode="contain"
          />
        );
      })}
    </>
  ) : (
    <Portrait id={heroId} size={box} />
  );

  // 컷인: 전투 가운데를 가리지 않게 화면 양옆 기둥에만 (오른쪽=일러스트, 왼쪽=스킬 이름·외침)
  const cutImg = standingImage(heroId, SKILL_MOOD[heroId] ?? 'angry').img;
  const sideW = Math.min(150, width * 0.27);
  const sideTop = height * 0.16;
  const sideH = Math.min(height * 0.42, sideW * 2.2);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* 스킬 컷인: 오른쪽 기둥 (얼굴~상반신) */}
      {cut > 0 && (
        <Animated.View
          style={[
            styles.sidePanel,
            {
              right: 0,
              top: sideTop,
              width: sideW,
              height: sideH,
              borderColor: color,
              borderLeftWidth: 3,
              opacity: slide.interpolate({ inputRange: [0, 0.4, 1, 1.6, 2], outputRange: [0, 1, 1, 1, 0] }),
              transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [sideW, 0, sideW * 0.6] }) }],
            },
          ]}
        >
          {cutImg && bust ? (
            <Image
              source={cutImg.src}
              resizeMode="contain"
              style={{ position: 'absolute', width: sideW * 2.0, height: (sideW * 2.0 * cutImg.h) / cutImg.w, left: -sideW * 0.5, top: -sideW * 0.05 }}
            />
          ) : (
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
              <Portrait id={heroId} size={sideW * 0.9} />
            </View>
          )}
          <View style={[styles.sideShine, { backgroundColor: color }]} />
        </Animated.View>
      )}
      {/* 스킬 컷인: 왼쪽 기둥 (스킬 이름·외침) */}
      {cut > 0 && (
        <Animated.View
          style={[
            styles.sidePanel,
            styles.sideText,
            {
              left: 0,
              top: sideTop + sideH * 0.35,
              width: sideW,
              borderColor: color,
              borderRightWidth: 3,
              opacity: slide.interpolate({ inputRange: [0, 0.4, 1, 1.6, 2], outputRange: [0, 1, 1, 1, 0] }),
              transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [-sideW, 0, -sideW * 0.6] }) }],
            },
          ]}
        >
          <Text style={[styles.skillName, { color }]} numberOfLines={2} adjustsFontSizeToFit>
            {hero.skillName}
          </Text>
          <Text style={styles.shout} numberOfLines={3}>
            {SHOUT[heroId] ?? '간다!'}
          </Text>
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
            transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-4, 4] }) }],
          },
        ]}
      >
        <View style={styles.photo}>
          <View style={styles.frameBg} />
          {face}
          {mood === 'damaged' && <View style={styles.hurt} />}
        </View>
        <Frame name="photo" corner={22} inset={-3} />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
  },
  photo: { position: 'absolute', left: 2, right: 2, top: 2, bottom: 2, overflow: 'hidden' },
  frameBg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#2a2148' },
  hurt: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#ff3b3b', opacity: 0.18 },
  sidePanel: { position: 'absolute', overflow: 'hidden', backgroundColor: '#0d0a1cd9' },
  sideShine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, opacity: 0.9 },
  sideText: { paddingVertical: 10, paddingHorizontal: 10 },
  skillName: { fontSize: 18, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 6 },
  shout: { color: '#fff', fontSize: 13, fontWeight: '800', marginTop: 2, textShadowColor: '#000', textShadowRadius: 4 },
});
