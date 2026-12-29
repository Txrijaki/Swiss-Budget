import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../haptics';
import { RADIUS, SPACING, SPRING, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';
import { AppIcon } from './Icons';

export function AlpineBackdrop({ theme, children }) {
  const lite = Boolean(theme?.liteGlass);
  return (
    <View style={[styles.flex1, { backgroundColor: theme.bg }]}>
      {!lite ? (
        <>
          <LinearGradient
            colors={[theme.bgStart, theme.bgMid, theme.bgEnd]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={[theme.bgGlow + (theme.mode === 'dark' ? '66' : 'aa'), 'transparent']}
            start={{ x: 1, y: 0 }}
            end={{ x: 0.25, y: 0.55 }}
            style={styles.topGlow}
            pointerEvents="none"
          />
        </>
      ) : null}
      {children}
    </View>
  );
}

export function PressableScale({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  theme,
  haptic,
  scaleTo = 0.97,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
  hitSlop,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduceMotion = Boolean(theme?.reduceMotion);

  function animateTo(target) {
    if (reduceMotion) {
      scale.setValue(target);
      return;
    }
    Animated.spring(scale, {
      toValue: target,
      tension: 340,
      friction: 22,
      useNativeDriver: true,
    }).start();
  }

  function handlePress() {
    if (disabled) return;
    if (haptic === 'selection') haptics.selection();
    else if (haptic === 'light') haptics.impactLight();
    else if (haptic === 'medium') haptics.impactMedium();
    onPress?.();
  }

  const flat = StyleSheet.flatten(style) || {};
  const outerKeys = new Set([
    'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
    'width', 'minWidth', 'maxWidth',
    'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  ]);
  const outerStyle = {};
  const innerStyle = {};
  for (const [k, v] of Object.entries(flat)) {
    if (outerKeys.has(k)) outerStyle[k] = v;
    else innerStyle[k] = v;
  }
  if (outerStyle.flex !== undefined || outerStyle.flexGrow !== undefined || outerStyle.width !== undefined) {
    innerStyle.width = '100%';
  }

  return (
    <Animated.View style={[outerStyle, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
        hitSlop={hitSlop}
        disabled={disabled}
        onPressIn={() => { if (!disabled) animateTo(scaleTo); }}
        onPressOut={() => animateTo(1)}
        onPress={handlePress}
        onLongPress={onLongPress}
        style={innerStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function PillButton({
  theme,
  label,
  icon,
  iconRight,
  onPress,
  disabled,
  loading,
  variant = 'secondary',
  compact = false,
  selected = false,
  style,
  textStyle,
  accessibilityLabel,
  haptic = 'selection',
}) {
  const resolvedVariant = selected ? 'primary' : variant;
  let bg = theme.soft;
  let fg = theme.ink;
  let borderColor = 'transparent';

  if (resolvedVariant === 'primary') {
    bg = theme.accent;
    fg = theme.onAccent;
  } else if (resolvedVariant === 'danger') {
    bg = theme.dangerSoft;
    fg = theme.danger;
    borderColor = theme.danger + '33';
  } else if (resolvedVariant === 'ghost') {
    bg = 'transparent';
    fg = theme.accent;
  } else if (resolvedVariant === 'tinted') {
    bg = theme.accentSoft;
    fg = theme.accent;
  } else if (resolvedVariant === 'surface') {
    bg = theme.panel;
    fg = theme.ink;
    borderColor = theme.line;
  }

  return (
    <PressableScale
      theme={theme}
      disabled={disabled || loading}
      onPress={onPress}
      haptic={haptic}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: Boolean(selected), busy: Boolean(loading) }}
      style={[
        styles.pillBtn,
        compact ? styles.pillBtnCompact : styles.pillBtnRegular,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: borderColor !== 'transparent' ? 1 : 0,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.pillInner}>
          {icon ? <AppIcon name={icon} size={compact ? 15 : 17} color={fg} /> : null}
          {label ? (
            <Text
              numberOfLines={1}
              style={[compact ? styles.pillTextCompact : styles.pillText, { color: fg }, textStyle]}
            >
              {label}
            </Text>
          ) : null}
          {iconRight ? <AppIcon name={iconRight} size={compact ? 14 : 16} color={fg} /> : null}
        </View>
      )}
    </PressableScale>
  );
}

export function SegmentedControl({
  theme,
  options,
  value,
  onChange,
  disabled,
  inverted = false,
  compact = false,
  style,
}) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex(([key]) => key === value));
  const translateX = useRef(new Animated.Value(0)).current;
  const count = Math.max(1, options.length);
  const padding = 3;
  const segmentWidth = width > padding * 2 ? (width - padding * 2) / count : 0;

  useEffect(() => {
    if (!segmentWidth) return;
    const toValue = index * segmentWidth;
    if (theme?.reduceMotion) {
      translateX.setValue(toValue);
      return;
    }
    Animated.spring(translateX, {
      toValue,
      ...SPRING.snappy,
    }).start();
  }, [index, segmentWidth, theme?.reduceMotion, translateX]);

  const trackBg = inverted ? 'rgba(255,255,255,0.14)' : theme.soft;
  const thumbBg = inverted ? 'rgba(255,255,255,0.96)' : theme.surfaceElevated;
  const activeInk = inverted ? '#102442' : theme.ink;
  const idleInk = inverted ? 'rgba(246,250,255,0.82)' : theme.muted;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={[
        styles.segTrack,
        compact ? styles.segCompact : styles.segRegular,
        {
          backgroundColor: trackBg,
          borderColor: inverted ? 'rgba(255,255,255,0.22)' : theme.line,
          opacity: disabled ? 0.55 : 1,
        },
        style,
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segThumb,
            {
              width: segmentWidth,
              backgroundColor: thumbBg,
              shadowColor: theme.shadowColor,
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}
      {options.map(([key, label]) => {
        const active = key === value;
        return (
          <Pressable
            key={String(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={() => {
              if (!active) {
                haptics.selection();
                onChange(key);
              }
            }}
            style={styles.segItem}
          >
            <Text
              numberOfLines={1}
              style={[
                compact ? styles.segTextCompact : styles.segText,
                { color: active ? activeInk : idleInk, fontWeight: active ? '700' : '600' },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CollapsibleSection({
  theme,
  title,
  subtitle,
  badge,
  icon,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onToggle,
  children,
  style,
}) {
  const [innerExpanded, setInnerExpanded] = useState(defaultExpanded);
  const expanded = controlledExpanded !== undefined ? controlledExpanded : innerExpanded;

  function toggle() {
    if (!theme?.reduceMotion) {
      try {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      } catch {
        // Ignore if unsupported in current runtime.
      }
    }
    haptics.impactLight();
    if (onToggle) onToggle(!expanded);
    else setInnerExpanded(!expanded);
  }

  return (
    <View style={[styles.collapseWrap, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={[
          styles.collapseHeader,
          { backgroundColor: expanded ? theme.accentSoft : theme.soft },
        ]}
      >
        <View style={styles.collapseLeft}>
          {icon ? <AppIcon name={icon} size={18} color={expanded ? theme.accent : theme.muted} /> : null}
          <View style={styles.flex1}>
            <Text style={[styles.collapseTitle, { color: theme.ink }]} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={[styles.collapseSub, { color: theme.muted }]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.collapseRight}>
          {badge !== undefined && badge !== null && badge !== '' ? (
            <View style={[styles.badgePill, { backgroundColor: theme.panel }]}>
              <Text style={[styles.badgeText, TABULAR, { color: theme.accent }]}>{badge}</Text>
            </View>
          ) : null}
          <AppIcon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.muted}
          />
        </View>
      </Pressable>
      {expanded ? <View style={styles.collapseBody}>{children}</View> : null}
    </View>
  );
}

export function BottomSheet({
  visible,
  theme,
  title,
  subtitle,
  onClose,
  footer,
  children,
  closeLabel = 'Close',
}) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(48)).current;
  const reduceMotion = Boolean(theme?.reduceMotion);

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(0);
    if (reduceMotion) {
      backdropOpacity.setValue(1);
      sheetY.setValue(0);
      return;
    }
    backdropOpacity.setValue(0);
    sheetY.setValue(48);
    Animated.parallel([
      Animated.timing(backdropOpacity, { toValue: 1, duration: 190, useNativeDriver: true }),
      Animated.spring(sheetY, { toValue: 0, ...SPRING.sheet }),
    ]).start();
  }, [visible, reduceMotion, backdropOpacity, sheetY, translateY]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 6 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) translateY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 95 || gs.vy > 0.65) {
          haptics.impactLight();
          onCloseRef.current?.();
        } else {
          Animated.spring(translateY, { toValue: 0, ...SPRING.snappy }).start();
        }
      },
    }),
  ).current;

  if (!visible) return null;

  const useBlur = Boolean(theme?.glassQuality?.useBlur && !theme?.liteGlass);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.sheetRoot}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.backdropOverlay, opacity: backdropOpacity },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheetSurface,
            {
              backgroundColor: theme.liteGlass ? theme.panel : theme.glass,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadowColor,
              paddingBottom: Math.max(insets.bottom, 14),
              transform: [{ translateY: Animated.add(sheetY, translateY) }],
            },
          ]}
        >
          {useBlur ? (
            <BlurView
              intensity={Platform.OS === 'ios' ? 48 : 24}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          <View {...panResponder.panHandlers} style={styles.sheetHandleZone}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.lineStrong }]} />
            <View style={styles.sheetHeaderRow}>
              <View style={styles.flex1}>
                <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.ink }]} numberOfLines={2}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={[styles.sheetSub, { color: theme.muted }]} numberOfLines={2}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                hitSlop={8}
                onPress={() => {
                  haptics.selection();
                  onClose?.();
                }}
                style={[styles.sheetCloseBtn, { backgroundColor: theme.soft }]}
              >
                <AppIcon name="close" size={18} color={theme.ink} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>

          {footer ? (
            <View style={[styles.sheetFooter, { borderTopColor: theme.line }]}>
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PaymentCheckButton({
  checked,
  disabled,
  theme,
  onPress,
  accessibilityLabel,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const prevChecked = useRef(checked);

  useEffect(() => {
    if (prevChecked.current !== checked) {
      prevChecked.current = checked;
      if (!theme?.reduceMotion) {
        scale.setValue(0.76);
        Animated.spring(scale, { toValue: 1, ...SPRING.pop }).start();
      }
    }
  }, [checked, theme?.reduceMotion, scale]);

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: Boolean(checked), disabled: Boolean(disabled) }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        if (!disabled) onPress?.();
      }}
      style={styles.checkTouch}
    >
      <Animated.View
        style={[
          styles.checkCircle,
          {
            backgroundColor: checked ? theme.positive : 'transparent',
            borderColor: checked ? theme.positive : disabled ? theme.line : theme.accent,
            opacity: disabled && !checked ? 0.45 : 1,
            transform: [{ scale }],
          },
        ]}
      >
        {checked ? <AppIcon name="check" size={16} color="#ffffff" strokeWidth={2.6} /> : null}
      </Animated.View>
    </Pressable>
  );
}

