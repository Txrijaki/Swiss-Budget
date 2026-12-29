import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../haptics';
import { RADIUS, SPACING, SPRING, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';
import { AppIcon } from './Icons';

export function AlpineBackdrop({ theme, children }) {
  return (
    <View style={[styles.flex1, { backgroundColor: theme.bg }]}>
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
  scaleTo = 0.975,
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
      friction: 24,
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
    borderColor = theme.danger + '28';
  } else if (resolvedVariant === 'ghost') {
    bg = 'transparent';
    fg = theme.accent;
  } else if (resolvedVariant === 'tinted') {
    bg = theme.accentSoft;
    fg = theme.accent;
  } else if (resolvedVariant === 'surface') {
    bg = theme.panel;
    fg = theme.ink;
    borderColor = theme.cardBorder ?? theme.line;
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
          borderWidth: borderColor !== 'transparent' ? StyleSheet.hairlineWidth : 0,
          opacity: disabled ? 0.42 : 1,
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
              adjustsFontSizeToFit
              minimumFontScale={0.78}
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
  const activeInk = inverted ? '#0f2340' : theme.ink;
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
          borderColor: inverted ? 'rgba(255,255,255,0.18)' : theme.line,
          opacity: disabled ? 0.5 : 1,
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
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                compact ? styles.segTextCompact : styles.segText,
                { color: active ? activeInk : idleInk, fontWeight: active ? '600' : '500' },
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

// Section header positioned outside grouped cards (iOS/Revolut style).
// Guarantees zero horizontal overflow even with long Russian labels and large CHF totals.
export function SectionHeaderRow({ title, right, rightColor, theme, style }) {
  return (
    <View style={[styles.sectionHeaderRow, style]}>
      <Text
        accessibilityRole="header"
        numberOfLines={2}
        style={[styles.sectionHeaderTitle, { color: theme.muted }]}
      >
        {title}
      </Text>
      {right ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[styles.sectionHeaderRight, TABULAR, { color: rightColor ?? theme.muted }]}
        >
          {right}
        </Text>
      ) : null}
    </View>
  );
}

// Clean inset-divider row for native grouped lists.
export function ListRow({
  theme,
  left,
  title,
  subtitle,
  value,
  valueColor,
  accessory = 'chevron',
  onPress,
  disabled,
  showDivider = true,
  hasIcon = false,
  titleNumberOfLines = 1,
  danger = false,
  rightSlot,
}) {
  const inner = (
    <View style={styles.listRowInner}>
      {left ? <View style={styles.listRowLeft}>{left}</View> : null}
      <View style={styles.listRowTextCol}>
        <Text
          numberOfLines={titleNumberOfLines}
          style={[styles.listRowTitle, { color: danger ? theme.danger : theme.ink }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={[styles.listRowSub, { color: theme.muted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.listRowRight}>
        {value ? (
          <Text
            numberOfLines={1}
            style={[styles.listRowValue, TABULAR, { color: valueColor ?? theme.muted }]}
          >
            {value}
          </Text>
        ) : null}
        {rightSlot}
        {accessory === 'chevron' ? (
          <AppIcon name="chevron-right" size={16} color={theme.muted} />
        ) : accessory === 'lock' ? (
          <AppIcon name="lock" size={15} color={theme.muted} />
        ) : accessory === 'check' ? (
          <AppIcon name="check" size={17} color={theme.accent} strokeWidth={2.5} />
        ) : null}
      </View>
    </View>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(disabled) }}
          disabled={disabled}
          onPress={() => {
            if (!disabled) {
              haptics.selection();
              onPress();
            }
          }}
          style={({ pressed }) => [
            styles.listRowTouch,
            pressed && { backgroundColor: theme.soft },
            disabled && { opacity: 0.5 },
          ]}
        >
          {inner}
        </Pressable>
      ) : (
        <View style={styles.listRowTouch}>{inner}</View>
      )}
      {showDivider ? (
        <View
          style={[
            styles.insetDivider,
            { backgroundColor: theme.line, marginLeft: hasIcon ? 62 : 16 },
          ]}
        />
      ) : null}
    </View>
  );
}

// Full-width selectable radio list eliminating truncation on sort/filter/tax/permit options.
export function RadioList({ theme, options, value, onChange, disabled, style }) {
  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.radioWrap,
        { backgroundColor: theme.panel, borderColor: theme.cardBorder ?? theme.line },
        style,
      ]}
    >
      {options.map(([key, label, subtitle], idx) => {
        const active = key === value;
        const isLast = idx === options.length - 1;
        return (
          <View key={String(key)}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: active, disabled: Boolean(disabled) }}
              disabled={disabled}
              onPress={() => {
                if (!disabled && !active) {
                  haptics.selection();
                  onChange(key);
                }
              }}
              style={({ pressed }) => [
                styles.radioRow,
                active && { backgroundColor: theme.accentSoft },
                pressed && !active && { backgroundColor: theme.soft },
                disabled && { opacity: 0.5 },
              ]}
            >
              <View style={styles.listRowTextCol}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.radioLabel,
                    { color: active ? theme.accent : theme.ink, fontWeight: active ? '600' : '400' },
                  ]}
                >
                  {label}
                </Text>
                {subtitle ? (
                  <Text numberOfLines={2} style={[styles.listRowSub, { color: theme.muted }]}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              {active ? <AppIcon name="check" size={18} color={theme.accent} strokeWidth={2.5} /> : null}
            </Pressable>
            {!isLast ? <View style={[styles.insetDivider, { backgroundColor: theme.line, marginLeft: 14 }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

// Minimal iOS-style native subscreen header respecting Safe Area top inset.
export function SubscreenHeader({ theme, title, backLabel, onBack, right }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.subBar,
        {
          paddingTop: insets.top + 6,
          backgroundColor: theme.bg,
          borderBottomColor: theme.line,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={8}
        onPress={() => {
          haptics.selection();
          onBack?.();
        }}
        style={styles.subBarBack}
      >
        <AppIcon name="chevron-left" size={22} color={theme.accent} strokeWidth={2.2} />
        {backLabel ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.subBarBackText, { color: theme.accent }]}
          >
            {backLabel}
          </Text>
        ) : null}
      </Pressable>

      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        style={[styles.subBarTitle, { color: theme.ink }]}
      >
        {title}
      </Text>

      <View style={[styles.subBarRight, { minWidth: right ? 64 : 28 }]}>{right}</View>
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
          {icon ? <AppIcon name={icon} size={17} color={expanded ? theme.accent : theme.muted} /> : null}
          <View style={styles.listRowTextCol}>
            <Text style={[styles.collapseTitle, { color: theme.ink }]} numberOfLines={2}>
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

// Bottom sheet with explicit window-based maxHeight, flexShrink ScrollView,
// optional headerAction, and keyboard-aware sticky footer so buttons never clip.
export function BottomSheet({
  visible,
  theme,
  title,
  subtitle,
  headerAction,
  onClose,
  footer,
  children,
  closeLabel = 'Close',
}) {
  const insets = useSafeAreaInsets();
  const { height: winHeight } = useWindowDimensions();
  const [kbOpen, setKbOpen] = useState(false);
  const [kbHeight, setKbHeight] = useState(0);
  const translateY = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(48)).current;
  const reduceMotion = Boolean(theme?.reduceMotion);

  useEffect(() => {
    const sEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const sSub = Keyboard.addListener(sEv, (e) => {
      setKbOpen(true);
      setKbHeight(e?.endCoordinates?.height ?? 0);
    });
    const hSub = Keyboard.addListener(hEv, () => {
      setKbOpen(false);
      setKbHeight(0);
    });
    return () => {
      sSub.remove();
      hSub.remove();
    };
  }, []);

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
      Animated.timing(backdropOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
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
        if (gs.dy > 90 || gs.vy > 0.6) {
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
  const availableHeight = Math.max(260, winHeight - insets.top - (kbOpen ? kbHeight + 16 : 24));
  const sheetMaxHeight = Math.min(Math.round(winHeight * 0.9) - insets.top, availableHeight);
  const bottomPad = kbOpen ? 10 : Math.max(insets.bottom, 14);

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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheetSurface,
            {
              maxHeight: sheetMaxHeight,
              backgroundColor: theme.liteGlass ? theme.panel : theme.glass,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadowColor,
              paddingBottom: bottomPad,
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
              <View style={styles.listRowTextCol}>
                <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.ink }]} numberOfLines={2}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={[styles.sheetSub, { color: theme.muted }]} numberOfLines={2}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              {headerAction}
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
            style={styles.sheetScroll}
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
    opacity.setValue(0.3);
    offsetY.setValue(5);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.spring(offsetY, { toValue: 0, ...SPRING.snappy }),
    ]).start();
  }, [value, theme?.reduceMotion, opacity, offsetY]);

  return (
    <Animated.Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.68}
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

