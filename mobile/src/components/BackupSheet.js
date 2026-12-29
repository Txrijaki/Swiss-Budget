import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatBackupError } from '../backup-helpers.mjs';
import { pickBackupJsonFile } from '../backup-io';
import { haptics } from '../haptics';
import { formatIsoDateZurich, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';
import {
  BottomSheet,
  CollapsibleSection,
  PillButton,
  RadioList,
} from './DesignSystem';
import { GlassCard } from './GlassCard';
import { AppIcon, CategoryBadge } from './Icons';

function BackupErrorCard({ error, theme, lang }) {
  const [showCode, setShowCode] = useState(false);
  if (!error) return null;
  const formatted = formatBackupError(error, lang);
  const b = tr(lang).backup;

  return (
    <View
      style={[
        styles.errorCard,
        {
          backgroundColor: theme.dangerSoft,
          borderColor: theme.danger + '40',
        },
      ]}
    >
      <View style={styles.errorHeader}>
        <AppIcon name="alert" size={18} color={theme.danger} />
        <Text style={[styles.errorMessage, { color: theme.danger }]}>
          {formatted.message}
        </Text>
      </View>
      {formatted.code ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => {
            haptics.selection();
            setShowCode((prev) => !prev);
          }}
          style={styles.codeToggle}
        >
          <Text style={[styles.codeToggleText, { color: theme.muted }]}>
            {b.techDetails} {showCode ? '▴' : '▾'}
          </Text>
        </Pressable>
      ) : null}
      {showCode ? (
        <Text style={[styles.codeText, { color: theme.ink }]}>
          {formatted.code}
          {formatted.detail ? ` · ${formatted.detail}` : ''}
        </Text>
      ) : null}
    </View>
  );
}

function formatIsoDate(iso, lang) {
  return formatIsoDateZurich(iso, lang);
}

export function BackupExportSheet({
  visible,
  theme,
  lang,
  activeProfile,
  profileCount,
  busy,
  onExportProfile,
  onExportFull,
  onClose,
}) {
  const b = tr(lang).backup;
  const w = tr(lang);
  const [working, setWorking] = useState(null); // 'profile' | 'full' | null
  const [status, setStatus] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!visible) {
      setWorking(null);
      setStatus('');
      setError(null);
    }
  }, [visible]);

  async function runExport(kind) {
    if (working || busy) return;
    setWorking(kind);
    setStatus('');
    setError(null);
    try {
      const result = kind === 'profile'
        ? await onExportProfile()
        : await onExportFull();
      if (result?.ok) {
        haptics.success();
        setStatus(b.exportOpened);
      } else if (result?.error) {
        haptics.error();
        setError(result.error);
      }
    } catch (err) {
      haptics.error();
      setError(err);
    } finally {
      setWorking(null);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={b.exportTitle}
      subtitle={b.exportSubtitle}
      onClose={onClose}
      closeLabel={w.close}
    >
      <View style={styles.stack}>
        <GlassCard theme={theme}>
          <View style={styles.cardRow}>
            <CategoryBadge iconName="user" color="#2d68b8" theme={theme} size={38} />
            <View style={styles.cardInfo}>
              <Text style={[styles.cardTitle, { color: theme.ink }]}>
                {b.exportProfileTitle}
              </Text>
              <Text style={[styles.cardSub, { color: theme.muted }]}>
                {activeProfile?.name} · {activeProfile?.canton}
              </Text>
              <Text style={[styles.cardHint, { color: theme.muted }]}>
                {b.exportProfileDesc}
              </Text>
            </View>
          </View>
          <PillButton
            theme={theme}
            variant="primary"
            icon="share"
            loading={working === 'profile'}
            disabled={busy || Boolean(working)}
            label={working === 'profile' ? b.exportPreparing : b.exportAction}
            onPress={() => runExport('profile')}
            style={{ marginTop: 12 }}
          />
        </GlassCard>

        <GlassCard theme={theme}>
          <View style={styles.cardRow}>
            <CategoryBadge iconName="download" color="#126b50" theme={theme} size={38} />
            <View style={styles.cardInfo}>
              <Text style={[styles.cardTitle, { color: theme.ink }]}>
                {b.exportFullTitle}
              </Text>
              <Text style={[styles.cardSub, { color: theme.muted }]}>
                {b.countsProfiles}: {profileCount}
              </Text>
              <Text style={[styles.cardHint, { color: theme.muted }]}>
                {b.exportFullDesc}
              </Text>
            </View>
          </View>
          <PillButton
            theme={theme}
            variant="tinted"
            icon="share"
            loading={working === 'full'}
            disabled={busy || Boolean(working)}
            label={working === 'full' ? b.exportPreparing : b.exportAction}
            onPress={() => runExport('full')}
            style={{ marginTop: 12 }}
          />
        </GlassCard>

        {status ? (
          <View style={[styles.okCard, { backgroundColor: theme.positiveSoft }]}>
            <AppIcon name="check" size={16} color={theme.positive} />
            <Text style={[styles.okText, { color: theme.positive }]}>{status}</Text>
          </View>
        ) : null}

        <BackupErrorCard error={error} theme={theme} lang={lang} />
      </View>
    </BottomSheet>
  );
}

