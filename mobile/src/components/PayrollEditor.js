import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  DEDUCTIONS,
  TYPES,
  YEARS,
  defaultPayrollYear,
  defaultSource,
  payrollForMonth,
  validPayrollYear,
} from '../core';
import { haptics } from '../haptics';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';
import { CantonPicker } from './CantonPicker';
import { CollapsibleSection, PillButton, SegmentedControl } from './DesignSystem';
import { GlassCard } from './GlassCard';
import { AppIcon } from './Icons';
import { Field } from './NativeForm';
import { PayrollSources } from './SettingsInfo';

const OVERRIDE_KEYS = ['ahvIveo', 'alv', 'bvg', 'nbu', 'other'];
const clone = (value) => JSON.parse(JSON.stringify(value));

function parseOptionalChf(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return null;
  const num = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return NaN;
  return Math.round(num * 100);
}

function parseOptionalInt(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isInteger(num) ? num : NaN;
}

function formatOptionalChf(rappen) {
  return rappen === null || rappen === undefined ? '' : String(rappen / 100);
}

function sourceToForm(src) {
  return {
    type: src.type,
    mode: src.mode,
    amount: formatOptionalChf(src.amount),
    extraMonth: String(src.extraMonth ?? 0),
    hours: String(src.hours ?? 42),
    withholding: formatOptionalChf(src.withholding),
    extraTax: formatOptionalChf(src.extraTax),
    ahvIveo: formatOptionalChf(src.ahvIveo),
    alv: formatOptionalChf(src.alv),
    bvg: formatOptionalChf(src.bvg),
    nbu: formatOptionalChf(src.nbu),
    other: formatOptionalChf(src.other),
    smallExempt: Boolean(src.smallExempt),
    retirementAllowance: src.retirementAllowance !== false,
    selfMinimumCovered: Boolean(src.selfMinimumCovered),
  };
}

function yearToForm(entry) {
  return {
    canton: entry.canton,
    birthYear: entry.birthYear === null ? '' : String(entry.birthYear),
    referenceMonth: entry.referenceMonth ?? '',
    taxMode: entry.taxMode,
    ordinary: formatOptionalChf(entry.ordinary),
    credit: formatOptionalChf(entry.credit),
    sources: entry.sources.map(sourceToForm),
  };
}

function formToYear(form) {
  return {
    canton: form.canton,
    birthYear: parseOptionalInt(form.birthYear),
    referenceMonth: form.referenceMonth.trim() || null,
    taxMode: form.taxMode,
    ordinary: parseOptionalChf(form.ordinary),
    credit: parseOptionalChf(form.credit),
    sources: form.sources.map((src) => ({
      type: src.type,
      mode: src.mode,
      amount: parseOptionalChf(src.amount),
      extraMonth: Number(src.extraMonth === '' ? 0 : src.extraMonth),
      hours: Number(String(src.hours).replace(',', '.')),
      withholding: parseOptionalChf(src.withholding),
      extraTax: parseOptionalChf(src.extraTax),
      ahvIveo: parseOptionalChf(src.ahvIveo),
      alv: parseOptionalChf(src.alv),
      bvg: parseOptionalChf(src.bvg),
      nbu: parseOptionalChf(src.nbu),
      other: parseOptionalChf(src.other),
      smallExempt: Boolean(src.smallExempt),
      retirementAllowance: Boolean(src.retirementAllowance),
      selfMinimumCovered: Boolean(src.selfMinimumCovered),
    })),
  };
}

