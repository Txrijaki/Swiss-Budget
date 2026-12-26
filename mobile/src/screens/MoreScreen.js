import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { tr } from '../i18n';
import { RADIUS } from '../theme';

const LINKS = [
  ['history', 'history'],
  ['goals', 'goals'],
  ['settings', 'settings'],
];

export function MoreScreen({ theme, lang, onNavigate }) {
  const w = tr(lang);

  return (
    <View style={styles.stack}>
      <Text style={[styles.heading, { color: theme.ink }]}>{w.tabs.more}</Text>

      <GlassCard theme={theme}>
        {LINKS.map(([route, labelKey], index) => {
          const isLast = index === LINKS.length - 1;
          return (
            <Pressable
              key={route}
              accessibilityRole="button"
              onPress={() => onNavigate(route)}
              style={[
                styles.row,
                !isLast && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: theme.line,
                },
              ]}
            >
              <Text style={[styles.rowLabel, { color: theme.ink }]}>
                {w.tabs[labelKey]}
              </Text>
              <Text style={[styles.chevron, { color: theme.muted }]}>›</Text>
            </Pressable>
          );
        })}
      </GlassCard>

      <Text style={[styles.disclaimer, { color: theme.muted }]}>
        {w.disclaimer}
      </Text>
    </View>
  );
}

export function MoreSubscreenHeader({ theme, lang, title, onBack }) {
  const m = tr(lang).moreHub;
  return (
    <View style={styles.subHeader}>
      <Pressable
        accessibilityRole="button"
        onPress={onBack}
        style={[styles.backBtn, { backgroundColor: theme.soft }]}
      >
        <Text style={[styles.backText, { color: theme.accent }]}>
          {m.backToMore}
        </Text>
      </Pressable>
      <Text style={[styles.subTitle, { color: theme.ink }]} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

export function MoreSubscreenPlaceholder({ theme, lang, title, onBack }) {
  const m = tr(lang).moreHub;
  return (
    <View style={styles.stack}>
      <MoreSubscreenHeader
        theme={theme}
        lang={lang}
        title={title}
        onBack={onBack}
      />
      <GlassCard theme={theme}>
        <Text style={[styles.placeholderText, { color: theme.muted }]}>
          {m.scheduled48a6}
        </Text>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  heading: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  chevron: { fontSize: 20, fontWeight: '600', lineHeight: 22 },
  disclaimer: { fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  backBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
  },
  backText: { fontSize: 13, fontWeight: '700' },
  subTitle: { flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  placeholderText: { fontSize: 14, lineHeight: 20 },
});
