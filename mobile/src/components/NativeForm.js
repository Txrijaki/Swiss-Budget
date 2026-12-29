import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';
import { BottomSheet, PillButton } from './DesignSystem';

export function Action({ theme, label, onPress, disabled, selected, danger, icon, compact, style }) {
  return (
    <PillButton
      theme={theme}
      label={label}
      icon={icon}
      compact={compact}
      onPress={onPress}
      disabled={disabled}
      selected={selected}
      variant={danger ? 'danger' : selected ? 'primary' : 'secondary'}
      style={style}
    />
  );
}

export function Field({ theme, label, numeric = false, error, style, ...input }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: theme.muted }]}>{label}</Text> : null}
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[
          styles.input,
          numeric || input.keyboardType === 'decimal-pad' || input.keyboardType === 'number-pad' ? TABULAR : null,
          {
            color: theme.ink,
            backgroundColor: theme.soft,
            borderColor: error ? theme.danger : focused ? theme.accent : 'transparent',
          },
          style,
        ]}
      />
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

export function Choices({ theme, label, options, value, onChange, disabled }) {
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: theme.muted }]}>{label}</Text> : null}
      <View style={styles.choices}>
        {[...options].map(([key, title]) => (
          <PillButton
            key={String(key)}
            theme={theme}
            compact
            disabled={disabled}
            label={title}
            selected={key === value}
            onPress={() => onChange(key)}
          />
        ))}
      </View>
    </View>
  );
}

export function FormModal({ theme, title, subtitle, headerAction, onClose, footer, children }) {
  return (
    <BottomSheet
      visible
      theme={theme}
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      onClose={onClose}
      footer={footer}
    >
      {children}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 5 },
  label: { fontSize: 12, fontWeight: '500', paddingHorizontal: 2 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: {
    minHeight: TOUCH_MIN,
    borderWidth: 1.5,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  error: { fontSize: 12, fontWeight: '500' },
});