export function BackupImportSheet({
  visible,
  theme,
  lang,
  existingProfiles = [],
  activeProfileId,
  busy,
  allowFullRestore = true,
  onInspectBackup,
  onImportFull,
  onImportProfile,
  onRequestHoldConfirm,
  onClose,
}) {
  const b = tr(lang).backup;
  const w = tr(lang);

  const [picking, setPicking] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState('');
  const [inspected, setInspected] = useState(null);
  const [error, setError] = useState(null);
  const [executing, setExecuting] = useState(false);

  const [importMode, setImportMode] = useState('full'); // 'full' | 'profile'
  const [sourceProfileId, setSourceProfileId] = useState(null);
  const [strategy, setStrategy] = useState('as-new'); // 'as-new' | 'replace'
  const [targetProfileId, setTargetProfileId] = useState(activeProfileId ?? null);

  useEffect(() => {
    if (!visible) {
      setPicking(false);
      setRawJson('');
      setFileName('');
      setInspected(null);
      setError(null);
      setExecuting(false);
      setImportMode('full');
      setSourceProfileId(null);
      setStrategy('as-new');
      setTargetProfileId(activeProfileId ?? existingProfiles[0]?.id ?? null);
    }
  }, [visible, activeProfileId]);

  function applyInspection(nextInspected, pickedName = '') {
    setInspected(nextInspected);
    setFileName(pickedName);
    setError(null);
    const firstProfile = nextInspected.profiles[0]?.id ?? null;
    setSourceProfileId(firstProfile);
    if (nextInspected.kind === 'profile' || !allowFullRestore) {
      setImportMode('profile');
    } else {
      setImportMode('full');
    }
    setStrategy('as-new');
    const matchingConflict = nextInspected.conflicts?.idConflicts?.[0]?.existingId;
    setTargetProfileId(matchingConflict ?? activeProfileId ?? existingProfiles[0]?.id ?? null);
    haptics.selection();
  }

  async function handlePickFile() {
    if (picking || executing || busy) return;
    setPicking(true);
    setError(null);
    try {
      const picked = await pickBackupJsonFile();
      if (picked.canceled) return;
      const res = await onInspectBackup(picked.text);
      if (res?.ok && res.inspected) {
        applyInspection(res.inspected, picked.name);
      } else {
        haptics.error();
        setError(res?.error ?? { code: 'INVALID_STRUCTURE' });
      }
    } catch (err) {
      haptics.error();
      setError(err);
    } finally {
      setPicking(false);
    }
  }

  async function handleCheckPasted() {
    if (picking || executing || busy) return;
    setPicking(true);
    setError(null);
    try {
      const res = await onInspectBackup(rawJson);
      if (res?.ok && res.inspected) {
        applyInspection(res.inspected, '');
      } else {
        haptics.error();
        setError(res?.error ?? { code: 'INVALID_JSON' });
      }
    } catch (err) {
      haptics.error();
      setError(err);
    } finally {
      setPicking(false);
    }
  }

  async function runFullImport() {
    setExecuting(true);
    setError(null);
    try {
      const res = await onImportFull(inspected);
      if (res?.ok) {
        onClose();
      } else {
        haptics.error();
        setError(res?.error ?? { code: 'UNKNOWN' });
      }
    } catch (err) {
      haptics.error();
      setError(err);
    } finally {
      setExecuting(false);
    }
  }

  async function runProfileImport() {
    setExecuting(true);
    setError(null);
    try {
      const res = await onImportProfile(inspected, {
        sourceProfileId,
        strategy,
        targetProfileId: strategy === 'replace' ? targetProfileId : null,
      });
      if (res?.ok) {
        onClose();
      } else {
        haptics.error();
        setError(res?.error ?? { code: 'UNKNOWN' });
      }
    } catch (err) {
      haptics.error();
      setError(err);
    } finally {
      setExecuting(false);
    }
  }

  function handleConfirmAction() {
    if (!inspected || executing || busy) return;
    if (importMode === 'full' && inspected.kind === 'full') {
      if (onRequestHoldConfirm) {
        onClose();
        onRequestHoldConfirm(b.confirmFullRestore, () => {
          onImportFull(inspected, { surfaceError: true });
        }, b.restoreButton);
      } else {
        runFullImport();
      }
      return;
    }
    if (strategy === 'replace' && targetProfileId) {
      if (onRequestHoldConfirm) {
        onClose();
        onRequestHoldConfirm(b.confirmReplaceProfile, () => {
          onImportProfile(inspected, {
            sourceProfileId,
            strategy: 'replace',
            targetProfileId,
            surfaceError: true,
          });
        }, b.replaceButton);
      } else {
        runProfileImport();
      }
      return;
    }
    runProfileImport();
  }

  const modeOptions = useMemo(
    () => [
      ['full', b.modeFullRestore, b.modeFullRestoreDesc],
      ['profile', b.modeSingleProfile, b.modeSingleProfileDesc],
    ],
    [b],
  );

  const sourceProfileOptions = useMemo(
    () =>
      (inspected?.profiles ?? []).map((p) => [
        p.id,
        p.name,
        `${p.canton} · ${p.counts.operations + p.counts.payments} ${b.countsOperations.toLowerCase()}`,
      ]),
    [inspected, b.countsOperations],
  );

  const strategyOptions = useMemo(() => {
    const opts = [['as-new', b.strategyAsNew, b.strategyAsNewDesc]];
    if (existingProfiles.length > 0) {
      opts.push(['replace', b.strategyReplace, b.strategyReplaceDesc]);
    }
    return opts;
  }, [b, existingProfiles.length]);

  const targetProfileOptions = useMemo(
    () =>
      existingProfiles.map((p) => [
        p.id,
        p.name,
        `${p.canton}${p.id === activeProfileId ? ` · ${w.active}` : ''}`,
      ]),
    [existingProfiles, activeProfileId, w.active],
  );

  const activeCounts = useMemo(() => {
    if (!inspected) return null;
    if (importMode === 'profile' && sourceProfileId) {
      const found = inspected.profiles.find((p) => p.id === sourceProfileId);
      if (found) return { profiles: 1, ...found.counts };
    }
    return inspected.totals;
  }, [inspected, importMode, sourceProfileId]);

  const isDestructive =
    (importMode === 'full' && inspected?.kind === 'full') ||
    (importMode === 'profile' && strategy === 'replace');

  const actionLabel = isDestructive
    ? (importMode === 'full' ? b.restoreButton : b.replaceButton)
    : b.importButton;

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={inspected ? b.previewTitle : b.importTitle}
      subtitle={inspected ? (fileName || b.formatFull) : b.importSubtitle}
      onClose={onClose}
      closeLabel={w.common.cancel}
      footer={
        inspected ? (
          <>
            <PillButton
              theme={theme}
              variant="secondary"
              disabled={executing || busy}
              label={b.chooseAnother}
              onPress={() => {
                setInspected(null);
                setError(null);
              }}
              style={{ flex: 1 }}
            />
            <PillButton
              theme={theme}
              variant={isDestructive ? 'danger' : 'primary'}
              loading={executing}
              disabled={busy || executing || (importMode === 'profile' && strategy === 'replace' && !targetProfileId)}
              label={actionLabel}
              onPress={handleConfirmAction}
              style={{ flex: 1.25 }}
            />
          </>
        ) : undefined
      }
    >
      {!inspected ? (
        <View style={styles.stack}>
          <GlassCard theme={theme}>
            <View style={styles.cardRow}>
              <CategoryBadge iconName="upload" color="#126b50" theme={theme} size={38} />
              <View style={styles.cardInfo}>
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  {b.pickFile}
                </Text>
                <Text style={[styles.cardHint, { color: theme.muted }]}>
                  {b.importSubtitle}
                </Text>
              </View>
            </View>
            <PillButton
              theme={theme}
              variant="primary"
              icon="upload"
              loading={picking}
              disabled={busy || picking}
              label={picking ? b.checking : b.pickFile}
              onPress={handlePickFile}
              style={{ marginTop: 12 }}
            />
          </GlassCard>

          <GlassCard theme={theme}>
            <CollapsibleSection
              theme={theme}
              title={b.pasteFallback}
              subtitle="JSON"
              icon="edit"
            >
              <Text style={[styles.cardHint, { color: theme.muted }]}>{b.pasteHint}</Text>
              <TextInput
                value={rawJson}
                onChangeText={(text) => {
                  setRawJson(text);
                  if (error) setError(null);
                }}
                placeholder={w.backupPlaceholder}
                placeholderTextColor={theme.muted}
                autoCorrect={false}
                autoCapitalize="none"
                spellCheck={false}
                smartQuotesType="no"
                smartDashesType="no"
                multiline
                numberOfLines={6}
                style={[
                  styles.multiline,
                  { color: theme.ink, backgroundColor: theme.soft },
                ]}
              />
              <PillButton
                theme={theme}
                variant="secondary"
                loading={picking}
                disabled={busy || picking || !rawJson.trim()}
                label={b.checkBackup}
                onPress={handleCheckPasted}
              />
            </CollapsibleSection>
          </GlassCard>

          <BackupErrorCard error={error} theme={theme} lang={lang} />
        </View>
      ) : (
        <View style={styles.stack}>
          {/* Format & metadata summary */}
          <GlassCard theme={theme}>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.badgeText, { color: theme.accent }]}>
                  {inspected.kind === 'profile' ? b.formatProfile : b.formatFull} · v{inspected.formatVersion}
                </Text>
              </View>
              {inspected.migratedFrom !== null ? (
                <View style={[styles.badge, { backgroundColor: theme.amberSoft ?? theme.soft }]}>
                  <Text style={[styles.badgeText, { color: theme.amber }]}>
                    {b.migratedBadge} {inspected.migratedFrom === 'legacy' ? b.legacyVersion : `v${inspected.migratedFrom}`}
                  </Text>
                </View>
              ) : null}
            </View>

            {inspected.exportedAt || inspected.sourceApp ? (
              <Text style={[styles.metaLine, { color: theme.muted }]}>
                {inspected.exportedAt ? `${b.exportedAtLabel}: ${formatIsoDate(inspected.exportedAt, lang)}` : ''}
                {inspected.exportedAt && inspected.sourceApp ? ' · ' : ''}
                {inspected.sourceApp
                  ? `${b.sourceLabel}: ${inspected.sourceApp === 'pwa' ? b.sourcePwa : b.sourceNative}`
                  : ''}
              </Text>
            ) : null}

            {activeCounts ? (
              <View style={styles.countGrid}>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.profiles}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsProfiles}</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.operations}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsOperations}</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.recurring}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsRecurring}</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.payments}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsPayments}</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.categories}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsCategories}</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.countVal, TABULAR, { color: theme.ink }]}>{activeCounts.snapshots}</Text>
                  <Text style={[styles.countLbl, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{b.countsSnapshots}</Text>
                </View>
              </View>
            ) : null}
          </GlassCard>

          {/* Conflict warning */}
          {inspected.conflicts?.hasConflicts ? (
            <View
              style={[
                styles.conflictCard,
                {
                  backgroundColor: theme.amber + '18',
                  borderColor: theme.amber + '50',
                },
              ]}
            >
              <View style={styles.errorHeader}>
                <AppIcon name="alert" size={18} color={theme.amber} />
                <Text style={[styles.conflictTitle, { color: theme.amber }]}>
                  {b.conflictTitle}
                </Text>
              </View>
              {inspected.conflicts.idConflicts.length > 0 ? (
                <Text style={[styles.conflictBody, { color: theme.ink }]}>
                  {b.conflictId}
                </Text>
              ) : null}
              {inspected.conflicts.nameConflicts.length > 0 ? (
                <Text style={[styles.conflictBody, { color: theme.ink }]}>
                  {b.conflictName}
                </Text>
              ) : null}
              <Text style={[styles.conflictHint, { color: theme.muted }]}>
                {b.conflictHint}
              </Text>
            </View>
          ) : null}

          {/* Mode picker for full backups */}
          {inspected.kind === 'full' && allowFullRestore ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.muted }]}>{b.modeLabel}</Text>
              <RadioList
                theme={theme}
                options={modeOptions}
                value={importMode}
                onChange={(next) => setImportMode(next)}
              />
            </View>
          ) : null}

          {/* Source profile picker when extracting from multi-profile full backup */}
          {importMode === 'profile' && inspected.profiles.length > 1 ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.muted }]}>{b.sourceProfileLabel}</Text>
              <RadioList
                theme={theme}
                options={sourceProfileOptions}
                value={sourceProfileId}
                onChange={(next) => setSourceProfileId(next)}
              />
            </View>
          ) : null}

          {/* Strategy picker for single profile import */}
          {importMode === 'profile' ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.muted }]}>{b.strategyLabel}</Text>
              <RadioList
                theme={theme}
                options={strategyOptions}
                value={strategy}
                onChange={(next) => setStrategy(next)}
              />
            </View>
          ) : null}

          {/* Target profile picker when replacing */}
          {importMode === 'profile' && strategy === 'replace' && existingProfiles.length > 0 ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.muted }]}>{b.targetProfileLabel}</Text>
              <RadioList
                theme={theme}
                options={targetProfileOptions}
                value={targetProfileId}
                onChange={(next) => setTargetProfileId(next)}
              />
            </View>
          ) : null}

          {executing ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={theme.accent} />
            </View>
          ) : null}

          <BackupErrorCard error={error} theme={theme} lang={lang} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', paddingHorizontal: 2 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardInfo: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 15.5, fontWeight: '700' },
  cardSub: { fontSize: 13, fontWeight: '600' },
  cardHint: { fontSize: 12.5, lineHeight: 17.5 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  metaLine: { fontSize: 12, marginTop: 8 },
  countGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  countBox: {
    width: '30.8%',
    flexGrow: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  countVal: { fontSize: 17, fontWeight: '700' },
  countLbl: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  conflictCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  conflictTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  conflictBody: { fontSize: 13, lineHeight: 18 },
  conflictHint: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  okCard: {
    borderRadius: RADIUS.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  okText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  errorCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  errorHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  errorMessage: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  codeToggle: { minHeight: TOUCH_MIN - 14, justifyContent: 'center', alignSelf: 'flex-start' },
  codeToggleText: { fontSize: 12, fontWeight: '600' },
  codeText: { fontSize: 12, fontFamily: 'Courier', lineHeight: 16 },
  multiline: {
    minHeight: 120,
    borderRadius: RADIUS.md,
    padding: 12,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  loadingRow: { alignItems: 'center', paddingVertical: 6 },
});
