import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CANTONS } from '../core';
import { tr } from '../i18n';
import { RADIUS } from '../theme';

export function CantonPicker({ theme, lang, value, onChange, label }) {
  const [open, setOpen] = useState(false);
  const w = tr(lang);

  return (
    <View>
      {label ? (
        <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          {
            backgroundColor: theme.panel,
            borderColor: theme.line,
          },
        ]}
      >
        <Text style={[styles.triggerText, { color: theme.ink }]}>
          {value || 'BE'}
        </Text>
        <Text style={{ color: theme.muted }}>▾</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
        >
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.panel, borderColor: theme.line },
            ]}
            onPress={() => {}}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.ink }]}>
                {w.profile.selectCanton}
              </Text>
              <Pressable onPress={() => setOpen(false)}>
                <Text style={[styles.closeText, { color: theme.accent }]}>
                  {w.close}
                </Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.grid}>
              {CANTONS.map((code) => {
                const active = code === value;
                return (
                  <Pressable
                    key={code}
                    onPress={() => {
                      onChange(code);
                      setOpen(false);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.accent : theme.soft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? theme.onAccent : theme.ink },
                      ]}
                    >
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  trigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  triggerText: { fontSize: 14, fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 26, 41, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 16,
    maxHeight: '75%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: '700' },
  closeText: { fontSize: 14, fontWeight: '700' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    width: '22%',
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '700' },
});