export function AnimatedBalance({ value, theme, style, color }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const offsetY = useRef(new Animated.Value(0)).current;
  const lastValue = useRef(value);

  useEffect(() => {
    if (lastValue.current === value) return;
    lastValue.current = value;
    if (theme?.reduceMotion) {
      opacity.setValue(1);
      offsetY.setValue(0);
      return;
    }
    opacity.setValue(0.25);
    offsetY.setValue(6);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(offsetY, { toValue: 0, ...SPRING.snappy }),
    ]).start();
  }, [value, theme?.reduceMotion, opacity, offsetY]);

  return (
    <Animated.Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
      style={[
        TYPOGRAPHY.heroAmount,
        TABULAR,
        { color: color ?? theme.heroText, opacity, transform: [{ translateY: offsetY }] },
        style,
      ]}
    >
      {value}
    </Animated.Text>
  );
}

export function ProgressBar({ percent, theme, height = 8, color, style, accessibilityLabel }) {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) return null;
  const clamped = Math.min(100, Math.max(0, percent));
  const over = percent > 100;
  const fillColor = color ?? (over ? theme.danger : theme.accent);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={[styles.progressTrack, { height, backgroundColor: theme.soft }, style]}
    >
      <View
        style={[
          styles.progressFill,
          { height, width: `${clamped}%`, backgroundColor: fillColor },
        ]}
      />
    </View>
  );
}

