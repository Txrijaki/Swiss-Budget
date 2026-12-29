import { resolveGlassQuality } from './settings.mjs';

// Alpine Glass 3.0 design tokens (evolved from Arctic Glass arctic.css / premium.css).
export const PALETTES = {
  light: {
    mode: 'light',
    bg: '#f2f7fc',
    bgStart: '#eef5fc',
    bgMid: '#f6f9fd',
    bgEnd: '#e6f0fb',
    bgGlow: '#cde2fa',
    panel: '#ffffff',
    surfaceElevated: '#ffffff',
    glass: 'rgba(255, 255, 255, 0.78)',
    glassFace: 'rgba(255, 255, 255, 0.88)',
    glassDepth: 'rgba(235, 244, 254, 0.78)',
    glassRim: 'rgba(255, 255, 255, 0.96)',
    glassBorder: 'rgba(205, 223, 243, 0.75)',
    dockBg: 'rgba(255, 255, 255, 0.82)',
    dockThumb: 'rgba(255, 255, 255, 0.98)',
    heroStart: '#102442',
    heroMid: '#1c3d6e',
    heroEnd: '#28568f',
    heroText: '#f7fbff',
    heroMuted: '#c5daf6',
    heroGlass: 'rgba(255, 255, 255, 0.14)',
    heroBorder: 'rgba(189, 216, 244, 0.32)',
    ink: '#13243b',
    muted: '#4d6580',
    line: '#d4e2f1',
    lineStrong: '#b9cde3',
    accent: '#1f5494',
    accentBright: '#4784d4',
    accentSoft: 'rgba(31, 84, 148, 0.11)',
    onAccent: '#ffffff',
    soft: '#e6f0fb',
    positive: '#126b50',
    positiveSoft: 'rgba(18, 107, 80, 0.12)',
    danger: '#a6343d',
    dangerSoft: 'rgba(166, 52, 61, 0.11)',
    amber: '#82540d',
    amberSoft: 'rgba(130, 84, 13, 0.12)',
    blurTint: 'light',
    shadowColor: '#1b3556',
    backdropOverlay: 'rgba(13, 25, 42, 0.45)',
    toastBg: '#13243b',
    toastInk: '#f7fbff',
  },
  dark: {
    mode: 'dark',
    bg: '#0c1522',
    bgStart: '#0b1421',
    bgMid: '#101d2f',
    bgEnd: '#15263d',
    bgGlow: '#1f3b61',
    panel: '#152336',
    surfaceElevated: '#1b2d45',
    glass: 'rgba(24, 39, 60, 0.78)',
    glassFace: 'rgba(34, 54, 80, 0.80)',
    glassDepth: 'rgba(18, 31, 48, 0.84)',
    glassRim: 'rgba(170, 208, 246, 0.22)',
    glassBorder: 'rgba(104, 140, 178, 0.28)',
    dockBg: 'rgba(18, 30, 47, 0.84)',
    dockThumb: 'rgba(46, 72, 105, 0.92)',
    heroStart: '#142a4a',
    heroMid: '#1e3c68',
    heroEnd: '#274d80',
    heroText: '#f6faff',
    heroMuted: '#bfd6f5',
    heroGlass: 'rgba(255, 255, 255, 0.11)',
    heroBorder: 'rgba(160, 202, 245, 0.28)',
    ink: '#f0f6fd',
    muted: '#9eb4ce',
    line: '#293e58',
    lineStrong: '#3b5675',
    accent: '#9fc8f5',
    accentBright: '#5c96e0',
    accentSoft: 'rgba(159, 200, 245, 0.15)',
    onAccent: '#0c1522',
    soft: '#1e314a',
    positive: '#7de0be',
    positiveSoft: 'rgba(125, 224, 190, 0.14)',
    danger: '#ff9ea5',
    dangerSoft: 'rgba(255, 158, 165, 0.14)',
    amber: '#ffd08a',
    amberSoft: 'rgba(255, 208, 138, 0.14)',
    blurTint: 'dark',
    shadowColor: '#000000',
    backdropOverlay: 'rgba(3, 8, 16, 0.68)',
    toastBg: '#e9f2fc',
    toastInk: '#101d2f',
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
  card: 22,
  sheet: 28,
  pill: 999,
};

export const TOUCH_MIN = 44;

export const TYPOGRAPHY = {
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase' },
  screenTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.35 },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  bodyStrong: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  micro: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
  heroAmount: { fontSize: 34, fontWeight: '800', letterSpacing: -0.9 },
};

export const TABULAR = {
  fontVariant: ['tabular-nums'],
};

export const SPRING = {
  snappy: { tension: 210, friction: 24, useNativeDriver: true },
  sheet: { tension: 180, friction: 26, useNativeDriver: true },
  pop: { tension: 260, friction: 16, useNativeDriver: true },
};

export function buildTheme({
  mode = 'light',
  glass = 'auto',
  reduceTransparency = false,
  reduceMotion = false,
} = {}) {
  const palette = PALETTES[mode === 'dark' ? 'dark' : 'light'];
  const glassQuality = resolveGlassQuality(glass, reduceTransparency);
  return {
    ...palette,
    glassQuality,
    liteGlass: glassQuality.lite,
    reduceTransparency: Boolean(reduceTransparency),
    reduceMotion: Boolean(reduceMotion),
    ...(glassQuality.lite
      ? {
          glass: palette.panel,
          glassFace: palette.panel,
          glassDepth: palette.panel,
          dockBg: palette.panel,
        }
      : {}),
  };
}
