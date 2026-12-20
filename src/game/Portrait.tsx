import React, { memo } from 'react';
import { Image, ImageSourcePropType, View } from 'react-native';

// art/portraits/의 그림. 파일을 바꾸면 push만으로 반영됩니다.
// 캐릭터를 추가하면 여기에도 한 줄 추가하세요.
const PORTRAITS: Record<string, ImageSourcePropType> = {
  c01: require('../../art/portraits/c01.png'),
  c02: require('../../art/portraits/c02.png'),
  c03: require('../../art/portraits/c03.png'),
  c04: require('../../art/portraits/c04.png'),
  c05: require('../../art/portraits/c05.png'),
  c06: require('../../art/portraits/c06.png'),
  c07: require('../../art/portraits/c07.png'),
  c08: require('../../art/portraits/c08.png'),
};

type Props = { id: string; size: number; locked?: boolean };

function PortraitImpl({ id, size, locked }: Props) {
  const src = PORTRAITS[id];
  if (!src) return <View style={{ width: size, height: size }} />;
  return (
    <Image
      source={src}
      style={{ width: size, height: size, borderRadius: size * 0.12, opacity: locked ? 0.18 : 1 }}
      tintColor={locked ? '#000000' : undefined}
      resizeMode="cover"
    />
  );
}

export const Portrait = memo(PortraitImpl);

// art/weapons/의 전용 무기 그림
const WEAPONS: Record<string, ImageSourcePropType> = {
  c01: require('../../art/weapons/c01.png'),
  c02: require('../../art/weapons/c02.png'),
  c03: require('../../art/weapons/c03.png'),
  c04: require('../../art/weapons/c04.png'),
  c05: require('../../art/weapons/c05.png'),
  c06: require('../../art/weapons/c06.png'),
  c07: require('../../art/weapons/c07.png'),
  c08: require('../../art/weapons/c08.png'),
};

function WeaponIconImpl({ id, size, locked }: Props) {
  const src = WEAPONS[id];
  if (!src) return <View style={{ width: size, height: size }} />;
  return (
    <Image
      source={src}
      style={{ width: size, height: size, opacity: locked ? 0.35 : 1 }}
      resizeMode="contain"
    />
  );
}

export const WeaponIcon = memo(WeaponIconImpl);