export function ScreenHeader({ kicker, title, theme, right }) {
  return (
    <View style={styles.screenHeader}>
      <View style={styles.flex1}>
        {kicker ? <Text style={[TYPOGRAPHY.kicker, { color: theme.accent }]}>{kicker}</Text> : null}
        <Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle, { color: theme.ink }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right ? <View style={styles.screenHeaderRight}>{right}</View> : null}
    </View>
  );
}

export function SectionHeader({ title, subtitle, theme, right }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex1}>
        <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[TYPOGRAPHY.caption, { color: theme.muted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function EmptyState({ icon = 'sparkles', title, hint, actionLabel, onAction, theme }) {
  return (
    <View style={styles.emptyWrap}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.soft }]}>
        <AppIcon name={icon} size={24} color={theme.accent} />
      </View>
      <Text style={[TYPOGRAPHY.bodyStrong, { color: theme.ink, textAlign: 'center' }]}>{title}</Text>
      {hint ? (
        <Text style={[TYPOGRAPHY.caption, { color: theme.muted, textAlign: 'center' }]}>{hint}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <PillButton theme={theme} variant="primary" compact label={actionLabel} onPress={onAction} />
      ) : null}
    </View>
  );
}

export function LoadingState({ theme, rows = 3 }) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (theme?.reduceMotion) {
      pulse.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [theme?.reduceMotion, pulse]);

  return (
    <View style={styles.loadingWrap}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View
          key={i}
          style={[
            styles.skeletonBar,
            {
              height: i === 0 ? 110 : 54,
              backgroundColor: theme.soft,
              opacity: pulse,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 340 },
  pillBtn: { borderRadius: RADIUS.pill, justifyContent: 'center', alignItems: 'center' },
  pillBtnRegular: { minHeight: TOUCH_MIN, paddingHorizontal: 16, paddingVertical: 10 },
  pillBtnCompact: { minHeight: 38, paddingHorizontal: 12, paddingVertical: 8 },
  pillInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pillText: { fontSize: 14, fontWeight: '700' },
  pillTextCompact: { fontSize: 13, fontWeight: '700' },
  segTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    padding: 3,
    position: 'relative',
    alignItems: 'center',
  },
  segRegular: { minHeight: TOUCH_MIN },
  segCompact: { minHeight: 36 },
  segThumb: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: RADIUS.pill,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segItem: {
    flex: 1,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    zIndex: 1,
  },
  segText: { fontSize: 13 },
  segTextCompact: { fontSize: 12 },
  collapseWrap: { gap: 8 },
  collapseHeader: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  collapseLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  collapseRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapseTitle: { fontSize: 14, fontWeight: '700' },
  collapseSub: { fontSize: 12, marginTop: 1 },
  collapseBody: { gap: 10, paddingTop: 2 },
  badgePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 11, fontWeight: '700' },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetSurface: {
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '90%',
    overflow: 'hidden',
    shadowOpacity: 0.25,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  sheetHandleZone: {
    paddingTop: 10,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  sheetHandle: {
    width: 40,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sheetTitle: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  sheetSub: { fontSize: 12, marginTop: 2 },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: SPACING.lg,
    gap: 12,
  },
  sheetFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.lg,
    paddingTop: 12,
    paddingBottom: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  checkTouch: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressTrack: {
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: RADIUS.pill,
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  screenHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    paddingHorizontal: 12,
    gap: 8,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  loadingWrap: { gap: 12 },
  skeletonBar: { borderRadius: RADIUS.card },
});
