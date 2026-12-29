import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { profileNumber } from '../core';
import { haptics } from '../haptics';
import { BackupExportSheet, BackupImportSheet } from '../components/BackupSheet';
import { CantonPicker } from '../components/CantonPicker';
import { SettingsInfo } from '../components/SettingsInfo';
import {
  BottomSheet,
  CollapsibleSection,
  ListRow,
  PillButton,
  RadioList,
  SectionHeaderRow,
  SegmentedControl,
} from '../components/DesignSystem';
import { CategoryBadge } from '../components/Icons';
import { Field } from '../components/NativeForm';
import { convertSalary } from '../settings.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { GlassCard } from '../components/GlassCard';
import { tr } from '../i18n';
import { RADIUS, TOUCH_MIN } from '../theme';

const PERMITS = ['S', 'B', 'C', 'other'];
const MODELS = ['comfort', 'balanced', 'saver'];

function profileToForm(profile) {
  return {
    name: profile.name,
    age: String(profile.age),
    permit: profile.permit,
    taxTariff: profile.taxTariff,
    region: profile.region,
    family: profile.family,
    children: String(profile.children),
    church: profile.church,
    canton: profile.canton,
    municipality: profile.municipality,
    rent: String(profile.rent),
    health: String(profile.health),
    householdSize: String(profile.householdSize),
    serafeAnnual: String(profile.serafeAnnual),
    salaryMode: profile.salaryMode,
    gross: String(profile.gross),
    netInput: String(profile.netInput),
    payments: profile.payments,
    workHours: String(profile.workHours),
    socialRate: String(profile.socialRate),
    taxRate: String(profile.taxRate),
    nbuRate: String(profile.nbuRate),
    bvg: String(profile.bvg),
    otherDeduct: String(profile.otherDeduct),
    model: profile.model,
  };
}

