import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { Reward, rewardParts } from './game/economy';

// 아르투아 색: 밤의 남보라 + 별등의 놋쇠빛. 글자는 순백 대신 양피지색
export const C = {
  bg: '#120e30',
  panel: '#1d1742',
  panelLight: '#2e2660',
  border: '#574a8c',
  text: '#fbf1dc',
  sub: '#c0b6dc',
  gem: '#7fd6f0',
  primary: '#e9b95c',
  /** 놋쇠보다 밝은 등불빛: 제목·테두리 */
  glow: '#ffe3a3',
  /** 보조 버튼 */
  quiet: '#4a3f86',
  /** 밝은 버튼 위 글자 */
  ink: '#2a1a0c',
  danger: '#f0707a',
  ok: '#7be0a8',
};

/** 버튼 색에 맞는 글자색 */
export const onColor = (color: string) => (color === C.quiet ? C.text : C.ink);

/** 핵심 버튼의 놋쇠 광택 (앱과 웹에서 속성 이름이 다름) */
export function grad(dir: string, ...stops: string[]): ViewStyle {
  const v = `linear-gradient(${dir}, ${stops.join(', ')})`;
  return (Platform.OS === 'web' ? { backgroundImage: v } : { experimental_backgroundImage: v }) as ViewStyle;
}
export const brass = grad('to bottom', '#ffe0a0', '#e9b95c 45%', '#d19a3e');

export function Button({
  label,
  onPress,
  disabled,
  color = C.primary,
  style,
  small,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  style?: ViewStyle;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: disabled ? C.panelLight : color, opacity: pressed ? 0.75 : 1 },
        !disabled && color === C.primary && brass,
        style,
      ]}
    >
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: onColor(color) }, disabled && { color: C.sub }]}>{label}</Text>
    </Pressable>
  );
}

export function GemBadge({ gems }: { gems: number }) {
  return (
    <View style={styles.gem}>
      <View style={styles.gemIcon} />
      <Text style={styles.gemText}>{gems.toLocaleString()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 6,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: '#0f0b26',
  },
  buttonSmall: { paddingVertical: 9, paddingHorizontal: 12 },
  buttonText: { color: C.ink, fontSize: 17, fontWeight: '800' },
  gem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.panel,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: C.border,
  },
  gemIcon: {
    width: 12,
    height: 12,
    backgroundColor: C.gem,
    transform: [{ rotate: '45deg' }],
    marginRight: 8,
  },
  gemText: { color: C.text, fontWeight: '800', fontSize: 15 },
});

// ---------------- 게임 공통 UI ----------------

/** 재화 한 칸 (아이콘 + 숫자) */
export function Currency({ color, value, sub, shape = 'diamond' }: { color: string; value: string; sub?: string; shape?: 'diamond' | 'circle' | 'bolt' }) {
  return (
    <View style={ui.currency}>
      <View
        style={[
          ui.icon,
          { backgroundColor: color },
          shape === 'diamond' && { transform: [{ rotate: '45deg' }], borderRadius: 2 },
          shape === 'circle' && { borderRadius: 7 },
          shape === 'bolt' && { borderRadius: 3, width: 9, height: 14 },
        ]}
      />
      <Text style={ui.currencyText}>{value}</Text>
      {sub ? <Text style={ui.currencySub}>{sub}</Text> : null}
    </View>
  );
}

/** 빨간 점 (받을 것이 있을 때) */
export function Dot({ show, style }: { show: boolean; style?: ViewStyle }) {
  if (!show) return null;
  return <View style={[ui.dot, style]} />;
}

/** 보상 칩 목록 */
export function RewardChips({ reward, size = 'm', solid }: { reward: Reward; size?: 's' | 'm'; /** 밝은 바탕(종이) 위에서 */ solid?: boolean }) {
  const parts = rewardParts(reward);
  return (
    <View style={ui.chips}>
      {parts.map((p, i) => (
        <View key={i} style={[ui.chip, { borderColor: p.color }, size === 's' && ui.chipS, solid && { backgroundColor: '#2a2433' }]}>
          <Text style={[ui.chipText, { color: p.color }, size === 's' && { fontSize: 11 }]}>{p.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** 가운데 뜨는 창 */
export function Popup({
  visible,
  title,
  children,
  onClose,
  closeLabel = '확인',
}: {
  visible: boolean;
  title: string;
  children?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={ui.backdrop}>
        <View style={ui.popup}>
          <Text style={ui.popupTitle}>{title}</Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
            {children}
          </ScrollView>
          <Button label={closeLabel} onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 6 }} />
        </View>
      </View>
    </Modal>
  );
}

/** 진행 막대 */
export function Bar({ ratio, color = C.primary, height = 8, style }: { ratio: number; color?: string; height?: number; style?: ViewStyle }) {
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: '#00000066', overflow: 'hidden' }, style]}>
      <View style={{ height, width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, backgroundColor: color }} />
    </View>
  );
}

export function Stars({ n, max = 3, size = 14, style }: { n: number; max?: number; size?: number; style?: TextStyle }) {
  return (
    <Text style={[{ fontSize: size, letterSpacing: 1 }, style]}>
      {Array.from({ length: max }, (_, i) => (
        <Text key={i} style={{ color: i < n ? C.primary : '#6a5f96' }}>
          ★
        </Text>
      ))}
    </Text>
  );
}

const ui = StyleSheet.create({
  currency: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00000055',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 7,
  },
  icon: { width: 11, height: 11 },
  currencyText: { color: C.text, fontWeight: '800', fontSize: 13 },
  currencySub: { color: C.sub, fontSize: 10, fontWeight: '700' },
  dot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: C.danger,
    borderWidth: 2,
    borderColor: C.bg,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#00000033' },
  chipS: { paddingHorizontal: 6, paddingVertical: 2 },
  chipText: { fontWeight: '800', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: '#05040acc', alignItems: 'center', justifyContent: 'center', padding: 24 },
  popup: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#17113af5',
    borderRadius: 12,
    borderTopWidth: 2,
    borderColor: C.primary,
    padding: 18,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  popupTitle: { color: C.glow, fontSize: 20, fontWeight: '900', textAlign: 'center' },
});
