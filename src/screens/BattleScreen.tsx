import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';
import { claimStageReward } from '../api';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, HERO_PIXELS, heroPalette } from '../game/characters';
import { BattleState, createBattle, Input, MonsterKind, step } from '../game/engine';
import { STAGES } from '../game/stages';
import { Sprite } from '../game/Sprite';
import { Button, C } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Battle'>;

const MONSTER_PIXELS: Record<MonsterKind, string[]> = {
  s: ['........', '..GGGG..', '.GGGGGG.', 'GGEGGEGG', 'GGGGGGGG', 'GGGGGGGG', '.GGGGGG.', '........'],
  b: ['........', 'W......W', 'WW.BB.WW', 'WWBEEBWW', '.WBBBBW.', '..BBBB..', '...BB...', '........'],
  k: ['..BBBB..', '.BBBBBB.', '.BEBBEB.', '.BBBBBB.', '..BRRB..', '.AAAAAA.', '.A.AA.A.', '..B..B..'],
};
const MONSTER_PALETTE: Record<MonsterKind, Record<string, string>> = {
  s: { G: '#56c271', E: '#1b3d22' },
  b: { W: '#6b4c9a', B: '#3f2d5c', E: '#ff5577' },
  k: { B: '#e8e4d8', E: '#c0392b', R: '#8a8478', A: '#6d6f7a' },
};

const TICK_MS = 33;

