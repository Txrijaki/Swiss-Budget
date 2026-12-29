import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { cents, filterJournal, isIncome, validMonth, validatePaymentDate, zurichDate } from '../core';
import { Action, Choices, Field } from '../components/NativeForm';
import { GlassCard } from '../components/GlassCard';
import {
  BottomSheet,
  CollapsibleSection,
  EmptyState,
  LoadingState,
  PaymentCheckButton,
  PillButton,
  PressableScale,
  SegmentedControl,
} from '../components/DesignSystem';
import { DatePickerSheet, MonthPickerSheet } from '../components/DatePickerSheet';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatMonthShort, shiftDate } from '../date-picker-logic.mjs';
import { expenseOverview, formatDate, makeExpense, newId } from '../expenses.mjs';
import { parseAmount } from '../budget.mjs';
import { haptics } from '../haptics';
import { formatChf, tr } from '../i18n';
import { categoryList, incomeCategory, INCOME, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const defaults = { operation: '', category: 'all', direction: 'all', type: '', min: '', max: '', sort: 'newest', search: '' };
const types = { regular: 'regular', recurring: 'recurring', 'one-time': 'once' };

function ExpenseEditor({ theme, lang, profile, names, currentRow, busy, save, close }) {
  const w = WORDS[lang];
  const t = INCOME[lang];
  const ru = lang === 'ru';
  const today = zurichDate();
  const [draft, setDraft] = useState(() => ({
    direction: isIncome(currentRow ?? {}) ? 'income' : 'expense',
    name: currentRow?.name ?? '',
    note: currentRow?.note ?? '',
    amount: currentRow ? String(currentRow.amount) : '',
    date: currentRow?.date ?? today,
    categoryId: currentRow?.categoryId ?? '',
    type: currentRow?.type ?? 'regular',
  }));
  const [catSearch, setCatSearch] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [error, setError] = useState('');

  const change = (key) => (value) => setDraft((previous) => ({ ...previous, [key]: value }));
  const income = draft.direction === 'income';
  const available = [...names].filter(
    ([id]) =>
      id === currentRow?.categoryId ||
      (incomeCategory(id) === income && !Object.hasOwn(profile.archivedCategories ?? {}, id)),
  );
  if (currentRow && !names.has(currentRow.categoryId)) available.push([currentRow.categoryId, w.uncat]);
  const filteredCats = catSearch.trim()
    ? available.filter(([, label]) => label.toLowerCase().includes(catSearch.trim().toLowerCase()))
    : available;

  async function submit() {
    let item;
    try {
      if (!available.some(([id]) => id === draft.categoryId)) throw new Error('Category required');
      item = makeExpense(draft, profile.id, currentRow?.id ?? newId('exp-'), new Date().toISOString());
    } catch {
      haptics.error();
      setError(w.invalid);
      return;
    }
    setError('');
    if (!(await save(item, !!currentRow))) {
      haptics.error();
      setError(tr(lang).errors.storageError);
    }
  }

  return (
    <>
      <BottomSheet
        visible
        theme={theme}
        title={currentRow ? w.edit : t[draft.direction]}
        onClose={close}
        closeLabel={w.cancel}
        footer={
          <>
            <PillButton theme={theme} variant="secondary" label={w.cancel} disabled={busy} onPress={close} style={{ flex: 1 }} />
            <PillButton
              theme={theme}
              variant="primary"
              label={currentRow ? w.update : income ? t.save : w.add}
              disabled={busy}
              onPress={submit}
              style={{ flex: 1.4 }}
            />
          </>
        }
      >
        <SegmentedControl
          theme={theme}
          options={[['expense', t.expense], ['income', t.income]]}
          value={draft.direction}
          disabled={!!currentRow || busy}
          onChange={(direction) => setDraft((previous) => ({ ...previous, direction, categoryId: '' }))}
        />

        <Field
          theme={theme}
          label={`${w.amount} (CHF)`}
          numeric
          placeholder="0.00"
          value={draft.amount}
          onChangeText={change('amount')}
          keyboardType="decimal-pad"
          style={styles.heroInput}
        />

        <Field
          theme={theme}
          label={w.name}
          value={draft.name}
          onChangeText={change('name')}
          maxLength={120}
        />

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.category}</Text>
          {available.length > 10 ? (
            <View style={[styles.searchBox, { backgroundColor: theme.panel, borderColor: theme.line }]}>
              <AppIcon name="search" size={15} color={theme.muted} />
              <TextInput
                value={catSearch}
                onChangeText={setCatSearch}
                placeholder={ru ? 'Поиск категории...' : 'Kategorie suchen...'}
                placeholderTextColor={theme.muted}
                style={[styles.searchInput, { color: theme.ink }]}
              />
            </View>
          ) : null}
          <View style={styles.catGrid}>
            {filteredCats.map(([id, label]) => {
              const active = draft.categoryId === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptics.selection();
                    change('categoryId')(id);
                  }}
                  style={[
                    styles.catCell,
                    {
                      backgroundColor: active ? theme.accentSoft : theme.soft,
                      borderColor: active ? theme.accent : 'transparent',
                    },
                  ]}
                >
                  <CategoryBadge categoryId={id} theme={theme} size={30} />
                  <Text style={[styles.catCellText, { color: active ? theme.accent : theme.ink }]} numberOfLines={2}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.date}</Text>
          <View style={styles.dateRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => { haptics.selection(); setDateOpen(true); }}
              style={[styles.dateTrigger, { backgroundColor: theme.panel, borderColor: theme.line }]}
            >
              <AppIcon name="calendar" size={16} color={theme.accent} />
              <Text style={[styles.dateTriggerText, TABULAR, { color: theme.ink }]}>
                {formatDate(draft.date, lang)}
              </Text>
            </Pressable>
            <PillButton
              theme={theme}
              compact
              variant={draft.date === today ? 'primary' : 'tinted'}
              label={ru ? 'Сегодня' : 'Heute'}
              onPress={() => change('date')(today)}
            />
            <PillButton
              theme={theme}
              compact
              variant={draft.date === shiftDate(today, -1) ? 'primary' : 'tinted'}
              label={ru ? 'Вчера' : 'Gestern'}
              onPress={() => change('date')(shiftDate(today, -1))}
            />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.type}</Text>
          <SegmentedControl
            theme={theme}
            compact
            options={Object.entries(types).map(([id, key]) => [id, w[key]])}
            value={draft.type}
            onChange={change('type')}
          />
          {draft.type === 'recurring' ? (
            <Text style={[styles.hint, { color: theme.muted }]}>{income ? t.recurring : w.recurringHint}</Text>
          ) : null}
        </View>

        <Field theme={theme} label={w.note} value={draft.note} onChangeText={change('note')} maxLength={240} />

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: theme.dangerSoft }]}>
            <AppIcon name="alert" size={15} color={theme.danger} />
            <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
          </View>
        ) : null}
      </BottomSheet>

      <DatePickerSheet
        visible={dateOpen}
        theme={theme}
        lang={lang}
        value={draft.date}
        title={w.date}
        onSelect={change('date')}
        onClose={() => setDateOpen(false)}
      />
    </>
  );
}

