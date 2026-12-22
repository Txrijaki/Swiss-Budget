import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { safeNum } from '../core';
import { GlassCard } from '../components/GlassCard';
import { tr } from '../i18n';
import { RADIUS, TABULAR } from '../theme';

export function SettingsScreen({
  theme,
  lang,
  themeMode,
  profiles,
  activeProfile,
  busy,
  onSelectProfile,
  onCreateProfile,
  onUpdateGross,
  onToggleLang,
  onToggleTheme,
  onImportBackup,
}) {
  const w = tr(lang);
  const [grossInput, setGrossInput] = useState(String(activeProfile.gross));
  const [newName, setNewName] = useState('');
  const [newGross, setNewGross] = useState('5000');
  const [backupJson, setBackupJson] = useState('');
  const [status, setStatus] = useState({ ok: false, text: '' });

  useEffect(() => {
    setGrossInput(String(activeProfile.gross));
  }, [activeProfile.id, activeProfile.gross]);

  async function handleUpdateGross() {
    const value = safeNum(grossInput.replace(',', '.'));
    await onUpdateGross(value);
  }

  async function handleCreateProfile() {
    const name = newName.trim();
    if (!name) return;
    await onCreateProfile(name, safeNum(newGross.replace(',', '.')));
    setNewName('');
  }

  async function handleImport() {
    try {
      const parsed = JSON.parse(backupJson);
      await onImportBackup(parsed);
      setBackupJson('');
      setStatus({ ok: true, text: w.importOk });
    } catch {
      setStatus({ ok: false, text: w.importErr });
    }
  }

  return (
    <View style={styles.stack}>
      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>{w.profiles}</Text>
        <View style={styles.profileList}>
          {profiles.map((p) => {
            const active = p.id === activeProfile.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => onSelectProfile(p.id)}
                style={[
                  styles.profileChip,
                  {
                    backgroundColor: active ? theme.accent : theme.soft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.profileChipText,
                    { color: active ? theme.onAccent : theme.ink },
                  ]}
                >
                  {p.name}
                  {active ? ` · ${w.active}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.muted }]}>
          {w.monthlyGross} ({activeProfile.name})
        </Text>
        <View style={styles.row}>
          <TextInput
            value={grossInput}
            onChangeText={setGrossInput}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              styles.flex1,
              TABULAR,
              {
                color: theme.ink,
                backgroundColor: theme.panel,
                borderColor: theme.line,
              },
            ]}
          />
          <Pressable
            disabled={busy}
            onPress={handleUpdateGross}
            style={[styles.btn, { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.btnText, { color: theme.onAccent }]}>
              {w.updateSalary}
            </Text>
          </Pressable>
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>{w.newProfile}</Text>
        <Text style={[styles.label, { color: theme.muted }]}>
          {w.profileName}
        </Text>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="Anna / WG"
          placeholderTextColor={theme.muted}
          style={[
            styles.input,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />
        <Text style={[styles.label, { color: theme.muted }]}>
          {w.monthlyGross}
        </Text>
        <TextInput
          value={newGross}
          onChangeText={setNewGross}
          keyboardType="decimal-pad"
          style={[
            styles.input,
            TABULAR,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />
        <Pressable
          disabled={busy || !newName.trim()}
          onPress={handleCreateProfile}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: theme.accent,
              opacity: busy || !newName.trim() ? 0.5 : 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: theme.onAccent }]}>
            {w.createProfile}
          </Text>
        </Pressable>
      </GlassCard>

      <GlassCard theme={theme}>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: theme.ink }]}>{w.language}</Text>
          <Pressable
            onPress={onToggleLang}
            style={[styles.btn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.btnText, { color: theme.ink }]}>
              {lang === 'de' ? 'DE → RU' : 'RU → DE'}
            </Text>
          </Pressable>
        </View>
        <View style={[styles.rowBetween, styles.mt10]}>
          <Text style={[styles.title, { color: theme.ink }]}>{w.theme}</Text>
          <Pressable
            onPress={onToggleTheme}
            style={[styles.btn, { backgroundColor: theme.soft }]}
          >
            <Text style={[styles.btnText, { color: theme.ink }]}>
              {themeMode === 'dark' ? w.dark : w.light}
            </Text>
          </Pressable>
        </View>
      </GlassCard>

      <GlassCard theme={theme}>
        <Text style={[styles.title, { color: theme.ink }]}>
          {w.backupImport}
        </Text>
        <TextInput
          value={backupJson}
          onChangeText={setBackupJson}
          placeholder={w.backupPlaceholder}
          placeholderTextColor={theme.muted}
          multiline
          numberOfLines={4}
          style={[
            styles.input,
            styles.multiline,
            {
              color: theme.ink,
              backgroundColor: theme.panel,
              borderColor: theme.line,
            },
          ]}
        />
        {status.text ? (
          <Text
            style={[
              styles.statusText,
              { color: status.ok ? theme.positive : theme.danger },
            ]}
          >
            {status.text}
          </Text>
        ) : null}
        <Pressable
          disabled={busy || !backupJson.trim()}
          onPress={handleImport}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: theme.accent,
              opacity: busy || !backupJson.trim() ? 0.5 : 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: theme.onAccent }]}>
            {w.importNow}
          </Text>
        </Pressable>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  profileList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  profileChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  profileChipText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mt10: { marginTop: 10 },
  flex1: { flex: 1 },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '700' },
  statusText: { fontSize: 12, marginTop: 6, fontWeight: '600' },
});
