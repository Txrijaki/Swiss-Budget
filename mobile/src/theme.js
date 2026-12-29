import { resolveGlassQuality } from './settings.mjs';

// Swiss Clarity design tokens — calm elevated native cards, frosted chrome reserved for floating UI.
export const PALETTES = {
  light: {
    mode: 'light',
    bg: '#f4f6fa',
    bgStart: '#f4f6fa',
    bgMid: '#f4f6fa',
    bgEnd: '#eef2f7',
    bgGlow: '#dde8f7',
    panel: '#ffffff',
    surfaceElevated: '#ffffff',
    cardBorder: 'rgba(15, 30, 50, 0.07)',
    glass: 'rgba(255, 255, 255, 0.88)',
    glassFace: 'rgba(255, 255, 255, 0.94)',
    glassDepth: 'rgba(244, 246, 250, 0.92)',
    glassRim: 'rgba(255, 255, 255, 0.95)',
    glassBorder: 'rgba(15, 30, 50, 0.09)',
    dockBg: 'rgba(255, 255, 255, 0.86)',
    dockThumb: 'rgba(230, 238, 249, 0.95)',
    heroStart: '#0f2340',
    heroMid: '#183763',
    heroEnd: '#214b80',
    heroText: '#ffffff',
    heroMuted: 'rgba(220, 234, 252, 0.85)',
    heroGlass: 'rgba(255, 255, 255, 0.12)',
    heroBorder: 'rgba(255, 255, 255, 0.18)',
    ink: '#0f1d30',
    muted: '#5c6f86',
    line: 'rgba(15, 30, 50, 0.08)',
    lineStrong: 'rgba(15, 30, 50, 0.18)',
    accent: '#1d56a3',
    accentBright: '#3b7dd4',
    accentSoft: 'rgba(29, 86, 163, 0.10)',
    onAccent: '#ffffff',
    soft: '#edf1f7',
    positive: '#0f6e52',
    positiveSoft: 'rgba(15, 110, 82, 0.10)',
    danger: '#b42f3a',
    dangerSoft: 'rgba(180, 47, 58, 0.10)',
    amber: '#8a580c',
    amberSoft: 'rgba(138, 88, 12, 0.10)',
    blurTint: 'light',
    shadowColor: '#0e223d',
    backdropOverlay: 'rgba(10, 20, 36, 0.42)',
    toastBg: '#122136',
    toastInk: '#f7faff',
  },
  dark: {
    mode: 'dark',
    bg: '#0a0f18',
    bgStart: '#0a0f18',
    bgMid: '#0a0f18',
    bgEnd: '#0e1522',
    bgGlow: '#172842',
    panel: '#141d2b',
    surfaceElevated: '#1a2536',
    cardBorder: 'rgba(160, 195, 235, 0.11)',
    glass: 'rgba(20, 29, 43, 0.90)',
    glassFace: 'rgba(26, 37, 54, 0.92)',
    glassDepth: 'rgba(16, 24, 36, 0.92)',
    glassRim: 'rgba(180, 212, 248, 0.14)',
    glassBorder: 'rgba(160, 195, 235, 0.14)',
    dockBg: 'rgba(20, 29, 43, 0.88)',
    dockThumb: 'rgba(46, 68, 99, 0.72)',
    heroStart: '#122745',
    heroMid: '#1a355c',
    heroEnd: '#224472',
    heroText: '#f7fbff',
    heroMuted: 'rgba(202, 222, 248, 0.84)',
    heroGlass: 'rgba(255, 255, 255, 0.10)',
    heroBorder: 'rgba(180, 212, 248, 0.22)',
    ink: '#f1f5fb',
    muted: '#93a5bc',
    line: 'rgba(160, 195, 235, 0.12)',
    lineStrong: 'rgba(160, 195, 235, 0.24)',
    accent: '#8cbef8',
    accentBright: '#5897e6',
    accentSoft: 'rgba(140, 190, 248, 0.14)',
    onAccent: '#0a0f18',
    soft: '#1c283a',
    positive: '#6cdbae',
    positiveSoft: 'rgba(108, 219, 174, 0.13)',
    danger: '#ff949d',
    dangerSoft: 'rgba(255, 148, 157, 0.13)',
    amber: '#ffcb7d',
    amberSoft: 'rgba(255, 203, 125, 0.13)',
    blurTint: 'dark',
    shadowColor: '#000000',
    backdropOverlay: 'rgba(2, 6, 14, 0.68)',
    toastBg: '#e8f0fa',
    toastInk: '#0f1d30',
  },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  card: 20,
  sheet: 28,
  pill: 999,
};

export const TOUCH_MIN = 44;
export const DOCK_HEIGHT = 64;
export const DOCK_BOTTOM_PAD = 112;
export const FAB_BOTTOM_PAD = 164;

export const TYPOGRAPHY = {
  kicker: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  screenTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.35 },
  sectionTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  bodyStrong: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  micro: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
  heroAmount: { fontSize: 36, fontWeight: '700', letterSpacing: -0.9 },
};

export const TABULAR = {
  fontVariant: ['tabular-nums'],
};

export const SPRING = {
  snappy: { tension: 220, friction: 26, useNativeDriver: true },
  sheet: { tension: 190, friction: 26, useNativeDriver: true },
  pop: { tension: 270, friction: 16, useNativeDriver: true },
};

export function buildTheme({
  mode = 'light',
  glass = 'auto',
  reduceTransparency = false,
  reduceMotion = false,
} = {}) {
  const palette = PALETTES[mode === 'dark' ? 'dark' : 'light'];
  // System Reduce Transparency overrides frosted floating chrome automatically.
  const effectiveGlass = reduceTransparency ? 'lite' : glass;
  const glassQuality = resolveGlassQuality(effectiveGlass, reduceTransparency);
  return {
    ...palette,
    glassQuality,
    liteGlass: Boolean(reduceTransparency || glassQuality.lite),
    reduceTransparency: Boolean(reduceTransparency),
    reduceMotion: Boolean(reduceMotion),
    ...(reduceTransparency || glassQuality.lite
      ? {
          glass: palette.panel,
          glassFace: palette.panel,
          glassDepth: palette.panel,
          dockBg: palette.panel,
        }
      : {}),
  };
}
