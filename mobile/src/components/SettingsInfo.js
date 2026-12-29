import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { calculatePayroll, cents } from '../core';
import { haptics } from '../haptics';
import { GlassCard } from './GlassCard';
import { CollapsibleSection, SegmentedControl } from './DesignSystem';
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
          style={[styles.linkRow, { backgroundColor: theme.panel, borderColor: theme.line }]}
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

export function SettingsInfo({ theme, lang, profile }) {
  const ru = lang === 'ru';
  const i = I18N[lang];
  const p = calculatePayroll(profile);

  return (
    <GlassCard theme={theme}>
      <View style={styles.gap}>
        <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, { color: theme.ink }]}>
          {ru ? 'Справка' : 'Information'}
        </Text>

        <CollapsibleSection theme={theme} title={ru ? 'Методика расчётов' : 'Berechnungsmethode'} icon="info">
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
          <View style={[styles.table, { backgroundColor: theme.panel, borderColor: theme.line }]}>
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
      </View>
    </GlassCard>
  );
}

export function AppearanceSettings({
  theme,
  lang,
  appearance,
  glass,
  swipe,
  hapticsEnabled = true,
  save,
  busy,
}) {
  const ru = lang === 'ru';
  const w = tr(lang);
  const i = I18N[lang];

  return (
    <View style={styles.gap}>
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{w.theme}</Text>
        <SegmentedControl
          theme={theme}
          compact
          disabled={busy}
          value={appearance}
          options={[['light', w.light], ['dark', w.dark], ['system', ru ? 'Системная' : 'System']]}
          onChange={(v) => save('appearance', v)}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.muted }]}>{ru ? 'Качество стекла' : 'Glass-Qualität'}</Text>
        <SegmentedControl
          theme={theme}
          compact
          disabled={busy}
          value={glass}
          options={[['auto', ru ? 'Авто' : 'Auto'], ['full', ru ? 'Полное' : 'Full'], ['lite', ru ? 'Лёгкое' : 'Lite']]}
          onChange={(v) => save('glass', v)}
        />
      </View>

      <View style={[styles.switchRow, { backgroundColor: theme.soft }]}>
        <View style={styles.switchLeft}>
          <AppIcon name="chevron-right" size={17} color={theme.accent} />
          <Text style={[styles.switchLabel, { color: theme.ink }]}>{i.swipePreference}</Text>
        </View>
        <Switch
          accessibilityLabel={i.swipePreference}
          value={Boolean(swipe)}
          disabled={busy}
          onValueChange={(val) => {
            haptics.selection();
            save('swipe', val);
          }}
          trackColor={{ false: theme.line, true: theme.accentBright }}
          thumbColor={theme.surfaceElevated ?? theme.panel}
        />
      </View>

      <View style={[styles.switchRow, { backgroundColor: theme.soft }]}>
        <View style={styles.switchLeft}>
          <AppIcon name="vibrate" size={17} color={theme.accent} />
          <Text style={[styles.switchLabel, { color: theme.ink }]}>
            {ru ? 'Тактильный отклик' : 'Haptisches Feedback'}
          </Text>
        </View>
        <Switch
          accessibilityLabel={ru ? 'Тактильный отклик' : 'Haptisches Feedback'}
          value={Boolean(hapticsEnabled)}
          disabled={busy}
          onValueChange={(val) => save('haptics', val)}
          trackColor={{ false: theme.line, true: theme.accentBright }}
          thumbColor={theme.surfaceElevated ?? theme.panel}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 19 },
  linkRow: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  linkText: { flex: 1, fontSize: 13, fontWeight: '700' },
  table: { borderRadius: RADIUS.md, borderWidth: 1, paddingHorizontal: 12 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9 },
  tableLabel: { fontSize: 13, fontWeight: '500' },
  tableVal: { fontSize: 13, fontWeight: '700' },
  switchRow: {
    minHeight: TOUCH_MIN + 4,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchLabel: { flex: 1, fontSize: 14, fontWeight: '600' },
});
