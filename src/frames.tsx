// 늘어나는 도트 틀: 모서리 4개는 크기 그대로, 변과 속만 늘려서 어떤 크기의 버튼·창에도 맞음.
// 그림은 art/frames/<이름>_{tl,t,tr,l,c,r,bl,b,br}.png (ComfyUI로 만듦, scripts/comfy-map/bake_ui.py)
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { FRAMES } from './game/artIndex';

export type FrameName = 'gold' | 'violet' | 'blue' | 'red' | 'gray' | 'panel' | 'paper' | 'plate' | 'photo';
/** 모서리 기본 크기(화면 px) */
const CORNER: Record<FrameName, number> = { gold: 12, violet: 12, blue: 12, red: 12, gray: 12, panel: 24, paper: 22, plate: 20, photo: 24 };

export function Frame({ name, corner, hollow, inset = 0 }: { name: FrameName; corner?: number; /** 테두리만 (사진틀) */ hollow?: boolean; /** 음수면 바깥으로 삐져나오게 */ inset?: number }) {
  const c = corner ?? CORNER[name];
  const img = (k: string, style: object) => {
    const f = FRAMES[`${name}_${k}`];
    return f ? (
      <View key={k} style={[{ position: 'absolute' }, style]}>
        <Image source={f.src} resizeMode="stretch" fadeDuration={0} style={{ width: '100%', height: '100%' }} />
      </View>
    ) : null;
  };
  return (
    <View style={[StyleSheet.absoluteFill, { margin: inset }]} pointerEvents="none">
      {!hollow && img('c', { left: c - 0.5, right: c - 0.5, top: c - 0.5, bottom: c - 0.5 })}
      {img('t', { left: c - 0.5, right: c - 0.5, top: 0, height: c })}
      {img('b', { left: c - 0.5, right: c - 0.5, bottom: 0, height: c })}
      {img('l', { left: 0, top: c - 0.5, bottom: c - 0.5, width: c })}
      {img('r', { right: 0, top: c - 0.5, bottom: c - 0.5, width: c })}
      {img('tl', { left: 0, top: 0, width: c, height: c })}
      {img('tr', { right: 0, top: 0, width: c, height: c })}
      {img('bl', { left: 0, bottom: 0, width: c, height: c })}
      {img('br', { right: 0, bottom: 0, width: c, height: c })}
    </View>
  );
}

/** 버튼 색 → 틀. 글자색 규칙(onColor)과 맞게 밝은 틀/어두운 틀을 고름 */
export function frameFor(color: string, disabled?: boolean): FrameName {
  if (disabled) return 'gray';
  const m = /^#(..)(..)(..)/.exec(color);
  if (!m) return 'gold';
  const [r, g, b] = m.slice(1).map((v) => parseInt(v, 16));
  if (r + g + b < 400) return 'violet';
  if (b > r + 10) return 'blue';
  return r > g + 50 && b > g - 60 ? 'red' : 'gold';
}
