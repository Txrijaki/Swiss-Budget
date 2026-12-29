import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { dashboard, newProfile, newState, snapshot, zurichDate } from './src/core';
import {
  StorageErrorBanner,
  ToastBanner,
} from './src/components/FeedbackOverlay';
import {
  AlpineBackdrop,
  CollapsibleSection,
  PressableScale,
} from './src/components/DesignSystem';
import { GlassCard } from './src/components/GlassCard';
import { HoldConfirmationModal } from './src/components/HoldConfirmationModal';
import { AppIcon } from './src/components/Icons';
import { OnboardingFlow } from './src/components/OnboardingFlow';
import { ProfileSwitcherModal } from './src/components/ProfileSwitcherModal';
import {
  clampDragOffset,
  isEdgeTouch,
  resolveSwipeTarget,
  shouldCaptureHorizontalSwipe,
} from './src/gesture-logic.mjs';
import { haptics } from './src/haptics';
import { tr } from './src/i18n';
import { BudgetScreen } from './src/screens/BudgetScreen';
import { CategorySettings } from './src/components/CategorySettings';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { HomeLayoutSettings, HomeScreen } from './src/screens/HomeScreen';
import {
  MoreScreen,
  MoreSubscreenHeader,
} from './src/screens/MoreScreen';
import { GoalsScreen, HistoryScreen } from './src/screens/PlanningScreens';
import { resolveHapticsEnabled, resolveTheme } from './src/settings.mjs';
import { I18N } from '../js/modules/i18n.mjs';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  MAIN_TABS,
  MORE_SUBROUTES,
  createRequestGuard,
  needsMonthRollover,
  removeProfileFromState,
  resolveActiveTab,
  resolveBackAction,
} from './src/shell-helpers.mjs';
import { openSqliteStore } from './src/storage';
import { buildTheme, PALETTES, RADIUS, SPRING, TOUCH_MIN } from './src/theme';

const TOAST_DURATION_MS = 1800;
const MONTH_CHECK_INTERVAL_MS = 30_000;
const TAB_ICONS = {
  home: 'home',
  budget: 'budget',
  expenses: 'expenses',
  more: 'more',
};

