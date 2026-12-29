import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RADIUS } from '../theme';

// Crisp native elevated card (no per-card BlurView for smooth 60/120fps scrolling
// and clean visual separation; BlurView is reserved for floating chrome).
export function GlassCard({ children, theme, style, contentStyle, padded = true, elevated = false }) {
  const isDark = theme?.mode === 'dark';
  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: theme?.panel ?? (isDark ? '#141d2b' : '#ffffff'),
          borderColor: theme?.cardBorder ?? theme?.line ?? 'rgba(15, 30, 50, 0.08)',
          shadowColor: theme?.shadowColor ?? '#0e223d',
          shadowOpacity: isDark ? (elevated ? 0.34 : 0.22) : (elevated ? 0.09 : 0.045),
          shadowRadius: elevated ? 20 : 12,
          elevation: elevated ? 4 : 1,
        },
        style,
      ]}
    >
      <View style={[padded ? styles.content : null, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: RADIUS.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
  },
  content: {
    padding: 16,
  },
});
