import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cents } from '../core';
import { haptics } from '../haptics';
import { GlassCard } from '../components/GlassCard';
import { ListRow } from '../components/DesignSystem';
import { AppIcon, CategoryBadge } from '../components/Icons';
import { formatChf, tr } from '../i18n';
import { RADIUS, TABULAR, TOUCH_MIN, TYPOGRAPHY } from '../theme';

export const MoreScreen = memo(function MoreScreen({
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
      subtitle: `${lang.toUpperCase()} · ${themeMode === 'dark' ? w.dark : themeMode === 'system' ? 'System' : w.light} · ${
        profile?.payroll?.enabled ? 'Payroll' : (ru ? 'Базовая модель' : 'Basismodell')
      }`,
      icon: 'settings',
      color: '#5b67ca',
    },
  ];

  const initial = (profile?.name || 'S').trim().slice(0, 1).toUpperCase();

  return (
    <View style={styles.stack}>
      <Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle, { color: theme.ink, paddingHorizontal: 2 }]}>
        {w.tabs.more}
      </Text>

      {profile ? (
        <GlassCard theme={theme} padded={false}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptics.selection();
              onOpenProfileSwitcher?.();
            }}
            style={({ pressed }) => [styles.profileRow, pressed && { backgroundColor: theme.soft }]}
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
              <Text style={[styles.switchText, { color: theme.accent }]} numberOfLines={1}>
                {ru ? 'Сменить' : 'Wechseln'}
              </Text>
              <AppIcon name="chevron-right" size={14} color={theme.accent} />
            </View>
          </Pressable>
        </GlassCard>
      ) : null}

      <GlassCard theme={theme} padded={false}>
        {links.map((item, index) => (
          <ListRow
            key={item.route}
            theme={theme}
            hasIcon
            left={<CategoryBadge iconName={item.icon} color={item.color} theme={theme} size={36} />}
            title={item.title}
            subtitle={item.subtitle}
            onPress={() => onNavigate(item.route)}
            showDivider={index < links.length - 1}
          />
        ))}
      </GlassCard>

      <Text style={[styles.disclaimer, { color: theme.muted }]}>
        {w.disclaimer}
      </Text>
    </View>
  );
});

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
        style={[styles.backBtn, { backgroundColor: theme.panel, borderColor: theme.cardBorder ?? theme.line }]}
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
  stack: { gap: 14 },
  flex1: { flex: 1, minWidth: 0 },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  avatarText: { fontSize: 18, fontWeight: '700' },
  profileName: { fontSize: 16, fontWeight: '600' },
  profileSub: { fontSize: 12.5, marginTop: 1 },
  switchPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  switchText: { fontSize: 12.5, fontWeight: '600' },
  disclaimer: { fontSize: 12, lineHeight: 17, paddingHorizontal: 6 },
  subHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  backBtn: {
    minHeight: TOUCH_MIN,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: { fontSize: 14, fontWeight: '600' },
  subTitle: { flex: 1, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  placeholderText: { fontSize: 14, lineHeight: 20 },
});