function JournalFilters({ theme, lang, options, initial, current, onApply, close }) {
  const w = WORDS[lang];
  const t = INCOME[lang];
  const ru = lang === 'ru';
  const [value, setValue] = useState(initial);
  const [pickerTarget, setPickerTarget] = useState(null);
  const set = (key) => (input) => setValue((previous) => ({ ...previous, [key]: input }));
  const startOk = validMonth(value.month);
  const endOk = !value.end || (validMonth(value.end) && value.end >= value.month);
  const amountsOk =
    ['min', 'max'].every((key) => value[key] === '' || parseAmount(value[key]) !== null) &&
    (!value.min || !value.max || parseAmount(value.min) <= parseAmount(value.max));

  return (
    <>
      <BottomSheet
        visible
        theme={theme}
        title={w.filters}
        onClose={close}
        closeLabel={w.cancel}
        footer={
          <>
            <PillButton
              theme={theme}
              variant="ghost"
              compact
              label={w.clear}
              onPress={() => setValue({ ...defaults, month: current, end: '' })}
            />
            <PillButton theme={theme} variant="secondary" compact label={w.cancel} onPress={close} />
            <PillButton
              theme={theme}
              variant="primary"
              compact
              disabled={!startOk || !endOk || !amountsOk}
              label={w.filtersDone}
              onPress={() => onApply(value)}
              style={{ flex: 1 }}
            />
          </>
        }
      >
        <View style={styles.twoCol}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); setPickerTarget('month'); }}
            style={[styles.rangeTile, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.rangeLabel, { color: theme.muted }]}>{w.month}</Text>
            <Text style={[styles.rangeVal, TABULAR, { color: theme.ink }]}>{formatMonthShort(value.month, lang)}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); setPickerTarget('end'); }}
            style={[styles.rangeTile, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.rangeLabel, { color: theme.muted }]}>{w.endMonth}</Text>
            <Text style={[styles.rangeVal, TABULAR, { color: value.end ? theme.ink : theme.muted }]}>
              {value.end ? formatMonthShort(value.end, lang) : '—'}
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{t.direction}</Text>
          <SegmentedControl
            theme={theme}
            compact
            options={[['all', ru ? 'Все' : 'Alle'], ['expense', t.expense], ['income', t.income]]}
            value={value.direction}
            onChange={set('direction')}
          />
        </View>

        <Choices theme={theme} label={w.category} value={value.category} onChange={set('category')} options={options} />

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Field theme={theme} numeric label={w.min} value={value.min} onChangeText={set('min')} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field theme={theme} numeric label={w.max} value={value.max} onChangeText={set('max')} keyboardType="decimal-pad" />
          </View>
        </View>

        <Choices
          theme={theme}
          label={w.type}
          value={value.type}
          onChange={set('type')}
          options={[
            ['', w.allTypes],
            ['actual', w.count],
            ['total', w.combinedFilter],
            ...Object.entries(types).map(([id, key]) => [id, w[key]]),
            ['recurring-payment', w.paid],
          ]}
        />

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.sort}</Text>
          <SegmentedControl
            theme={theme}
            compact
            options={['newest', 'oldest', 'high', 'low'].map((key) => [key, w[key]])}
            value={value.sort}
            onChange={set('sort')}
          />
        </View>
      </BottomSheet>

      <MonthPickerSheet
        visible={pickerTarget !== null}
        theme={theme}
        lang={lang}
        value={pickerTarget === 'end' ? (value.end || value.month) : value.month}
        allowClear={pickerTarget === 'end'}
        onClear={() => set('end')('')}
        onSelect={(m) => {
          if (pickerTarget === 'month') {
            setValue((prev) => ({ ...prev, month: m, end: prev.end && prev.end < m ? '' : prev.end }));
          } else {
            set('end')(m < value.month ? value.month : m);
          }
        }}
        onClose={() => setPickerTarget(null)}
      />
    </>
  );
}

