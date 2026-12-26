import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n';
import { RADIUS } from '../theme';

export function ToastBanner({ message, theme, bottomOffset }) {
  if (!message) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.toastHost, { bottom: bottomOffset }]}
    >
      <View
        style={[
          styles.toast,
          {
            backgroundColor: theme.ink,
            shadowColor: theme.shadowColor,
          },
        ]}
      >
        <Text style={[styles.toastText, { color: theme.panel }]}>
          {message}
        </Text>
      </View>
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
          backgroundColor: theme.panel,
          borderColor: theme.amber,
        },
      ]}
    >
      <Text style={[styles.bannerText, { color: theme.amber }]}>{message}</Text>
      <View style={styles.bannerActions}>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            style={[styles.bannerBtn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.bannerBtnText, { color: theme.ink }]}>
              {e.retry}
            </Text>
          </Pressable>
        ) : null}
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            style={[styles.bannerBtn, { backgroundColor: theme.soft }]}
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
    zIndex: 30,
  },
  toast: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
  },
  banner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  bannerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  bannerBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
