import { PayrollSources } from './SettingsInfo';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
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
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';
import { CantonPicker } from './CantonPicker';
import { GlassCard } from './GlassCard';

const TAX_MODES = ['ordinary', 'withholding', 'mixed'];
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

function SegmentedRow({ theme, options, value, onChange }) {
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

export function PayrollEditor({
  theme,
  lang,
  profile,
  currentPeriod,
  busy,
  onSavePayroll,
}) {
  const p = tr(lang).payroll;
  const initialYear = YEARS.includes(Number(currentPeriod.slice(0, 4)))
    ? Number(currentPeriod.slice(0, 4))
    : YEARS[YEARS.length - 1];
  const initialMonth = Number(currentPeriod.slice(5)) || 1;

  const [enabled, setEnabled] = useState(Boolean(profile.payroll?.enabled));
  const [year, setYear] = useState(initialYear);
  const [previewMonth, setPreviewMonth] = useState(initialMonth);
  const [formsByYear, setFormsByYear] = useState(() => {
    const saved = profile.payroll?.years ?? {};
    const out = {};
    for (const y of Object.keys(saved)) {
      out[Number(y)] = yearToForm(saved[y]);
    }
    if (!out[initialYear]) {
      out[initialYear] = yearToForm(defaultPayrollYear(profile));
    }
    return out;
  });
  const [expandedSources, setExpandedSources] = useState({});
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setEnabled(Boolean(profile.payroll?.enabled));
    const saved = profile.payroll?.years ?? {};
    const next = {};
    for (const y of Object.keys(saved)) {
      next[Number(y)] = yearToForm(saved[y]);
    }
    if (!next[initialYear]) {
      next[initialYear] = yearToForm(defaultPayrollYear(profile));
    }
    setYear(initialYear);
    setFormsByYear(next);
    setError('');
    setSavedMsg('');
  }, [profile.id]);

  const currentForm =
    formsByYear[year] ?? yearToForm(defaultPayrollYear(profile));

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
      sources: form.sources.map((src, i) =>
        i === index ? { ...src, ...patch } : src,
      ),
    }));
  }

  function handleSelectYear(nextYear) {
    setYear(nextYear);
    setFormsByYear((prev) =>
      prev[nextYear]
        ? prev
        : { ...prev, [nextYear]: yearToForm(defaultPayrollYear(profile)) },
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
  const isCurrentValid = useMemo(
    () => validPayrollYear(parsedCurrent, year),
    [parsedCurrent, year],
  );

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
        setError(p.invalid);
        return;
      }
      yearsPayload[numericYear] = parsed;
    }
    setError('');
    await onSavePayroll({ enabled, years: clone(yearsPayload) });
    setSavedMsg(p.saved);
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

  const statusLabel = (entry) =>
    p[entry.status === 'exact' && entry.amount === 0 ? 'exactZero' : entry.status] ??
    entry.status;

  return (
    <GlassCard theme={theme}>
      <Text style={[styles.title, { color: theme.ink }]}>{p.title}</Text>

      <View style={styles.switchRow}>
        <Text style={[styles.switchLabel, { color: theme.ink }]}>
          {p.enable}
        </Text>
        <Switch
          value={enabled}
          onValueChange={(val) => {
            setSavedMsg('');
            setEnabled(val);
          }}
          trackColor={{ false: theme.line, true: theme.accentBright }}
          thumbColor={theme.panel}
        />
      </View>

      <Text style={[styles.label, { color: theme.muted }]}>{p.year}</Text>
      <SegmentedRow
        theme={theme}
        options={YEARS.map((y) => [y, String(y)])}
        value={year}
        onChange={handleSelectYear}
      />

      <Text style={[styles.label, { color: theme.muted }]}>{p.month}</Text>
      <SegmentedRow
        theme={theme}
        options={Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)])}
        value={previewMonth}
        onChange={setPreviewMonth}
      />

      <CantonPicker
        theme={theme}
        lang={lang}
        label={p.canton}
        value={currentForm.canton}
        onChange={(canton) =>
          updateCurrentForm((form) => ({ ...form, canton }))
        }
      />

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={[styles.label, { color: theme.muted }]}>
            {p.birthYear}
          </Text>
          <TextInput
            value={currentForm.birthYear}
            onChangeText={(birthYear) =>
              updateCurrentForm((form) => ({ ...form, birthYear }))
            }
            placeholder="1990"
            placeholderTextColor={theme.muted}
            keyboardType="number-pad"
            style={inputStyle}
          />
        </View>
        <View style={styles.col}>
          <Text style={[styles.label, { color: theme.muted }]}>
            {p.referenceMonth}
          </Text>
          <TextInput
            value={currentForm.referenceMonth}
            onChangeText={(referenceMonth) =>
              updateCurrentForm((form) => ({ ...form, referenceMonth }))
            }
            placeholder="YYYY-MM"
            placeholderTextColor={theme.muted}
            style={inputStyle}
          />
        </View>
      </View>
      <Text style={[styles.hint, { color: theme.muted }]}>
        {p.referenceHint}
      </Text>

      <Text style={[styles.label, { color: theme.muted }]}>{p.taxMode}</Text>
      <SegmentedRow
        theme={theme}
        options={[
          ['ordinary', p.ordinaryMode],
          ['withholding', p.withholdingMode],
          ['mixed', p.mixed],
        ]}
        value={currentForm.taxMode}
        onChange={(taxMode) =>
          updateCurrentForm((form) => ({ ...form, taxMode }))
        }
      />

      {currentForm.taxMode !== 'withholding' ? (
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.muted }]}>
              {p.ordinary}
            </Text>
            <TextInput
              value={currentForm.ordinary}
              onChangeText={(ordinary) =>
                updateCurrentForm((form) => ({ ...form, ordinary }))
              }
              placeholder="—"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              style={inputStyle}
            />
          </View>
          {currentForm.taxMode === 'mixed' ? (
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {p.credit}
              </Text>
              <TextInput
                value={currentForm.credit}
                onChangeText={(credit) =>
                  updateCurrentForm((form) => ({ ...form, credit }))
                }
                placeholder="0"
                placeholderTextColor={theme.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <Text style={[styles.hint, { color: theme.muted }]}>{p.note}</Text>

      <Text style={[styles.sectionTitle, { color: theme.ink }]}>
        {p.sources} ({currentForm.sources.length})
      </Text>
      <Text style={[styles.hint, { color: theme.muted }]}>
        {p.deductionsHint}
      </Text>

      {currentForm.sources.map((src, index) => {
        const isExpanded = Boolean(expandedSources[index]);
        return (
          <View
            key={index}
            style={[
              styles.sourceBox,
              { borderColor: theme.line, backgroundColor: theme.bg },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sourceHeader, { color: theme.ink }]}>
                {p.sourceLabel} #{index + 1}
              </Text>
              {currentForm.sources.length > 1 ? (
                <Pressable onPress={() => handleRemoveSource(index)}>
                  <Text style={[styles.removeText, { color: theme.danger }]}>
                    {p.remove}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={[styles.label, { color: theme.muted }]}>{p.type}</Text>
            <SegmentedRow
              theme={theme}
              options={TYPES.map((t) => [t, p[t]])}
              value={src.type}
              onChange={(type) => updateSource(index, { type })}
            />

            <Text style={[styles.label, { color: theme.muted }]}>{p.mode}</Text>
            <SegmentedRow
              theme={theme}
              options={[
                ['gross', p.gross],
                ['net', p.net],
              ]}
              value={src.mode}
              onChange={(mode) => updateSource(index, { mode })}
            />

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {p.amount}
                </Text>
                <TextInput
                  value={src.amount}
                  onChangeText={(amount) => updateSource(index, { amount })}
                  keyboardType="decimal-pad"
                  style={inputStyle}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.muted }]}>
                  {p.extraMonth}
                </Text>
                <TextInput
                  value={src.extraMonth}
                  onChangeText={(extraMonth) =>
                    updateSource(index, { extraMonth })
                  }
                  keyboardType="number-pad"
                  style={inputStyle}
                />
              </View>
            </View>

            <Pressable
              onPress={() =>
                setExpandedSources((prev) => ({
                  ...prev,
                  [index]: !prev[index],
                }))
              }
              style={[styles.expandBtn, { backgroundColor: theme.soft }]}
            >
              <Text style={[styles.expandText, { color: theme.ink }]}>
                {isExpanded ? '▾ ' : '▸ '}
                {p.advanced}
              </Text>
            </Pressable>

            {isExpanded ? (
              <View style={styles.advancedBox}>
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {p.hours}
                    </Text>
                    <TextInput
                      value={src.hours}
                      onChangeText={(hours) => updateSource(index, { hours })}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {p.withholding}
                    </Text>
                    <TextInput
                      value={src.withholding}
                      onChangeText={(withholding) =>
                        updateSource(index, { withholding })
                      }
                      placeholder="—"
                      placeholderTextColor={theme.muted}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                </View>

                <Text style={[styles.label, { color: theme.muted }]}>
                  {p.extraTax}
                </Text>
                <TextInput
                  value={src.extraTax}
                  onChangeText={(extraTax) => updateSource(index, { extraTax })}
                  placeholder="—"
                  placeholderTextColor={theme.muted}
                  keyboardType="decimal-pad"
                  style={inputStyle}
                />

                {OVERRIDE_KEYS.map((key) => (
                  <View key={key}>
                    <Text style={[styles.label, { color: theme.muted }]}>
                      {p[key]} · {p.override}
                    </Text>
                    <TextInput
                      value={src[key]}
                      onChangeText={(val) => updateSource(index, { [key]: val })}
                      placeholder="Auto"
                      placeholderTextColor={theme.muted}
                      keyboardType="decimal-pad"
                      style={inputStyle}
                    />
                  </View>
                ))}

                {[
                  ['smallExempt', p.smallExempt],
                  ['retirementAllowance', p.retirementAllowance],
                  ['selfMinimumCovered', p.selfMinimumCovered],
                ].map(([flag, label]) => (
                  <View key={flag} style={styles.switchRow}>
                    <Text style={[styles.flagLabel, { color: theme.ink }]}>
                      {label}
                    </Text>
                    <Switch
                      value={src[flag]}
                      onValueChange={(val) =>
                        updateSource(index, { [flag]: val })
                      }
                      trackColor={{ false: theme.line, true: theme.accentBright }}
                      thumbColor={theme.panel}
                    />
                  </View>
                ))}

                <Pressable
                  onPress={() => handleResetAuto(index)}
                  style={[styles.secondaryBtn, { backgroundColor: theme.soft }]}
                >
                  <Text style={[styles.secondaryText, { color: theme.ink }]}>
                    {p.automatic}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}

      {currentForm.sources.length < 30 ? (
        <Pressable
          onPress={handleAddSource}
          style={[styles.secondaryBtn, { backgroundColor: theme.soft }]}
        >
          <Text style={[styles.secondaryText, { color: theme.accent }]}>
            {p.add}
          </Text>
        </Pressable>
      ) : null}

      {error ? (
        <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
      ) : null}
      {savedMsg ? (
        <Text style={[styles.savedText, { color: theme.positive }]}>
          {savedMsg}
        </Text>
      ) : null}

      <Pressable
        disabled={busy}
        onPress={handleSave}
        style={[
          styles.primaryBtn,
          { backgroundColor: theme.accent, opacity: busy ? 0.5 : 1 },
        ]}
      >
        <Text style={[styles.primaryBtnText, { color: theme.onAccent }]}>
          {p.save}
        </Text>
      </Pressable>

      {previewReport ? (
        <View
          style={[
            styles.previewBox,
            { borderColor: theme.line, backgroundColor: theme.bg },
          ]}
        >
          <Text style={[styles.previewHeader, { color: theme.ink }]}>
            {p.preview} · {previewReport.year}-{String(previewMonth).padStart(2, '0')}{' '}
            ({previewReport.canton} · {previewReport.version})
          </Text>
          {[
            [p.gross, previewReport.gross],
            [p.net, previewReport.net],
            [p.averageGross, previewReport.averageGross],
            [p.averageNet, previewReport.averageNet],
          ].map(([label, val]) => (
            <View key={label} style={styles.previewRow}>
              <Text style={[styles.previewLabel, { color: theme.muted }]}>
                {label}
              </Text>
              <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>
                {formatChf(val, lang)}
              </Text>
            </View>
          ))}
          {DEDUCTIONS.map((key) => {
            const entry = previewReport.amounts[key];
            return (
              <View key={key} style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: theme.muted }]}>
                  {p[key]} · {statusLabel(entry)}
                </Text>
                <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>
                  {formatChf(entry.amount, lang)}
                </Text>
              </View>
            );
          })}
          {previewReport.amounts.bvg.status === 'estimate' ? (
            <Text style={[styles.hint, { color: theme.muted }]}>
              {p.bvgRiskHint}
            </Text>
          ) : null}
          <View style={styles.previewRow}>
            <Text style={[styles.previewLabel, { color: theme.muted }]}>
              {p.reserve} · {statusLabel(previewReport.reserve)}
            </Text>
            <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>
              {formatChf(previewReport.reserve.amount, lang)}
            </Text>
          </View>
          {previewReport.reserve.amount === null ? (
            <Text style={[styles.warnText, { color: theme.amber }]}>
              {p.incomplete}
            </Text>
          ) : null}
        </View>
      ) : null}
      <PayrollSources {...{theme,lang}} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 14 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  hint: { fontSize: 11, marginTop: 4, lineHeight: 16 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginVertical: 6,
  },
  switchLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  flagLabel: { flex: 1, fontSize: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  sourceBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sourceHeader: { fontSize: 14, fontWeight: '700' },
  removeText: { fontSize: 12, fontWeight: '700' },
  expandBtn: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
  },
  expandText: { fontSize: 12, fontWeight: '700' },
  advancedBox: { marginTop: 6 },
  secondaryBtn: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  secondaryText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  errorText: { fontSize: 12, marginTop: 8, fontWeight: '600' },
  savedText: { fontSize: 12, marginTop: 8, fontWeight: '600' },
  previewBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 6,
  },
  previewHeader: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewLabel: { fontSize: 12, flex: 1 },
  previewVal: { fontSize: 13, fontWeight: '700' },
  warnText: { fontSize: 12, fontWeight: '600', marginTop: 4 },
});
