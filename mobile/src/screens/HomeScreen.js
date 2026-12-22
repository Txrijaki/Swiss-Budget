import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { categoryLabel, formatChf, tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';

const MODES = ['actual', 'budget', 'total'];

export function HomeScreen({
  theme,
  lang,
  month,
  profile,
  mode,
  onModeChange,
  report,
}) {
  const w = tr(lang);
  const balanceColor =
    report.balance != null && report.balance < 0
      ? theme.danger
      : theme.positive;

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.eyebrow, { color: theme.muted }]}>
              {profile.name} · {month}
            </Text>
            <Text style={[styles.label, { color: theme.muted }]}>
              {w.balance} ({w.modes[mode]})
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: theme.soft }]}>
            <Text style={[styles.badgeText, { color: theme.accent }]}>
              {w.offlineBadge}
            </Text>
          </View>
        </View>
        <Text style={[styles.heroAmount, TABULAR, { color: balanceColor }]}>
          {formatChf(report.balance, lang)}
        </Text>

        <View
          style={[
            styles.segmented,
            { backgroundColor: theme.soft, borderColor: theme.line },
          ]}
        >
          {MODES.map((key) => {
            const active = key === mode;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onModeChange(key)}
                style={[
                  styles.segment,
                  active && { backgroundColor: theme.accent },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? theme.onAccent : theme.ink },
                  ]}
                >
                  {w.modes[key]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassCard>

      <View style={styles.metricsGrid}>
        <GlassCard theme={theme} style={styles.metricCard}>
          <Text style={[styles.metricLabel, { color: theme.muted }]}>
            {w.netIncome}
          </Text>
          <Text style={[styles.metricValue, TABULAR, { color: theme.ink }]}>
            {formatChf(report.net, lang)}
          </Text>
        </GlassCard>
        <GlassCard theme={theme} style={styles.metricCard}>
          <Text style={[styles.metricLabel, { color: theme.muted }]}>
            {w.spending}
          </Text>
          <Text style={[styles.metricValue, TABULAR, { color: theme.ink }]}>
            {formatChf(report.spending, lang)}
          </Text>
        </GlassCard>
      </View>

      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: theme.ink }]}>
            {w.plannedSavings}
          </Text>
          <Text style={[styles.sectionValue, TABULAR, { color: theme.accent }]}>
            {formatChf(report.plannedSavings, lang)}
          </Text>
        </View>
        {report.base?.payrollDetails?.reserve?.amount === null ? (
          <Text style={[styles.warnText, { color: theme.amber }]}>
            {w.payroll.incomplete}
          </Text>
        ) : null}
      </GlassCard>

      <GlassCard theme={theme}>
        <Text style={[styles.sectionTitle, styles.mb10, { color: theme.ink }]}>
          {w.topCategories}
        </Text>
        {report.ranked.length === 0 ? (
          <Text style={[styles.mutedText, { color: theme.muted }]}>
            {w.noExpenses}
          </Text>
        ) : (
          report.ranked.slice(0, 6).map((item) => {
            const share =
              report.spending > 0
                ? Math.min(100, (item.amount * 100) / report.spending)
                : 0;
            return (
              <View key={item.id} style={styles.catRow}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.catName, { color: theme.ink }]}>
                    {categoryLabel(item.id, lang)}
                  </Text>
                  <Text
                    style={[styles.catAmount, TABULAR, { color: theme.ink }]}
                  >
                    {formatChf(item.amount, lang)} · {share.toFixed(0)}%
                  </Text>
                </View>
                <View style={[styles.barTrack, { backgroundColor: theme.soft }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: theme.accentBright,
                        width: `${share}%`,
                      },
                    ]}
                  />
                </View>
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
    gap: 8,
  },
  eyebrow: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  label: { fontSize: 13 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  heroAmount: { fontSize: 32, fontWeight: '700', marginVertical: 10 },
  segmented: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '600' },
  metricsGrid: { flexDirection: 'row', gap: 12 },
  metricCard: { flex: 1 },
  metricLabel: { fontSize: 12, marginBottom: 6 },
  metricValue: { fontSize: 18, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  sectionValue: { fontSize: 16, fontWeight: '700' },
  mb10: { marginBottom: 10 },
  mutedText: { fontSize: 13 },
  catRow: { marginBottom: 10 },
  catName: { fontSize: 14, fontWeight: '500' },
  catAmount: { fontSize: 13, fontWeight: '600' },
  barTrack: {
    height: 6,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginTop: 5,
  },
  barFill: { height: '100%', borderRadius: RADIUS.pill },
  warnText: { fontSize: 12, fontWeight: '600', marginTop: 8 },
});
