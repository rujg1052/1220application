import React, { useEffect, useState } from 'react';
import * as Updates from 'expo-updates';
import { LoadingScene } from './LoadingScene';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

/**
 * 앱을 켤 때 새 버전이 있으면 받자마자 바로 다시 불러옴 (한 번만 켜도 적용).
 * 네트워크가 느리거나 실패하면 기다리지 않고 지금 버전으로 시작.
 */
export function UpdateGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(__DEV__ || !Updates.isEnabled);
  const [message, setMessage] = useState('업데이트 확인 중…');

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    (async () => {
      try {
        const check = await withTimeout(Updates.checkForUpdateAsync(), 4000);
        if (check.isAvailable && !cancelled) {
          setMessage('새 버전을 받는 중…');
          await withTimeout(Updates.fetchUpdateAsync(), 30000);
          await Updates.reloadAsync();
          return;
        }
      } catch {
        // 오프라인·시간 초과 등: 지금 버전으로 계속
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [ready]);

  if (ready) return <>{children}</>;
  return <LoadingScene message={message} />;
}
