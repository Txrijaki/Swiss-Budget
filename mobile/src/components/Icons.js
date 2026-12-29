import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { categoryColor } from '../charts-logic.mjs';

const CATEGORY_ICON_MAP = {
  housing: 'home',
  food: 'food',
  restaurants: 'restaurants',
  transport: 'transport',
  health: 'health',
  insurance: 'insurance',
  communication: 'communication',
  leisure: 'leisure',
  sport: 'sport',
  clothing: 'clothing',
  education: 'education',
  subscriptions: 'subscriptions',
  'personal-care': 'care',
  gifts: 'gifts',
  taxes: 'taxes',
  other: 'other',
  // Budget row IDs
  rent: 'home',
  phone: 'communication',
  serafe: 'subscriptions',
  liability: 'insurance',
  household: 'insurance',
  coffee: 'restaurants',
  hygiene: 'care',
  clothes: 'clothing',
  medical: 'health',
};

export function categoryIconName(categoryId = '') {
  if (typeof categoryId === 'string' && categoryId.startsWith('income-')) {
    return 'income';
  }
  const key = String(categoryId ?? '').replace(/^sys-/, '');
  return CATEGORY_ICON_MAP[key] ?? 'other';
}

function renderPaths(name, color) {
  switch (name) {
    // 26 icons mirrored from js/modules/icons.mjs
    case 'income':
      return <Path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" />;
    case 'theme':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 3v18a9 9 0 0 0 0-18z" fill={color} stroke="none" />
        </>
      );
    case 'plus':
      return <Path d="M12 5v14M5 12h14" />;
    case 'menu':
      return <Path d="M4 6h16M4 12h16M4 18h16" />;
    case 'home':
      return (
        <>
          <Path d="m3 10 9-7 9 7v10H3z" />
          <Path d="M9 20v-6h6v6" />
        </>
      );
    case 'budget':
      return (
        <>
          <Rect x="3" y="4" width="18" height="16" rx="3" />
          <Path d="M3 9h18M7 14h4m-4 3h7" />
        </>
      );
    case 'expenses':
      return <Path d="M4 5h16M4 10h16M4 15h16M4 20h16" />;
    case 'history':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 7v5l3 2" />
        </>
      );
    case 'goals':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Circle cx="12" cy="12" r="5" />
          <Circle cx="12" cy="12" r="1.2" fill={color} stroke="none" />
        </>
      );
    case 'settings':
      return (
        <>
          <Circle cx="12" cy="12" r="3" />
          <Path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2" />
          <Circle cx="12" cy="12" r="7" />
        </>
      );
    case 'more':
      return (
        <>
          <Circle cx="5" cy="12" r="1.5" fill={color} stroke="none" />
          <Circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
          <Circle cx="19" cy="12" r="1.5" fill={color} stroke="none" />
        </>
      );
    case 'food':
      return <Path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3c-3 3-3 8 1 8v10M18 3v8" />;
    case 'restaurants':
      return <Path d="M4 14h16a7 7 0 0 1-14 0M3 19h18M8 3v5m4-5v5m4-5v5" />;
    case 'transport':
      return (
        <>
          <Rect x="4" y="4" width="16" height="14" rx="3" />
          <Path d="M4 12h16M7 18v2m10-2v2M8 15h.01M16 15h.01" />
        </>
      );
    case 'health':
      return <Path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />;
    case 'insurance':
      return (
        <>
          <Path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6z" />
          <Path d="m9 12 2 2 4-4" />
        </>
      );
    case 'communication':
      return (
        <>
          <Rect x="6" y="2" width="12" height="20" rx="3" />
          <Path d="M10 18h4" />
        </>
      );
    case 'leisure':
      return <Path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />;
    case 'sport':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
        </>
      );
    case 'clothing':
      return <Path d="m8 3 4 2 4-2 5 4-3 4-2-1v11H8V10l-2 1-3-4z" />;
    case 'education':
      return <Path d="M3 5c4-2 7-1 9 1 2-2 5-3 9-1v14c-4-2-7-1-9 1-2-2-5-3-9-1zM12 6v14" />;
    case 'subscriptions':
      return (
        <>
          <Rect x="3" y="5" width="18" height="14" rx="2" />
          <Path d="M3 10h18M7 15h4" />
        </>
      );
    case 'care':
      return <Path d="M12 3c-2 4-6 7-6 11a6 6 0 0 0 12 0c0-4-4-7-6-11z" />;
    case 'gifts':
      return (
        <>
          <Rect x="4" y="10" width="16" height="11" rx="1" />
          <Path d="M3 7h18v3H3zM12 7v14M12 7C5 7 7 2 10 4c1 1 2 3 2 3zm0 0c7 0 5-5 2-3-1 1-2 3-2 3z" />
        </>
      );
    case 'taxes':
      return <Path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3" />;
    // Utility UI icons
    case 'chevron-right':
      return <Path d="m9 6 6 6-6 6" />;
    case 'chevron-left':
      return <Path d="m15 6-6 6 6 6" />;
    case 'chevron-down':
      return <Path d="m6 9 6 6 6-6" />;
    case 'chevron-up':
      return <Path d="m6 15 6-6 6 6" />;
    case 'check':
      return <Path d="m5 12 5 5 9-10" />;
    case 'close':
      return <Path d="m6 6 12 12M18 6 6 18" />;
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="7" />
          <Path d="m20 20-4.2-4.2" />
        </>
      );
    case 'sliders':
      return (
        <>
          <Line x1="4" y1="6" x2="20" y2="6" />
          <Line x1="4" y1="12" x2="20" y2="12" />
          <Line x1="4" y1="18" x2="20" y2="18" />
          <Circle cx="9" cy="6" r="2" fill="none" />
          <Circle cx="15" cy="12" r="2" fill="none" />
          <Circle cx="10" cy="18" r="2" fill="none" />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x="3" y="5" width="18" height="16" rx="3" />
          <Path d="M3 10h18M8 3v4m8-4v4" />
        </>
      );
    case 'edit':
      return <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />;
    case 'trash':
      return <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6m4-6v6" />;
    case 'external':
      return <Path d="M14 4h6v6M10 14 20 4M18 13v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />;
    case 'info':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 11v5m0-8h.01" />
        </>
      );
    case 'lock':
      return (
        <>
          <Rect x="5" y="11" width="14" height="10" rx="2" />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
      );
    case 'user':
      return (
        <>
          <Circle cx="12" cy="8" r="4" />
          <Path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
        </>
      );
    case 'sun':
      return (
        <>
          <Circle cx="12" cy="12" r="4" />
          <Path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
        </>
      );
    case 'moon':
      return <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />;
    case 'alert':
      return (
        <>
          <Path d="m12 3 9 16H3z" />
          <Path d="M12 9v4m0 3h.01" />
        </>
      );
    case 'refresh':
      return <Path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.5M20 3v5.5h-5.5" />;
    case 'undo':
      return (
        <>
          <Path d="M9 14 4 9l5-5" />
          <Path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </>
      );
    case 'sparkles':
      return <Path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" />;
    case 'vibrate':
      return (
        <>
          <Rect x="8" y="4" width="8" height="16" rx="2" />
          <Path d="M4 8v8M20 8v8M2 10v4M22 10v4" />
        </>
      );
    case 'arrow-up':
      return <Path d="M12 19V5m-6 6 6-6 6 6" />;
    case 'arrow-down':
      return <Path d="M12 5v14m6-6-6 6-6-6" />;
    case 'share':
      return (
        <>
          <Path d="M12 3v12m-4-8 4-4 4 4" />
          <Path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </>
      );
    case 'download':
      return (
        <>
          <Path d="M12 4v12m-4-4 4 4 4-4" />
          <Path d="M5 18v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1" />
        </>
      );
    case 'upload':
      return (
        <>
          <Path d="M12 16V4m-4 4 4-4 4 4" />
          <Path d="M5 18v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1" />
        </>
      );
    case 'shield':
      return (
        <>
          <Path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6z" />
          <Path d="M12 8v4m0 3h.01" />
        </>
      );
    case 'globe':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M3 12h18" />
          <Path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18z" />
        </>
      );
    case 'other':
    default:
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M8 12h.01M12 12h.01M16 12h.01" />
        </>
      );
  }
}

export function AppIcon({ name = 'other', size = 20, color = '#13243b', strokeWidth = 1.9 }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {renderPaths(name, color)}
    </Svg>
  );
}

export function CategoryBadge({ categoryId, theme, size = 36, iconName, color: customColor }) {
  const name = iconName ?? categoryIconName(categoryId);
  const tint = customColor ?? categoryColor(categoryId);
  const bg = tint + (theme?.mode === 'dark' ? '2e' : '1c');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: tint + (theme?.mode === 'dark' ? '44' : '24'),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon name={name} size={Math.round(size * 0.52)} color={theme?.mode === 'dark' ? '#eef5fd' : tint} strokeWidth={2} />
    </View>
  );
}