function SwissBudgetShell() {
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const [store, setStore] = useState(null);
  const [appState, setAppState] = useState(null);
  const [period, setPeriod] = useState(null);
  const [month, setMonth] = useState(() => zurichDate().slice(0, 7));
  const [route, setRoute] = useState('home');
  const [mode, setMode] = useState('actual');
  const [selectedHome, setSelectedHome] = useState(null);
  const [budgetTarget, setBudgetTarget] = useState(null);
  const [journalTarget, setJournalTarget] = useState(null);
  const [homeLayoutOpen, setHomeLayoutOpen] = useState(false);
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [profilePickerOpen, setProfilePickerOpen] = useState(false);
  const [expenseComposerRequest, setExpenseComposerRequest] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [toast, setToast] = useState('');
  const [holdDialog, setHoldDialog] = useState(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [pagerWidth, setPagerWidth] = useState(0);
  const [dockWidth, setDockWidth] = useState(0);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const subScrollRef = useRef(null);
  const homeScrollRef = useRef(null);
  const budgetScrollRef = useRef(null);
  const expensesScrollRef = useRef(null);
  const moreScrollRef = useRef(null);
  const budgetOffsetRef = useRef(0);
  const scrollOffsetsRef = useRef({});
  const targetSeqRef = useRef(0);
  const loadedProfileRef = useRef(null);
  const readGuardRef = useRef(createRequestGuard());
  const toastTimerRef = useRef(null);
  const mutationRef = useRef(false);
  const rolloverBusyRef = useRef(false);

  const pagerX = useRef(new Animated.Value(0)).current;
  const dockIndicatorX = useRef(new Animated.Value(0)).current;
  const subTransition = useRef(new Animated.Value(1)).current;

  const lang = appState?.lang === 'ru' ? 'ru' : 'de';
  const themeMode = resolveTheme(appState, systemScheme);
  const appearance = appState?.nativeUi?.appearance ?? themeMode;
  const glass = appState?.nativeUi?.glass ?? 'auto';
  const swipe = appState?.nativeUi?.swipe ?? true;
  const hapticsEnabled = resolveHapticsEnabled(appState);

  const theme = useMemo(
    () => buildTheme({ mode: themeMode, glass, reduceTransparency, reduceMotion }),
    [themeMode, glass, reduceTransparency, reduceMotion],
  );
  const w = tr(lang);

  useEffect(() => {
    haptics.setEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (active) setReduceMotion(Boolean(value)); })
      .catch(() => {});
    const motionSub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (val) => setReduceMotion(Boolean(val)));

    let transpSub = null;
    if (Platform.OS === 'ios') {
      AccessibilityInfo.isReduceTransparencyEnabled()
        .then((value) => { if (active) setReduceTransparency(Boolean(value)); })
        .catch(() => {});
      transpSub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (val) => setReduceTransparency(Boolean(val)));
    }
    return () => {
      active = false;
      motionSub?.remove?.();
      transpSub?.remove?.();
    };
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const showToast = useCallback((message) => {
    if (!message) return;
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const reloadPeriod = useCallback(
    async (activeStore, nextState, targetMonth = zurichDate().slice(0, 7)) => {
      const token = readGuardRef.current.next();
      const profileId = nextState.activeProfileId;
      if (loadedProfileRef.current !== profileId) setPeriod(null);
      setAppState(nextState);
      try {
        const data = await activeStore.readPeriod(profileId, targetMonth);
        if (!readGuardRef.current.isCurrent(token)) return;
        loadedProfileRef.current = profileId;
        setPeriod(data);
        setStorageError('');
      } catch {
        if (!readGuardRef.current.isCurrent(token)) return;
        setPeriod(null);
        setStorageError(tr(nextState.lang === 'ru' ? 'ru' : 'de').errors.readError);
      }
    },
    [],
  );

  // Initial SQLite open & load.
  useEffect(() => {
    let mounted = true;
    openSqliteStore()
      .then(async (dbStore) => {
        if (!mounted) return;
        const initialMonth = zurichDate().slice(0, 7);
        setStore(dbStore);
        setMonth(initialMonth);
        await reloadPeriod(dbStore, dbStore.state, initialMonth);
      })
      .catch((error) => {
        if (mounted) setLoadError(String(error?.message || error));
      });
    return () => {
      mounted = false;
      readGuardRef.current.invalidate();
    };
  }, [reloadPeriod]);

  // Check Europe/Zurich month rollover on foreground resume and periodically.
  const checkMonthRollover = useCallback(async () => {
    if (!store || rolloverBusyRef.current || mutationRef.current) return;
    const { currentMonth, shouldRollover } = needsMonthRollover(store.observedMonth);
    if (!shouldRollover && currentMonth === month) return;
    rolloverBusyRef.current = true;
    try {
      if (shouldRollover) await store.rollover();
      setMonth(currentMonth);
      await reloadPeriod(store, store.state, currentMonth);
    } catch {
      setStorageError(w.errors.storageError);
    } finally {
      rolloverBusyRef.current = false;
    }
  }, [store, month, reloadPeriod, w.errors.storageError]);

  useEffect(() => {
    if (!store) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') checkMonthRollover();
    });
    const timer = setInterval(checkMonthRollover, MONTH_CHECK_INTERVAL_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [store, checkMonthRollover]);

  // Android system back button follows navigation stack.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (profilePickerOpen) {
        setProfilePickerOpen(false);
        return true;
      }
      const action = resolveBackAction({ route, creatingProfile });
      if (action.type === 'cancel-profile') {
        setCreatingProfile(false);
        return true;
      }
      if (action.type === 'navigate') {
        setRoute(action.route);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [route, creatingProfile, profilePickerOpen]);

  const activeProfile = useMemo(() => {
    if (!appState) return null;
    return (
      appState.profiles.find((p) => p.id === appState.activeProfileId) ??
      appState.profiles[0]
    );
  }, [appState]);

  const report = useMemo(() => {
    if (!activeProfile || !period) return null;
    const base = snapshot(activeProfile, month, period.schedule, period.categories);
    return dashboard(base, period.rows, mode);
  }, [activeProfile, period, month, mode]);

  const activeTab = resolveActiveTab(route);
  const activeTabIndex = Math.max(0, MAIN_TABS.indexOf(activeTab));
  const isSubroute = MORE_SUBROUTES.includes(route);
  const showOnboarding = Boolean(appState && (!appState.onboarded || creatingProfile));

  // Animate horizontal pager position when activeTab changes.
  useEffect(() => {
    if (!pagerWidth) return;
    const target = -activeTabIndex * pagerWidth;
    if (reduceMotion) {
      pagerX.setValue(target);
      return;
    }
    Animated.spring(pagerX, { toValue: target, ...SPRING.snappy }).start();
  }, [activeTabIndex, pagerWidth, reduceMotion, pagerX]);

  // Animate sliding capsule indicator in bottom dock.
  const dockPadding = 5;
  const dockItemWidth = dockWidth > dockPadding * 2 ? (dockWidth - dockPadding * 2) / MAIN_TABS.length : 0;
  useEffect(() => {
    if (!dockItemWidth) return;
    const target = activeTabIndex * dockItemWidth;
    if (reduceMotion) {
      dockIndicatorX.setValue(target);
      return;
    }
    Animated.spring(dockIndicatorX, { toValue: target, ...SPRING.snappy }).start();
  }, [activeTabIndex, dockItemWidth, reduceMotion, dockIndicatorX]);

  // Subtle slide/fade when entering Mehr subroutes.
  useEffect(() => {
    if (!isSubroute && !showOnboarding) return;
    if (reduceMotion) {
      subTransition.setValue(1);
      return;
    }
    subTransition.setValue(0);
    Animated.spring(subTransition, { toValue: 1, ...SPRING.snappy }).start();
  }, [route, isSubroute, showOnboarding, reduceMotion, subTransition]);

  // Restore scroll positions when profile switches.
  useEffect(() => {
    if (!activeProfile) return;
    const map = {
      home: homeScrollRef,
      budget: budgetScrollRef,
      expenses: expensesScrollRef,
      more: moreScrollRef,
    };
    requestAnimationFrame(() => {
      for (const tab of MAIN_TABS) {
        const y = scrollOffsetsRef.current[`${activeProfile.id}:${tab}`] ?? 0;
        map[tab].current?.scrollTo({ y, animated: false });
        if (tab === 'budget') budgetOffsetRef.current = y;
      }
    });
  }, [activeProfile?.id]);

  // Keep fresh refs for PanResponder closure.
  const swipeStateRef = useRef({ swipe, showOnboarding, isSubroute, profilePickerOpen, holdDialog, pagerWidth, activeTabIndex });
  swipeStateRef.current = { swipe, showOnboarding, isSubroute, profilePickerOpen, holdDialog, pagerWidth, activeTabIndex };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (evt, gs) => {
        const s = swipeStateRef.current;
        if (!s.swipe || s.showOnboarding || s.isSubroute || s.profilePickerOpen || s.holdDialog || !s.pagerWidth) {
          return false;
        }
        if (isEdgeTouch(evt.nativeEvent.pageX, s.pagerWidth)) return false;
        return shouldCaptureHorizontalSwipe(gs.dx, gs.dy);
      },
      onPanResponderMove: (_, gs) => {
        const s = swipeStateRef.current;
        const dx = clampDragOffset(s.activeTabIndex, MAIN_TABS.length, gs.dx);
        pagerX.setValue(-s.activeTabIndex * s.pagerWidth + dx);
      },
      onPanResponderRelease: (_, gs) => {
        const s = swipeStateRef.current;
        const nextIndex = resolveSwipeTarget(s.activeTabIndex, MAIN_TABS.length, gs.dx, gs.vx, s.pagerWidth);
        if (nextIndex !== s.activeTabIndex) {
          haptics.impactMedium();
          setRoute(MAIN_TABS[nextIndex]);
        } else {
          haptics.impactLight();
          Animated.spring(pagerX, { toValue: -s.activeTabIndex * s.pagerWidth, ...SPRING.snappy }).start();
        }
      },
      onPanResponderTerminate: () => {
        const s = swipeStateRef.current;
        Animated.spring(pagerX, { toValue: -s.activeTabIndex * s.pagerWidth, ...SPRING.snappy }).start();
      },
    }),
  ).current;

  const runMutation = useCallback(
    async (work, toastMessage = '', options = {}) => {
      if (!store || mutationRef.current || rolloverBusyRef.current) return false;
      mutationRef.current = true;
      setBusy(true);
      try {
        await work(store);
        const latestMonth = zurichDate().slice(0, 7);
        if (latestMonth !== month) setMonth(latestMonth);
        await reloadPeriod(store, store.state, latestMonth);
        setStorageError('');
        const hapticMode = options.haptic ?? (toastMessage ? 'success' : 'none');
        if (hapticMode === 'success') haptics.success();
        else if (hapticMode === 'goal') haptics.goalComplete();
        else if (hapticMode === 'warning') haptics.warning();
        else if (hapticMode === 'selection') haptics.selection();
        if (toastMessage) showToast(toastMessage);
        return true;
      } catch {
        haptics.error();
        setStorageError(w.errors.storageError);
        return false;
      } finally {
        mutationRef.current = false;
        setBusy(false);
      }
    },
    [store, month, reloadPeriod, showToast, w.errors.storageError],
  );

  const requestHoldConfirm = useCallback(
    (message, onConfirmed, actionLabel) => {
      if (holdDialog || busy || !activeProfile) return;
      const expectedProfileId = activeProfile.id;
      haptics.warning();
      setHoldDialog({
        message,
        actionLabel,
        onConfirmed: () => {
          setHoldDialog(null);
          if (!store || store.state.activeProfileId !== expectedProfileId) return;
          onConfirmed();
        },
      });
    },
    [holdDialog, busy, activeProfile, store],
  );

  async function handleFinishOnboarding(draft) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      if (creatingProfile) {
        const id = `profile-${Date.now().toString(36)}`;
        next.profiles.push({ ...draft, id });
        next.activeProfileId = id;
        setCreatingProfile(false);
        setRoute('home');
      } else {
        next.profiles[0] = { ...next.profiles[0], ...draft };
      }
      next.onboarded = true;
      await dbStore.save(next);
    }, w.toast.saved);
  }

  async function handleUpdateProfile(patch, options) {
    return runMutation(async (dbStore) => {
      const next = dbStore.state;
      if (next.activeProfileId !== activeProfile.id) throw new Error('Profile changed');
      const idx = next.profiles.findIndex((p) => p.id === activeProfile.id);
      if (idx < 0) throw new Error('Profile unavailable');
      next.profiles[idx] = { ...next.profiles[idx], ...patch };
      await dbStore.save(next);
    }, w.toast.saved, options);
  }

  function handleDeleteProfile(profileId) {
    requestHoldConfirm(w.hold.confirmDeleteProfile, () => {
      runMutation(async (dbStore) => {
        const { nextState, removed } = removeProfileFromState(dbStore.state, profileId);
        if (!removed) return;
        await dbStore.removeProfile(profileId, nextState);
      }, w.toast.profileDeleted);
    });
  }

  async function handleSavePayroll(payroll) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      const idx = next.profiles.findIndex((p) => p.id === next.activeProfileId);
      if (idx >= 0) next.profiles[idx] = { ...next.profiles[idx], payroll };
      await dbStore.save(next);
    }, w.toast.saved);
  }

  async function handleSelectProfile(profileId) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.activeProfileId = profileId;
      await dbStore.save(next);
    }, '', { haptic: 'none' });
  }

  async function handleToggleLang() {
    haptics.selection();
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.lang = next.lang === 'ru' ? 'de' : 'ru';
      await dbStore.save(next);
    }, '', { haptic: 'none' });
  }

  function handleSaveAppearance(key, value) {
    if (key === 'haptics' && value) {
      haptics.setEnabled(true);
      haptics.selection();
    }
    return runMutation(async (db) => {
      const next = db.state;
      next.nativeUi = { ...next.nativeUi, [key]: value };
      if (key === 'appearance' && value !== 'system') next.theme = value;
      await db.save(next);
    }, '', { haptic: 'none' });
  }

  function handleToggleTheme() {
    haptics.selection();
    return handleSaveAppearance('appearance', themeMode === 'dark' ? 'light' : 'dark');
  }

  function handleReset() {
    requestHoldConfirm(I18N[lang].confirmReset, async () => {
      const reset = newState();
      reset.lang = lang;
      reset.profiles = [newProfile(reset.activeProfileId, lang)];
      const done = await runMutation((db) => db.replace(reset, { expenses: [], categories: [] }, []), '', { haptic: 'warning' });
      if (done) {
        setRoute('home');
        setMode('actual');
        setCreatingProfile(false);
        setSelectedHome(null);
        setBudgetTarget(null);
        setJournalTarget(null);
      }
    }, I18N[lang].delete);
  }

  async function handleImportBackup(parsed) {
    await runMutation(async (dbStore) => {
      await dbStore.importJsonBackup(parsed);
    }, w.importOk);
  }

  if (loadError) {
    return (
      <View style={[styles.center, { backgroundColor: PALETTES.light.bg }]}>
        <AppIcon name="alert" size={32} color={PALETTES.light.danger} />
        <Text style={{ color: PALETTES.light.danger, padding: 20, textAlign: 'center', fontWeight: '600' }}>
          {loadError}
        </Text>
      </View>
    );
  }

  if (!appState || !activeProfile) {
    return (
      <AlpineBackdrop theme={theme}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      </AlpineBackdrop>
    );
  }

  function renderReadUnavailable() {
    return (
      <GlassCard theme={theme}>
        <View style={styles.unavailRow}>
          <AppIcon name="alert" size={18} color={theme.amber} />
          <Text style={[styles.unavailableText, { color: theme.amber }]}>
            {w.errors.readError}
          </Text>
        </View>
      </GlassCard>
    );
  }

  const recordScroll = (tab) => (event) => {
    const y = event.nativeEvent.contentOffset.y;
    scrollOffsetsRef.current[`${activeProfile.id}:${tab}`] = y;
    if (tab === 'budget') budgetOffsetRef.current = y;
  };

  const tabContentPad = { paddingBottom: insets.bottom + 104 };
  const headerUseBlur = Boolean(theme.glassQuality?.useBlur && !theme.liteGlass);
  const profileInitial = (activeProfile.name || 'S').trim().slice(0, 1).toUpperCase();

  return (
    <AlpineBackdrop theme={theme}>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />

      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            borderBottomColor: theme.glassBorder,
            backgroundColor: theme.liteGlass ? theme.panel : 'transparent',
          },
        ]}
      >
        {headerUseBlur ? (
          <BlurView
            intensity={Platform.OS === 'ios' ? 28 : 16}
            tint={theme.blurTint}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={styles.brandRow}>
          <LinearGradient
            colors={[theme.heroStart, theme.accentBright]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoBadge}
          >
            <Text style={styles.logoText}>SB</Text>
          </LinearGradient>
          <View style={styles.brandTextCol}>
            <Text style={[styles.brand, { color: theme.ink }]} numberOfLines={1}>
              {w.appTitle}
            </Text>
            <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
              {w.subtitle}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {!showOnboarding ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={w.header.switchProfile}
              hitSlop={4}
              onPress={() => {
                haptics.selection();
                setProfilePickerOpen(true);
              }}
              style={[
                styles.profileBtn,
                { backgroundColor: theme.glass, borderColor: theme.glassBorder },
              ]}
            >
              <View style={[styles.profileAvatar, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.profileAvatarText, { color: theme.accent }]}>{profileInitial}</Text>
              </View>
              <Text style={[styles.profileBtnText, { color: theme.ink }]} numberOfLines={1}>
                {activeProfile.name}
              </Text>
              <AppIcon name="chevron-down" size={14} color={theme.muted} />
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={w.header.toggleLang}
            hitSlop={4}
            onPress={handleToggleLang}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.glass, borderColor: theme.glassBorder },
            ]}
          >
            <Text style={[styles.iconBtnText, { color: theme.ink }]}>
              {lang === 'de' ? 'RU' : 'DE'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={w.header.toggleTheme}
            hitSlop={4}
            onPress={handleToggleTheme}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.glass, borderColor: theme.glassBorder },
            ]}
          >
            <AppIcon name={themeMode === 'dark' ? 'sun' : 'moon'} size={17} color={theme.ink} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {showOnboarding ? (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 36 }]}
            keyboardShouldPersistTaps="handled"
          >
            <StorageErrorBanner
              message={storageError}
              theme={theme}
              lang={lang}
              onRetry={store ? () => reloadPeriod(store, store.state, month) : undefined}
              onDismiss={() => setStorageError('')}
            />
            <OnboardingFlow
              theme={theme}
              lang={lang}
              initialProfile={creatingProfile ? newProfile(`draft-${Date.now()}`, lang) : activeProfile}
              busy={busy}
              onComplete={handleFinishOnboarding}
              onCancel={creatingProfile ? () => setCreatingProfile(false) : undefined}
            />
          </ScrollView>
        ) : (
          <View style={styles.flex1}>
            {/* Keep the 4 main tabs mounted inside the horizontal swipe pager to preserve scroll positions. */}
            <View
              style={[styles.flex1, { display: isSubroute ? 'none' : 'flex' }]}
              onLayout={(e) => {
                const nextW = e.nativeEvent.layout.width;
                if (nextW > 0 && nextW !== pagerWidth) {
                  setPagerWidth(nextW);
                  pagerX.setValue(-activeTabIndex * nextW);
                }
              }}
              {...panResponder.panHandlers}
            >
              {pagerWidth > 0 ? (
                <Animated.View
                  style={[
                    styles.pagerRow,
                    {
                      width: pagerWidth * MAIN_TABS.length,
                      transform: [{ translateX: pagerX }],
                    },
                  ]}
                >
                  <ScrollView
                    ref={homeScrollRef}
                    scrollEventThrottle={16}
                    onScroll={recordScroll('home')}
                    contentContainerStyle={[styles.scrollContent, tabContentPad]}
                    keyboardShouldPersistTaps="handled"
                    style={{ width: pagerWidth }}
                  >
                    <StorageErrorBanner
                      message={storageError}
                      theme={theme}
                      lang={lang}
                      onRetry={store ? () => reloadPeriod(store, store.state, month) : undefined}
                      onDismiss={() => setStorageError('')}
                    />
                    <HomeScreen
                      key={activeProfile.id}
                      theme={theme}
                      lang={lang}
                      month={selectedHome?.profileId === activeProfile.id ? selectedHome.month : month}
                      current={month}
                      profile={activeProfile}
                      period={period}
                      store={store}
                      history={appState.history}
                      setMonth={(target) => setSelectedHome({ profileId: activeProfile.id, month: target })}
                      mode={mode}
                      onModeChange={setMode}
                      busy={busy}
                      openJournal={(target) => {
                        targetSeqRef.current += 1;
                        setJournalTarget({ ...target, id: targetSeqRef.current, profileId: activeProfile.id });
                        setRoute('expenses');
                      }}
                      openBudget={(target) => {
                        targetSeqRef.current += 1;
                        setBudgetTarget({ month: target, id: targetSeqRef.current, profileId: activeProfile.id });
                        setRoute('budget');
                      }}
                      openGoals={() => setRoute('goals')}
                      openNewExpense={() => {
                        setRoute('expenses');
                        setExpenseComposerRequest((value) => value + 1);
                      }}
                      openSettings={() => { setHomeLayoutOpen(true); setRoute('settings'); }}
                      saveModel={(model) => handleUpdateProfile({ model })}
                      saveDashboard={(dashboard) => handleUpdateProfile({ dashboard })}
                    />
                  </ScrollView>

                  <ScrollView
                    ref={budgetScrollRef}
                    scrollEventThrottle={16}
                    onScroll={recordScroll('budget')}
                    contentContainerStyle={[styles.scrollContent, tabContentPad]}
                    keyboardShouldPersistTaps="handled"
                    style={{ width: pagerWidth }}
                  >
                    {report ? (
                      <BudgetScreen
                        theme={theme}
                        lang={lang}
                        report={report}
                        busy={busy}
                        key={activeProfile.id + month}
                        profile={activeProfile}
                        store={store}
                        current={month}
                        initialMonth={budgetTarget?.profileId === activeProfile.id ? budgetTarget.month : month}
                        budgetTarget={budgetTarget?.profileId === activeProfile.id ? budgetTarget : null}
                        recurring={period.recurring}
                        runMutation={runMutation}
                        requestHold={requestHoldConfirm}
                        scroll={budgetScrollRef}
                        offset={budgetOffsetRef}
                      />
                    ) : (
                      renderReadUnavailable()
                    )}
                  </ScrollView>

                  <ScrollView
                    ref={expensesScrollRef}
                    scrollEventThrottle={16}
                    onScroll={recordScroll('expenses')}
                    contentContainerStyle={[styles.scrollContent, tabContentPad]}
                    keyboardShouldPersistTaps="handled"
                    style={{ width: pagerWidth }}
                  >
                    <ExpensesScreen
                      key={activeProfile.id + month}
                      theme={theme}
                      lang={lang}
                      profile={activeProfile}
                      store={store}
                      current={month}
                      revision={period}
                      busy={busy}
                      runMutation={runMutation}
                      requestHold={requestHoldConfirm}
                      composerRequest={expenseComposerRequest}
                      target={journalTarget?.profileId === activeProfile.id ? journalTarget : null}
                    />
                  </ScrollView>

                  <ScrollView
                    ref={moreScrollRef}
                    scrollEventThrottle={16}
                    onScroll={recordScroll('more')}
                    contentContainerStyle={[styles.scrollContent, tabContentPad]}
                    keyboardShouldPersistTaps="handled"
                    style={{ width: pagerWidth }}
                  >
                    <MoreScreen
                      theme={theme}
                      lang={lang}
                      profile={activeProfile}
                      history={appState.history}
                      current={month}
                      period={period}
                      themeMode={themeMode}
                      onOpenProfileSwitcher={() => setProfilePickerOpen(true)}
                      onNavigate={(nextRoute) => {
                        haptics.selection();
                        setRoute(nextRoute);
                      }}
                    />
                  </ScrollView>
                </Animated.View>
              ) : null}
            </View>

            {isSubroute ? (
              <Animated.View
                style={[
                  styles.flex1,
                  {
                    opacity: subTransition,
                    transform: [{
                      translateY: subTransition.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
                    }],
                  },
                ]}
              >
                <ScrollView
                  ref={subScrollRef}
                  contentContainerStyle={[styles.scrollContent, tabContentPad]}
                  keyboardShouldPersistTaps="handled"
                >
                  <StorageErrorBanner
                    message={storageError}
                    theme={theme}
                    lang={lang}
                    onRetry={store ? () => reloadPeriod(store, store.state, month) : undefined}
                    onDismiss={() => setStorageError('')}
                  />
                  {route === 'history' ? (
                    <View style={styles.subscreenStack}>
                      <MoreSubscreenHeader
                        theme={theme}
                        lang={lang}
                        title={w.moreHub.historyTitle}
                        onBack={() => { haptics.selection(); setRoute('more'); }}
                      />
                      <HistoryScreen
                        key={activeProfile.id}
                        theme={theme}
                        lang={lang}
                        profile={activeProfile}
                        history={appState.history}
                        current={month}
                        store={store}
                        revision={period}
                        busy={busy}
                        runMutation={runMutation}
                        requestHold={requestHoldConfirm}
                      />
                    </View>
                  ) : route === 'goals' ? (
                    <View style={styles.subscreenStack}>
                      <MoreSubscreenHeader
                        theme={theme}
                        lang={lang}
                        title={w.moreHub.goalsTitle}
                        onBack={() => { haptics.selection(); setRoute('more'); }}
                      />
                      <GoalsScreen
                        key={activeProfile.id}
                        theme={theme}
                        lang={lang}
                        profile={activeProfile}
                        current={month}
                        period={period}
                        busy={busy}
                        save={(goal, options) => handleUpdateProfile({ goal }, options)}
                      />
                    </View>
                  ) : (
                    <View style={styles.subscreenStack}>
                      <MoreSubscreenHeader
                        theme={theme}
                        lang={lang}
                        title={w.tabs.settings}
                        onBack={() => { haptics.selection(); setRoute('more'); }}
                      />
                      <SettingsScreen
                        theme={theme}
                        lang={lang}
                        appearance={appearance}
                        glass={glass}
                        swipe={swipe}
                        hapticsEnabled={hapticsEnabled}
                        currentPeriod={month}
                        profiles={appState.profiles}
                        activeProfile={activeProfile}
                        busy={busy}
                        onSelectProfile={handleSelectProfile}
                        onStartNewProfile={() => setCreatingProfile(true)}
                        onUpdateProfile={handleUpdateProfile}
                        onDeleteProfile={handleDeleteProfile}
                        onSavePayroll={handleSavePayroll}
                        onToggleLang={handleToggleLang}
                        onSaveAppearance={handleSaveAppearance}
                        onReset={handleReset}
                        onImportBackup={handleImportBackup}
                      />
                      <GlassCard theme={theme}>
                        <CollapsibleSection
                          theme={theme}
                          title={lang === 'ru' ? 'Вид и порядок блоков Home' : 'Ansicht & Layout'}
                          icon="sliders"
                          expanded={homeLayoutOpen}
                          onToggle={setHomeLayoutOpen}
                        >
                          <HomeLayoutSettings
                            theme={theme}
                            lang={lang}
                            profile={activeProfile}
                            busy={busy}
                            save={(dashboard) => handleUpdateProfile({ dashboard })}
                          />
                        </CollapsibleSection>
                      </GlassCard>
                      <CategorySettings
                        key={activeProfile.id}
                        theme={theme}
                        lang={lang}
                        profile={activeProfile}
                        categories={period?.categories}
                        busy={busy}
                        runMutation={runMutation}
                        requestHold={requestHoldConfirm}
                      />
                    </View>
                  )}
                </ScrollView>
              </Animated.View>
            ) : null}
          </View>
        )}
      </KeyboardAvoidingView>

      {!showOnboarding && route === 'expenses' && !keyboardVisible ? (
        <View style={[styles.fabHost, { bottom: Math.max(insets.bottom, 10) + 76 }]}>
          <PressableScale
            theme={theme}
            haptic="medium"
            accessibilityLabel={lang === 'ru' ? 'Добавить операцию' : 'Buchung hinzufügen'}
            disabled={busy}
            onPress={() => setExpenseComposerRequest((value) => value + 1)}
            style={[styles.expenseFab, { backgroundColor: theme.accent, shadowColor: theme.shadowColor }]}
          >
            <AppIcon name="plus" size={26} color={theme.onAccent} strokeWidth={2.5} />
          </PressableScale>
        </View>
      ) : null}

      <ToastBanner
        message={toast}
        theme={theme}
        bottomOffset={
          showOnboarding || keyboardVisible
            ? Math.max(insets.bottom, 16) + 12
            : Math.max(insets.bottom, 10) + 74
        }
      />

      {!showOnboarding && !keyboardVisible ? (
        <View
          style={[
            styles.dockHost,
            { paddingBottom: Math.max(insets.bottom, 10) },
          ]}
        >
          <View
            onLayout={(e) => setDockWidth(e.nativeEvent.layout.width)}
            style={[
              styles.dock,
              {
                borderColor: theme.glassBorder,
                backgroundColor: theme.dockBg ?? theme.glass,
                shadowColor: theme.shadowColor,
              },
            ]}
          >
            {theme.glassQuality?.useBlur && !theme.liteGlass ? (
              <BlurView
                intensity={Platform.OS === 'ios' ? 42 : 22}
                tint={theme.blurTint}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            {dockItemWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.dockThumb,
                  {
                    width: dockItemWidth,
                    backgroundColor: theme.dockThumb ?? theme.surfaceElevated,
                    shadowColor: theme.shadowColor,
                    transform: [{ translateX: dockIndicatorX }],
                  },
                ]}
              />
            ) : null}
            {MAIN_TABS.map((id) => {
              const active = id === activeTab;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptics.selection();
                    if (id !== activeTab) {
                      if (id === 'expenses') setJournalTarget(null);
                      if (id === 'budget') setBudgetTarget(null);
                    }
                    setRoute(id);
                  }}
                  style={styles.tabBtn}
                >
                  <AppIcon
                    name={TAB_ICONS[id]}
                    size={20}
                    color={active ? theme.accent : theme.muted}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: active ? theme.accent : theme.muted,
                        fontWeight: active ? '800' : '600',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {w.tabs[id]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <ProfileSwitcherModal
        visible={profilePickerOpen}
        theme={theme}
        lang={lang}
        profiles={appState.profiles}
        activeProfileId={activeProfile.id}
        busy={busy}
        onSelect={handleSelectProfile}
        onCreateNew={() => setCreatingProfile(true)}
        onClose={() => setProfilePickerOpen(false)}
      />

      <HoldConfirmationModal
        visible={Boolean(holdDialog)}
        message={holdDialog?.message ?? ''}
        actionLabel={holdDialog?.actionLabel}
        theme={theme}
        lang={lang}
        onConfirm={() => holdDialog?.onConfirmed()}
        onCancel={() => setHoldDialog(null)}
      />
    </AlpineBackdrop>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SwissBudgetShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  pagerRow: { flex: 1, flexDirection: 'row' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: { fontSize: 13, fontWeight: '800', color: '#ffffff', letterSpacing: -0.3 },
  brandTextCol: { flexShrink: 1, minWidth: 0 },
  brand: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  sub: { fontSize: 10, marginTop: 1, fontWeight: '500' },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 118,
    minHeight: 38,
    paddingLeft: 5,
    paddingRight: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  profileAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatarText: { fontSize: 12, fontWeight: '800' },
  profileBtnText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnText: { fontSize: 12, fontWeight: '800' },
  scrollContent: { padding: 14 },
  subscreenStack: { gap: 12 },
  unavailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unavailableText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  fabHost: {
    position: 'absolute',
    right: 18,
    zIndex: 20,
  },
  expenseFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  dockHost: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    zIndex: 15,
  },
  dock: {
    flexDirection: 'row',
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 5,
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  dockThumb: {
    position: 'absolute',
    left: 5,
    top: 5,
    bottom: 5,
    borderRadius: 21,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  tabBtn: {
    flex: 1,
    minHeight: TOUCH_MIN + 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 1,
  },
  tabText: { fontSize: 10.5 },
});
