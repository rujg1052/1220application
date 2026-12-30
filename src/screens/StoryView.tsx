// 미연시처럼 세로 화면 한 장면: 배경 그림 + 서 있는 캐릭터 + 대사창. 화면을 누르면 다음 줄로.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { BACKGROUNDS } from '../game/artIndex';
import { DEFAULT_GREETING, GREETING, STORY_BG, StoryBg, StoryLine } from '../game/story';
import { C } from '../ui';
import { Shade, Standing } from '../scene';

type Props = {
  lines: StoryLine[];
  /** '$ssr' 자리에 들어갈 캐릭터 id */
  ssrId?: string;
  onDone: () => void;
};

const TYPE_MS = 28;

export default function StoryView({ lines, ssrId, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(0);
  const done = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(12)).current;

  // 줄마다 실제 화자·문구·배경을 미리 계산
  const resolved = useMemo(() => {
    let bg: StoryBg = 'night';
    const ssrName = ssrId ? CHARACTER_BY_ID[ssrId]?.name ?? '' : '';
    return lines.map((l) => {
      if (l.bg) bg = l.bg;
      const who = l.who === '$ssr' ? ssrId : l.who;
      let text = l.text;
      if (l.who === '$ssr' && !text) text = (ssrId && GREETING[ssrId]) || DEFAULT_GREETING;
      text = text.replace(/\{ssr\}/g, ssrName.split(' ').pop() ?? ssrName);
      return { who, text, bg, mood: l.mood };
    });
  }, [lines, ssrId]);

  const line = resolved[idx];
  const char = line?.who ? CHARACTER_BY_ID[line.who] : undefined;
  const prevWho = idx > 0 ? resolved[idx - 1].who : null;

  // 글자 하나씩
  useEffect(() => {
    setShown(0);
    if (!line) return;
    const t = setInterval(() => {
      setShown((n) => {
        if (n >= line.text.length) {
          clearInterval(t);
          return n;
        }
        return n + 1;
      });
    }, TYPE_MS);
    return () => clearInterval(t);
  }, [idx, line]);

  // 화자가 바뀌면 초상화가 살짝 떠오르며 나타남
  useEffect(() => {
    if (line?.who === prevWho && idx > 0) return;
    fade.setValue(0);
    lift.setValue(12);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.timing(lift, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  }, [idx, line?.who, prevWho, fade, lift]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  const next = () => {
    if (!line) return finish();
    if (shown < line.text.length) {
      setShown(line.text.length);
      return;
    }
    if (idx + 1 >= resolved.length) finish();
    else setIdx(idx + 1);
  };

  if (!line) return null;
  const bg = STORY_BG[line.bg];
  // 배경 그림: art/backgrounds/story_<bg>.png (없으면 색과 빛무리)
  const bgImg = BACKGROUNDS[`story_${line.bg}`];
  const nameColor = char ? RARITY_COLOR[char.rarity] : C.sub;

  return (
    <Pressable testID="story-next" style={[styles.root, { backgroundColor: bg.base }]} onPress={next}>
      {bgImg ? (
        <Image source={bgImg.src} style={styles.bgImage} resizeMode="cover" />
      ) : (
        <>
          {/* 배경 그림이 없을 때: 큰 빛무리 두 겹 */}
          <View
            pointerEvents="none"
            style={[
              styles.glow,
              { width: width * 1.4, height: width * 1.4, borderRadius: width, backgroundColor: bg.glow, top: height * 0.12 },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.glow,
              { width: width * 0.9, height: width * 0.9, borderRadius: width, backgroundColor: bg.glow, opacity: 0.18, top: height * 0.22 },
            ]}
          />
        </>
      )}
      <Shade side="bottom" height={height * 0.4} opacity={0.85} />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.top}>
          <Text style={styles.progress}>
            {idx + 1} / {resolved.length}
          </Text>
          <Pressable testID="story-skip" onPress={finish} hitSlop={12} style={styles.skip}>
            <Text style={styles.skipText}>건너뛰기 ▸▸</Text>
          </Pressable>
        </View>

        <View style={styles.stage} pointerEvents="none">
          {char && (
            <Animated.View style={{ opacity: fade, transform: [{ translateY: lift }] }}>
              <Standing id={char.id} height={height * 0.5} maxWidth={width * 0.62} mood={line.mood ?? 'neutral'} />
            </Animated.View>
          )}
        </View>

        <View style={[styles.box, !char && styles.narration]}>
          {char && (
            <View style={[styles.namePlate, { borderColor: nameColor }]}>
              <Text style={[styles.name, { color: nameColor }]}>{char.name}</Text>
            </View>
          )}
          <Text style={[styles.text, !char && styles.narrationText]}>{line.text.slice(0, shown)}</Text>
          {shown >= line.text.length && <Text style={styles.more}>▼</Text>}
        </View>
      </SafeAreaView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden', alignItems: 'center' },
  glow: { position: 'absolute', opacity: 0.22, alignSelf: 'center' },
  bgImage: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  safe: { flex: 1, alignSelf: 'stretch' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  progress: { color: '#ffffff55', fontSize: 12, fontWeight: '700' },
  skip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#00000055' },
  skipText: { color: '#ffffffcc', fontSize: 12, fontWeight: '800' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 },
  box: {
    marginHorizontal: 12,
    marginBottom: 12,
    minHeight: 150,
    backgroundColor: '#14162ae0',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#0f0b26',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 26,
  },
  narration: { backgroundColor: '#00000088', borderColor: 'transparent', justifyContent: 'center', paddingTop: 18 },
  namePlate: {
    position: 'absolute',
    top: -16,
    left: 14,
    backgroundColor: '#14162a',
    borderWidth: 2,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  name: { fontWeight: '900', fontSize: 14 },
  text: { color: C.text, fontSize: 16, lineHeight: 25 },
  narrationText: { color: '#d9dbea', fontStyle: 'italic', textAlign: 'center' },
  more: { position: 'absolute', right: 16, bottom: 8, color: C.primary, fontSize: 12 },
});
