import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cents, RESERVE_ID, validatePaymentDate, zurichDate } from '../../../js/core/index.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { budgetGroups, changeBudget, label, overview, parseAmount, pastBudget } from '../budget.mjs';
import { formatMonthLong, shiftMonth } from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { GlassCard } from '../components/GlassCard';
import { HoldConfirmationModal } from '../components/HoldConfirmationModal';
import {
  BottomSheet,
  CollapsibleSection,
  EmptyState,
  LoadingState,
  PaymentCheckButton,
  PillButton,
  ProgressBar,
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
  const t = I18N[lang];
  const w = WORDS[lang];
  const ru = lang === 'ru';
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
        footer={
          <>
            <PillButton theme={theme} variant="secondary" label={w.cancel} onPress={close} style={{ flex: 1 }} />
            <PillButton
              theme={theme}
              variant="primary"
              disabled={!valid}
              label={ru ? (editing ? 'Сохранить' : 'Добавить') : (editing ? 'Speichern' : 'Hinzufügen')}
              onPress={save}
              style={{ flex: 1 }}
            />
          </>
        }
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
                <AppIcon name="check" size={16} color={theme.positive} strokeWidth={2.6} />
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

export function BudgetScreen({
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
  scroll,
  offset,
  initialMonth = current,
  budgetTarget,
}) {
  const [month, setMonth] = useState(initialMonth);
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState(false);
  const [details, setDetails] = useState(false);
  const [compare, setCompare] = useState(false);
  const [manage, setManage] = useState(true);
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
  const t = I18N[lang];
  const w = WORDS[lang];
  const native = tr(lang);
  const ru = lang === 'ru';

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

  const formattedPaymentDate = new Intl.DateTimeFormat(ru ? 'ru-CH' : 'de-CH', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));

  function commit(edit) {
    setDraft(null);
    runMutation((db) => {
      const state = db.state;
      changeBudget(state, profile.id, month, zurichDate(), edit);
      return db.save(state);
    }, native.toast.saved);
  }

  function payment(line) {
    async function apply() {
      if (!mounted.current || store.state.activeProfileId !== profile.id) return;
      const y = offset.current;
      await runMutation(
        (db) => (line.paid ? db.undoPayment(profile.id, line.paid.id) : db.confirmPayment(profile.id, month, line.id, date)),
        native.toast.paymentSaved,
      );
      requestAnimationFrame(() => {
        if (mounted.current) scroll.current?.scrollTo({ y, animated: false });
      });
    }
    if (line.paid) requestHold(native.hold.confirmUndoPayment, apply);
    else if (allowed(date)) apply();
  }

  function metric(title, value, color) {
    return (
      <View style={styles.rowBetween}>
        <Text style={[styles.metricLabel, { color: theme.muted }]}>{title}</Text>
        <Text style={[styles.metricVal, TABULAR, { color: color ?? theme.ink }]}>{formatChf(value, lang)}</Text>
      </View>
    );
  }

  function item(row, isLast) {
    const paid = plan ? paidById.get('budget:' + row.id) : row.paid;
    const title = plan || row.budgetId
      ? label(row, profile, lang, historical)
      : row.name || (paid && paymentDisplayName(paid, lang, profile)) || category(row.categoryId);
    const locked = plan && row.id === RESERVE_ID;
    const stamp = paid && new Date(paid.date + 'T00:00:00Z').toLocaleDateString(ru ? 'ru-CH' : 'de-CH', { timeZone: 'UTC' });
    const displayAmount = formatChf(plan ? row.amount : paid?.amount ?? row.amount, lang);

    return (
      <View
        key={row.id ?? paid.id}
        style={[
          styles.itemRow,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line },
        ]}
      >
        <Pressable
          accessibilityRole={plan ? 'button' : 'checkbox'}
          accessibilityState={plan ? {} : { checked: !!paid }}
          disabled={busy || locked || (!plan && !paid && !allowed(date))}
          onPress={() => (plan
            ? setDraft({ id: row.id, original: title, amount: String(row.amount / 100), paid })
            : payment(row))}
          style={styles.itemTouch}
        >
          <CategoryBadge categoryId={row.categoryId ?? row.budgetId ?? row.id} theme={theme} size={36} />
          <View style={styles.flex1}>
            <Text style={[styles.itemTitle, { color: theme.ink }]} numberOfLines={2}>{title}</Text>
            <Text style={[styles.itemSub, TABULAR, { color: paid ? theme.positive : theme.muted }]}>
              {displayAmount}
              {paid ? ` · ${w.paid} · ${stamp}` : plan ? '' : ` · ${w.unpaid}`}
            </Text>
          </View>
          {plan ? (
            locked ? (
              <AppIcon name="lock" size={16} color={theme.muted} />
            ) : (
              <AppIcon name="chevron-right" size={18} color={theme.muted} />
            )
          ) : null}
        </Pressable>
        {!plan ? (
          <PaymentCheckButton
            checked={Boolean(paid)}
            disabled={busy || (!paid && !allowed(date))}
            theme={theme}
            accessibilityLabel={title}
            onPress={() => payment(row)}
          />
        ) : null}
      </View>
    );
  }

  function groups(rows) {
    return budgetGroups(rows, !plan).map(([key, items]) => {
      const groupSum = items.reduce((acc, r) => acc + (plan ? r.amount : r.paid?.amount ?? r.amount ?? 0), 0);
      const paidCount = items.filter((r) => (plan ? paidById.has('budget:' + r.id) : Boolean(r.paid))).length;
      return (
        <GlassCard key={key} theme={theme} contentStyle={{ paddingVertical: 12, paddingHorizontal: 14 }}>
          <View style={styles.groupHead}>
            <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
              {t['budgetGroup' + key]}
            </Text>
            <View style={styles.groupRight}>
              {!plan ? (
                <View style={[styles.groupPill, { backgroundColor: paidCount === items.length ? theme.positiveSoft : theme.soft }]}>
                  <Text style={[styles.groupPillText, TABULAR, { color: paidCount === items.length ? theme.positive : theme.muted }]}>
                    {paidCount}/{items.length}
                  </Text>
                </View>
              ) : null}
              <Text style={[styles.groupSum, TABULAR, { color: theme.muted }]}>{formatChf(groupSum, lang)}</Text>
            </View>
          </View>
          {!plan && ['variable', 'reserve'].includes(key) ? (
            <Text style={[styles.groupHint, { color: theme.muted }]}>{t.budgetNotInvoice}</Text>
          ) : null}
          <View style={{ marginTop: 4 }}>
            {items.map((row, idx) => item(row, idx === items.length - 1))}
          </View>
        </GlassCard>
      );
    });
  }

  const hasUnpaid = Boolean(report?.lines?.some((r) => !r.paid));

  return (
    <View style={styles.stack}>
      <SegmentedControl
        theme={theme}
        options={[
          ['pay', ru ? 'Платежи' : 'Zahlungen'],
          ['plan', t.budgetSummaryPlan],
        ]}
        value={plan ? 'plan' : 'pay'}
        onChange={(v) => setPlan(v === 'plan')}
      />

      <View style={[styles.monthStepper, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ru ? 'Предыдущий месяц' : 'Vorheriger Monat'}
          disabled={busy}
          onPress={() => {
            haptics.selection();
            setHistory(null);
            setMonth(shiftMonth(month, -1));
            setSelected('');
          }}
          style={styles.monthArrow}
        >
          <AppIcon name="chevron-left" size={18} color={theme.accent} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => { haptics.selection(); setMonthPickerOpen(true); }}
          style={styles.monthCenter}
        >
          <AppIcon name="calendar" size={14} color={theme.accent} />
          <Text style={[styles.monthText, TABULAR, { color: theme.ink }]}>{formatMonthLong(month, lang)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ru ? 'Следующий месяц' : 'Nächster Monat'}
          disabled={busy || month >= current}
          onPress={() => {
            haptics.selection();
            setHistory(null);
            setMonth(shiftMonth(month, 1));
            setSelected('');
          }}
          style={[styles.monthArrow, { opacity: month >= current ? 0.3 : 1 }]}
        >
          <AppIcon name="chevron-right" size={18} color={theme.accent} />
        </Pressable>
      </View>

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
          <GlassCard theme={theme}>
            <View style={styles.stack}>
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.kpiLabel, { color: theme.muted }]}>{t.budgetSummaryPlan}</Text>
                  <Text style={[styles.kpiVal, TABULAR, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                    {formatChf(report.planned, lang)}
                  </Text>
                </View>
                <View style={[styles.kpiTile, { backgroundColor: theme.soft }]}>
                  <Text style={[styles.kpiLabel, { color: theme.muted }]}>{t.budgetSummaryActual}</Text>
                  <Text
                    style={[styles.kpiVal, TABULAR, { color: percent > 100 ? theme.danger : theme.ink }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatChf(report.actualExpenses, lang)}
                  </Text>
                </View>
              </View>

              {percent != null ? (
                <View style={{ gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.metricLabel, { color: theme.muted }]}>
                      {percent > 100 ? (ru ? 'Перерасход' : 'Überschritten') : (ru ? 'Использовано' : 'Ausgelastet')}
                    </Text>
                    <Text style={[styles.metricVal, TABULAR, { color: percent > 100 ? theme.danger : theme.accent }]}>
                      {percent}%
                    </Text>
                  </View>
                  <ProgressBar
                    percent={percent}
                    theme={theme}
                    height={8}
                    accessibilityLabel={`${t.budgetSummaryActual} ${percent}%`}
                  />
                </View>
              ) : null}

              {report.remaining == null ? (
                <View style={[styles.infoPill, { backgroundColor: theme.amberSoft }]}>
                  <AppIcon name="alert" size={15} color={theme.amber} />
                  <Text style={[styles.infoText, { color: theme.amber }]}>{t.forecastIncomplete}</Text>
                </View>
              ) : null}

              <CollapsibleSection
                theme={theme}
                title={ru ? 'Подробнее' : 'Details'}
                icon="info"
                expanded={details}
                onToggle={setDetails}
              >
                {metric(t.budgetSummaryLeft, left, left < 0 ? theme.danger : theme.positive)}
                {metric(t.budgetSummaryOpen, report.remaining)}
              </CollapsibleSection>

              <CollapsibleSection
                theme={theme}
                title={ru ? 'Категории и оплаты' : 'Kategorien und Zahlungen'}
                icon="expenses"
                badge={report.categories.size}
                expanded={compare}
                onToggle={setCompare}
              >
                {[...report.categories.values()].map((c) => (
                  <View key={c.id} style={[styles.catBox, { backgroundColor: theme.panel, borderColor: theme.line }]}>
                    <View style={styles.catHead}>
                      <CategoryBadge categoryId={c.id} theme={theme} size={30} />
                      <Text style={[styles.itemTitle, { color: theme.ink }]} numberOfLines={1}>{category(c.id)}</Text>
                      <Text style={[styles.metricVal, TABULAR, { color: c.used > 100 ? theme.danger : theme.accent }]}>
                        {c.used == null ? '—' : `${Math.round(c.used)}%`}
                      </Text>
                    </View>
                    <ProgressBar percent={c.used} theme={theme} height={6} />
                    <View style={styles.rowBetween}>
                      <Text style={[styles.itemSub, TABULAR, { color: theme.muted }]}>
                        {ru ? 'План' : 'Budget'}: {formatChf(c.plan, lang)}
                      </Text>
                      <Text style={[styles.itemSub, TABULAR, { color: theme.ink }]}>
                        {w.total}: {formatChf(c.actual, lang)}
                      </Text>
                    </View>
                    <Text style={[styles.itemSub, TABULAR, { color: theme.muted }]}>
                      {w.remaining}: {formatChf(c.remaining, lang)}
                    </Text>
                  </View>
                ))}
              </CollapsibleSection>
            </View>
          </GlassCard>

          {plan ? (
            historical ? (
              <GlassCard theme={theme}>
                <EmptyState
                  theme={theme}
                  icon="lock"
                  title={ru ? 'Прошлый месяц доступен только для просмотра' : 'Vergangener Monat ist schreibgeschützt'}
                  hint={ru ? 'Изменить снимок можно в разделе «История».' : 'Änderungen am Snapshot sind unter «Historie» möglich.'}
                />
              </GlassCard>
            ) : (
              <>
                {groups(report.base.budget)}
                <PillButton
                  theme={theme}
                  variant="primary"
                  icon="plus"
                  label={t.addCategory.replace(/^\+\s*/, '')}
                  disabled={busy}
                  onPress={() => setDraft({ original: '' })}
                />
                {recurring.length ? (
                  <GlassCard theme={theme}>
                    <View style={styles.stack}>
                      <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
                        {t.recurringBudget}
                      </Text>
                      {recurring.map((r) => (
                        <View key={r.categoryId} style={styles.recurringRow}>
                          <CategoryBadge categoryId={r.categoryId} theme={theme} size={30} />
                          <Text style={[styles.itemTitle, { color: theme.ink }]} numberOfLines={1}>{category(r.categoryId)}</Text>
                          <Text style={[styles.metricVal, TABULAR, { color: theme.ink }]}>{formatChf(r.amount, lang)}</Text>
                        </View>
                      ))}
                    </View>
                  </GlassCard>
                ) : null}
              </>
            )
          ) : (
            <CollapsibleSection
              theme={theme}
              title={t.managePayments}
              icon="budget"
              badge={`${report.lines.filter((r) => r.paid).length}/${report.lines.length}`}
              expanded={manage}
              onToggle={setManage}
            >
              {hasUnpaid ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { haptics.selection(); setDatePickerOpen(true); }}
                  style={[styles.datePill, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
                >
                  <AppIcon name="calendar" size={16} color={theme.accent} />
                  <Text style={[styles.datePillLabel, { color: theme.muted }]}>{w.paymentDate}</Text>
                  <Text style={[styles.datePillVal, TABULAR, { color: theme.ink }]}>{formattedPaymentDate}</Text>
                  <AppIcon name="chevron-down" size={16} color={theme.muted} />
                </Pressable>
              ) : null}
              <View style={styles.stack}>{groups(report.lines)}</View>
            </CollapsibleSection>
          )}
        </>
      )}

      {draft ? <Editor {...{ draft, theme, lang, commit }} close={() => setDraft(null)} /> : null}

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
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex1: { flex: 1 },
  monthStepper: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  monthArrow: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  monthCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 },
  monthText: { fontSize: 15, fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiTile: { flex: 1, borderRadius: RADIUS.md, padding: 12, gap: 3 },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiVal: { fontSize: 18, fontWeight: '800' },
  metricLabel: { flex: 1, fontSize: 13, fontWeight: '500' },
  metricVal: { fontSize: 14, fontWeight: '700' },
  infoPill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  infoText: { flex: 1, fontSize: 12, fontWeight: '600' },
  catBox: { borderWidth: 1, borderRadius: RADIUS.md, padding: 10, gap: 6 },
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  groupPillText: { fontSize: 11, fontWeight: '700' },
  groupSum: { fontSize: 13, fontWeight: '700' },
  groupHint: { fontSize: 12, marginTop: 4, lineHeight: 16 },
  itemRow: { flexDirection: 'row', alignItems: 'center', minHeight: 58 },
  itemTouch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingRight: 6 },
  itemTitle: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  itemSub: { fontSize: 12, marginTop: 2 },
  recurringRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  datePill: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datePillLabel: { fontSize: 12, fontWeight: '600', flex: 1 },
  datePillVal: { fontSize: 13, fontWeight: '700' },
  amountField: { fontSize: 22, fontWeight: '800', minHeight: 52 },
  paidBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.sm },
  paidBadgeText: { fontSize: 13, fontWeight: '700' },
});
