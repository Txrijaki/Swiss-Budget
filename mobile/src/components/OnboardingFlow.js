import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { I18N } from '../../../js/modules/i18n.mjs';
import { calculatePayroll, cents, newProfile, profileNumber } from '../core';
import { convertSalary } from '../settings.mjs';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TYPOGRAPHY } from '../theme';
import { CantonPicker } from './CantonPicker';
import {
  CollapsibleSection,
  PillButton,
  PressableScale,
  ProgressBar,
  SegmentedControl,
} from './DesignSystem';
import { GlassCard } from './GlassCard';
import { AppIcon, CategoryBadge } from './Icons';
import { Field } from './NativeForm';

const PERMITS = ['S', 'B', 'C', 'other'];
const MODELS = [
  ['comfort', 'sparkles', '#5b67ca'],
  ['balanced', 'insurance', '#2d68b8'],
  ['saver', 'goals', '#126b50'],
];

function OptionRow({ theme, options, value, onChange }) {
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
  const ru = lang === 'ru';
  const seed = initialProfile ?? newProfile('default', lang);

  const [step, setStep] = useState(0);
  const [name, setName] = useState(seed.name);
  const [age, setAge] = useState(String(seed.age));
  const [permit, setPermit] = useState(seed.permit);
  const [taxTariff, setTaxTariff] = useState(seed.taxTariff);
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
      seed, name, age, permit, taxTariff, family, children, church, canton,
      municipality, rent, health, householdSize, serafeAnnual, salaryMode, gross,
      netInput, payments, workHours, socialRate, taxRate, nbuRate, bvg, otherDeduct, model,
    ],
  );

  const previewNet = useMemo(() => {
    const calc = calculatePayroll(draftProfile);
    return calc.net == null ? null : cents(calc.net);
  }, [draftProfile]);

  const progressPct = ((step + 1) / 3) * 100;

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <View style={styles.stepperWrap}>
            <View style={styles.stepBar}>
              {o.steps.map((label, idx) => {
                const active = idx === step;
                const done = idx < step;
                return (
                  <PillButton
                    key={label}
                    theme={theme}
                    compact
                    variant={active ? 'primary' : done ? 'tinted' : 'secondary'}
                    label={label}
                    onPress={() => setStep(idx)}
                    style={{ flex: 1 }}
                  />
                );
              })}
            </View>
            <ProgressBar percent={progressPct} theme={theme} height={5} />
          </View>

          {step === 0 ? (
            <View style={styles.stack}>
              <View style={{ gap: 4 }}>
                <Text style={[TYPOGRAPHY.title, { color: theme.ink }]}>{o.profileTitle}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.muted }]}>{o.profileHint}</Text>
              </View>

              <Field theme={theme} label={pf.name} value={name} onChangeText={setName} />
              <CantonPicker theme={theme} lang={lang} label={pf.canton} value={canton} onChange={setCanton} />

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.rent} value={rent} onChangeText={setRent} keyboardType="decimal-pad" />
                </View>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.health} value={health} onChangeText={setHealth} keyboardType="decimal-pad" />
                </View>
              </View>

              <View style={[styles.notePill, { backgroundColor: theme.amberSoft }]}>
                <AppIcon name="info" size={15} color={theme.amber} />
                <Text style={[styles.noteText, { color: theme.amber }]}>{i.profileNote}</Text>
              </View>

              <CollapsibleSection
                theme={theme}
                title={ru ? 'Налоги и домохозяйство' : 'Steuer- & Haushaltsdetails'}
                subtitle={`Ausweis ${permit} · ${taxTariff} · ${householdSize}`}
                icon="sliders"
              >
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.age} value={age} onChangeText={setAge} keyboardType="number-pad" />
                  </View>
                  <View style={styles.col}>
                    <Field theme={theme} label={pf.municipality} value={municipality} onChangeText={setMunicipality} />
                  </View>
                </View>

                <Text style={[styles.label, { color: theme.muted }]}>{pf.permit}</Text>
                <OptionRow
                  theme={theme}
                  options={PERMITS.map((p) => [p, p === 'other' ? pf.permitOther : `Ausweis ${p}`])}
                  value={permit}
                  onChange={setPermit}
                />

                <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
                <OptionRow
                  theme={theme}
                  value={taxTariff}
                  onChange={setTaxTariff}
                  options={[['A0N', i.tariffA0N], ['A0Y', i.tariffA0Y], ['other', i.tariffOther]]}
                />

                <Text style={[styles.label, { color: theme.muted }]}>{pf.family}</Text>
                <OptionRow
                  theme={theme}
                  options={[['single', pf.single], ['married', pf.married], ['children', pf.childrenStatus]]}
                  value={family}
                  onChange={setFamily}
                />

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.children} value={children} onChangeText={setChildren} keyboardType="number-pad" />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>{pf.church}</Text>
                    <OptionRow theme={theme} options={[['no', pf.no], ['yes', pf.yes]]} value={church} onChange={setChurch} />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.householdSize} value={householdSize} onChangeText={setHouseholdSize} keyboardType="number-pad" />
                  </View>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.serafeAnnual} value={serafeAnnual} onChangeText={setSerafeAnnual} keyboardType="decimal-pad" />
                  </View>
                </View>
              </CollapsibleSection>
            </View>
          ) : step === 1 ? (
            <View style={styles.stack}>
              <View style={{ gap: 4 }}>
                <Text style={[TYPOGRAPHY.title, { color: theme.ink }]}>{o.incomeTitle}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.muted }]}>{o.incomeHint}</Text>
              </View>

              <SegmentedControl
                theme={theme}
                options={[['gross', pf.gross], ['net', pf.net]]}
                value={salaryMode}
                onChange={(mode) => {
                  const next = convertSalary(draftProfile, mode);
                  setSalaryMode(mode);
                  setGross(String(next.gross));
                  setNetInput(String(next.netInput));
                }}
              />

              <View style={styles.twoCol}>
                <View style={{ flex: 1.4 }}>
                  <Field
                    theme={theme}
                    numeric
                    label={salaryMode === 'net' ? pf.netAmount : pf.grossAmount}
                    value={salaryMode === 'net' ? netInput : gross}
                    onChangeText={salaryMode === 'net' ? setNetInput : setGross}
                    keyboardType="decimal-pad"
                    style={styles.salaryInput}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.muted }]}>{pf.payments}</Text>
                  <SegmentedControl
                    theme={theme}
                    options={[[12, '12×'], [13, '13×']]}
                    value={payments}
                    onChange={setPayments}
                  />
                </View>
              </View>

              <View style={[styles.netPreview, { backgroundColor: theme.accentSoft, borderColor: theme.accent + '44' }]}>
                <Text style={[styles.netPreviewLabel, { color: theme.muted }]}>{o.estimatedNet}</Text>
                <Text style={[styles.netPreviewVal, TABULAR, { color: theme.accent }]}>
                  {formatChf(previewNet, lang)}
                </Text>
              </View>

              <CollapsibleSection
                theme={theme}
                title={ru ? 'Ставки и удержания' : 'Abzüge & Sätze anpassen'}
                subtitle={`${socialRate}% AHV/ALV · ${taxRate}% QSt`}
                icon="sliders"
              >
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.workHours} value={workHours} onChangeText={setWorkHours} keyboardType="decimal-pad" />
                  </View>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.socialRate} value={socialRate} onChangeText={setSocialRate} keyboardType="decimal-pad" />
                  </View>
                </View>
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.taxRate} value={taxRate} onChangeText={setTaxRate} keyboardType="decimal-pad" />
                  </View>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.nbuRate} value={nbuRate} onChangeText={setNbuRate} keyboardType="decimal-pad" />
                  </View>
                </View>
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.bvg} value={bvg} onChangeText={setBvg} keyboardType="decimal-pad" />
                  </View>
                  <View style={styles.col}>
                    <Field theme={theme} numeric label={pf.otherDeduct} value={otherDeduct} onChangeText={setOtherDeduct} keyboardType="decimal-pad" />
                  </View>
                </View>
              </CollapsibleSection>
            </View>
          ) : (
            <View style={styles.stack}>
              <View style={{ gap: 4 }}>
                <Text style={[TYPOGRAPHY.title, { color: theme.ink }]}>{o.lifestyleTitle}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.muted }]}>{o.lifestyleHint}</Text>
              </View>
              <View style={styles.modelList}>
                {MODELS.map(([key, iconName, color]) => {
                  const active = key === model;
                  return (
                    <PressableScale
                      key={key}
                      theme={theme}
                      haptic="selection"
                      accessibilityState={{ selected: active }}
                      onPress={() => setModel(key)}
                      style={[
                        styles.modelCard,
                        {
                          borderColor: active ? theme.accent : theme.line,
                          backgroundColor: active ? theme.accentSoft : theme.panel,
                        },
                      ]}
                    >
                      <CategoryBadge iconName={iconName} color={color} theme={theme} size={42} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.modelTitle, { color: theme.ink }]}>{pf[key]}</Text>
                        <Text style={[styles.modelDesc, { color: theme.muted }]}>{pf[`${key}Desc`]}</Text>
                      </View>
                      {active ? (
                        <View style={[styles.checkCircle, { backgroundColor: theme.accent }]}>
                          <AppIcon name="check" size={14} color={theme.onAccent} strokeWidth={2.6} />
                        </View>
                      ) : null}
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          )}

          <View style={styles.navRow}>
            {onCancel && step === 0 ? (
              <PillButton theme={theme} variant="secondary" label={o.cancel} onPress={onCancel} />
            ) : step > 0 ? (
              <PillButton theme={theme} variant="secondary" icon="chevron-left" label={o.back} onPress={() => setStep(step - 1)} />
            ) : null}

            {step < 2 ? (
              <PillButton
                theme={theme}
                variant="primary"
                iconRight="chevron-right"
                label={o.next}
                onPress={() => setStep(step + 1)}
                style={{ flex: 1 }}
              />
            ) : (
              <PillButton
                theme={theme}
                variant="primary"
                icon="check"
                disabled={busy}
                label={o.finish}
                onPress={() => onComplete(draftProfile)}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  stepperWrap: { gap: 8 },
  stepBar: { flexDirection: 'row', gap: 6 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  twoCol: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  col: { flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  notePill: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  salaryInput: { fontSize: 20, fontWeight: '800', minHeight: 48 },
  netPreview: {
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  netPreviewLabel: { fontSize: 13, fontWeight: '600' },
  netPreviewVal: { fontSize: 22, fontWeight: '800' },
  modelList: { gap: 10 },
  modelCard: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modelTitle: { fontSize: 15, fontWeight: '700' },
  modelDesc: { fontSize: 12, lineHeight: 17 },
  checkCircle: { width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  navRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
