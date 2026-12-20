import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, PullResult } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, CHARACTERS, GACHA_COST, GACHA_RATES, RARITY_COLOR } from '../game/characters';
import { PITY_POINTS } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { Bar, Button, C, Currency, Popup } from '../ui';

function remain(ends: string | null) {
  if (!ends) return '상시';
  const ms = Date.parse(ends) - Date.now();
  if (ms <= 0) return '종료';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d > 0 ? `${d}일 ${h}시간 남음` : `${h}시간 남음`;
}

export default function GachaScreen() {
  const { state, owned, apply } = useGame();
  const banners = state?.banners ?? [];
  const [bannerId, setBannerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PullResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchanged, setExchanged] = useState<string | null>(null);

  useEffect(() => {
    if (!bannerId && banners.length) setBannerId(banners[0].id);
  }, [banners, bannerId]);

  if (!state) return null;
  const banner = banners.find((b) => b.id === bannerId) ?? banners[0];
  if (!banner) {
    return (
      <View style={styles.center}>
        <Text style={styles.sub}>진행 중인 모집이 없어요.</Text>
      </View>
    );
  }
  const pickup = banner.pickup_id ? CHARACTER_BY_ID[banner.pickup_id] : null;
  const gems = state.profile.gems;

  const pull = async (count: 1 | 10) => {
    setBusy(true);
    setError(null);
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

  const ssrList = CHARACTERS.filter((c) => c.rarity === 'SSR');

  return (
    <View style={styles.root}>
      <View style={styles.tabs}>
        {banners.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => setBannerId(b.id)}
            style={[styles.tab, b.id === banner.id && styles.tabOn]}
          >
            <Text style={[styles.tabText, b.id === banner.id && { color: '#1b1d2b' }]} numberOfLines={1}>
              {b.kind === 'pickup' ? '픽업' : '상시'}
            </Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Currency color={C.gem} value={gems.toLocaleString()} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={[styles.card, banner.kind === 'pickup' && { borderColor: C.primary }]}>
          <Text style={styles.bannerName}>{banner.name}</Text>
          <Text style={styles.sub}>{remain(banner.ends_at)}</Text>
          <View style={styles.art}>
            {pickup ? (
              <>
                <Portrait id={pickup.id} size={220} />
                <View style={styles.pickupTag}>
                  <Text style={styles.pickupTagText}>PICK UP</Text>
                </View>
                <Text style={styles.pickupName}>{pickup.name}</Text>
                <Text style={styles.sub}>SSR이 나오면 50% 확률로 {pickup.name}</Text>
              </>
            ) : (
              <View style={styles.collage}>
                {CHARACTERS.filter((c) => c.rarity !== 'R').map((c) => (
                  <Portrait key={c.id} id={c.id} size={86} />
                ))}
              </View>
            )}
          </View>

          <View style={styles.points}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.pointsText}>
                모집 포인트 {banner.points}/{PITY_POINTS}
              </Text>
              <Bar ratio={banner.points / PITY_POINTS} color="#c084fc" />
              <Text style={styles.small}>
                1회 모집마다 1포인트 · {PITY_POINTS}포인트로 교환: {pickup ? pickup.name : '원하는 SSR'}
              </Text>
            </View>
            <Button
              small
              label="교환"
              color="#c084fc"
              disabled={banner.points < PITY_POINTS || busy}
              onPress={() => (pickup ? exchange(pickup.id) : setExchangeOpen(true))}
            />
          </View>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.buttons}>
          <Button
            label={`1회 · ${GACHA_COST[1]}`}
            onPress={() => pull(1)}
            disabled={busy || gems < GACHA_COST[1]}
            color="#8fb3ff"
            style={{ flex: 1 }}
          />
          <Button
            label={`10회 · ${GACHA_COST[10]}`}
            onPress={() => pull(10)}
            disabled={busy || gems < GACHA_COST[10]}
            style={{ flex: 1 }}
          />
        </View>
        {busy && <ActivityIndicator color={C.primary} />}

        <View style={styles.rates}>
          <Text style={styles.ratesTitle}>확률 안내</Text>
          {GACHA_RATES.map((r) => (
            <Text key={r.rarity} style={styles.rateLine}>
              <Text style={{ color: RARITY_COLOR[r.rarity], fontWeight: '900' }}>{r.rarity}</Text> {r.percent}%
              {r.rarity === 'SSR' && pickup ? ` (픽업 ${pickup.name} ${r.percent / 2}%)` : ''}
              {'  '}
              {CHARACTERS.filter((c) => c.rarity === r.rarity)
                .map((c) => c.name)
                .join(', ')}
            </Text>
          ))}
          <Text style={styles.small}>10회 모집은 SR 이상 1명 보장. 이미 가진 캐릭터는 돌파 재료 1개가 돼요.</Text>
        </View>
      </ScrollView>

      {/* 결과 */}
      <Modal visible={!!results} transparent animationType="fade" onRequestClose={() => setResults(null)}>
        <View style={styles.backdrop}>
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>모집 결과</Text>
            <View style={styles.grid}>
              {results?.map((r, i) => {
                const c = CHARACTER_BY_ID[r.character_id];
                if (!c) return null;
                return (
                  <View key={i} style={[styles.resCard, { borderColor: RARITY_COLOR[r.rarity] }]}>
                    <Portrait id={c.id} size={54} />
                    <Text style={[styles.resRarity, { color: RARITY_COLOR[r.rarity] }]}>{r.rarity}</Text>
                    <Text style={styles.resName} numberOfLines={1}>
                      {c.name.split(' ').pop()}
                    </Text>
                    <Text style={[styles.resTag, { color: r.is_new ? C.primary : C.sub }]}>
                      {r.is_new ? 'NEW' : '돌파재료+1'}
                    </Text>
                  </View>
                );
              })}
            </View>
            <Button label="확인" onPress={() => setResults(null)} />
          </View>
        </View>
      </Modal>

      {/* 상시 배너 교환: SSR 고르기 */}
      <Popup visible={exchangeOpen} title="교환할 SSR 선택" onClose={() => setExchangeOpen(false)} closeLabel="취소">
        {ssrList.map((c) => (
          <Pressable key={c.id} style={styles.pick} onPress={() => exchange(c.id)} disabled={busy}>
            <Portrait id={c.id} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pickName}>{c.name}</Text>
              <Text style={styles.small}>{owned[c.id] ? `보유 중 → 돌파 재료 +1` : '새 캐릭터'}</Text>
            </View>
          </Pressable>
        ))}
      </Popup>

      <Popup visible={!!exchanged} title="교환 완료" onClose={() => setExchanged(null)}>
        {exchanged && (
          <>
            <Portrait id={exchanged} size={140} />
            <Text style={styles.pickName}>{CHARACTER_BY_ID[exchanged]?.name}</Text>
          </>
        )}
      </Popup>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  tab: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
  },
  tabOn: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { color: C.text, fontWeight: '900' },
  body: { padding: 14, paddingTop: 0, gap: 14 },
  card: {
    backgroundColor: C.panel,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: C.border,
    padding: 14,
    gap: 4,
    overflow: 'hidden',
  },
  bannerName: { color: C.text, fontSize: 22, fontWeight: '900' },
  sub: { color: C.sub, fontSize: 12 },
  small: { color: C.sub, fontSize: 11, lineHeight: 16 },
  art: { alignItems: 'center', paddingVertical: 10, gap: 4 },
  pickupTag: {
    position: 'absolute',
    top: 14,
    right: 10,
    backgroundColor: C.danger,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    transform: [{ rotate: '8deg' }],
  },
  pickupTagText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  pickupName: { color: C.primary, fontSize: 20, fontWeight: '900' },
  collage: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  points: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  pointsText: { color: C.text, fontWeight: '800' },
  error: { color: C.danger, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10 },
  rates: { backgroundColor: C.panel, borderRadius: 12, padding: 12, gap: 6 },
  ratesTitle: { color: C.text, fontWeight: '900' },
  rateLine: { color: C.sub, fontSize: 12, lineHeight: 18 },
  backdrop: { flex: 1, backgroundColor: '#000000cc', alignItems: 'center', justifyContent: 'center', padding: 16 },
  resultBox: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: C.panel,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  resultTitle: { color: C.text, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  resCard: {
    width: '18%',
    minWidth: 62,
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: 10,
    paddingVertical: 6,
    backgroundColor: C.panelLight,
  },
  resRarity: { fontWeight: '900', fontSize: 11, marginTop: 2 },
  resName: { color: C.text, fontSize: 10, fontWeight: '700' },
  resTag: { fontSize: 9, fontWeight: '900' },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    alignSelf: 'stretch',
    backgroundColor: C.panelLight,
    borderRadius: 10,
    padding: 8,
  },
  pickName: { color: C.text, fontWeight: '900', fontSize: 16 },
});
