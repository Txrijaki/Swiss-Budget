import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cents } from '../core';
import { haptics } from '../haptics';
import { GlassCard } from '../components/GlassCard';
import { PressableScale } from '../components/DesignSystem';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

export function MoreScreen({
  theme,
  lang,
  profile,
  history = [],
  themeMode,
  onOpenProfileSwitcher,
  onNavigate,
}) {
  const w = tr(lang);
  const pf = w.profile;
  const ru = lang === 'ru';

  const profileHistory = profile
    ? history.filter((row) => row.profileId === profile.id)
    : [];
  const totalSaved = profileHistory.reduce((sum, row) => sum + cents(row.actual ?? 0), 0);
  const goalPct =
    profile?.goal?.target > 0
      ? Math.min(100, Math.round((100 * profile.goal.saved) / profile.goal.target))
      : null;

  const links = [
    {
      route: 'history',
      title: w.tabs.history,
      subtitle: profileHistory.length
        ? `${formatChf(totalSaved, lang)} · ${profileHistory.length} ${ru ? 'мес.' : 'Mt.'}`
        : ru ? 'Фактические накопления и снимки' : 'Ersparnisse & Monatssnapshots',
      icon: 'history',
      color: '#2d68b8',
    },
    {
      route: 'goals',
      title: w.tabs.goals,
      subtitle: profile?.goal?.name
        ? `${profile.goal.name}${goalPct != null ? ` · ${goalPct}%` : ''}`
        : ru ? 'Цели и прогноз срока' : 'Sparziel & ETA',
      icon: 'goals',
      color: '#126b50',
    },
    {
      route: 'settings',
      title: w.tabs.settings,
      subtitle: `${lang.toUpperCase()} · ${themeMode === 'dark' ? w.dark : w.light} · ${
        profile?.payroll?.enabled ? 'Payroll ✓' : (ru ? 'Базовая модель' : 'Basismodell')
      }`,
      icon: 'settings',
      color: '#5b67ca',
    },
  ];

  const initial = (profile?.name || 'S').trim().slice(0, 1).toUpperCase();

  return (
    <View style={styles.stack}>
      <Text style={[TYPOGRAPHY.screenTitle, { color: theme.ink, paddingHorizontal: 2 }]}>
        {w.tabs.more}
      </Text>

      {profile ? (
        <GlassCard theme={theme}>
          <PressableScale
            theme={theme}
            haptic="selection"
            onPress={onOpenProfileSwitcher}
            style={styles.profileRow}
          >
            <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
              <Text style={[styles.avatarText, { color: theme.onAccent }]}>{initial}</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.profileName, { color: theme.ink }]} numberOfLines={1}>
                {profile.name}
              </Text>
              <Text style={[styles.profileSub, { color: theme.muted }]} numberOfLines={1}>
                {profile.canton} · {pf[profile.model] ?? profile.model}
              </Text>
            </View>
            <View style={[styles.switchPill, { backgroundColor: theme.soft }]}>
              <Text style={[styles.switchText, { color: theme.accent }]}>
                {ru ? 'Сменить' : 'Wechseln'}
              </Text>
            </View>
          </PressableScale>
        </GlassCard>
      ) : null}

      <GlassCard theme={theme} contentStyle={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        {links.map((item, index) => {
          const isLast = index === links.length - 1;
          return (
            <PressableScale
              key={item.route}
              theme={theme}
              haptic="selection"
              onPress={() => onNavigate(item.route)}
              style={[
                styles.row,
                !isLast && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: theme.line,
                },
              ]}
            >
              <CategoryBadge iconName={item.icon} color={item.color} theme={theme} size={40} />
              <View style={styles.flex1}>
                <Text style={[styles.rowLabel, { color: theme.ink }]}>{item.title}</Text>
                <Text style={[styles.rowSub, TABULAR, { color: theme.muted }]} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
              <AppIcon name="chevron-right" size={18} color={theme.muted} />
            </PressableScale>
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
  const label = m.backToMore.replace(/^←\s*/, '');
  return (
    <View style={styles.subHeader}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptics.selection();
          onBack?.();
        }}
        style={[styles.backBtn, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
      >
        <AppIcon name="chevron-left" size={18} color={theme.accent} />
        <Text style={[styles.backText, { color: theme.accent }]}>{label}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={[styles.subTitle, { color: theme.ink }]} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

export function MoreSubscreenPlaceholder({ theme, lang, title, onBack }) {
  const m = tr(lang).moreHub;
  return (
    <View style={styles.stack}>
      <MoreSubscreenHeader theme={theme} lang={lang} title={title} onBack={onBack} />
      <GlassCard theme={theme}>
        <Text style={[styles.placeholderText, { color: theme.muted }]}>{m.scheduled48a6}</Text>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex1: { flex: 1 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 19, fontWeight: '800' },
  profileName: { fontSize: 16, fontWeight: '700' },
  profileSub: { fontSize: 12, marginTop: 2 },
  switchPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.pill },
  switchText: { fontSize: 12, fontWeight: '700' },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rowLabel: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2 },
  disclaimer: { fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  backBtn: {
    minHeight: TOUCH_MIN,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: { fontSize: 14, fontWeight: '700' },
  subTitle: { flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  placeholderText: { fontSize: 14, lineHeight: 20 },
});