function ProfileEditorSheet({
  theme,
  lang,
  activeProfile,
  canDelete,
  busy,
  onSave,
  onDelete,
  onOpenPayroll,
  onClose,
}) {
  const w = tr(lang);
  const pf = w.profile;
  const i = I18N[lang];
  const ru = lang === 'ru';
  const [form, setForm] = useState(() => profileToForm(activeProfile));
  const [savedNotice, setSavedNotice] = useState('');
  const payrollActive = Boolean(activeProfile.payroll?.enabled);

  const setField = (key, value) => {
    setSavedNotice('');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const num = (key, raw) => profileNumber(key, String(raw).replace(',', '.'));

  const permitOptions = useMemo(
    () => PERMITS.map((p) => [p, p === 'other' ? pf.permitOther : `Ausweis ${p}`]),
    [pf.permitOther],
  );
  const tariffOptions = useMemo(
    () => [['A0N', i.tariffA0N], ['A0Y', i.tariffA0Y], ['other', i.tariffOther]],
    [i.tariffA0N, i.tariffA0Y, i.tariffOther],
  );
  const familyOptions = useMemo(
    () => [['single', pf.single], ['married', pf.married], ['children', pf.childrenStatus]],
    [pf.single, pf.married, pf.childrenStatus],
  );
  const modelOptions = useMemo(
    () => MODELS.map((m) => [m, pf[m], pf[`${m}Desc`]]),
    [pf],
  );

  async function submit() {
    const saved = await onSave({
      name: form.name.trim() || activeProfile.name,
      age: Math.round(num('age', form.age)),
      permit: form.permit,
      taxTariff: form.taxTariff,
      region: form.region,
      family: form.family,
      children: Math.round(num('children', form.children)),
      church: form.church,
      canton: form.canton,
      municipality: form.municipality.trim() || activeProfile.municipality,
      rent: num('rent', form.rent),
      health: num('health', form.health),
      householdSize: Math.round(num('householdSize', form.householdSize)),
      serafeAnnual: num('serafeAnnual', form.serafeAnnual),
      salaryMode: form.salaryMode,
      gross: num('gross', form.gross),
      netInput: num('netInput', form.netInput),
      payments: form.payments,
      workHours: num('workHours', form.workHours),
      socialRate: num('socialRate', form.socialRate),
      taxRate: num('taxRate', form.taxRate),
      nbuRate: num('nbuRate', form.nbuRate),
      bvg: num('bvg', form.bvg),
      otherDeduct: num('otherDeduct', form.otherDeduct),
      model: form.model,
    });
    if (saved) {
      setSavedNotice(pf.saved);
      onClose();
    }
  }

  return (
    <BottomSheet
      visible
      theme={theme}
      title={pf.editDetails}
      subtitle={`${activeProfile.canton} · ${pf[activeProfile.model] ?? activeProfile.model}`}
      onClose={onClose}
      closeLabel={ru ? 'Отмена' : 'Abbrechen'}
      footer={
        <>
          <PillButton theme={theme} variant="secondary" label={ru ? 'Отмена' : 'Abbrechen'} disabled={busy} onPress={onClose} style={{ flex: 1 }} />
          <PillButton theme={theme} variant="primary" label={pf.saveProfile} disabled={busy} onPress={submit} style={{ flex: 1.4 }} />
        </>
      }
    >
      <Field theme={theme} label={pf.name} value={form.name} onChangeText={(v) => setField('name', v)} />
      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Field theme={theme} numeric label={pf.age} value={form.age} onChangeText={(v) => setField('age', v)} keyboardType="number-pad" />
        </View>
        <View style={styles.col}>
          <CantonPicker theme={theme} lang={lang} label={pf.canton} value={form.canton} onChange={(v) => setField('canton', v)} />
        </View>
      </View>
      <Field theme={theme} label={pf.municipality} value={form.municipality} onChangeText={(v) => setField('municipality', v)} />

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{ru ? 'Жильё и фиксированные расходы' : 'Wohnen & Fixkosten'}</Text>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Field theme={theme} numeric label={pf.rent} value={form.rent} onChangeText={(v) => setField('rent', v)} keyboardType="decimal-pad" />
          </View>
          <View style={styles.col}>
            <Field theme={theme} numeric label={pf.health} value={form.health} onChangeText={(v) => setField('health', v)} keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Field theme={theme} numeric label={pf.householdSize} value={form.householdSize} onChangeText={(v) => setField('householdSize', v)} keyboardType="number-pad" />
          </View>
          <View style={styles.col}>
            <Field theme={theme} numeric label={pf.serafeAnnual} value={form.serafeAnnual} onChangeText={(v) => setField('serafeAnnual', v)} keyboardType="decimal-pad" />
          </View>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{pf.model}</Text>
        <RadioList theme={theme} options={modelOptions} value={form.model} onChange={(v) => setField('model', v)} />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{pf.incomeSection}</Text>
        {payrollActive ? (
          <View style={[styles.infoPill, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.noteText, { color: theme.ink }]}>{pf.payrollActiveNotice}</Text>
            <PillButton
              theme={theme}
              compact
              variant="primary"
              label={ru ? 'Открыть' : 'Öffnen'}
              onPress={() => {
                onClose();
                onOpenPayroll?.();
              }}
            />
          </View>
        ) : (
          <View style={styles.stackTight}>
            <SegmentedControl
              theme={theme}
              compact
              options={[['gross', pf.gross], ['net', pf.net]]}
              value={form.salaryMode}
              onChange={(mode) => {
                setSavedNotice('');
                setForm((previous) => convertSalary(previous, mode));
              }}
            />
            <View style={styles.twoCol}>
              <View style={{ flex: 1.4, minWidth: 0 }}>
                <Field
                  theme={theme}
                  numeric
                  label={form.salaryMode === 'net' ? pf.netAmount : pf.grossAmount}
                  value={form.salaryMode === 'net' ? form.netInput : form.gross}
                  onChangeText={(v) => setField(form.salaryMode === 'net' ? 'netInput' : 'gross', v)}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted, marginBottom: 4 }]}>{pf.payments}</Text>
                <SegmentedControl
                  theme={theme}
                  compact
                  options={[[12, '12×'], [13, '13×']]}
                  value={form.payments}
                  onChange={(v) => setField('payments', v)}
                />
              </View>
            </View>
            <CollapsibleSection
              theme={theme}
              title={ru ? 'Ставки и удержания' : 'Abzüge & Sätze anpassen'}
              subtitle={`${form.socialRate}% · ${form.taxRate}%`}
              icon="sliders"
            >
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.workHours} value={form.workHours} onChangeText={(v) => setField('workHours', v)} keyboardType="decimal-pad" />
                </View>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.socialRate} value={form.socialRate} onChangeText={(v) => setField('socialRate', v)} keyboardType="decimal-pad" />
                </View>
              </View>
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.taxRate} value={form.taxRate} onChangeText={(v) => setField('taxRate', v)} keyboardType="decimal-pad" />
                </View>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.nbuRate} value={form.nbuRate} onChangeText={(v) => setField('nbuRate', v)} keyboardType="decimal-pad" />
                </View>
              </View>
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.bvg} value={form.bvg} onChangeText={(v) => setField('bvg', v)} keyboardType="decimal-pad" />
                </View>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.otherDeduct} value={form.otherDeduct} onChangeText={(v) => setField('otherDeduct', v)} keyboardType="decimal-pad" />
                </View>
              </View>
            </CollapsibleSection>
          </View>
        )}
      </View>

      <CollapsibleSection
        theme={theme}
        title={ru ? 'Статус и налоговые параметры' : 'Aufenthalt & Steuertarif'}
        subtitle={`Ausweis ${form.permit} · ${form.taxTariff}`}
        icon="taxes"
      >
        <Text style={[styles.label, { color: theme.muted }]}>{pf.permit}</Text>
        <RadioList theme={theme} options={permitOptions} value={form.permit} onChange={(v) => setField('permit', v)} />

        <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
        <RadioList theme={theme} options={tariffOptions} value={form.taxTariff} onChange={(v) => setField('taxTariff', v)} />

        <Text style={[styles.label, { color: theme.muted }]}>{pf.family}</Text>
        <RadioList theme={theme} options={familyOptions} value={form.family} onChange={(v) => setField('family', v)} />

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Field theme={theme} numeric label={pf.children} value={form.children} onChangeText={(v) => setField('children', v)} keyboardType="number-pad" />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.muted, marginBottom: 4 }]}>{pf.church}</Text>
            <SegmentedControl
              theme={theme}
              compact
              options={[['no', pf.no], ['yes', pf.yes]]}
              value={form.church}
              onChange={(v) => setField('church', v)}
            />
          </View>
        </View>
        <Text style={[styles.noteHint, { color: theme.muted }]}>{i.profileNote}</Text>
      </CollapsibleSection>

      {savedNotice ? (
        <Text style={[styles.statusText, { color: theme.positive }]}>{savedNotice}</Text>
      ) : null}

      {canDelete ? (
        <PillButton
          theme={theme}
          variant="danger"
          icon="trash"
          disabled={busy}
          label={pf.deleteProfile}
          onPress={() => {
            onClose();
            onDelete();
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

export function SettingsScreen({
  theme,
  lang,
  appearance,
  profiles,
  activeProfile,
  busy,
  recoveryInfo,
  onOpenProfileSwitcher,
  onOpenPayroll,
  onUpdateProfile,
  onDeleteProfile,
  onToggleLang,
  onSaveAppearance,
  onReset,
  onExportProfile,
  onExportFull,
  onInspectBackup,
  onImportFull,
  onImportProfile,
  onRestoreRecovery,
  onRequestHoldConfirm,
  homeLayoutContent,
  categoryContent,
}) {
  const w = tr(lang);
  const pf = w.profile;
  const b = w.backup;
  const i = I18N[lang];
  const ru = lang === 'ru';

  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [homeSheetOpen, setHomeSheetOpen] = useState(false);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);

  const payrollActive = Boolean(activeProfile.payroll?.enabled);
  const payrollYears = Object.keys(activeProfile.payroll?.years ?? {});
  const latestPayrollYear = payrollYears.sort().at(-1) ?? '2026';
  const initial = (activeProfile?.name || 'S').trim().slice(0, 1).toUpperCase();

  function handleConfirmDelete() {
    if (profiles.length <= 1) {
      haptics.warning();
      Alert.alert(pf.deleteProfile, pf.cannotDeleteLast);
      return;
    }
    onDeleteProfile(activeProfile.id);
  }

  const recoverySubtitle = recoveryInfo?.savedAt
    ? `${new Intl.DateTimeFormat(ru ? 'ru-CH' : 'de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(recoveryInfo.savedAt))} · ${b.countsProfiles}: ${recoveryInfo.profileCount}`
    : '';

  return (
    <View style={styles.stack}>
      {/* 1. Profile & Finances */}
      <View style={styles.groupBlock}>
        <SectionHeaderRow theme={theme} title={ru ? 'Профиль и финансы' : 'Profil & Finanzen'} />
        <GlassCard theme={theme} padded={false}>
          <ListRow
            theme={theme}
            hasIcon
            left={
              <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                <Text style={[styles.avatarText, { color: theme.onAccent }]}>{initial}</Text>
              </View>
            }
            title={activeProfile.name}
            subtitle={`${activeProfile.canton} · ${pf[activeProfile.model] ?? activeProfile.model}`}
            value={ru ? 'Сменить' : 'Wechseln'}
            valueColor={theme.accent}
            onPress={onOpenProfileSwitcher}
          />
          <ListRow
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName="user" color="#2d68b8" theme={theme} size={34} />}
            title={ru ? 'Личные данные и базовая модель' : 'Persönliche Angaben & Basismodell'}
            subtitle={pf.editDetails}
            onPress={() => setProfileSheetOpen(true)}
          />
          <ListRow
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName="taxes" color="#126b50" theme={theme} size={34} />}
            title={ru ? 'Швейцарская зарплата' : 'Schweizer Lohnrechnung'}
            subtitle={payrollActive ? `${latestPayrollYear} · ${activeProfile.canton}` : (ru ? 'Базовая модель' : 'Basismodell')}
            value={payrollActive ? (ru ? 'Активна' : 'Aktiv') : (ru ? 'Выкл.' : 'Aus')}
            valueColor={payrollActive ? theme.positive : theme.muted}
            onPress={onOpenPayroll}
            showDivider={false}
          />
        </GlassCard>
      </View>

      {/* 2. Appearance & App */}
      <View style={styles.groupBlock}>
        <SectionHeaderRow theme={theme} title={ru ? 'Оформление и приложение' : 'Darstellung & App'} />
        <GlassCard theme={theme} padded={false}>
          <View style={[styles.inlineRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }]}>
            <Text style={[styles.inlineLabel, { color: theme.ink }]}>{w.language}</Text>
            <View style={{ width: 116 }}>
              <SegmentedControl
                theme={theme}
                compact
                value={lang}
                options={[['de', 'DE'], ['ru', 'RU']]}
                onChange={(next) => { if (next !== lang) onToggleLang(); }}
              />
            </View>
          </View>

          <View style={[styles.stackedRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }]}>
            <Text style={[styles.inlineLabel, { color: theme.ink }]}>{w.theme}</Text>
            <SegmentedControl
              theme={theme}
              compact
              disabled={busy}
              value={appearance}
              options={[['light', w.light], ['dark', w.dark], ['system', ru ? 'Системная' : 'System']]}
              onChange={(v) => onSaveAppearance('appearance', v)}
            />
          </View>

          {homeLayoutContent ? (
            <ListRow
              theme={theme}
              hasIcon
              left={<CategoryBadge iconName="sliders" color="#5b67ca" theme={theme} size={34} />}
              title={ru ? 'Настроить главную' : 'Home anpassen'}
              onPress={() => setHomeSheetOpen(true)}
            />
          ) : null}

          {categoryContent ? (
            <ListRow
              theme={theme}
              hasIcon
              left={<CategoryBadge iconName="expenses" color="#b77213" theme={theme} size={34} />}
              title={ru ? 'Категории' : 'Kategorien'}
              onPress={() => setCatSheetOpen(true)}
              showDivider={false}
            />
          ) : null}
        </GlassCard>
      </View>

      {/* 3. Info & Data */}
      <View style={styles.groupBlock}>
        <SectionHeaderRow theme={theme} title={ru ? 'Информация и данные' : 'Information & Daten'} />
        <GlassCard theme={theme} padded={false}>
          <ListRow
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName="info" color="#2d68b8" theme={theme} size={34} />}
            title={ru ? 'Справка и источники' : 'Information & Quellen'}
            onPress={() => setInfoSheetOpen(true)}
          />
          <ListRow
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName="share" color="#2d68b8" theme={theme} size={34} />}
            title={b.exportTitle}
            subtitle={b.exportSubtitle}
            onPress={() => setExportSheetOpen(true)}
          />
          <ListRow
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName="upload" color="#126b50" theme={theme} size={34} />}
            title={b.importTitle}
            subtitle={b.importSubtitle}
            onPress={() => setImportSheetOpen(true)}
          />
          {recoveryInfo ? (
            <ListRow
              theme={theme}
              hasIcon
              left={<CategoryBadge iconName="shield" color="#b77213" theme={theme} size={34} />}
              title={b.recoveryRowTitle}
              subtitle={recoverySubtitle}
              disabled={busy}
              onPress={() => {
                onRequestHoldConfirm?.(
                  b.recoveryRestoreConfirm,
                  () => onRestoreRecovery?.(),
                  b.restoreButton,
                );
              }}
            />
          ) : null}
          <ListRow
            theme={theme}
            hasIcon
            danger
            left={<CategoryBadge iconName="trash" color={theme.danger} theme={theme} size={34} />}
            title={ru ? 'Удалить все данные' : 'Alle Daten löschen'}
            disabled={busy}
            onPress={onReset}
            showDivider={false}
          />
        </GlassCard>
      </View>

      <Text style={[styles.disclaimer, { color: theme.muted }]}>{i.taxDisclaimer}</Text>

      {profileSheetOpen ? (
        <ProfileEditorSheet
          theme={theme}
          lang={lang}
          activeProfile={activeProfile}
          canDelete={profiles.length > 1}
          busy={busy}
          onSave={onUpdateProfile}
          onDelete={handleConfirmDelete}
          onOpenPayroll={onOpenPayroll}
          onClose={() => setProfileSheetOpen(false)}
        />
      ) : null}

      <BottomSheet
        visible={homeSheetOpen}
        theme={theme}
        title={ru ? 'Настроить главную' : 'Home anpassen'}
        onClose={() => setHomeSheetOpen(false)}
        closeLabel={ru ? 'Готово' : 'Fertig'}
      >
        {homeLayoutContent}
      </BottomSheet>

      <BottomSheet
        visible={catSheetOpen}
        theme={theme}
        title={ru ? 'Категории' : 'Kategorien'}
        onClose={() => setCatSheetOpen(false)}
        closeLabel={ru ? 'Готово' : 'Fertig'}
      >
        {categoryContent}
      </BottomSheet>

      <BottomSheet
        visible={infoSheetOpen}
        theme={theme}
        title={ru ? 'Справка и источники' : 'Information & Quellen'}
        onClose={() => setInfoSheetOpen(false)}
        closeLabel={ru ? 'Готово' : 'Fertig'}
      >
        <SettingsInfo embedded theme={theme} lang={lang} profile={activeProfile} />
      </BottomSheet>

      <BackupExportSheet
        visible={exportSheetOpen}
        theme={theme}
        lang={lang}
        activeProfile={activeProfile}
        profileCount={profiles.length}
        busy={busy}
        onExportProfile={onExportProfile}
        onExportFull={onExportFull}
        onClose={() => setExportSheetOpen(false)}
      />

      <BackupImportSheet
        visible={importSheetOpen}
        theme={theme}
        lang={lang}
        existingProfiles={profiles}
        activeProfileId={activeProfile.id}
        busy={busy}
        onInspectBackup={onInspectBackup}
        onImportFull={onImportFull}
        onImportProfile={onImportProfile}
        onRequestHoldConfirm={onRequestHoldConfirm}
        onClose={() => setImportSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 18 },
  stackTight: { gap: 10 },
  groupBlock: { gap: 8 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  avatar: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 15, fontWeight: '700' },
  inlineRow: {
    minHeight: TOUCH_MIN + 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stackedRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  inlineLabel: { fontSize: 15, fontWeight: '500' },
  twoCol: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  col: { flex: 1, minWidth: 0 },
  infoPill: {
    borderRadius: RADIUS.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  noteText: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 18 },
  noteHint: { fontSize: 12, lineHeight: 17 },
  statusText: { fontSize: 13, fontWeight: '600' },
  disclaimer: { fontSize: 12, lineHeight: 17, paddingHorizontal: 6 },
});
