import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { filterJournal, safeNum } from '../core';
import { GlassCard } from '../components/GlassCard';
import { CATEGORIES, categoryLabel, formatChf, tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';

export function ExpensesScreen({
  theme,
  lang,
  rows,
  known,
  busy,
  onAddExpense,
  onDeleteExpense,
  onUndoPayment,
}) {
  const w = tr(lang);
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('sys-food');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const journal = filterJournal(
    rows,
    { direction: 'expense', type: 'actual', sort: 'newest' },
    { locale: lang, known },
  );

  async function handleSave() {
    const parsed = safeNum(amountInput.replace(',', '.'));
    if (parsed <= 0) {
      setError(w.invalidAmount);
      return;
    }
    setError('');
    await onAddExpense({
      amount: parsed,
      categoryId,
      note: note.trim(),
    });
    setAmountInput('');
    setNote('');
  }

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>{w.addExpense}</Text>
        <Text style={[styles.label, { color: theme.muted }]}>
          {w.amountChf}
        </Text>
        <TextInput
          value={amountInput}
          onChangeText={setAmountInput}
          placeholder="24.50"
          placeholderTextColor={theme.muted}
          keyboardType="decimal-pad"
          style={[
            styles.input,
            TABULAR,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />

        <Text style={[styles.label, { color: theme.muted }]}>{w.category}</Text>
        <View style={styles.chips}>
          {CATEGORIES.map((cat) => {
            const active = cat.id === categoryId;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setCategoryId(cat.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.accent : theme.soft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? theme.onAccent : theme.ink },
                  ]}
                >
                  {cat[lang === 'ru' ? 'ru' : 'de']}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.muted }]}>
          {w.noteOptional}
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Coop / Migros"
          placeholderTextColor={theme.muted}
          style={[
            styles.input,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />

        {error ? (
          <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>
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
            {w.saveExpense}
          </Text>
        </Pressable>
      </GlassCard>

      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: theme.ink }]}>
            {w.journal} ({journal.visible.length})
          </Text>
          <Text style={[styles.total, TABULAR, { color: theme.accent }]}>
            {formatChf(journal.actualExpenses, lang)}
          </Text>
        </View>
        {journal.visible.length === 0 ? (
          <Text style={[styles.muted, { color: theme.muted }]}>
            {w.noExpenses}
          </Text>
        ) : (
          journal.visible.map((row) => {
            const isPayment = row.type === 'recurring-payment';
            return (
              <View
                key={row.id}
                style={[styles.entryRow, { borderBottomColor: theme.line }]}
              >
                <View style={styles.entryInfo}>
                  <Text style={[styles.entryTitle, { color: theme.ink }]}>
                    {row.name || categoryLabel(row.categoryId, lang)}
                  </Text>
                  <Text style={[styles.entryMeta, { color: theme.muted }]}>
                    {row.date}
                    {row.note ? ` · ${row.note}` : ''}
                  </Text>
                </View>
                <Text
                  style={[styles.entryAmount, TABULAR, { color: theme.ink }]}
                >
                  −{formatChf(Math.round(row.amount * 100), lang)}
                </Text>
                <Pressable
                  disabled={busy}
                  onPress={() =>
                    isPayment ? onUndoPayment(row.id) : onDeleteExpense(row.id)
                  }
                  style={[styles.delBtn, { backgroundColor: theme.soft }]}
                >
                  <Text style={[styles.delText, { color: theme.danger }]}>
                    {isPayment ? w.undo : w.delete}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  total: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  error: { fontSize: 12, marginTop: 8 },
  primaryBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  muted: { fontSize: 13 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  entryInfo: { flex: 1 },
  entryTitle: { fontSize: 14, fontWeight: '600' },
  entryMeta: { fontSize: 12, marginTop: 2 },
  entryAmount: { fontSize: 13, fontWeight: '700' },
  delBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  delText: { fontSize: 11, fontWeight: '600' },
});
