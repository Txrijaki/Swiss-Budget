import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { categoryLabel, formatChf, tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';

export function BudgetScreen({
  theme,
  lang,
  report,
  busy,
  onPayLine,
  onUndoPayment,
}) {
  const w = tr(lang);
  const payable = report.lines.filter((line) => line.id || line.paid);

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>{w.budgetPlan}</Text>
        <View style={styles.summaryRow}>
          <View>
            <Text style={[styles.label, { color: theme.muted }]}>
              {w.modes.budget}
            </Text>
            <Text style={[styles.value, TABULAR, { color: theme.ink }]}>
              {formatChf(report.planned, lang)}
            </Text>
          </View>
          <View>
            <Text style={[styles.label, { color: theme.muted }]}>{w.paid}</Text>
            <Text style={[styles.value, TABULAR, { color: theme.positive }]}>
              {formatChf(report.confirmedRecurring, lang)}
            </Text>
          </View>
          <View>
            <Text style={[styles.label, { color: theme.muted }]}>{w.open}</Text>
            <Text style={[styles.value, TABULAR, { color: theme.amber }]}>
              {formatChf(report.remaining, lang)}
            </Text>
          </View>
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        {payable.map((line) => {
          const isPaid = Boolean(line.paid);
          const key = line.id ?? line.paid.id;
          const title =
            line.name ||
            line.paid?.name ||
            categoryLabel(line.categoryId, lang);
          const displayAmount = isPaid
            ? Math.round(line.paid.amount * 100)
            : line.amount;
          return (
            <View
              key={key}
              style={[styles.lineRow, { borderBottomColor: theme.line }]}
            >
              <View style={styles.lineInfo}>
                <Text
                  style={[styles.lineName, { color: theme.ink }]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                <Text
                  style={[
                    styles.lineSub,
                    TABULAR,
                    { color: isPaid ? theme.positive : theme.muted },
                  ]}
                >
                  {formatChf(displayAmount, lang)} ·{' '}
                  {isPaid ? `${w.paid} (${line.paid.date})` : w.open}
                </Text>
              </View>
              <Pressable
                disabled={busy}
                onPress={() =>
                  isPaid ? onUndoPayment(line.paid.id) : onPayLine(line.id)
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: isPaid ? theme.soft : theme.accent,
                    opacity: busy ? 0.5 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionText,
                    { color: isPaid ? theme.ink : theme.onAccent },
                  ]}
                >
                  {isPaid ? w.undo : w.pay}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: { fontSize: 12, marginBottom: 4 },
  value: { fontSize: 15, fontWeight: '700' },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  lineInfo: { flex: 1 },
  lineName: { fontSize: 14, fontWeight: '600' },
  lineSub: { fontSize: 12, marginTop: 2 },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  actionText: { fontSize: 12, fontWeight: '600' },
});
