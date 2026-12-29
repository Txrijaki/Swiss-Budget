import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../haptics';
import { tr } from '../i18n';
import { RADIUS, SPRING, TOUCH_MIN } from '../theme';
import { AppIcon } from './Icons';

export function ToastBanner({ message, theme, bottomOffset, icon = 'check' }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;
  const reduceMotion = Boolean(theme?.reduceMotion);

  useEffect(() => {
    if (!message) {
      opacity.setValue(0);
      translateY.setValue(12);
      return;
    }
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    opacity.setValue(0);
    translateY.setValue(14);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, ...SPRING.snappy }),
    ]).start();
  }, [message, reduceMotion, opacity, translateY]);

  if (!message) return null;
  const bg = theme.toastBg ?? theme.ink;
  const fg = theme.toastInk ?? theme.panel;

  return (
    <View
      pointerEvents="none"
      style={[styles.toastHost, { bottom: bottomOffset }]}
    >
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          {
            backgroundColor: bg,
            shadowColor: theme.shadowColor,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={[styles.toastIcon, { backgroundColor: theme.positive }]}>
          <AppIcon name={icon} size={13} color="#ffffff" strokeWidth={2.8} />
        </View>
        <Text style={[styles.toastText, { color: fg }]} numberOfLines={2}>
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

export function StorageErrorBanner({
  message,
  theme,
  lang,
  onRetry,
  onDismiss,
}) {
  if (!message) return null;
  const e = tr(lang).errors;
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: theme.amberSoft,
          borderColor: theme.amber + '55',
        },
      ]}
    >
      <View style={styles.bannerTop}>
        <AppIcon name="alert" size={18} color={theme.amber} />
        <Text style={[styles.bannerText, { color: theme.ink }]}>{message}</Text>
      </View>
      <View style={styles.bannerActions}>
        {onRetry ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); onRetry(); }}
            style={[styles.bannerBtn, { backgroundColor: theme.panel }]}
          >
            <AppIcon name="refresh" size={14} color={theme.accent} />
            <Text style={[styles.bannerBtnText, { color: theme.accent }]}>
              {e.retry}
            </Text>
          </Pressable>
        ) : null}
        {onDismiss ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); onDismiss(); }}
            style={[styles.bannerBtn, { backgroundColor: theme.panel }]}
          >
            <Text style={[styles.bannerBtnText, { color: theme.muted }]}>
              {e.dismiss}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toastHost: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 40,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    maxWidth: '94%',
  },
  toastIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  banner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  bannerBtn: {
    minHeight: TOUCH_MIN - 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  bannerBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
