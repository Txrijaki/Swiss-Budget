import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { RESERVE_ID, validatePaymentDate, zurichDate } from '../../../js/core/index.mjs';
import { I18N } from '../../../js/modules/i18n.mjs';
import { categoryList, paymentDisplayName, WORDS } from '../../../js/modules/expense-labels.mjs';
import { budgetGroups, changeBudget, label, overview, parseAmount, pastBudget } from '../budget.mjs';
import { GlassCard } from '../components/GlassCard';
import { HoldConfirmationModal } from '../components/HoldConfirmationModal';
import { formatChf, tr } from '../i18n';
import { TABULAR } from '../theme';

const symbols = {housing:'⌂', food:'🍎', transport:'🚆', health:'✚', taxes:'§',
  leisure:'★', clothing:'👕', communication:'☎', insurance:'◇', restaurants:'♨', sport:'⚽', education:'✎', subscriptions:'▤', 'personal-care':'✂', gifts:'🎁'};

function shift(value, step) {
  const month = value.length === 7;
  const date = new Date((month ? value + '-01' : value) + 'T00:00:00Z');
  if (month) date.setUTCMonth(date.getUTCMonth() + step);
  else date.setUTCDate(date.getUTCDate() + step);
  return date.toISOString().slice(0, value.length);
}

function Picker({theme, lang, title, value, allowed, onChange, busy}) {
  const month = value.length === 7;
  const formatted = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-CH' : 'de-CH', {
    timeZone:'UTC', year:'numeric', month:'long', day:month ? undefined : 'numeric',
  }).format(new Date((month ? value + '-01' : value) + 'T00:00:00Z'));
  function arrow(step) {
    const next = shift(value, step);
    const disabled = busy || !allowed(next);
    return <Pressable disabled={disabled} onPress={() => onChange(next)} style={styles.button}>
      <Text style={{fontSize:24, color:disabled ? theme.line : theme.accent}}>{step < 0 ? '‹' : '›'}</Text>
    </Pressable>;
  }
  return <View style={styles.row}>
    {arrow(-1)}
    <View style={styles.center}>
      <Text style={{color:theme.muted}}>{title}</Text>
      <Text style={[styles.bold,{color:theme.ink}]}>{formatted}</Text>
    </View>
    {arrow(1)}
  </View>;
}

function Editor({draft, theme, lang, close, commit}) {
  const [name,setName] = useState(draft.original);
  const [amount,setAmount] = useState(draft.amount);
  const [confirm,setConfirm] = useState(false);
  const t = I18N[lang], w = WORDS[lang];
  const editing = !!draft.id;
  const valid = editing ? parseAmount(amount) !== null : !!name.trim();
  const input = [styles.input,{color:theme.ink,borderColor:theme.line}];
  function save() {
    commit(editing ? {...draft, name, amount, action:'save'} :
      {id:'custom-' + Date.now().toString(36), name, action:'add'});
  }
  return <Modal transparent visible onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
      <View style={[styles.sheet,{backgroundColor:theme.panel}]}>
        <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={[styles.bold,{color:theme.ink}]}>{editing ? t.category : t.newCategory}</Text>
          <TextInput style={input} value={name} maxLength={120} onChangeText={setName}/>
          {editing && <>
            <Text style={{color:theme.ink}}>{t.manualBudget} · CHF</Text>
            <TextInput style={input} value={amount} keyboardType="decimal-pad" onChangeText={setAmount}/>
            {draft.paid && <Text style={{color:theme.positive}}>{w.paid} · {formatChf(draft.paid.amount,lang)}</Text>}
            <Pressable style={styles.button} onPress={() => setConfirm(true)}>
              <Text style={{color:theme.danger}}>{t.delete}</Text>
            </Pressable>
          </>}
        </ScrollView>
        <View style={styles.row}>
          <Pressable style={styles.button} onPress={close}><Text style={{color:theme.ink}}>{w.cancel}</Text></Pressable>
          <Pressable style={styles.button} disabled={!valid} onPress={save}>
            <Text style={[styles.bold,{color:valid ? theme.accent : theme.muted}]}>
              {lang === 'ru' ? (editing ? 'Сохранить' : 'Добавить') : (editing ? 'Speichern' : 'Hinzufügen')}
            </Text>
          </Pressable>
        </View>
      </View>
      <HoldConfirmationModal visible={confirm} theme={theme} lang={lang} message={w.deleteObligation}
        actionLabel={t.delete} onCancel={() => setConfirm(false)}
        onConfirm={() => commit({...draft,action:'delete'})}/>
    </KeyboardAvoidingView>
  </Modal>;
}

