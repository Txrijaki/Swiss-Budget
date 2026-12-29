import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cents, previousMonth, validMonth } from '../core';
import { homeGroup, homeLayout, homePeriod, homeReports } from '../home.mjs';
import { GlassCard } from '../components/GlassCard';
import { Action, Choices, Field, FormModal } from '../components/NativeForm';
import { formatChf, tr } from '../i18n';
import { historySeries, savingsWindow } from '../history.mjs';
import { formatDate } from '../expenses.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, INCOME, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';

const explanations = {
  actual: ['Netto + erhaltene Einnahmen − gebuchte Ausgaben.', 'Нетто + полученные доходы − фактические расходы.'],
  budget: ['Netto + erwartete Einnahmen − Budget.', 'Нетто + ожидаемые доходы − бюджет.'],
  total: ['Netto + erwartete Einnahmen − bezahlte und offene Verpflichtungen − zusätzliche Ausgaben.',
    'Нетто + ожидаемые доходы − оплаченные и открытые обязательства − дополнительные расходы.'],
};

const labels = {
  overview: ['Übersicht', 'Обзор'], metrics: ['Monatsübersicht', 'Показатели месяца'],
  structure: ['Ausgaben nach Kategorie', 'Структура расходов'], payments: ['Offene Zahlungen', 'Открытые платежи'],
  goal: ['Sparziel', 'Цель накоплений'], top: ['Grösste Kategorien', 'Крупнейшие категории'],
  transactions: ['Grösste tatsächliche Buchungen', 'Крупнейшие фактические операции'],
  compare: ['Vergleich zum Vormonat', 'Сравнение с прошлым месяцем'],
  variance: ['Plan und Ist', 'План и факт'], deductions: ['Lohnabzüge', 'Удержания'],
  distribution: ['Verteilung', 'Распределение'], recommendation: ['Empfehlung', 'Рекомендация'],
  models: ['Lebensmodell', 'Модель расходов'], cashflow: ['Cashflow', 'Денежный поток'],
};

export function HomeLayoutSettings({ theme, lang, profile, save, busy }) {
  const { order, hidden } = homeLayout(profile.dashboard);
  const ru = lang === 'ru';
  function move(index, step) {
    const next = [...order];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    save({ order: next, hidden });
  }
  return <View style={styles.stack}>
    {Object.entries(explanations).map(([mode,values]) => <Text key={mode} style={{color:theme.muted}}>{tr(lang).modes[mode]} · {values[Number(ru)]}</Text>)}
    {order.map((id,index) => <View key={id} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Action theme={theme} label={(hidden.includes(id) ? '○ ' : '✓ ') + labels[id][Number(ru)]}
          disabled={busy} onPress={() => save({ order, hidden: hidden.includes(id) ? hidden.filter(key => key !== id) : [...hidden,id] })} />
      </View>
      {[-1,1].map(step => <Action key={step} theme={theme} label={step < 0 ? '↑' : '↓'}
        disabled={busy || homeGroup(order[index + step]) !== homeGroup(id)}
        onPress={() => move(index,step)} />)}
    </View>)}
    <Action theme={theme} label={ru ? 'Восстановить по умолчанию' : 'Standard wiederherstellen'} disabled={busy} onPress={() => save({})} />
  </View>;
}

