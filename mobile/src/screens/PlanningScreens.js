import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cents, isIncome, payrollKeys, RESERVE_ID, validMonth } from '../core';
import { formatMonthLong } from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { Choices, Field } from '../components/NativeForm';
import { GlassCard } from '../components/GlassCard';
import {
  BottomSheet,
  CollapsibleSection,
  EmptyState,
  LoadingState,
  PillButton,
  ProgressBar,
  SegmentedControl,
} from '../components/DesignSystem';
import { HistoryBarChart, SavingsLineChart } from '../components/Charts';
import { MonthPickerSheet } from '../components/DatePickerSheet';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { label as budgetLabel, parseAmount } from '../budget.mjs';
import { formatDate, newId } from '../expenses.mjs';
import { editedSnapshot, goalProgress, historicalPayroll, historySeries, savingsWindow, setHistory } from '../history.mjs';
import { formatChf, tr } from '../i18n';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, incomeCategory, WORDS, INCOME } from '../../../js/modules/expense-labels.mjs';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const payrollLabels = {
  gross: ['Brutto', 'Брутто'], net: ['Netto', 'Нетто'], ahvIveo: ['AHV / IV / EO', 'AHV / IV / EO'],
  alv: ['ALV', 'ALV'], tax: ['Quellensteuer', 'Налог у источника'],
  nbu: ['NBU', 'NBU'], bvg: ['BVG', 'BVG'], other: ['Weitere Abzüge', 'Прочие удержания'],
};

const QUICK_TOPUP = [50, 100, 250, 500];

