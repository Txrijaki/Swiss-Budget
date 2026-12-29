import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { tr } from '../i18n';
import { RADIUS } from '../theme';

const HOLD_DURATION_MS = 1000;

// Mirrors PWA js/modules/arctic-view.mjs holdConfirmation():
// 1000ms press-and-hold with animated progress + explicit checkbox fallback for accessibility.
export function HoldConfirmationModal({
  visible,
  message,
  actionLabel,
  theme,
  lang,
  onConfirm,
  onCancel,
}) {
  const h = tr(lang).hold;
  const [explicitChecked, setExplicitChecked] = useState(false);
  const [holding, setHolding] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const timerRef = useRef(null);
  const animRef = useRef(null);
  const completedRef = useRef(false);

  const stopHold = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (animRef.current) {
      animRef.current.stop();
      animRef.current = null;
    }
    setHolding(false);
    progress.setValue(0);
  }, [progress]);

  const finishConfirm = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopHold();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
      () => {},
    );
    onConfirm();
  }, [onConfirm, stopHold]);

  useEffect(() => {
    if (visible) {
      completedRef.current = false;
      setExplicitChecked(false);
      stopHold();
    } else {
      stopHold();
    }
  }, [visible, stopHold]);

  // Cancel active hold if the app leaves foreground (mirrors PWA window.blur / visibilitychange).
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') stopHold();
    });
    return () => {
      sub.remove();
      stopHold();
    };
  }, [visible, stopHold]);

  function handlePressIn() {
    if (completedRef.current) return;
    stopHold();
    setHolding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    animRef.current = Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_DURATION_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current.start();
    timerRef.current = setTimeout(() => {
      finishConfirm();
    }, HOLD_DURATION_MS);
  }

  function handlePressOut() {
    if (!completedRef.current) stopHold();
  }

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        stopHold();
        onCancel();
      }}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => {
          stopHold();
          onCancel();
        }}
      >
        <Pressable
          style={[
            styles.dialog,
            {
              backgroundColor: theme.glass,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadowColor,
            },
          ]}
          onPress={() => {}}
        >
          {!theme.liteGlass && <BlurView
            intensity={Platform.OS === 'ios' ? 40 : 20}
            tint={theme.blurTint}
            style={StyleSheet.absoluteFill}
          />}
          <View style={styles.content}>
            <Text style={[styles.message, { color: theme.ink }]}>
              {message}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel || h.actionLabel}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              style={[
                styles.holdBtn,
                {
                  backgroundColor: theme.panel,
                  borderColor: holding ? theme.accentBright : theme.danger,
                },
              ]}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.holdFill,
                  {
                    width: fillWidth,
                    backgroundColor: theme.accentBright,
                  },
                ]}
              />
              <Text style={[styles.holdBtnText, { color: theme.danger }]}>
                {actionLabel || h.actionLabel}
              </Text>
            </Pressable>

            <View
              style={[
                styles.fallbackBox,
                { borderTopColor: theme.line },
              ]}
            >
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: theme.muted }]}>
                  {h.understand}
                </Text>
                <Switch
                  value={explicitChecked}
                  onValueChange={setExplicitChecked}
                  trackColor={{ false: theme.line, true: theme.accentBright }}
                  thumbColor={theme.panel}
                />
              </View>

              <Pressable
                disabled={!explicitChecked}
                onPress={finishConfirm}
                style={[
                  styles.altConfirmBtn,
                  {
                    backgroundColor: theme.soft,
                    borderColor: theme.line,
                    opacity: explicitChecked ? 1 : 0.45,
                  },
                ]}
              >
                <Text
                  style={[styles.altConfirmText, { color: theme.danger }]}
                >
                  {h.keyboardConfirm}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                stopHold();
                onCancel();
              }}
              style={[
                styles.cancelBtn,
                { backgroundColor: theme.soft, borderColor: theme.line },
              ]}
            >
              <Text style={[styles.cancelText, { color: theme.ink }]}>
                {h.cancel}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 26, 41, 0.52)',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  content: {
    padding: 20,
    gap: 12,
  },
  message: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  holdBtn: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  holdFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    opacity: 0.35,
  },
  holdBtnText: {
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 16,
  },
  fallbackBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13,
  },
  altConfirmBtn: {
    minHeight: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  altConfirmText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cancelBtn: {
    minHeight: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