export function ExpensesScreen({
  theme,
  lang,
  profile,
  store,
  current,
  revision,
  busy,
  runMutation,
  requestHold,
  composerRequest,
  target,
}) {
  const w = WORDS[lang];
  const t = INCOME[lang];
  const ru = lang === 'ru';
  const [filters, setFilters] = useState(() => ({
    ...defaults,
    month: target?.month ?? current,
    end: '',
    ...(target
      ? {
          operation: target.operation ?? '',
          category: target.category,
          direction: 'expense',
          type: target.operation ? 'actual' : { actual: 'actual', budget: 'recurring', total: 'total' }[target.mode] ?? '',
        }
      : {}),
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [selectedRow, setSelectedRow] = useState(null);
  const [dateInput, setDateInput] = useState(null);
  const [payDateOpen, setPayDateOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(true);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const lastTargetId = useRef(target?.id ?? null);

  useEffect(() => {
    if (!target || target.profileId !== profile.id) return;
    if (target.id === lastTargetId.current) return;
    lastTargetId.current = target.id;
    setFilters({
      ...defaults,
      month: target.month ?? current,
      end: '',
      operation: target.operation ?? '',
      category: target.category ?? 'all',
      direction: 'expense',
      type: target.operation ? 'actual' : { actual: 'actual', budget: 'recurring', total: 'total' }[target.mode] ?? '',
    });
    setDateInput(null);
  }, [target, profile.id, current]);

  const { month, end } = filters;
  useEffect(() => {
    let currentRequest = true;
    store.readPeriod(profile.id, month, end || month).then(
      (period) => { if (currentRequest) setResult({ month, end, revision, period }); },
      () => { if (currentRequest) setResult({ month, end, revision, error: true }); },
    );
    return () => { currentRequest = false; };
  }, [store, profile.id, month, end, revision, retry]);

  const view = result?.month === month && result?.end === end && result?.revision === revision ? result : null;
  const period = view?.period;
  const lastComposer = useRef(composerRequest);
  useEffect(() => {
    if (!period || composerRequest === lastComposer.current) return;
    lastComposer.current = composerRequest;
    setEditor({});
  }, [composerRequest, period]);

  const names = categoryList(profile, period?.categories ?? [], lang);
  const display = (row) => paymentDisplayName(row, lang, profile) || names.get(row.categoryId) || w.uncat;
  const date = dateInput ?? (month === current ? zurichDate() : month + '-01');
  const checkedDate = validatePaymentDate(date, month);
  const overview = period && expenseOverview(period);
  const journal = useMemo(
    () =>
      period
        ? filterJournal(
            period.journal ?? period.rows,
            { ...filters, min: filters.min.replace(',', '.'), max: filters.max.replace(',', '.') },
            { locale: lang, displayName: display, known: period.journalKnown },
          )
        : null,
    [period, filters, lang, names],
  );

  const count = [
    month !== current,
    end,
    filters.direction !== 'all',
    filters.category !== 'all',
    filters.min,
    filters.max,
    filters.type,
    filters.sort !== 'newest',
  ].filter(Boolean).length;

  const activeChips = [];
  if (filters.direction !== 'all') activeChips.push(['direction', filters.direction === 'income' ? t.income : t.expense]);
  if (filters.category !== 'all') activeChips.push(['category', names.get(filters.category) ?? filters.category]);
  if (filters.type) activeChips.push(['type', w[types[filters.type]] ?? w[filters.type] ?? filters.type]);
  if (filters.min || filters.max) activeChips.push(['amount', `${filters.min || '0'}–${filters.max || '∞'} CHF`]);
  if (filters.operation) activeChips.push(['operation', ru ? 'Выбранная запись' : 'Ausgewählte Buchung']);

  function mutate(work, message) {
    return runMutation((db) => {
      if (db.state.activeProfileId !== profile.id) throw new Error('Profile changed');
      return work(db);
    }, message);
  }

  function remove(row) {
    const paid = row.type === 'recurring-payment';
    requestHold(
      paid ? w.confirmUndo : isIncome(row) ? w.deleteIncome : w.confirm,
      () =>
        mutate(
          (db) => (paid ? db.undoPayment(profile.id, row.id) : db.removeExpense(profile.id, row.id)),
          paid ? w.paymentSaved : tr(lang).toast.deleted,
        ),
    );
  }

  async function save(item, editing) {
    const saved = await mutate((db) => db.saveExpense(item, editing), tr(lang).toast.saved);
    if (saved) {
      setEditor(null);
      if (!editing || item.date.slice(0, 7) !== month) {
        setFilters({ ...defaults, month: item.date.slice(0, 7), end: '' });
        setDateInput(null);
      }
    }
    return saved;
  }

  const periodLabel = end
    ? `${formatMonthShort(month, lang)} – ${formatMonthShort(end, lang)}`
    : formatMonthShort(month, lang);

  return (
    <View style={styles.stack}>
      <View style={styles.topRow}>
        <PressableScale
          theme={theme}
          haptic="selection"
          onPress={() => setFilterOpen(true)}
          style={[styles.periodPill, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
        >
          <AppIcon name="calendar" size={16} color={theme.accent} />
          <Text style={[styles.periodText, TABULAR, { color: theme.ink }]} numberOfLines={1}>
            {periodLabel}
          </Text>
          <AppIcon name="chevron-down" size={15} color={theme.muted} />
        </PressableScale>

        <PillButton
          theme={theme}
          variant={count ? 'primary' : 'surface'}
          icon="sliders"
          label={count ? `${w.filters} · ${count}` : w.filters}
          onPress={() => setFilterOpen(true)}
          disabled={busy}
        />
      </View>

      {view?.error ? (
        <GlassCard theme={theme}>
          <EmptyState
            theme={theme}
            icon="alert"
            title={w.readError}
            actionLabel={tr(lang).errors.retry}
            onAction={() => setRetry((r) => r + 1)}
          />
        </GlassCard>
      ) : !period ? (
        <LoadingState theme={theme} rows={3} />
      ) : (
        <>
          <View style={styles.statsGrid}>
            {[
              [w.totalShort, formatChf(overview.actualExpenses, lang), theme.ink, theme.soft],
              [t.received, formatChf(overview.receivedIncome, lang), theme.positive, theme.positiveSoft],
              [w.additional, formatChf(overview.additionalExpenses, lang), theme.ink, theme.soft],
              [w.count, String(overview.count ?? '—'), theme.accent, theme.accentSoft],
            ].map(([label, val, color, bg]) => (
              <GlassCard key={label} theme={theme} style={styles.statCard} contentStyle={{ padding: 12, gap: 3 }}>
                <Text style={[styles.statLabel, { color: theme.muted }]} numberOfLines={1}>{label}</Text>
                <Text style={[styles.statVal, TABULAR, { color }]} numberOfLines={1} adjustsFontSizeToFit>
                  {val}
                </Text>
              </GlassCard>
            ))}
          </View>

          {overview.paymentRows.length ? (
            <CollapsibleSection
              theme={theme}
              title={overview.paymentRows.some(isIncome) ? t.paymentTitle : w.payments}
              icon="budget"
              badge={`${overview.paymentRows.filter((r) => r.type === 'recurring-payment' || overview.paid.has(r.id)).length}/${overview.paymentRows.length}`}
              expanded={recurringOpen}
              onToggle={setRecurringOpen}
            >
              <GlassCard theme={theme} contentStyle={{ padding: 14, gap: 10 }}>
                <View style={styles.miniStrip}>
                  <View style={styles.miniCell}>
                    <Text style={[styles.miniLabel, { color: theme.muted }]}>{w.scheduled}</Text>
                    <Text style={[styles.miniVal, TABULAR, { color: theme.ink }]}>{formatChf(overview.planned, lang)}</Text>
                  </View>
                  <View style={styles.miniCell}>
                    <Text style={[styles.miniLabel, { color: theme.muted }]}>{w.paid}</Text>
                    <Text style={[styles.miniVal, TABULAR, { color: theme.positive }]}>{formatChf(overview.confirmed, lang)}</Text>
                  </View>
                  <View style={styles.miniCell}>
                    <Text style={[styles.miniLabel, { color: theme.muted }]}>{w.remaining}</Text>
                    <Text style={[styles.miniVal, TABULAR, { color: theme.amber }]}>{formatChf(overview.open, lang)}</Text>
                  </View>
                </View>

                {overview.paymentRows.some((row) => row.type === 'recurring' && !overview.paid.has(row.id)) && month <= current ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { haptics.selection(); setPayDateOpen(true); }}
                    style={[styles.datePill, { backgroundColor: theme.soft }]}
                  >
                    <AppIcon name="calendar" size={15} color={theme.accent} />
                    <Text style={[styles.datePillLabel, { color: theme.muted }]}>{t.paymentDate}</Text>
                    <Text style={[styles.datePillVal, TABULAR, { color: theme.ink }]}>{formatDate(date, lang)}</Text>
                  </Pressable>
                ) : null}

                {overview.paymentRows.map((row, idx) => {
                  const paid = row.type === 'recurring-payment' ? row : overview.paid.get(row.id);
                  const income = isIncome(row);
                  const targetRow = paid ?? row;
                  return (
                    <View
                      key={row.id}
                      style={[
                        styles.recRow,
                        idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
                      ]}
                    >
                      <CategoryBadge categoryId={targetRow.categoryId} theme={theme} size={34} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: theme.ink }]} numberOfLines={1}>
                          {display(targetRow)}
                        </Text>
                        <Text style={[styles.rowSub, TABULAR, { color: paid ? theme.positive : theme.muted }]}>
                          {formatChf(cents(targetRow.amount), lang)}
                          {paid ? ` · ${income ? t.confirmed : w.paid} · ${formatDate(paid.date, lang)}` : ''}
                        </Text>
                      </View>
                      <PaymentCheckButton
                        checked={Boolean(paid)}
                        disabled={busy || (!paid && !checkedDate)}
                        theme={theme}
                        accessibilityLabel={display(targetRow)}
                        onPress={() =>
                          paid
                            ? remove(paid)
                            : mutate((db) => db.confirmPayment(profile.id, month, row.id, date), w.paymentSaved)
                        }
                      />
                    </View>
                  );
                })}
              </GlassCard>
            </CollapsibleSection>
          ) : null}

          <GlassCard theme={theme}>
            <View style={styles.stack}>
              <View style={[styles.searchBox, { backgroundColor: theme.panel, borderColor: theme.line }]}>
                <AppIcon name="search" size={16} color={theme.muted} />
                <TextInput
                  value={filters.search}
                  accessibilityLabel={w.search}
                  placeholder={w.search}
                  placeholderTextColor={theme.muted}
                  onChangeText={(search) => setFilters((previous) => ({ ...previous, search, operation: '' }))}
                  style={[styles.searchInput, { color: theme.ink }]}
                />
                {filters.search ? (
                  <Pressable hitSlop={8} onPress={() => setFilters((prev) => ({ ...prev, search: '' }))}>
                    <AppIcon name="close" size={16} color={theme.muted} />
                  </Pressable>
                ) : null}
              </View>

              {activeChips.length ? (
                <View style={styles.chipRow}>
                  {activeChips.map(([key, label]) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.selection();
                        setFilters((prev) => {
                          if (key === 'direction') return { ...prev, direction: 'all' };
                          if (key === 'category') return { ...prev, category: 'all' };
                          if (key === 'type') return { ...prev, type: '' };
                          if (key === 'amount') return { ...prev, min: '', max: '' };
                          return { ...defaults, month: prev.month, end: '' };
                        });
                      }}
                      style={[styles.filterChip, { backgroundColor: theme.accentSoft }]}
                    >
                      <Text style={[styles.filterChipText, { color: theme.accent }]}>{label}</Text>
                      <AppIcon name="close" size={12} color={theme.accent} />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View style={styles.summaryStrip}>
                <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
                  {w.filtered} · {journal.visible.length}
                </Text>
                <View style={styles.summaryRight}>
                  <Text style={[styles.summaryAmt, TABULAR, { color: theme.ink }]}>
                    −{formatChf(journal.actualExpenses, lang)}
                  </Text>
                  {journal.receivedIncome > 0 ? (
                    <Text style={[styles.summaryAmt, TABULAR, { color: theme.positive }]}>
                      +{formatChf(journal.receivedIncome, lang)}
                    </Text>
                  ) : null}
                </View>
              </View>
              {journal.plans.length ? (
                <Text style={[styles.rowSub, TABULAR, { color: theme.muted }]}>
                  {w.scheduled}: {formatChf(journal.plannedRecurring, lang)}
                </Text>
              ) : null}

              {!journal.visible.length ? (
                <EmptyState
                  theme={theme}
                  icon="expenses"
                  title={w.empty}
                  actionLabel={ru ? 'Добавить' : 'Hinzufügen'}
                  onAction={() => setEditor({})}
                />
              ) : (
                <View>
                  {journal.visible.map((row, index) => {
                    const payment = row.type === 'recurring-payment';
                    const income = isIncome(row);
                    const sameDate = ['oldest', 'newest'].includes(filters.sort) && journal.visible[index - 1]?.date === row.date;
                    const typeTag = income
                      ? t[payment ? 'confirmed' : row.type === 'recurring' ? 'planned' : 'income']
                      : w[payment ? 'paid' : types[row.type]];
                    return (
                      <View key={row.id}>
                        {!sameDate ? (
                          <Text style={[styles.dateHeader, TABULAR, { color: theme.muted }]}>
                            {formatDate(row.date, lang)}
                          </Text>
                        ) : null}
                        <PressableScale
                          theme={theme}
                          haptic="selection"
                          onPress={() => setSelectedRow(row)}
                          style={[styles.txRow, { borderBottomColor: theme.line }]}
                        >
                          <CategoryBadge categoryId={row.categoryId} theme={theme} size={36} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: theme.ink }]} numberOfLines={1}>
                              {display(row)}
                            </Text>
                            <Text style={[styles.rowSub, { color: theme.muted }]} numberOfLines={1}>
                              {typeTag}{row.note ? ` · ${row.note}` : ''}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.txAmt,
                              TABULAR,
                              { color: income ? theme.positive : theme.ink },
                            ]}
                          >
                            {income ? '+' : ''}{formatChf(cents(row.amount), lang)}
                          </Text>
                        </PressableScale>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </GlassCard>
        </>
      )}

      {selectedRow ? (
        <BottomSheet
          visible
          theme={theme}
          title={display(selectedRow)}
          subtitle={`${formatDate(selectedRow.date, lang)} · ${formatChf(cents(selectedRow.amount), lang)}`}
          onClose={() => setSelectedRow(null)}
          closeLabel={w.cancel}
          footer={
            <>
              {selectedRow.type !== 'recurring-payment' ? (
                <PillButton
                  theme={theme}
                  variant="primary"
                  icon="edit"
                  label={w.edit}
                  disabled={busy}
                  onPress={() => {
                    const row = selectedRow;
                    setSelectedRow(null);
                    setEditor({ row });
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
              <PillButton
                theme={theme}
                variant="danger"
                icon="trash"
                label={selectedRow.type === 'recurring-payment' ? (isIncome(selectedRow) ? t.undo : w.undo) : w.del}
                disabled={busy}
                onPress={() => {
                  const row = selectedRow;
                  setSelectedRow(null);
                  remove(row);
                }}
                style={{ flex: 1 }}
              />
            </>
          }
        >
          <View style={styles.detailSheetRow}>
            <CategoryBadge categoryId={selectedRow.categoryId} theme={theme} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[TYPOGRAPHY.bodyStrong, { color: theme.ink }]}>
                {names.get(selectedRow.categoryId) ?? w.uncat}
              </Text>
              <Text style={[styles.rowSub, { color: theme.muted }]}>
                {isIncome(selectedRow)
                  ? t[selectedRow.type === 'recurring-payment' ? 'confirmed' : selectedRow.type === 'recurring' ? 'planned' : 'income']
                  : w[selectedRow.type === 'recurring-payment' ? 'paid' : types[selectedRow.type]]}
              </Text>
            </View>
          </View>
          {selectedRow.note ? (
            <View style={[styles.noteBox, { backgroundColor: theme.soft }]}>
              <Text style={[styles.noteText, { color: theme.ink }]}>{selectedRow.note}</Text>
            </View>
          ) : null}
        </BottomSheet>
      ) : null}

      {filterOpen ? (
        <JournalFilters
          {...{ theme, lang, current }}
          initial={filters}
          close={() => setFilterOpen(false)}
          options={[['all', w.all], ...names]}
          onApply={(next) => {
            setFilters(next);
            setDateInput(null);
            setFilterOpen(false);
          }}
        />
      ) : null}

      {editor ? (
        <ExpenseEditor
          {...{ theme, lang, profile, names, busy, save }}
          currentRow={editor.row}
          close={() => !busy && setEditor(null)}
        />
      ) : null}

      <DatePickerSheet
        visible={payDateOpen}
        theme={theme}
        lang={lang}
        value={date}
        title={t.paymentDate}
        isAllowed={(d) => validatePaymentDate(d, month)}
        onSelect={setDateInput}
        onClose={() => setPayDateOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  periodPill: {
    flex: 1,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  periodText: { flex: 1, fontSize: 14, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: { flexBasis: '46%', flexGrow: 1 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statVal: { fontSize: 17, fontWeight: '800' },
  miniStrip: { flexDirection: 'row', gap: 8 },
  miniCell: { flex: 1, gap: 2 },
  miniLabel: { fontSize: 11, fontWeight: '600' },
  miniVal: { fontSize: 14, fontWeight: '700' },
  datePill: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datePillLabel: { flex: 1, fontSize: 12, fontWeight: '600' },
  datePillVal: { fontSize: 13, fontWeight: '700' },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 1 },
  searchBox: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
  },
  filterChipText: { fontSize: 12, fontWeight: '700' },
  summaryStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summaryRight: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  summaryAmt: { fontSize: 13, fontWeight: '700' },
  dateHeader: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 12, marginBottom: 4 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  txAmt: { fontSize: 15, fontWeight: '700' },
  detailSheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  noteBox: { borderRadius: RADIUS.md, padding: 12 },
  noteText: { fontSize: 14, lineHeight: 20 },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  heroInput: { fontSize: 24, fontWeight: '800', minHeight: 56 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCell: {
    width: '31%',
    flexGrow: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  catCellText: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateTrigger: {
    flex: 1,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateTriggerText: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 17 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  errorText: { flex: 1, fontSize: 13, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 8 },
  rangeTile: { flex: 1, borderRadius: RADIUS.md, padding: 12, gap: 3, minHeight: 58, justifyContent: 'center' },
  rangeLabel: { fontSize: 11, fontWeight: '600' },
  rangeVal: { fontSize: 15, fontWeight: '700' },
});
