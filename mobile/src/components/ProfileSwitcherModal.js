import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../haptics';
import { tr } from '../i18n';
import { RADIUS, TOUCH_MIN } from '../theme';
import { BottomSheet, PillButton } from './DesignSystem';
import { AppIcon } from './Icons';

export function ProfileSwitcherModal({
  visible,
  theme,
  lang,
  profiles,
  activeProfileId,
  busy,
  onSelect,
  onCreateNew,
  onClose,
}) {
  const w = tr(lang);
  const pf = w.profile;

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={w.profiles}
      onClose={onClose}
      closeLabel={w.close}
      footer={
        <PillButton
          theme={theme}
          variant="primary"
          icon="plus"
          label={w.newProfile.replace(/^\+\s*/, '')}
          disabled={busy}
          onPress={() => {
            onClose();
            onCreateNew();
          }}
          style={{ flex: 1 }}
        />
      }
    >
      <View style={styles.list}>
        {profiles.map((profile) => {
          const active = profile.id === activeProfileId;
          const initial = (profile.name || 'S').trim().slice(0, 1).toUpperCase();
          const modelLabel = pf[profile.model] ?? profile.model;
          return (
            <Pressable
              key={profile.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: Boolean(busy) }}
              disabled={busy}
              onPress={() => {
                haptics.selection();
                onClose();
                if (!active) onSelect(profile.id);
              }}
              style={[
                styles.row,
                {
                  backgroundColor: active ? theme.accentSoft : theme.soft,
                  borderColor: active ? theme.accent : 'transparent',
                  opacity: busy ? 0.6 : 1,
                },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: active ? theme.accent : theme.panel }]}>
                <Text style={[styles.avatarText, { color: active ? theme.onAccent : theme.accent }]}>
                  {initial}
                </Text>
              </View>
              <View style={styles.info}>
                <Text style={[styles.rowText, { color: theme.ink }]} numberOfLines={1}>
                  {profile.name}
                </Text>
                <Text style={[styles.subText, { color: theme.muted }]} numberOfLines={1}>
                  {profile.canton} · {modelLabel}{profile.payroll?.enabled ? ' · Payroll' : ''}
                </Text>
              </View>
              {active ? (
                <View style={[styles.checkPill, { backgroundColor: theme.accent }]}>
                  <AppIcon name="check" size={14} color={theme.onAccent} strokeWidth={2.6} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    minHeight: Math.max(TOUCH_MIN, 58),
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800' },
  info: { flex: 1 },
  rowText: { fontSize: 15, fontWeight: '700' },
  subText: { fontSize: 12, marginTop: 1 },
  checkPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
