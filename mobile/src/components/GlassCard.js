import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { RADIUS } from '../theme';

export function GlassCard({ theme, style, children }) {
  return (
    <View
      style={[
        styles.wrapper,
        {
          borderColor: theme.glassBorder,
          shadowColor: theme.shadowColor,
          backgroundColor: theme.glass,
        },
        style,
      ]}
    >
      {!theme.liteGlass && <BlurView
        intensity={Platform.OS === 'ios' ? 32 : 18}
        tint={theme.blurTint}
        style={StyleSheet.absoluteFill}
      />}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  content: {
    padding: 16,
  },
});
