export const CATEGORY_PALETTE = Object.freeze({
  housing: '#2d68b8',
  food: '#1b998b',
  restaurants: '#d97736',
  transport: '#5b67ca',
  health: '#c94a6a',
  insurance: '#3d8299',
  communication: '#4778c7',
  leisure: '#845ec2',
  sport: '#2a9d6f',
  clothing: '#b45a8b',
  education: '#2b7a9b',
  subscriptions: '#64748b',
  'personal-care': '#c26b91',
  gifts: '#d15a4a',
  taxes: '#9a6b1f',
  other: '#5c728a',
  income: '#17644c',
});

const FALLBACK_COLORS = [
  '#2d68b8',
  '#1b998b',
  '#5b67ca',
  '#c94a6a',
  '#d97736',
  '#845ec2',
  '#2a9d6f',
  '#3d8299',
  '#b45a8b',
  '#9a6b1f',
];

export function categoryColor(id = '') {
  if (typeof id === 'string' && id.startsWith('income-')) {
    return CATEGORY_PALETTE.income;
  }
  const normalized = String(id ?? '').replace(/^sys-/, '');
  if (Object.hasOwn(CATEGORY_PALETTE, normalized)) {
    return CATEGORY_PALETTE[normalized];
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

// Build normalized SVG donut segments using circumference = 100 units (r = 50 / Math.PI).
export function buildDonutSegments(ranked = [], total = 0, radius = 50 / Math.PI) {
  const safeTotal = Number(total);
  if (!Array.isArray(ranked) || !ranked.length || !(safeTotal > 0)) {
    return [];
  }
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = [];
  for (const item of ranked) {
    const amount = Number(item?.amount);
    if (!(amount > 0)) continue;
    const fraction = Math.min(1, amount / safeTotal);
    const length = fraction * circumference;
    segments.push({
      id: item.id,
      amount,
      color: categoryColor(item.id),
      fraction,
      percent: fraction * 100,
      circumference,
      dashLength: length,
      dashOffset: -offset,
      startFraction: offset / circumference,
      endFraction: (offset + length) / circumference,
    });
    offset += length;
  }
  return segments;
}

export function buildSavingsLinePoints(cells = [], width = 300, height = 140, pad = 16) {
  const valid = cells.filter((c) => c && c.actual !== null && Number.isFinite(Number(c.actual)));
  if (!cells.length || !valid.length) {
    return { points: [], segments: [], areaPaths: [], min: 0, max: 0, hasData: false };
  }
  const values = valid.map((c) => Number(c.actual));
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const min = rawMin === rawMax ? rawMin - Math.max(1, Math.abs(rawMin) * 0.1) : rawMin;
  const max = rawMin === rawMax ? rawMax + Math.max(1, Math.abs(rawMax) * 0.1) : rawMax;
  const range = Math.max(1e-6, max - min);
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);

  const points = cells.map((cell, index) => {
    const x = cells.length === 1 ? width / 2 : pad + (innerW * index) / (cells.length - 1);
    if (!cell || cell.actual === null || !Number.isFinite(Number(cell.actual))) {
      return { month: cell?.month ?? '', actual: null, x, y: null, index };
    }
    const val = Number(cell.actual);
    const y = pad + (innerH * (max - val)) / range;
    return { month: cell.month, actual: val, x, y, index };
  });

  // Group contiguous non-null points into polyline runs for clean gap rendering.
  const segments = [];
  let current = [];
  for (const pt of points) {
    if (pt.y !== null) {
      current.push(pt);
    } else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);

  const baselineY = height - pad;
  const areaPaths = segments
    .filter((seg) => seg.length >= 2)
    .map((seg) => {
      const start = seg[0];
      const end = seg[seg.length - 1];
      const line = seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' L ');
      return `M ${start.x.toFixed(2)},${baselineY.toFixed(2)} L ${line} L ${end.x.toFixed(2)},${baselineY.toFixed(2)} Z`;
    });

  return {
    points,
    segments,
    areaPaths,
    min: rawMin,
    max: rawMax,
    hasData: true,
    baselineY,
  };
}

export function buildBarSeries(items = [], width = 300, height = 140, pad = 16) {
  if (!Array.isArray(items) || !items.length) {
    return { bars: [], baselineY: height - pad, min: 0, max: 0, hasData: false };
  }
  const vals = items.map((item) => (Number.isFinite(Number(item?.value)) ? Number(item.value) : 0));
  const rawMin = Math.min(0, ...vals);
  const rawMax = Math.max(0, ...vals);
  const span = rawMax - rawMin || 1;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  const baselineY = pad + (innerH * rawMax) / span;
  const slotW = innerW / items.length;
  const barW = Math.max(4, Math.min(44, slotW * 0.62));

  const bars = items.map((item, index) => {
    const value = Number.isFinite(Number(item?.value)) ? Number(item.value) : 0;
    const x = pad + slotW * index + (slotW - barW) / 2;
    const magnitudeH = (Math.abs(value) / span) * innerH;
    const barH = value === 0 ? 0 : Math.max(3, magnitudeH);
    const y = value >= 0 ? baselineY - barH : baselineY;
    return {
      key: item.key ?? String(index),
      label: item.label ?? '',
      value,
      color: item.color ?? null,
      note: item.note ?? '',
      x,
      y,
      width: barW,
      height: barH,
      positive: value >= 0,
      index,
    };
  });

  return { bars, baselineY, min: rawMin, max: rawMax, hasData: vals.some((v) => v !== 0) };
}
