import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';
import type { RootStackParamList } from '../../App';
import { useGame } from '../game/GameContext';
import { CHARACTER_BY_ID, CHARACTERS } from '../game/characters';
import { Portrait } from '../game/Portrait';
import { Button, C, GemBadge } from '../ui';
import AppUpdateBanner from '../AppUpdateBanner';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

function versionLabel(): string {
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return '설치 버전';
  const d = Updates.createdAt;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `업데이트 ${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HomeScreen({ navigation }: Props) {
  const { status, error, gems, owned, selectedId, refresh } = useGame();
  const ownedCount = Object.keys(owned).length;
  const hero = (selectedId && owned[selectedId] && CHARACTER_BY_ID[selectedId]) || null;

  if (status === 'unconfigured') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.title}>아르투아</Text>
          <Text style={styles.message}>
            게임 서버가 아직 연결되지 않았어요.{'\n'}서버(Supabase)를 만든 뒤 업데이트로 연결됩니다.
          </Text>
          <Text style={styles.version}>{versionLabel()}</Text>
        </View>
        <AppUpdateBanner />
      </SafeAreaView>
    );
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} size="large" />
          <Text style={styles.message}>서버에 접속하는 중…</Text>
        </View>
        <AppUpdateBanner />
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.title}>접속 실패</Text>
          <Text style={styles.message}>{error}</Text>
          <Button label="다시 시도" onPress={refresh} />
        </View>
        <AppUpdateBanner />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>아르투아</Text>
          <Text style={styles.version}>{versionLabel()}</Text>
        </View>
        <GemBadge gems={gems} />
      </View>

      <View style={styles.heroBox}>
        {hero ? (
          <>
            <Portrait id={hero.id} size={140} />
            <Text style={styles.heroName}>{hero.name}</Text>
            <Text style={styles.heroSub}>모험에 데려갈 캐릭터</Text>
          </>
        ) : (
          <Text style={styles.message}>
            {ownedCount === 0
              ? '아직 동료가 없어요.\n뽑기로 첫 동료를 만나 보세요!'
              : '보관함에서 모험에 데려갈 캐릭터를 골라 주세요.'}
          </Text>
        )}
      </View>

      <View style={styles.menu}>
        <Button label="뽑기" onPress={() => navigation.navigate('Gacha')} />
        <Button
          label={`보관함 (${ownedCount}/${CHARACTERS.length})`}
          color="#8fb3ff"
          onPress={() => navigation.navigate('Collection')}
        />
        <Button
          label="모험 떠나기"
          color={C.ok}
          disabled={!hero}
          onPress={() => navigation.navigate('Adventure')}
        />
      </View>
      <AppUpdateBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  title: { color: C.text, fontSize: 26, fontWeight: '900' },
  version: { color: C.sub, fontSize: 12, marginTop: 2 },
  message: { color: C.sub, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  heroBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    margin: 20,
    backgroundColor: C.panel,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
    padding: 20,
  },
  heroName: { color: C.text, fontSize: 20, fontWeight: '800' },
  heroSub: { color: C.sub, fontSize: 13 },
  menu: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
});