export function BudgetScreen({theme, lang, profile, current, store, report:live, busy,
  recurring, runMutation, requestHold, scroll, offset, initialMonth = current}) {
  const [month,setMonth] = useState(initialMonth);
  const [selected,setSelected] = useState('');
  const [plan,setPlan] = useState(false);
  const [details,setDetails] = useState(false);
  const [compare,setCompare] = useState(false);
  const [manage,setManage] = useState(true);
  const [draft,setDraft] = useState(null);
  const [history,setHistory] = useState(null);
  const mounted = useRef(false);
  const historical = month !== current;
  const today = zurichDate();
  const allowed = value => validatePaymentDate(value, month, today);
  const date = allowed(selected) ? selected : historical ? month + '-01' : today;
  const t = I18N[lang], w = WORDS[lang], native = tr(lang);
  const ink = {color:theme.ink}, muted = {color:theme.muted};
  const ru = lang === 'ru';

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!historical) return;
    let active = true;
    pastBudget(store,profile.id,month).then(
      report => { if (active) setHistory({month,report}); },
      () => { if (active) setHistory({month,error:true}); },
    );
    return () => { active = false; };
  }, [historical, month, profile.id, store, live]);

  const past = history?.month === month ? history : null;
  const report = historical ? past?.report : live;
  const names = categoryList(profile,report?.base?.categories ?? [],lang);
  const category = id => names.get(id) ?? w.uncat;
  const paidById = new Map(report?.lines.filter(line => line.paid).map(line => [line.paid.scheduleId,line.paid]));
  const {left,percent} = overview(report ?? {});

  function commit(edit) {
    setDraft(null);
    runMutation(db => {
      const state = db.state;
      changeBudget(state,profile.id,month,zurichDate(),edit);
      return db.save(state);
    },native.toast.saved);
  }
  function payment(line) {
    async function apply() {
      if (!mounted.current || store.state.activeProfileId !== profile.id) return;
      const y = offset.current;
      await runMutation(db => line.paid ? db.undoPayment(profile.id,line.paid.id) :
        db.confirmPayment(profile.id,month,line.id,date), native.toast.paymentSaved);
      requestAnimationFrame(() => {
        if (mounted.current) scroll.current?.scrollTo({y,animated:false});
      });
    }
    if (line.paid) requestHold(native.hold.confirmUndoPayment,apply);
    else if (allowed(date)) apply();
  }
  function button(title, action, active = false) {
    return <Pressable disabled={busy} onPress={action}
      style={[styles.button,{backgroundColor:active ? theme.accent : theme.soft}]}>
      <Text style={[styles.bold,{color:active ? theme.onAccent : theme.accent}]}>{title}</Text>
    </Pressable>;
  }
  function metric(title,value) {
    return <View style={styles.row}>
      <Text style={[styles.flex,muted]}>{title}</Text>
      <Text style={[ink,styles.bold,TABULAR]}>{formatChf(value,lang)}</Text>
    </View>;
  }
  function bar(pct) {
    if (pct == null) return null;
    return <View accessible accessibilityLabel={t.budgetSummaryActual + ' ' + Math.round(pct) + '%'}
      style={[styles.track,{backgroundColor:theme.soft}]}>
      <View style={{height:7,width:Math.min(100,Math.max(0,pct))+'%',backgroundColor:pct>100 ? theme.danger : theme.accent}}/>
    </View>;
  }
  function item(row) {
    const paid = plan ? paidById.get('budget:'+row.id) : row.paid;
    const title = plan || row.budgetId ? label(row,profile,lang,historical) :
      row.name || (paid && paymentDisplayName(paid,lang,profile)) || category(row.categoryId);
    const locked = plan && row.id === RESERVE_ID;
    const stamp = paid && new Date(paid.date+'T00:00:00Z').toLocaleDateString(ru?'ru-CH':'de-CH',{timeZone:'UTC'});
    return <Pressable key={row.id ?? paid.id} style={[styles.line,{borderColor:theme.line}]}
      disabled={busy || locked || (!plan && !paid && !allowed(date))}
      accessibilityRole={plan ? 'button' : 'checkbox'} accessibilityState={plan ? {} : {checked:!!paid}}
      onPress={() => plan ? setDraft({id:row.id,original:title,amount:String(row.amount/100),paid}) : payment(row)}>
      <Text style={muted}>{symbols[row.categoryId?.replace(/^sys-/,'')] ?? '◈'}</Text>
      <View style={styles.flex}>
        <Text style={[styles.bold,ink]}>{title}</Text>
        <Text style={[TABULAR,{color:paid ? theme.positive : theme.muted}]}>
          {formatChf(plan ? row.amount : paid?.amount ?? row.amount,lang)}
          {paid ? ' · '+w.paid+' · '+stamp : plan ? '' : ' · '+w.unpaid}
        </Text>
      </View>
      {!locked && <Text style={{fontSize:24,color:paid ? theme.positive : theme.accent}}>{plan ? '›' : paid ? '☑' : '○'}</Text>}
    </Pressable>;
  }
  function groups(rows) {
    return budgetGroups(rows,!plan).map(([key,items]) => <GlassCard key={key} theme={theme}>
      <Text style={[styles.bold,ink]}>{t['budgetGroup'+key]}</Text>
      {!plan && ['variable','reserve'].includes(key) && <Text style={muted}>{t.budgetNotInvoice}</Text>}
      {items.map(item)}
    </GlassCard>);
  }
  return <View style={styles.stack}>
    <View style={styles.row}>
      {button(ru?'Платежи':'Zahlungen',()=>setPlan(false),!plan)}
      {button(t.budgetSummaryPlan,()=>setPlan(true),plan)}
    </View>
    <Picker {...{theme,lang,busy}} title={t.budgetPeriod} value={month}
      allowed={m=>m <= current && m >= '0001-01'} onChange={m=>{setHistory(null);setMonth(m);setSelected('');}}/>
    {!report ? <Text style={ink}>{past?.error ? native.errors.readError : '…'}</Text> : <>
      <GlassCard theme={theme}>
        <View style={styles.stack}>
          {metric(t.budgetSummaryPlan,report.planned)}
          {metric(t.budgetSummaryActual,report.actualExpenses)}
          {bar(percent)}
          {button((ru?'Подробнее':'Details')+(details?' −':' +'),()=>setDetails(!details))}
          {details && <>{metric(t.budgetSummaryLeft,left)}{metric(t.budgetSummaryOpen,report.remaining)}</>}
          {report.remaining == null && <Text style={muted}>{t.forecastIncomplete}</Text>}
          {button((ru?'Категории и оплаты':'Kategorien und Zahlungen')+(compare?' −':' +'),()=>setCompare(!compare))}
          {compare && [...report.categories.values()].map(c=><View key={c.id} style={styles.stack}>
            <Text style={[styles.bold,ink]}>{category(c.id)}</Text>
            {metric(ru?'Бюджет':'Budget',c.plan)}
            {metric(w.total,c.actual)}
            {metric(w.remaining,c.remaining)}
            {bar(c.used)}
          </View>)}
        </View>
      </GlassCard>
      {plan ? !historical && <>
        {groups(report.base.budget)}
        {button(t.addCategory,()=>setDraft({original:''}))}
        {!!recurring.length && <GlassCard theme={theme}>
          <Text style={[styles.bold,ink]}>{t.recurringBudget}</Text>
          {recurring.map(r=><View key={r.categoryId}>{metric(category(r.categoryId),r.amount)}</View>)}
        </GlassCard>}
      </> : <>
        {button(t.managePayments+(manage?' −':' +'),()=>setManage(!manage))}
        {manage && <>
          {report.lines.some(r=>!r.paid) && <Picker {...{theme,lang,busy,allowed}} title={w.paymentDate} value={date} onChange={setSelected}/>}
          {groups(report.lines)}
        </>}
      </>}
    </>}
    {draft && <Editor {...{draft,theme,lang,commit}} close={()=>setDraft(null)}/>}
  </View>;
}

const styles = StyleSheet.create({
  stack:{gap:12},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
  line:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth},
  center:{alignItems:'center',flex:1},
  flex:{flex:1},
  bold:{fontWeight:'700'},
  button:{padding:12,borderRadius:12,alignItems:'center'},
  track:{height:7,borderRadius:4,overflow:'hidden'},
  overlay:{flex:1,justifyContent:'center',padding:20,backgroundColor:'#0006'},
  sheet:{padding:18,borderRadius:22,maxHeight:'90%',gap:12},
  input:{borderWidth:1,borderRadius:10,padding:12,marginVertical:10,fontSize:16},
});
