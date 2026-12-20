// 새 설치 파일(APK)이 나왔는지 확인하고, 앱 안에서 받아 설치 창을 띄웁니다.
// 화면·게임 내용은 push만으로 자동 업데이트되고(UpdateGate), 이건 엔진·아이콘처럼
// 앱 본체가 바뀌어 새 APK가 필요할 때만 뜹니다.
// 최신 APK 정보: 저장소의 release.json (빌드 후 `npm run release -- <빌드ID>`로 갱신)
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { C } from './ui';

// 시험용 앱(dev 채널로 빌드)은 dev 브랜치, 실제 앱은 main 브랜치의 release.json을 봄
const IS_DEV_APP = Updates.channel === 'dev';
const RELEASE_URL = `https://raw.githubusercontent.com/rujg1052/1220application/${IS_DEV_APP ? 'dev' : 'main'}/release.json`;

type Release = { runtimeVersion: string; apkUrl: string; notes?: string };
type Phase =
  | { kind: 'idle' }
  | { kind: 'downloading'; progress: number }
  | { kind: 'installing' }
  | { kind: 'error'; message: string };

export default function AppUpdateBanner() {
  const [release, setRelease] = useState<Release | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android' || !Updates.runtimeVersion) return;
    let alive = true;
    fetch(`${RELEASE_URL}?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((r: Release | null) => {
        if (!alive || !r?.apkUrl || !r.runtimeVersion) return;
        if (r.runtimeVersion !== Updates.runtimeVersion) setRelease(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!release || hidden) return null;

  const install = async () => {
    try {
      setPhase({ kind: 'downloading', progress: 0 });
      const dest = `${FileSystem.cacheDirectory}artua-${release.runtimeVersion.slice(0, 8)}.apk`;
      const task = FileSystem.createDownloadResumable(release.apkUrl, dest, {}, (p) => {
        if (p.totalBytesExpectedToWrite > 0) {
          setPhase({ kind: 'downloading', progress: p.totalBytesWritten / p.totalBytesExpectedToWrite });
        }
      });
      const res = await task.downloadAsync();
      if (!res || res.status !== 200) throw new Error(`다운로드 실패 (${res?.status ?? '응답 없음'})`);
      setPhase({ kind: 'installing' });
      const contentUri = await FileSystem.getContentUriAsync(res.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      });
      setPhase({ kind: 'idle' });
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const busy = phase.kind === 'downloading' || phase.kind === 'installing';

  return (
    <View style={styles.box}>
      <Text style={styles.title}>새 버전이 나왔어요</Text>
      <Text style={styles.body}>
        {release.notes ? `${release.notes}\n` : ''}
        설치 창이 뜨면 <Text style={styles.bold}>설치</Text>를 누르세요. 처음 한 번은 "이 출처 허용"을 켜야 해요. 계정과 보석은
        그대로예요.
      </Text>
      {phase.kind === 'downloading' && (
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${Math.round(phase.progress * 100)}%` }]} />
        </View>
      )}
      {phase.kind === 'error' && (
        <Text style={styles.error}>
          {phase.message}
          {'\n'}안 되면 "브라우저로 받기"를 눌러 주세요.
        </Text>
      )}
      <View style={styles.row}>
        <Pressable style={[styles.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={install}>
          <Text style={styles.btnText}>
            {phase.kind === 'downloading'
              ? `받는 중 ${Math.round(phase.progress * 100)}%`
              : phase.kind === 'installing'
                ? '설치 창 여는 중…'
                : '새 버전 설치'}
          </Text>
        </Pressable>
        {phase.kind === 'error' ? (
          <Pressable style={styles.ghost} onPress={() => Linking.openURL(release.apkUrl)}>
            <Text style={styles.ghostText}>브라우저로 받기</Text>
          </Pressable>
        ) : (
          !busy && (
            <Pressable style={styles.ghost} onPress={() => setHidden(true)}>
              <Text style={styles.ghostText}>나중에</Text>
            </Pressable>
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    margin: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.primary,
    gap: 8,
  },
  title: { color: C.primary, fontSize: 16, fontWeight: '900' },
  body: { color: C.text, fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '900' },
  error: { color: C.danger, fontSize: 12 },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#00000055', overflow: 'hidden' },
  fill: { height: 8, backgroundColor: C.primary },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  btn: { backgroundColor: C.primary, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10 },
  btnText: { color: '#1b1d2b', fontWeight: '900' },
  ghost: { paddingVertical: 10, paddingHorizontal: 8 },
  ghostText: { color: C.sub, fontWeight: '700' },
});
