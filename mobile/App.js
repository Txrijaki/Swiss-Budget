import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import PagerView from 'react-native-pager-view';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  buildFullBackupEnvelope,
  dashboard,
  inspectBackup,
  newProfile,
  newState,
  snapshot,
  zurichDate,
} from './src/core';
import { formatBackupError, makeBackupFilename } from './src/backup-helpers.mjs';
import { cleanupTemporaryBackupFiles, shareBackupJson } from './src/backup-io';
import { BackupImportSheet } from './src/components/BackupSheet';
import {
  StorageErrorBanner,
  ToastBanner,
} from './src/components/FeedbackOverlay';
import {
  AlpineBackdrop,
  CollapsibleSection,
  PillButton,
  PressableScale,
  SubscreenHeader,
} from './src/components/DesignSystem';
import { GlassCard } from './src/components/GlassCard';
import { HoldConfirmationModal } from './src/components/HoldConfirmationModal';
import { AppIcon } from './src/components/Icons';
import { OnboardingFlow } from './src/components/OnboardingFlow';
import { PayrollEditor } from './src/components/PayrollEditor';
import { ProfileSwitcherModal } from './src/components/ProfileSwitcherModal';
import { dockProgressToOffset } from './src/gesture-logic.mjs';
import { haptics } from './src/haptics';
import { normalizeLang, tr } from './src/i18n';
import { BudgetScreen } from './src/screens/BudgetScreen';
import { CategorySettings } from './src/components/CategorySettings';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { HomeLayoutSettings, HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { GoalsScreen, HistoryScreen } from './src/screens/PlanningScreens';
import { resolveTheme } from './src/settings.mjs';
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
import {
  buildTheme,
  DOCK_BOTTOM_PAD,
  DOCK_HEIGHT,
  FAB_BOTTOM_PAD,
  PALETTES,
  SPRING,
  TOUCH_MIN,
} from './src/theme';

const TOAST_DURATION_MS = 2000;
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
  const [onboardingImportOpen, setOnboardingImportOpen] = useState(false);
  const [recoveryInfo, setRecoveryInfo] = useState(null);
  const [expenseComposerRequest, setExpenseComposerRequest] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [toast, setToast] = useState('');
  const [holdDialog, setHoldDialog] = useState(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dockWidth, setDockWidth] = useState(0);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const pagerRef = useRef(null);
  const subScrollRef = useRef(null);
  const homeScrollRef = useRef(null);
  const budgetScrollRef = useRef(null);
  const expensesScrollRef = useRef(null);
  const moreScrollRef = useRef(null);
  const budgetOffsetRef = useRef(0);
  const expensesOffsetRef = useRef(0);
  const scrollOffsetsRef = useRef({});
  const targetSeqRef = useRef(0);
  const loadedProfileRef = useRef(null);
  const readGuardRef = useRef(createRequestGuard());
  const toastTimerRef = useRef(null);
  const mutationRef = useRef(false);
  const rolloverBusyRef = useRef(false);
  const programmaticTabRef = useRef(false);
  const dockItemWidthRef = useRef(0);

  const dockIndicatorX = useRef(new Animated.Value(0)).current;
  const subTransition = useRef(new Animated.Value(1)).current;

  const lang = normalizeLang(appState?.lang);
  const themeMode = resolveTheme(appState, systemScheme);
  const appearance = appState?.nativeUi?.appearance ?? themeMode;

  const theme = useMemo(
    () => buildTheme({ mode: themeMode, reduceTransparency, reduceMotion }),
    [themeMode, reduceTransparency, reduceMotion],
  );
  const w = tr(lang);
  const onboardingDraftProfile = useMemo(
    () => (creatingProfile ? newProfile(`draft-${Date.now()}`, lang) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [creatingProfile, appState?.profiles?.length],
  );

  // Haptics are enabled automatically with platform-safe fallback (no manual toggle in UI).
  useEffect(() => {
    haptics.setEnabled(true);
  }, []);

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
        setStorageError(tr(normalizeLang(nextState.lang)).errors.readError);
      }
    },
    [],
  );

  // Initial SQLite open & load (retryable without exposing raw exception paths).
  const [loadAttempt, setLoadAttempt] = useState(0);
  const retryLoadStore = useCallback(() => {
    setLoadError('');
    setLoadAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let mounted = true;
    cleanupTemporaryBackupFiles().catch(() => {});
    openSqliteStore()
      .then(async (dbStore) => {
        if (!mounted) return;
        const initialMonth = zurichDate().slice(0, 7);
        const recInfo = await dbStore.getRecoveryInfo?.().catch(() => null);
        if (!mounted) return;
        setStore(dbStore);
        setMonth(initialMonth);
        setRecoveryInfo(recInfo ?? null);
        await reloadPeriod(dbStore, dbStore.state, initialMonth);
      })
      .catch(() => {
        if (mounted) setLoadError('STARTUP_ERROR');
      });
    return () => {
      mounted = false;
      readGuardRef.current.invalidate();
    };
  }, [reloadPeriod, loadAttempt]);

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

  const navigateToTab = useCallback(
    (tabId, { animated = true } = {}) => {
      const idx = MAIN_TABS.indexOf(tabId);
      if (idx < 0) return;
      programmaticTabRef.current = true;
      setRoute(tabId);
      if (pagerRef.current) {
        if (animated && !reduceMotion) pagerRef.current.setPage(idx);
        else pagerRef.current.setPageWithoutAnimation(idx);
      }
      if (dockItemWidthRef.current > 0) {
        const target = idx * dockItemWidthRef.current;
        if (reduceMotion) dockIndicatorX.setValue(target);
        else Animated.spring(dockIndicatorX, { toValue: target, ...SPRING.snappy }).start();
      }
    },
    [reduceMotion, dockIndicatorX],
  );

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
        if (MAIN_TABS.includes(action.route)) navigateToTab(action.route);
        else setRoute(action.route);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [route, creatingProfile, profilePickerOpen, navigateToTab]);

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

  const dockPadding = 5;
  const dockItemWidth = dockWidth > dockPadding * 2 ? (dockWidth - dockPadding * 2) / MAIN_TABS.length : 0;
  dockItemWidthRef.current = dockItemWidth;

  useEffect(() => {
    if (!dockItemWidth || isSubroute) return;
    dockIndicatorX.setValue(activeTabIndex * dockItemWidth);
  }, [dockItemWidth, isSubroute]);

  // Subtle slide/fade when entering subroutes or onboarding.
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
        if (tab === 'expenses') expensesOffsetRef.current = y;
      }
    });
  }, [activeProfile?.id]);

  const handlePageScroll = useCallback(
    (e) => {
      if (dockItemWidthRef.current <= 0) return;
      const { position, offset } = e.nativeEvent;
      dockIndicatorX.setValue(
        dockProgressToOffset(position, offset, dockItemWidthRef.current, MAIN_TABS.length),
      );
    },
    [dockIndicatorX],
  );

  const handlePageSelected = useCallback((e) => {
    const idx = e.nativeEvent.position;
    const nextTab = MAIN_TABS[idx];
    if (!nextTab) return;
    if (programmaticTabRef.current) {
      programmaticTabRef.current = false;
      return;
    }
    haptics.selection();
    setRoute(nextTab);
  }, []);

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

  const handleFinishOnboarding = useCallback(
    async (draft) => {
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
    },
    [runMutation, creatingProfile, w.toast.saved],
  );

  const handleUpdateProfile = useCallback(
    async (patch, options) => {
      if (!activeProfile) return false;
      const targetId = activeProfile.id;
      return runMutation(async (dbStore) => {
        const next = dbStore.state;
        if (next.activeProfileId !== targetId) throw new Error('Profile changed');
        const idx = next.profiles.findIndex((p) => p.id === targetId);
        if (idx < 0) throw new Error('Profile unavailable');
        next.profiles[idx] = { ...next.profiles[idx], ...patch };
        await dbStore.save(next);
      }, w.toast.saved, options);
    },
    [activeProfile, runMutation, w.toast.saved],
  );

  const handleDeleteProfile = useCallback(
    (profileId) => {
      requestHoldConfirm(w.hold.confirmDeleteProfile, () => {
        runMutation(async (dbStore) => {
          const { nextState, removed } = removeProfileFromState(dbStore.state, profileId);
          if (!removed) return;
          await dbStore.removeProfile(profileId, nextState);
        }, w.toast.profileDeleted);
      });
    },
    [requestHoldConfirm, runMutation, w.hold.confirmDeleteProfile, w.toast.profileDeleted],
  );

  const handleSavePayroll = useCallback(
    async (payroll) => {
      return runMutation(async (dbStore) => {
        const next = dbStore.state;
        const idx = next.profiles.findIndex((p) => p.id === next.activeProfileId);
        if (idx >= 0) next.profiles[idx] = { ...next.profiles[idx], payroll };
        await dbStore.save(next);
      }, w.toast.saved);
    },
    [runMutation, w.toast.saved],
  );

  const handleSelectProfile = useCallback(
    async (profileId) => {
      await runMutation(async (dbStore) => {
        const next = dbStore.state;
        next.activeProfileId = profileId;
        await dbStore.save(next);
      }, '', { haptic: 'none' });
    },
    [runMutation],
  );

  const handleChangeLang = useCallback(async (nextLang) => {
    const normalized = normalizeLang(nextLang);
    haptics.selection();
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      if (next.lang === normalized) return;
      next.lang = normalized;
      await dbStore.save(next);
    }, '', { haptic: 'none' });
  }, [runMutation]);

  const handleSaveAppearance = useCallback(
    (key, value) =>
      runMutation(async (db) => {
        const next = db.state;
        next.nativeUi = { ...next.nativeUi, [key]: value };
        if (key === 'appearance' && value !== 'system') next.theme = value;
        await db.save(next);
      }, '', { haptic: 'none' }),
    [runMutation],
  );

  const handleReset = useCallback(() => {
    const dict = I18N[lang] ?? I18N.de;
    requestHoldConfirm(
      dict.confirmReset,
      async () => {
        const reset = newState();
        reset.lang = lang;
        reset.profiles = [newProfile(reset.activeProfileId, lang)];
        const done = await runMutation(
          (db) => db.replace(reset, { expenses: [], categories: [] }, []),
          '',
          { haptic: 'warning' },
        );
        if (done) {
          cleanupTemporaryBackupFiles().catch(() => {});
          setRoute('home');
          setMode('actual');
          setCreatingProfile(false);
          setSelectedHome(null);
          setBudgetTarget(null);
          setJournalTarget(null);
          setRecoveryInfo(null);
        }
      },
      dict.delete,
    );
  }, [requestHoldConfirm, lang, runMutation]);

  const refreshRecoveryInfo = useCallback(async (dbStore) => {
    try {
      const info = await dbStore.getRecoveryInfo?.();
      setRecoveryInfo(info ?? null);
    } catch {
      // Keep UI usable even if recovery metadata cannot be read.
    }
  }, []);

  const handleExportProfile = useCallback(async () => {
    if (!store || !activeProfile) return { ok: false, error: { code: 'PROFILE_NOT_FOUND' } };
    try {
      const payload = await store.exportProfileBackup(activeProfile.id, { sourceApp: 'native' });
      const filename = makeBackupFilename({
        kind: 'profile',
        profileName: activeProfile.name,
        date: zurichDate(),
      });
      await shareBackupJson({
        filename,
        payload,
        dialogTitle: w.backup.exportProfileTitle,
      });
      return { ok: true, filename };
    } catch (error) {
      return { ok: false, error };
    }
  }, [store, activeProfile, w.backup.exportProfileTitle]);

  const handleExportFull = useCallback(async () => {
    if (!store) return { ok: false, error: { code: 'UNKNOWN' } };
    try {
      const payload = await store.exportFullBackup({ sourceApp: 'native' });
      const filename = makeBackupFilename({
        kind: 'full',
        date: zurichDate(),
      });
      await shareBackupJson({
        filename,
        payload,
        dialogTitle: w.backup.exportFullTitle,
      });
      return { ok: true, filename };
    } catch (error) {
      return { ok: false, error };
    }
  }, [store, w.backup.exportFullTitle]);

  const handleInspectBackup = useCallback(async (rawText) => {
    if (!store) return { ok: false, error: { code: 'UNKNOWN' } };
    try {
      const currentSnapshot = await store.backup();
      const inspected = inspectBackup(rawText, currentSnapshot);
      return { ok: true, inspected };
    } catch (error) {
      return { ok: false, error };
    }
  }, [store]);

  const resetTransientTargets = useCallback(() => {
    setSelectedHome(null);
    setBudgetTarget(null);
    setJournalTarget(null);
    setCreatingProfile(false);
    setOnboardingImportOpen(false);
  }, []);

  const handleImportFull = useCallback(async (inspected, { surfaceError = false } = {}) => {
    if (!store || mutationRef.current || rolloverBusyRef.current) {
      const error = { code: 'UNKNOWN' };
      if (surfaceError) setStorageError(formatBackupError(error, lang).message);
      return { ok: false, error };
    }
    mutationRef.current = true;
    setBusy(true);
    try {
      const envelope = buildFullBackupEnvelope({
        ...inspected.decoded,
        version: inspected.formatVersion,
      }, { sourceApp: inspected.sourceApp ?? 'pwa' });
      await store.importFullBackup(envelope, { saveRecovery: true });
      const latestMonth = zurichDate().slice(0, 7);
      setMonth(latestMonth);
      await reloadPeriod(store, store.state, latestMonth);
      await refreshRecoveryInfo(store);
      resetTransientTargets();
      navigateToTab('home', { animated: false });
      setStorageError('');
      haptics.success();
      showToast(w.backup.importFullOk);
      return { ok: true };
    } catch (error) {
      haptics.error();
      if (surfaceError) setStorageError(formatBackupError(error, lang).message);
      return { ok: false, error };
    } finally {
      mutationRef.current = false;
      setBusy(false);
    }
  }, [store, lang, reloadPeriod, refreshRecoveryInfo, resetTransientTargets, navigateToTab, showToast, w.backup.importFullOk]);

  const handleImportProfile = useCallback(async (inspected, options = {}) => {
    const surfaceError = Boolean(options.surfaceError);
    if (!store || mutationRef.current || rolloverBusyRef.current) {
      const error = { code: 'UNKNOWN' };
      if (surfaceError) setStorageError(formatBackupError(error, lang).message);
      return { ok: false, error };
    }
    mutationRef.current = true;
    setBusy(true);
    try {
      const isReplace = options.strategy === 'replace';
      await store.importProfileBackup(inspected, {
        ...options,
        saveRecovery: isReplace,
      });
      const latestMonth = zurichDate().slice(0, 7);
      setMonth(latestMonth);
      await reloadPeriod(store, store.state, latestMonth);
      await refreshRecoveryInfo(store);
      resetTransientTargets();
      setStorageError('');
      haptics.success();
      showToast(isReplace ? w.backup.importProfileReplaceOk : w.backup.importProfileNewOk);
      return { ok: true };
    } catch (error) {
      haptics.error();
      if (surfaceError) setStorageError(formatBackupError(error, lang).message);
      return { ok: false, error };
    } finally {
      mutationRef.current = false;
      setBusy(false);
    }
  }, [store, lang, reloadPeriod, refreshRecoveryInfo, resetTransientTargets, showToast, w.backup.importProfileNewOk, w.backup.importProfileReplaceOk]);

  const handleRestoreRecovery = useCallback(async () => {
    const done = await runMutation(
      async (dbStore) => {
        await dbStore.restoreRecoverySnapshot();
        await refreshRecoveryInfo(dbStore);
      },
      w.backup.recoveryRestored,
      { haptic: 'warning' },
    );
    if (done) {
      resetTransientTargets();
      navigateToTab('home', { animated: false });
    }
    return done;
  }, [runMutation, refreshRecoveryInfo, resetTransientTargets, navigateToTab, w.backup.recoveryRestored]);

  const openProfileSwitcher = useCallback(() => {
    haptics.selection();
    setProfilePickerOpen(true);
  }, []);

  const openJournalFromHome = useCallback(
    (target) => {
      if (!activeProfile) return;
      targetSeqRef.current += 1;
      setJournalTarget({ ...target, id: targetSeqRef.current, profileId: activeProfile.id });
      navigateToTab('expenses');
    },
    [activeProfile, navigateToTab],
  );

  const openBudgetFromHome = useCallback(
    (target) => {
      if (!activeProfile) return;
      targetSeqRef.current += 1;
      setBudgetTarget({ month: target, id: targetSeqRef.current, profileId: activeProfile.id });
      navigateToTab('budget');
    },
    [activeProfile, navigateToTab],
  );

  const openNewExpenseFromHome = useCallback(() => {
    navigateToTab('expenses');
    setExpenseComposerRequest((value) => value + 1);
  }, [navigateToTab]);

  const openGoalsRoute = useCallback(() => setRoute('goals'), []);
  const openSettingsRoute = useCallback(() => setRoute('settings'), []);
  const openPayrollRoute = useCallback(() => setRoute('payroll'), []);
  const saveHomeModel = useCallback((model) => handleUpdateProfile({ model }), [handleUpdateProfile]);
  const saveHomeDashboard = useCallback((dashboardCfg) => handleUpdateProfile({ dashboard: dashboardCfg }), [handleUpdateProfile]);

  const handleSetHomeMonth = useCallback(
    (target) => {
      if (!activeProfile) return;
      setSelectedHome({ profileId: activeProfile.id, month: target });
    },
    [activeProfile],
  );

  if (loadError) {
    return (
      <AlpineBackdrop theme={theme}>
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
        <View style={[styles.center, { paddingHorizontal: 24, gap: 14 }]}>
          <AppIcon name="alert" size={34} color={theme.danger} />
          <Text
            accessibilityRole="alert"
            style={{ color: theme.ink, textAlign: 'center', fontSize: 15, fontWeight: '600', lineHeight: 22 }}
          >
            {w.errors.startupError}
          </Text>
          <PillButton
            theme={theme}
            variant="primary"
            icon="refresh"
            label={w.errors.retry}
            onPress={retryLoadStore}
          />
        </View>
      </AlpineBackdrop>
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
    if (tab === 'expenses') expensesOffsetRef.current = y;
  };

  const tabContentPad = {
    paddingTop: insets.top + 10,
    paddingHorizontal: 16,
    paddingBottom: Math.max(insets.bottom, 12) + DOCK_BOTTOM_PAD,
  };
  const expensesContentPad = {
    paddingTop: insets.top + 10,
    paddingHorizontal: 16,
    paddingBottom: Math.max(insets.bottom, 12) + FAB_BOTTOM_PAD,
  };
  const subContentPad = {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: Math.max(insets.bottom, 24) + 32,
  };

  const showDock = !showOnboarding && !isSubroute && !keyboardVisible;
  const showFab = showDock && route === 'expenses';

  return (
    <AlpineBackdrop theme={theme}>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {showOnboarding ? (
          <ScrollView
            contentContainerStyle={{
              paddingTop: insets.top + 10,
              paddingHorizontal: 16,
              paddingBottom: Math.max(insets.bottom, 24) + 28,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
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
              onChangeLang={handleChangeLang}
              initialProfile={creatingProfile ? onboardingDraftProfile : activeProfile}
              busy={busy}
              onComplete={handleFinishOnboarding}
              onCancel={creatingProfile ? () => setCreatingProfile(false) : undefined}
              onOpenImport={!creatingProfile ? () => setOnboardingImportOpen(true) : undefined}
            />
          </ScrollView>
        ) : (
          <View style={styles.flex1}>
            {/* Native 60/120fps PagerView keeps all 4 tabs mounted with preserved scroll offsets */}
            <PagerView
              ref={pagerRef}
              initialPage={activeTabIndex}
              offscreenPageLimit={3}
              scrollEnabled={!isSubroute && !holdDialog && !profilePickerOpen}
              onPageScroll={handlePageScroll}
              onPageSelected={handlePageSelected}
              style={[styles.flex1, isSubroute && styles.hidden]}
            >
              <View key="home" style={styles.flex1}>
                <ScrollView
                  ref={homeScrollRef}
                  scrollEventThrottle={16}
                  onScroll={recordScroll('home')}
                  contentContainerStyle={tabContentPad}
                  scrollIndicatorInsets={{ bottom: DOCK_HEIGHT + 16 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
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
                    setMonth={handleSetHomeMonth}
                    mode={mode}
                    onModeChange={setMode}
                    busy={busy}
                    onOpenProfileSwitcher={openProfileSwitcher}
                    openJournal={openJournalFromHome}
                    openBudget={openBudgetFromHome}
                    openGoals={openGoalsRoute}
                    openNewExpense={openNewExpenseFromHome}
                    openSettings={openSettingsRoute}
                    saveModel={saveHomeModel}
                    saveDashboard={saveHomeDashboard}
                  />
                </ScrollView>
              </View>

              <View key="budget" style={styles.flex1}>
                <ScrollView
                  ref={budgetScrollRef}
                  scrollEventThrottle={16}
                  onScroll={recordScroll('budget')}
                  contentContainerStyle={tabContentPad}
                  scrollIndicatorInsets={{ bottom: DOCK_HEIGHT + 16 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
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
                      showToast={showToast}
                      scroll={budgetScrollRef}
                      offset={budgetOffsetRef}
                    />
                  ) : (
                    renderReadUnavailable()
                  )}
                </ScrollView>
              </View>

              <View key="expenses" style={styles.flex1}>
                <ScrollView
                  ref={expensesScrollRef}
                  scrollEventThrottle={16}
                  onScroll={recordScroll('expenses')}
                  contentContainerStyle={expensesContentPad}
                  scrollIndicatorInsets={{ bottom: DOCK_HEIGHT + 72 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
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
                    showToast={showToast}
                    composerRequest={expenseComposerRequest}
                    target={journalTarget?.profileId === activeProfile.id ? journalTarget : null}
                    scroll={expensesScrollRef}
                    offset={expensesOffsetRef}
                  />
                </ScrollView>
              </View>

              <View key="more" style={styles.flex1}>
                <ScrollView
                  ref={moreScrollRef}
                  scrollEventThrottle={16}
                  onScroll={recordScroll('more')}
                  contentContainerStyle={tabContentPad}
                  scrollIndicatorInsets={{ bottom: DOCK_HEIGHT + 16 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <MoreScreen
                    theme={theme}
                    lang={lang}
                    profile={activeProfile}
                    history={appState.history}
                    themeMode={themeMode}
                    onOpenProfileSwitcher={openProfileSwitcher}
                    onNavigate={(nextRoute) => setRoute(nextRoute)}
                  />
                </ScrollView>
              </View>
            </PagerView>

            {isSubroute ? (
              <Animated.View
                style={[
                  styles.flex1,
                  {
                    opacity: subTransition,
                    transform: [{
                      translateY: subTransition.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
                    }],
                  },
                ]}
              >
                <SubscreenHeader
                  theme={theme}
                  title={
                    route === 'history'
                      ? w.moreHub.historyTitle
                      : route === 'goals'
                        ? w.moreHub.goalsTitle
                        : route === 'payroll'
                          ? w.payroll.title
                          : w.tabs.settings
                  }
                  backLabel={route === 'payroll' ? w.tabs.settings : w.tabs.more}
                  onBack={() => {
                    if (route === 'payroll') setRoute('settings');
                    else navigateToTab('more', { animated: false });
                  }}
                />
                <ScrollView
                  ref={subScrollRef}
                  contentContainerStyle={subContentPad}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <StorageErrorBanner
                    message={storageError}
                    theme={theme}
                    lang={lang}
                    onRetry={store ? () => reloadPeriod(store, store.state, month) : undefined}
                    onDismiss={() => setStorageError('')}
                  />
                  {route === 'history' ? (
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
                  ) : route === 'goals' ? (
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
                  ) : route === 'payroll' ? (
                    <PayrollEditor
                      key={activeProfile.id}
                      theme={theme}
                      lang={lang}
                      profile={activeProfile}
                      currentPeriod={month}
                      busy={busy}
                      standalone
                      onSavePayroll={handleSavePayroll}
                    />
                  ) : (
                    <SettingsScreen
                      theme={theme}
                      lang={lang}
                      appearance={appearance}
                      profiles={appState.profiles}
                      activeProfile={activeProfile}
                      busy={busy}
                      recoveryInfo={recoveryInfo}
                      onOpenProfileSwitcher={openProfileSwitcher}
                      onOpenPayroll={openPayrollRoute}
                      onUpdateProfile={handleUpdateProfile}
                      onDeleteProfile={handleDeleteProfile}
                      onChangeLang={handleChangeLang}
                      onSaveAppearance={handleSaveAppearance}
                      onReset={handleReset}
                      onExportProfile={handleExportProfile}
                      onExportFull={handleExportFull}
                      onInspectBackup={handleInspectBackup}
                      onImportFull={handleImportFull}
                      onImportProfile={handleImportProfile}
                      onRestoreRecovery={handleRestoreRecovery}
                      onRequestHoldConfirm={requestHoldConfirm}
                      homeLayoutContent={(
                        <HomeLayoutSettings
                          theme={theme}
                          lang={lang}
                          profile={activeProfile}
                          busy={busy}
                          save={saveHomeDashboard}
                        />
                      )}
                      categoryContent={(
                        <CategorySettings
                          key={activeProfile.id}
                          theme={theme}
                          lang={lang}
                          profile={activeProfile}
                          categories={period?.categories}
                          busy={busy}
                          embedded
                          runMutation={runMutation}
                          requestHold={requestHoldConfirm}
                        />
                      )}
                    />
                  )}
                </ScrollView>
              </Animated.View>
            ) : null}
          </View>
        )}
      </KeyboardAvoidingView>

      {showFab ? (
        <View style={[styles.fabHost, { bottom: Math.max(insets.bottom, 12) + DOCK_HEIGHT + 16 }]}>
          <PressableScale
            theme={theme}
            haptic="medium"
            accessibilityLabel={w.a11y.addOperation}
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
          showDock
            ? Math.max(insets.bottom, 12) + DOCK_HEIGHT + 14
            : Math.max(insets.bottom, 16) + 14
        }
      />

      {showDock ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={[theme.bg + '00', theme.bg + 'cc', theme.bg]}
            style={[styles.dockFade, { height: Math.max(insets.bottom, 12) + DOCK_HEIGHT + 28 }]}
          />
          <View
            style={[
              styles.dockHost,
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            <View
              onLayout={(e) => {
                const nextW = e.nativeEvent.layout.width;
                if (nextW > 0 && nextW !== dockWidth) {
                  setDockWidth(nextW);
                }
              }}
              style={[
                styles.dock,
                {
                  borderColor: theme.glassBorder,
                  backgroundColor: theme.liteGlass ? theme.panel : theme.dockBg,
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
                      backgroundColor: theme.dockThumb,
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
                    accessibilityLabel={w.tabs[id]}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      haptics.selection();
                      if (id !== activeTab) {
                        if (id === 'expenses') setJournalTarget(null);
                        if (id === 'budget') setBudgetTarget(null);
                      }
                      navigateToTab(id);
                    }}
                    style={styles.tabBtn}
                  >
                    <AppIcon
                      name={TAB_ICONS[id]}
                      size={21}
                      color={active ? theme.accent : theme.muted}
                      strokeWidth={active ? 2.2 : 1.8}
                    />
                    <Text
                      style={[
                        styles.tabText,
                        {
                          color: active ? theme.accent : theme.muted,
                          fontWeight: active ? '600' : '500',
                        },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      maxFontSizeMultiplier={1.25}
                    >
                      {w.tabs[id]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>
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

      <BackupImportSheet
        visible={onboardingImportOpen}
        theme={theme}
        lang={lang}
        existingProfiles={appState.onboarded ? appState.profiles : []}
        activeProfileId={activeProfile.id}
        busy={busy}
        allowFullRestore
        onInspectBackup={handleInspectBackup}
        onImportFull={handleImportFull}
        onImportProfile={handleImportProfile}
        onRequestHoldConfirm={appState.onboarded ? requestHoldConfirm : undefined}
        onClose={() => setOnboardingImportOpen(false)}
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
  hidden: { display: 'none' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  unavailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unavailableText: { flex: 1, fontSize: 14, fontWeight: '500', lineHeight: 20 },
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
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  dockFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  dockHost: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    zIndex: 15,
  },
  dock: {
    height: DOCK_HEIGHT,
    flexDirection: 'row',
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    padding: 5,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  dockThumb: {
    position: 'absolute',
    left: 5,
    top: 5,
    bottom: 5,
    borderRadius: 27,
  },
  tabBtn: {
    flex: 1,
    minHeight: TOUCH_MIN,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    gap: 2,
    zIndex: 1,
  },
  tabText: { fontSize: 11 },
});
