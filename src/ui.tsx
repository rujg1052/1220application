import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

export const C = {
  bg: '#1b1d2b',
  panel: '#272a3d',
  panelLight: '#33374f',
  border: '#454a6b',
  text: '#f2f2f7',
  sub: '#a3a8c3',
  gem: '#5fd3f3',
  primary: '#f0b429',
  danger: '#e5534b',
  ok: '#4cc38a',
};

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
        style,
      ]}
    >
      <Text style={[styles.buttonText, small && { fontSize: 14 }, disabled && { color: C.sub }]}>{label}</Text>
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
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#00000040',
  },
  buttonSmall: { paddingVertical: 9, paddingHorizontal: 12 },
  buttonText: { color: '#1b1d2b', fontSize: 17, fontWeight: '800' },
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