function SnapshotEditor({ theme, lang, profile, month, data, save, close, busy }) {
  const ru = lang === 'ru';
  const w = WORDS[lang];
  const base = data.base;
  const [payroll, setPayroll] = useState(() =>
    Object.fromEntries(payrollKeys.map((key) => [key, base?.payroll[key] == null ? '' : String(base.payroll[key] / 100)])),
  );
  const [budget, setBudget] = useState(() =>
    (base?.budget ?? []).map((row) => ({
      ...row,
      original: row.name,
      displayed: budgetLabel(row, profile, lang, true),
      input: row.amount == null ? '' : String(row.amount / 100),
    })),
  );
  const [recurring, setRecurring] = useState(() =>
    (base?.recurring ?? data.knownRecurring).filter((row) => !isIncome(row)).map((row) => ({ ...row, input: String(row.amount) })),
  );
  const [error, setError] = useState('');
  const names = [...categoryList(profile, base?.categories ?? data.categories, lang)].filter(([id]) => !incomeCategory(id));
  const patch = (setter, id, fields) => setter((rows) => rows.map((row) => (row.id === id ? { ...row, ...fields } : row)));
  const remove = (setter, id) => setter((rows) => rows.filter((row) => row.id !== id));

  async function submit() {
    let snapshot;
    try {
      const salary = historicalPayroll(payroll, base?.payrollDetails);
      const positions = budget.map(({ id, categoryId, displayed, original, input }) => {
        const amount = parseAmount(input);
        if (!displayed.trim() || amount == null) throw new Error('Budget row');
        const previous = base?.budget?.find((row) => row.id === id);
        return {
          id,
          categoryId,
          name: previous && displayed === budgetLabel(previous, profile, lang, true) ? original : displayed.trim(),
          amount: cents(amount),
        };
      });
      const plans = recurring.flatMap(({ input, ...row }) => {
        const amount = parseAmount(input);
        if (amount === null || !row.categoryId) throw new Error('Recurring row');
        return amount > 0 ? [{ ...row, amount }] : [];
      });
      snapshot = editedSnapshot(data, profile.id, month, salary, positions, plans);
    } catch {
      haptics.error();
      setError(w.invalid);
      return;
    }
    if (await save(snapshot)) close();
    else {
      haptics.error();
      setError(tr(lang).errors.storageError);
    }
  }

  return (
    <BottomSheet
      visible
      theme={theme}
      title={ru ? 'Редактор снимка месяца' : 'Monatsdaten bearbeiten'}
      subtitle={formatMonthLong(month, lang)}
      onClose={close}
      closeLabel={w.cancel}
      footer={
        <>
          <PillButton theme={theme} variant="secondary" label={w.cancel} disabled={busy} onPress={close} style={{ flex: 1 }} />
          <PillButton theme={theme} variant="primary" label={w.update} disabled={busy} onPress={submit} style={{ flex: 1.4 }} />
        </>
      }
    >
      <CollapsibleSection theme={theme} title="Payroll · CHF" icon="settings" defaultExpanded>
        <View style={styles.twoColGrid}>
          {payrollKeys.map((key) => (
            <View key={key} style={styles.halfCol}>
              <Field
                theme={theme}
                numeric
                label={payrollLabels[key][Number(ru)]}
                value={payroll[key]}
                keyboardType="numbers-and-punctuation"
                onChangeText={(value) => setPayroll((previous) => ({ ...previous, [key]: value }))}
              />
            </View>
          ))}
        </View>
      </CollapsibleSection>

      <CollapsibleSection
        theme={theme}
        title={ru ? 'Статьи бюджета' : 'Budget nach Position'}
        badge={budget.length}
        icon="budget"
      >
        {budget.map((row) => (
          <View key={row.id} style={[styles.subCard, { backgroundColor: theme.soft }]}>
            <Field
              theme={theme}
              label={w.name}
              value={row.displayed}
              editable={row.id !== RESERVE_ID}
              onChangeText={(displayed) => patch(setBudget, row.id, { displayed })}
              maxLength={120}
            />
            <Field
              theme={theme}
              numeric
              label={`${w.amount} (CHF)`}
              value={row.input}
              editable={row.id !== RESERVE_ID}
              keyboardType="decimal-pad"
              onChangeText={(input) => patch(setBudget, row.id, { input })}
            />
            {row.id !== RESERVE_ID ? (
              <PillButton theme={theme} compact variant="danger" icon="trash" label={w.del} onPress={() => remove(setBudget, row.id)} />
            ) : null}
          </View>
        ))}
        <PillButton
          theme={theme}
          variant="tinted"
          icon="plus"
          label={ru ? 'Статья бюджета' : 'Budgetposition'}
          onPress={() => {
            const id = newId('historical-');
            setBudget((rows) => [...rows, { id, categoryId: 'budget-' + id, displayed: '', input: '' }]);
          }}
        />
      </CollapsibleSection>

      <CollapsibleSection theme={theme} title={w.payments} badge={recurring.length} icon="calendar">
        {recurring.map((row) => (
          <View key={row.id} style={[styles.subCard, { backgroundColor: theme.soft }]}>
            <Choices
              theme={theme}
              label={w.category}
              value={row.categoryId}
              options={names.some(([id]) => id === row.categoryId) ? names : [[row.categoryId, w.uncat], ...names]}
              onChange={(categoryId) => patch(setRecurring, row.id, { categoryId })}
            />
            <Field
              theme={theme}
              numeric
              label={`${w.amount} (CHF)`}
              value={row.input}
              keyboardType="decimal-pad"
              onChangeText={(input) => patch(setRecurring, row.id, { input })}
            />
            <PillButton theme={theme} compact variant="danger" icon="trash" label={w.del} onPress={() => remove(setRecurring, row.id)} />
          </View>
        ))}
        <PillButton
          theme={theme}
          variant="tinted"
          icon="plus"
          label={ru ? 'Регулярный платёж' : 'Regelmässige Zahlung'}
          onPress={() =>
            setRecurring((rows) => [
              ...rows,
              { id: newId('historical-'), profileId: profile.id, type: 'recurring', date: month + '-01', categoryId: names[0]?.[0] ?? '', name: '', input: '' },
            ])
          }
        />
      </CollapsibleSection>

      {error ? (
        <View style={[styles.errorBox, { backgroundColor: theme.dangerSoft }]}>
          <AppIcon name="alert" size={16} color={theme.danger} />
          <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

export function HistoryScreen({ theme, lang, profile, history, current, store, revision, busy, runMutation, requestHold }) {
  const w = WORDS[lang];
  const i = I18N[lang];
  const ru = lang === 'ru';
  const [month, setMonth] = useState(current);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [actual, setActual] = useState('');
  const [note, setNote] = useState('');
  const [windowSize, setWindowSize] = useState(3);
  const [loaded, setLoaded] = useState(null);
  const [editing, setEditing] = useState(false);
  const [retry, setRetry] = useState(0);

  const rows = historySeries(history, profile.id);
  const past = validMonth(month) && month < current;
  const amount = parseAmount(actual);

  useEffect(() => {
    const row = history.find((item) => item.profileId === profile.id && item.month === month);
    setActual(row ? String(row.actual) : '');
    setNote(row?.note ?? '');
  }, [profile.id, history, month]);

  useEffect(() => {
    if (!past) return;
    let active = true;
    store.readMonth(profile.id, month).then(
      (data) => { if (active) setLoaded({ month, revision, data }); },
      () => { if (active) setLoaded({ month, revision, error: true }); },
    );
    return () => { active = false; };
  }, [store, profile.id, month, past, revision, retry]);

  const view = loaded?.month === month && loaded.revision === revision ? loaded : null;
  const data = past ? view?.data : null;

  function saveEntry(target, entry) {
    return runMutation(async (db) => {
      const state = db.state;
      setHistory(state, profile.id, target, entry);
      await db.save(state);
    }, tr(lang).toast.saved);
  }

  function saveSnapshot(base) {
    return runMutation((db) => {
      if (db.state.activeProfileId !== profile.id) throw new Error('Profile changed');
      return db.saveMonth(base);
    }, tr(lang).toast.saved);
  }

  const metric = (title, value, color) => (
    <View style={styles.metricRow}>
      <Text style={[styles.metricLabel, { color: theme.muted }]}>{title}</Text>
      <Text style={[styles.metricVal, TABULAR, { color: color ?? theme.ink }]}>{formatChf(value, lang)}</Text>
    </View>
  );

  const end = rows.at(-1)?.month ?? current;
  const recent = savingsWindow(rows, end, windowSize);
  const totalSaved = rows.reduce((sum, row) => sum + cents(row.actual), 0);

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <View style={styles.metricRow}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPOGRAPHY.kicker, { color: theme.accent }]}>{ru ? 'Всего накоплено' : 'Gesamt gespart'}</Text>
              <Text style={[styles.totalHero, TABULAR, { color: theme.ink }]}>{formatChf(totalSaved, lang)}</Text>
            </View>
            <View style={{ width: 140 }}>
              <SegmentedControl
                theme={theme}
                compact
                options={[[3, '3M'], [6, '6M'], [12, ru ? '1Г' : '1J']]}
                value={windowSize}
                onChange={setWindowSize}
              />
            </View>
          </View>
          <SavingsLineChart cells={recent} theme={theme} lang={lang} emptyLabel={i.noHistory} />
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
            {ru ? 'Последние 12 записей' : 'Letzte 12 Einträge'}
          </Text>
          <HistoryBarChart rows={rows.slice(-12)} theme={theme} lang={lang} emptyLabel={i.noHistory} />
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
            {ru ? 'Запись накоплений' : 'Ersparnis erfassen'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); setMonthPickerOpen(true); }}
            style={[styles.monthBtn, { backgroundColor: theme.soft, borderColor: theme.line }]}
          >
            <AppIcon name="calendar" size={16} color={theme.accent} />
            <Text style={[styles.monthBtnText, TABULAR, { color: theme.ink }]}>
              {formatMonthLong(month, lang)}
            </Text>
            <AppIcon name="chevron-down" size={16} color={theme.muted} />
          </Pressable>
          <Field
            theme={theme}
            numeric
            label={ru ? 'Фактические накопления (CHF)' : 'Tatsächliche Ersparnisse (CHF)'}
            value={actual}
            keyboardType="decimal-pad"
            onChangeText={setActual}
          />
          <Field theme={theme} label={w.note} value={note} onChangeText={setNote} maxLength={240} />
          <PillButton
            theme={theme}
            variant="primary"
            icon="check"
            label={w.update}
            disabled={busy || !validMonth(month) || amount === null}
            onPress={() => saveEntry(month, { actual: amount, note: note.trim() })}
          />
        </View>
      </GlassCard>

      {past ? (
        <GlassCard theme={theme}>
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
              {ru ? 'Снимок месяца' : 'Historischer Monatsabschluss'}
            </Text>
            {!data ? (
              view?.error ? (
                <EmptyState
                  theme={theme}
                  icon="alert"
                  title={w.readError}
                  actionLabel={tr(lang).errors.retry}
                  onAction={() => setRetry((r) => r + 1)}
                />
              ) : (
                <LoadingState theme={theme} rows={2} />
              )
            ) : (
              <>
                {data.base?.carriedFrom ? (
                  <Text style={[styles.hint, { color: theme.muted }]}>
                    {ru ? 'Перенесено из ' : 'Übernommen aus '}{data.base.carriedFrom}
                  </Text>
                ) : null}
                {!data.base?.budget ? (
                  <Text style={[styles.hint, { color: theme.amber }]}>
                    {ru ? 'Полный план отсутствует' : 'Keine vollständigen Plandaten'}
                  </Text>
                ) : null}
                {metric(payrollLabels.net[Number(ru)], data.base?.payroll.net)}
                {metric(w.total, data.actualExpenses)}
                {metric(ru ? 'Плановые накопления' : 'Geplante Ersparnisse', data.plannedSavings)}
                {metric(ru ? 'Фактические накопления' : 'Tatsächliche Ersparnisse', data.actualSavings, theme.positive)}

                <CollapsibleSection theme={theme} title={ru ? 'Подробная расшифровка' : 'Alle Details'} icon="info">
                  {metric(payrollLabels.gross[Number(ru)], data.base?.payroll.gross)}
                  {payrollKeys.slice(2).map((key) => (
                    <View key={key}>{metric(payrollLabels[key][Number(ru)], data.base?.payroll[key])}</View>
                  ))}
                  {data.base?.payrollDetails ? (
                    <>
                      {metric(ru ? 'Налоговый резерв' : 'Steuerrücklage', data.base.payrollDetails.reserve.amount)}
                      <Text style={[styles.hint, { color: theme.muted }]}>
                        {data.base.payrollDetails.year} · {data.base.payrollDetails.canton}
                      </Text>
                    </>
                  ) : null}
                  {metric(ru ? 'Бюджет' : 'Budget', data.planned)}
                  {metric(w.scheduled, data.plannedRecurring)}
                  {metric(w.paid, data.confirmedRecurring)}
                  {metric(w.additional, data.additionalExpenses)}
                  {metric(INCOME[lang].received, data.receivedIncome)}
                  {metric(INCOME[lang].forecast, data.forecastIncome)}
                </CollapsibleSection>

                <PillButton
                  theme={theme}
                  variant="tinted"
                  icon="edit"
                  label={w.edit}
                  disabled={busy}
                  onPress={() => setEditing(true)}
                />
              </>
            )}
          </View>
        </GlassCard>
      ) : null}

      {rows.length ? (
        <GlassCard theme={theme}>
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
              {ru ? 'Все записи' : 'Alle Einträge'}
            </Text>
            {[...rows].reverse().map((row, idx) => (
              <View
                key={row.month}
                style={[
                  styles.entryRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.entryTitle, TABULAR, { color: theme.ink }]}>
                    {formatDate(row.month + '-01', lang)}
                  </Text>
                  <Text style={[styles.entryAmt, TABULAR, { color: row.actual >= 0 ? theme.positive : theme.danger }]}>
                    {formatChf(cents(row.actual), lang)}
                  </Text>
                  {row.note ? <Text style={[styles.hint, { color: theme.muted }]}>{row.note}</Text> : null}
                </View>
                <View style={styles.entryActions}>
                  <PillButton
                    theme={theme}
                    compact
                    variant="secondary"
                    icon="edit"
                    accessibilityLabel={w.edit}
                    onPress={() => setMonth(row.month)}
                  />
                  <PillButton
                    theme={theme}
                    compact
                    variant="danger"
                    icon="trash"
                    accessibilityLabel={w.del}
                    disabled={busy}
                    onPress={() => requestHold(`${w.del}?`, () => saveEntry(row.month, null), w.del)}
                  />
                </View>
              </View>
            ))}
          </View>
        </GlassCard>
      ) : null}

      {editing && data ? (
        <SnapshotEditor {...{ theme, lang, profile, month, data, busy }} save={saveSnapshot} close={() => setEditing(false)} />
      ) : null}

      <MonthPickerSheet
        visible={monthPickerOpen}
        theme={theme}
        lang={lang}
        value={month}
        maxMonth={current}
        onSelect={setMonth}
        onClose={() => setMonthPickerOpen(false)}
      />
    </View>
  );
}

