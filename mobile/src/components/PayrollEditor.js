import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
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
import { formatMonthLong } from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';
import { CantonPicker } from './CantonPicker';
import {
  BottomSheet,
  CollapsibleSection,
  ListRow,
  PillButton,
  RadioList,
  SectionHeaderRow,
  SegmentedControl,
} from './DesignSystem';
import { GlassCard } from './GlassCard';
import { AppIcon, CategoryBadge } from './Icons';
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

function SourceEditorSheet({ theme, lang, source, index, canDelete, onSave, onDelete, onClose }) {
  const p = tr(lang).payroll;
  const ru = lang === 'ru';
  const [draft, setDraft] = useState(() => ({ ...source }));
  const patch = (fields) => setDraft((prev) => ({ ...prev, ...fields }));

  const typeOptions = useMemo(() => TYPES.map((t) => [t, p[t]]), [p]);

  return (
    <BottomSheet
      visible
      theme={theme}
      title={`${p.sourceLabel} #${index + 1}`}
      onClose={onClose}
      closeLabel={ru ? 'Отмена' : 'Abbrechen'}
      footer={
        <>
          <PillButton theme={theme} variant="secondary" label={ru ? 'Отмена' : 'Abbrechen'} onPress={onClose} style={{ flex: 1 }} />
          <PillButton theme={theme} variant="primary" label={ru ? 'Готово' : 'Fertig'} onPress={() => onSave(draft)} style={{ flex: 1.3 }} />
        </>
      }
    >
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{ru ? 'Тип занятости' : 'Beschäftigungsart'}</Text>
        <RadioList theme={theme} options={typeOptions} value={draft.type} onChange={(type) => patch({ type })} />
      </View>

      <SegmentedControl
        theme={theme}
        compact
        options={[['gross', p.gross], ['net', p.net]]}
        value={draft.mode}
        onChange={(mode) => patch({ mode })}
      />

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Field
            theme={theme}
            numeric
            label={p.amount}
            value={draft.amount}
            onChangeText={(amount) => patch({ amount })}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.col}>
          <Field
            theme={theme}
            numeric
            label={p.extraMonth}
            value={draft.extraMonth}
            onChangeText={(extraMonth) => patch({ extraMonth })}
            keyboardType="number-pad"
          />
        </View>
      </View>

      <CollapsibleSection theme={theme} title={p.advanced} icon="sliders">
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Field theme={theme} numeric label={p.hours} value={draft.hours} onChangeText={(hours) => patch({ hours })} keyboardType="decimal-pad" />
          </View>
          <View style={styles.col}>
            <Field theme={theme} numeric label={p.withholding} value={draft.withholding} onChangeText={(withholding) => patch({ withholding })} placeholder="—" keyboardType="decimal-pad" />
          </View>
        </View>
        <Field theme={theme} numeric label={p.extraTax} value={draft.extraTax} onChangeText={(extraTax) => patch({ extraTax })} placeholder="—" keyboardType="decimal-pad" />

        <View style={styles.twoColWrap}>
          {OVERRIDE_KEYS.map((key) => (
            <View key={key} style={styles.halfWrap}>
              <Field
                theme={theme}
                numeric
                label={`${p[key]} · ${p.override}`}
                value={draft[key]}
                onChangeText={(val) => patch({ [key]: val })}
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
              value={draft[flag]}
              onValueChange={(val) => {
                haptics.selection();
                patch({ [flag]: val });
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
          onPress={() => patch({ ahvIveo: '', alv: '', bvg: '', nbu: '' })}
        />
      </CollapsibleSection>

      {canDelete ? (
        <PillButton
          theme={theme}
          variant="danger"
          icon="trash"
          label={p.remove}
          onPress={onDelete}
        />
      ) : null}
    </BottomSheet>
  );
}

export function PayrollEditor({
  theme,
  lang,
  profile,
  currentPeriod,
  busy,
  standalone = true,
  onSavePayroll,
}) {
  const p = tr(lang).payroll;
  const ru = lang === 'ru';
  const initialYear = YEARS.includes(Number(currentPeriod.slice(0, 4)))
    ? Number(currentPeriod.slice(0, 4))
    : YEARS[YEARS.length - 1];
  const initialMonth = Number(currentPeriod.slice(5)) || 1;

  const [section, setSection] = useState('income');
  const [enabled, setEnabled] = useState(Boolean(profile.payroll?.enabled));
  const [year, setYear] = useState(initialYear);
  const [previewMonth, setPreviewMonth] = useState(initialMonth);
  const [editingSourceIdx, setEditingSourceIdx] = useState(null);
  const [formsByYear, setFormsByYear] = useState(() => {
    const saved = profile.payroll?.years ?? {};
    const out = {};
    for (const y of Object.keys(saved)) out[Number(y)] = yearToForm(saved[y]);
    if (!out[initialYear]) out[initialYear] = yearToForm(defaultPayrollYear(profile));
    return out;
  });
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
    setEditingSourceIdx(null);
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

  function handleSelectYear(nextYear) {
    setYear(nextYear);
    setSavedMsg('');
    setFormsByYear((prev) =>
      prev[nextYear] ? prev : { ...prev, [nextYear]: yearToForm(defaultPayrollYear(profile)) },
    );
  }

  function handleAddSource() {
    if (currentForm.sources.length >= 30) return;
    const nextIndex = currentForm.sources.length;
    updateCurrentForm((form) => ({
      ...form,
      sources: [...form.sources, sourceToForm(defaultSource())],
    }));
    setEditingSourceIdx(nextIndex);
  }

  const parsedCurrent = useMemo(() => formToYear(currentForm), [currentForm]);
  const isCurrentValid = useMemo(() => validPayrollYear(parsedCurrent, year), [parsedCurrent, year]);
  const monthKey = `${year}-${String(previewMonth).padStart(2, '0')}`;

  const previewReport = useMemo(() => {
    if (!isCurrentValid) return null;
    return payrollForMonth(
      { payroll: { enabled: true, years: { [year]: parsedCurrent } } },
      monthKey,
    );
  }, [isCurrentValid, parsedCurrent, year, monthKey]);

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
    const ok = await onSavePayroll({ enabled, years: clone(yearsPayload) });
    if (ok) setSavedMsg(p.saved);
  }

  const statusLabel = (entry) =>
    p[entry.status === 'exact' && entry.amount === 0 ? 'exactZero' : entry.status] ?? entry.status;

  const taxModeOptions = useMemo(
    () => [
      ['ordinary', p.ordinaryMode],
      ['withholding', p.withholdingMode],
      ['mixed', p.mixed],
    ],
    [p.ordinaryMode, p.withholdingMode, p.mixed],
  );

  function stepPreviewMonth(delta) {
    haptics.selection();
    setPreviewMonth((m) => {
      const next = m + delta;
      if (next < 1) return 12;
      if (next > 12) return 1;
      return next;
    });
  }

  const editingSource = editingSourceIdx !== null ? currentForm.sources[editingSourceIdx] : null;

  return (
    <View style={styles.stack}>
      {/* Live Preview Hero Card */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.heroBg ?? '#0f1f38' },
        ]}
      >
        <View style={styles.heroTopRow}>
          <Text style={styles.heroKicker} numberOfLines={1}>
            {formatMonthLong(monthKey, lang)}
          </Text>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: enabled ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255,255,255,0.14)' },
            ]}
          >
            <Text style={[styles.statusPillText, { color: enabled ? '#86efac' : 'rgba(255,255,255,0.85)' }]}>
              {enabled ? `${ru ? 'Активна' : 'Aktiv'} · ${year}` : (ru ? 'Базовая модель' : 'Basismodell')}
            </Text>
          </View>
        </View>

        <Text style={styles.heroSubLabel}>{p.net}</Text>
        <Text style={[styles.heroNet, TABULAR]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {previewReport ? formatChf(previewReport.net, lang) : '—'}
        </Text>

        <View style={styles.heroMetricsRow}>
          <View style={styles.heroMetric}>
            <Text style={styles.heroMetricLabel} numberOfLines={1}>{p.gross}</Text>
            <Text style={[styles.heroMetricVal, TABULAR]} numberOfLines={1}>
              {previewReport ? formatChf(previewReport.gross, lang) : '—'}
            </Text>
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetric}>
            <Text style={styles.heroMetricLabel} numberOfLines={1}>{p.reserve}</Text>
            <Text style={[styles.heroMetricVal, TABULAR]} numberOfLines={1}>
              {previewReport ? formatChf(previewReport.reserve.amount, lang) : '—'}
            </Text>
          </View>
        </View>
      </View>

      {/* Enable toggle card */}
      <GlassCard theme={theme} padded={false}>
        <View style={styles.enableRow}>
          <View style={styles.col}>
            <Text style={[styles.enableTitle, { color: theme.ink }]}>{p.enable}</Text>
            <Text style={[styles.enableSub, { color: theme.muted }]}>
              {enabled
                ? (ru ? 'Заменяет базовую модель дохода' : 'Ersetzt das Basismodell')
                : (ru ? 'Сейчас используется базовая модель' : 'Derzeit gilt das Basismodell')}
            </Text>
          </View>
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
      </GlassCard>

      {/* 3-tab Segmented Studio */}
      <SegmentedControl
        theme={theme}
        options={[
          ['income', ru ? 'Доходы' : 'Einkommen'],
          ['tax', ru ? 'Налоги' : 'Steuern'],
          ['preview', ru ? 'Расчёт' : 'Vorschau'],
        ]}
        value={section}
        onChange={setSection}
      />

      {section === 'income' ? (
        <View style={styles.groupBlock}>
          <SectionHeaderRow
            theme={theme}
            title={p.sources}
            right={String(currentForm.sources.length)}
          />
          <GlassCard theme={theme} padded={false}>
            {currentForm.sources.map((src, idx) => {
              const amountRappen = parseOptionalChf(src.amount);
              const amountLabel = Number.isFinite(amountRappen) && amountRappen !== null
                ? formatChf(amountRappen, lang)
                : '—';
              const extraLabel = Number(src.extraMonth) > 0 ? ` · 13.` : '';
              return (
                <ListRow
                  key={idx}
                  theme={theme}
                  hasIcon
                  left={<CategoryBadge iconName="income" color={theme.accent} theme={theme} size={34} />}
                  title={`${p.sourceLabel} #${idx + 1}`}
                  subtitle={`${p[src.type]} · ${p[src.mode]}${extraLabel}`}
                  value={amountLabel}
                  valueColor={theme.ink}
                  onPress={() => setEditingSourceIdx(idx)}
                  showDivider={idx < currentForm.sources.length - 1}
                />
              );
            })}
          </GlassCard>
          <Text style={[styles.hint, { color: theme.muted, paddingHorizontal: 4 }]}>{p.deductionsHint}</Text>
          {currentForm.sources.length < 30 ? (
            <PillButton
              theme={theme}
              variant="tinted"
              icon="plus"
              label={p.add.replace(/^\+\s*/, '')}
              onPress={handleAddSource}
            />
          ) : null}
        </View>
      ) : section === 'tax' ? (
        <View style={styles.groupBlock}>
          <GlassCard theme={theme}>
            <View style={styles.stackTight}>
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
                <RadioList
                  theme={theme}
                  options={taxModeOptions}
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
            </View>
          </GlassCard>
        </View>
      ) : (
        <View style={styles.groupBlock}>
          <GlassCard theme={theme}>
            <View style={styles.stackTight}>
              <View style={[styles.stepperRow, { backgroundColor: theme.soft }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={ru ? 'Предыдущий месяц' : 'Vorheriger Monat'}
                  onPress={() => stepPreviewMonth(-1)}
                  style={styles.stepperBtn}
                >
                  <AppIcon name="chevron-left" size={20} color={theme.accent} />
                </Pressable>
                <Text style={[styles.stepperLabel, TABULAR, { color: theme.ink }]} numberOfLines={1}>
                  {formatMonthLong(monthKey, lang)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={ru ? 'Следующий месяц' : 'Nächster Monat'}
                  onPress={() => stepPreviewMonth(1)}
                  style={styles.stepperBtn}
                >
                  <AppIcon name="chevron-right" size={20} color={theme.accent} />
                </Pressable>
              </View>

              {previewReport ? (
                <View style={styles.tableWrap}>
                  <Text style={[styles.previewMeta, { color: theme.muted }]}>
                    {previewReport.canton} · {previewReport.version}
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
                        <Text style={[styles.previewLabel, { color: theme.muted }]} numberOfLines={2}>
                          {p[key]} · {statusLabel(entry)}
                        </Text>
                        <Text style={[styles.previewVal, TABULAR, { color: theme.ink }]}>{formatChf(entry.amount, lang)}</Text>
                      </View>
                    );
                  })}
                  {previewReport.amounts.bvg.status === 'estimate' ? (
                    <Text style={[styles.hint, { color: theme.muted }]}>{p.bvgRiskHint}</Text>
                  ) : null}
                  <View style={[styles.divider, { backgroundColor: theme.line }]} />
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: theme.ink, fontWeight: '600' }]}>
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
              ) : (
                <Text style={[styles.warnText, { color: theme.amber }]}>{p.invalid}</Text>
              )}
            </View>
          </GlassCard>

          <GlassCard theme={theme}>
            <PayrollSources theme={theme} lang={lang} />
          </GlassCard>
        </View>
      )}

      {error ? (
        <View style={[styles.alertBox, { backgroundColor: theme.dangerSoft }]}>
          <AppIcon name="alert" size={16} color={theme.danger} />
          <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
        </View>
      ) : null}
      {savedMsg ? (
        <Text style={[styles.savedText, { color: theme.positive }]}>{savedMsg}</Text>
      ) : null}

      <PillButton
        theme={theme}
        variant="primary"
        icon="check"
        disabled={busy}
        label={p.save}
        onPress={handleSave}
      />

      {editingSource ? (
        <SourceEditorSheet
          theme={theme}
          lang={lang}
          source={editingSource}
          index={editingSourceIdx}
          canDelete={currentForm.sources.length > 1}
          onClose={() => setEditingSourceIdx(null)}
          onSave={(updated) => {
            const idx = editingSourceIdx;
            updateCurrentForm((form) => ({
              ...form,
              sources: form.sources.map((src, i) => (i === idx ? updated : src)),
            }));
            setEditingSourceIdx(null);
          }}
          onDelete={() => {
            const idx = editingSourceIdx;
            updateCurrentForm((form) => ({
              ...form,
              sources: form.sources.length <= 1 ? form.sources : form.sources.filter((_, i) => i !== idx),
            }));
            setEditingSourceIdx(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  stackTight: { gap: 12 },
  groupBlock: { gap: 10 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 17 },
  heroCard: {
    borderRadius: RADIUS.card,
    padding: 18,
    gap: 6,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroKicker: { flex: 1, minWidth: 0, color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: '500' },
  statusPill: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  statusPillText: { fontSize: 11.5, fontWeight: '600' },
  heroSubLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 4 },
  heroNet: { color: '#ffffff', fontSize: 32, fontWeight: '700', letterSpacing: -0.7 },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.16)',
    gap: 12,
  },
  heroMetric: { flex: 1, minWidth: 0, gap: 2 },
  heroMetricDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroMetricLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 11.5 },
  heroMetricVal: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  enableRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  enableTitle: { fontSize: 15, fontWeight: '600' },
  enableSub: { fontSize: 12, marginTop: 2 },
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
  flagLabel: { flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: '500' },
  twoCol: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, minWidth: 0 },
  twoColWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  halfWrap: { flexBasis: '46%', flexGrow: 1 },
  stepperRow: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  stepperBtn: { width: TOUCH_MIN, height: TOUCH_MIN, justifyContent: 'center', alignItems: 'center' },
  stepperLabel: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600' },
  tableWrap: { gap: 8 },
  previewMeta: { fontSize: 12, fontWeight: '500' },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  previewLabel: { flex: 1, minWidth: 0, fontSize: 13 },
  previewVal: { flexShrink: 0, fontSize: 13.5, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  alertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  savedText: { fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  warnText: { fontSize: 12.5, fontWeight: '600' },
});
