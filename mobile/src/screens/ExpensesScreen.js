import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cents, filterJournal, isIncome, validMonth, validatePaymentDate, zurichDate } from '../core';
import { Action, Choices, Field, FormModal } from '../components/NativeForm';
import { GlassCard } from '../components/GlassCard';
import { expenseOverview, formatDate, makeExpense, newId } from '../expenses.mjs';
import { parseAmount } from '../budget.mjs';
import { formatChf, tr } from '../i18n';
import { categoryList, incomeCategory, INCOME, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';

const defaults = { operation: '', category: 'all', direction: 'all', type: '', min: '', max: '', sort: 'newest', search: '' };
const types = { regular: 'regular', recurring: 'recurring', 'one-time': 'once' };

function ExpenseEditor({ theme, lang, profile, names, currentRow, busy, save, close }) {
  const w = WORDS[lang];
  const t = INCOME[lang];
  const [draft, setDraft] = useState(() => ({
    direction: isIncome(currentRow ?? {}) ? 'income' : 'expense',
    name: currentRow?.name ?? '', note: currentRow?.note ?? '',
    amount: currentRow ? String(currentRow.amount) : '', date: currentRow?.date ?? zurichDate(),
    categoryId: currentRow?.categoryId ?? '', type: currentRow?.type ?? 'regular',
  }));
  const [error, setError] = useState('');
  const change = key => value => setDraft(previous => ({ ...previous, [key]: value }));
  const income = draft.direction === 'income';
  const available = [...names].filter(([id]) => id === currentRow?.categoryId ||
    (incomeCategory(id) === income && !Object.hasOwn(profile.archivedCategories ?? {}, id)));
  if (currentRow && !names.has(currentRow.categoryId)) available.push([currentRow.categoryId, w.uncat]);
  async function submit() {
    let item;
    try {
      if (!available.some(([id]) => id === draft.categoryId)) throw new Error('Category required');
      item = makeExpense(draft, profile.id, currentRow?.id ?? newId('exp-'), new Date().toISOString());
    } catch {
      setError(w.invalid);
      return;
    }
    setError('');
    if (!await save(item, !!currentRow)) setError(tr(lang).errors.storageError);
  }
  return (
    <FormModal theme={theme} title={currentRow ? w.edit : t[draft.direction]} onClose={close}
      footer={<><Action theme={theme} label={w.cancel} disabled={busy} onPress={close} />
        <Action theme={theme} label={currentRow ? w.update : income ? t.save : w.add} selected disabled={busy} onPress={submit} /></>}>
      <Choices theme={theme} label={t.direction} options={Object.entries({expense:t.expense, income:t.income})}
        value={draft.direction} disabled={!!currentRow || busy}
        onChange={direction => setDraft(previous => ({ ...previous, direction, categoryId: '' }))} />
      <Field theme={theme} label={w.name} value={draft.name} onChangeText={change('name')} maxLength={120} />
      <Field theme={theme} label={w.amount} value={draft.amount} onChangeText={change('amount')} keyboardType="decimal-pad" />
      <Choices theme={theme} label={w.category} options={available} value={draft.categoryId} onChange={change('categoryId')} />
      <Field theme={theme} label={w.date + ' (YYYY-MM-DD)'} value={draft.date} onChangeText={change('date')}
        keyboardType="numbers-and-punctuation" maxLength={10} />
      <Choices theme={theme} label={w.type} options={Object.entries(types).map(([id,key]) => [id, w[key]])}
        value={draft.type} onChange={change('type')} />
      {draft.type === 'recurring' && <Text style={{ color: theme.muted }}>{income ? t.recurring : w.recurringHint}</Text>}
      <Field theme={theme} label={w.note} value={draft.note} onChangeText={change('note')} maxLength={240} />
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text>}
    </FormModal>
  );
}

