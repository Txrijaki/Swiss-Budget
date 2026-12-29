import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { cents, isIncome, payrollKeys, RESERVE_ID, validMonth } from '../core';
import { Action, Choices, Field, FormModal } from '../components/NativeForm';
import { GlassCard } from '../components/GlassCard';
import { label as budgetLabel, parseAmount } from '../budget.mjs';
import { formatDate, newId } from '../expenses.mjs';
import { editedSnapshot, goalProgress, historicalPayroll, historySeries, savingsWindow, setHistory } from '../history.mjs';
import { formatChf, tr } from '../i18n';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, incomeCategory, WORDS, INCOME } from '../../../js/modules/expense-labels.mjs';

const payrollLabels = {
  gross:['Brutto','Брутто'], net:['Netto','Нетто'], ahvIveo:['AHV / IV / EO','AHV / IV / EO'],
  alv:['ALV','ALV'], tax:['Quellensteuer','Налог у источника'],
  nbu:['NBU','NBU'], bvg:['BVG','BVG'], other:['Weitere Abzüge','Прочие удержания'],
};
const stack = { gap: 10 };

function SnapshotEditor({ theme, lang, profile, month, data, save, close, busy }) {
  const ru = lang === 'ru', w = WORDS[lang], base = data.base;
  const [payroll,setPayroll] = useState(() => Object.fromEntries(payrollKeys.map(key => [
    key, base?.payroll[key] == null ? '' : String(base.payroll[key] / 100),
  ])));
  const [budget,setBudget] = useState(() => (base?.budget ?? []).map(row => ({
    ...row, original: row.name, displayed: budgetLabel(row, profile, lang, true),
    input: row.amount == null ? '' : String(row.amount / 100),
  })));
  const [recurring,setRecurring] = useState(() => (base?.recurring ?? data.knownRecurring)
    .filter(row => !isIncome(row)).map(row => ({ ...row, input: String(row.amount) })));
  const [error,setError] = useState('');
  const names = [...categoryList(profile, base?.categories ?? data.categories, lang)].filter(([id]) => !incomeCategory(id));
  const patch = (setter, id, fields) => setter(rows => rows.map(row => row.id === id ? { ...row, ...fields } : row));
  const remove = (setter, id) => setter(rows => rows.filter(row => row.id !== id));
  async function submit() {
    let snapshot;
    try {
      const salary = historicalPayroll(payroll,base?.payrollDetails);
      const positions = budget.map(({id,categoryId,displayed,original,input}) => {
        const amount = parseAmount(input);
        if (!displayed.trim() || amount == null) throw new Error('Budget row');
        const previous = base?.budget?.find(row => row.id === id);
        return { id, categoryId, name: previous && displayed === budgetLabel(previous,profile,lang,true) ? original : displayed.trim(), amount:cents(amount) };
      });
      const plans = recurring.flatMap(({ input, ...row }) => {
        const amount = parseAmount(input);
        if (amount === null || !row.categoryId) throw new Error('Recurring row');
        return amount > 0 ? [{ ...row, amount }] : [];
      });
      snapshot = editedSnapshot(data,profile.id,month,salary,positions,plans);
    } catch {
      setError(w.invalid);
      return;
    }
    if (await save(snapshot)) close();
    else setError(tr(lang).errors.storageError);
  }
  return <FormModal theme={theme} title={ru ? 'Редактор снимка месяца' : 'Monatsdaten bearbeiten'} onClose={close}
    footer={<><Action theme={theme} label={w.cancel} disabled={busy} onPress={close} />
      <Action theme={theme} label={w.update} selected disabled={busy} onPress={submit} /></>}>
    {payrollKeys.map(key => <Field key={key} theme={theme} label={payrollLabels[key][Number(ru)] + ' · CHF'}
      value={payroll[key]} keyboardType="numbers-and-punctuation" onChangeText={value => setPayroll(previous => ({ ...previous,[key]:value }))} />)}
    <Text style={{color:theme.ink}}>{ru ? 'Статьи бюджета' : 'Budget nach Position'}</Text>
    {budget.map(row => <View key={row.id} style={stack}>
      <Field theme={theme} label={w.name} value={row.displayed} editable={row.id !== RESERVE_ID}
        onChangeText={displayed => patch(setBudget,row.id,{displayed})} maxLength={120} />
      <Field theme={theme} label={w.amount} value={row.input} editable={row.id !== RESERVE_ID} keyboardType="decimal-pad"
        onChangeText={input => patch(setBudget,row.id,{input})} />
      {row.id !== RESERVE_ID && <Action theme={theme} danger label={w.del} onPress={() => remove(setBudget,row.id)} />}
    </View>)}
    <Action theme={theme} label={ru ? '+ Статья бюджета' : '+ Budgetposition'} onPress={() => {
      const id = newId('historical-');
      setBudget(rows => [...rows,{id,categoryId:'budget-'+id,displayed:'',input:''}]);
    }} />
    <Text style={{color:theme.ink}}>{w.payments}</Text>
    {recurring.map(row => <View key={row.id} style={stack}>
      <Choices theme={theme} label={w.category} value={row.categoryId}
        options={names.some(([id]) => id === row.categoryId) ? names : [[row.categoryId,w.uncat],...names]}
        onChange={categoryId => patch(setRecurring,row.id,{categoryId})} />
      <Field theme={theme} label={w.amount} value={row.input} keyboardType="decimal-pad" onChangeText={input => patch(setRecurring,row.id,{input})} />
      <Action theme={theme} label={w.del} danger onPress={() => remove(setRecurring,row.id)} />
    </View>)}
    <Action theme={theme} label={ru ? '+ Регулярный платёж' : '+ Regelmässige Zahlung'} onPress={() =>
      setRecurring(rows => [...rows,{ id:newId('historical-'), profileId:profile.id, type:'recurring', date:month+'-01',
        categoryId:names[0]?.[0] ?? '', name:'', input:'' }])} />
    {!!error && <Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
  </FormModal>;
}

export function HistoryScreen({ theme, lang, profile, history, current, store, revision, busy, runMutation, requestHold }) {
  const w = WORDS[lang], i = I18N[lang], ru = lang === 'ru';
  const [month,setMonth] = useState(current);
  const [actual,setActual] = useState('');
  const [note,setNote] = useState('');
  const [windowSize,setWindowSize] = useState(3);
  const [loaded,setLoaded] = useState(null);
  const [editing,setEditing] = useState(false);
  const [retry,setRetry] = useState(0);
  const rows = historySeries(history,profile.id);
  const past = validMonth(month) && month < current;
  const amount = parseAmount(actual);
  useEffect(() => {
    const row = history.find(row => row.profileId === profile.id && row.month === month);
    setActual(row ? String(row.actual) : '');
    setNote(row?.note ?? '');
  }, [profile.id,history,month]);
  useEffect(() => {
    if (!past) return;
    let active = true;
    store.readMonth(profile.id,month).then(
      data => { if (active) setLoaded({month,revision,data}); },
      () => { if (active) setLoaded({month,revision,error:true}); },
    );
    return () => { active = false; };
  }, [store,profile.id,month,past,revision,retry]);
  const view = loaded?.month === month && loaded.revision === revision ? loaded : null;
  const data = past ? view?.data : null;
  function saveEntry(target, entry) {
    return runMutation(async db => {
      const state = db.state;
      setHistory(state,profile.id,target,entry);
      await db.save(state);
    },tr(lang).toast.saved);
  }
  function saveSnapshot(base) {
    return runMutation(db => {
      if (db.state.activeProfileId !== profile.id) throw new Error('Profile changed');
      return db.saveMonth(base);
    },tr(lang).toast.saved);
  }
  const top = (ru ? 'История накоплений' : 'Sparhistorie');
  const metric = (title,value) => <Text style={{color:theme.ink}}>{title} · {formatChf(value,lang)}</Text>;
  const displayMonth = value => formatDate(value+'-01',lang);
  const end = rows.at(-1)?.month ?? current;
  const recent = savingsWindow(rows,end,windowSize);
  return <View style={stack}>
    <GlassCard theme={theme}><View style={stack}>
      <Field theme={theme} label={w.month + ' (YYYY-MM)'} value={month} onChangeText={setMonth} maxLength={7} />
      <Field theme={theme} label={ru ? 'Фактические накопления (CHF)' : 'Tatsächliche Ersparnisse (CHF)'} value={actual} keyboardType="decimal-pad" onChangeText={setActual} />
      <Field theme={theme} label={w.note} value={note} onChangeText={setNote} maxLength={240} />
      <Action theme={theme} label={w.update} disabled={busy || !validMonth(month) || amount === null}
        selected onPress={() => saveEntry(month,{actual:amount,note:note.trim()})} />
    </View></GlassCard>
    {past && <GlassCard theme={theme}><View style={stack}>
      <Text style={{ color:theme.ink,fontWeight:'700' }}>{ru ? 'Снимок месяца' : 'Historischer Monatsabschluss'}</Text>
      {!data ? view?.error ? <Action theme={theme} label={w.readError + ' ↻'} onPress={() => setRetry(retry+1)} /> :
        <Text style={{color:theme.muted}}>…</Text> : <>
          {data.base?.carriedFrom && <Text style={{color:theme.muted}}>{ru ? 'Перенесено из ' : 'Übernommen aus '}{data.base.carriedFrom}</Text>}
          {!data.base?.budget && <Text style={{color:theme.muted}}>{ru ? 'Полный план отсутствует' : 'Keine vollständigen Plandaten'}</Text>}
          {metric(payrollLabels.gross[Number(ru)],data.base?.payroll.gross)}
          {metric(payrollLabels.net[Number(ru)],data.base?.payroll.net)}
          {payrollKeys.slice(2).map(key => <View key={key}>{metric(payrollLabels[key][Number(ru)],data.base?.payroll[key])}</View>)}
          {data.base?.payrollDetails && <>
            {metric(ru ? 'Налоговый резерв' : 'Steuerrücklage',data.base.payrollDetails.reserve.amount)}
            <Text style={{color:theme.muted}}>{data.base.payrollDetails.year} · {data.base.payrollDetails.canton}</Text>
          </>}
          {metric(ru ? 'Бюджет' : 'Budget',data.planned)}{metric(w.scheduled,data.plannedRecurring)}
          {metric(w.paid,data.confirmedRecurring)}{metric(w.additional,data.additionalExpenses)}
          {metric(w.total,data.actualExpenses)}{metric(INCOME[lang].received,data.receivedIncome)}
          {metric(INCOME[lang].forecast,data.forecastIncome)}
          {metric(ru ? 'Плановые накопления' : 'Geplante Ersparnisse',data.plannedSavings)}
          {metric(ru ? 'Фактические накопления' : 'Tatsächliche Ersparnisse',data.actualSavings)}
          <Action theme={theme} label={w.edit} disabled={busy} onPress={() => setEditing(true)} />
        </>}
    </View></GlassCard>}
    <GlassCard theme={theme}><View style={stack}>
      <Choices theme={theme} label={top} value={windowSize} onChange={setWindowSize}
        options={[[3,'3M'],[6,'6M'],[12,ru ? '1Г' : '1J']]} />
      {recent.map(row => <View key={row.month}>{metric(displayMonth(row.month),row.actual === null ? null : cents(row.actual))}</View>)}
      {!rows.length && <Text style={{color:theme.muted}}>{i.noHistory}</Text>}
    </View></GlassCard>
    <GlassCard theme={theme}><View style={stack}>
      {metric(top,rows.reduce((sum,row) => sum+cents(row.actual),0))}
      <Text style={{color:theme.muted}}>{ru ? 'Последние 12 записей' : 'Letzte 12 Einträge'}</Text>
      {rows.slice(-12).map(row => <View key={row.month}>{metric(displayMonth(row.month),cents(row.actual))}</View>)}
      {[...rows].reverse().map(row => <View key={row.month} style={stack}>
        {metric(displayMonth(row.month),cents(row.actual))}
        {!!row.note && <Text style={{color:theme.muted}}>{row.note}</Text>}
        <View style={{flexDirection:'row',gap:8}}>
          <Action theme={theme} label={w.edit} onPress={() => setMonth(row.month)} />
          <Action theme={theme} label={w.del} danger disabled={busy}
            onPress={() => requestHold(w.del + '?',() => saveEntry(row.month,null),w.del)} />
        </View>
      </View>)}
    </View></GlassCard>
    {editing && data && <SnapshotEditor {...{theme,lang,profile,month,data,busy}} save={saveSnapshot} close={() => setEditing(false)} />}
  </View>;
}

export function GoalsScreen({ theme, lang, profile, current, period, busy, save }) {
  const i = I18N[lang], w = WORDS[lang], native = tr(lang);
  const [name,setName] = useState(profile.goal.name);
  const [target,setTarget] = useState(String(profile.goal.target));
  const [saved,setSaved] = useState(String(profile.goal.saved));
  const [add,setAdd] = useState('');
  const inputTarget = parseAmount(target), inputSaved = parseAmount(saved), contribution = parseAmount(add);
  const progress = goalProgress(profile,current,period);
  const eta = progress.remaining === 0 ? i.goalComplete :
    !period ? native.errors.readError :
    progress.incomplete ? native.payroll.incomplete :
    progress.months !== null ? i.goalEta + ' ' + progress.months + ' ' + i.months : i.goalNoRate;
  const ru = lang === 'ru';
  return <GlassCard theme={theme}><View style={stack}>
    <Field theme={theme} label={ru ? 'Название цели' : 'Name des Sparziels'} value={name} onChangeText={setName} maxLength={120} />
    <Field theme={theme} label={ru ? 'Целевая сумма (CHF)' : 'Zielbetrag (CHF)'} value={target} keyboardType="decimal-pad" onChangeText={setTarget} />
    <Field theme={theme} label={ru ? 'Уже накоплено (CHF)' : 'Bereits gespart (CHF)'} value={saved} keyboardType="decimal-pad" onChangeText={setSaved} />
    <Action theme={theme} label={w.update} selected disabled={busy || inputTarget === null || inputSaved === null}
      onPress={() => save({ name:name.trim() || i.defaultGoal, target:Math.max(1,inputTarget), saved:inputSaved })} />
    <Text style={{color:theme.ink}}>{profile.goal.name} · {progress.percent.toFixed(1)}%</Text>
    <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:progress.percent}}
      style={{height:8,backgroundColor:theme.soft,borderRadius:4,overflow:'hidden'}}>
      <View style={{height:8,width:progress.percent+'%',backgroundColor:theme.accent}} />
    </View>
    <Text style={{color:theme.ink}}>{w.remaining} · {formatChf(progress.remaining,lang)}</Text>
    <Text style={{color:theme.muted}}>{eta}</Text>
    <Field theme={theme} label={ru ? 'Пополнение (CHF)' : 'Beitrag (CHF)'} value={add} keyboardType="decimal-pad" onChangeText={setAdd} />
    <Action theme={theme} label={ru ? '+ Пополнить' : '+ Beitrag'} disabled={busy || !(contribution > 0)}
      onPress={async () => {
        const value = (cents(profile.goal.saved)+cents(contribution))/100;
        if (await save({...profile.goal,saved:value})) {
          setSaved(String(value));
          setAdd('');
        }
      }} />
  </View></GlassCard>;
}
