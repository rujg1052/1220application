// 모집: 별의 제단 위에 픽업 캐릭터가 크게 서 있는 장면.
// 배너는 왼쪽 가장자리 아이콘, 확률은 오른쪽 아이콘, 모집 버튼은 아래에 떠 있음.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, PullResult } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, CHARACTERS, GACHA_COST, GACHA_RATES, RARITY_COLOR } from '../game/characters';
import { PITY_HARD, PITY_POINTS } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { Bar, C, Popup } from '../ui';
import { EdgeIcon, Scene, SceneButton, Shade, shadow, Standing, TopBar, UiIcon } from '../scene';

function remain(ends: string | null) {
  if (!ends) return '상시 모집';
  const ms = Date.parse(ends) - Date.now();
  if (ms <= 0) return '종료';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d > 0 ? `${d}일 ${h}시간 남음` : `${h}시간 남음`;
}

export default function GachaScreen() {
  const { state, owned, apply } = useGame();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const banners = state?.banners ?? [];
  const [bannerId, setBannerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PullResult[] | null>(null);
  const [lastCount, setLastCount] = useState<1 | 10>(10);
  const [error, setError] = useState<string | null>(null);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchanged, setExchanged] = useState<string | null>(null);

  useEffect(() => {
    if (!bannerId && banners.length) setBannerId(banners[0].id);
  }, [banners, bannerId]);

  if (!state) return null;
  const banner = banners.find((b) => b.id === bannerId) ?? banners[0];
  const pity = banner && state?.v3 ? state.pity?.[banner.id] ?? { count: 0, guarantee: false } : null;
  if (!banner) {
    return (
      <Scene bg="gacha">
        <TopBar title="모집" only={['gems']} />
        <View style={styles.center}>
          <Text style={styles.sub}>진행 중인 모집이 없어요.</Text>
        </View>
      </Scene>
    );
  }
  const pickup = banner.pickup_id ? CHARACTER_BY_ID[banner.pickup_id] : null;
  const gems = state.profile.gems;
  const ssrList = CHARACTERS.filter((c) => c.rarity === 'SSR');
  const feet = height * 0.165;

  const pull = async (count: 1 | 10) => {
    setBusy(true);
    setError(null);
    setLastCount(count);
    try {
      const r = await api.gachaPull(banner.id, count);
      apply(r.state);
      setResults(r.results);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const exchange = async (charId: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.gachaExchange(banner.id, charId);
      apply(r.state);
      setExchanged(r.character_id);
      setExchangeOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene bg="gacha">
      {/* 제단 위의 캐릭터 */}
      <View style={[styles.stand, { bottom: feet }]} pointerEvents="none">
        {pickup ? (
          <Standing id={pickup.id} height={height * 0.5} maxWidth={width * 0.6} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            {ssrList.map((c, i) => (
              <Standing key={c.id} id={c.id} height={height * 0.4} maxWidth={width * 0.44} style={{ marginHorizontal: -width * 0.03, zIndex: i }} />
            ))}
          </View>
        )}
      </View>

      <TopBar title="모집" only={['gems']} />

      {/* 배너 이름 */}
      <View style={[styles.head, { top: insets.top + 48 }]} pointerEvents="none">
        {pickup && (
          <View style={styles.pickTag}>
            <Text style={styles.pickTagText}>PICK UP</Text>
          </View>
        )}
        <Text style={styles.bannerName}>{banner.name}</Text>
        <Text style={styles.sub}>{remain(banner.ends_at)}</Text>
        {pickup && (
          <Text style={styles.pickNote}>
            {pity?.guarantee ? `다음 SSR은 ${pickup.name} 확정!` : `SSR이 나오면 50% 확률로 ${pickup.name}`}
          </Text>
        )}
        {pity && (
          <Text style={styles.sub}>
            SSR 확정까지 {PITY_HARD - pity.count}회
          </Text>
        )}
      </View>

      {/* 왼쪽: 배너 고르기 */}
      <View style={[styles.leftCol, { top: insets.top + 130 }]}>
        {banners.map((b) => {
          const on = b.id === banner.id;
          return (
            <Pressable key={b.id} onPress={() => setBannerId(b.id)} style={[styles.bannerTab, on && styles.bannerTabOn]}>
              {b.pickup_id ? <Portrait id={b.pickup_id} size={40} /> : <UiIcon name="gacha" size={40} />}
              <Text style={[styles.bannerTabText, on && { color: C.primary }]}>{b.kind === 'pickup' ? '픽업' : '상시'}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* 오른쪽: 확률 */}
      <View style={[styles.rightCol, { top: insets.top + 130 }]}>
        <EdgeIcon icon="info" label="확률" size={32} onPress={() => setRatesOpen(true)} />
      </View>

      {/* 아래: 모집 포인트 + 버튼 */}
      <Shade side="bottom" height={height * 0.3} />
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.points}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.pointsText}>
              모집 포인트 {banner.points}/{PITY_POINTS}
              <Text style={styles.small}>  · {PITY_POINTS}포인트로 {pickup ? pickup.name.split(' ').pop() : '원하는 SSR'} 교환</Text>
            </Text>
            <Bar ratio={banner.points / PITY_POINTS} color="#c084fc" height={6} />
          </View>
          <SceneButton
            small
            label="교환"
            color="#c084fc"
            disabled={banner.points < PITY_POINTS || busy}
            onPress={() => (pickup ? exchange(pickup.id) : setExchangeOpen(true))}
          />
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.buttons}>
          <SceneButton
            label="1회 모집"
            sub={`보석 ${GACHA_COST[1]}`}
            onPress={() => pull(1)}
            disabled={busy || gems < GACHA_COST[1]}
            color="#8fb3ff"
            style={{ flex: 1 }}
          />
          <SceneButton
            label="10회 모집"
            sub={`보석 ${GACHA_COST[10]} · SR 이상 1명`}
            onPress={() => pull(10)}
            disabled={busy || gems < GACHA_COST[10]}
            style={{ flex: 1 }}
          />
        </View>
      </View>
      {busy && (
        <View style={styles.busy} pointerEvents="none">
          <ActivityIndicator color={C.primary} size="large" />
        </View>
      )}

      <Results
        results={results}
        onClose={() => setResults(null)}
        again={() => pull(lastCount)}
        againLabel={`${lastCount}회 더`}
        canAgain={!busy && gems >= GACHA_COST[lastCount]}
      />

      <Popup visible={ratesOpen} title="확률 안내" onClose={() => setRatesOpen(false)}>
        {GACHA_RATES.map((r) => (
          <Text key={r.rarity} style={styles.rateLine}>
            <Text style={{ color: RARITY_COLOR[r.rarity], fontWeight: '900' }}>{r.rarity}</Text> {r.percent}%
            {r.rarity === 'SSR' && pickup ? ` (픽업 ${pickup.name} ${r.percent / 2}%)` : ''}
            {'\n'}
            {CHARACTERS.filter((c) => c.rarity === r.rarity)
              .map((c) => c.name)
              .join(', ')}
          </Text>
        ))}
        <Text style={styles.rateNote}>10회 모집은 SR 이상 1명 보장. 이미 가진 캐릭터는 돌파 재료 1개가 돼요.</Text>
        {state?.v3 && (
          <Text style={styles.rateNote}>
            천장: 배너마다 SSR 없이 {PITY_HARD}회째는 SSR 확정 (SSR이 나오면 다시 0부터).
            {pickup ? ' 픽업 배너에서 SSR이 픽업이 아니었으면, 다음 SSR은 픽업 확정.' : ''}
            {' '}모집 포인트 {PITY_POINTS} 교환도 그대로 돼요.
          </Text>
        )}
      </Popup>

      {/* 상시 배너 교환: SSR 고르기 */}
      <Popup visible={exchangeOpen} title="교환할 SSR 선택" onClose={() => setExchangeOpen(false)} closeLabel="취소">
        {ssrList.map((c) => (
          <Pressable key={c.id} style={styles.pick} onPress={() => exchange(c.id)} disabled={busy}>
            <Portrait id={c.id} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pickName}>{c.name}</Text>
              <Text style={styles.rateNote}>{owned[c.id] ? `보유 중 → 돌파 재료 +1` : '새 캐릭터'}</Text>
            </View>
          </Pressable>
        ))}
      </Popup>

      <Popup visible={!!exchanged} title="교환 완료" onClose={() => setExchanged(null)}>
        {exchanged && (
          <>
            <Standing id={exchanged} height={180} />
            <Text style={styles.pickName}>{CHARACTER_BY_ID[exchanged]?.name}</Text>
          </>
        )}
      </Popup>
    </Scene>
  );
}

/** 모집 결과: 제단 장면 위에서 카드가 하나씩 열림. 가장 높은 등급 캐릭터가 뒤에 섬 */
function Results({
  results,
  onClose,
  again,
  againLabel,
  canAgain,
}: {
  results: PullResult[] | null;
  onClose: () => void;
  again: () => void;
  againLabel: string;
  canAgain: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [revealed, setRevealed] = useState(0);
  const flash = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!results) return;
    setRevealed(0);
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 500, useNativeDriver: true }).start();
    const t = setInterval(() => {
      setRevealed((n) => {
        if (n >= results.length) {
          clearInterval(t);
          return n;
        }
        return n + 1;
      });
    }, 160);
    return () => clearInterval(t);
  }, [results, flash]);

  if (!results) return null;
  const rank = { SSR: 3, SR: 2, R: 1 } as const;
  const best = [...results].sort((a, b) => rank[b.rarity] - rank[a.rarity])[0];
  const allShown = revealed >= results.length;
  const card = Math.min((width - 40) / 5 - 6, 70);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Scene bg="gacha" dim={0.35}>
        {allShown && best && (
          <View style={[styles.stand, { bottom: height * 0.3 }]} pointerEvents="none">
            <Standing id={best.character_id} height={height * 0.4} maxWidth={width * 0.5} />
          </View>
        )}
        <Pressable style={[styles.resultWrap, { paddingTop: insets.top + 20 }]} onPress={() => setRevealed(results.length)}>
          <Text style={styles.resultTitle}>모집 결과</Text>
          <View style={{ flex: 1 }} />
          <View style={styles.grid}>
            {results.map((r, i) => {
              const c = CHARACTER_BY_ID[r.character_id];
              const open = i < revealed;
              return (
                <View
                  key={i}
                  style={[
                    styles.resCard,
                    { width: card, borderColor: open ? RARITY_COLOR[r.rarity] : '#ffffff30' },
                    open && r.rarity === 'SSR' && styles.ssrCard,
                  ]}
                >
                  {open && c ? (
                    <>
                      <Portrait id={c.id} size={card - 10} />
                      <Text style={[styles.resRarity, { color: RARITY_COLOR[r.rarity] }]}>{r.rarity}</Text>
                      <Text style={styles.resName} numberOfLines={1}>
                        {c.name.split(' ').pop()}
                      </Text>
                      <Text style={[styles.resTag, { color: r.is_new ? C.primary : '#b9b6cc' }]}>{r.is_new ? 'NEW' : '재료+1'}</Text>
                    </>
                  ) : (
                    <UiIcon name="gacha" size={card * 0.5} style={{ opacity: 0.5 }} />
                  )}
                </View>
              );
            })}
          </View>
        </Pressable>
        <View style={[styles.buttons, { paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }]}>
          {allShown ? (
            <>
              <SceneButton label={againLabel} color="#8fb3ff" onPress={again} disabled={!canAgain} style={{ flex: 1 }} />
              <SceneButton label="확인" onPress={onClose} style={{ flex: 1 }} />
            </>
          ) : (
            <SceneButton label="모두 보기" onPress={() => setRevealed(results.length)} style={{ flex: 1 }} />
          )}
        </View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff6d8', opacity: flash }]} pointerEvents="none" />
      </Scene>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  head: { position: 'absolute', left: 70, right: 70, alignItems: 'center', gap: 2 },
  pickTag: { backgroundColor: C.danger, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 3, borderWidth: 1.5, borderColor: '#14121c', marginBottom: 4 },
  pickTagText: { color: '#fff', fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  bannerName: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center', ...shadow },
  sub: { color: '#dcd8ee', fontSize: 12, fontWeight: '700', ...shadow },
  pickNote: { color: C.primary, fontSize: 11, fontWeight: '800', marginTop: 2, textAlign: 'center', ...shadow },
  small: { color: '#cfcbe0', fontSize: 11, fontWeight: '700' },
  leftCol: { position: 'absolute', left: 8, gap: 10 },
  bannerTab: { alignItems: 'center', padding: 3, borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  bannerTabOn: { borderColor: C.primary, backgroundColor: '#00000055' },
  bannerTabText: { color: '#fff', fontSize: 11, fontWeight: '900', marginTop: 2, ...shadow },
  rightCol: { position: 'absolute', right: 8 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, gap: 10 },
  points: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pointsText: { color: '#fff', fontWeight: '900', fontSize: 13, ...shadow },
  error: { color: '#ff8a80', textAlign: 'center', fontWeight: '800', ...shadow },
  buttons: { flexDirection: 'row', gap: 10 },
  busy: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  rateLine: { color: C.text, fontSize: 13, lineHeight: 19, alignSelf: 'stretch' },
  rateNote: { color: C.sub, fontSize: 12, lineHeight: 17 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', backgroundColor: C.panelLight, borderRadius: 10, padding: 8 },
  pickName: { color: C.text, fontWeight: '900', fontSize: 16 },
  resultWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 12, paddingBottom: 16 },
  resultTitle: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: 2, ...shadow },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  resCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 6,
    paddingVertical: 4,
    minHeight: 96,
    backgroundColor: '#140f24cc',
  },
  ssrCard: { backgroundColor: '#3a2f14ee', shadowColor: '#f0b429', shadowOpacity: 0.9, shadowRadius: 10, elevation: 8 },
  resRarity: { fontWeight: '900', fontSize: 11, marginTop: 2 },
  resName: { color: '#fff', fontSize: 10, fontWeight: '800' },
  resTag: { fontSize: 9, fontWeight: '900' },
});