function JournalFilters({ theme, lang, options, initial, current, onApply, close }) {
  const w = WORDS[lang], t = INCOME[lang], ru = lang === 'ru';
  const [value, setValue] = useState(initial);
  const set = key => input => setValue(previous => ({ ...previous, [key]: input }));
  const startOk = validMonth(value.month);
  const endOk = !value.end || (validMonth(value.end) && value.end >= value.month);
  const amountsOk = ['min','max'].every(key => value[key] === '' || parseAmount(value[key]) !== null) &&
    (!value.min || !value.max || parseAmount(value.min) <= parseAmount(value.max));
  return (
    <FormModal theme={theme} title={w.filters} onClose={close}
      footer={<><Action theme={theme} label={w.clear} onPress={() => setValue({ ...defaults, month: current, end: '' })} />
        <Action theme={theme} label={w.cancel} onPress={close} />
        <Action theme={theme} label={w.filtersDone} disabled={!startOk || !endOk || !amountsOk}
          selected onPress={() => onApply(value)} /></>}>
      <Field theme={theme} label={w.month + ' (YYYY-MM)'} value={value.month} onChangeText={set('month')} maxLength={7} />
      <Field theme={theme} label={w.endMonth + ' (YYYY-MM)'} value={value.end} onChangeText={set('end')} maxLength={7} />
      <Choices theme={theme} label={t.direction} value={value.direction} onChange={set('direction')}
        options={Object.entries({all:ru ? 'Все' : 'Alle',expense:t.expense,income:t.income})} />
      <Choices theme={theme} label={w.category} value={value.category} onChange={set('category')} options={options} />
      {['min','max'].map(key => <Field key={key} theme={theme} label={w[key]} value={value[key]} onChangeText={set(key)} keyboardType="decimal-pad" />)}
      <Choices theme={theme} label={w.type} value={value.type} onChange={set('type')}
        options={[[ '', w.allTypes ], ['actual', w.count], ['total', w.combinedFilter],
          ...Object.entries(types).map(([id,key]) => [id,w[key]]), ['recurring-payment', w.paid]]} />
      <Choices theme={theme} label={w.sort} value={value.sort} onChange={set('sort')}
        options={['newest','oldest','high','low'].map(key => [key,w[key]])} />
    </FormModal>
  );
}

