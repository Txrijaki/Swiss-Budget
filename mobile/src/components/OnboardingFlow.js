import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { I18N } from '../../../js/modules/i18n.mjs';
import { calculatePayroll, cents, newProfile, profileNumber } from '../core';
import { convertSalary } from '../settings.mjs';
import { haptics } from '../haptics';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';
import { CantonPicker } from './CantonPicker';
import {
  CollapsibleSection,
  PillButton,
  PressableScale,
  ProgressBar,
  RadioList,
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

export function OnboardingFlow({
  theme,
  lang,
  onToggleLang,
  initialProfile,
  busy,
  onComplete,
  onCancel,
  onOpenImport,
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
      {/* Minimal top bar */}
      <View style={styles.topBar}>
        {onCancel ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              haptics.selection();
              onCancel();
            }}
          >
            <Text style={[styles.cancelText, { color: theme.accent }]}>{o.cancel}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.stepCounter, TABULAR, { color: theme.muted }]}>
            {ru ? `Шаг ${step + 1} из 3` : `Schritt ${step + 1} von 3`}
          </Text>
        )}

        {onToggleLang ? (
          <View style={styles.langWrap}>
            <SegmentedControl
              theme={theme}
              compact
              value={lang}
              options={[['de', 'DE'], ['ru', 'RU']]}
              onChange={(next) => { if (next !== lang) onToggleLang(); }}
            />
          </View>
        ) : null}
      </View>

      <ProgressBar percent={progressPct} theme={theme} height={4} />

      {step === 0 ? (
        <View style={styles.stack}>
          <View style={styles.headingBlock}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle, { color: theme.ink }]}>
              {o.profileTitle}
            </Text>
            <Text style={[styles.subHint, { color: theme.muted }]}>{o.profileHint}</Text>
          </View>

          <GlassCard theme={theme}>
            <View style={styles.stackTight}>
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
            </View>
          </GlassCard>

          <GlassCard theme={theme}>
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
              <RadioList theme={theme} options={permitOptions} value={permit} onChange={setPermit} />

              <Text style={[styles.label, { color: theme.muted }]}>{i.taxTariff}</Text>
              <RadioList theme={theme} options={tariffOptions} value={taxTariff} onChange={setTaxTariff} />

              <Text style={[styles.label, { color: theme.muted }]}>{pf.family}</Text>
              <RadioList theme={theme} options={familyOptions} value={family} onChange={setFamily} />

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field theme={theme} numeric label={pf.children} value={children} onChangeText={setChildren} keyboardType="number-pad" />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: theme.muted, marginBottom: 4 }]}>{pf.church}</Text>
                  <SegmentedControl
                    theme={theme}
                    compact
                    options={[['no', pf.no], ['yes', pf.yes]]}
                    value={church}
                    onChange={setChurch}
                  />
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

              <Text style={[styles.noteHint, { color: theme.muted }]}>{i.profileNote}</Text>
            </CollapsibleSection>
          </GlassCard>

          {onOpenImport ? (
            <PillButton
              theme={theme}
              variant="ghost"
              icon="upload"
              disabled={busy}
              label={w.backup.onboardingImport}
              onPress={onOpenImport}
            />
          ) : null}
        </View>
      ) : step === 1 ? (
        <View style={styles.stack}>
          <View style={styles.headingBlock}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle, { color: theme.ink }]}>
              {o.incomeTitle}
            </Text>
            <Text style={[styles.subHint, { color: theme.muted }]}>{o.incomeHint}</Text>
          </View>

          <View style={[styles.netHeroCard, { backgroundColor: theme.heroBg ?? '#0f1f38' }]}>
            <Text style={styles.netHeroLabel}>{o.estimatedNet}</Text>
            <Text style={[styles.netHeroVal, TABULAR]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {formatChf(previewNet, lang)}
            </Text>
          </View>

          <GlassCard theme={theme}>
            <View style={styles.stackTight}>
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
                <View style={{ flex: 1.4, minWidth: 0 }}>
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
                <View style={styles.col}>
                  <Text style={[styles.label, { color: theme.muted, marginBottom: 4 }]}>{pf.payments}</Text>
                  <SegmentedControl
                    theme={theme}
                    options={[[12, '12×'], [13, '13×']]}
                    value={payments}
                    onChange={setPayments}
                  />
                </View>
              </View>
            </View>
          </GlassCard>

          <GlassCard theme={theme}>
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
          </GlassCard>
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.headingBlock}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle, { color: theme.ink }]}>
              {o.lifestyleTitle}
            </Text>
            <Text style={[styles.subHint, { color: theme.muted }]}>{o.lifestyleHint}</Text>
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
                      borderColor: active ? theme.accent : (theme.cardBorder ?? theme.line),
                      backgroundColor: active ? theme.accentSoft : theme.panel,
                    },
                  ]}
                >
                  <CategoryBadge iconName={iconName} color={color} theme={theme} size={42} />
                  <View style={styles.col}>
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
        {step > 0 ? (
          <PillButton
            theme={theme}
            variant="secondary"
            icon="chevron-left"
            label={o.back}
            onPress={() => setStep(step - 1)}
            style={{ flex: 1 }}
          />
        ) : null}

        {step < 2 ? (
          <PillButton
            theme={theme}
            variant="primary"
            iconRight="chevron-right"
            label={o.next}
            onPress={() => setStep(step + 1)}
            style={{ flex: 1.6 }}
          />
        ) : (
          <PillButton
            theme={theme}
            variant="primary"
            icon="check"
            disabled={busy}
            label={o.finish}
            onPress={() => onComplete(draftProfile)}
            style={{ flex: 1.6 }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  stackTight: { gap: 12 },
  topBar: {
    minHeight: TOUCH_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cancelText: { fontSize: 15, fontWeight: '600' },
  stepCounter: { fontSize: 13, fontWeight: '600' },
  langWrap: { width: 108 },
  headingBlock: { gap: 4, paddingHorizontal: 2 },
  subHint: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 12, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  col: { flex: 1, minWidth: 0 },
  noteHint: { fontSize: 12, lineHeight: 17 },
  netHeroCard: {
    borderRadius: RADIUS.card,
    padding: 18,
    gap: 4,
  },
  netHeroLabel: { color: 'rgba(255,255,255,0.68)', fontSize: 12.5, fontWeight: '500' },
  netHeroVal: { color: '#ffffff', fontSize: 32, fontWeight: '700', letterSpacing: -0.7 },
  salaryInput: { fontSize: 20, fontWeight: '700', minHeight: 50 },
  modelList: { gap: 10 },
  modelCard: {
    borderWidth: 1.5,
    borderRadius: RADIUS.card,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modelTitle: { fontSize: 16, fontWeight: '600' },
  modelDesc: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  checkCircle: { width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
