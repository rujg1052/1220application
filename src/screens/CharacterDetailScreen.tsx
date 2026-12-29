// 캐릭터 육성: 대기실 장면에 캐릭터가 크게 서 있고, 오른쪽 가장자리 아이콘으로 정보·레벨·돌파·무기를 고름.
// 내용은 칸 없이 아래쪽 그늘 위에 바로 놓임.
import { affLevel, affProgress, bondOf, idleMood, TIRED, TRAITS, useBond } from '../game/bond';
import { FRAG_SHARD } from '../game/economy';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { Bar, C, Stars } from '../ui';
import { EdgeIcon, Scene, SceneButton, Shade, shadow, Standing, TopBar } from '../scene';
import { BOND_STORY } from '../game/bondStory';
import type { StoryLine } from '../game/story';
import StoryView from './StoryView';

type Tab = 'info' | 'level' | 'bt' | 'weapon';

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
  const [episode, setEpisode] = useState<StoryLine[] | null>(null);
  const [tab, setTab] = useState<Tab>('info');
  useBond();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (!c || !o || !state) {
    return (
      <Scene bg="detail" fallback="roster">
        <TopBar title="캐릭터" />
        <View style={styles.empty}>
          <Text style={styles.small}>보유하지 않은 캐릭터예요.</Text>
        </View>
      </Scene>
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

  const tabs: { key: Tab; icon: string; label: string; dot?: boolean }[] = [
    { key: 'info', icon: 'info', label: '정보' },
    { key: 'level', icon: 'potion', label: '레벨' },
    { key: 'bt', icon: 'star', label: '돌파', dot: o.shards > 0 && o.breakthrough < maxBt },
    { key: 'weapon', icon: 'sword', label: '무기' },
  ];
  const panelH = height * 0.46;

  return (
    <Scene bg="detail" fallback="roster">
      <View style={[styles.stand, { bottom: panelH - height * 0.03 }]} pointerEvents="none">
        <Standing id={c.id} height={height * 0.44} maxWidth={width * 0.56} mood={idleMood(c.id)} />
      </View>

      <TopBar title={c.name} sub={`${c.rarity} · 전투력 ${power(c, o).toLocaleString()}`} only={['credits']} />

      {/* 왼쪽 위: 요약 */}
      <View style={[styles.summary, { top: insets.top + 56 }]} pointerEvents="box-none">
        <Text style={[styles.rarity, { color: RARITY_COLOR[c.rarity] }]}>{c.rarity}</Text>
        <Text style={styles.lv}>Lv.{o.level}</Text>
        <Stars n={o.breakthrough} max={maxBt} size={15} style={shadow} />
        <SceneButton
          small
          label={selectedId === c.id ? '대표 캐릭터' : '대표로 정하기'}
          disabled={selectedId === c.id}
          color={C.quiet}
          onPress={() => select(c.id)}
          style={{ marginTop: 8, alignSelf: 'flex-start' }}
        />
      </View>

      {/* 오른쪽 가장자리: 탭 아이콘 */}
      <View style={[styles.tabs, { top: insets.top + 56 }]}>
        {tabs.map((t) => (
          <EdgeIcon
            key={t.key}
            icon={t.icon}
            label={t.label}
            size={34}
            dot={t.dot}
            onPress={() => {
              setTab(t.key);
              setMsg(null);
            }}
            style={[styles.tab, tab === t.key && styles.tabOn]}
          />
        ))}
      </View>

      {/* 아래: 고른 탭 내용 */}
      <Shade side="bottom" height={panelH + 40} opacity={0.95} />
      <ScrollView
        style={[styles.panel, { height: panelH }]}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 10 }}
      >
        {msg && <Text style={[styles.msg, { color: msg.ok ? '#7ee0a8' : '#ff8a80' }]}>{msg.text}</Text>}
        {tab === 'info' && (
      <View style={styles.section}>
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
        {(() => {
          const b = bondOf(c.id);
          const tr = TRAITS[c.id];
          const prog = affProgress(b.aff);
          return (
            <>
              <Text style={[styles.panelTitle, { marginTop: 8 }]}>마음</Text>
              <View style={styles.statRow}>
                <Text style={styles.stat}>
                  호감도 <Text style={{ color: '#ff8fb3' }}>{'♥'.repeat(affLevel(b.aff))}</Text>
                  {prog ? ` (${prog[0]}/${prog[1]})` : ' (최대)'}
                </Text>
                <Text style={[styles.stat, b.fatigue >= TIRED && { color: '#ff9a7a' }]}>피로 {Math.round(b.fatigue)}</Text>
              </View>
              {tr && (
                <View style={styles.statRow}>
                  <Text style={styles.stat}>눈치 {tr.perceptive}</Text>
                  <Text style={styles.stat}>표정 드러내기 {tr.expressive}</Text>
                </View>
              )}
              <Text style={styles.small}>
                전투에 나가면 피로가 쌓이고 1시간에 12씩 풀려요. 피로 {TIRED} 이상이면 공격력 -10%.
                로비에서 말을 걸거나 함께 싸우면 호감도가 올라요{state.v3 ? ' (♥ 단계마다 보석)' : ''}.
              </Text>
              {/* 인연 이야기: 호감도 단계에 따라 열림 */}
              <View style={[styles.statRow, { flexWrap: 'wrap' }]}>
                {(BOND_STORY[c.id] ?? []).map((ep) => {
                  const open = affLevel(b.aff) >= ep.lv;
                  return (
                    <SceneButton
                      key={ep.lv}
                      small
                      label={open ? `▶ ${ep.title}` : `🔒 ♥${ep.lv}에 열림`}
                      color={open ? '#fbcfe8' : C.quiet}
                      disabled={!open}
                      onPress={() => setEpisode(ep.lines)}
                    />
                  );
                })}
              </View>
              {state.v3 && (
                <View style={[styles.statRow, { alignItems: 'center' }]}>
                  <SceneButton
                    small
                    label={`간식 주기 (${items.snack ?? 0})`}
                    color="#f9a8d4"
                    disabled={busy || (items.snack ?? 0) < 1 || b.fatigue < 1}
                    onPress={() => run(() => api.bondRest(c.id), '간식을 먹고 기운을 차렸어요! (피로 -50)')}
                  />
                  <SceneButton
                    small
                    label={`조각 ${items['frag_' + c.id] ?? 0}/${FRAG_SHARD} → 돌파 재료`}
                    color="#c4b5fd"
                    disabled={busy || (items['frag_' + c.id] ?? 0) < FRAG_SHARD}
                    onPress={() => run(() => api.fragUse(c.id), '조각을 모아 돌파 재료 1개를 만들었어요.')}
                  />
                </View>
              )}
            </>
          );
        })()}
      </View>
        )}
        {tab === 'level' && (
      <View style={styles.section}>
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
              <SceneButton small label="자동 선택" color={C.quiet} onPress={autoFill} style={{ flex: 1 }} />
              <SceneButton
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
        )}
        {tab === 'bt' && (
      <View style={styles.section}>
        <Text style={styles.panelTitle}>
          돌파 {o.breakthrough}/{maxBt}
        </Text>
        <Text style={styles.small}>
          같은 캐릭터를 다시 모집하면 돌파 재료 1개. 돌파 1회마다 체력·공격 +6%, 5돌파에 전용 무기 해금
        </Text>
        <Text style={styles.cost}>
          돌파 재료 {o.shards}개 보유 · 필요 1개 + 크레딧 {btCost.toLocaleString()}
        </Text>
        <SceneButton
          small
          label={o.breakthrough >= maxBt ? '최대 돌파' : '돌파하기'}
          disabled={busy || o.breakthrough >= maxBt || o.shards < 1 || credits < btCost}
          onPress={() => run(() => api.breakthrough(c.id), `${o.breakthrough + 1}돌파 달성!`)}
        />
      </View>
        )}
        {tab === 'weapon' && (
      <View style={[styles.section, !weaponOpen && { opacity: 0.75 }]}>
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
            <SceneButton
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
        )}
      </ScrollView>
      {episode && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}>
          <StoryView lines={episode} onDone={() => setEpisode(null)} />
        </View>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  summary: { position: 'absolute', left: 14, gap: 2 },
  rarity: { fontWeight: '900', fontSize: 13, ...shadow },
  lv: { color: '#fff', fontSize: 22, fontWeight: '900', ...shadow },
  tabs: { position: 'absolute', right: 6, gap: 8 },
  tab: { paddingVertical: 4, borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: C.primary, backgroundColor: '#00000066' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  section: { gap: 8 },
  name: { color: '#fff', fontSize: 24, fontWeight: '900', ...shadow },
  power: { color: C.primary, fontWeight: '900', ...shadow },
  msg: { textAlign: 'center', fontWeight: '900', ...shadow },
  panelTitle: { color: '#fff', fontSize: 17, fontWeight: '900', ...shadow },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stat: { color: '#fff', fontWeight: '800', ...shadow },
  skill: { color: '#d7b8ff', fontWeight: '900', marginTop: 4, ...shadow },
  small: { color: '#d4d1e4', fontSize: 12, lineHeight: 17, ...shadow },
  cost: { color: '#fff', fontSize: 13, fontWeight: '800', ...shadow },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepWrap: { flexDirection: 'row', gap: 10 },
  stepper: { flex: 1, borderRadius: 8, borderWidth: 1, borderColor: '#ffffff30', backgroundColor: '#00000055', padding: 8, alignItems: 'center', gap: 2 },
  stepLabel: { fontWeight: '900', fontSize: 12, ...shadow },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#0f0b26',
    backgroundColor: '#5a5670',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  stepValue: { color: '#fff', fontSize: 18, fontWeight: '900', minWidth: 28, textAlign: 'center', ...shadow },
});
