import React, { memo } from 'react';
import { Image, View } from 'react-native';
import { FACES, PORTRAITS, WEAPONS } from './artIndex';

// art/portraits/·art/weapons/의 그림 (목록은 npm run art가 artIndex.ts로 만듦).
// 파일을 바꾸거나 새 캐릭터 그림을 넣으면 push만으로 반영됩니다.

type Props = { id: string; size: number; locked?: boolean };

function PortraitImpl({ id, size, locked }: Props) {
  const img = FACES[id] ?? PORTRAITS[id]; // 일러스트에서 자른 얼굴이 있으면 그쪽
  if (!img) return <View style={{ width: size, height: size }} />;
  return (
    <Image
      source={img.src}
      style={{ width: size, height: size, borderRadius: size * 0.12, opacity: locked ? 0.18 : 1 }}
      tintColor={locked ? '#000000' : undefined}
      resizeMode="cover"
    />
  );
}

export const Portrait = memo(PortraitImpl);

function WeaponIconImpl({ id, size, locked }: Props) {
  const img = WEAPONS[id];
  if (!img) return <View style={{ width: size, height: size }} />;
  return <Image source={img.src} style={{ width: size, height: size, opacity: locked ? 0.35 : 1 }} resizeMode="contain" />;
}

export const WeaponIcon = memo(WeaponIconImpl);
