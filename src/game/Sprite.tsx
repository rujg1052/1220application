import React, { memo } from 'react';
import { View } from 'react-native';

type Props = {
  pixels: string[];
  palette: Record<string, string>;
  size: number; // 전체 한 변 길이(px)
  flip?: boolean;
};

/** 문자열 격자로 그리는 도트 그림. 위치가 바뀌어도 다시 그리지 않도록 memo 처리 */
function SpriteImpl({ pixels, palette, size, flip }: Props) {
  const cols = pixels[0].length;
  const px = size / cols;
  return (
    <View style={{ width: size, height: size, transform: flip ? [{ scaleX: -1 }] : undefined }}>
      {pixels.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row', height: px }}>
          {row.split('').map((ch, x) => (
            <View
              key={x}
              style={{
                width: px,
                height: px,
                backgroundColor: ch === '.' ? 'transparent' : palette[ch] ?? 'transparent',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export const Sprite = memo(SpriteImpl);