export function ExpensesScreen({ theme, lang, profile, store, current, revision, busy, runMutation, requestHold, composerRequest, target }) {
  const w = WORDS[lang], t = INCOME[lang];
  const [filters, setFilters] = useState(() => ({
    ...defaults, month: target?.month ?? current, end: '',
    ...(target ? { operation: target.operation ?? '', category: target.category, direction: 'expense',
      type: target.operation ? 'actual' : { actual:'actual', budget:'recurring', total:'total' }[target.mode] ?? '' } : {}),
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [dateInput, setDateInput] = useState(null);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const { month, end } = filters;
  useEffect(() => {
    let currentRequest = true;
    store.readPeriod(profile.id, month, end || month).then(
      period => { if (currentRequest) setResult({ month, end, revision, period }); },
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
  const display = row => paymentDisplayName(row, lang, profile) || names.get(row.categoryId) || w.uncat;
  const date = dateInput ?? (month === current ? zurichDate() : month + '-01');
  const checkedDate = validatePaymentDate(date, month);
  const stat = (label, value) => <Text style={{ color: theme.ink }}>{label} · {formatChf(value, lang)}</Text>;
  const heading = label => <Text accessibilityRole="header" style={[styles.heading,{ color: theme.ink }]}>{label}</Text>;
  const overview = period && expenseOverview(period);
  const journal = period && filterJournal(period.journal ?? period.rows, {
    ...filters, min: filters.min.replace(',', '.'), max: filters.max.replace(',', '.'),
  }, { locale: lang, displayName: display, known: period.journalKnown });
  const count = [month !== current, end, filters.direction !== 'all', filters.category !== 'all',
    filters.min, filters.max, filters.type, filters.sort !== 'newest'].filter(Boolean).length;
  function mutate(work, message) {
    return runMutation(db => {
      if (db.state.activeProfileId !== profile.id) throw new Error('Profile changed');
      return work(db);
    }, message);
  }
  function remove(row) {
    const paid = row.type === 'recurring-payment';
    requestHold(paid ? w.confirmUndo : isIncome(row) ? w.deleteIncome : w.confirm, () =>
      mutate(db => paid ? db.undoPayment(profile.id, row.id) : db.removeExpense(profile.id, row.id),
        paid ? w.paymentSaved : tr(lang).toast.deleted));
  }
  async function save(item, editing) {
    const saved = await mutate(db => db.saveExpense(item, editing), tr(lang).toast.saved);
    if (saved) {
      setEditor(null);
      if (!editing || item.date.slice(0,7) !== month) {
        setFilters({ ...defaults, month: item.date.slice(0,7), end: '' });
        setDateInput(null);
      }
    }
    return saved;
  }
  return (
    <View style={styles.stack}>
      <View style={styles.actions}>
        {heading(t.journal)}
        <Action theme={theme} label={w.filters + (count ? ' · ' + count : '')} onPress={() => setFilterOpen(true)} disabled={busy} />
      </View>
      <Text style={{ color: theme.muted }}>{w.month} · {month}{end ? ' – ' + end : ''}</Text>
      {view?.error ? <Action theme={theme} label={w.readError + ' ↻'} onPress={() => setRetry(retry + 1)} /> : !period ?
        <Text style={{ color: theme.muted }}>…</Text> : <>
          <View style={styles.stats}>
            {[[w.totalShort, formatChf(overview.actualExpenses, lang)],
              [t.received, formatChf(overview.receivedIncome, lang)],
              [w.additional, formatChf(overview.additionalExpenses, lang)],
              [w.count, overview.count ?? '—']].map(([label, value]) => (
                <GlassCard key={label} theme={theme} style={styles.stat}>
                  <Text style={{ color: theme.muted }}>{label}</Text>
                  <Text style={[styles.heading, { color: theme.ink }]}>{value}</Text>
                </GlassCard>
              ))}
          </View>
          <GlassCard theme={theme}>
            <View style={styles.stack}>
              {heading(overview.paymentRows.some(isIncome) ? t.paymentTitle : w.payments)}
              {stat(w.scheduled, overview.planned)}
              {stat(w.paid, overview.confirmed)}
              {stat(w.remaining, overview.open)}
              {overview.paymentRows.some(row => row.type === 'recurring' && !overview.paid.has(row.id)) && month <= current &&
                <Field theme={theme} label={t.paymentDate + ' (YYYY-MM-DD)'} value={date} onChangeText={setDateInput} maxLength={10} />}
              {overview.paymentRows.map(row => {
                const paid = row.type === 'recurring-payment' ? row : overview.paid.get(row.id);
                const income = isIncome(row);
                return <View key={row.id} style={[styles.line, { borderColor: theme.line }]}>
                  <Text style={{ color: theme.ink }}>{display(paid ?? row)} · {formatChf(cents((paid ?? row).amount), lang)}</Text>
                  {paid && <Text style={{ color: theme.positive }}>{formatDate(paid.date, lang)} · {income ? t.confirmed : w.paid}</Text>}
                  <Action theme={theme} label={paid ? income ? t.undo : w.undo : income ? t.confirm : w.confirmPayment}
                    disabled={busy || (!paid && !checkedDate)}
                    onPress={() => paid ? remove(paid) : mutate(db => db.confirmPayment(profile.id, month, row.id, date), w.paymentSaved)} />
                </View>;
              })}
            </View>
          </GlassCard>
          <GlassCard theme={theme}>
            <View style={styles.stack}>
              <Field theme={theme} label={w.search} value={filters.search}
                onChangeText={search => setFilters(previous => ({ ...previous, search, operation: '' }))} />
              {heading(w.filtered + ' · ' + journal.visible.length)}
              {!!filters.operation && <Action theme={theme} label={w.clear}
                onPress={() => setFilters(previous => ({ ...defaults, month: previous.month, end: '' }))} />}
              {stat(w.total, journal.actualExpenses)}
              {stat(t.received, journal.receivedIncome)}
              {!!journal.plans.length && stat(w.scheduled, journal.plannedRecurring)}
              {!journal.visible.length && <Text style={{ color: theme.muted }}>{w.empty}</Text>}
              {journal.visible.map((row,index) => {
                const payment = row.type === 'recurring-payment';
                const income = isIncome(row);
                const sameDate = ['oldest','newest'].includes(filters.sort) && journal.visible[index - 1]?.date === row.date;
                return <View key={row.id} style={[styles.line,{ borderColor: theme.line }]}>
                  {!sameDate && <Text style={{ color: theme.muted }}>{formatDate(row.date, lang)}</Text>}
                  <Text style={{ color: theme.ink }}>{display(row)} · {formatChf(cents(row.amount), lang)}</Text>
                  <Text style={{ color: theme.muted }}>
                    {income ? t[payment ? 'confirmed' : row.type === 'recurring' ? 'planned' : 'income'] : w[payment ? 'paid' : types[row.type]]}
                    {row.note ? ' · ' + row.note : ''}
                  </Text>
                  <View style={styles.actions}>
                    {!payment && <Action theme={theme} disabled={busy} label={w.edit} onPress={() => setEditor({ row })} />}
                    <Action theme={theme} disabled={busy} danger label={payment ? income ? t.undo : w.undo : w.del}
                      onPress={() => remove(row)} />
                  </View>
                </View>;
              })}
            </View>
          </GlassCard>
        </>}
      {filterOpen && <JournalFilters {...{theme,lang,current}} initial={filters} close={() => setFilterOpen(false)}
        options={[[ 'all', w.all ], ...names]} onApply={next => { setFilters(next); setDateInput(null); setFilterOpen(false); }} />}
      {editor && <ExpenseEditor {...{theme,lang,profile,names,busy,save}} currentRow={editor.row} close={() => !busy && setEditor(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexBasis: '45%', flexGrow: 1 },
  heading: { fontSize: 17, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  line: { paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, gap: 5 },
});
