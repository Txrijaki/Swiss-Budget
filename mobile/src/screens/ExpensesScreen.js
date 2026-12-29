import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { cents, filterJournal, isIncome, validMonth, validatePaymentDate, zurichDate } from '../core';
import { Field } from '../components/NativeForm';
import { GlassCard } from '../components/GlassCard';
import { PaymentHoldButton } from '../components/PaymentHoldButton';
import {
  BottomSheet,
  EmptyState,
  LoadingState,
  PillButton,
  PressableScale,
  RadioList,
  SectionHeaderRow,
  SegmentedControl,
} from '../components/DesignSystem';
import { DatePickerSheet, MonthPickerSheet } from '../components/DatePickerSheet';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatMonthShort, shiftDate } from '../date-picker-logic.mjs';
import { expenseOverview, formatDate, makeExpense, newId } from '../expenses.mjs';
import { parseAmount } from '../budget.mjs';
import { haptics } from '../haptics';
import { formatChf, t as translate, tr } from '../i18n';
import { categoryList, incomeCategory, INCOME, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const defaults = { operation: '', category: 'all', direction: 'all', type: '', min: '', max: '', sort: 'newest', search: '' };
const types = { regular: 'regular', recurring: 'recurring', 'one-time': 'once' };

function computeRecentCategories(rows, direction, availableIds) {
  const allowed = new Set(availableIds);
  const seen = [];
  const sorted = [...rows].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  for (const row of sorted) {
    if (row.type === 'recurring') continue;
    const isInc = isIncome(row);
    if ((direction === 'income') !== isInc) continue;
    if (!allowed.has(row.categoryId)) continue;
    if (!seen.includes(row.categoryId)) {
      seen.push(row.categoryId);
      if (seen.length >= 3) break;
    }
  }
  return seen;
}

function ExpenseEditor({ theme, lang, profile, names, recentRows, currentRow, busy, save, close }) {
  const w = WORDS[lang] ?? WORDS.de;
  const t = INCOME[lang] ?? INCOME.de;
  const native = tr(lang);
  const today = zurichDate();

  const availableFor = useCallback(
    (dir) => {
      const inc = dir === 'income';
      const list = [...names].filter(
        ([id]) =>
          id === currentRow?.categoryId ||
          (incomeCategory(id) === inc && !Object.hasOwn(profile.archivedCategories ?? {}, id)),
      );
      if (currentRow && !names.has(currentRow.categoryId)) list.push([currentRow.categoryId, w.uncat]);
      return list;
    },
    [names, currentRow, profile.archivedCategories, w.uncat],
  );

  const initialDir = isIncome(currentRow ?? {}) ? 'income' : 'expense';
  const initialAvailable = useMemo(() => availableFor(initialDir), [availableFor, initialDir]);
  const initialRecent = useMemo(
    () => computeRecentCategories(recentRows, initialDir, initialAvailable.map(([id]) => id)),
    [recentRows, initialDir, initialAvailable],
  );

  const [draft, setDraft] = useState(() => ({
    direction: initialDir,
    name: currentRow?.name ?? '',
    note: currentRow?.note ?? '',
    amount: currentRow ? String(currentRow.amount) : '',
    date: currentRow?.date ?? today,
    categoryId: currentRow?.categoryId ?? initialRecent[0] ?? initialAvailable[0]?.[0] ?? '',
    type: currentRow?.type ?? 'regular',
  }));
  const [catSearch, setCatSearch] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [error, setError] = useState('');

  const change = (key) => (value) => setDraft((previous) => ({ ...previous, [key]: value }));
  const income = draft.direction === 'income';
  const available = useMemo(() => availableFor(draft.direction), [availableFor, draft.direction]);
  const recentIds = useMemo(
    () => computeRecentCategories(recentRows, draft.direction, available.map(([id]) => id)),
    [recentRows, draft.direction, available],
  );

  const filteredCats = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return q ? available.filter(([, label]) => label.toLowerCase().includes(q)) : available;
  }, [available, catSearch]);

  const typeOptions = useMemo(
    () =>
      Object.entries(types).map(([id, key]) => [
        id,
        w[key],
        id === 'recurring' ? (income ? t.recurring : w.recurringHint) : undefined,
      ]),
    [w, t.recurring, income],
  );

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
          onChange={(direction) => {
            const nextAvail = availableFor(direction);
            const nextRecent = computeRecentCategories(recentRows, direction, nextAvail.map(([id]) => id));
            setCatSearch('');
            setDraft((previous) => ({
              ...previous,
              direction,
              categoryId: nextRecent[0] ?? nextAvail[0]?.[0] ?? '',
            }));
          }}
        />

        <Field
          theme={theme}
          label={w.amount}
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

        <View style={{ gap: 8 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.category}</Text>
          {recentIds.length > 0 && !catSearch.trim() ? (
            <View style={styles.recentWrap}>
              <Text style={[styles.recentHint, { color: theme.muted }]}>
                {native.common.recent}
              </Text>
              <View style={styles.quickChipRow}>
                {recentIds.map((id) => {
                  const active = draft.categoryId === id;
                  const label = names.get(id) ?? w.uncat;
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
                        styles.recentChip,
                        {
                          backgroundColor: active ? theme.accent : theme.soft,
                          borderColor: active ? theme.accent : 'transparent',
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.recentChipText, { color: active ? theme.onAccent : theme.ink }]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {available.length > 8 ? (
            <View style={[styles.searchBox, { backgroundColor: theme.soft }]}>
              <AppIcon name="search" size={15} color={theme.muted} />
              <TextInput
                value={catSearch}
                onChangeText={setCatSearch}
                placeholder={native.common.searchCategory}
                placeholderTextColor={theme.muted}
                style={[styles.searchInput, { color: theme.ink }]}
              />
              {catSearch ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={native.a11y.clearSearch}
                  hitSlop={8}
                  onPress={() => setCatSearch('')}
                >
                  <AppIcon name="close" size={15} color={theme.muted} />
                </Pressable>
              ) : null}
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
                  <CategoryBadge categoryId={id} theme={theme} size={28} />
                  <Text
                    style={[styles.catCellText, { color: active ? theme.accent : theme.ink }]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.date}</Text>
          <View style={styles.dateRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => { haptics.selection(); setDateOpen(true); }}
              style={[styles.dateTrigger, { backgroundColor: theme.soft }]}
            >
              <AppIcon name="calendar" size={16} color={theme.accent} />
              <Text style={[styles.dateTriggerText, TABULAR, { color: theme.ink }]} numberOfLines={1}>
                {formatDate(draft.date, lang)}
              </Text>
            </Pressable>
            <PillButton
              theme={theme}
              compact
              variant={draft.date === today ? 'primary' : 'tinted'}
              label={native.common.today}
              onPress={() => change('date')(today)}
            />
            <PillButton
              theme={theme}
              compact
              variant={draft.date === shiftDate(today, -1) ? 'primary' : 'tinted'}
              label={native.common.yesterday}
              onPress={() => change('date')(shiftDate(today, -1))}
            />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.type}</Text>
          <RadioList theme={theme} options={typeOptions} value={draft.type} onChange={change('type')} />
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
  const w = WORDS[lang] ?? WORDS.de;
  const t = INCOME[lang] ?? INCOME.de;
  const native = tr(lang);
  const [value, setValue] = useState(initial);
  const [pickerTarget, setPickerTarget] = useState(null);
  const set = (key) => (input) => setValue((previous) => ({ ...previous, [key]: input }));
  const startOk = validMonth(value.month);
  const endOk = !value.end || (validMonth(value.end) && value.end >= value.month);
  const amountsOk =
    ['min', 'max'].every((key) => value[key] === '' || parseAmount(value[key]) !== null) &&
    (!value.min || !value.max || parseAmount(value.min) <= parseAmount(value.max));

  const filterTypeOptions = useMemo(
    () => [
      ['', w.allTypes],
      ['actual', w.count],
      ['total', w.combinedFilter],
      ...Object.entries(types).map(([id, key]) => [id, w[key]]),
      ['recurring-payment', w.paid],
    ],
    [w],
  );

  const sortOptions = useMemo(
    () => ['newest', 'oldest', 'high', 'low'].map((key) => [key, w[key]]),
    [w],
  );

  return (
    <>
      <BottomSheet
        visible
        theme={theme}
        title={w.filters}
        onClose={close}
        closeLabel={w.cancel}
        headerAction={
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              haptics.selection();
              setValue({ ...defaults, month: current, end: '' });
            }}
          >
            <Text style={[styles.resetLink, { color: theme.accent }]}>{w.clear}</Text>
          </Pressable>
        }
        footer={
          <PillButton
            theme={theme}
            variant="primary"
            disabled={!startOk || !endOk || !amountsOk}
            label={w.filtersDone}
            onPress={() => onApply(value)}
            style={{ flex: 1 }}
          />
        }
      >
        <View style={styles.twoCol}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); setPickerTarget('month'); }}
            style={[styles.rangeTile, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.rangeLabel, { color: theme.muted }]}>{w.month}</Text>
            <Text style={[styles.rangeVal, TABULAR, { color: theme.ink }]} numberOfLines={1}>
              {formatMonthShort(value.month, lang)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => { haptics.selection(); setPickerTarget('end'); }}
            style={[styles.rangeTile, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.rangeLabel, { color: theme.muted }]}>{w.endMonth}</Text>
            <Text style={[styles.rangeVal, TABULAR, { color: value.end ? theme.ink : theme.muted }]} numberOfLines={1}>
              {value.end ? formatMonthShort(value.end, lang) : '—'}
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{t.direction}</Text>
          <SegmentedControl
            theme={theme}
            compact
            options={[['all', native.common.all], ['expense', t.expense], ['income', t.income]]}
            value={value.direction}
            onChange={set('direction')}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.category}</Text>
          <View style={styles.catFilterWrap}>
            {options.map(([id, label]) => {
              const active = value.category === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptics.selection();
                    set('category')(id);
                  }}
                  style={[
                    styles.catFilterChip,
                    { backgroundColor: active ? theme.accent : theme.soft },
                  ]}
                >
                  <Text style={[styles.catFilterText, { color: active ? theme.onAccent : theme.ink }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.flex1}>
            <Field theme={theme} numeric label={w.min} value={value.min} onChangeText={set('min')} keyboardType="decimal-pad" />
          </View>
          <View style={styles.flex1}>
            <Field theme={theme} numeric label={w.max} value={value.max} onChangeText={set('max')} keyboardType="decimal-pad" />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.type}</Text>
          <RadioList theme={theme} options={filterTypeOptions} value={value.type} onChange={set('type')} />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>{w.sort}</Text>
          <RadioList theme={theme} options={sortOptions} value={value.sort} onChange={set('sort')} />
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

export const ExpensesScreen = memo(function ExpensesScreen({
  theme,
  lang,
  profile,
  store,
  current,
  revision,
  busy,
  runMutation,
  requestHold,
  showToast,
  composerRequest,
  target,
  scroll,
  offset,
}) {
  const w = WORDS[lang] ?? WORDS.de;
  const t = INCOME[lang] ?? INCOME.de;
  const native = tr(lang);
  const holdHint = native.expenses.holdReverseHint;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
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
  const [quickMonthOpen, setQuickMonthOpen] = useState(false);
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

  const names = useMemo(
    () => categoryList(profile, period?.categories ?? [], lang),
    [profile, period?.categories, lang],
  );
  const display = useCallback(
    (row) => paymentDisplayName(row, lang, profile) || names.get(row.categoryId) || w.uncat,
    [lang, profile, names, w.uncat],
  );
  const date = dateInput ?? (month === current ? zurichDate() : month + '-01');
  const checkedDate = validatePaymentDate(date, month);
  const overview = useMemo(() => (period ? expenseOverview(period) : null), [period]);
  const journal = useMemo(
    () =>
      period
        ? filterJournal(
            period.journal ?? period.rows,
            { ...filters, min: filters.min.replace(',', '.'), max: filters.max.replace(',', '.') },
            { locale: lang, displayName: display, known: period.journalKnown },
          )
        : null,
    [period, filters, lang, display],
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
  if (filters.category !== 'all') activeChips.push(['category', names.get(filters.category) ?? filters.category]);
  if (filters.type) activeChips.push(['type', w[types[filters.type]] ?? w[filters.type] ?? filters.type]);
  if (filters.min || filters.max) activeChips.push(['amount', `${filters.min || '0'}–${filters.max || '∞'} CHF`]);
  if (filters.sort !== 'newest') activeChips.push(['sort', w[filters.sort] ?? filters.sort]);
  if (filters.operation) activeChips.push(['operation', native.common.selectedEntry]);

  const mutate = useCallback(
    (work, message, options) =>
      runMutation((db) => {
        if (db.state.activeProfileId !== profile.id) throw new Error('Profile changed');
        return work(db);
      }, message, options),
    [runMutation, profile.id],
  );

  const restoreScroll = useCallback(
    (y) => {
      requestAnimationFrame(() => {
        if (mountedRef.current) scroll?.current?.scrollTo({ y, animated: false });
      });
    },
    [scroll],
  );

  async function confirmPaymentDirect(rowId, options) {
    const y = offset?.current ?? 0;
    const ok = await mutate((db) => db.confirmPayment(profile.id, month, rowId, date), w.paymentSaved, options);
    restoreScroll(y);
    return ok;
  }

  async function undoPaymentDirect(row, options) {
    const y = offset?.current ?? 0;
    const ok = await mutate((db) => db.undoPayment(profile.id, row.id), w.paymentSaved, options);
    restoreScroll(y);
    return ok;
  }

  function removeTransaction(row) {
    requestHold(
      isIncome(row) ? w.deleteIncome : w.confirm,
      () => mutate((db) => db.removeExpense(profile.id, row.id), native.toast.deleted),
    );
  }

  async function save(item, editing) {
    const saved = await mutate((db) => db.saveExpense(item, editing), native.toast.saved);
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

  const recurringDoneCount = overview
    ? overview.paymentRows.filter((r) => r.type === 'recurring-payment' || overview.paid.has(r.id)).length
    : 0;

  return (
    <View style={styles.stack}>
      <View style={styles.headerRow}>
        <Text
          accessibilityRole="header"
          style={[TYPOGRAPHY.screenTitle, styles.headerTitle, { color: theme.ink }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
        >
          {native.tabs.expenses}
        </Text>
        <PressableScale
          theme={theme}
          haptic="selection"
          disabled={busy}
          onPress={() => setFilterOpen(true)}
          style={[
            styles.filterPill,
            { backgroundColor: count ? theme.accent : theme.panel, borderColor: count ? theme.accent : theme.cardBorder ?? theme.line },
          ]}
        >
          <AppIcon name="sliders" size={15} color={count ? theme.onAccent : theme.ink} />
          <Text style={[styles.filterPillText, { color: count ? theme.onAccent : theme.ink }]} numberOfLines={1}>
            {count ? `${w.filters} · ${count}` : w.filters}
          </Text>
        </PressableScale>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickStrip}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={native.a11y.selectMonth}
          onPress={() => {
            haptics.selection();
            if (end) setFilterOpen(true);
            else setQuickMonthOpen(true);
          }}
          style={[styles.stripPill, { backgroundColor: theme.panel, borderColor: theme.cardBorder ?? theme.line }]}
        >
          <AppIcon name="calendar" size={14} color={theme.accent} />
          <Text style={[styles.stripText, TABULAR, { color: theme.ink }]} numberOfLines={1}>
            {periodLabel}
          </Text>
          <AppIcon name="chevron-down" size={13} color={theme.muted} />
        </Pressable>

        {[
          ['all', native.common.all],
          ['expense', t.expense],
          ['income', t.income],
        ].map(([dir, label]) => {
          const active = filters.direction === dir;
          return (
            <Pressable
              key={dir}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptics.selection();
                setFilters((prev) => ({ ...prev, direction: dir }));
              }}
              style={[
                styles.stripPill,
                {
                  backgroundColor: active ? theme.accentSoft : theme.panel,
                  borderColor: active ? theme.accent : theme.cardBorder ?? theme.line,
                },
              ]}
            >
              <Text style={[styles.stripText, { color: active ? theme.accent : theme.ink }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}

        {activeChips.map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={translate(lang, 'expenses.removeFilterA11y', { label })}
            onPress={() => {
              haptics.selection();
              setFilters((prev) => {
                if (key === 'category') return { ...prev, category: 'all' };
                if (key === 'type') return { ...prev, type: '' };
                if (key === 'amount') return { ...prev, min: '', max: '' };
                if (key === 'sort') return { ...prev, sort: 'newest' };
                return { ...defaults, month: prev.month, end: '' };
              });
            }}
            style={[styles.stripPill, { backgroundColor: theme.accentSoft, borderColor: 'transparent' }]}
          >
            <Text style={[styles.stripText, { color: theme.accent }]} numberOfLines={1}>
              {label}
            </Text>
            <AppIcon name="close" size={12} color={theme.accent} />
          </Pressable>
        ))}
      </ScrollView>

      {view?.error ? (
        <GlassCard theme={theme}>
          <EmptyState
            theme={theme}
            icon="alert"
            title={w.readError}
            actionLabel={native.errors.retry}
            onAction={() => setRetry((r) => r + 1)}
          />
        </GlassCard>
      ) : !period ? (
        <LoadingState theme={theme} rows={3} />
      ) : (
        <>
          <GlassCard theme={theme} padded={false}>
            <View style={styles.kpiGridRow}>
              <View style={[styles.kpiCell, { borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.line }]}>
                <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2}>{w.totalShort}</Text>
                <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                  {formatChf(overview.actualExpenses, lang)}
                </Text>
              </View>
              <View style={[styles.kpiCell, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.line }]}>
                <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2}>{t.received}</Text>
                <Text style={[styles.kpiVal, TABULAR, { color: theme.positive }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                  {formatChf(overview.receivedIncome, lang)}
                </Text>
              </View>
            </View>
            <View style={styles.kpiGridRow}>
              <View style={[styles.kpiCell, { borderRightWidth: StyleSheet.hairlineWidth, borderColor: theme.line }]}>
                <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2}>{w.additional}</Text>
                <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                  {formatChf(overview.additionalExpenses, lang)}
                </Text>
              </View>
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2}>{w.count}</Text>
                <Text style={[styles.kpiVal, TABULAR, { color: theme.accent }]} numberOfLines={1}>
                  {String(overview.count ?? '—')}
                </Text>
              </View>
            </View>
          </GlassCard>

          {overview.paymentRows.length ? (
            <View style={styles.groupBlock}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: recurringOpen }}
                onPress={() => {
                  haptics.selection();
                  setRecurringOpen((v) => !v);
                }}
                style={styles.collapsibleHeader}
              >
                <Text accessibilityRole="header" style={[styles.collapsibleTitle, { color: theme.muted }]} numberOfLines={2}>
                  {overview.paymentRows.some(isIncome) ? t.paymentTitle : w.payments}
                </Text>
                <View style={styles.collapsibleRight}>
                  <Text
                    style={[
                      styles.collapsibleMeta,
                      TABULAR,
                      { color: recurringDoneCount === overview.paymentRows.length ? theme.positive : theme.muted },
                    ]}
                    numberOfLines={1}
                  >
                    {recurringDoneCount}/{overview.paymentRows.length}
                  </Text>
                  <AppIcon name={recurringOpen ? 'chevron-up' : 'chevron-down'} size={15} color={theme.muted} />
                </View>
              </Pressable>

              {recurringOpen ? (
                <GlassCard theme={theme} padded={false}>
                  <View style={[styles.miniStrip, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }]}>
                    <View style={styles.miniCell}>
                      <Text style={[styles.miniLabel, { color: theme.muted }]} numberOfLines={2}>{native.expenses.plannedShort}</Text>
                      <Text style={[styles.miniVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                        {formatChf(overview.planned, lang)}
                      </Text>
                    </View>
                    <View style={styles.miniCell}>
                      <Text style={[styles.miniLabel, { color: theme.muted }]} numberOfLines={2}>{w.paid}</Text>
                      <Text style={[styles.miniVal, TABULAR, { color: theme.positive }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                        {formatChf(overview.confirmed, lang)}
                      </Text>
                    </View>
                    <View style={styles.miniCell}>
                      <Text style={[styles.miniLabel, { color: theme.muted }]} numberOfLines={2}>{w.remaining}</Text>
                      <Text style={[styles.miniVal, TABULAR, { color: theme.amber }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                        {formatChf(overview.open, lang)}
                      </Text>
                    </View>
                  </View>

                  {overview.paymentRows.some((row) => row.type === 'recurring' && !overview.paid.has(row.id)) && month <= current ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => { haptics.selection(); setPayDateOpen(true); }}
                      style={[styles.datePillRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }]}
                    >
                      <AppIcon name="calendar" size={15} color={theme.accent} />
                      <Text style={[styles.datePillLabel, { color: theme.muted }]} numberOfLines={1}>{t.paymentDate}</Text>
                      <Text style={[styles.datePillVal, TABULAR, { color: theme.accent }]} numberOfLines={1}>
                        {formatDate(date, lang)}
                      </Text>
                      <AppIcon name="chevron-right" size={15} color={theme.muted} />
                    </Pressable>
                  ) : null}

                  {overview.paymentRows.map((row, idx) => {
                    const paid = row.type === 'recurring-payment' ? row : overview.paid.get(row.id);
                    const income = isIncome(row);
                    const targetRow = paid ?? row;
                    const rowTitle = display(targetRow);
                    const statusText = paid
                      ? `${income ? t.confirmed : w.paid} · ${formatDate(paid.date, lang)}`
                      : (income ? t.planned : w.scheduled);
                    return (
                      <View key={row.id}>
                        {idx > 0 ? <View style={[styles.insetDivider, { backgroundColor: theme.line }]} /> : null}
                        <View style={styles.recRow}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              haptics.selection();
                              setSelectedRow(targetRow);
                            }}
                            style={({ pressed }) => [styles.recMainTouch, pressed && { backgroundColor: theme.soft }]}
                          >
                            <CategoryBadge categoryId={targetRow.categoryId} theme={theme} size={34} />
                            <View style={styles.rowTextCol}>
                              <Text style={[styles.rowTitle, { color: theme.ink }]} numberOfLines={2}>
                                {rowTitle}
                              </Text>
                              <Text style={[styles.rowSub, TABULAR, { color: paid ? theme.positive : theme.muted }]} numberOfLines={1}>
                                {statusText}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.rowAmt,
                                TABULAR,
                                { color: income ? theme.positive : theme.ink },
                              ]}
                              numberOfLines={1}
                            >
                              {income ? '+' : ''}{formatChf(cents(targetRow.amount), lang)}
                            </Text>
                          </Pressable>
                          <PaymentHoldButton
                            checked={Boolean(paid)}
                            disabled={busy || (!paid && !checkedDate)}
                            theme={theme}
                            accessibilityLabel={rowTitle}
                            accessibilityHint={paid ? holdHint : undefined}
                            reverseActionLabel={income ? t.undo : w.undo}
                            confirmActionLabel={income ? t.confirm : native.pay}
                            onConfirm={() => confirmPaymentDirect(row.id, { haptic: 'none' })}
                            onReverse={() => undoPaymentDirect(paid, { haptic: 'none' })}
                            onShortTapPaid={() => showToast?.(holdHint)}
                          />
                        </View>
                      </View>
                    );
                  })}
                </GlassCard>
              ) : null}
            </View>
          ) : null}

          <View style={styles.groupBlock}>
            <SectionHeaderRow
              theme={theme}
              title={`${w.filtered} · ${journal.visible.length}`}
              right={`−${formatChf(journal.actualExpenses, lang)}${journal.receivedIncome > 0 ? `  +${formatChf(journal.receivedIncome, lang)}` : ''}`}
              rightColor={theme.ink}
            />

            <View style={[styles.searchBox, { backgroundColor: theme.panel, borderColor: theme.cardBorder ?? theme.line }]}>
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={native.a11y.clearSearch}
                  hitSlop={8}
                  onPress={() => setFilters((prev) => ({ ...prev, search: '' }))}
                >
                  <AppIcon name="close" size={16} color={theme.muted} />
                </Pressable>
              ) : null}
            </View>

            {journal.plans.length ? (
              <Text style={[styles.scheduledHint, TABULAR, { color: theme.muted }]}>
                {w.scheduled}: {formatChf(journal.plannedRecurring, lang)}
              </Text>
            ) : null}

            <GlassCard theme={theme} padded={false}>
              {!journal.visible.length ? (
                <View style={{ padding: 16 }}>
                  <EmptyState
                    theme={theme}
                    icon="expenses"
                    title={w.empty}
                    actionLabel={native.expenses.addAction}
                    onAction={() => setEditor({})}
                  />
                </View>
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
                          <View
                            style={[
                              styles.dateHeaderBar,
                              { backgroundColor: theme.soft },
                              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
                            ]}
                          >
                            <Text style={[styles.dateHeaderText, TABULAR, { color: theme.muted }]}>
                              {formatDate(row.date, lang)}
                            </Text>
                          </View>
                        ) : (
                          <View style={[styles.insetDivider, { backgroundColor: theme.line }]} />
                        )}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            haptics.selection();
                            setSelectedRow(row);
                          }}
                          style={({ pressed }) => [styles.txRow, pressed && { backgroundColor: theme.soft }]}
                        >
                          <CategoryBadge categoryId={row.categoryId} theme={theme} size={36} />
                          <View style={styles.rowTextCol}>
                            <Text style={[styles.rowTitle, { color: theme.ink }]} numberOfLines={2}>
                              {display(row)}
                            </Text>
                            <Text style={[styles.rowSub, { color: theme.muted }]} numberOfLines={1}>
                              {typeTag}{row.note ? ` · ${row.note}` : ''}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.rowAmt,
                              TABULAR,
                              { color: income ? theme.positive : theme.ink },
                            ]}
                            numberOfLines={1}
                          >
                            {income ? '+' : ''}{formatChf(cents(row.amount), lang)}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </GlassCard>
          </View>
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
            selectedRow.type === 'recurring-payment' ? (
              <PillButton
                theme={theme}
                variant="danger"
                icon="undo"
                label={isIncome(selectedRow) ? t.undo : w.undo}
                disabled={busy}
                onPress={async () => {
                  const row = selectedRow;
                  setSelectedRow(null);
                  await undoPaymentDirect(row, { haptic: 'warning' });
                }}
                style={{ flex: 1 }}
              />
            ) : (
              <>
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
                <PillButton
                  theme={theme}
                  variant="danger"
                  icon="trash"
                  label={w.del}
                  disabled={busy}
                  onPress={() => {
                    const row = selectedRow;
                    setSelectedRow(null);
                    removeTransaction(row);
                  }}
                  style={{ flex: 1 }}
                />
              </>
            )
          }
        >
          <View style={styles.detailSheetRow}>
            <CategoryBadge categoryId={selectedRow.categoryId} theme={theme} size={44} />
            <View style={styles.rowTextCol}>
              <Text style={[TYPOGRAPHY.bodyStrong, { color: theme.ink }]} numberOfLines={2}>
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
          {selectedRow.type === 'recurring-payment' ? (
            <Text style={[styles.hint, { color: theme.muted }]}>{holdHint}</Text>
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
          recentRows={period?.rows ?? []}
          currentRow={editor.row}
          close={() => !busy && setEditor(null)}
        />
      ) : null}

      <MonthPickerSheet
        visible={quickMonthOpen}
        theme={theme}
        lang={lang}
        value={month}
        onSelect={(m) => {
          setFilters((prev) => ({ ...prev, month: m, end: '', operation: '' }));
          setDateInput(null);
        }}
        onClose={() => setQuickMonthOpen(false)}
      />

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
});

