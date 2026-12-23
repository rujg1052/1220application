// 모집 연출 (일반 모집·튜토리얼 공용): 가장 높은 등급 색의 빛 → SSR 한 명씩 크게 → 카드 목록.
// 화면을 누르면 바로 다음으로 넘어감
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PullResult } from '../api';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { GREETING } from '../game/story';
import { Scene, Shade, shadow, Standing } from '../scene';
import { C, grad } from '../ui';

type Phase = 'light' | 'star' | 'cards';

/** footer: 카드가 다 나온 뒤 아래에 놓일 버튼들. 새 결과를 보여줄 때는 key를 바꿔 다시 시작 */
export default function PullReveal({ results, footer }: { results: PullResult[]; footer: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stars = results.length === 1 ? results : results.filter((r) => r.rarity === 'SSR');
  const best = results.some((r) => r.rarity === 'SSR') ? 'SSR' : results.some((r) => r.rarity === 'SR') ? 'SR' : 'R';
  const [phase, setPhase] = useState<Phase>('light');
  const [starIdx, setStarIdx] = useState(0);
  const burst = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const cards = useRef(results.map(() => new Animated.Value(0))).current;

  const next = (from: Phase) => {
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 450, useNativeDriver: true }).start();
    if (from === 'light' && stars.length) setPhase('star');
    else if (from === 'star' && starIdx + 1 < stars.length) setStarIdx(starIdx + 1);
    else setPhase('cards');
  };

  useEffect(() => {
    if (phase !== 'light') return;
    const anim = Animated.timing(burst, { toValue: 1, duration: 1300, easing: Easing.in(Easing.cubic), useNativeDriver: true });
    anim.start(({ finished }) => finished && next('light'));
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase !== 'cards') return;
    Animated.stagger(
      70,
      cards.map((v) => Animated.spring(v, { toValue: 1, speed: 16, bounciness: 9, useNativeDriver: true }))
    ).start();
  }, [phase, cards]);

  const star = stars[starIdx];
  const c = star ? CHARACTER_BY_ID[star.character_id] : null;
  const single = results.length === 1;
  const cw = single ? 150 : Math.min(84, (width - 32 - 8 * 3) / 4);

  return (
    <Scene bg="gacha" dim={phase === 'cards' ? 0.45 : 0}>
      {phase === 'light' && (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => next('light')} accessibilityLabel="연출 넘기기">
          {[1, 0.62, 0.3].map((k, i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                alignSelf: 'center',
                width: 220 * k,
                height: 220 * k,
                borderRadius: 220,
                top: height * 0.375 - 110 * k,
                backgroundColor: i === 2 ? '#fffbe8' : RARITY_COLOR[best],
                opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.25 + i * 0.3, 0.5 + i * 0.25] }),
                transform: [{ scale: burst.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.1, 1 + i * 0.15, 6] }) }],
              }}
            />
          ))}
        </Pressable>
      )}

      {phase === 'star' && star && c && (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => next('star')} accessibilityLabel="다음">
          <View style={[styles.spot, { bottom: height * 0.25 }]}>
            <Standing key={starIdx} id={c.id} height={height * 0.56} maxWidth={width * 0.62} mood="happy" />
          </View>
          <Shade side="bottom" height={height * 0.34} />
          <View style={[styles.starText, { bottom: insets.bottom + 24 }]}>
            <Text style={[styles.starRarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
            <Text style={styles.starName}>{c.name}</Text>
            {GREETING[c.id] ? <Text style={styles.line}>{GREETING[c.id]}</Text> : null}
            <Text style={[styles.tag, { color: star.is_new ? C.glow : C.sub }]}>
              {star.is_new ? '새 동료' : '돌파 재료 1개 획득'}
            </Text>
          </View>
        </Pressable>
      )}

      {phase === 'cards' && (
        <View style={{ flex: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
          <ScrollView contentContainerStyle={styles.gridWrap}>
            <View style={styles.grid}>
              {results.map((r, i) => {
                const ch = CHARACTER_BY_ID[r.character_id];
                if (!ch) return null;
                const rc = RARITY_COLOR[r.rarity];
                return (
                  <Animated.View
                    key={i}
                    style={[
                      styles.card,
                      { width: cw, height: cw * 1.66, borderColor: rc },
                      grad('to top', rc + 'cc', '#1d1742f2 62%'),
                      {
                        opacity: cards[i],
                        transform: [{ translateY: cards[i].interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
                      },
                    ]}
                  >
                    <Text style={[styles.cardTag, { color: r.is_new ? C.glow : C.sub }]}>{r.is_new ? '새 동료' : '재료 +1'}</Text>
                    <Standing id={ch.id} height={cw} maxWidth={cw * 0.82} breathe={false} />
                    <Text style={styles.cardName} numberOfLines={1}>
                      {ch.name.split(' ').pop()}
                    </Text>
                  </Animated.View>
                );
              })}
            </View>
          </ScrollView>
          <View style={styles.footer}>{footer}</View>
        </View>
      )}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff8e0', opacity: flash }]} />
    </Scene>
  );
}

const styles = StyleSheet.create({
  spot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  starText: { position: 'absolute', left: 20, right: 20, gap: 2 },
  starRarity: { fontSize: 24, fontWeight: '900', ...shadow },
  starName: { color: C.text, fontSize: 32, fontWeight: '900', ...shadow },
  line: { color: C.text, fontSize: 14, lineHeight: 21, ...shadow },
  tag: { fontSize: 13, fontWeight: '800', marginTop: 4, ...shadow },
  gridWrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  card: { borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  cardTag: { fontSize: 10, fontWeight: '900' },
  cardName: { color: C.text, fontSize: 13, fontWeight: '900', ...shadow },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
});
