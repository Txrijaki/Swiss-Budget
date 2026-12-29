import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { RADIUS } from '../theme';

export function GlassCard({ children, theme, style, contentStyle, padded = true, elevated = false }) {
  const lite = Boolean(theme?.liteGlass);
  const useBlur = Boolean(theme?.glassQuality?.useBlur && !lite);
  const blurIntensity = theme?.glassQuality?.blurIntensity ?? (Platform.OS === 'ios' ? 32 : 18);
  const glassFace = theme?.glassFace ?? theme?.glass ?? 'rgba(255,255,255,0.88)';
  const glassDepth = theme?.glassDepth ?? theme?.glass ?? 'rgba(235,244,254,0.78)';
  const glassRim = theme?.glassRim ?? theme?.glassBorder ?? 'rgba(255,255,255,0.95)';

  return (
    <View
      style={[
        styles.wrapper,
        {
          borderColor: theme?.glassBorder ?? 'rgba(205,223,243,0.75)',
          shadowColor: theme?.shadowColor ?? '#1b3556',
          backgroundColor: lite ? theme?.panel : 'transparent',
          shadowOpacity: elevated ? (theme?.mode === 'dark' ? 0.34 : 0.14) : (theme?.mode === 'dark' ? 0.24 : 0.08),
          shadowRadius: elevated ? 26 : 18,
          elevation: elevated ? 6 : 2,
        },
        style,
      ]}
    >
      {useBlur ? (
        <BlurView
          intensity={Platform.OS === 'ios' ? blurIntensity : Math.round(blurIntensity * 0.6)}
          tint={theme?.blurTint ?? 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {!lite ? (
        <>
          <LinearGradient
            colors={[glassFace, glassDepth]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View pointerEvents="none" style={[styles.topRim, { backgroundColor: glassRim }]} />
        </>
      ) : null}
      <View style={[padded ? styles.content : null, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 10 },
  },
  topRim: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: StyleSheet.hairlineWidth,
    opacity: 0.75,
  },
  content: {
    padding: 16,
  },
});