export function ProgressBar({ percent, theme, height = 6, color, style, accessibilityLabel }) {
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
      <View style={styles.listRowTextCol}>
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
      <View style={styles.listRowTextCol}>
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
        <AppIcon name={icon} size={22} color={theme.muted} />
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
        Animated.timing(pulse, { toValue: 0.85, duration: 700, useNativeDriver: true }),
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
              height: i === 0 ? 116 : 56,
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
  pillBtn: { borderRadius: RADIUS.pill, justifyContent: 'center', alignItems: 'center' },
  pillBtnRegular: { minHeight: TOUCH_MIN, paddingHorizontal: 16, paddingVertical: 10 },
  pillBtnCompact: { minHeight: 38, paddingHorizontal: 12, paddingVertical: 7 },
  pillInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pillText: { fontSize: 14, fontWeight: '600' },
  pillTextCompact: { fontSize: 13, fontWeight: '600' },
  segTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    position: 'relative',
    alignItems: 'center',
  },
  segRegular: { minHeight: TOUCH_MIN - 2 },
  segCompact: { minHeight: 36 },
  segThumb: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: RADIUS.pill,
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segItem: {
    flex: 1,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    zIndex: 1,
  },
  segText: { fontSize: 13 },
  segTextCompact: { fontSize: 12 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 6,
    marginTop: 6,
    marginBottom: -4,
  },
  sectionHeaderTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sectionHeaderRight: {
    flexShrink: 0,
    maxWidth: '58%',
    fontSize: 12,
    fontWeight: '600',
  },
  listRowTouch: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  listRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  listRowLeft: { flexShrink: 0 },
  listRowTextCol: { flex: 1, minWidth: 0 },
  listRowTitle: { fontSize: 15, fontWeight: '500', lineHeight: 20 },
  listRowSub: { fontSize: 13, fontWeight: '400', marginTop: 1, lineHeight: 17 },
  listRowRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listRowValue: { fontSize: 15, fontWeight: '600' },
  insetDivider: { height: StyleSheet.hairlineWidth },
  radioWrap: {
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  radioRow: {
    minHeight: TOUCH_MIN + 4,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  radioLabel: { fontSize: 15, lineHeight: 20 },
  subBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  subBarBack: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH_MIN,
    paddingRight: 6,
    maxWidth: 112,
  },
  subBarBackText: { fontSize: 16, fontWeight: '500' },
  subBarTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  subBarRight: { minWidth: 64, alignItems: 'flex-end' },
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
  collapseLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  collapseRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapseTitle: { fontSize: 14, fontWeight: '600' },
  collapseSub: { fontSize: 12, marginTop: 1 },
  collapseBody: { gap: 10, paddingTop: 2 },
  badgePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 11, fontWeight: '600' },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetSurface: {
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    overflow: 'hidden',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 16,
  },
  sheetHandleZone: {
    paddingTop: 10,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  sheetHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  sheetSub: { fontSize: 12, marginTop: 2 },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetScroll: {
    flexShrink: 1,
  },
  sheetBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: SPACING.md,
    gap: 12,
  },
  sheetFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.lg,
    paddingTop: 12,
    paddingBottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  screenHeaderRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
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
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  loadingWrap: { gap: 12 },
  skeletonBar: { borderRadius: RADIUS.card },
});