export function HomeScreen({ theme, lang, month, current, setMonth, profile, mode, onModeChange,
  period, store, history, busy, openJournal, openBudget, openSettings, saveModel }) {
  const [record, setRecord] = useState(null);
  const [retry, setRetry] = useState(0);
  const [monthDraft, setMonthDraft] = useState(null);
  const [range,setRange] = useState(3);
  const [details, setDetails] = useState(false);
  const [extra, setExtra] = useState(false);
  const native = tr(lang), w = WORDS[lang], i = I18N[lang], ru = lang === 'ru';
  useEffect(() => {
    let active = true;
    homePeriod(store, profile, month, current, period).then(
      data => { if (active) setRecord({ month, period, profile, data }); },
      () => { if (active) setRecord({ month, period, profile, error: true }); },
    );
    return () => { active = false; };
  }, [profile, period, store, current, month, retry]);
  const selected = record?.month === month && record.period === period && record.profile === profile ? record : null;
  const reports = useMemo(() => selected?.data && homeReports(selected.data, mode), [selected, mode]);
  const cash = value => formatChf(value, lang);
  const pct = value => value == null ? '—' : value.toFixed(1) + '%';
  const text = value => <Text style={{color:theme.ink}}>{value}</Text>;
  const line = (title,value) => (
    <View style={styles.row}>
      <Text style={[styles.label,{color:theme.muted}]}>{title}</Text>
      <Text style={{color:theme.ink,fontWeight:'600'}}>{value}</Text>
    </View>
  );
  const metric = (title, value) => line(title, cash(value));
  const majority = value => value == null ? '—' : (value > 0 ? '↑ ' : value < 0 ? '↓ ' : '') + cash(value);
  const change = item => majority(item.delta) + (item.delta == null ? '' : ' · ' + pct(item.percent));
  const { order, hidden } = homeLayout(profile.dashboard);

  function progress(percent) {
    if (percent == null) return null;
    const value = Math.min(100,Math.max(0,percent));
    return <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:value}}
      style={{height:7,borderRadius:4,overflow:'hidden',backgroundColor:theme.soft}}>
      <View style={{height:7,width:value+'%',backgroundColor:percent > 100 ? theme.danger : theme.accent}} />
    </View>;
  }
  function sections() {
    const {report:r, prior, forecast, differences} = reports;
    const p = r.base?.payroll;
    const names = categoryList({ custom: [] }, [...(prior.base?.categories ?? []), ...(r.base?.categories ?? [])], lang);
    for (const tx of r.transactions) if (!names.has(tx.categoryId) && tx.name) names.set(tx.categoryId, tx.name);
    for (const data of [r, prior]) for (const row of data.lines)
      if (!names.has(row.categoryId)) names.set(row.categoryId, row.name || row.paid?.name || w.uncat);
    const name = id => names.get(id) ?? w.uncat;
    const category = item => <Action key={item.id} theme={theme}
      label={name(item.id) + ' · ' + cash(item.amount) + ' · ' + pct(100 * item.amount / r.spending)}
      onPress={() => openJournal({ month, category: item.id, mode })} />;
    const empty = text(r.spending == null ? '—' : w.empty);
    const dist = r.balance == null ? [] : [[i.netLegend,r.net],[i.expenseLegend,r.spending],[i.savingLegend,Math.max(0,r.balance)]];
    const modelName = i['model' + profile.model[0].toUpperCase() + profile.model.slice(1)];
    const chartData = dist.map(([label,value]) => <View key={label}>{metric(label,value)}</View>);
    const bodies = {
      overview: <>{chartData}{line(i.rateLabel,pct(r.rate))}</>,
      metrics: <>
        {metric(native.netIncome,r.net)}{metric(INCOME[lang].received,r.receivedIncome)}{metric(w.total,r.actualExpenses)}
        <Action theme={theme} label={ru ? 'Показать расчёт' : 'Aufschlüsselung anzeigen'} selected={details} onPress={() => setDetails(!details)} />
        {details && <>{metric('Brutto',p?.gross)}{metric(labels.deductions[Number(ru)],r.deductionTotal)}
          {r.base?.payrollDetails && metric(ru ? 'Налоговый резерв' : 'Steuerrücklage',r.base.payrollDetails.reserve.amount)}
          {metric(ru ? 'Бюджет' : 'Budget',r.planned)}{metric(w.paid,r.confirmedRecurring)}
          {metric(w.additional,r.additionalExpenses)}{metric(w.remaining,r.remaining)}
          {progress(r.planned > 0 && r.actualExpenses != null ? 100*r.actualExpenses/r.planned : null)}</>}
      </>,
      structure: r.ranked.length ? r.ranked.map(category) : empty,
      top: r.ranked.length ? r.ranked.slice(0,5).map(category) : empty,
      transactions: r.transactions.length ? r.transactions.slice(0,5).map(row => <Action key={row.id} theme={theme}
        label={[paymentDisplayName(row,lang,profile) || row.note || name(row.categoryId),formatDate(row.date,lang),cash(row.amount)].join(' · ')}
        onPress={() => openJournal({ month, category:row.categoryId, operation:row.id, mode })} />) : empty,
      payments: <>{line(w.unpaid,r.remaining == null ? '—' : r.lines.filter(row => !row.paid).length)}
        {metric(w.remaining,r.remaining)}
        <Action theme={theme} label={ru ? 'Открыть платежи в Budget' : 'Zahlungen in Budget ansehen'} onPress={() => openBudget(month)} /></>,
      goal: <>{r.base?.goal && <>{line(r.base.goal.name,cash(r.saved) + ' / ' + cash(r.target))}
        {line(ru ? 'Прогресс' : 'Fortschritt',pct(r.goalPercent))}{progress(r.goalPercent)}
        {metric(w.remaining,Math.max(0,r.target-r.saved))}</>}{metric(native.plannedSavings,r.plannedSavings)}</>,
      compare: <>{metric(month,r.spending)}{metric(previousMonth(month),prior.spending)}
        {line(i.expenseLegend,change(differences.total))}
        {differences.total.delta != null && differences.items.map(item => <View key={item.id}>{line(name(item.id),change(item))}</View>)}</>,
      variance: r.categories.size ? [...r.categories.values()].map(item => <View key={item.id} style={styles.stack}>
        <Action theme={theme} label={name(item.id) + ' · ' + pct(item.used)} onPress={() => openJournal({ month, category:item.id, mode })} />
        {progress(item.used)}{metric(ru ? 'План' : 'Plan',item.plan)}{metric(ru ? 'Факт' : 'Ist',item.actual)}
        {line(ru ? 'Отклонение' : 'Abweichung',change(item))}{metric(w.remaining,item.remaining)}
      </View>) : empty,
      deductions: <>{[['AHV / IV / EO','ahvIveo'],['ALV','alv'],[i.taxDeduction,'tax'],['NBU','nbu'],['BVG','bvg'],[i.otherDeduct,'other']]
        .map(([label,key]) => <View key={key}>{metric(label,p?.[key])}</View>)}
        {metric(labels.deductions[Number(ru)],r.deductionTotal)}</>,
      distribution: dist.length ? chartData : text('—'),
      cashflow: dist.length ? chartData : text('—'),
      recommendation: r.balance == null ? text('—') : <>{metric(i[r.balance < 0 ? 'deficit' : 'surplus'],Math.abs(r.balance))}
        {line(i.largest,r.ranked.length ? name(r.ranked[0].id) : '—')}
        {metric(i.savePotential,Math.max(0,r.balance))}{month === current && text(modelName)}</>,
      models: <><Choices theme={theme} label={i.modelCompare} options={['comfort','balanced','saver'].map(id => [id,i[id]])}
        disabled={busy} value={profile.model} onChange={saveModel} />{text(modelName)}</>,
    };
    const block = id => <GlassCard key={id} theme={theme}><View style={styles.stack}>
      <Text style={[styles.heading,{color:theme.ink}]}>{labels[id][Number(ru)]}</Text>
      {bodies[id]}
    </View></GlassCard>;
    const visible = order.filter(id => !hidden.includes(id) && (month === current || id !== 'models'));
    const extraBlocks = visible.filter(id => homeGroup(id) === 'extra');
    return <>
      <GlassCard theme={theme}><View style={styles.stack}>
        {text(profile.name + ' · ' + month)}
        {r.base?.carriedFrom && text((ru ? 'Перенесено из ' : 'Übernommen aus ') + r.base.carriedFrom)}
        <Text style={[styles.balance,{color:r.balance < 0 ? theme.danger : theme.positive}]}>{cash(r.balance)}</Text>
        {metric(ru ? 'Прогноз' : 'Prognose',forecast.balance)}
        {metric(ru ? 'Осталось оплатить' : 'Noch offen',forecast.remaining)}
        {forecast.balance == null && text(i.forecastIncomplete)}
      </View></GlassCard>
      {visible.filter(id => homeGroup(id) !== 'extra').map(block)}
      <GlassCard theme={theme}><View style={styles.stack}>
        <Choices theme={theme} label={ru ? 'История накоплений' : 'Sparverlauf'} options={[[3,'3M'],[6,'6M'],[12,ru?'1Г':'1J']]}
          value={range} onChange={setRange} />
        {savingsWindow(historySeries(history,profile.id),month,range).map(row =>
          <View key={row.month}>{metric(row.month,row.actual === null ? null : cents(row.actual))}</View>)}
      </View></GlassCard>
      {!!extraBlocks.length && <Action theme={theme} label={i.financialDetails} selected={extra} onPress={() => setExtra(!extra)} />}
      {extra && extraBlocks.map(block)}
    </>;
  }

  return <View style={styles.stack}>
    <View style={styles.row}>
      <Action theme={theme} label={(ru ? 'Месяц' : 'Monat') + ' · ' + month} onPress={() => setMonthDraft(month)} />
      <Action theme={theme} label={ru ? 'Настроить Home' : 'Home anpassen'} onPress={openSettings} />
    </View>
    <Choices theme={theme} label={ru ? 'Режим' : 'Ansicht'} options={Object.entries(native.modes)} value={mode} onChange={onModeChange} />
    {text(explanations[mode][Number(ru)])}
    {reports ? sections() : selected?.error ?
      <Action theme={theme} label={native.errors.readError + ' ↻'} onPress={() => setRetry(retry + 1)} /> : text('…')}
    {monthDraft !== null && <FormModal theme={theme} title={ru ? 'Месяц' : 'Monat'} onClose={() => setMonthDraft(null)}
      footer={<><Action theme={theme} label={w.cancel} onPress={() => setMonthDraft(null)} />
        <Action theme={theme} label={w.filtersDone} selected disabled={!validMonth(monthDraft) || monthDraft > current}
          onPress={() => { setMonth(monthDraft); setMonthDraft(null); }} /></>}>
      <Field theme={theme} label="YYYY-MM" value={monthDraft} onChangeText={setMonthDraft} maxLength={7} />
    </FormModal>}
  </View>;
}

const styles = StyleSheet.create({
  stack: {gap: 10}, row: {flexDirection:'row', justifyContent:'space-between', alignItems:'center', gap:8},
  label: {flex:1}, heading: {fontSize:17,fontWeight:'700'}, balance: {fontSize:32,fontWeight:'700'},
});
