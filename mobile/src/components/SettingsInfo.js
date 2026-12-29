import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { calculatePayroll, cents } from '../core';
import { GlassCard } from './GlassCard';
import { Action } from './NativeForm';
import { formatChf, tr } from '../i18n';
import { I18N } from '../../../js/modules/i18n.mjs';

const links = [
  ['AHV / IV / EO · ALV','https://www.ahv-iv.ch/p/2.01.d'],
  ['BSV · BVG / NBU','https://www.bsv.admin.ch/de/beitraege-im-ueberblick'],
  ['ESTV · Quellensteuer','https://www.estv.admin.ch/de/quellensteuertarife-import-in-lohnbuchhaltungssysteme'],
];
const gap = { gap: 9 };

function Fold({ theme, label, children }) {
  const [expanded,setExpanded] = useState(false);
  return <View style={gap}>
    <Action theme={theme} label={label + (expanded ? ' −' : ' ＋')} selected={expanded} onPress={() => setExpanded(!expanded)} />
    {expanded && children}
  </View>;
}

function OfficialLinks({ theme, lang, items }) {
  const [error,setError] = useState('');
  return <View style={gap}>
    {items.map(([name,url]) => <Action key={url} theme={theme} label={name + ' ↗'} onPress={async () => {
      try { await Linking.openURL(url); setError(''); }
      catch { setError(lang === 'ru' ? 'Не удалось открыть ссылку' : 'Link konnte nicht geöffnet werden'); }
    }} />)}
    {!!error && <Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
  </View>;
}

export function PayrollSources({ theme, lang }) {
  const ru = lang === 'ru';
  return <Fold theme={theme} label={ru ? 'Источники и доступность' : 'Quellen und Verfügbarkeit'}>
    <OfficialLinks {...{theme,lang}} items={[...links,['ESTV · ' + (ru ? 'Обычные налоги' : 'Ordentliche Steuern'),
      'https://swisstaxcalculator.estv.admin.ch/']]} />
    <Text style={{color:theme.muted}}>{I18N[lang].taxDisclaimer}</Text>
    <Text style={{color:theme.muted}}>{ru ? 'Автоматический расчёт налогов недоступен. Внесите официальные суммы вручную.' :
      'Die automatische Steuerberechnung ist nicht verfügbar. Amtliche Beträge können manuell erfasst werden.'}</Text>
  </Fold>;
}

export function SettingsInfo({ theme, lang, profile }) {
  const ru = lang === 'ru', i = I18N[lang], p = calculatePayroll(profile);
  const body = value => <Text style={{color:theme.ink}}>{value}</Text>;
  return <GlassCard theme={theme}><View style={gap}>
    <Text accessibilityRole="header" style={{color:theme.ink,fontWeight:'700'}}>{ru ? 'Справка' : 'Information'}</Text>
    <Fold theme={theme} label={ru ? 'Методика расчётов' : 'Berechnungsmethode'}>
      {body(ru ? 'Месячное брутто учитывает 12 или 13 выплат. Нетто рассчитывается после удержаний и налогов. План включает регулярные платежи и бюджетные позиции. Цель опирается на плановый остаток.' :
        'Das Monatsbrutto berücksichtigt 12 oder 13 Zahlungen. Netto entsteht nach Abzügen und Steuern. Der Plan umfasst regelmässige Zahlungen und Budgetpositionen. Das Sparziel basiert auf dem geplanten Rest.')}
    </Fold>
    <Fold theme={theme} label={ru ? 'Источники ставок' : 'Quellen der Ansätze'}>
      {body(ru ? 'Социальные взносы рассчитываются по правилам выбранного года. Налоговые суммы вводятся вручную.' :
        'Sozialbeiträge folgen den lokalen Regeln des gewählten Jahres. Steuerbeträge werden manuell erfasst.')}
      <OfficialLinks {...{theme,lang}} items={links} />
    </Fold>
    <Fold theme={theme} label={i.calculationDetails}>{body(i.balanceDifference)}</Fold>
    <Fold theme={theme} label={i.deductionBreakdown}>
      {body(i.deductionNote)}
      {Object.entries({ ahvIveo:'AHV / IV / EO', alv:'ALV', tax:i.taxDeduction, nbu:'NBU', bvg:'BVG', other:i.otherDeduct })
        .map(([key,title]) => <Text key={key} style={{color:theme.ink}}>{title} · {formatChf(p[key] == null ? null : cents(p[key]),lang)}</Text>)}
      <OfficialLinks {...{theme,lang}} items={[[i.taxLink,'https://www.sv.fin.be.ch/de/start/themen/steuern-berechnen/quellensteuer.html'],links[1]]} />
    </Fold>
  </View></GlassCard>;
}

export function AppearanceSettings({ theme, lang, appearance, glass, swipe, save, busy }) {
  const ru = lang === 'ru', w = tr(lang), i = I18N[lang];
  return <View style={gap}>
    {[
      [w.theme, appearance, [['light',w.light],['dark',w.dark],['system',ru ? 'Системная' : 'System']], 'appearance'],
      [ru ? 'Качество стекла' : 'Glass-Qualität', glass, [['auto',ru ? 'Авто' : 'Auto'],['full',ru ? 'Полное' : 'Full'],['lite',ru ? 'Упрощённое' : 'Lite']], 'glass'],
      [i.swipePreference, swipe, [[true,ru ? 'Вкл.' : 'Ein'],[false,ru ? 'Выкл.' : 'Aus']], 'swipe'],
    ].map(([title,value,items,key]) => <View key={key} style={gap}>
      <Text style={{color:theme.ink}}>{title}</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
        {items.map(([id,label]) => <Action key={String(id)} theme={theme} label={label} disabled={busy}
          selected={id === value} onPress={() => save(key,id)} />)}
      </View>
    </View>)}
  </View>;
}
