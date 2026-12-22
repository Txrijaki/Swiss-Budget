import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import {
  dashboard,
  newProfile,
  profileNumber,
  safeNum,
  snapshot,
  zurichDate,
} from './src/core';
import { GlassCard } from './src/components/GlassCard';
import { tr } from './src/i18n';
import { BudgetScreen } from './src/screens/BudgetScreen';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { openSqliteStore } from './src/storage';
import { PALETTES, RADIUS, TABULAR } from './src/theme';

const TABS = ['home', 'budget', 'expenses', 'settings'];

function SwissBudgetShell() {
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const [store, setStore] = useState(null);
  const [appState, setAppState] = useState(null);
  const [period, setPeriod] = useState(null);
  const [tab, setTab] = useState('home');
  const [mode, setMode] = useState('actual');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  // First-run profile onboarding inputs
  const [setupName, setSetupName] = useState('');
  const [setupGross, setSetupGross] = useState('5000');

  const month = zurichDate().slice(0, 7);

  const reloadPeriod = useCallback(
    async (activeStore, nextState) => {
      const profileId = nextState.activeProfileId;
      const data = await activeStore.readPeriod(profileId, month);
      setAppState(nextState);
      setPeriod(data);
    },
    [month],
  );

  useEffect(() => {
    let mounted = true;
    openSqliteStore()
      .then(async (dbStore) => {
        if (!mounted) return;
        setStore(dbStore);
        await reloadPeriod(dbStore, dbStore.state);
      })
      .catch((error) => {
        if (mounted) setLoadError(String(error?.message || error));
      });
    return () => {
      mounted = false;
    };
  }, [reloadPeriod]);

  // Android system back gesture returns to Home before exiting.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab]);

  const lang = appState?.lang === 'ru' ? 'ru' : 'de';
  const themeMode =
    appState?.theme === 'dark' || appState?.theme === 'light'
      ? appState.theme
      : systemScheme === 'dark'
        ? 'dark'
        : 'light';
  const theme = PALETTES[themeMode];
  const w = tr(lang);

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
    async (work) => {
      if (!store) return;
      setBusy(true);
      try {
        await work(store);
        await reloadPeriod(store, store.state);
        Haptics.selectionAsync().catch(() => {});
      } finally {
        setBusy(false);
      }
    },
    [store, reloadPeriod],
  );

  async function handleFinishSetup() {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      const profile = next.profiles[0];
      profile.name = setupName.trim() || profile.name;
      profile.gross = profileNumber('gross', safeNum(setupGross.replace(',', '.')));
      next.onboarded = true;
      await dbStore.save(next);
    });
  }

  async function handleAddExpense({ amount, categoryId, note }) {
    const today = zurichDate();
    const nowIso = new Date().toISOString();
    await runMutation(async (dbStore) => {
      await dbStore.saveExpense({
        id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        profileId: activeProfile.id,
        name: '',
        categoryId,
        amount,
        note,
        type: 'regular',
        date: today,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });
  }

  async function handleDeleteExpense(id) {
    await runMutation((dbStore) => dbStore.removeExpense(activeProfile.id, id));
  }

  async function handlePayLine(scheduleId) {
    const today = zurichDate();
    await runMutation((dbStore) =>
      dbStore.confirmPayment(activeProfile.id, month, scheduleId, today),
    );
  }

  async function handleUndoPayment(id) {
    await runMutation((dbStore) => dbStore.undoPayment(activeProfile.id, id));
  }

  async function handleSelectProfile(profileId) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.activeProfileId = profileId;
      await dbStore.save(next);
    });
  }

  async function handleCreateProfile(name, gross) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      const created = newProfile(`profile-${Date.now().toString(36)}`, next.lang);
      created.name = name;
      created.gross = profileNumber('gross', gross);
      next.profiles.push(created);
      next.activeProfileId = created.id;
      next.onboarded = true;
      await dbStore.save(next);
    });
  }

  async function handleUpdateGross(gross) {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      const target = next.profiles.find((p) => p.id === next.activeProfileId);
      if (target) target.gross = profileNumber('gross', gross);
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

  async function handleToggleTheme() {
    await runMutation(async (dbStore) => {
      const next = dbStore.state;
      next.theme = themeMode === 'dark' ? 'light' : 'dark';
      await dbStore.save(next);
    });
  }

  async function handleImportBackup(parsed) {
    await runMutation(async (dbStore) => {
      await dbStore.importJsonBackup(parsed);
    });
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

  if (!appState || !activeProfile || !report) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 10,
            borderBottomColor: theme.line,
            backgroundColor: theme.bg,
          },
        ]}
      >
        <View>
          <Text style={[styles.brand, { color: theme.ink }]}>{w.appTitle}</Text>
          <Text style={[styles.sub, { color: theme.muted }]}>{w.subtitle}</Text>
        </View>
        <Pressable
          onPress={handleToggleLang}
          style={[styles.langBtn, { backgroundColor: theme.soft }]}
        >
          <Text style={[styles.langBtnText, { color: theme.ink }]}>
            {lang === 'de' ? 'RU' : 'DE'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 96 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {!appState.onboarded ? (
            <GlassCard theme={theme}>
              <Text style={[styles.onboardTitle, { color: theme.ink }]}>
                {w.welcomeTitle}
              </Text>
              <Text style={[styles.onboardHint, { color: theme.muted }]}>
                {w.welcomeHint}
              </Text>
              <Text style={[styles.label, { color: theme.muted }]}>
                {w.profileName}
              </Text>
              <TextInput
                value={setupName}
                onChangeText={setSetupName}
                placeholder={activeProfile.name}
                placeholderTextColor={theme.muted}
                style={[
                  styles.input,
                  {
                    color: theme.ink,
                    backgroundColor: theme.panel,
                    borderColor: theme.line,
                  },
                ]}
              />
              <Text style={[styles.label, { color: theme.muted }]}>
                {w.monthlyGross}
              </Text>
              <TextInput
                value={setupGross}
                onChangeText={setSetupGross}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  TABULAR,
                  {
                    color: theme.ink,
                    backgroundColor: theme.panel,
                    borderColor: theme.line,
                  },
                ]}
              />
              <Pressable
                disabled={busy}
                onPress={handleFinishSetup}
                style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.primaryBtnText, { color: theme.onAccent }]}>
                  {w.startApp}
                </Text>
              </Pressable>
            </GlassCard>
          ) : tab === 'home' ? (
            <HomeScreen
              theme={theme}
              lang={lang}
              month={month}
              profile={activeProfile}
              mode={mode}
              onModeChange={setMode}
              report={report}
            />
          ) : tab === 'budget' ? (
            <BudgetScreen
              theme={theme}
              lang={lang}
              report={report}
              busy={busy}
              onPayLine={handlePayLine}
              onUndoPayment={handleUndoPayment}
            />
          ) : tab === 'expenses' ? (
            <ExpensesScreen
              theme={theme}
              lang={lang}
              rows={period.rows}
              known={period.known}
              busy={busy}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
              onUndoPayment={handleUndoPayment}
            />
          ) : (
            <SettingsScreen
              theme={theme}
              lang={lang}
              themeMode={themeMode}
              profiles={appState.profiles}
              activeProfile={activeProfile}
              busy={busy}
              onSelectProfile={handleSelectProfile}
              onCreateProfile={handleCreateProfile}
              onUpdateGross={handleUpdateGross}
              onToggleLang={handleToggleLang}
              onToggleTheme={handleToggleTheme}
              onImportBackup={handleImportBackup}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {appState.onboarded ? (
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
            <BlurView
              intensity={Platform.OS === 'ios' ? 40 : 20}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />
            {TABS.map((id) => {
              const active = id === tab;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setTab(id);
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
  root: { flex: 1 },
  flex1: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  sub: { fontSize: 12, marginTop: 2 },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  langBtnText: { fontSize: 12, fontWeight: '700' },
  scrollContent: { padding: 16 },
  onboardTitle: { fontSize: 20, fontWeight: '700', marginBottom: 6 },
  onboardHint: { fontSize: 13, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  primaryBtn: {
    marginTop: 16,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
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
