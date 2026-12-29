import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export function Action({ theme, label, onPress, disabled, selected, danger, style }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }}
      onPress={onPress} disabled={disabled}
      style={[styles.action, { backgroundColor: selected ? theme.accent : theme.soft, opacity: disabled ? 0.55 : 1 }, style]}>
      <Text style={{ color: selected ? theme.onAccent : danger ? theme.danger : theme.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ theme, label, ...input }) {
  return (
    <View style={styles.field}>
      <Text style={{ color: theme.muted }}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} placeholderTextColor={theme.muted}
        style={[styles.input, { color: theme.ink, borderColor: theme.line }]} />
    </View>
  );
}

export function Choices({ theme, label, options, value, onChange, disabled }) {
  return (
    <View style={styles.field}>
      <Text style={{ color: theme.muted }}>{label}</Text>
      <View style={styles.choices}>
        {[...options].map(([key, title]) => (
          <Action key={key} {...{theme, disabled}} label={title} selected={key === value} onPress={() => onChange(key)} />
        ))}
      </View>
    </View>
  );
}

export function FormModal({ theme, title, onClose, footer, children }) {
  return (
    <Modal visible transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.panel }]}>
          <Text accessibilityRole="header" style={{ color: theme.ink, fontSize: 19, fontWeight: '700' }}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fields}>{children}</ScrollView>
          <View style={styles.choices}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 44, borderRadius: 12, padding: 10, justifyContent: 'center', alignItems: 'center' },
  field: { gap: 5 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 16 },
  overlay: { flex: 1, paddingHorizontal: 18, paddingVertical: 30, justifyContent: 'center', backgroundColor: '#0006' },
  sheet: { borderRadius: 18, padding: 16, maxHeight: '96%', gap: 10 },
  fields: { gap: 12, paddingBottom: 8 },
});
