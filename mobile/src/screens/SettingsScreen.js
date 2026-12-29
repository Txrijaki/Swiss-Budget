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
import { CantonPicker } from '../components/CantonPicker';
import { AppearanceSettings, SettingsInfo } from '../components/SettingsInfo';
import { convertSalary } from '../settings.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { GlassCard } from '../components/GlassCard';
import { PayrollEditor } from '../components/PayrollEditor';
import { tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';

const PERMITS = ['S', 'B', 'C', 'other'];
const FAMILIES = ['single', 'married', 'children'];
const MODELS = ['comfort', 'balanced', 'saver'];

function OptionChips({ theme, options, value, onChange }) {
  return (
    <View style={styles.chipRow}>
      {options.map(([key, label]) => {
        const active = key === value;
        return (
          <Pressable
            key={String(key)}
            onPress={() => onChange(key)}
            style={[
              styles.chip,
              { backgroundColor: active ? theme.accent : theme.soft },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: active ? theme.onAccent : theme.ink },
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
  appearance, glass, swipe,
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
  onSaveAppearance, onReset,
  onImportBackup,
}) {
  const w = tr(lang);
  const pf = w.profile;
  const i = I18N[lang];

  const [form, setForm] = useState(() => profileToForm(activeProfile));
  const [detailsOpen, setDetailsOpen] = useState(false);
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
      setStatus({ ok: false, text: w.importErr });
    }
  }

  const inputStyle = [
    styles.input,
    TABULAR,
    {
      color: theme.ink,
      backgroundColor: theme.panel,
      borderColor: theme.line,
    },
  ];

  const payrollActive = Boolean(activeProfile.payroll?.enabled);

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: theme.ink }]}>{w.profiles}</Text>
          <Pressable
            disabled={busy}
            onPress={onStartNewProfile}
            style={[styles.btn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.btnText, { color: theme.accent }]}>
              {w.newProfile}
            </Text>
          </Pressable>
        </View>

        <View style={styles.profileList}>
          {profiles.map((p) => {
            const active = p.id === activeProfile.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => onSelectProfile(p.id)}
                style={[
                  styles.profileChip,
                  {
                    backgroundColor: active ? theme.accent : theme.soft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.profileChipText,
                    { color: active ? theme.onAccent : theme.ink },
                  ]}
                >
                  {p.name}
                  {active ? ` · ${w.active}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setDetailsOpen((prev) => !prev)}
          style={[styles.expandBtn, { backgroundColor: theme.soft }]}
        >
          <Text style={[styles.expandText, { color: theme.ink }]}>
            {detailsOpen ? '▾ ' : '▸ '}
            {pf.editDetails}
          </Text>
        </Pressable>

        {detailsOpen ? (
          <View style={styles.detailsBox}>
            <Text style={[styles.label, { color: theme.muted }]}>{pf.name}</Text>
            <TextInput
              value={form.name}
              onChangeText={(v) => setField('name', v)}
              style={inputStyle}
            />

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.age}
                </Text>
                <TextInput
                  value={form.age}
                  onChangeText={(v) => setField('age', v)}
                  keyboardType="number-pad"
                  style={inputStyle}
                />
              </View>
              <View style={styles.col}>
                <CantonPicker
                  theme={theme}
                  lang={lang}
                  label={pf.canton}
                  value={form.canton}
                  onChange={(v) => setField('canton', v)}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: theme.muted }]}>
              {pf.municipality}
            </Text>
            <TextInput
              value={form.municipality}
              onChangeText={(v) => setField('municipality', v)}
              style={inputStyle}
            />

            <Text style={[styles.label, { color: theme.muted }]}>
              {pf.permit}
            </Text>
            <OptionChips
              theme={theme}
              options={PERMITS.map((p) => [
                p,
                p === 'other' ? pf.permitOther : `Ausweis ${p}`,
              ])}
              value={form.permit}
              onChange={(v) => setField('permit', v)}
            />

            <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
            <OptionChips theme={theme} options={[[ 'A0N',i.tariffA0N ],['A0Y',i.tariffA0Y],['other',i.tariffOther]]}
              value={form.taxTariff} onChange={value => setField('taxTariff',value)} />
            <Text style={[styles.label, { color: theme.muted }]}>{i.region}</Text>
            <OptionChips theme={theme} options={[[ '2',i.bernRegion ]]} value={form.region} onChange={value => setField('region',value)} />
            <Text style={[styles.hint, { color: theme.amber }]}>{i.profileNote}</Text>

            <Text style={[styles.label, { color: theme.muted }]}>
              {pf.family}
            </Text>
            <OptionChips
              theme={theme}
              options={[
                ['single', pf.single],
                ['married', pf.married],
                ['children', pf.childrenStatus],
              ]}
              value={form.family}
              onChange={(v) => setField('family', v)}
            />

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.children}
                </Text>
                <TextInput
                  value={form.children}
                  onChangeText={(v) => setField('children', v)}
                  keyboardType="number-pad"
                  style={inputStyle}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.church}
                </Text>
                <OptionChips
                  theme={theme}
                  options={[
                    ['no', pf.no],
                    ['yes', pf.yes],
                  ]}
                  value={form.church}
                  onChange={(v) => setField('church', v)}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.rent}
                </Text>
                <TextInput
                  value={form.rent}
                  onChangeText={(v) => setField('rent', v)}
                  keyboardType="decimal-pad"
                  style={inputStyle}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.health}
                </Text>
                <TextInput
                  value={form.health}
                  onChangeText={(v) => setField('health', v)}
                  keyboardType="decimal-pad"
                  style={inputStyle}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.householdSize}
                </Text>
                <TextInput
                  value={form.householdSize}
                  onChangeText={(v) => setField('householdSize', v)}
                  keyboardType="number-pad"
                  style={inputStyle}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {pf.serafeAnnual}
                </Text>
                <TextInput
                  value={form.serafeAnnual}
                  onChangeText={(v) => setField('serafeAnnual', v)}
                  keyboardType="decimal-pad"
                  style={inputStyle}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: theme.muted }]}>
              {pf.model}
            </Text>
            <OptionChips
              theme={theme}
              options={MODELS.map((m) => [m, pf[m]])}
              value={form.model}
              onChange={(v) => setField('model', v)}
            />

            <Text style={[styles.subTitle, { color: theme.ink }]}>
              {pf.incomeSection}
            </Text>
            {payrollActive ? (
              <Text style={[styles.hint, { color: theme.muted }]}>
                {pf.payrollActiveNotice}
              </Text>
            ) : (
              <View>
                <OptionChips
                  theme={theme}
                  options={[
                    ['gross', pf.gross],
                    ['net', pf.net],
                  ]}
                  value={form.salaryMode}
                  onChange={mode => { setProfileSaved(''); setForm(previous => convertSalary(previous,mode)); }}
                />
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {form.salaryMode === 'net'
                        ? pf.netAmount
                        : pf.grossAmount}
                    </Text>
                    <TextInput
                      value={
                        form.salaryMode === 'net' ? form.netInput : form.gross
                      }
                      onChangeText={(v) =>
                        setField(
                          form.salaryMode === 'net' ? 'netInput' : 'gross',
                          v,
                        )
                      }
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.payments}
                    </Text>
                    <OptionChips
                      theme={theme}
                      options={[
                        [12, '12×'],
                        [13, '13×'],
                      ]}
                      value={form.payments}
                      onChange={(v) => setField('payments', v)}
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.workHours}
                    </Text>
                    <TextInput
                      value={form.workHours}
                      onChangeText={(v) => setField('workHours', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.socialRate}
                    </Text>
                    <TextInput
                      value={form.socialRate}
                      onChangeText={(v) => setField('socialRate', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.taxRate}
                    </Text>
                    <TextInput
                      value={form.taxRate}
                      onChangeText={(v) => setField('taxRate', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.nbuRate}
                    </Text>
                    <TextInput
                      value={form.nbuRate}
                      onChangeText={(v) => setField('nbuRate', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.bvg}
                    </Text>
                    <TextInput
                      value={form.bvg}
                      onChangeText={(v) => setField('bvg', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {pf.otherDeduct}
                    </Text>
                    <TextInput
                      value={form.otherDeduct}
                      onChangeText={(v) => setField('otherDeduct', v)}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                </View>
              </View>
            )}

            {profileSaved ? (
              <Text style={[styles.statusText, { color: theme.positive }]}>
                {profileSaved}
              </Text>
            ) : null}

            <Pressable
              disabled={busy}
              onPress={handleSaveProfile}
              style={[
                styles.primaryBtn,
                { backgroundColor: theme.accent, opacity: busy ? 0.5 : 1 },
              ]}
            >
              <Text style={[styles.btnText, { color: theme.onAccent }]}>
                {pf.saveProfile}
              </Text>
            </Pressable>

            {profiles.length > 1 ? (
              <Pressable
                disabled={busy}
                onPress={handleConfirmDelete}
                style={[styles.dangerBtn, { backgroundColor: theme.soft }]}
              >
                <Text style={[styles.btnText, { color: theme.danger }]}>
                  {pf.deleteProfile}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </GlassCard>

      <PayrollEditor
        theme={theme}
        lang={lang}
        profile={activeProfile}
        currentPeriod={currentPeriod}
        busy={busy}
        onSavePayroll={onSavePayroll}
      />

      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: theme.ink }]}>{w.language}</Text>
          <Pressable
            onPress={onToggleLang}
            style={[styles.btn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.btnText, { color: theme.ink }]}>
              {lang === 'de' ? 'DE → RU' : 'RU → DE'}
            </Text>
          </Pressable>
        </View>
        <AppearanceSettings {...{theme,lang,appearance,glass,swipe,busy}} save={onSaveAppearance} />
      </GlassCard>

      <SettingsInfo {...{theme,lang}} profile={activeProfile} />
      <GlassCard theme={theme}>
        <Text style={[styles.hint, { color: theme.amber }]}>{i.taxDisclaimer}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onReset}
          style={[styles.btn, { backgroundColor:theme.soft, minHeight:44, justifyContent:'center' }]}>
          <Text style={{color:theme.danger}}>{lang === 'ru' ? 'Удалить все данные' : 'Daten löschen'}</Text>
        </Pressable>
      </GlassCard>

      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>
          {w.backupImport}
        </Text>
        <TextInput
          value={backupJson}
          onChangeText={setBackupJson}
          placeholder={w.backupPlaceholder}
          placeholderTextColor={theme.muted}
          multiline
          numberOfLines={4}
          style={[
            styles.input,
            styles.multiline,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />
        {status.text ? (
          <Text
            style={[
              styles.statusText,
              { color: status.ok ? theme.positive : theme.danger },
            ]}
          >
            {status.text}
          </Text>
        ) : null}
        <Pressable
          disabled={busy || !backupJson.trim()}
          onPress={handleImport}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: theme.accent,
              opacity: busy || !backupJson.trim() ? 0.5 : 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: theme.onAccent }]}>
            {w.importNow}
          </Text>
        </Pressable>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  subTitle: { fontSize: 14, fontWeight: '700', marginTop: 14, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  hint: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  profileList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  profileChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  profileChipText: { fontSize: 13, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  expandBtn: {
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
  },
  expandText: { fontSize: 13, fontWeight: '700' },
  detailsBox: { marginTop: 6 },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mt10: { marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  btn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  dangerBtn: {
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '700' },
  statusText: { fontSize: 12, marginTop: 8, fontWeight: '600' },
});