/** 지도는 바뀌지 않으므로 한 번만 그림 */
const MapLayer = memo(function MapLayer({ map, tile }: { map: string[]; tile: number }) {
  return (
    <View>
      {map.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {row.split('').map((ch, x) => (
            <View
              key={x}
              style={{
                width: tile,
                height: tile,
                backgroundColor: ch === '#' ? '#4a3f35' : (x + y) % 2 === 0 ? '#5f8f4e' : '#5a894a',
                borderWidth: ch === '#' ? 2 : 0,
                borderColor: '#3a3129',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
});

export default function BattleScreen({ route, navigation }: Props) {
  const { selectedId, setGems } = useGame();
  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : undefined;
  const stage = STAGES.find((s) => s.id === route.params.stageId) ?? STAGES[0];
  const { width } = useWindowDimensions();

  const stateRef = useRef<BattleState | null>(null);
  const inputRef = useRef<Input>({ dx: 0, dy: 0, attack: false, skill: false });
  const [, setFrame] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [reward, setReward] = useState<{ status: 'idle' | 'sending' | 'done' | 'error'; message?: string }>({
    status: 'idle',
  });

  if (hero && (!stateRef.current || stateRef.current.stage.id !== stage.id)) {
    stateRef.current = createBattle(hero, stage);
  }

  // 게임 루프
  useEffect(() => {
    if (!hero) return;
    stateRef.current = createBattle(hero, stage);
    setReward({ status: 'idle' });
    let last = Date.now();
    const timer = setInterval(() => {
      const s = stateRef.current;
      if (!s) return;
      const now = Date.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      step(s, dt, inputRef.current);
      setFrame((f) => f + 1);
      if (s.status !== 'playing') clearInterval(timer);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [hero, stage, attempt]);

  const s = stateRef.current;

  // 클리어 보상 요청 (한 번만)
  useEffect(() => {
    if (!s || s.status !== 'won' || reward.status !== 'idle') return;
    setReward({ status: 'sending' });
    claimStageReward(stage.id, s.t * 1000)
      .then((gems) => {
        setGems(gems);
        setReward({ status: 'done', message: `보석 +${stage.reward}` });
      })
      .catch((e) => setReward({ status: 'error', message: e instanceof Error ? e.message : String(e) }));
  }, [s?.status, reward.status, stage, setGems, s]);

  const tile = Math.floor(Math.min(width - 16, 460) / (s?.cols ?? 9));

  if (!hero || !s) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>출전할 캐릭터가 없어요.</Text>
      </View>
    );
  }

  const p = s.player;
  const skillLeft = Math.max(0, p.skillReadyAt - s.t);
  const heroSize = tile * 0.9;
  const monsterSize = tile * 0.8;

  const setDir = (dx: number, dy: number) => {
    inputRef.current.dx = dx;
    inputRef.current.dy = dy;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.hud}>
        <Text style={styles.text}>
          {stage.id}. {stage.name}
        </Text>
        <View style={styles.hpBar}>
          <View style={[styles.hpFill, { width: `${(p.hp / p.maxHp) * 100}%` }]} />
          <Text style={styles.hpText}>
            {p.hp} / {p.maxHp}
          </Text>
        </View>
        <Text style={styles.sub}>남은 적 {s.monsters.filter((m) => m.hp > 0).length}</Text>
      </View>

      <View style={[styles.field, { width: tile * s.cols, height: tile * s.rows }]}>
        <MapLayer map={stage.map} tile={tile} />

        {s.effects.map((e) =>
          e.kind === 'line' ? (
            <Line key={e.id} x1={e.x * tile} y1={e.y * tile} x2={(e.x2 ?? e.x) * tile} y2={(e.y2 ?? e.y) * tile} color={e.color} thickness={Math.max(2, e.r * tile)} />
          ) : (
            <View
              key={e.id}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: (e.x - e.r) * tile,
                top: (e.y - e.r) * tile,
                width: e.r * 2 * tile,
                height: e.r * 2 * tile,
                borderRadius: e.r * tile,
                borderWidth: e.kind === 'ring' ? 3 : 0,
                borderColor: e.color,
                backgroundColor: e.kind === 'hit' ? e.color : `${e.color.slice(0, 7)}22`,
                opacity: e.kind === 'hit' ? 0.8 : 1,
              }}
            />
          )
        )}

        {s.monsters.map((m) =>
          m.hp <= 0 ? null : (
            <View
              key={m.id}
              style={{
                position: 'absolute',
                left: m.x * tile - monsterSize / 2,
                top: m.y * tile - monsterSize / 2,
                opacity: m.hitUntil > s.t ? 0.5 : 1,
              }}
            >
              <View style={[styles.miniBar, { width: monsterSize }]}>
                <View style={{ width: `${(m.hp / m.maxHp) * 100}%`, height: '100%', backgroundColor: C.danger }} />
              </View>
              <Sprite pixels={MONSTER_PIXELS[m.kind]} palette={MONSTER_PALETTE[m.kind]} size={monsterSize} />
              {m.frozenUntil > s.t && <View style={[StyleSheet.absoluteFill, styles.frozen]} />}
            </View>
          )
        )}

        <View
          style={{
            position: 'absolute',
            left: p.x * tile - heroSize / 2,
            top: p.y * tile - heroSize / 2,
            opacity: p.hitUntil > s.t ? 0.5 : 1,
          }}
        >
          <Sprite pixels={HERO_PIXELS} palette={heroPalette(hero)} size={heroSize} flip={p.faceX < -0.1} />
          {p.shieldUntil > s.t && <View style={[StyleSheet.absoluteFill, styles.shield]} />}
        </View>

        {s.status !== 'playing' && (
          <View style={styles.overlay}>
            <Text style={styles.result}>{s.status === 'won' ? '클리어!' : '쓰러졌어요…'}</Text>
            {s.status === 'won' && (
              <Text style={styles.text}>
                {reward.status === 'sending' ? '보상 받는 중…' : reward.message ?? ''}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="다시 하기" small onPress={() => setAttempt((a) => a + 1)} />
              <Button label="나가기" small color="#8fb3ff" onPress={() => navigation.goBack()} />
            </View>
          </View>
        )}
      </View>

      <View style={styles.controls}>
        <View style={styles.pad}>
          <PadButton label="▲" style={{ left: 52, top: 0 }} onDown={() => setDir(0, -1)} onUp={() => setDir(0, 0)} />
          <PadButton label="◀" style={{ left: 0, top: 52 }} onDown={() => setDir(-1, 0)} onUp={() => setDir(0, 0)} />
          <PadButton label="▶" style={{ left: 104, top: 52 }} onDown={() => setDir(1, 0)} onUp={() => setDir(0, 0)} />
          <PadButton label="▼" style={{ left: 52, top: 104 }} onDown={() => setDir(0, 1)} onUp={() => setDir(0, 0)} />
        </View>
        <View style={styles.actions}>
          <Pressable
            style={[styles.action, { backgroundColor: skillLeft > 0 ? C.panelLight : '#b06ad9' }]}
            onPressIn={() => (inputRef.current.skill = true)}
            onPressOut={() => (inputRef.current.skill = false)}
          >
            <Text style={styles.actionText}>{skillLeft > 0 ? Math.ceil(skillLeft) : hero.skillName}</Text>
          </Pressable>
          <Pressable
            style={[styles.action, styles.attack]}
            onPressIn={() => (inputRef.current.attack = true)}
            onPressOut={() => (inputRef.current.attack = false)}
          >
            <Text style={styles.actionText}>공격</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

function PadButton({ label, style, onDown, onUp }: { label: string; style: object; onDown: () => void; onUp: () => void }) {
  return (
    <Pressable style={[styles.padBtn, style]} onPressIn={onDown} onPressOut={onUp}>
      <Text style={styles.padText}>{label}</Text>
    </Pressable>
  );
}

function Line({ x1, y1, x2, y2, color, thickness }: { x1: number; y1: number; x2: number; y2: number; color: string; thickness: number }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (x1 + x2) / 2 - len / 2,
        top: (y1 + y2) / 2 - thickness / 2,
        width: len,
        height: thickness,
        backgroundColor: color,
        transform: [{ rotate: `${angle}rad` }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, alignItems: 'center' },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  hud: { width: '100%', paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  text: { color: C.text, fontWeight: '700' },
  sub: { color: C.sub, fontSize: 12 },
  hpBar: { height: 16, backgroundColor: C.panelLight, borderRadius: 8, overflow: 'hidden', justifyContent: 'center' },
  hpFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.ok },
  hpText: { color: '#fff', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  field: { overflow: 'hidden', borderRadius: 6 },
  miniBar: { height: 3, backgroundColor: '#00000066', marginBottom: 1 },
  frozen: { backgroundColor: '#9fe3ff66', borderRadius: 4 },
  shield: { borderWidth: 2, borderColor: '#f1c40f', borderRadius: 100 },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#000000aa',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  result: { color: C.primary, fontSize: 30, fontWeight: '900' },
  controls: {
    flex: 1,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  pad: { width: 156, height: 156 },
  padBtn: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: C.panelLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  padText: { color: C.text, fontSize: 20 },
  actions: { alignItems: 'center', gap: 14 },
  action: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  attack: { backgroundColor: C.danger, width: 92, height: 92, borderRadius: 46 },
  actionText: { color: '#fff', fontWeight: '900', fontSize: 14, textAlign: 'center' },
});
