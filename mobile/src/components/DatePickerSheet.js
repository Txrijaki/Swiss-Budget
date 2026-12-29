import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { validDate, validMonth, zurichDate } from '../core';
import {
  formatMonthLong,
  formatMonthNameOnly,
  monthCalendarDays,
  shiftDate,
  shiftMonth,
  weekdayLabels,
} from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { RADIUS, TABULAR, TOUCH_MIN } from '../theme';
import { BottomSheet, PillButton } from './DesignSystem';
import { AppIcon } from './Icons';

export function MonthPickerSheet({
  visible,
  theme,
  lang,
  value,
  maxMonth,
  allowClear = false,
  title,
  onSelect,
  onClear,
  onClose,
}) {
  const ru = lang === 'ru';
  const current = zurichDate().slice(0, 7);
  const initialYear = validMonth(value) ? Number(value.slice(0, 4)) : Number(current.slice(0, 4));
  const [year, setYear] = useState(initialYear);

  useEffect(() => {
    if (visible) {
      setYear(validMonth(value) ? Number(value.slice(0, 4)) : Number(current.slice(0, 4)));
    }
  }, [visible, value, current]);

  const maxYear = maxMonth && validMonth(maxMonth) ? Number(maxMonth.slice(0, 4)) : 2099;

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={title ?? (ru ? 'Выбрать месяц' : 'Monat wählen')}
      subtitle={validMonth(value) ? formatMonthLong(value, lang) : undefined}
      onClose={onClose}
      closeLabel={ru ? 'Закрыть' : 'Schliessen'}
      footer={
        <>
          {allowClear && onClear ? (
            <PillButton
              theme={theme}
              variant="ghost"
              label={ru ? 'Очистить' : 'Leeren'}
              onPress={() => { onClear(); onClose(); }}
              style={{ flex: 1 }}
            />
          ) : null}
          {(!maxMonth || current <= maxMonth) ? (
            <PillButton
              theme={theme}
              variant="tinted"
              label={ru ? 'Текущий месяц' : 'Aktueller Monat'}
              onPress={() => {
                haptics.selection();
                onSelect(current);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.yearRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ru ? 'Предыдущий год' : 'Vorheriges Jahr'}
          onPress={() => { haptics.selection(); setYear((y) => Math.max(1970, y - 1)); }}
          style={[styles.stepBtn, { backgroundColor: theme.soft }]}
        >
          <AppIcon name="chevron-left" size={20} color={theme.accent} />
        </Pressable>
        <Text style={[styles.yearLabel, TABULAR, { color: theme.ink }]}>{year}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ru ? 'Следующий год' : 'Nächstes Jahr'}
          disabled={year >= maxYear}
          onPress={() => { haptics.selection(); setYear((y) => Math.min(maxYear, y + 1)); }}
          style={[styles.stepBtn, { backgroundColor: theme.soft, opacity: year >= maxYear ? 0.4 : 1 }]}
        >
          <AppIcon name="chevron-right" size={20} color={theme.accent} />
        </Pressable>
      </View>

      <View style={styles.monthGrid}>
        {Array.from({ length: 12 }).map((_, idx) => {
          const m = `${year}-${String(idx + 1).padStart(2, '0')}`;
          const active = m === value;
          const disabled = Boolean(maxMonth && m > maxMonth);
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled }}
              disabled={disabled}
              onPress={() => {
                haptics.selection();
                onSelect(m);
                onClose();
              }}
              style={[
                styles.monthCell,
                {
                  backgroundColor: active ? theme.accent : theme.soft,
                  borderColor: m === current && !active ? theme.accent : 'transparent',
                  borderWidth: m === current && !active ? 1.5 : 0,
                  opacity: disabled ? 0.35 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.monthCellText,
                  { color: active ? theme.onAccent : theme.ink },
                ]}
              >
                {formatMonthNameOnly(idx, lang)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

export function DatePickerSheet({
  visible,
  theme,
  lang,
  value,
  title,
  isAllowed,
  onSelect,
  onClose,
}) {
  const ru = lang === 'ru';
  const today = zurichDate();
  const yesterday = shiftDate(today, -1);
  const initialMonth = validDate(value) ? value.slice(0, 7) : today.slice(0, 7);
  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState(value ?? today);

  useEffect(() => {
    if (visible) {
      setViewMonth(validDate(value) ? value.slice(0, 7) : today.slice(0, 7));
      setManualText(value ?? today);
      setManualOpen(false);
    }
  }, [visible, value, today]);

  const days = monthCalendarDays(viewMonth);
  const checkAllowed = (d) => (isAllowed ? Boolean(isAllowed(d)) : true);
  const canPickManual = validDate(manualText) && checkAllowed(manualText);

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={title ?? (ru ? 'Выбрать дату' : 'Datum wählen')}
      subtitle={validDate(value) ? value : undefined}
      onClose={onClose}
      closeLabel={ru ? 'Закрыть' : 'Schliessen'}
      footer={
        <>
          <PillButton
            theme={theme}
            variant="ghost"
            compact
            icon="edit"
            label={manualOpen ? (ru ? 'Календарь' : 'Kalender') : 'YYYY-MM-DD'}
            onPress={() => setManualOpen((v) => !v)}
          />
          {manualOpen ? (
            <PillButton
              theme={theme}
              variant="primary"
              compact
              disabled={!canPickManual}
              label={ru ? 'Применить' : 'Übernehmen'}
              onPress={() => {
                haptics.selection();
                onSelect(manualText);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.quickRow}>
        {[
          [ru ? 'Сегодня' : 'Heute', today],
          [ru ? 'Вчера' : 'Gestern', yesterday],
        ].map(([label, d]) => {
          const allowed = checkAllowed(d);
          const active = value === d;
          return (
            <PillButton
              key={d}
              theme={theme}
              compact
              variant={active ? 'primary' : 'tinted'}
              disabled={!allowed}
              label={label}
              onPress={() => {
                haptics.selection();
                onSelect(d);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          );
        })}
      </View>

      {manualOpen ? (
        <View style={styles.manualBox}>
          <TextInput
            value={manualText}
            onChangeText={setManualText}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.muted}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            style={[
              styles.manualInput,
              TABULAR,
              { color: theme.ink, borderColor: canPickManual ? theme.accent : theme.line, backgroundColor: theme.panel },
            ]}
          />
        </View>
      ) : (
        <>
          <View style={styles.yearRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ru ? 'Предыдущий месяц' : 'Vorheriger Monat'}
              onPress={() => { haptics.selection(); setViewMonth((m) => shiftMonth(m, -1)); }}
              style={[styles.stepBtn, { backgroundColor: theme.soft }]}
            >
              <AppIcon name="chevron-left" size={20} color={theme.accent} />
            </Pressable>
            <Text style={[styles.yearLabel, { color: theme.ink }]}>
              {formatMonthLong(viewMonth, lang)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ru ? 'Следующий месяц' : 'Nächster Monat'}
              onPress={() => { haptics.selection(); setViewMonth((m) => shiftMonth(m, 1)); }}
              style={[styles.stepBtn, { backgroundColor: theme.soft }]}
            >
              <AppIcon name="chevron-right" size={20} color={theme.accent} />
            </Pressable>
          </View>

          <View style={styles.weekHeader}>
            {weekdayLabels(lang).map((wd) => (
              <Text key={wd} style={[styles.weekCell, { color: theme.muted }]}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.dayGrid}>
            {days.map((dateStr, idx) => {
              if (!dateStr) return <View key={`empty-${idx}`} style={styles.dayCell} />;
              const dayNum = Number(dateStr.slice(8, 10));
              const active = dateStr === value;
              const isToday = dateStr === today;
              const allowed = checkAllowed(dateStr);
              return (
                <Pressable
                  key={dateStr}
                  accessibilityRole="button"
                  accessibilityLabel={dateStr}
                  accessibilityState={{ selected: active, disabled: !allowed }}
                  disabled={!allowed}
                  onPress={() => {
                    haptics.selection();
                    onSelect(dateStr);
                    onClose();
                  }}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: active ? theme.accent : isToday ? theme.accentSoft : 'transparent',
                      opacity: allowed ? 1 : 0.28,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      TABULAR,
                      {
                        color: active ? theme.onAccent : isToday ? theme.accent : theme.ink,
                        fontWeight: active || isToday ? '700' : '500',
                      },
                    ]}
                  >
                    {dayNum}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepBtn: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  yearLabel: { fontSize: 17, fontWeight: '700' },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthCell: {
    width: '31%',
    flexGrow: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthCellText: { fontSize: 14, fontWeight: '700' },
  quickRow: { flexDirection: 'row', gap: 8 },
  weekHeader: { flexDirection: 'row' },
  weekCell: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', paddingVertical: 4 },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayText: { fontSize: 14 },
  manualBox: { paddingVertical: 8 },
  manualInput: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 17,
    fontWeight: '600',
  },
});
