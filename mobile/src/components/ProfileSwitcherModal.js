import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { tr } from '../i18n';
import { RADIUS } from '../theme';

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.panel, borderColor: theme.line },
          ]}
          onPress={() => {}}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.ink }]}>
              {w.profiles}
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={[styles.closeText, { color: theme.accent }]}>
                {w.close}
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {profiles.map((profile) => {
              const active = profile.id === activeProfileId;
              return (
                <Pressable
                  key={profile.id}
                  disabled={busy}
                  onPress={() => {
                    onClose();
                    if (!active) onSelect(profile.id);
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: active ? theme.accent : theme.soft,
                      opacity: busy ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.rowText,
                      { color: active ? theme.onAccent : theme.ink },
                    ]}
                    numberOfLines={1}
                  >
                    {profile.name}
                  </Text>
                  {active ? (
                    <Text
                      style={[styles.activeTag, { color: theme.onAccent }]}
                    >
                      {w.active}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            disabled={busy}
            onPress={() => {
              onClose();
              onCreateNew();
            }}
            style={[
              styles.newBtn,
              {
                backgroundColor: theme.soft,
                borderColor: theme.line,
                opacity: busy ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.newBtnText, { color: theme.accent }]}>
              {w.newProfile}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 26, 41, 0.52)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 16,
    maxHeight: '70%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 16, fontWeight: '700' },
  closeText: { fontSize: 14, fontWeight: '700' },
  list: { gap: 8 },
  row: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowText: { flex: 1, fontSize: 14, fontWeight: '600' },
  activeTag: { fontSize: 12, fontWeight: '700' },
  newBtn: {
    minHeight: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  newBtnText: { fontSize: 13, fontWeight: '700' },
});