const styles = StyleSheet.create({
  stack: { gap: 14 },
  flex1: { flex: 1, minWidth: 0 },
  groupBlock: { gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 2 },
  headerTitle: { flex: 1, minWidth: 0 },
  filterPill: {
    flexShrink: 0,
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterPillText: { fontSize: 13, fontWeight: '600' },
  quickStrip: { gap: 8, paddingHorizontal: 2, paddingVertical: 1 },
  stripPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stripText: { fontSize: 13, fontWeight: '500' },
  kpiGridRow: { flexDirection: 'row' },
  kpiCell: { flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 12, gap: 3 },
  kpiLabel: { fontSize: 12, fontWeight: '500' },
  kpiVal: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 6,
    minHeight: 28,
  },
  collapsibleTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  collapsibleRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  collapsibleMeta: { fontSize: 12, fontWeight: '600' },
  miniStrip: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 11, gap: 8 },
  miniCell: { flex: 1, minWidth: 0, gap: 2 },
  miniLabel: { fontSize: 11, fontWeight: '500' },
  miniVal: { fontSize: 13.5, fontWeight: '600' },
  datePillRow: {
    minHeight: TOUCH_MIN,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datePillLabel: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '500' },
  datePillVal: { flexShrink: 0, fontSize: 13, fontWeight: '600' },
  recRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 10 },
  recMainTouch: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 10,
  },
  rowTextCol: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14.5, fontWeight: '500', lineHeight: 19 },
  rowSub: { fontSize: 12, marginTop: 1 },
  rowAmt: { flexShrink: 0, fontSize: 14.5, fontWeight: '600', marginLeft: 8 },
  insetDivider: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
  searchBox: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 8 },
  scheduledHint: { fontSize: 12, paddingHorizontal: 6 },
  dateHeaderBar: { paddingHorizontal: 14, paddingVertical: 6 },
  dateHeaderText: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  txRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  detailSheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  noteBox: { borderRadius: RADIUS.md, padding: 12 },
  noteText: { fontSize: 14, lineHeight: 20 },
  resetLink: { fontSize: 14, fontWeight: '600' },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  heroInput: { fontSize: 24, fontWeight: '700', minHeight: 56 },
  recentWrap: { gap: 6 },
  recentHint: { fontSize: 11, fontWeight: '500' },
  quickChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  recentChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  recentChipText: { fontSize: 12.5, fontWeight: '600' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCell: {
    flexBasis: '30%',
    flexGrow: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  catCellText: { fontSize: 11, fontWeight: '500', textAlign: 'center', paddingHorizontal: 4 },
  catFilterWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  catFilterChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
  },
  catFilterText: { fontSize: 12.5, fontWeight: '500' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  dateTrigger: {
    flex: 1,
    minWidth: 130,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dateTriggerText: { fontSize: 14, fontWeight: '500' },
  hint: { fontSize: 12, lineHeight: 17 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  errorText: { flex: 1, fontSize: 13, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 8 },
  rangeTile: { flex: 1, minWidth: 0, borderRadius: RADIUS.md, padding: 12, gap: 3, minHeight: 58, justifyContent: 'center' },
  rangeLabel: { fontSize: 11, fontWeight: '500' },
  rangeVal: { fontSize: 15, fontWeight: '600' },
});
