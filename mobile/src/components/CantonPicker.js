import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CANTONS } from '../core';
import { haptics } from '../haptics';
import { tr } from '../i18n';
import { RADIUS, TOUCH_MIN } from '../theme';
import { cantonDisplayName, matchesCantonQuery } from '../i18n/cantons.mjs';
import { BottomSheet } from './DesignSystem';
import { AppIcon } from './Icons';

export function CantonPicker({ theme, lang, value, onChange, label }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const w = tr(lang);

  const entries = useMemo(() => {
    const codes = Array.isArray(CANTONS) ? CANTONS : Object.keys(CANTONS ?? {});
    return codes
      .filter((code) => matchesCantonQuery(code, query))
      .map((code) => [code, cantonDisplayName(code, lang)]);
  }, [query, lang]);

  const currentCode = value || 'BE';
  const currentName = cantonDisplayName(currentCode, lang);
  const currentLabel = currentName ? `${currentCode} · ${currentName}` : currentCode;

  return (
    <View>
      {label ? <Text style={[styles.label, { color: theme.muted }]}>{label}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? w.profile.selectCanton}: ${currentLabel}`}
        onPress={() => {
          haptics.selection();
          setQuery('');
          setOpen(true);
        }}
        style={[
          styles.trigger,
          { backgroundColor: theme.panel, borderColor: theme.line },
        ]}
      >
        <Text style={[styles.triggerText, { color: theme.ink }]} numberOfLines={1}>
          {currentLabel}
        </Text>
        <AppIcon name="chevron-down" size={16} color={theme.muted} />
      </Pressable>

      <BottomSheet
        visible={open}
        theme={theme}
        title={w.profile.selectCanton}
        onClose={() => setOpen(false)}
        closeLabel={w.close}
      >
        <View style={[styles.searchBox, { backgroundColor: theme.panel, borderColor: theme.line }]}>
          <AppIcon name="search" size={16} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={w.common.searchCanton}
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.ink }]}
            autoCorrect={false}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={w.a11y.clearSearch}
              hitSlop={8}
              onPress={() => setQuery('')}
            >
              <AppIcon name="close" size={16} color={theme.muted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.list}>
          {entries.map(([code, name]) => {
            const active = code === currentCode;
            return (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  haptics.selection();
                  onChange(code);
                  setOpen(false);
                }}
                style={[
                  styles.option,
                  { backgroundColor: active ? theme.accent : theme.soft },
                ]}
              >
                <Text style={[styles.code, { color: active ? theme.onAccent : theme.accent }]}>
                  {code}
                </Text>
                <Text style={[styles.name, { color: active ? theme.onAccent : theme.ink }]} numberOfLines={1}>
                  {name}
                </Text>
                {active ? <AppIcon name="check" size={18} color={theme.onAccent} strokeWidth={2.5} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', marginTop: 4, marginBottom: 4 },
  trigger: {
    minHeight: TOUCH_MIN,
    borderWidth: 1.5,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  triggerText: { flex: 1, fontSize: 15, fontWeight: '600' },
  searchBox: {
    minHeight: TOUCH_MIN,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15 },
  list: { gap: 6 },
  option: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  code: { width: 28, fontSize: 14, fontWeight: '700' },
  name: { flex: 1, fontSize: 14, fontWeight: '600' },
});
