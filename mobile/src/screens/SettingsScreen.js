import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { profileNumber } from '../core';
import { haptics } from '../haptics';
import { CantonPicker } from '../components/CantonPicker';
import { AppearanceSettings, SettingsInfo } from '../components/SettingsInfo';
import { CollapsibleSection, PillButton, SegmentedControl } from '../components/DesignSystem';
import { AppIcon } from '../components/Icons';
import { Field } from '../components/NativeForm';
import { convertSalary } from '../settings.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { GlassCard } from '../components/GlassCard';
import { PayrollEditor } from '../components/PayrollEditor';
import { tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const PERMITS = ['S', 'B', 'C', 'other'];
const FAMILIES = ['single', 'married', 'children'];
const MODELS = ['comfort', 'balanced', 'saver'];

function OptionChips({ theme, options, value, onChange }) {
  return (
    <View style={styles.chipRow}>
      {options.map(([key, label]) => (
        <PillButton
          key={String(key)}
          theme={theme}
          compact
          selected={key === value}
          label={label}
          onPress={() => onChange(key)}
        />
      ))}
    </View>
  );
}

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

export function SettingsScreen({
  theme,
  lang,
  appearance,
  glass,
  swipe,
  hapticsEnabled = true,
  currentPeriod,
  profiles,
  activeProfile,
  busy,
  onSelectProfile,
  onStartNewProfile,
  onUpdateProfile,
  onDeleteProfile,
  onSavePayroll,
  onToggleLang,
  onSaveAppearance,
  onReset,
  onImportBackup,
}) {
  const w = tr(lang);
  const pf = w.profile;
  const i = I18N[lang];
  const ru = lang === 'ru';

  const [form, setForm] = useState(() => profileToForm(activeProfile));
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [profileSaved, setProfileSaved] = useState('');
  const [backupJson, setBackupJson] = useState('');
  const [status, setStatus] = useState({ ok: false, text: '' });

  useEffect(() => {
    setForm(profileToForm(activeProfile));
    setProfileSaved('');
  }, [activeProfile.id, activeProfile.name, activeProfile.gross, activeProfile.model]);

  const setField = (key, value) => {
    setProfileSaved('');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const num = (key, raw) => profileNumber(key, String(raw).replace(',', '.'));

  async function handleSaveProfile() {
    const saved = await onUpdateProfile({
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
    if (saved) setProfileSaved(pf.saved);
  }

  function handleConfirmDelete() {
    if (profiles.length <= 1) {
      haptics.warning();
      Alert.alert(pf.deleteProfile, pf.cannotDeleteLast);
      return;
    }
    onDeleteProfile(activeProfile.id);
  }

  async function handleImport() {
    try {
      const parsed = JSON.parse(backupJson);
      await onImportBackup(parsed);
      setBackupJson('');
      setStatus({ ok: true, text: w.importOk });
    } catch {
      haptics.error();
      setStatus({ ok: false, text: w.importErr });
    }
  }

  const payrollActive = Boolean(activeProfile.payroll?.enabled);

  return (
    <View style={styles.stack}>
      {/* 1. Profiles & Personal Details */}
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <View style={styles.rowBetween}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
              {w.profiles}
            </Text>
            <PillButton
              theme={theme}
              compact
              variant="tinted"
              icon="plus"
              label={w.newProfile.replace(/^\+\s*/, '')}
              disabled={busy}
              onPress={onStartNewProfile}
            />
          </View>

          <View style={styles.profileList}>
            {profiles.map((p) => {
              const active = p.id === activeProfile.id;
              return (
                <PillButton
                  key={p.id}
                  theme={theme}
                  compact
                  selected={active}
                  label={`${p.name}${active ? ` · ${w.active}` : ''}`}
                  onPress={() => onSelectProfile(p.id)}
                />
              );
            })}
          </View>

          <CollapsibleSection
            theme={theme}
            title={pf.editDetails}
            subtitle={`${form.canton} · ${pf[form.model] ?? form.model}`}
            icon="user"
            expanded={detailsOpen}
            onToggle={setDetailsOpen}
          >
            <View style={styles.stack}>
              <Text style={[styles.groupKicker, { color: theme.accent }]}>
                {ru ? 'Основные данные' : 'Basisdaten'}
              </Text>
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

              <Text style={[styles.label, { color: theme.muted }]}>{pf.permit}</Text>
              <OptionChips
                theme={theme}
                options={PERMITS.map((p) => [p, p === 'other' ? pf.permitOther : `Ausweis ${p}`])}
                value={form.permit}
                onChange={(v) => setField('permit', v)}
              />

              <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
              <OptionChips
                theme={theme}
                options={[['A0N', i.tariffA0N], ['A0Y', i.tariffA0Y], ['other', i.tariffOther]]}
                value={form.taxTariff}
                onChange={(value) => setField('taxTariff', value)}
              />

              <Text style={[styles.label, { color: theme.muted }]}>{i.region}</Text>
              <OptionChips theme={theme} options={[['2', i.bernRegion]]} value={form.region} onChange={(value) => setField('region', value)} />

              <View style={[styles.notePill, { backgroundColor: theme.amberSoft }]}>
                <AppIcon name="info" size={14} color={theme.amber} />
                <Text style={[styles.noteText, { color: theme.amber }]}>{i.profileNote}</Text>
              </View>

              <Text style={[styles.label, { color: theme.muted }]}>{pf.family}</Text>
              <OptionChips
                theme={theme}
                options={[['single', pf.single], ['married', pf.married], ['children', pf.childrenStatus]]}
                value={form.family}
                onChange={(v) => setField('family', v)}
              />

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.children} value={form.children} onChangeText={(v) => setField('children', v)} keyboardType="number-pad" />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: theme.muted }]}>{pf.church}</Text>
                  <OptionChips theme={theme} options={[['no', pf.no], ['yes', pf.yes]]} value={form.church} onChange={(v) => setField('church', v)} />
                </View>
              </View>

              <Text style={[styles.groupKicker, { color: theme.accent }]}>
                {ru ? 'Жильё и фиксированные расходы' : 'Wohnen & Fixkosten'}
              </Text>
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

              <Text style={[styles.label, { color: theme.muted }]}>{pf.model}</Text>
              <SegmentedControl
                theme={theme}
                compact
                options={MODELS.map((m) => [m, pf[m]])}
                value={form.model}
                onChange={(v) => setField('model', v)}
              />

              <Text style={[styles.groupKicker, { color: theme.accent }]}>{pf.incomeSection}</Text>
              {payrollActive ? (
                <View style={[styles.infoPill, { backgroundColor: theme.accentSoft }]}>
                  <AppIcon name="info" size={15} color={theme.accent} />
                  <Text style={[styles.noteText, { color: theme.ink }]}>{pf.payrollActiveNotice}</Text>
                </View>
              ) : (
                <View style={styles.stack}>
                  <SegmentedControl
                    theme={theme}
                    compact
                    options={[['gross', pf.gross], ['net', pf.net]]}
                    value={form.salaryMode}
                    onChange={(mode) => {
                      setProfileSaved('');
                      setForm((previous) => convertSalary(previous, mode));
                    }}
                  />
                  <View style={styles.twoCol}>
                    <View style={styles.col}>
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
                      <Text style={[styles.label, { color: theme.muted }]}>{pf.payments}</Text>
                      <SegmentedControl
                        theme={theme}
                        compact
                        options={[[12, '12×'], [13, '13×']]}
                        value={form.payments}
                        onChange={(v) => setField('payments', v)}
                      />
                    </View>
                  </View>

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
                </View>
              )}

              {profileSaved ? (
                <Text style={[styles.statusText, { color: theme.positive }]}>{profileSaved}</Text>
              ) : null}

              <PillButton
                theme={theme}
                variant="primary"
                icon="check"
                disabled={busy}
                label={pf.saveProfile}
                onPress={handleSaveProfile}
              />

              {profiles.length > 1 ? (
                <PillButton
                  theme={theme}
                  variant="danger"
                  icon="trash"
                  disabled={busy}
                  label={pf.deleteProfile}
                  onPress={handleConfirmDelete}
                />
              ) : null}
            </View>
          </CollapsibleSection>
        </View>
      </GlassCard>

      {/* 2. Swiss Payroll Engine */}
      <PayrollEditor
        theme={theme}
        lang={lang}
        profile={activeProfile}
        currentPeriod={currentPeriod}
        busy={busy}
        onSavePayroll={onSavePayroll}
      />

      {/* 3. Appearance, Language, Swipe & Haptics */}
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
            {ru ? 'Оформление и управление' : 'Darstellung & Bedienung'}
          </Text>
          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: theme.muted }]}>{w.language}</Text>
            <SegmentedControl
              theme={theme}
              compact
              value={lang}
              options={[['de', 'Deutsch (DE)'], ['ru', 'Русский (RU)']]}
              onChange={(next) => { if (next !== lang) onToggleLang(); }}
            />
          </View>
          <AppearanceSettings
            {...{ theme, lang, appearance, glass, swipe, hapticsEnabled, busy }}
            save={onSaveAppearance}
          />
        </View>
      </GlassCard>

      {/* 4. Information & Legal */}
      <SettingsInfo {...{ theme, lang }} profile={activeProfile} />

      {/* 5. JSON Backup Import (collapsible) */}
      <GlassCard theme={theme}>
        <CollapsibleSection
          theme={theme}
          title={w.backupImport}
          icon="income"
          expanded={backupOpen}
          onToggle={setBackupOpen}
        >
          <TextInput
            value={backupJson}
            onChangeText={setBackupJson}
            placeholder={w.backupPlaceholder}
            placeholderTextColor={theme.muted}
            multiline
            numberOfLines={4}
            style={[
              styles.multiline,
              {
                color: theme.ink,
                backgroundColor: theme.panel,
                borderColor: theme.line,
              },
            ]}
          />
          {status.text ? (
            <Text style={[styles.statusText, { color: status.ok ? theme.positive : theme.danger }]}>
              {status.text}
            </Text>
          ) : null}
          <PillButton
            theme={theme}
            variant="primary"
            disabled={busy || !backupJson.trim()}
            label={w.importNow}
            onPress={handleImport}
          />
        </CollapsibleSection>
      </GlassCard>

      {/* 6. Danger Zone */}
      <GlassCard theme={theme} style={{ borderColor: theme.danger + '44' }}>
        <View style={styles.stack}>
          <View style={[styles.notePill, { backgroundColor: theme.amberSoft }]}>
            <AppIcon name="alert" size={15} color={theme.amber} />
            <Text style={[styles.noteText, { color: theme.ink }]}>{i.taxDisclaimer}</Text>
          </View>
          <PillButton
            theme={theme}
            variant="danger"
            icon="trash"
            disabled={busy}
            label={ru ? 'Удалить все данные' : 'Daten löschen'}
            onPress={onReset}
          />
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  groupKicker: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7, marginTop: 6 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  profileList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  notePill: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  infoPill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  multiline: {
    minHeight: 96,
    borderWidth: 1.5,
    borderRadius: RADIUS.sm,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  statusText: { fontSize: 12, fontWeight: '700' },
});