export function GoalsScreen({ theme, lang, profile, current, period, busy, save }) {
  const i = I18N[lang];
  const w = WORDS[lang];
  const native = tr(lang);
  const ru = lang === 'ru';
  const [name, setName] = useState(profile.goal.name);
  const [target, setTarget] = useState(String(profile.goal.target));
  const [saved, setSaved] = useState(String(profile.goal.saved));
  const [add, setAdd] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  const inputTarget = parseAmount(target);
  const inputSaved = parseAmount(saved);
  const contribution = parseAmount(add);
  const progress = goalProgress(profile, current, period);
  const isComplete = progress.remaining === 0 && profile.goal.target > 0;
  const eta = isComplete
    ? i.goalComplete
    : !period
      ? native.errors.readError
      : progress.incomplete
        ? native.payroll.incomplete
        : progress.months !== null
          ? `${i.goalEta} ${progress.months} ${i.months}`
          : i.goalNoRate;

  async function applyContribution(rawAmount) {
    if (!(rawAmount > 0)) return;
    const nextCents = cents(profile.goal.saved) + cents(rawAmount);
    const nextValue = nextCents / 100;
    const reachedGoal = nextCents >= cents(profile.goal.target) && profile.goal.target > 0;
    const ok = await save(
      { ...profile.goal, saved: nextValue },
      { haptic: reachedGoal ? 'goal' : 'success' },
    );
    if (ok) {
      setSaved(String(nextValue));
      setAdd('');
    }
  }

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <View style={styles.metricRow}>
            <View style={styles.goalHead}>
              <CategoryBadge iconName="goals" color={theme.positive} theme={theme} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.kicker, { color: theme.positive }]}>{ru ? 'Финансовая цель' : 'Sparziel'}</Text>
                <Text style={[TYPOGRAPHY.title, { color: theme.ink }]} numberOfLines={2}>
                  {profile.goal.name}
                </Text>
              </View>
            </View>
            <View style={[styles.pctPill, { backgroundColor: theme.positiveSoft }]}>
              <Text style={[styles.pctText, TABULAR, { color: theme.positive }]}>
                {progress.percent.toFixed(1)}%
              </Text>
            </View>
          </View>

          <Text style={[styles.goalAmountHero, TABULAR, { color: theme.ink }]}>
            {formatChf(cents(profile.goal.saved), lang)}
            <Text style={[styles.goalTargetSub, { color: theme.muted }]}>
              {' '} / {formatChf(cents(profile.goal.target), lang)}
            </Text>
          </Text>

          <ProgressBar percent={progress.percent} theme={theme} height={10} color={theme.positive} />

          <View style={styles.metricRow}>
            <Text style={[styles.metricLabel, { color: theme.muted }]}>{w.remaining}</Text>
            <Text style={[styles.metricVal, TABULAR, { color: theme.ink }]}>{formatChf(progress.remaining, lang)}</Text>
          </View>

          <View
            style={[
              styles.etaBox,
              {
                backgroundColor: isComplete
                  ? theme.positiveSoft
                  : progress.incomplete
                    ? theme.amberSoft
                    : theme.accentSoft,
              },
            ]}
          >
            <AppIcon
              name={isComplete ? 'sparkles' : progress.incomplete ? 'alert' : 'calendar'}
              size={17}
              color={isComplete ? theme.positive : progress.incomplete ? theme.amber : theme.accent}
            />
            <Text
              style={[
                styles.etaText,
                {
                  color: isComplete ? theme.positive : progress.incomplete ? theme.amber : theme.ink,
                },
              ]}
            >
              {eta}
            </Text>
          </View>
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
            {ru ? 'Быстрое пополнение' : 'Schnell einzahlen'}
          </Text>
          <View style={styles.presetRow}>
            {QUICK_TOPUP.map((amt) => (
              <PillButton
                key={amt}
                theme={theme}
                compact
                variant="tinted"
                disabled={busy}
                label={`+${amt}`}
                onPress={() => applyContribution(amt)}
                style={{ flex: 1 }}
              />
            ))}
          </View>
          <Field
            theme={theme}
            numeric
            label={ru ? 'Своя сумма (CHF)' : 'Beitrag (CHF)'}
            placeholder="0.00"
            value={add}
            keyboardType="decimal-pad"
            onChangeText={setAdd}
          />
          <PillButton
            theme={theme}
            variant="primary"
            icon="plus"
            label={ru ? 'Пополнить цель' : 'Beitrag hinzufügen'}
            disabled={busy || !(contribution > 0)}
            onPress={() => applyContribution(contribution)}
          />
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <CollapsibleSection
          theme={theme}
          title={ru ? 'Редактировать цель' : 'Ziel bearbeiten'}
          icon="edit"
          expanded={editOpen}
          onToggle={setEditOpen}
        >
          <Field
            theme={theme}
            label={ru ? 'Название цели' : 'Name des Sparziels'}
            value={name}
            onChangeText={setName}
            maxLength={120}
          />
          <Field
            theme={theme}
            numeric
            label={ru ? 'Целевая сумма (CHF)' : 'Zielbetrag (CHF)'}
            value={target}
            keyboardType="decimal-pad"
            onChangeText={setTarget}
          />
          <Field
            theme={theme}
            numeric
            label={ru ? 'Уже накоплено (CHF)' : 'Bereits gespart (CHF)'}
            value={saved}
            keyboardType="decimal-pad"
            onChangeText={setSaved}
          />
          <PillButton
            theme={theme}
            variant="primary"
            disabled={busy || inputTarget === null || inputSaved === null}
            label={w.update}
            onPress={() => {
              const reached = cents(inputSaved) >= cents(Math.max(1, inputTarget));
              save(
                { name: name.trim() || i.defaultGoal, target: Math.max(1, inputTarget), saved: inputSaved },
                { haptic: reached ? 'goal' : 'success' },
              );
            }}
          />
        </CollapsibleSection>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  totalHero: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginTop: 2 },
  metricRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricLabel: { flex: 1, fontSize: 13, fontWeight: '500' },
  metricVal: { fontSize: 14, fontWeight: '700' },
  monthBtn: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthBtnText: { flex: 1, fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 17 },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  entryTitle: { fontSize: 13, fontWeight: '600' },
  entryAmt: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  entryActions: { flexDirection: 'row', gap: 6 },
  twoColGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  halfCol: { flexBasis: '46%', flexGrow: 1 },
  subCard: { borderRadius: RADIUS.md, padding: 12, gap: 8 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  errorText: { flex: 1, fontSize: 13, fontWeight: '600' },
  goalHead: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pctPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill },
  pctText: { fontSize: 13, fontWeight: '800' },
  goalAmountHero: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  goalTargetSub: { fontSize: 16, fontWeight: '600' },
  etaBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: RADIUS.md },
  etaText: { flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  presetRow: { flexDirection: 'row', gap: 6 },
});
