import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RESERVE_ID, validatePaymentDate, zurichDate } from '../../../js/core/index.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { budgetGroups, changeBudget, label, overview, parseAmount, pastBudget } from '../budget.mjs';
import { formatMonthShort, shiftMonth } from '../date-picker-logic.mjs';
import { formatDate } from '../expenses.mjs';
import { haptics } from '../haptics';
import { GlassCard } from '../components/GlassCard';
import { HoldConfirmationModal } from '../components/HoldConfirmationModal';
import { PaymentHoldButton } from '../components/PaymentHoldButton';
import {
  BottomSheet,
  EmptyState,
  ListRow,
  LoadingState,
  PillButton,
  ProgressBar,
  SectionHeaderRow,
  SegmentedControl,
} from '../components/DesignSystem';
import { DatePickerSheet, MonthPickerSheet } from '../components/DatePickerSheet';
import { Field } from '../components/NativeForm';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

function Editor({ draft, theme, lang, close, commit }) {
  const [name, setName] = useState(draft.original);
  const [amount, setAmount] = useState(draft.amount);
  const [confirm, setConfirm] = useState(false);
  const t = I18N[lang] ?? I18N.de;
  const w = WORDS[lang] ?? WORDS.de;
  const native = tr(lang);
  const editing = !!draft.id;
  const valid = editing ? parseAmount(amount) !== null : !!name.trim();

  function save() {
    if (!valid) {
      haptics.error();
      return;
    }
    commit(
      editing
        ? { ...draft, name, amount, action: 'save' }
        : { id: 'custom-' + Date.now().toString(36), name, action: 'add' },
    );
  }

  return (
    <>
      <BottomSheet
        visible
        theme={theme}
        title={editing ? t.category : t.newCategory}
        subtitle={draft.paid ? `${w.paid} · ${formatChf(draft.paid.amount, lang)}` : undefined}
        onClose={close}
        closeLabel={w.cancel}
        footer={(
          <>
            <PillButton theme={theme} variant="secondary" label={w.cancel} onPress={close} style={{ flex: 1 }} />
            <PillButton
              theme={theme}
              variant="primary"
              disabled={!valid}
              label={editing ? native.common.save : native.common.add}
              onPress={save}
              style={{ flex: 1.2 }}
            />
          </>
        )}
      >
        <Field theme={theme} label={w.name} value={name} maxLength={120} onChangeText={setName} />
        {editing ? (
          <>
            <Field
              theme={theme}
              label={`${t.manualBudget} · CHF`}
              value={amount}
              numeric
              keyboardType="decimal-pad"
              onChangeText={setAmount}
              style={styles.amountField}
            />
            {draft.paid ? (
              <View style={[styles.paidBadge, { backgroundColor: theme.positiveSoft }]}>
                <AppIcon name="check" size={16} color={theme.positive} strokeWidth={2.5} />
                <Text style={[styles.paidBadgeText, TABULAR, { color: theme.positive }]}>
                  {w.paid} · {formatChf(draft.paid.amount, lang)}
                </Text>
              </View>
            ) : null}
            <PillButton
              theme={theme}
              variant="danger"
              icon="trash"
              label={t.delete}
              onPress={() => setConfirm(true)}
            />
          </>
        ) : null}
      </BottomSheet>
      <HoldConfirmationModal
        visible={confirm}
        theme={theme}
        lang={lang}
        message={w.deleteObligation}
        actionLabel={t.delete}
        onCancel={() => setConfirm(false)}
        onConfirm={() => commit({ ...draft, action: 'delete' })}
      />
    </>
  );
}

