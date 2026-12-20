import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import {
  breakthroughCost,
  effectiveStats,
  EXP_PER,
  expToNext,
  ITEMS,
  levelUpCredits,
  MAX_BT,
  MAX_LEVEL,
  MAX_WEAPON,
  power,
  previewLevel,
  ServerState,
  WEAPON_UNLOCK_BT,
  weaponCost,
} from '../game/economy';
import { Portrait, WeaponIcon } from '../game/Portrait';
import { Bar, Button, C, Stars } from '../ui';
import { ResourceBar } from './HomeScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'CharacterDetail'>;

function Stepper({
  label,
  color,
  value,
  max,
  onChange,
}: {
  label: string;
  color: string;
  value: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={[styles.stepLabel, { color }]}>{label}</Text>
      <Text style={styles.small}>보유 {max}</Text>
      <View style={styles.stepRow}>
        <Pressable style={styles.stepBtn} onPress={() => onChange(Math.max(0, value - 1))}>
          <Text style={styles.stepBtnText}>−</Text>
        </Pressable>
        <Text style={styles.stepValue}>{value}</Text>
        <Pressable style={styles.stepBtn} onPress={() => onChange(Math.min(max, value + 1))}>
          <Text style={styles.stepBtnText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function CharacterDetailScreen({ route }: Props) {
  const { state, owned, selectedId, select, apply } = useGame();
  const c = CHARACTER_BY_ID[route.params.id];
  const o = owned[route.params.id];
  const [s, setS] = useState(0);
  const [m, setM] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  if (!c || !o || !state) {
    return (
      <View style={styles.root}>
        <Text style={styles.small}>보유하지 않은 캐릭터예요.</Text>
      </View>
    );
  }

  const items = state.items;
  const credits = state.profile.credits;
  const stats = effectiveStats(c, o);
  const gain = s * EXP_PER.exp_s + m * EXP_PER.exp_m;
  const preview = previewLevel(o.level, o.exp, gain);
  const lvCost = levelUpCredits(gain);
  const maxBt = MAX_BT[c.rarity];
  const btCost = breakthroughCost(o.breakthrough);
  const wCost = weaponCost(o.weapon_level);
  const weaponOpen = o.breakthrough >= WEAPON_UNLOCK_BT;

  const run = async (fn: () => Promise<{ state: ServerState }>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      apply(r.state);
      setMsg({ text: okText, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  // 최대 레벨까지 필요한 만큼만 물약 자동 선택 (큰 것부터)
  const autoFill = () => {
    let need = 0;
    for (let l = o.level; l < MAX_LEVEL; l++) need += expToNext(l);
    need -= o.exp;
    const hasM = items.exp_m ?? 0;
    const hasS = items.exp_s ?? 0;
    const useM = Math.min(hasM, Math.floor(need / EXP_PER.exp_m));
    const rest = need - useM * EXP_PER.exp_m;
    const useS = Math.min(hasS, Math.ceil(rest / EXP_PER.exp_s));
    setM(useM);
    setS(useS);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.body}>
      <View style={{ alignItems: 'flex-end' }}>
        <ResourceBar />
      </View>

      <View style={styles.hero}>
        <Portrait id={c.id} size={200} />
        <Text style={[styles.rarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
        <Text style={styles.name}>{c.name}</Text>
        <Stars n={o.breakthrough} max={maxBt} size={18} />
        <Text style={styles.power}>전투력 {power(c, o).toLocaleString()}</Text>
        <Button
          small
          label={selectedId === c.id ? '출전 중' : '출전 캐릭터로 정하기'}
          disabled={selectedId === c.id}
          onPress={() => select(c.id)}
        />
      </View>

      {msg && <Text style={[styles.msg, { color: msg.ok ? C.ok : C.danger }]}>{msg.text}</Text>}

      {/* 능력치 */}
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>능력치</Text>
        <View style={styles.statRow}>
          <Text style={styles.stat}>체력 {stats.hp}</Text>
          <Text style={styles.stat}>공격 {stats.atk}</Text>
          <Text style={styles.stat}>이동 {c.speed}</Text>
          <Text style={styles.stat}>사거리 {c.range}</Text>
        </View>
        <Text style={styles.skill}>
          스킬 · {c.skillName} <Text style={styles.small}>(재사용 {stats.skillCd}초)</Text>
        </Text>
        <Text style={styles.small}>{c.skillDesc}</Text>
        <Text style={styles.small}>3돌파·6돌파마다 스킬 재사용 시간 10% 감소</Text>
      </View>

      {/* 레벨 */}
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>
          레벨 {o.level}/{MAX_LEVEL}
          {gain > 0 && preview.level > o.level ? <Text style={{ color: C.ok }}>  → {preview.level}</Text> : null}
        </Text>
        <Bar
          ratio={o.level >= MAX_LEVEL ? 1 : (gain > 0 ? preview.exp : o.exp) / expToNext(gain > 0 ? preview.level : o.level)}
          color={C.ok}
        />
        {o.level < MAX_LEVEL ? (
          <>
            <View style={styles.stepWrap}>
              <Stepper label={ITEMS.exp_s.name} color={ITEMS.exp_s.color} value={s} max={items.exp_s ?? 0} onChange={setS} />
              <Stepper label={ITEMS.exp_m.name} color={ITEMS.exp_m.color} value={m} max={items.exp_m ?? 0} onChange={setM} />
            </View>
            <Text style={styles.small}>
              경험치 +{gain.toLocaleString()} · 크레딧 {lvCost.toLocaleString()} 필요 (보유 {credits.toLocaleString()})
            </Text>
            <View style={styles.row}>
              <Button small label="자동 선택" color="#8fb3ff" onPress={autoFill} style={{ flex: 1 }} />
              <Button
                small
                label="레벨업"
                disabled={busy || gain === 0 || lvCost > credits}
                onPress={() =>
                  run(async () => {
                    const r = await api.levelUp(c.id, s, m);
                    setS(0);
                    setM(0);
                    return r;
                  }, '레벨이 올랐어요!')
                }
                style={{ flex: 1 }}
              />
            </View>
          </>
        ) : (
          <Text style={styles.small}>최대 레벨이에요.</Text>
        )}
      </View>

      {/* 돌파 */}
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>
          돌파 {o.breakthrough}/{maxBt}
        </Text>
        <Text style={styles.small}>
          같은 캐릭터를 다시 모집하면 돌파 재료 1개. 돌파 1회마다 체력·공격 +6%
          , 5돌파에 전용 무기 해금
        </Text>
        <Text style={styles.cost}>
          돌파 재료 {o.shards}개 보유 · 필요 1개 + 크레딧 {btCost.toLocaleString()}
        </Text>
        <Button
          small
          label={o.breakthrough >= maxBt ? '최대 돌파' : '돌파하기'}
          disabled={busy || o.breakthrough >= maxBt || o.shards < 1 || credits < btCost}
          onPress={() => run(() => api.breakthrough(c.id), `${o.breakthrough + 1}돌파 달성!`)}
        />
      </View>

      {/* 전용 무기 */}
      <View style={[styles.panel, !weaponOpen && { opacity: 0.6 }]}>
        <View style={styles.row}>
          <WeaponIcon id={c.id} size={64} locked={!weaponOpen || o.weapon_level === 0} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.panelTitle}>
              전용 무기 · {c.weapon.name}
              {o.weapon_level > 0 ? <Text style={{ color: C.primary }}> +{o.weapon_level}</Text> : null}
            </Text>
            <Text style={styles.small}>{c.weapon.desc}</Text>
            <Text style={styles.small}>강화마다 공격 +5%, 체력 +2% (최대 +{MAX_WEAPON})</Text>
          </View>
        </View>
        {!weaponOpen ? (
          <Text style={styles.cost}>{WEAPON_UNLOCK_BT}돌파하면 열려요.</Text>
        ) : o.weapon_level >= MAX_WEAPON ? (
          <Text style={styles.cost}>최대 강화예요.</Text>
        ) : (
          <>
            <Text style={styles.cost}>
              {ITEMS.wmat.name} {wCost.wmat}개 (보유 {items.wmat ?? 0}) + 크레딧 {wCost.credits.toLocaleString()}
            </Text>
            <Button
              small
              label={o.weapon_level === 0 ? '무기 해금' : '무기 강화'}
              color="#fb923c"
              disabled={busy || (items.wmat ?? 0) < wCost.wmat || credits < wCost.credits}
              onPress={() =>
                run(() => api.weapon(c.id), o.weapon_level === 0 ? '전용 무기를 얻었어요!' : '강화 성공!')
              }
            />
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  body: { padding: 14, gap: 12, paddingBottom: 32 },
  hero: { alignItems: 'center', gap: 4 },
  rarity: { fontWeight: '900', fontSize: 13, marginTop: 6 },
  name: { color: C.text, fontSize: 24, fontWeight: '900' },
  power: { color: C.primary, fontWeight: '900', marginBottom: 6 },
  msg: { textAlign: 'center', fontWeight: '800' },
  panel: { backgroundColor: C.panel, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: C.border },
  panelTitle: { color: C.text, fontSize: 16, fontWeight: '900' },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { color: C.text, fontWeight: '700' },
  skill: { color: '#c084fc', fontWeight: '900', marginTop: 4 },
  small: { color: C.sub, fontSize: 12, lineHeight: 17 },
  cost: { color: C.text, fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepWrap: { flexDirection: 'row', gap: 10 },
  stepper: { flex: 1, backgroundColor: C.panelLight, borderRadius: 10, padding: 8, alignItems: 'center', gap: 2 },
  stepLabel: { fontWeight: '900', fontSize: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: C.text, fontSize: 18, fontWeight: '900' },
  stepValue: { color: C.text, fontSize: 18, fontWeight: '900', minWidth: 28, textAlign: 'center' },
});
