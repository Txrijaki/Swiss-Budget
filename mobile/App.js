import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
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
import { GlassCard } from './src/components/GlassCard';
import { HoldConfirmationModal } from './src/components/HoldConfirmationModal';
import { OnboardingFlow } from './src/components/OnboardingFlow';
import { ProfileSwitcherModal } from './src/components/ProfileSwitcherModal';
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
import { resolveTheme } from './src/settings.mjs';
import { I18N } from '../js/modules/i18n.mjs';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  MAIN_TABS,
  createRequestGuard,
  needsMonthRollover,
  removeProfileFromState,
  resolveActiveTab,
  resolveBackAction,
} from './src/shell-helpers.mjs';
import { openSqliteStore } from './src/storage';
import { PALETTES, RADIUS } from './src/theme';

const TOAST_DURATION_MS = 1700;
const MONTH_CHECK_INTERVAL_MS = 30_000;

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

  const scroll = useRef(null);
  const offset = useRef(0);
  const loadedProfileRef = useRef(null);
  const readGuardRef = useRef(createRequestGuard());
  const toastTimerRef = useRef(null);
  const mutationRef = useRef(false);
  const rolloverBusyRef = useRef(false);

  const lang = appState?.lang === 'ru' ? 'ru' : 'de';
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const themeMode = resolveTheme(appState, systemScheme);
  const appearance = appState?.nativeUi?.appearance ?? themeMode;
  const glass = appState?.nativeUi?.glass ?? 'auto';
  const swipe = appState?.nativeUi?.swipe ?? true;
  const liteGlass = glass === 'lite' || (glass === 'auto' && reduceTransparency);
  const theme = useMemo(() => ({
    ...PALETTES[themeMode], liteGlass,
    ...(liteGlass ? { glass: PALETTES[themeMode].panel } : {}),
  }), [themeMode,liteGlass]);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (active) setReduceTransparency(value);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged',setReduceTransparency);
    return () => { active = false; sub.remove(); };
  }, []);
  const w = tr(lang);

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

  // Check Europe/Zurich month rollover on foreground resume and periodically (mirrors PWA).
  const checkMonthRollover = useCallback(async () => {
    if (!store || rolloverBusyRef.current || mutationRef.current) return;
    const { currentMonth, shouldRollover } = needsMonthRollover(
      store.observedMonth,
    );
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

  // Android system back button follows PWA navigation stack.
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
    const base = snapshot(
      activeProfile,
      month,
      period.schedule,
      period.categories,
    );
    return dashboard(base, period.rows, mode);
  }, [activeProfile, period, month, mode]);

  const runMutation = useCallback(
    async (work, toastMessage = '') => {
      if (!store || mutationRef.current || rolloverBusyRef.current) return false;
      mutationRef.current = true;
      setBusy(true);
      try {
        await work(store);
        const latestMonth = zurichDate().slice(0, 7);
        if (latestMonth !== month) setMonth(latestMonth);
        await reloadPeriod(store, store.state, latestMonth);
        setStorageError('');
        Haptics.selectionAsync().catch(() => {});
        if (toastMessage) showToast(toastMessage);
        return true;
      } catch {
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
      setHoldDialog({
        message,
        actionLabel,
        onConfirmed: () => {
          setHoldDialog(null);
          if (!store || store.state.activeProfileId !== expectedProfileId) {
            return;
          }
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

  async function handleUpdateProfile(patch) {
    return runMutation(async (dbStore) => {
      const next = dbStore.state;
      if (next.activeProfileId !== activeProfile.id) throw new Error('Profile changed');
      const idx = next.profiles.findIndex(p => p.id === activeProfile.id);
      if (idx < 0) throw new Error('Profile unavailable');
      next.profiles[idx] = { ...next.profiles[idx], ...patch };
      await dbStore.save(next);
    }, w.toast.saved);
  }

  function handleDeleteProfile(profileId) {
    requestHoldConfirm(w.hold.confirmDeleteProfile, () => {
      runMutation(async (dbStore) => {
        const { nextState, removed } = removeProfileFromState(
          dbStore.state,
          profileId,
        );
        if (!removed) return;
        await dbStore.removeProfile(profileId, nextState);
      }, w.toast.profileDeleted);
    });
  }

  async function handleSavePayroll(payroll) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      const idx = next.profiles.findIndex(
        (p) => p.id === next.activeProfileId,
      );
      if (idx >= 0) next.profiles[idx] = { ...next.profiles[idx], payroll };
      await dbStore.save(next);
    }, w.toast.saved);
  }

  async function handleSelectProfile(profileId) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.activeProfileId = profileId;
      await dbStore.save(next);
    });
  }

  async function handleToggleLang() {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.lang = next.lang === 'ru' ? 'de' : 'ru';
      await dbStore.save(next);
    });
  }

  function handleSaveAppearance(key, value) {
    return runMutation(async db => {
      const next = db.state;
      next.nativeUi = { ...next.nativeUi, [key]:value };
      if (key === 'appearance' && value !== 'system') next.theme = value;
      await db.save(next);
    });
  }

  function handleToggleTheme() {
    return handleSaveAppearance('appearance',themeMode === 'dark' ? 'light' : 'dark');
  }

  function handleReset() {
    requestHoldConfirm(I18N[lang].confirmReset, async () => {
      const reset = newState();
      reset.lang = lang;
      reset.profiles = [newProfile(reset.activeProfileId, lang)];
      const done = await runMutation(db => db.replace(reset,{ expenses:[],categories:[] },[]));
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
        <Text style={{ color: PALETTES.light.danger, padding: 20 }}>
          {loadError}
        </Text>
      </View>
    );
  }

  if (!appState || !activeProfile) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  const showOnboarding = !appState.onboarded || creatingProfile;
  const activeTab = resolveActiveTab(route);

  function renderReadUnavailable() {
    return (
      <GlassCard theme={theme}>
        <Text style={[styles.unavailableText, { color: theme.amber }]}>
          {w.errors.readError}
        </Text>
      </GlassCard>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            borderBottomColor: theme.line,
            backgroundColor: theme.bg,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={[styles.logoBadge, { backgroundColor: theme.accent }]}>
            <Text style={[styles.logoText, { color: theme.onAccent }]}>SB</Text>
          </View>
          <View style={styles.brandTextCol}>
            <Text
              style={[styles.brand, { color: theme.ink }]}
              numberOfLines={1}
            >
              {w.appTitle}
            </Text>
            <Text
              style={[styles.sub, { color: theme.muted }]}
              numberOfLines={1}
            >
              {w.subtitle}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {!showOnboarding ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={w.header.switchProfile}
              onPress={() => setProfilePickerOpen(true)}
              style={[
                styles.profileBtn,
                {
                  backgroundColor: theme.panel,
                  borderColor: theme.line,
                },
              ]}
            >
              <Text
                style={[styles.profileBtnText, { color: theme.ink }]}
                numberOfLines={1}
              >
                {activeProfile.name}
              </Text>
              <Text style={[styles.profileCaret, { color: theme.muted }]}>
                ▾
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={w.header.toggleLang}
            onPress={handleToggleLang}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.soft, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.iconBtnText, { color: theme.ink }]}>
              {lang === 'de' ? 'RU' : 'DE'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={w.header.toggleTheme}
            onPress={handleToggleTheme}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.soft, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.themeIconText, { color: theme.ink }]}>◐</Text>
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scroll}
          scrollEventThrottle={16}
          onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 96 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <StorageErrorBanner
            message={storageError}
            theme={theme}
            lang={lang}
            onRetry={
              store
                ? () => reloadPeriod(store, store.state, month)
                : undefined
            }
            onDismiss={() => setStorageError('')}
          />

          {showOnboarding ? (
            <OnboardingFlow
              theme={theme}
              lang={lang}
              initialProfile={
                creatingProfile
                  ? newProfile(`draft-${Date.now()}`, lang)
                  : activeProfile
              }
              busy={busy}
              onComplete={handleFinishOnboarding}
              onCancel={
                creatingProfile ? () => setCreatingProfile(false) : undefined
              }
            />
          ) : route === 'home' ? (
            <HomeScreen key={activeProfile.id} theme={theme} lang={lang}
              month={selectedHome?.profileId === activeProfile.id ? selectedHome.month : month}
              current={month} profile={activeProfile} period={period} store={store} history={appState.history}
              setMonth={target => setSelectedHome({ profileId: activeProfile.id, month: target })}
              mode={mode} onModeChange={setMode} busy={busy}
              openJournal={target => { setJournalTarget({ ...target, profileId: activeProfile.id }); setRoute('expenses'); }}
              openBudget={target => { setBudgetTarget({ month: target, profileId: activeProfile.id }); setRoute('budget'); }}
              openSettings={() => { setHomeLayoutOpen(true); setRoute('settings'); }}
              saveModel={model => handleUpdateProfile({ model })} />
          ) : route === 'budget' ? (
            report ? (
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
                recurring={period.recurring}
                runMutation={runMutation}
                requestHold={requestHoldConfirm}
                scroll={scroll}
                offset={offset}
              />
            ) : (
              renderReadUnavailable()
            )
          ) : route === 'expenses' ? (
            <ExpensesScreen key={activeProfile.id + month} theme={theme} lang={lang}
              profile={activeProfile} store={store} current={month} revision={period}
              busy={busy} runMutation={runMutation} requestHold={requestHoldConfirm}
              composerRequest={expenseComposerRequest}
              target={journalTarget?.profileId === activeProfile.id ? journalTarget : null} />
          ) : route === 'more' ? (
            <MoreScreen
              theme={theme}
              lang={lang}
              onNavigate={(nextRoute) => {
                setRoute(nextRoute);
                Haptics.selectionAsync().catch(() => {});
              }}
            />
          ) : route === 'history' ? (
            <View style={styles.subscreenStack}>
              <MoreSubscreenHeader theme={theme} lang={lang} title={w.moreHub.historyTitle} onBack={() => setRoute('more')} />
              <HistoryScreen key={activeProfile.id} theme={theme} lang={lang} profile={activeProfile}
                history={appState.history} current={month} store={store} revision={period} busy={busy}
                runMutation={runMutation} requestHold={requestHoldConfirm} />
            </View>
          ) : route === 'goals' ? (
            <View style={styles.subscreenStack}>
              <MoreSubscreenHeader theme={theme} lang={lang} title={w.moreHub.goalsTitle} onBack={() => setRoute('more')} />
              <GoalsScreen key={activeProfile.id} theme={theme} lang={lang} profile={activeProfile}
                current={month} period={period} busy={busy} save={goal => handleUpdateProfile({ goal })} />
            </View>
          ) : (
            <View style={styles.subscreenStack}>
              <MoreSubscreenHeader
                theme={theme}
                lang={lang}
                title={w.tabs.settings}
                onBack={() => setRoute('more')}
              />
              <SettingsScreen
                theme={theme}
                lang={lang}
                appearance={appearance} glass={glass} swipe={swipe}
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
                onSaveAppearance={handleSaveAppearance} onReset={handleReset}
                onImportBackup={handleImportBackup}
              />
              <GlassCard theme={theme}>
                <Pressable onPress={() => setHomeLayoutOpen(value => !value)} accessibilityRole="button"
                  accessibilityState={{ expanded: homeLayoutOpen }}>
                  <Text style={{ color: theme.ink, fontWeight: '700', paddingVertical: 12 }}>
                    {lang === 'ru' ? 'Вид и порядок блоков Home' : 'Ansicht & Layout'}
                  </Text>
                </Pressable>
                {homeLayoutOpen && <HomeLayoutSettings theme={theme} lang={lang} profile={activeProfile}
                  busy={busy} save={dashboard => handleUpdateProfile({ dashboard })} />}
              </GlassCard>
              <CategorySettings key={activeProfile.id} theme={theme} lang={lang}
                profile={activeProfile} categories={period?.categories} busy={busy}
                runMutation={runMutation} requestHold={requestHoldConfirm} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {!showOnboarding && route === 'expenses' && (
        <Pressable accessibilityRole="button" accessibilityLabel={lang === 'ru' ? 'Добавить операцию' : 'Buchung hinzufügen'}
          disabled={busy} onPress={() => setExpenseComposerRequest(value => value + 1)}
          style={[styles.expenseFab, { bottom: insets.bottom + 84, backgroundColor: theme.accent }]}>
          <Text style={{ fontSize: 28, color: theme.onAccent }}>＋</Text>
        </Pressable>
      )}

      <ToastBanner
        message={toast}
        theme={theme}
        bottomOffset={
          showOnboarding ? Math.max(insets.bottom, 16) + 12 : Math.max(insets.bottom, 10) + 68
        }
      />

      {!showOnboarding ? (
        <View
          style={[
            styles.dockHost,
            { paddingBottom: Math.max(insets.bottom, 10) },
          ]}
        >
          <View
            style={[
              styles.dock,
              {
                borderColor: theme.glassBorder,
                backgroundColor: theme.glass,
                shadowColor: theme.shadowColor,
              },
            ]}
          >
            {!theme.liteGlass && <BlurView
              intensity={Platform.OS === 'ios' ? 40 : 20}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />}
            {MAIN_TABS.map((id) => {
              const active = id === activeTab;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    if (id !== activeTab) {
                      if (id === 'expenses') setJournalTarget(null);
                      if (id === 'budget') setBudgetTarget(null);
                    }
                    setRoute(id);
                    Haptics.selectionAsync().catch(() => {});
                  }}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: theme.accent },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: active ? theme.onAccent : theme.ink },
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
    </View>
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
  expenseFab: {
    position: 'absolute', right: 18, width: 52, height: 52, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center',
  },
  root: { flex: 1 },
  flex1: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: { fontSize: 13, fontWeight: '800' },
  brandTextCol: { flexShrink: 1, minWidth: 0 },
  brand: { fontSize: 15, fontWeight: '700', letterSpacing: -0.3 },
  sub: { fontSize: 10, marginTop: 1 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 112,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  profileBtnText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  profileCaret: { fontSize: 11 },
  iconBtn: {
    minWidth: 38,
    minHeight: 38,
    paddingHorizontal: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnText: { fontSize: 12, fontWeight: '700' },
  themeIconText: { fontSize: 16, fontWeight: '600' },
  scrollContent: { padding: 16 },
  subscreenStack: { gap: 10 },
  unavailableText: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  dockHost: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
  },
  dock: {
    flexDirection: 'row',
    borderRadius: RADIUS.card,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 5,
    gap: 4,
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  tabText: { fontSize: 12, fontWeight: '700' },
});
