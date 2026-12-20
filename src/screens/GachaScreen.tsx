import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { pullGacha, fetchGems, PullResult } from '../api';
import { useGame } from '../game/GameContext';
import {
  CHARACTER_BY_ID,
  CHARACTERS,
  GACHA_COST,
  GACHA_RATES,
  HERO_PIXELS,
  RARITY_COLOR,
  heroPalette,
} from '../game/characters';
import { Sprite } from '../game/Sprite';
import { Button, C, GemBadge } from '../ui';

export default function GachaScreen() {
  const { gems, setGems, setOwned, owned, selectedId, select } = useGame();
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PullResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pull = async (count: 1 | 10) => {
    setBusy(true);
    setError(null);
    try {
      const res = await pullGacha(count);
      setResults(res);
      setOwned((prev) => {
        const next = { ...prev };
        for (const r of res) next[r.character_id] = (next[r.character_id] ?? 0) + 1;
        return next;
      });
      // 처음 뽑은 캐릭터는 바로 모험용으로 지정
      if (!selectedId || !owned[selectedId]) {
        const best = [...res].sort((a, b) => rank(b.rarity) - rank(a.rarity))[0];
        if (best) select(best.character_id);
      }
      setGems(await fetchGems());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.safe}>
      <View style={styles.top}>
        <Text style={styles.title}>별빛 소환</Text>
        <GemBadge gems={gems} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {busy ? (
          <View style={styles.stage}>
            <ActivityIndicator color={C.primary} size="large" />
            <Text style={styles.sub}>소환 중…</Text>
          </View>
        ) : results ? (
          <View style={styles.grid}>
            {results.map((r, i) => {
              const c = CHARACTER_BY_ID[r.character_id];
              if (!c) return null;
              return (
                <View key={i} style={[styles.card, { borderColor: RARITY_COLOR[r.rarity] }]}>
                  <Text style={[styles.rarity, { color: RARITY_COLOR[r.rarity] }]}>{r.rarity}</Text>
                  <Sprite pixels={HERO_PIXELS} palette={heroPalette(c)} size={48} />
                  <Text style={styles.cardName} numberOfLines={2}>
                    {c.name}
                  </Text>
                  {r.is_new && <Text style={styles.newTag}>NEW</Text>}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.stage}>
            <Text style={styles.sub}>보석으로 새로운 동료를 소환해요.</Text>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.buttons}>
          <Button
            label={`1회 소환 · ${GACHA_COST[1]}`}
            onPress={() => pull(1)}
            disabled={busy || gems < GACHA_COST[1]}
            style={{ flex: 1 }}
          />
          <Button
            label={`10회 소환 · ${GACHA_COST[10]}`}
            onPress={() => pull(10)}
            disabled={busy || gems < GACHA_COST[10]}
            color="#ff9f43"
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.rates}>
          <Text style={styles.ratesTitle}>소환 확률</Text>
          {GACHA_RATES.map((r) => {
            const pool = CHARACTERS.filter((c) => c.rarity === r.rarity);
            return (
              <Text key={r.rarity} style={styles.rateLine}>
                <Text style={{ color: RARITY_COLOR[r.rarity], fontWeight: '800' }}>{r.rarity}</Text>
                {`  ${r.percent}%  (캐릭터별 ${(r.percent / pool.length).toFixed(2)}%)`}
              </Text>
            );
          })}
          <Text style={styles.rateNote}>10회 소환은 SR 이상 1명이 보장돼요. 결과는 서버에서 정해집니다.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function rank(r: string): number {
  return r === 'SSR' ? 3 : r === 'SR' ? 2 : 1;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  body: { padding: 16, gap: 16 },
  stage: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.panel,
    borderRadius: 16,
    gap: 12,
  },
  sub: { color: C.sub, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  card: {
    width: '18%',
    minWidth: 62,
    alignItems: 'center',
    backgroundColor: C.panel,
    borderRadius: 10,
    borderWidth: 2,
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 4,
  },
  rarity: { fontSize: 12, fontWeight: '900' },
  cardName: { color: C.text, fontSize: 10, textAlign: 'center' },
  newTag: { color: C.danger, fontSize: 10, fontWeight: '900' },
  error: { color: C.danger, textAlign: 'center', fontSize: 14 },
  buttons: { flexDirection: 'row', gap: 10 },
  rates: { backgroundColor: C.panel, borderRadius: 12, padding: 14, gap: 4 },
  ratesTitle: { color: C.text, fontWeight: '800', marginBottom: 4 },
  rateLine: { color: C.sub, fontSize: 13 },
  rateNote: { color: C.sub, fontSize: 12, marginTop: 6 },
});
