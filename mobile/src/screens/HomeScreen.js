import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { cents, previousMonth } from '../core';
import { homeGroup, homeLayout, homePeriod, homeReports } from '../home.mjs';
import { categoryColor } from '../charts-logic.mjs';
import { formatMonthLong, formatMonthShort, shiftMonth } from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { GlassCard } from '../components/GlassCard';
import {
  AnimatedBalance,
  BottomSheet,
  CollapsibleSection,
  EmptyState,
  ListRow,
  LoadingState,
  PillButton,
  PressableScale,
  ProgressBar,
  SectionHeaderRow,
  SegmentedControl,
} from '../components/DesignSystem';
import { CashflowBarChart, CategoryDonutChart, SavingsLineChart } from '../components/Charts';
import { MonthPickerSheet } from '../components/DatePickerSheet';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatChf, t, tr } from '../i18n';
import { historySeries, savingsWindow } from '../history.mjs';
import { formatDate } from '../expenses.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, INCOME, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';

export function HomeLayoutSettings({ theme, lang, profile, save, busy }) {
  const { order, hidden } = homeLayout(profile.dashboard);
  const native = tr(lang);
  const blockLabels = native.home.blockLabels;
  function move(index, step) {
    const next = [...order];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    haptics.selection();
    save({ order: next, hidden });
  }
  return (
    <View style={styles.stack}>
      {order.map((id, index) => {
        const isHidden = hidden.includes(id);
        const canUp = index > 0 && homeGroup(order[index - 1]) === homeGroup(id);
        const canDown = index < order.length - 1 && homeGroup(order[index + 1]) === homeGroup(id);
        return (
          <View key={id} style={[styles.orderRow, { backgroundColor: theme.soft }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ checked: !isHidden }}
              disabled={busy}
              onPress={() => {
                haptics.selection();
                save({
                  order,
                  hidden: isHidden ? hidden.filter((key) => key !== id) : [...hidden, id],
                });
              }}
              style={styles.orderToggle}
            >
              <View style={[styles.orderCheck, { backgroundColor: isHidden ? theme.panel : theme.accent }]}>
                {!isHidden ? <AppIcon name="check" size={13} color={theme.onAccent} strokeWidth={2.8} /> : null}
              </View>
              <Text style={[styles.orderTitle, { color: isHidden ? theme.muted : theme.ink }]} numberOfLines={2}>
                {blockLabels[id] ?? id}
              </Text>
            </Pressable>
            <View style={styles.orderArrows}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={native.a11y.moveUp}
                hitSlop={4}
                disabled={busy || !canUp}
                onPress={() => move(index, -1)}
                style={[styles.arrowBtn, { backgroundColor: theme.panel, opacity: canUp ? 1 : 0.3 }]}
              >
                <AppIcon name="arrow-up" size={15} color={theme.ink} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={native.a11y.moveDown}
                hitSlop={4}
                disabled={busy || !canDown}
                onPress={() => move(index, 1)}
                style={[styles.arrowBtn, { backgroundColor: theme.panel, opacity: canDown ? 1 : 0.3 }]}
              >
                <AppIcon name="arrow-down" size={15} color={theme.ink} />
              </Pressable>
            </View>
          </View>
        );
      })}
      <PillButton
        theme={theme}
        variant="ghost"
        icon="refresh"
        label={native.home.restoreDefault}
        disabled={busy}
        onPress={() => save({})}
      />
    </View>
  );
}

