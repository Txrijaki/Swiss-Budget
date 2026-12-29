import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgGradient,
  Path,
  Polyline,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  buildBarSeries,
  buildDonutSegments,
  buildSavingsLinePoints,
} from '../charts-logic.mjs';
import { formatMonthShort } from '../date-picker-logic.mjs';
import { haptics } from '../haptics';
import { formatChf } from '../i18n';
import { RADIUS, TABULAR } from '../theme';
import { AppIcon } from './Icons';

export function CategoryDonutChart({
  ranked = [],
  total = 0,
  theme,
  lang,
  resolveName,
  size = 188,
  onSelectCategory,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2 - 4;
  const center = size / 2;

  const segments = useMemo(
    () => buildDonutSegments(ranked, total, radius),
    [ranked, total, radius],
  );

  const selected = segments.find((s) => s.id === selectedId) ?? null;
  const centerLabel = selected
    ? resolveName?.(selected.id) ?? selected.id
    : lang === 'ru'
      ? 'Всего расходов'
      : 'Ausgaben gesamt';
  const centerValue = selected ? selected.amount : total;
  const centerSub = selected ? `${selected.percent.toFixed(1)}%` : null;

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={theme.soft}
            strokeWidth={strokeWidth}
          />
          <G rotation={-90} origin={`${center}, ${center}`}>
            {segments.map((seg) => {
              const isSelected = seg.id === selectedId;
              const gap = segments.length > 1 ? 1.8 : 0;
              const dash = Math.max(0.5, seg.dashLength - gap);
              return (
                <Circle
                  key={seg.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isSelected ? strokeWidth + 5 : strokeWidth}
                  strokeOpacity={selectedId && !isSelected ? 0.35 : 1}
                  strokeDasharray={`${dash} ${seg.circumference - dash}`}
                  strokeDashoffset={seg.dashOffset}
                  strokeLinecap="butt"
                  onPress={() => {
                    haptics.selection();
                    setSelectedId((prev) => (prev === seg.id ? null : seg.id));
                  }}
                />
              );
            })}
          </G>
        </Svg>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={centerLabel}
          onPress={() => {
            if (selected && onSelectCategory) {
              haptics.selection();
              onSelectCategory(selected.id);
            } else if (selected) {
              setSelectedId(null);
            }
          }}
          style={[styles.donutCenter, { width: size - strokeWidth * 2 - 18 }]}
        >
          <Text style={[styles.donutLabel, { color: theme.muted }]} numberOfLines={1}>
            {centerLabel}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={[styles.donutValue, TABULAR, { color: theme.ink }]}
          >
            {formatChf(centerValue, lang)}
          </Text>
          {centerSub ? (
            <Text style={[styles.donutSub, TABULAR, { color: selected?.color ?? theme.accent }]}>
              {centerSub}{onSelectCategory ? ' →' : ''}
            </Text>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

export function SavingsLineChart({
  cells = [],
  theme,
  lang,
  emptyLabel,
  height = 152,
}) {
  const [width, setWidth] = useState(0);
  const [activeMonth, setActiveMonth] = useState(null);
  const padX = 14;
  const padY = 18;

  const model = useMemo(() => {
    if (!width) return null;
    const numericCells = cells.map((c) => ({
      ...c,
      actual: c.actual === null || c.actual === undefined ? null : Number(c.actual),
    }));
    return buildSavingsLinePoints(numericCells, width, height, padY);
  }, [cells, width, height]);

  const activePoint = model?.points?.find((p) => p.month === activeMonth && p.y !== null) ?? null;
  const firstMonth = cells[0]?.month;
  const lastMonth = cells[cells.length - 1]?.month;
  const lineColor = theme.accentBright ?? theme.accent;

  return (
    <View style={styles.chartContainer} onLayout={(e) => setWidth(Math.max(0, e.nativeEvent.layout.width - 2))}>
      {!model || !model.hasData ? (
        <View style={[styles.emptyChart, { backgroundColor: theme.soft }]}>
          <AppIcon name="history" size={20} color={theme.muted} />
          <Text style={[styles.emptyChartText, { color: theme.muted }]}>{emptyLabel}</Text>
        </View>
      ) : (
        <>
          <View style={styles.axisTopRow}>
            <Text style={[styles.axisText, TABULAR, { color: theme.muted }]}>
              {formatChf(Math.round(model.max * 100), lang)}
            </Text>
            {activePoint ? (
              <View style={[styles.tooltipPill, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.tooltipText, TABULAR, { color: theme.accent }]}>
                  {formatMonthShort(activePoint.month, lang)} · {formatChf(Math.round(activePoint.actual * 100), lang)}
                </Text>
              </View>
            ) : null}
            <Text style={[styles.axisText, TABULAR, { color: theme.muted }]}>
              {formatChf(Math.round(model.min * 100), lang)}
            </Text>
          </View>

          <View style={{ width, height, position: 'relative' }}>
            <Svg width={width} height={height}>
              <Defs>
                <SvgGradient id="savingsFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={lineColor} stopOpacity={theme.mode === 'dark' ? 0.36 : 0.24} />
                  <Stop offset="100%" stopColor={lineColor} stopOpacity="0.01" />
                </SvgGradient>
              </Defs>

              <Line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke={theme.line} strokeDasharray="3 4" strokeWidth={1} />
              <Line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke={theme.line} strokeDasharray="3 4" strokeWidth={1} />
              <Line x1={padX} y1={model.baselineY} x2={width - padX} y2={model.baselineY} stroke={theme.line} strokeWidth={1} />

              {model.areaPaths.map((d, idx) => (
                <Path key={`area-${idx}`} d={d} fill="url(#savingsFill)" />
              ))}

              {model.segments.map((seg, idx) =>
                seg.length >= 2 ? (
                  <Polyline
                    key={`seg-${idx}`}
                    points={seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null,
              )}

              {activePoint ? (
                <Line
                  x1={activePoint.x}
                  y1={padY}
                  x2={activePoint.x}
                  y2={model.baselineY}
                  stroke={lineColor}
                  strokeDasharray="2 3"
                  strokeWidth={1}
                  strokeOpacity={0.6}
                />
              ) : null}

              {model.points
                .filter((p) => p.y !== null)
                .map((pt) => {
                  const isActive = pt.month === activeMonth;
                  return (
                    <Circle
                      key={pt.month}
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 6 : 3.8}
                      fill={isActive ? lineColor : theme.panel}
                      stroke={lineColor}
                      strokeWidth={2.2}
                    />
                  );
                })}
            </Svg>

            {/* Accessible 36-44pt hit targets overlay for effortless tapping */}
            {model.points
              .filter((p) => p.y !== null)
              .map((pt) => (
                <Pressable
                  key={`hit-${pt.month}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatMonthShort(pt.month, lang)} · ${formatChf(Math.round(pt.actual * 100), lang)}`}
                  onPress={() => {
                    haptics.selection();
                    setActiveMonth((prev) => (prev === pt.month ? null : pt.month));
                  }}
                  style={[
                    styles.pointHit,
                    { left: Math.max(0, Math.min(width - 36, pt.x - 18)), top: Math.max(0, pt.y - 18) },
                  ]}
                />
              ))}
          </View>

          <View style={styles.axisBottomRow}>
            <Text style={[styles.axisText, { color: theme.muted }]}>
              {firstMonth ? formatMonthShort(firstMonth, lang) : ''}
            </Text>
            <Text style={[styles.axisText, { color: theme.muted }]}>
              {lastMonth ? formatMonthShort(lastMonth, lang) : ''}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

export function CashflowBarChart({ items = [], theme, lang, height = 148 }) {
  const [width, setWidth] = useState(0);
  const pad = 16;

  const model = useMemo(() => {
    if (!width) return null;
    return buildBarSeries(items, width, height, pad);
  }, [items, width, height]);

  return (
    <View style={styles.chartContainer} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {!model || !items.length ? null : (
        <>
          <Svg width={width} height={height}>
            <Line x1={pad} y1={model.baselineY} x2={width - pad} y2={model.baselineY} stroke={theme.lineStrong} strokeWidth={1} />
            {model.bars.map((bar) => (
              <Rect
                key={bar.key}
                x={bar.x}
                y={bar.y}
                width={bar.width}
                height={Math.max(2, bar.height)}
                rx={Math.min(8, bar.width / 2)}
                fill={bar.color ?? (bar.positive ? theme.accent : theme.danger)}
              />
            ))}
          </Svg>
          <View style={styles.barLabelRow}>
            {model.bars.map((bar) => (
              <View key={`lbl-${bar.key}`} style={styles.barLabelCell}>
                <Text style={[styles.barValue, TABULAR, { color: bar.color ?? theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatChf(bar.value, lang)}
                </Text>
                <Text style={[styles.barTitle, { color: theme.muted }]} numberOfLines={1}>
                  {bar.label}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export function HistoryBarChart({ rows = [], theme, lang, height = 152, emptyLabel }) {
  const [width, setWidth] = useState(0);
  const [selectedKey, setSelectedKey] = useState(null);
  const pad = 12;

  const items = useMemo(
    () =>
      rows.map((row) => ({
        key: row.month,
        label: row.month.slice(5),
        value: Number(row.actual ?? 0),
        note: row.note ?? '',
        color: Number(row.actual ?? 0) >= 0 ? theme.positive : theme.danger,
      })),
    [rows, theme.positive, theme.danger],
  );

  const model = useMemo(() => {
    if (!width) return null;
    return buildBarSeries(items, width, height, pad);
  }, [items, width, height]);

  const active = model?.bars?.find((b) => b.key === selectedKey) ?? null;

  return (
    <View style={styles.chartContainer} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {!items.length ? (
        <View style={[styles.emptyChart, { backgroundColor: theme.soft }]}>
          <AppIcon name="history" size={20} color={theme.muted} />
          <Text style={[styles.emptyChartText, { color: theme.muted }]}>{emptyLabel}</Text>
        </View>
      ) : model ? (
        <>
          {active ? (
            <View style={[styles.tooltipPill, { backgroundColor: theme.accentSoft, alignSelf: 'flex-start' }]}>
              <Text style={[styles.tooltipText, TABULAR, { color: theme.accent }]}>
                {formatMonthShort(active.key, lang)} · {formatChf(Math.round(active.value * 100), lang)}
                {active.note ? ` · ${active.note}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={{ width, height, position: 'relative' }}>
            <Svg width={width} height={height}>
              <Line x1={pad} y1={model.baselineY} x2={width - pad} y2={model.baselineY} stroke={theme.lineStrong} strokeWidth={1} />
              {model.bars.map((bar) => {
                const isSelected = bar.key === selectedKey;
                return (
                  <Rect
                    key={bar.key}
                    x={bar.x}
                    y={bar.y}
                    width={bar.width}
                    height={Math.max(2, bar.height)}
                    rx={Math.min(6, bar.width / 2)}
                    fill={bar.color}
                    fillOpacity={selectedKey && !isSelected ? 0.38 : 1}
                  />
                );
              })}
            </Svg>
            {model.bars.map((bar) => (
              <Pressable
                key={`hit-${bar.key}`}
                accessibilityRole="button"
                accessibilityLabel={`${formatMonthShort(bar.key, lang)} · ${formatChf(Math.round(bar.value * 100), lang)}`}
                onPress={() => {
                  haptics.selection();
                  setSelectedKey((prev) => (prev === bar.key ? null : bar.key));
                }}
                style={{
                  position: 'absolute',
                  left: Math.max(0, bar.x - 4),
                  top: 0,
                  width: Math.max(bar.width + 8, 22),
                  height,
                }}
              />
            ))}
          </View>
          <View style={styles.barLabelRow}>
            {model.bars.map((bar) => (
              <Text
                key={`m-${bar.key}`}
                style={[
                  styles.barTitle,
                  TABULAR,
                  {
                    flex: 1,
                    textAlign: 'center',
                    color: bar.key === selectedKey ? theme.accent : theme.muted,
                    fontWeight: bar.key === selectedKey ? '700' : '500',
                  },
                ]}
              >
                {bar.label}
              </Text>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  donutWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  donutCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  donutLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  donutValue: { fontSize: 16, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  donutSub: { fontSize: 11, fontWeight: '700', marginTop: 1 },
  chartContainer: { width: '100%', gap: 6 },
  emptyChart: {
    height: 110,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  emptyChartText: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  axisTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  axisBottomRow: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontSize: 11, fontWeight: '600' },
  tooltipPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  tooltipText: { fontSize: 11, fontWeight: '700' },
  pointHit: { position: 'absolute', width: 36, height: 36, borderRadius: 18 },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-around', gap: 6 },
  barLabelCell: { flex: 1, alignItems: 'center', gap: 2 },
  barValue: { fontSize: 12, fontWeight: '700' },
  barTitle: { fontSize: 11, fontWeight: '500' },
});
