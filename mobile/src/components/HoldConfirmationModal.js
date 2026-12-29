import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { haptics } from '../haptics';
import { tr } from '../i18n';
import { RADIUS, SPRING, TOUCH_MIN } from '../theme';
import { AppIcon } from './Icons';

const HOLD_DURATION_MS = 1000;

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
  const { height: windowHeight } = useWindowDimensions();
  const [explicitChecked, setExplicitChecked] = useState(false);
  const [holding, setHolding] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const btnScale = useRef(new Animated.Value(1)).current;
  const timerRef = useRef(null);
  const animRef = useRef(null);
  const completedRef = useRef(false);
  const reduceMotion = Boolean(theme?.reduceMotion);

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
    btnScale.setValue(1);
  }, [progress, btnScale]);

  const finishConfirm = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopHold();
    haptics.holdComplete();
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
    haptics.impactLight();
    if (!reduceMotion) {
      Animated.spring(btnScale, { toValue: 0.975, ...SPRING.snappy }).start();
    }
    animRef.current = Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_DURATION_MS,
      easing: Easing.out(Easing.quad),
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

  const useBlur = Boolean(theme?.glassQuality?.useBlur && !theme?.liteGlass);
  const maxDialogHeight = Math.round(windowHeight * 0.86);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      statusBarTranslucent
      onRequestClose={() => {
        stopHold();
        onCancel();
      }}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.backdropOverlay }]}
        onPress={() => {
          stopHold();
          onCancel();
        }}
      >
        <Pressable
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              maxHeight: maxDialogHeight,
              backgroundColor: theme.liteGlass ? theme.panel : theme.glass,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadowColor,
            },
          ]}
          onPress={() => {}}
        >
          {useBlur ? (
            <BlurView
              intensity={Platform.OS === 'ios' ? 44 : 22}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            <View style={styles.iconRow}>
              <View style={[styles.warnBadge, { backgroundColor: theme.dangerSoft }]}>
                <AppIcon name="alert" size={22} color={theme.danger} />
              </View>
              <Text style={[styles.message, { color: theme.ink }]}>{message}</Text>
            </View>

            <Animated.View style={{ transform: [{ scale: btnScale }] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={actionLabel || h.actionLabel}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                style={[
                  styles.holdBtn,
                  {
                    backgroundColor: theme.panel,
                    borderColor: holding ? theme.danger : theme.danger + '88',
                  },
                ]}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.holdFill,
                    {
                      width: fillWidth,
                      backgroundColor: theme.danger,
                    },
                  ]}
                />
                <View style={styles.holdLabelRow}>
                  <AppIcon name="lock" size={16} color={theme.danger} />
                  <Text style={[styles.holdBtnText, { color: theme.danger }]} numberOfLines={2}>
                    {actionLabel || h.actionLabel}
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
            <Text style={[styles.holdHint, { color: theme.muted }]}>{h.actionLabel}</Text>

            <View style={[styles.fallbackBox, { borderTopColor: theme.line }]}>
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: theme.muted }]}>{h.understand}</Text>
                <Switch
                  value={explicitChecked}
                  accessibilityLabel={h.understand}
                  onValueChange={(v) => {
                    haptics.selection();
                    setExplicitChecked(v);
                  }}
                  trackColor={{ false: theme.line, true: theme.danger }}
                  thumbColor={theme.surfaceElevated ?? theme.panel}
                />
              </View>

              <Pressable
                disabled={!explicitChecked}
                accessibilityRole="button"
                onPress={finishConfirm}
                style={[
                  styles.altConfirmBtn,
                  {
                    backgroundColor: explicitChecked ? theme.dangerSoft : theme.soft,
                    borderColor: explicitChecked ? theme.danger + '55' : theme.line,
                    opacity: explicitChecked ? 1 : 0.45,
                  },
                ]}
              >
                <Text style={[styles.altConfirmText, { color: theme.danger }]} numberOfLines={2}>
                  {h.keyboardConfirm}
                </Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptics.selection();
                stopHold();
                onCancel();
              }}
              style={[
                styles.cancelBtn,
                { backgroundColor: theme.soft, borderColor: theme.line },
              ]}
            >
              <Text style={[styles.cancelText, { color: theme.ink }]}>{h.cancel}</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.24,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  content: {
    padding: 20,
    gap: 12,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  warnBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  message: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  holdBtn: {
    minHeight: 52,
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
    opacity: 0.22,
  },
  holdLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  holdBtnText: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  holdHint: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: -6,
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
    minHeight: TOUCH_MIN,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13,
  },
  altConfirmBtn: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  altConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  cancelBtn: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
