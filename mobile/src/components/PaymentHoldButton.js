import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { haptics } from '../haptics';
import { createHoldProgressController, HOLD_REVERSE_MS } from '../hold-payment-logic.mjs';
import { SPRING, TOUCH_MIN } from '../theme';
import { AppIcon } from './Icons';

const RING_SIZE = 38;
const RING_STROKE = 2.6;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// Inline payment control:
// - Unpaid: single tap confirms immediately with pop spring + success haptic.
// - Paid: hold for 1000ms with animated circular SVG progress ring to reverse inline.
// Cancels cleanly on early release, gesture interrupt, scroll takeover, app background, or unmount.
export function PaymentHoldButton({
  checked,
  disabled,
  theme,
  onConfirm,
  onReverse,
  onShortTapPaid,
  accessibilityLabel,
  accessibilityHint,
  reverseActionLabel = 'Reverse payment',
  confirmActionLabel = 'Confirm payment',
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const scale = useRef(new Animated.Value(1)).current;
  const rafRef = useRef(null);
  const prevChecked = useRef(checked);

  const onConfirmRef = useRef(onConfirm);
  const onReverseRef = useRef(onReverse);
  const onShortTapPaidRef = useRef(onShortTapPaid);
  onConfirmRef.current = onConfirm;
  onReverseRef.current = onReverse;
  onShortTapPaidRef.current = onShortTapPaid;

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createHoldProgressController({
      durationMs: HOLD_REVERSE_MS,
      onStart: () => {
        setHolding(true);
        haptics.impactLight();
      },
      onMidpoint: () => {
        haptics.selection();
      },
      onComplete: () => {
        stopRaf();
        setHolding(false);
        setProgress(0);
        haptics.holdComplete();
        onReverseRef.current?.();
      },
      onCancel: (elapsedMs) => {
        stopRaf();
        setHolding(false);
        setProgress(0);
        if (elapsedMs < 350) {
          onShortTapPaidRef.current?.();
        }
      },
    });
  }

  const cancelHold = useCallback(
    (silent = false) => {
      controllerRef.current?.cancel({ silent });
      stopRaf();
      setHolding(false);
      setProgress(0);
      if (!theme?.reduceMotion) {
        Animated.spring(scale, { toValue: 1, ...SPRING.snappy }).start();
      } else {
        scale.setValue(1);
      }
    },
    [scale, stopRaf, theme?.reduceMotion],
  );

  // Cancel active hold if payment state flips externally or component unmounts.
  useEffect(() => {
    if (prevChecked.current !== checked) {
      prevChecked.current = checked;
      cancelHold(true);
      if (!theme?.reduceMotion) {
        scale.setValue(0.76);
        Animated.spring(scale, { toValue: 1, ...SPRING.pop }).start();
      }
    }
  }, [checked, cancelHold, scale, theme?.reduceMotion]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') cancelHold(true);
    });
    return () => {
      sub.remove();
      cancelHold(true);
    };
  }, [cancelHold]);

  function pumpProgress() {
    const ctrl = controllerRef.current;
    if (!ctrl || !ctrl.isHolding()) return;
    const ratio = ctrl.elapsedRatio();
    setProgress(ratio);
    if (ratio < 1) {
      rafRef.current = requestAnimationFrame(pumpProgress);
    }
  }

  function handlePressIn() {
    if (disabled) return;
    if (!checked) {
      if (!theme?.reduceMotion) {
        Animated.spring(scale, { toValue: 0.9, ...SPRING.snappy }).start();
      }
      return;
    }
    const started = controllerRef.current?.start();
    if (started) {
      if (!theme?.reduceMotion) {
        Animated.spring(scale, { toValue: 0.92, ...SPRING.snappy }).start();
      }
      setProgress(0);
      rafRef.current = requestAnimationFrame(pumpProgress);
    }
  }

  function handlePressOut() {
    if (!checked) {
      if (!theme?.reduceMotion) {
        Animated.spring(scale, { toValue: 1, ...SPRING.snappy }).start();
      }
      return;
    }
    if (controllerRef.current?.isHolding()) {
      controllerRef.current.cancel({ silent: false });
    }
    if (!theme?.reduceMotion) {
      Animated.spring(scale, { toValue: 1, ...SPRING.snappy }).start();
    }
  }

  function handlePress() {
    if (disabled) return;
    if (!checked) {
      haptics.success();
      onConfirmRef.current?.();
    }
  }

  function handleAccessibilityAction(event) {
    if (disabled) return;
    if (event.nativeEvent.actionName === 'activate') {
      if (checked) {
        haptics.holdComplete();
        onReverseRef.current?.();
      } else {
        haptics.success();
        onConfirmRef.current?.();
      }
    } else if (event.nativeEvent.actionName === 'reverse' && checked) {
      haptics.holdComplete();
      onReverseRef.current?.();
    }
  }

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const ringColor = holding ? theme.danger : theme.positive;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: Boolean(checked), disabled: Boolean(disabled) }}
      accessibilityActions={[
        { name: 'activate', label: checked ? reverseActionLabel : confirmActionLabel },
        ...(checked ? [{ name: 'reverse', label: reverseActionLabel }] : []),
      ]}
      onAccessibilityAction={handleAccessibilityAction}
      disabled={disabled}
      hitSlop={4}
      pressRetentionOffset={{ top: 12, bottom: 12, left: 12, right: 12 }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      onResponderTerminate={() => cancelHold(true)}
      style={styles.hit}
    >
      <Animated.View style={[styles.wrap, { transform: [{ scale }] }]}>
        {holding ? (
          <View pointerEvents="none" style={styles.ringLayer}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                stroke={theme.danger + '30'}
                strokeWidth={RING_STROKE}
                fill="none"
              />
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                stroke={ringColor}
                strokeWidth={RING_STROKE}
                fill="none"
                strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                rotation={-90}
                origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
              />
            </Svg>
          </View>
        ) : null}

        <View
          style={[
            styles.circle,
            {
              backgroundColor: checked
                ? holding
                  ? theme.danger
                  : theme.positive
                : 'transparent',
              borderColor: checked
                ? holding
                  ? theme.danger
                  : theme.positive
                : disabled
                  ? theme.lineStrong
                  : theme.accent,
              opacity: disabled && !checked ? 0.45 : 1,
            },
          ]}
        >
          {checked ? (
            <AppIcon
              name={holding ? 'close' : 'check'}
              size={holding ? 14 : 15}
              color="#ffffff"
              strokeWidth={2.7}
            />
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringLayer: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
