import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { calculatePayroll, cents } from '../core';
import { haptics } from '../haptics';
import { GlassCard } from './GlassCard';
import { CollapsibleSection } from './DesignSystem';
import { AppIcon } from './Icons';
import { formatChf } from '../i18n';
import { I18N } from '../../../js/modules/i18n.mjs';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const links = [
  ['AHV / IV / EO · ALV', 'https://www.ahv-iv.ch/p/2.01.d'],
  ['BSV · BVG / NBU', 'https://www.bsv.admin.ch/de/beitraege-im-ueberblick'],
  ['ESTV · Quellensteuer', 'https://www.estv.admin.ch/de/quellensteuertarife-import-in-lohnbuchhaltungssysteme'],
];

function OfficialLinks({ theme, lang, items }) {
  const [error, setError] = useState('');
  return (
    <View style={styles.gap}>
      {items.map(([name, url]) => (
        <Pressable
          key={url}
          accessibilityRole="link"
          onPress={async () => {
            haptics.selection();
            try {
              await Linking.openURL(url);
              setError('');
            } catch {
              haptics.error();
              setError(lang === 'ru' ? 'Не удалось открыть ссылку' : 'Link konnte nicht geöffnet werden');
            }
          }}
          style={({ pressed }) => [
            styles.linkRow,
            { backgroundColor: theme.soft },
            pressed && { opacity: 0.72 },
          ]}
        >
          <Text style={[styles.linkText, { color: theme.accent }]} numberOfLines={1}>{name}</Text>
          <AppIcon name="external" size={16} color={theme.accent} />
        </Pressable>
      ))}
      {error ? <Text accessibilityRole="alert" style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>{error}</Text> : null}
    </View>
  );
}

export function PayrollSources({ theme, lang }) {
  const ru = lang === 'ru';
  return (
    <CollapsibleSection
      theme={theme}
      title={ru ? 'Источники и доступность' : 'Quellen und Verfügbarkeit'}
      icon="info"
    >
      <OfficialLinks
        {...{ theme, lang }}
        items={[...links, ['ESTV · ' + (ru ? 'Обычные налоги' : 'Ordentliche Steuern'), 'https://swisstaxcalculator.estv.admin.ch/']]}
      />
      <Text style={[styles.body, { color: theme.muted }]}>{I18N[lang].taxDisclaimer}</Text>
      <Text style={[styles.body, { color: theme.muted }]}>
        {ru
          ? 'Автоматический расчёт налогов недоступен. Внесите официальные суммы вручную.'
          : 'Die automatische Steuerberechnung ist nicht verfügbar. Amtliche Beträge können manuell erfasst werden.'}
      </Text>
    </CollapsibleSection>
  );
}

export function SettingsInfo({ theme, lang, profile, embedded = false }) {
  const ru = lang === 'ru';
  const i = I18N[lang];
  const p = calculatePayroll(profile);

  const content = (
    <View style={styles.gap}>
      {!embedded ? (
        <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
          {ru ? 'Справка' : 'Information'}
        </Text>
      ) : null}

      <CollapsibleSection theme={theme} title={ru ? 'Методика расчётов' : 'Berechnungsmethode'} icon="info" defaultExpanded={embedded}>
        <Text style={[styles.body, { color: theme.ink }]}>
          {ru
            ? 'Месячное брутто учитывает 12 или 13 выплат. Нетто рассчитывается после удержаний и налогов. План включает регулярные платежи и бюджетные позиции. Цель опирается на плановый остаток.'
            : 'Das Monatsbrutto berücksichtigt 12 oder 13 Zahlungen. Netto entsteht nach Abzügen und Steuern. Der Plan umfasst regelmässige Zahlungen und Budgetpositionen. Das Sparziel basiert auf dem geplanten Rest.'}
        </Text>
      </CollapsibleSection>

      <CollapsibleSection theme={theme} title={ru ? 'Источники ставок' : 'Quellen der Ansätze'} icon="external">
        <Text style={[styles.body, { color: theme.ink }]}>
          {ru
            ? 'Социальные взносы рассчитываются по правилам выбранного года. Налоговые суммы вводятся вручную.'
            : 'Sozialbeiträge folgen den lokalen Regeln des gewählten Jahres. Steuerbeträge werden manuell erfasst.'}
        </Text>
        <OfficialLinks {...{ theme, lang }} items={links} />
      </CollapsibleSection>

      <CollapsibleSection theme={theme} title={i.calculationDetails} icon="sparkles">
        <Text style={[styles.body, { color: theme.ink }]}>{i.balanceDifference}</Text>
      </CollapsibleSection>

      <CollapsibleSection theme={theme} title={i.deductionBreakdown} icon="taxes">
        <Text style={[styles.body, { color: theme.muted }]}>{i.deductionNote}</Text>
        <View style={[styles.table, { backgroundColor: theme.soft }]}>
          {Object.entries({
            ahvIveo: 'AHV / IV / EO',
            alv: 'ALV',
            tax: i.taxDeduction,
            nbu: 'NBU',
            bvg: 'BVG',
            other: i.otherDeduct,
          }).map(([key, title], idx) => (
            <View
              key={key}
              style={[styles.tableRow, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line }]}
            >
              <Text style={[styles.tableLabel, { color: theme.muted }]}>{title}</Text>
              <Text style={[styles.tableVal, TABULAR, { color: theme.ink }]}>
                {formatChf(p[key] == null ? null : cents(p[key]), lang)}
              </Text>
            </View>
          ))}
        </View>
        <OfficialLinks
          {...{ theme, lang }}
          items={[[i.taxLink, 'https://www.sv.fin.be.ch/de/start/themen/steuern-berechnen/quellensteuer.html'], links[1]]}
        />
      </CollapsibleSection>

      <Text style={[styles.disclaimer, { color: theme.muted }]}>{i.taxDisclaimer}</Text>
    </View>
  );

  if (embedded) return content;
  return <GlassCard theme={theme}>{content}</GlassCard>;
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  body: { fontSize: 13, lineHeight: 19 },
  disclaimer: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  linkRow: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  linkText: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600' },
  table: { borderRadius: RADIUS.md, paddingHorizontal: 12 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, gap: 8 },
  tableLabel: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '500' },
  tableVal: { flexShrink: 0, fontSize: 13, fontWeight: '600' },
});
