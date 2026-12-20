import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';
import type { RootStackParamList } from '../../App';
import { useGame, useStamina } from '../game/GameContext';
import { CHARACTER_BY_ID, RARITY_COLOR } from '../game/characters';
import { power } from '../game/economy';
import { Portrait } from '../game/Portrait';
import { Button, C, Currency, Dot } from '../ui';
import AppUpdateBanner from '../AppUpdateBanner';
import AttendancePopup from './AttendancePopup';
import TutorialFlow from './TutorialFlow';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

function versionLabel(): string {
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return '설치 버전';
  const d = Updates.createdAt;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `업데이트 ${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** 상단 재화 표시줄 (다른 화면에서도 씀) */
export function ResourceBar() {
  const { state } = useGame();
  const st = useStamina();
  if (!state) return null;
  return (
    <View style={styles.resources}>
      <Currency
        color={C.ok}
        shape="bolt"
        value={`${st.value}/${st.max}`}
        sub={st.nextSec !== null ? fmtTime(st.nextSec) : undefined}
      />
      <Currency color="#facc15" shape="circle" value={state.profile.credits.toLocaleString()} />
      <Currency color={C.gem} value={state.profile.gems.toLocaleString()} />
    </View>
  );
}

function SideButton({ label, dot, onPress }: { label: string; dot: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.side, pressed && { opacity: 0.7 }]}>
      <Text style={styles.sideText}>{label}</Text>
      <Dot show={dot} />
    </Pressable>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { status, error, state, owned, selectedId, refresh } = useGame();
  const { width } = useWindowDimensions();
  const [attOpen, setAttOpen] = useState(false);
  const autoOpened = useRef(false);

  // 오늘 출석 안 했으면 처음 한 번 자동으로 띄움
  useEffect(() => {
    const inTutorial = (state?.profile.tutorial ?? 99) < 99;
    if (state && !inTutorial && !state.profile.att_claimed_today && !autoOpened.current) {
      autoOpened.current = true;
      setAttOpen(true);
    }
  }, [state]);

  if (status !== 'ready' || !state) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.logo}>아르투아</Text>
          {status === 'loading' && <ActivityIndicator color={C.primary} size="large" />}
          <Text style={styles.message}>
            {status === 'unconfigured'
              ? '게임 서버가 아직 연결되지 않았어요.'
              : status === 'error'
                ? `접속 실패\n${error}`
                : '서버에 접속하는 중…'}
          </Text>
          {status === 'error' && <Button label="다시 시도" onPress={refresh} />}
          <Text style={styles.version}>{versionLabel()}</Text>
        </View>
        <AppUpdateBanner />
      </SafeAreaView>
    );
  }

  // 처음 시작한 플레이어는 스토리·튜토리얼부터
  if ((state.profile.tutorial ?? 99) < 99) return <TutorialFlow />;

  const hero = selectedId ? CHARACTER_BY_ID[selectedId] : null;
  const ho = selectedId ? owned[selectedId] : undefined;
  const missionDot = state.missions.some((m) => !m.claimed && m.progress >= m.target);
  const portrait = Math.min(width * 0.72, 320);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.glow} pointerEvents="none" />
      <View style={styles.top}>
        <View>
          <Text style={styles.title}>아르투아</Text>
          <Text style={styles.version}>{versionLabel()}</Text>
        </View>
        <ResourceBar />
      </View>

      <View style={styles.stage}>
        <View style={styles.sideCol}>
          <SideButton label="출석" dot={!state.profile.att_claimed_today} onPress={() => setAttOpen(true)} />
          <SideButton label="임무" dot={missionDot} onPress={() => navigation.navigate('Missions')} />
          <SideButton label="우편" dot={state.mail_unread > 0} onPress={() => navigation.navigate('Mail')} />
        </View>

        {hero ? (
          <Pressable
            style={styles.heroBox}
            onPress={() => navigation.navigate('CharacterDetail', { id: hero.id })}
          >
            <Portrait id={hero.id} size={portrait} />
            <View style={styles.nameplate}>
              <Text style={[styles.rarity, { color: RARITY_COLOR[hero.rarity] }]}>{hero.rarity}</Text>
              <Text style={styles.heroName}>{hero.name}</Text>
              {ho && (
                <Text style={styles.heroSub}>
                  Lv.{ho.level} · {ho.breakthrough}돌파 · 전투력 {power(hero, ho).toLocaleString()}
                </Text>
              )}
            </View>
          </Pressable>
        ) : (
          <View style={styles.heroBox}>
            <Text style={styles.message}>
              아직 캐릭터가 없어요.{'\n'}우편함 보상을 받고 모집해 보세요!
            </Text>
          </View>
        )}
      </View>

      <View style={styles.menu}>
        <Button label="캐릭터" color="#8fb3ff" onPress={() => navigation.navigate('Collection')} style={styles.menuBtn} />
        <Button label="모집" color="#c084fc" onPress={() => navigation.navigate('Gacha')} style={styles.menuBtn} />
        <Button
          label="모험"
          onPress={() => navigation.navigate('Adventure')}
          disabled={!hero}
          style={{ ...styles.menuBtn, flex: 1.3 }}
        />
      </View>

      <AppUpdateBanner />
      <AttendancePopup visible={attOpen} onClose={() => setAttOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, overflow: 'hidden' },
  glow: {
    position: 'absolute',
    width: 520,
    height: 520,
    borderRadius: 260,
    backgroundColor: '#3a2a6a',
    opacity: 0.35,
    top: 90,
    alignSelf: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  logo: { color: C.primary, fontSize: 40, fontWeight: '900', letterSpacing: 4 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    gap: 8,
  },
  title: { color: C.primary, fontSize: 22, fontWeight: '900', letterSpacing: 2 },
  version: { color: C.sub, fontSize: 10, marginTop: 2 },
  resources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end', flexShrink: 1 },
  stage: { flex: 1, flexDirection: 'row' },
  sideCol: { paddingLeft: 12, paddingTop: 20, gap: 12, zIndex: 2 },
  side: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#272a3dcc',
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideText: { color: C.text, fontWeight: '900', fontSize: 13 },
  heroBox: { flex: 1, alignItems: 'center', justifyContent: 'center', marginLeft: -66 },
  nameplate: {
    marginTop: -26,
    backgroundColor: '#1b1d2bdd',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  rarity: { fontWeight: '900', fontSize: 12 },
  heroName: { color: C.text, fontSize: 20, fontWeight: '900' },
  heroSub: { color: C.sub, fontSize: 12, marginTop: 2 },
  message: { color: C.sub, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  menu: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingBottom: 12 },
  menuBtn: { flex: 1, paddingVertical: 18 },
});
