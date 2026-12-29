import { I18N } from '../../../js/modules/i18n.mjs';
import { convertSalary } from '../settings.mjs';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { calculatePayroll, cents, newProfile, profileNumber } from '../core';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';
import { CantonPicker } from './CantonPicker';
import { GlassCard } from './GlassCard';

const PERMITS = ['S', 'B', 'C', 'other'];
const FAMILIES = ['single', 'married', 'children'];
const MODELS = ['comfort', 'balanced', 'saver'];

function OptionRow({ theme, options, value, onChange }) {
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

export function OnboardingFlow({
  theme,
  lang,
  initialProfile,
  busy,
  onComplete,
  onCancel,
}) {
  const w = tr(lang);
  const o = w.onboarding;
  const pf = w.profile;
  const i = I18N[lang];
  const seed = initialProfile ?? newProfile('default', lang);

  const [step, setStep] = useState(0);
  const [name, setName] = useState(seed.name);
  const [age, setAge] = useState(String(seed.age));
  const [permit, setPermit] = useState(seed.permit);
  const [taxTariff,setTaxTariff] = useState(seed.taxTariff);
  const [family, setFamily] = useState(seed.family);
  const [children, setChildren] = useState(String(seed.children));
  const [church, setChurch] = useState(seed.church);
  const [canton, setCanton] = useState(seed.canton);
  const [municipality, setMunicipality] = useState(seed.municipality);
  const [rent, setRent] = useState(String(seed.rent));
  const [health, setHealth] = useState(String(seed.health));
  const [householdSize, setHouseholdSize] = useState(String(seed.householdSize));
  const [serafeAnnual, setSerafeAnnual] = useState(String(seed.serafeAnnual));

  const [salaryMode, setSalaryMode] = useState(seed.salaryMode);
  const [gross, setGross] = useState(String(seed.gross));
  const [netInput, setNetInput] = useState(String(seed.netInput));
  const [payments, setPayments] = useState(seed.payments);
  const [workHours, setWorkHours] = useState(String(seed.workHours));
  const [socialRate, setSocialRate] = useState(String(seed.socialRate));
  const [taxRate, setTaxRate] = useState(String(seed.taxRate));
  const [nbuRate, setNbuRate] = useState(String(seed.nbuRate));
  const [bvg, setBvg] = useState(String(seed.bvg));
  const [otherDeduct, setOtherDeduct] = useState(String(seed.otherDeduct));

  const [model, setModel] = useState(seed.model);

  const num = (key, raw) => profileNumber(key, String(raw).replace(',', '.'));

  const draftProfile = useMemo(
    () => ({
      ...seed,
      name: name.trim() || seed.name,
      age: Math.round(num('age', age)),
      permit,
      taxTariff,
      family,
      children: Math.round(num('children', children)),
      church,
      canton,
      municipality: municipality.trim() || seed.municipality,
      rent: num('rent', rent),
      health: num('health', health),
      householdSize: Math.round(num('householdSize', householdSize)),
      serafeAnnual: num('serafeAnnual', serafeAnnual),
      salaryMode,
      gross: num('gross', gross),
      netInput: num('netInput', netInput),
      payments,
      workHours: num('workHours', workHours),
      socialRate: num('socialRate', socialRate),
      taxRate: num('taxRate', taxRate),
      nbuRate: num('nbuRate', nbuRate),
      bvg: num('bvg', bvg),
      otherDeduct: num('otherDeduct', otherDeduct),
      model,
    }),
    [
      seed,
      name,
      age,
      permit,
      taxTariff,
      family,
      children,
      church,
      canton,
      municipality,
      rent,
      health,
      householdSize,
      serafeAnnual,
      salaryMode,
      gross,
      netInput,
      payments,
      workHours,
      socialRate,
      taxRate,
      nbuRate,
      bvg,
      otherDeduct,
      model,
    ],
  );

  const previewNet = useMemo(() => {
    const calc = calculatePayroll(draftProfile);
    return calc.net == null ? null : cents(calc.net);
  }, [draftProfile]);

  const inputStyle = [
    styles.input,
    TABULAR,
    {
      color: theme.ink,
      backgroundColor: theme.panel,
      borderColor: theme.line,
    },
  ];

  return (
    <GlassCard theme={theme}>
      <View style={styles.stepBar}>
        {o.steps.map((label, idx) => (
          <Pressable
            key={label}
            onPress={() => setStep(idx)}
            style={[
              styles.stepPill,
              {
                backgroundColor: idx === step ? theme.accent : theme.soft,
              },
            ]}
          >
            <Text
              style={[
                styles.stepText,
                { color: idx === step ? theme.onAccent : theme.ink },
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {step === 0 ? (
        <View>
          <Text style={[styles.title, { color: theme.ink }]}>
            {o.profileTitle}
          </Text>
          <Text style={[styles.hint, { color: theme.muted }]}>
            {o.profileHint}
          </Text>

          <Text style={[styles.label, { color: theme.muted }]}>{pf.name}</Text>
          <TextInput value={name} onChangeText={setName} style={inputStyle} />

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.age}
              </Text>
              <TextInput
                value={age}
                onChangeText={setAge}
                keyboardType="number-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <CantonPicker
                theme={theme}
                lang={lang}
                label={pf.canton}
                value={canton}
                onChange={setCanton}
              />
            </View>
          </View>

          <Text style={[styles.label, { color: theme.muted }]}>
            {pf.municipality}
          </Text>
          <TextInput
            value={municipality}
            onChangeText={setMunicipality}
            style={inputStyle}
          />

          <Text style={[styles.label, { color: theme.muted }]}>
            {pf.permit}
          </Text>
          <OptionRow
            theme={theme}
            options={PERMITS.map((p) => [
              p,
              p === 'other' ? pf.permitOther : `Ausweis ${p}`,
            ])}
            value={permit}
            onChange={setPermit}
          />

          <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
          <OptionRow theme={theme} value={taxTariff} onChange={setTaxTariff}
            options={[[ 'A0N',i.tariffA0N ],['A0Y',i.tariffA0Y],['other',i.tariffOther]]} />
          <Text style={[styles.hint, { color: theme.amber }]}>{i.profileNote}</Text>
          <Text style={[styles.label, { color: theme.muted }]}>
            {pf.family}
          </Text>
          <OptionRow
            theme={theme}
            options={[
              ['single', pf.single],
              ['married', pf.married],
              ['children', pf.childrenStatus],
            ]}
            value={family}
            onChange={setFamily}
          />

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.children}
              </Text>
              <TextInput
                value={children}
                onChangeText={setChildren}
                keyboardType="number-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.church}
              </Text>
              <OptionRow
                theme={theme}
                options={[
                  ['no', pf.no],
                  ['yes', pf.yes],
                ]}
                value={church}
                onChange={setChurch}
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.rent}
              </Text>
              <TextInput
                value={rent}
                onChangeText={setRent}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.health}
              </Text>
              <TextInput
                value={health}
                onChangeText={setHealth}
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
                value={householdSize}
                onChangeText={setHouseholdSize}
                keyboardType="number-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.serafeAnnual}
              </Text>
              <TextInput
                value={serafeAnnual}
                onChangeText={setSerafeAnnual}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          </View>
        </View>
      ) : step === 1 ? (
        <View>
          <Text style={[styles.title, { color: theme.ink }]}>
            {o.incomeTitle}
          </Text>
          <Text style={[styles.hint, { color: theme.muted }]}>
            {o.incomeHint}
          </Text>

          <Text style={[styles.label, { color: theme.muted }]}>
            {pf.salaryMode}
          </Text>
          <OptionRow
            theme={theme}
            options={[
              ['gross', pf.gross],
              ['net', pf.net],
            ]}
            value={salaryMode}
            onChange={mode => {
              const next = convertSalary(draftProfile,mode);
              setSalaryMode(mode);
              setGross(String(next.gross));
              setNetInput(String(next.netInput));
            }}
          />

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {salaryMode === 'net' ? pf.netAmount : pf.grossAmount}
              </Text>
              <TextInput
                value={salaryMode === 'net' ? netInput : gross}
                onChangeText={salaryMode === 'net' ? setNetInput : setGross}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.payments}
              </Text>
              <OptionRow
                theme={theme}
                options={[
                  [12, '12×'],
                  [13, '13×'],
                ]}
                value={payments}
                onChange={setPayments}
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.workHours}
              </Text>
              <TextInput
                value={workHours}
                onChangeText={setWorkHours}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.socialRate}
              </Text>
              <TextInput
                value={socialRate}
                onChangeText={setSocialRate}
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
                value={taxRate}
                onChangeText={setTaxRate}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.nbuRate}
              </Text>
              <TextInput
                value={nbuRate}
                onChangeText={setNbuRate}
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
                value={bvg}
                onChangeText={setBvg}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {pf.otherDeduct}
              </Text>
              <TextInput
                value={otherDeduct}
                onChangeText={setOtherDeduct}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          </View>

          <View
            style={[
              styles.netPreview,
              { backgroundColor: theme.soft, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.netPreviewLabel, { color: theme.muted }]}>
              {o.estimatedNet}
            </Text>
            <Text
              style={[styles.netPreviewVal, TABULAR, { color: theme.accent }]}
            >
              {formatChf(previewNet, lang)}
            </Text>
          </View>
        </View>
      ) : (
        <View>
          <Text style={[styles.title, { color: theme.ink }]}>
            {o.lifestyleTitle}
          </Text>
          <Text style={[styles.hint, { color: theme.muted }]}>
            {o.lifestyleHint}
          </Text>
          <View style={styles.modelList}>
            {MODELS.map((key) => {
              const active = key === model;
              return (
                <Pressable
                  key={key}
                  onPress={() => setModel(key)}
                  style={[
                    styles.modelCard,
                    {
                      borderColor: active ? theme.accent : theme.line,
                      backgroundColor: active ? theme.soft : theme.panel,
                    },
                  ]}
                >
                  <Text style={[styles.modelTitle, { color: theme.ink }]}>
                    {pf[key]}
                  </Text>
                  <Text style={[styles.modelDesc, { color: theme.muted }]}>
                    {pf[`${key}Desc`]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.navRow}>
        {onCancel && step === 0 ? (
          <Pressable
            onPress={onCancel}
            style={[styles.navBtn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.navBtnText, { color: theme.ink }]}>
              {o.cancel}
            </Text>
          </Pressable>
        ) : step > 0 ? (
          <Pressable
            onPress={() => setStep(step - 1)}
            style={[styles.navBtn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.navBtnText, { color: theme.ink }]}>
              {o.back}
            </Text>
          </Pressable>
        ) : null}

        {step < 2 ? (
          <Pressable
            onPress={() => setStep(step + 1)}
            style={[
              styles.navBtn,
              styles.flex1,
              { backgroundColor: theme.accent },
            ]}
          >
            <Text style={[styles.navBtnText, { color: theme.onAccent }]}>
              {o.next}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={busy}
            onPress={() => onComplete(draftProfile)}
            style={[
              styles.navBtn,
              styles.flex1,
              { backgroundColor: theme.accent, opacity: busy ? 0.5 : 1 },
            ]}
          >
            <Text style={[styles.navBtnText, { color: theme.onAccent }]}>
              {o.finish}
            </Text>
          </Pressable>
        )}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  stepBar: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  stepPill: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
  },
  stepText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  hint: { fontSize: 12, marginBottom: 10, lineHeight: 17 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  netPreview: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  netPreviewLabel: { fontSize: 12, fontWeight: '600' },
  netPreviewVal: { fontSize: 16, fontWeight: '700' },
  modelList: { gap: 10, marginTop: 6 },
  modelCard: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    padding: 14,
  },
  modelTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  modelDesc: { fontSize: 12, lineHeight: 17 },
  navRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  navBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  navBtnText: { fontSize: 14, fontWeight: '700' },
  flex1: { flex: 1 },
});