export const HomeScreen = memo(function HomeScreen({
  theme,
  lang,
  month,
  current,
  setMonth,
  profile,
  mode,
  onModeChange,
  period,
  store,
  history,
  busy,
  onOpenProfileSwitcher,
  openJournal,
  openBudget,
  openSettings,
  openGoals,
  openNewExpense,
  saveModel,
  saveDashboard,
}) {
  const [record, setRecord] = useState(null);
  const [retry, setRetry] = useState(0);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [layoutSheetOpen, setLayoutSheetOpen] = useState(false);
  const [formulaSheetOpen, setFormulaSheetOpen] = useState(false);
  const [range, setRange] = useState(3);
  const [details, setDetails] = useState(false);
  const [extra, setExtra] = useState(false);
  const native = tr(lang);
  const h = native.home;
  const blockLabels = h.blockLabels;
  const w = WORDS[lang] ?? WORDS.de;
  const inc = INCOME[lang] ?? INCOME.de;
  const i = I18N[lang] ?? I18N.de;

  useEffect(() => {
    let active = true;
    homePeriod(store, profile, month, current, period).then(
      (data) => { if (active) setRecord({ month, period, profile, data }); },
      () => { if (active) setRecord({ month, period, profile, error: true }); },
    );
    return () => { active = false; };
  }, [profile, period, store, current, month, retry]);

  const selected = record?.month === month && record.period === period && record.profile === profile ? record : null;
  const reports = useMemo(() => selected?.data && homeReports(selected.data, mode), [selected, mode]);
  const cash = (value) => formatChf(value, lang);
  const pct = (value) => (value == null ? '—' : `${value.toFixed(1)}%`);
  const { order, hidden } = homeLayout(profile.dashboard);
  const profileInitial = (profile.name || 'S').trim().slice(0, 1).toUpperCase();

  const metricLine = (title, value, valueColor, divider = false) => (
    <View style={[styles.metricRow, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line, paddingTop: 10 }]}>
      <Text style={[styles.metricLabel, { color: theme.muted }]} numberOfLines={2}>{title}</Text>
      <Text style={[styles.metricValue, TABULAR, { color: valueColor ?? theme.ink }]}>{value}</Text>
    </View>
  );
  const metric = (title, value, valueColor, divider = false) => metricLine(title, cash(value), valueColor, divider);
  const deltaStr = (item) => {
    if (item.delta == null) return '—';
    const arrow = item.delta > 0 ? '↑ ' : item.delta < 0 ? '↓ ' : '';
    return `${arrow}${cash(item.delta)} · ${pct(item.percent)}`;
  };

  function renderHeroAndActions() {
    const { report: r, forecast } = reports;
    const unpaidCount = r.remaining == null ? null : r.lines.filter((row) => !row.paid).length;
    const goalPct = r.goalPercent != null ? Math.round(r.goalPercent) : null;
    const modeLabel = h.modeLabels[mode] ?? h.modeLabels.actual;

    return (
      <View style={styles.heroStack}>
        <View style={[styles.heroCard, { borderColor: theme.heroBorder, shadowColor: theme.shadowColor }]}>
          <LinearGradient
            colors={[theme.heroStart, theme.heroMid, theme.heroEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroTopRow}>
            <View style={styles.flex1}>
              <SegmentedControl
                theme={theme}
                inverted
                compact
                options={Object.entries(native.modes)}
                value={mode}
                onChange={onModeChange}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={h.explainCalc}
              hitSlop={6}
              onPress={() => {
                haptics.selection();
                setFormulaSheetOpen(true);
              }}
              style={[styles.heroInfoBtn, { backgroundColor: theme.heroGlass }]}
            >
              <AppIcon name="info" size={17} color={theme.heroText} />
            </Pressable>
          </View>

          <View style={styles.heroCenter}>
            <View style={styles.heroCaptionRow}>
              <Text style={[styles.heroCaption, { color: theme.heroMuted }]}>{modeLabel}</Text>
              {r.base?.carriedFrom ? (
                <View style={[styles.carriedPill, { backgroundColor: theme.heroGlass }]}>
                  <Text style={[styles.carriedText, { color: theme.heroText }]}>
                    {t(lang, 'home.carriedFrom', { month: r.base.carriedFrom })}
                  </Text>
                </View>
              ) : null}
            </View>
            <AnimatedBalance
              value={cash(r.balance)}
              theme={theme}
              color={r.balance != null && r.balance < 0 ? '#ffb3b8' : theme.heroText}
            />
          </View>

          <View style={[styles.forecastStrip, { backgroundColor: theme.heroGlass, borderColor: theme.heroBorder }]}>
            <View style={styles.forecastCol}>
              <Text style={[styles.forecastLabel, { color: theme.heroMuted }]} numberOfLines={2}>
                {h.forecastEnd}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.forecastVal, TABULAR, { color: forecast.balance != null && forecast.balance < 0 ? '#ffb3b8' : theme.heroText }]}
              >
                {cash(forecast.balance)}
              </Text>
            </View>
            <View style={[styles.forecastDivider, { backgroundColor: theme.heroBorder }]} />
            <View style={[styles.forecastCol, { alignItems: 'flex-end' }]}>
              <Text style={[styles.forecastLabel, { color: theme.heroMuted }]} numberOfLines={2}>
                {h.stillOpen}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.forecastVal, TABULAR, { color: theme.heroText }]}
              >
                {cash(forecast.remaining)}
              </Text>
            </View>
          </View>

          {forecast.balance == null ? (
            <View style={[styles.warnStrip, { backgroundColor: 'rgba(255, 203, 125, 0.16)' }]}>
              <AppIcon name="alert" size={14} color="#ffd08a" />
              <Text style={[styles.warnStripText, { color: '#ffe3b3' }]}>{i.forecastIncomplete}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.quickRow}>
          <PressableScale
            theme={theme}
            haptic="medium"
            accessibilityLabel={h.quickEntry}
            onPress={() => openNewExpense?.()}
            style={[styles.quickTile, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
          >
            <View style={[styles.quickIcon, { backgroundColor: theme.accentSoft }]}>
              <AppIcon name="plus" size={18} color={theme.accent} strokeWidth={2.3} />
            </View>
            <Text style={[styles.quickLabel, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
              {h.quickEntry}
            </Text>
          </PressableScale>

          <PressableScale
            theme={theme}
            haptic="selection"
            accessibilityLabel={unpaidCount > 0 ? `${h.quickPayments}, ${unpaidCount}` : h.quickPayments}
            onPress={() => openBudget(month)}
            style={[styles.quickTile, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
          >
            <View style={styles.quickIconWrap}>
              <View style={[styles.quickIcon, { backgroundColor: theme.amberSoft }]}>
                <AppIcon name="budget" size={18} color={theme.amber} />
              </View>
              {unpaidCount > 0 ? (
                <View style={[styles.quickBadge, { backgroundColor: theme.accent }]}>
                  <Text style={[styles.quickBadgeText, TABULAR, { color: theme.onAccent }]}>{unpaidCount}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.quickLabel, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
              {h.quickPayments}
            </Text>
          </PressableScale>

          <PressableScale
            theme={theme}
            haptic="selection"
            accessibilityLabel={goalPct != null ? `${h.quickGoal}, ${goalPct}%` : h.quickGoal}
            onPress={() => openGoals?.()}
            style={[styles.quickTile, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
          >
            <View style={styles.quickIconWrap}>
              <View style={[styles.quickIcon, { backgroundColor: theme.positiveSoft }]}>
                <AppIcon name="goals" size={18} color={theme.positive} />
              </View>
              {goalPct != null ? (
                <View style={[styles.quickBadge, { backgroundColor: theme.positive }]}>
                  <Text style={[styles.quickBadgeText, TABULAR, { color: '#ffffff' }]}>{goalPct}%</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.quickLabel, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
              {h.quickGoal}
            </Text>
          </PressableScale>
        </View>
      </View>
    );
  }

  function sections() {
    const { report: r, prior, differences } = reports;
    const p = r.base?.payroll;
    const names = categoryList({ custom: [] }, [...(prior.base?.categories ?? []), ...(r.base?.categories ?? [])], lang);
    for (const tx of r.transactions) if (!names.has(tx.categoryId) && tx.name) names.set(tx.categoryId, tx.name);
    for (const data of [r, prior]) {
      for (const row of data.lines) {
        if (!names.has(row.categoryId)) names.set(row.categoryId, row.name || row.paid?.name || w.uncat);
      }
    }
    const name = (id) => names.get(id) ?? w.uncat;

    const categoryRow = (item, idx, total) => {
      const share = r.spending > 0 ? (100 * item.amount) / r.spending : 0;
      const tint = categoryColor(item.id);
      return (
        <View key={item.id}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptics.selection();
              openJournal({ month, category: item.id, mode });
            }}
            style={({ pressed }) => [styles.catRow, pressed && { backgroundColor: theme.soft }]}
          >
            <CategoryBadge categoryId={item.id} theme={theme} size={34} />
            <View style={styles.catCenter}>
              <View style={styles.catTop}>
                <Text style={[styles.catName, { color: theme.ink }]} numberOfLines={1}>{name(item.id)}</Text>
                <Text style={[styles.catAmt, TABULAR, { color: theme.ink }]}>{cash(item.amount)}</Text>
              </View>
              <View style={styles.catMeta}>
                <View style={styles.flex1}>
                  <ProgressBar percent={share} theme={theme} height={4} color={tint} />
                </View>
                <Text style={[styles.catPct, TABULAR, { color: theme.muted }]}>{pct(share)}</Text>
              </View>
            </View>
            <AppIcon name="chevron-right" size={15} color={theme.muted} />
          </Pressable>
          {idx < total - 1 ? <View style={[styles.insetDivider, { backgroundColor: theme.line }]} /> : null}
        </View>
      );
    };

    const empty = <EmptyState theme={theme} icon="expenses" title={r.spending == null ? '—' : w.empty} />;
    const distItems = r.balance == null
      ? []
      : [
          { key: 'net', label: i.netLegend, value: r.net ?? 0, color: theme.accent },
          { key: 'exp', label: i.expenseLegend, value: r.spending ?? 0, color: theme.danger },
          { key: 'sav', label: i.savingLegend, value: Math.max(0, r.balance), color: theme.positive },
        ];
    const modelName = i['model' + profile.model[0].toUpperCase() + profile.model.slice(1)];
    const unpaidCount = r.remaining == null ? null : r.lines.filter((row) => !row.paid).length;
    const planUsage = r.planned > 0 && r.actualExpenses != null ? (100 * r.actualExpenses) / r.planned : null;

    const bodies = {
      overview: (
        <View style={styles.cardBody}>
          <CashflowBarChart items={distItems} theme={theme} lang={lang} />
          {metricLine(i.rateLabel, pct(r.rate), r.rate >= 0 ? theme.positive : theme.danger, true)}
        </View>
      ),
      metrics: (
        <View style={styles.cardBody}>
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={1}>{native.netIncome}</Text>
              <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {cash(r.net)}
              </Text>
            </View>
            <View style={[styles.kpiVDivider, { backgroundColor: theme.line }]} />
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={1}>{w.totalShort}</Text>
              <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {cash(r.actualExpenses)}
              </Text>
            </View>
          </View>
          {r.receivedIncome > 0 ? metric(inc.received, r.receivedIncome, theme.positive, true) : null}
          {planUsage != null ? (
            <View style={styles.progressBlock}>
              <View style={styles.metricRow}>
                <Text style={[styles.metricLabel, { color: theme.muted }]}>
                  {h.budgetUsage}
                </Text>
                <Text style={[styles.metricValue, TABULAR, { color: planUsage > 100 ? theme.danger : theme.accent }]}>
                  {Math.round(planUsage)}%
                </Text>
              </View>
              <ProgressBar percent={planUsage} theme={theme} height={6} />
            </View>
          ) : null}
          <CollapsibleSection
            theme={theme}
            title={h.breakdown}
            expanded={details}
            onToggle={setDetails}
          >
            <View style={styles.innerStack}>
              {metric(h.grossLabel, p?.gross)}
              {metric(blockLabels.deductions, r.deductionTotal)}
              {r.base?.payrollDetails ? metric(h.reserveLabel, r.base.payrollDetails.reserve.amount) : null}
              {metric(native.common.budget, r.planned, undefined, true)}
              {metric(w.paid, r.confirmedRecurring)}
              {metric(w.additional, r.additionalExpenses)}
              {metric(w.remaining, r.remaining)}
            </View>
          </CollapsibleSection>
        </View>
      ),
      structure: r.ranked.length ? (
        <View>
          <View style={styles.donutPad}>
            <CategoryDonutChart
              ranked={r.ranked}
              total={r.spending}
              theme={theme}
              lang={lang}
              resolveName={name}
              onSelectCategory={(catId) => openJournal({ month, category: catId, mode })}
            />
          </View>
          <View style={[styles.fullDivider, { backgroundColor: theme.line }]} />
          {r.ranked.map((item, idx) => categoryRow(item, idx, r.ranked.length))}
        </View>
      ) : empty,
      top: r.ranked.length ? (
        <View>{r.ranked.slice(0, 5).map((item, idx, arr) => categoryRow(item, idx, arr.length))}</View>
      ) : empty,
      transactions: r.transactions.length ? (
        <View>
          {r.transactions.slice(0, 5).map((row, idx, arr) => (
            <ListRow
              key={row.id}
              theme={theme}
              hasIcon
              left={<CategoryBadge categoryId={row.categoryId} theme={theme} size={34} />}
              title={paymentDisplayName(row, lang, profile) || row.note || name(row.categoryId)}
              subtitle={formatDate(row.date, lang)}
              value={cash(row.amount)}
              valueColor={theme.ink}
              showDivider={idx < arr.length - 1}
              onPress={() => openJournal({ month, category: row.categoryId, operation: row.id, mode })}
            />
          ))}
        </View>
      ) : empty,
      payments: (
        <View style={styles.cardBody}>
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiLabel, { color: theme.muted }]}>{w.unpaid}</Text>
              <Text style={[styles.kpiVal, TABULAR, { color: unpaidCount > 0 ? theme.amber : theme.positive }]}>
                {unpaidCount ?? '—'}
              </Text>
            </View>
            <View style={[styles.kpiVDivider, { backgroundColor: theme.line }]} />
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiLabel, { color: theme.muted }]}>{w.remaining}</Text>
              <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {cash(r.remaining)}
              </Text>
            </View>
          </View>
          <PillButton
            theme={theme}
            variant="tinted"
            compact
            iconRight="chevron-right"
            label={h.openPayments}
            onPress={() => openBudget(month)}
          />
        </View>
      ),
      goal: (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.selection();
            openGoals?.();
          }}
          style={({ pressed }) => [styles.cardBody, pressed && { opacity: 0.78 }]}
        >
          {r.base?.goal ? (
            <>
              <View style={styles.metricRow}>
                <View style={styles.goalTitleRow}>
                  <CategoryBadge iconName="goals" color={theme.positive} theme={theme} size={32} />
                  <Text style={[styles.catName, { color: theme.ink }]} numberOfLines={1}>{r.base.goal.name}</Text>
                </View>
                <Text style={[styles.goalPctText, TABULAR, { color: theme.positive }]}>{pct(r.goalPercent)}</Text>
              </View>
              <ProgressBar percent={r.goalPercent} theme={theme} height={7} color={theme.positive} />
              {metricLine(h.savedVsGoal, `${cash(r.saved)} / ${cash(r.target)}`)}
              {metric(w.remaining, Math.max(0, r.target - r.saved))}
            </>
          ) : null}
          {metric(native.plannedSavings, r.plannedSavings, undefined, Boolean(r.base?.goal))}
        </Pressable>
      ),
      compare: (
        <View style={styles.cardBody}>
          {metric(formatMonthShort(month, lang), r.spending)}
          {metric(formatMonthShort(previousMonth(month), lang), prior.spending)}
          {metricLine(
            i.expenseLegend,
            deltaStr(differences.total),
            differences.total.delta > 0 ? theme.danger : differences.total.delta < 0 ? theme.positive : theme.ink,
            true,
          )}
          {differences.total.delta != null && differences.items.map((item) => (
            <View key={item.id}>
              {metricLine(name(item.id), deltaStr(item), item.delta > 0 ? theme.danger : item.delta < 0 ? theme.positive : theme.ink)}
            </View>
          ))}
        </View>
      ),
      variance: r.categories.size ? (
        <View>
          {[...r.categories.values()].map((item, idx, arr) => (
            <View key={item.id}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptics.selection();
                  openJournal({ month, category: item.id, mode });
                }}
                style={({ pressed }) => [styles.varRow, pressed && { backgroundColor: theme.soft }]}
              >
                <View style={styles.metricRow}>
                  <Text style={[styles.catName, { color: theme.ink }]} numberOfLines={1}>{name(item.id)}</Text>
                  <Text style={[styles.metricValue, TABULAR, { color: item.used > 100 ? theme.danger : theme.accent }]}>
                    {pct(item.used)}
                  </Text>
                </View>
                <ProgressBar percent={item.used} theme={theme} height={5} />
                <View style={styles.metricRow}>
                  <Text style={[styles.metricSub, TABULAR, { color: theme.muted }]}>{native.common.plan}: {cash(item.plan)}</Text>
                  <Text style={[styles.metricSub, TABULAR, { color: theme.ink }]}>{native.common.actual}: {cash(item.actual)}</Text>
                </View>
              </Pressable>
              {idx < arr.length - 1 ? <View style={[styles.fullDivider, { backgroundColor: theme.line }]} /> : null}
            </View>
          ))}
        </View>
      ) : empty,
      deductions: (
        <View style={styles.cardBody}>
          {[
            [native.payroll.ahvIveo, 'ahvIveo'],
            [native.payroll.alv, 'alv'],
            [i.taxDeduction, 'tax'],
            [native.payroll.nbu, 'nbu'],
            [native.payroll.bvg, 'bvg'],
            [i.otherDeduct, 'other'],
          ].map(([label, key]) => <View key={key}>{metric(label, p?.[key])}</View>)}
          {metric(blockLabels.deductions, r.deductionTotal, undefined, true)}
        </View>
      ),
      distribution: distItems.length ? (
        <View style={styles.cardBody}>
          {distItems.map((item) => {
            const maxVal = Math.max(1, ...distItems.map((d) => Math.abs(d.value)));
            return (
              <View key={item.key} style={{ gap: 4 }}>
                {metric(item.label, item.value, item.color)}
                <ProgressBar percent={(100 * Math.max(0, item.value)) / maxVal} theme={theme} height={6} color={item.color} />
              </View>
            );
          })}
        </View>
      ) : <View style={styles.cardBody}><Text style={{ color: theme.muted }}>—</Text></View>,
      cashflow: distItems.length ? (
        <View style={styles.cardBody}><CashflowBarChart items={distItems} theme={theme} lang={lang} /></View>
      ) : <View style={styles.cardBody}><Text style={{ color: theme.muted }}>—</Text></View>,
      recommendation: r.balance == null ? <View style={styles.cardBody}><Text style={{ color: theme.muted }}>—</Text></View> : (
        <View style={styles.cardBody}>
          {metric(i[r.balance < 0 ? 'deficit' : 'surplus'], Math.abs(r.balance), r.balance < 0 ? theme.danger : theme.positive)}
          {metricLine(i.largest, r.ranked.length ? name(r.ranked[0].id) : '—')}
          {metric(i.savePotential, Math.max(0, r.balance), theme.positive)}
          {month === current ? <Text style={[styles.metricSub, { color: theme.muted }]}>{modelName}</Text> : null}
        </View>
      ),
      models: (
        <View style={styles.cardBody}>
          <SegmentedControl
            theme={theme}
            options={['comfort', 'balanced', 'saver'].map((id) => [id, i[id]])}
            disabled={busy}
            value={profile.model}
            onChange={saveModel}
          />
          <Text style={[styles.metricSub, { color: theme.muted }]}>{modelName}</Text>
        </View>
      ),
    };

    const block = (id) => (
      <View key={id} style={styles.sectionBlock}>
        <SectionHeaderRow theme={theme} title={blockLabels[id] ?? id} />
        <GlassCard theme={theme} padded={false}>
          {bodies[id]}
        </GlassCard>
      </View>
    );

    const visible = order.filter((id) => !hidden.includes(id) && (month === current || id !== 'models'));
    const extraBlocks = visible.filter((id) => homeGroup(id) === 'extra');
    const savingsCells = savingsWindow(historySeries(history, profile.id), month, range);

    return (
      <>
        {renderHeroAndActions()}
        {visible.filter((id) => homeGroup(id) !== 'extra').map(block)}

        <View style={styles.sectionBlock}>
          <SectionHeaderRow theme={theme} title={h.savingsTrend} />
          <GlassCard theme={theme}>
            <View style={styles.innerStack}>
              <View style={styles.rangeWrap}>
                <SegmentedControl
                  theme={theme}
                  compact
                  options={[[3, h.ranges.m3], [6, h.ranges.m6], [12, h.ranges.y1]]}
                  value={range}
                  onChange={setRange}
                />
              </View>
              <SavingsLineChart cells={savingsCells} theme={theme} lang={lang} emptyLabel={i.noHistory} />
            </View>
          </GlassCard>
        </View>

        {extraBlocks.length ? (
          <CollapsibleSection
            theme={theme}
            title={i.financialDetails}
            badge={extraBlocks.length}
            icon="sparkles"
            expanded={extra}
            onToggle={setExtra}
          >
            <View style={styles.stack}>{extraBlocks.map(block)}</View>
          </CollapsibleSection>
        ) : null}
      </>
    );
  }

  return (
    <View style={styles.stack}>
      {/* Context-aware native header: Avatar (profile switch), Month Stepper, Customize */}
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={native.header.switchProfile}
          hitSlop={4}
          onPress={onOpenProfileSwitcher}
          style={[styles.avatarBtn, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
        >
          <Text style={[styles.avatarText, { color: theme.accent }]}>{profileInitial}</Text>
        </Pressable>

        <View style={[styles.monthStepper, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.previousMonth}
            onPress={() => { haptics.selection(); setMonth(shiftMonth(month, -1)); }}
            style={styles.monthArrow}
          >
            <AppIcon name="chevron-left" size={17} color={theme.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.selectMonth}
            onPress={() => { haptics.selection(); setMonthPickerOpen(true); }}
            style={styles.monthCenter}
          >
            <Text style={[styles.monthText, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {formatMonthLong(month, lang)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.nextMonth}
            disabled={month >= current}
            onPress={() => { haptics.selection(); setMonth(shiftMonth(month, 1)); }}
            style={[styles.monthArrow, { opacity: month >= current ? 0.28 : 1 }]}
          >
            <AppIcon name="chevron-right" size={17} color={theme.accent} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={native.a11y.customizeHome}
          hitSlop={4}
          onPress={() => { haptics.selection(); setLayoutSheetOpen(true); }}
          style={[styles.customizeBtn, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
        >
          <AppIcon name="sliders" size={18} color={theme.ink} />
        </Pressable>
      </View>

      {reports ? (
        sections()
      ) : selected?.error ? (
        <GlassCard theme={theme}>
          <EmptyState
            theme={theme}
            icon="alert"
            title={native.errors.readError}
            actionLabel={native.errors.retry}
            onAction={() => setRetry((r) => r + 1)}
          />
        </GlassCard>
      ) : (
        <LoadingState theme={theme} rows={3} />
      )}

      <MonthPickerSheet
        visible={monthPickerOpen}
        theme={theme}
        lang={lang}
        value={month}
        maxMonth={current}
        onSelect={setMonth}
        onClose={() => setMonthPickerOpen(false)}
      />

      <BottomSheet
        visible={formulaSheetOpen}
        theme={theme}
        title={h.calcModesTitle}
        onClose={() => setFormulaSheetOpen(false)}
        closeLabel={native.close}
      >
        <View style={styles.innerStack}>
          {Object.entries(h.explanations).map(([m, text]) => (
            <View
              key={m}
              style={[
                styles.formulaCard,
                { backgroundColor: m === mode ? theme.accentSoft : theme.soft },
              ]}
            >
              <Text style={[styles.formulaTitle, { color: m === mode ? theme.accent : theme.ink }]}>
                {native.modes[m]}
              </Text>
              <Text style={[styles.formulaBody, { color: theme.muted }]}>
                {text}
              </Text>
            </View>
          ))}
        </View>
      </BottomSheet>

      <BottomSheet
        visible={layoutSheetOpen}
        theme={theme}
        title={h.customizeTitle}
        subtitle={h.customizeSubtitle}
        onClose={() => setLayoutSheetOpen(false)}
        closeLabel={native.close}
        footer={(
          <PillButton
            theme={theme}
            variant="secondary"
            label={h.allSettings}
            onPress={() => { setLayoutSheetOpen(false); openSettings?.(); }}
            style={{ flex: 1 }}
          />
        )}
      >
        <HomeLayoutSettings
          theme={theme}
          lang={lang}
          profile={profile}
          busy={busy}
          save={(dashboardCfg) => (saveDashboard ? saveDashboard(dashboardCfg) : openSettings?.())}
        />
      </BottomSheet>
    </View>
  );
});

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  stack: { gap: 14 },
  innerStack: { gap: 10 },
  sectionBlock: { gap: 10 },
  heroStack: { gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatarBtn: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: TOUCH_MIN / 2,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '700' },
  monthStepper: {
    flex: 1,
    height: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  monthArrow: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 18 },
  monthCenter: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', height: 36 },
  monthText: { fontSize: 14, fontWeight: '600' },
  customizeBtn: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: TOUCH_MIN / 2,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    padding: 18,
    gap: 14,
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroInfoBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  heroCenter: { gap: 4, paddingVertical: 2 },
  heroCaptionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  heroCaption: { fontSize: 13, fontWeight: '500' },
  carriedPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill },
  carriedText: { fontSize: 11, fontWeight: '600' },
  forecastStrip: {
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  forecastCol: { flex: 1, minWidth: 0, gap: 2 },
  forecastDivider: { width: StyleSheet.hairlineWidth, height: 28 },
  forecastLabel: { fontSize: 11, fontWeight: '500' },
  forecastVal: { fontSize: 16, fontWeight: '700' },
  warnStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: RADIUS.sm, padding: 8 },
  warnStripText: { flex: 1, fontSize: 12, fontWeight: '500' },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    minHeight: 72,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  quickIconWrap: { position: 'relative' },
  quickIcon: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  quickBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 20,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickBadgeText: { fontSize: 10, fontWeight: '700' },
  quickLabel: { fontSize: 12, fontWeight: '600' },
  cardBody: { padding: 16, gap: 12 },
  donutPad: { paddingVertical: 10, paddingHorizontal: 16 },
  kpiRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kpiCell: { flex: 1, minWidth: 0, gap: 2 },
  kpiVDivider: { width: StyleSheet.hairlineWidth, height: 34 },
  kpiLabel: { fontSize: 12, fontWeight: '500' },
  kpiVal: { fontSize: 19, fontWeight: '700' },
  progressBlock: { gap: 6 },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  metricLabel: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '400' },
  metricValue: { flexShrink: 0, fontSize: 14, fontWeight: '600' },
  metricSub: { fontSize: 12, fontWeight: '400' },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  catCenter: { flex: 1, minWidth: 0, gap: 5 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  catName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '500' },
  catAmt: { flexShrink: 0, fontSize: 14, fontWeight: '600' },
  catMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catPct: { minWidth: 46, textAlign: 'right', fontSize: 11, fontWeight: '500' },
  insetDivider: { height: StyleSheet.hairlineWidth, marginLeft: 58 },
  fullDivider: { height: StyleSheet.hairlineWidth },
  varRow: { paddingVertical: 12, paddingHorizontal: 16, gap: 6 },
  goalTitleRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  goalPctText: { flexShrink: 0, fontSize: 15, fontWeight: '700' },
  rangeWrap: { minWidth: 156, maxWidth: 192, alignSelf: 'flex-end' },
  formulaCard: { borderRadius: RADIUS.md, padding: 14, gap: 4 },
  formulaTitle: { fontSize: 15, fontWeight: '600' },
  formulaBody: { fontSize: 13, lineHeight: 19 },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: 8,
  },
  orderToggle: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH_MIN - 4 },
  orderCheck: { width: 22, height: 22, borderRadius: 7, justifyContent: 'center', alignItems: 'center' },
  orderTitle: { flex: 1, fontSize: 14, fontWeight: '500' },
  orderArrows: { flexDirection: 'row', gap: 4 },
  arrowBtn: { width: 36, height: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
});