export function PayrollEditor({
  theme,
  lang,
  profile,
  currentPeriod,
  busy,
  onSavePayroll,
}) {
  const p = tr(lang).payroll;
  const ru = lang === 'ru';
  const initialYear = YEARS.includes(Number(currentPeriod.slice(0, 4)))
    ? Number(currentPeriod.slice(0, 4))
    : YEARS[YEARS.length - 1];
  const initialMonth = Number(currentPeriod.slice(5)) || 1;

  const [expanded, setExpanded] = useState(false);
  const [enabled, setEnabled] = useState(Boolean(profile.payroll?.enabled));
  const [year, setYear] = useState(initialYear);
  const [previewMonth, setPreviewMonth] = useState(initialMonth);
  const [formsByYear, setFormsByYear] = useState(() => {
    const saved = profile.payroll?.years ?? {};
    const out = {};
    for (const y of Object.keys(saved)) out[Number(y)] = yearToForm(saved[y]);
    if (!out[initialYear]) out[initialYear] = yearToForm(defaultPayrollYear(profile));
    return out;
  });
  const [expandedSources, setExpandedSources] = useState({});
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setEnabled(Boolean(profile.payroll?.enabled));
    const saved = profile.payroll?.years ?? {};
    const next = {};
    for (const y of Object.keys(saved)) next[Number(y)] = yearToForm(saved[y]);
    if (!next[initialYear]) next[initialYear] = yearToForm(defaultPayrollYear(profile));
    setYear(initialYear);
    setFormsByYear(next);
    setError('');
    setSavedMsg('');
  }, [profile.id]);

  const currentForm = formsByYear[year] ?? yearToForm(defaultPayrollYear(profile));

  function updateCurrentForm(updater) {
    setSavedMsg('');
    setFormsByYear((prev) => {
      const base = prev[year] ?? yearToForm(defaultPayrollYear(profile));
      return { ...prev, [year]: updater(base) };
    });
  }

  function updateSource(index, patch) {
    updateCurrentForm((form) => ({
      ...form,
      sources: form.sources.map((src, i) => (i === index ? { ...src, ...patch } : src)),
    }));
  }

  function handleSelectYear(nextYear) {
    setYear(nextYear);
    setFormsByYear((prev) =>
      prev[nextYear] ? prev : { ...prev, [nextYear]: yearToForm(defaultPayrollYear(profile)) },
    );
  }

  function handleAddSource() {
    updateCurrentForm((form) =>
      form.sources.length >= 30
        ? form
        : { ...form, sources: [...form.sources, sourceToForm(defaultSource())] },
    );
  }

  function handleRemoveSource(index) {
    updateCurrentForm((form) =>
      form.sources.length <= 1
        ? form
        : { ...form, sources: form.sources.filter((_, i) => i !== index) },
    );
  }

  function handleResetAuto(index) {
    updateSource(index, { ahvIveo: '', alv: '', bvg: '', nbu: '' });
  }

  const parsedCurrent = useMemo(() => formToYear(currentForm), [currentForm]);
  const isCurrentValid = useMemo(() => validPayrollYear(parsedCurrent, year), [parsedCurrent, year]);

  const previewReport = useMemo(() => {
    if (!isCurrentValid) return null;
    const period = `${year}-${String(previewMonth).padStart(2, '0')}`;
    return payrollForMonth(
      { payroll: { enabled: true, years: { [year]: parsedCurrent } } },
      period,
    );
  }, [isCurrentValid, parsedCurrent, year, previewMonth]);

  async function handleSave() {
    const yearsPayload = {};
    for (const [yKey, form] of Object.entries(formsByYear)) {
      const numericYear = Number(yKey);
      const parsed = formToYear(form);
      if (!validPayrollYear(parsed, numericYear)) {
        haptics.error();
        setError(p.invalid);
        return;
      }
      yearsPayload[numericYear] = parsed;
    }
    setError('');
    await onSavePayroll({ enabled, years: clone(yearsPayload) });
    setSavedMsg(p.saved);
  }

  const statusLabel = (entry) =>
    p[entry.status === 'exact' && entry.amount === 0 ? 'exactZero' : entry.status] ?? entry.status;

  const summaryBadge = enabled
    ? `${year} · ${currentForm.canton} · ${currentForm.sources.length}`
    : (ru ? 'Выкл.' : 'Aus');

  return (
    <GlassCard theme={theme}>
      <CollapsibleSection
        theme={theme}
        title={p.title}
        subtitle={enabled ? (ru ? 'Активна · заменяет базовую модель' : 'Aktiv · ersetzt Basismodell') : (ru ? 'Базовая модель активна' : 'Basismodell aktiv')}
        badge={summaryBadge}
        icon="taxes"
        expanded={expanded}
        onToggle={setExpanded}
      >
        <View style={styles.stack}>
          <View style={[styles.switchRow, { backgroundColor: theme.soft }]}>
            <Text style={[styles.switchLabel, { color: theme.ink }]}>{p.enable}</Text>
            <Switch
              value={enabled}
              onValueChange={(val) => {
                haptics.selection();
                setSavedMsg('');
                setEnabled(val);
              }}
              trackColor={{ false: theme.line, true: theme.accentBright }}
              thumbColor={theme.surfaceElevated ?? theme.panel}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.muted }]}>{p.year}</Text>
            <SegmentedControl
              theme={theme}
              compact
              options={YEARS.map((y) => [y, String(y)])}
              value={year}
              onChange={handleSelectYear}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.muted }]}>{p.month}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.monthStrip}>
              {Array.from({ length: 12 }, (_, idx) => {
                const m = idx + 1;
                const active = m === previewMonth;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      haptics.selection();
                      setPreviewMonth(m);
                    }}
                    style={[
                      styles.monthChip,
                      { backgroundColor: active ? theme.accent : theme.soft },
                    ]}
                  >
                    <Text style={[styles.monthChipText, TABULAR, { color: active ? theme.onAccent : theme.ink }]}>
                      {String(m).padStart(2, '0')}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <CantonPicker
            theme={theme}
            lang={lang}
            label={p.canton}
            value={currentForm.canton}
            onChange={(canton) => updateCurrentForm((form) => ({ ...form, canton }))}
          />

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Field
                theme={theme}
                numeric
                label={p.birthYear}
                value={currentForm.birthYear}
                onChangeText={(birthYear) => updateCurrentForm((form) => ({ ...form, birthYear }))}
                placeholder="1990"
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.col}>
              <Field
                theme={theme}
                numeric
                label={p.referenceMonth}
                value={currentForm.referenceMonth}
                onChangeText={(referenceMonth) => updateCurrentForm((form) => ({ ...form, referenceMonth }))}
                placeholder="YYYY-MM"
              />
            </View>
          </View>
          <Text style={[styles.hint, { color: theme.muted }]}>{p.referenceHint}</Text>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.muted }]}>{p.taxMode}</Text>
            <SegmentedControl
              theme={theme}
              compact
              options={[
                ['ordinary', p.ordinaryMode],
                ['withholding', p.withholdingMode],
                ['mixed', p.mixed],
              ]}
              value={currentForm.taxMode}
              onChange={(taxMode) => updateCurrentForm((form) => ({ ...form, taxMode }))}
            />
          </View>

          {currentForm.taxMode !== 'withholding' ? (
            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Field
                  theme={theme}
                  numeric
                  label={p.ordinary}
                  value={currentForm.ordinary}
                  onChangeText={(ordinary) => updateCurrentForm((form) => ({ ...form, ordinary }))}
                  placeholder="—"
                  keyboardType="decimal-pad"
                />
              </View>
              {currentForm.taxMode === 'mixed' ? (
                <View style={styles.col}>
                  <Field
                    theme={theme}
                    numeric
                    label={p.credit}
                    value={currentForm.credit}
                    onChangeText={(credit) => updateCurrentForm((form) => ({ ...form, credit }))}
                    placeholder="0"
                    keyboardType="decimal-pad"
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          <Text style={[styles.hint, { color: theme.muted }]}>{p.note}</Text>

          <Text style={[styles.sectionTitle, { color: theme.ink }]}>
            {p.sources} ({currentForm.sources.length})
          </Text>
          <Text style={[styles.hint, { color: theme.muted }]}>{p.deductionsHint}</Text>

          {currentForm.sources.map((src, index) => {
            const isExpanded = Boolean(expandedSources[index]);
            return (
              <View
                key={index}
                style={[styles.sourceBox, { borderColor: theme.line, backgroundColor: theme.panel }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.sourceHeader, { color: theme.ink }]}>
                    {p.sourceLabel} #{index + 1}
                  </Text>
                  {currentForm.sources.length > 1 ? (
                    <PillButton
                      theme={theme}
                      compact
                      variant="danger"
                      icon="trash"
                      accessibilityLabel={p.remove}
                      onPress={() => handleRemoveSource(index)}
                    />
                  ) : null}
                </View>

                <View style={styles.chipRow}>
                  {TYPES.map((t) => (
                    <PillButton
                      key={t}
                      theme={theme}
                      compact
                      selected={src.type === t}
                      label={p[t]}
                      onPress={() => updateSource(index, { type: t })}
                    />
                  ))}
                </View>

                <SegmentedControl
                  theme={theme}
                  compact
                  options={[['gross', p.gross], ['net', p.net]]}
                  value={src.mode}
                  onChange={(mode) => updateSource(index, { mode })}
                />

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Field
                      theme={theme}
                      numeric
                      label={p.amount}
                      value={src.amount}
                      onChangeText={(amount) => updateSource(index, { amount })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.col}>
                    <Field
                      theme={theme}
                      numeric
                      label={p.extraMonth}
                      value={src.extraMonth}
                      onChangeText={(extraMonth) => updateSource(index, { extraMonth })}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>

                <CollapsibleSection
                  theme={theme}
                  title={p.advanced}
                  icon="sliders"
                  expanded={isExpanded}
                  onToggle={(val) => setExpandedSources((prev) => ({ ...prev, [index]: val }))}
                >
                  <View style={styles.twoCol}>
                    <View style={styles.col}>
                      <Field theme={theme} numeric label={p.hours} value={src.hours} onChangeText={(hours) => updateSource(index, { hours })} keyboardType="decimal-pad" />
                    </View>
                    <View style={styles.col}>
                      <Field theme={theme} numeric label={p.withholding} value={src.withholding} onChangeText={(withholding) => updateSource(index, { withholding })} placeholder="—" keyboardType="decimal-pad" />
                    </View>
                  </View>
                  <Field theme={theme} numeric label={p.extraTax} value={src.extraTax} onChangeText={(extraTax) => updateSource(index, { extraTax })} placeholder="—" keyboardType="decimal-pad" />

                  <View style={styles.twoColWrap}>
                    {OVERRIDE_KEYS.map((key) => (
                      <View key={key} style={styles.halfWrap}>
                        <Field
                          theme={theme}
                          numeric
                          label={`${p[key]} · ${p.override}`}
                          value={src[key]}
                          onChangeText={(val) => updateSource(index, { [key]: val })}
                          placeholder="Auto"
                          keyboardType="decimal-pad"
                        />
                      </View>
                    ))}
                  </View>

                  {[
                    ['smallExempt', p.smallExempt],
                    ['retirementAllowance', p.retirementAllowance],
                    ['selfMinimumCovered', p.selfMinimumCovered],
                  ].map(([flag, label]) => (
                    <View key={flag} style={[styles.switchRow, { backgroundColor: theme.soft }]}>
                      <Text style={[styles.flagLabel, { color: theme.ink }]}>{label}</Text>
                      <Switch
                        value={src[flag]}
                        onValueChange={(val) => {
                          haptics.selection();
                          updateSource(index, { [flag]: val });
                        }}
                        trackColor={{ false: theme.line, true: theme.accentBright }}
                        thumbColor={theme.surfaceElevated ?? theme.panel}
                      />
                    </View>
                  ))}

                  <PillButton
                    theme={theme}
                    compact
                    variant="secondary"
                    icon="refresh"
                    label={p.automatic}
                    onPress={() => handleResetAuto(index)}
                  />
                </CollapsibleSection>
              </View>
            );
          })}

          {currentForm.sources.length < 30 ? (
            <PillButton theme={theme} variant="tinted" icon="plus" label={p.add.replace(/^\+\s*/, '')} onPress={handleAddSource} />
          ) : null}

          {error ? (
            <View style={[styles.alertBox, { backgroundColor: theme.dangerSoft }]}>
              <AppIcon name="alert" size={16} color={theme.danger} />
              <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
            </View>
          ) : null}
          {savedMsg ? <Text style={[styles.savedText, { color: theme.positive }]}>{savedMsg}</Text> : null}

          <PillButton theme={theme} variant="primary" icon="check" disabled={busy} label={p.save} onPress={handleSave} />

          {previewReport ? (
            <View style={[styles.previewBox, { borderColor: theme.line, backgroundColor: theme.soft }]}>
              <Text style={[styles.previewHeader, TABULAR, { color: theme.ink }]}>
                {p.preview} · {previewReport.year}-{String(previewMonth).padStart(2, '0')} ({previewReport.canton} · {previewReport.version})
              </Text>
              {[
                [p.gross, previewReport.gross],
                [p.net, previewReport.net],
                [p.averageGross, previewReport.averageGross],
                [p.averageNet, previewReport.averageNet],
              ].map(([label, val]) => (
                <View key={label} style={styles.previewRow}>
                  <Text style={[styles.previewLabel, { color: theme.muted }]}>{label}</Text>
                  <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>{formatChf(val, lang)}</Text>
                </View>
              ))}
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              {DEDUCTIONS.map((key) => {
                const entry = previewReport.amounts[key];
                return (
                  <View key={key} style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: theme.muted }]}>
                      {p[key]} · {statusLabel(entry)}
                    </Text>
                    <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>{formatChf(entry.amount, lang)}</Text>
                  </View>
                );
              })}
              {previewReport.amounts.bvg.status === 'estimate' ? (
                <Text style={[styles.hint, { color: theme.muted }]}>{p.bvgRiskHint}</Text>
              ) : null}
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: theme.ink, fontWeight: '700' }]}>
                  {p.reserve} · {statusLabel(previewReport.reserve)}
                </Text>
                <Text style={[styles.previewVal, TABULAR, { color: theme.accent }]}>
                  {formatChf(previewReport.reserve.amount, lang)}
                </Text>
              </View>
              {previewReport.reserve.amount === null ? (
                <Text style={[styles.warnText, { color: theme.amber }]}>{p.incomplete}</Text>
              ) : null}
            </View>
          ) : null}

          <PayrollSources {...{ theme, lang }} />
        </View>
      </CollapsibleSection>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  fieldGroup: { gap: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  label: { fontSize: 12, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 17 },
  switchRow: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  switchLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  flagLabel: { flex: 1, fontSize: 12, fontWeight: '500' },
  monthStrip: { gap: 6, paddingVertical: 2 },
  monthChip: {
    width: 44,
    height: 40,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthChipText: { fontSize: 13, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  twoColWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  halfWrap: { flexBasis: '46%', flexGrow: 1 },
  sourceBox: { borderWidth: 1, borderRadius: RADIUS.md, padding: 12, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sourceHeader: { fontSize: 14, fontWeight: '700' },
  alertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  errorText: { flex: 1, fontSize: 12, fontWeight: '600' },
  savedText: { fontSize: 12, fontWeight: '700' },
  previewBox: { padding: 14, borderRadius: RADIUS.md, borderWidth: 1, gap: 6 },
  previewHeader: { fontSize: 13, fontWeight: '800', marginBottom: 4 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  previewLabel: { fontSize: 12, flex: 1 },
  previewVal: { fontSize: 13, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  warnText: { fontSize: 12, fontWeight: '700', marginTop: 4 },
});
