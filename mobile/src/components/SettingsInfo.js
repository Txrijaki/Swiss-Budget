import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { calculatePayroll, cents } from '../core';
import { haptics } from '../haptics';
import { GlassCard } from './GlassCard';
import { CollapsibleSection } from './DesignSystem';
import { AppIcon } from './Icons';
import { formatChf, tr } from '../i18n';
import { I18N } from '../../../js/modules/i18n.mjs';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

const links = [
  ['AHV / IV / EO · ALV', 'https://www.ahv-iv.ch/p/2.01.d'],
  ['BSV · BVG / NBU', 'https://www.bsv.admin.ch/de/beitraege-im-ueberblick'],
  ['ESTV · Quellensteuer', 'https://www.estv.admin.ch/de/quellensteuertarife-import-in-lohnbuchhaltungssysteme'],
];

function OfficialLinks({ theme, lang, items }) {
  const [error, setError] = useState('');
  const info = tr(lang).info;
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
              setError(info.linkError);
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
  const info = tr(lang).info;
  const i = I18N[lang] ?? I18N.de;
  return (
    <CollapsibleSection
      theme={theme}
      title={info.sourcesTitle}
      icon="info"
    >
      <OfficialLinks
        {...{ theme, lang }}
        items={[...links, ['ESTV · ' + info.ordinaryTaxes, 'https://swisstaxcalculator.estv.admin.ch/']]}
      />
      <Text style={[styles.body, { color: theme.muted }]}>{i.taxDisclaimer}</Text>
      <Text style={[styles.body, { color: theme.muted }]}>
        {info.manualTaxNote}
      </Text>
    </CollapsibleSection>
  );
}

export function SettingsInfo({ theme, lang, profile, embedded = false }) {
  const w = tr(lang);
  const info = w.info;
  const i = I18N[lang] ?? I18N.de;
  const p = calculatePayroll(profile);

  const content = (
    <View style={styles.gap}>
      {!embedded ? (
        <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
          {info.title}
        </Text>
      ) : null}

      <CollapsibleSection theme={theme} title={info.methodTitle} icon="info" defaultExpanded={embedded}>
        <Text style={[styles.body, { color: theme.ink }]}>
          {info.methodBody}
        </Text>
      </CollapsibleSection>

      <CollapsibleSection theme={theme} title={info.ratesTitle} icon="external">
        <Text style={[styles.body, { color: theme.ink }]}>
          {info.ratesBody}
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
            ahvIveo: w.payroll.ahvIveo,
            alv: w.payroll.alv,
            tax: i.taxDeduction,
            nbu: w.payroll.nbu,
            bvg: w.payroll.bvg,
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

      <CollapsibleSection theme={theme} title={info.privacyTitle} icon="shield">
        <Text style={[styles.body, { color: theme.ink }]}>{info.privacyBody}</Text>
      </CollapsibleSection>

      <Text style={[styles.disclaimer, { color: theme.muted }]}>{i.taxDisclaimer}</Text>
      <Text style={[styles.versionLine, TABULAR, { color: theme.muted }]}>
        {info.appVersionLabel}: 0.1.0
      </Text>
    </View>
  );

  if (embedded) return content;
  return <GlassCard theme={theme}>{content}</GlassCard>;
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  body: { fontSize: 13, lineHeight: 19 },
  disclaimer: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  versionLine: { fontSize: 11.5, fontWeight: '500', textAlign: 'center', marginTop: 2 },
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