export const BudgetScreen = memo(function BudgetScreen({
  theme,
  lang,
  profile,
  current,
  store,
  report: live,
  busy,
  recurring,
  runMutation,
  requestHold,
  showToast,
  scroll,
  offset,
  initialMonth = current,
  budgetTarget,
}) {
  const [month, setMonth] = useState(initialMonth);
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [detailRow, setDetailRow] = useState(null);
  const [draft, setDraft] = useState(null);
  const [history, setHistory] = useState(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const mounted = useRef(false);
  const lastTargetId = useRef(budgetTarget?.id ?? null);

  useEffect(() => {
    if (!budgetTarget || budgetTarget.profileId !== profile.id) return;
    if (budgetTarget.id === lastTargetId.current) return;
    lastTargetId.current = budgetTarget.id;
    setHistory(null);
    setMonth(budgetTarget.month);
    setPlan(false);
    setSelected('');
  }, [budgetTarget, profile.id]);

  const historical = month !== current;
  const today = zurichDate();
  const allowed = (value) => validatePaymentDate(value, month, today);
  const date = allowed(selected) ? selected : historical ? month + '-01' : today;
  const t = I18N[lang] ?? I18N.de;
  const w = WORDS[lang] ?? WORDS.de;
  const native = tr(lang);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!historical) return;
    let active = true;
    pastBudget(store, profile.id, month).then(
      (report) => { if (active) setHistory({ month, report }); },
      () => { if (active) setHistory({ month, error: true }); },
    );
    return () => { active = false; };
  }, [historical, month, profile.id, store, live]);

  const past = history?.month === month ? history : null;
  const report = historical ? past?.report : live;
  const names = categoryList(profile, report?.base?.categories ?? [], lang);
  const category = (id) => names.get(id) ?? w.uncat;
  const paidById = new Map(report?.lines.filter((line) => line.paid).map((line) => [line.paid.scheduleId, line.paid]));
  const { left, percent } = overview(report ?? {});

  const commit = useCallback(
    (edit) => {
      setDraft(null);
      runMutation((db) => {
        const state = db.state;
        changeBudget(state, profile.id, month, zurichDate(), edit);
        return db.save(state);
      }, native.toast.saved);
    },
    [runMutation, profile.id, month, native.toast.saved],
  );

  const applyPayment = useCallback(
    async (line) => {
      if (!mounted.current || store.state.activeProfileId !== profile.id) return;
      const y = offset.current;
      await runMutation(
        (db) => (line.paid
          ? db.undoPayment(profile.id, line.paid.id)
          : db.confirmPayment(profile.id, month, line.id, date)),
        native.toast.paymentSaved,
        { haptic: 'none' }, // PaymentHoldButton already fires semantic confirm/holdComplete haptic
      );
      requestAnimationFrame(() => {
        if (mounted.current) scroll.current?.scrollTo({ y, animated: false });
      });
    },
    [store, profile.id, offset, runMutation, month, date, native.toast.paymentSaved, scroll],
  );

  const holdHint = native.budget.holdReverseHint;

  function renderItem(row, isLast) {
    const paid = plan ? paidById.get('budget:' + row.id) : row.paid;
    const title = plan || row.budgetId
      ? label(row, profile, lang, historical)
      : row.name || (paid && paymentDisplayName(paid, lang, profile)) || category(row.categoryId);
    const locked = plan && row.id === RESERVE_ID;
    const stamp = paid && formatDate(paid.date, lang);
    const displayAmount = formatChf(plan ? row.amount : paid?.amount ?? row.amount, lang);
    const statusText = paid
      ? `${w.paid} · ${stamp}`
      : plan
        ? undefined
        : w.unpaid;

    if (plan) {
      return (
        <ListRow
          key={row.id ?? paid?.id}
          theme={theme}
          hasIcon
          titleNumberOfLines={2}
          left={<CategoryBadge categoryId={row.categoryId ?? row.budgetId ?? row.id} theme={theme} size={34} />}
          title={title}
          subtitle={paid ? `${w.paid} · ${stamp}` : undefined}
          value={displayAmount}
          valueColor={theme.ink}
          accessory={locked ? 'lock' : 'chevron'}
          disabled={busy || locked}
          showDivider={!isLast}
          onPress={() => setDraft({ id: row.id, original: title, amount: String(row.amount / 100), paid })}
        />
      );
    }

    return (
      <View key={row.id ?? paid?.id}>
        <View style={styles.payRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            disabled={busy}
            onPress={() => {
              if (paid) {
                haptics.selection();
                setDetailRow({ row, title, stamp });
              } else if (allowed(date)) {
                haptics.success();
                applyPayment(row);
              }
            }}
            style={({ pressed }) => [styles.payMainTouch, pressed && { backgroundColor: theme.soft }]}
          >
            <CategoryBadge categoryId={row.categoryId ?? row.budgetId ?? row.id} theme={theme} size={34} />
            <View style={styles.payTextCol}>
              <Text style={[styles.payTitle, { color: theme.ink }]} numberOfLines={2}>{title}</Text>
              <Text style={[styles.paySub, TABULAR, { color: paid ? theme.positive : theme.muted }]} numberOfLines={1}>
                {statusText}
              </Text>
            </View>
            <Text style={[styles.payAmount, TABULAR, { color: paid ? theme.ink : theme.ink }]} numberOfLines={1}>
              {displayAmount}
            </Text>
          </Pressable>
          <PaymentHoldButton
            checked={Boolean(paid)}
            disabled={busy || (!paid && !allowed(date))}
            theme={theme}
            accessibilityLabel={title}
            accessibilityHint={paid ? holdHint : undefined}
            reverseActionLabel={w.undo}
            confirmActionLabel={native.pay}
            onConfirm={() => applyPayment(row)}
            onReverse={() => applyPayment(row)}
            onShortTapPaid={() => showToast?.(holdHint)}
          />
        </View>
        {!isLast ? <View style={[styles.insetDivider, { backgroundColor: theme.line }]} /> : null}
      </View>
    );
  }

  function renderGroups(rows) {
    return budgetGroups(rows, !plan).map(([key, items]) => {
      const groupSum = items.reduce((acc, r) => acc + (plan ? r.amount : r.paid?.amount ?? r.amount ?? 0), 0);
      const paidCount = items.filter((r) => (plan ? paidById.has('budget:' + r.id) : Boolean(r.paid))).length;
      const rightLabel = plan
        ? formatChf(groupSum, lang)
        : `${paidCount}/${items.length} · ${formatChf(groupSum, lang)}`;
      const rightColor = !plan && paidCount === items.length ? theme.positive : theme.muted;

      return (
        <View key={key} style={styles.groupBlock}>
          <SectionHeaderRow
            theme={theme}
            title={t['budgetGroup' + key]}
            right={rightLabel}
            rightColor={rightColor}
          />
          {!plan && ['variable', 'reserve'].includes(key) ? (
            <Text style={[styles.groupHint, { color: theme.muted }]}>{t.budgetNotInvoice}</Text>
          ) : null}
          <GlassCard theme={theme} padded={false}>
            {items.map((row, idx) => renderItem(row, idx === items.length - 1))}
          </GlassCard>
        </View>
      );
    });
  }

  const hasUnpaid = Boolean(report?.lines?.some((r) => !r.paid));

  return (
    <View style={styles.stack}>
      {/* Context-aware native header */}
      <View style={styles.headerRow}>
        <Text
          accessibilityRole="header"
          style={[TYPOGRAPHY.screenTitle, styles.headerTitle, { color: theme.ink }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {native.budget.title}
        </Text>
        <View style={[styles.monthPill, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.previousMonth}
            hitSlop={4}
            disabled={busy}
            onPress={() => {
              haptics.selection();
              setHistory(null);
              setMonth(shiftMonth(month, -1));
              setSelected('');
            }}
            style={styles.monthArrow}
          >
            <AppIcon name="chevron-left" size={16} color={theme.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.selectMonth}
            onPress={() => { haptics.selection(); setMonthPickerOpen(true); }}
            style={styles.monthLabelBtn}
          >
            <Text style={[styles.monthText, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
              {formatMonthShort(month, lang)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={native.a11y.nextMonth}
            hitSlop={4}
            disabled={busy || month >= current}
            onPress={() => {
              haptics.selection();
              setHistory(null);
              setMonth(shiftMonth(month, 1));
              setSelected('');
            }}
            style={[styles.monthArrow, { opacity: month >= current ? 0.28 : 1 }]}
          >
            <AppIcon name="chevron-right" size={16} color={theme.accent} />
          </Pressable>
        </View>
      </View>

      <SegmentedControl
        theme={theme}
        options={[
          ['pay', native.budget.paymentsTab],
          ['plan', t.budgetSummaryPlan],
        ]}
        value={plan ? 'plan' : 'pay'}
        onChange={(v) => setPlan(v === 'plan')}
      />

      {!report ? (
        past?.error ? (
          <GlassCard theme={theme}>
            <EmptyState theme={theme} icon="alert" title={native.errors.readError} />
          </GlassCard>
        ) : (
          <LoadingState theme={theme} rows={3} />
        )
      ) : (
        <>
          <GlassCard theme={theme} padded={false}>
            <View style={styles.summaryTop}>
              <View style={styles.kpiRow}>
                <View style={styles.kpiCell}>
                  <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {t.budgetSummaryPlan}
                  </Text>
                  <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {formatChf(report.planned, lang)}
                  </Text>
                </View>
                <View style={[styles.kpiVDivider, { backgroundColor: theme.line }]} />
                <View style={styles.kpiCell}>
                  <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {t.budgetSummaryActual}
                  </Text>
                  <Text
                    style={[styles.kpiVal, TABULAR, { color: percent > 100 ? theme.danger : theme.ink }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {formatChf(report.actualExpenses, lang)}
                  </Text>
                </View>
                <View style={[styles.kpiVDivider, { backgroundColor: theme.line }]} />
                <View style={styles.kpiCell}>
                  <Text style={[styles.kpiLabel, { color: theme.muted }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {native.budget.available}
                  </Text>
                  <Text
                    style={[styles.kpiVal, TABULAR, { color: left < 0 ? theme.danger : theme.positive }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {formatChf(left, lang)}
                  </Text>
                </View>
              </View>

              {percent != null ? (
                <View style={styles.barWrap}>
                  <ProgressBar
                    percent={percent}
                    theme={theme}
                    height={6}
                    accessibilityLabel={`${t.budgetSummaryActual} ${percent}%`}
                  />
                  <View style={styles.barMeta}>
                    <Text style={[styles.barMetaText, { color: theme.muted }]}>
                      {native.budget.open}: {formatChf(report.remaining, lang)}
                    </Text>
                    <Text style={[styles.barMetaText, TABULAR, { color: percent > 100 ? theme.danger : theme.accent, fontWeight: '600' }]}>
                      {percent}%
                    </Text>
                  </View>
                </View>
              ) : null}

              {report.remaining == null ? (
                <View style={[styles.infoPill, { backgroundColor: theme.amberSoft }]}>
                  <AppIcon name="alert" size={14} color={theme.amber} />
                  <Text style={[styles.infoText, { color: theme.amber }]}>{t.forecastIncomplete}</Text>
                </View>
              ) : null}
            </View>

            <View style={[styles.fullDivider, { backgroundColor: theme.line }]} />
            <ListRow
              theme={theme}
              title={native.budget.categoriesAndPayments}
              value={String(report.categories.size)}
              showDivider={false}
              onPress={() => setCompareOpen(true)}
            />
          </GlassCard>

          {plan ? (
            historical ? (
              <GlassCard theme={theme}>
                <EmptyState
                  theme={theme}
                  icon="lock"
                  title={native.budget.pastReadOnly}
                  hint={native.budget.pastReadOnlyHint}
                />
              </GlassCard>
            ) : (
              <>
                {renderGroups(report.base.budget)}
                <PillButton
                  theme={theme}
                  variant="primary"
                  icon="plus"
                  label={t.addCategory.replace(/^\+\s*/, '')}
                  disabled={busy}
                  onPress={() => setDraft({ original: '' })}
                />
                {recurring.length ? (
                  <View style={styles.groupBlock}>
                    <SectionHeaderRow theme={theme} title={t.recurringBudget} />
                    <GlassCard theme={theme} padded={false}>
                      {recurring.map((r, idx) => (
                        <ListRow
                          key={r.categoryId}
                          theme={theme}
                          hasIcon
                          left={<CategoryBadge categoryId={r.categoryId} theme={theme} size={32} />}
                          title={category(r.categoryId)}
                          value={formatChf(r.amount, lang)}
                          valueColor={theme.ink}
                          accessory="none"
                          showDivider={idx < recurring.length - 1}
                        />
                      ))}
                    </GlassCard>
                  </View>
                ) : null}
              </>
            )
          ) : (
            <>
              {hasUnpaid ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { haptics.selection(); setDatePickerOpen(true); }}
                  style={[styles.datePill, { backgroundColor: theme.panel, borderColor: theme.cardBorder }]}
                >
                  <AppIcon name="calendar" size={16} color={theme.accent} />
                  <Text style={[styles.datePillLabel, { color: theme.muted }]} numberOfLines={1}>{w.paymentDate}</Text>
                  <Text style={[styles.datePillVal, TABULAR, { color: theme.ink }]} numberOfLines={1}>
                    {formatDate(date, lang)}
                  </Text>
                  <AppIcon name="chevron-down" size={15} color={theme.muted} />
                </Pressable>
              ) : null}
              {renderGroups(report.lines)}
            </>
          )}
        </>
      )}

      {draft ? <Editor {...{ draft, theme, lang, commit }} close={() => setDraft(null)} /> : null}

      {/* Accessible detail sheet for paid items (alternative to 1s hold-to-reverse) */}
      <BottomSheet
        visible={Boolean(detailRow)}
        theme={theme}
        title={detailRow?.title ?? ''}
        subtitle={detailRow ? `${w.paid} · ${detailRow.stamp}` : undefined}
        onClose={() => setDetailRow(null)}
        closeLabel={w.cancel}
        footer={detailRow ? (
          <PillButton
            theme={theme}
            variant="danger"
            icon="undo"
            label={w.undo}
            onPress={() => {
              const target = detailRow.row;
              setDetailRow(null);
              haptics.holdComplete();
              applyPayment(target);
            }}
            style={{ flex: 1 }}
          />
        ) : null}
      >
        {detailRow ? (
          <View style={styles.detailBody}>
            <Text style={[styles.detailAmt, TABULAR, { color: theme.positive }]}>
              {formatChf(detailRow.row.paid?.amount ?? detailRow.row.amount, lang)}
            </Text>
            <Text style={[styles.detailHint, { color: theme.muted }]}>{holdHint}</Text>
          </View>
        ) : null}
      </BottomSheet>

      {/* Categories comparison BottomSheet (replaces nested cards inside summary) */}
      <BottomSheet
        visible={compareOpen}
        theme={theme}
        title={native.budget.categoriesAndPayments}
        onClose={() => setCompareOpen(false)}
        closeLabel={native.close}
      >
        <View style={styles.compareList}>
          {report ? [...report.categories.values()].map((c, idx, arr) => (
            <View key={c.id}>
              <View style={styles.compareRow}>
                <View style={styles.compareHead}>
                  <CategoryBadge categoryId={c.id} theme={theme} size={32} />
                  <Text style={[styles.payTitle, styles.compareName, { color: theme.ink }]} numberOfLines={2}>{category(c.id)}</Text>
                  <Text style={[styles.comparePct, TABULAR, { color: c.used > 100 ? theme.danger : theme.accent }]}>
                    {c.used == null ? '—' : `${Math.round(c.used)}%`}
                  </Text>
                </View>
                <ProgressBar percent={c.used} theme={theme} height={5} />
                <View style={styles.barMeta}>
                  <Text style={[styles.barMetaText, TABULAR, { color: theme.muted }]}>
                    {native.budget.planLabel}: {formatChf(c.plan, lang)}
                  </Text>
                  <Text style={[styles.barMetaText, TABULAR, { color: theme.ink }]}>
                    {w.totalShort}: {formatChf(c.actual, lang)}
                  </Text>
                </View>
              </View>
              {idx < arr.length - 1 ? <View style={[styles.fullDivider, { backgroundColor: theme.line }]} /> : null}
            </View>
          )) : null}
        </View>
      </BottomSheet>

      <MonthPickerSheet
        visible={monthPickerOpen}
        theme={theme}
        lang={lang}
        value={month}
        maxMonth={current}
        onSelect={(m) => {
          setHistory(null);
          setMonth(m);
          setSelected('');
        }}
        onClose={() => setMonthPickerOpen(false)}
      />

      <DatePickerSheet
        visible={datePickerOpen}
        theme={theme}
        lang={lang}
        value={date}
        title={w.paymentDate}
        isAllowed={allowed}
        onSelect={setSelected}
        onClose={() => setDatePickerOpen(false)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  stack: { gap: 14 },
  groupBlock: { gap: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitle: { flexShrink: 1, minWidth: 0 },
  monthPill: {
    flexShrink: 0,
    minWidth: 148,
    maxWidth: 196,
    height: 38,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  monthArrow: { width: 32, height: 34, justifyContent: 'center', alignItems: 'center' },
  monthLabelBtn: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  monthText: { fontSize: 13, fontWeight: '600' },
  summaryTop: { padding: 16, gap: 12 },
  kpiRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kpiCell: { flex: 1, minWidth: 0, gap: 2 },
  kpiVDivider: { width: StyleSheet.hairlineWidth, height: 32 },
  kpiLabel: { fontSize: 11, fontWeight: '500' },
  kpiVal: { fontSize: 15, fontWeight: '700' },
  barWrap: { gap: 6 },
  barMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  barMetaText: { fontSize: 12, fontWeight: '400' },
  infoPill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  infoText: { flex: 1, fontSize: 12, fontWeight: '500' },
  groupHint: { fontSize: 12, paddingHorizontal: 6, marginTop: -2 },
  payRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  payMainTouch: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 11,
    minHeight: 56,
  },
  payTextCol: { flex: 1, minWidth: 0 },
  payTitle: { fontSize: 15, fontWeight: '500', lineHeight: 20 },
  paySub: { fontSize: 12, marginTop: 1 },
  payAmount: { flexShrink: 0, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  insetDivider: { height: StyleSheet.hairlineWidth, marginLeft: 58 },
  fullDivider: { height: StyleSheet.hairlineWidth },
  datePill: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datePillLabel: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '500' },
  datePillVal: { flexShrink: 0, fontSize: 13, fontWeight: '600' },
  amountField: { fontSize: 22, fontWeight: '700', minHeight: 52 },
  paidBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  paidBadgeText: { fontSize: 13, fontWeight: '600' },
  detailBody: { gap: 8, paddingVertical: 8, alignItems: 'center' },
  detailAmt: { fontSize: 32, fontWeight: '700' },
  detailHint: { fontSize: 13, textAlign: 'center' },
  compareList: { gap: 2 },
  compareRow: { paddingVertical: 12, gap: 6 },
  compareHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  compareName: { flex: 1, minWidth: 0 },
  comparePct: { flexShrink: 0, fontSize: 14, fontWeight: '600' },
});
