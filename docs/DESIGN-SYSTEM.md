# Swiss Budget Native · Design System (Alpine Glass 3.0)

**Module:** 4.8B — Premium Product Experience
**Philosophy:** Revolut information architecture & progressive disclosure × Apple Wallet tactile physics & haptics. Distinctive Swiss Budget identity, offline-first, Expo Go SDK 58 compatible (zero WebView, zero Reanimated/Gesture Handler dependency).

---

## 1. Visual Tokens (`mobile/src/theme.js`)

Resolved via `buildTheme({ mode, glass, reduceTransparency, reduceMotion })`.

### Surface & Semantic Palette

| Token | Light | Dark | Usage |
|---|---|---|---|
| `bgStart` / `bgMid` / `bgEnd` | `#eef5fc` / `#f6f9fd` / `#e6f0fb` | `#0b1421` / `#101d2f` / `#15263d` | `AlpineBackdrop` full-screen gradient |
| `bgGlow` | `#cde2fa` | `#1f3b61` | Ambient top glow |
| `panel` / `surfaceElevated` | `#ffffff` / `#ffffff` | `#152336` / `#1b2d45` | Opaque fallback (`liteGlass`), active thumbs, inputs |
| `glass` / `glassFace` / `glassDepth` | `rgba(255,255,255,0.78–0.88)` → `rgba(235,244,254,0.78)` | `rgba(24–34,39–54,60–80,0.78–0.84)` → `rgba(18,31,48,0.84)` | Multi-layer `GlassCard` surfaces |
| `glassRim` / `glassBorder` | `rgba(255,255,255,0.96)` / `rgba(205,223,243,0.75)` | `rgba(170,208,246,0.22)` / `rgba(104,140,178,0.28)` | Hairline specular rim and card stroke |
| `heroStart` / `heroMid` / `heroEnd` | `#102442` / `#1c3d6e` / `#28568f` | `#142a4a` / `#1e3c68` / `#274d80` | `HeroBalanceCard` midnight-alpine gradient |
| `ink` / `muted` | `#13243b` / `#4d6580` | `#f0f6fd` / `#9eb4ce` | Primary & secondary text (WCAG AA contrast) |
| `accent` / `accentBright` | `#1f5494` / `#4784d4` | `#9fc8f5` / `#5c96e0` | Primary actions, active tabs, chart highlights |
| `positive` / `danger` / `amber` | `#126b50` / `#a6343d` / `#82540d` | `#7de0be` / `#ff9ea5` / `#ffd08a` | Income/savings/paid, over-budget/delete, incomplete/warning |

Soft tints (`accentSoft`, `positiveSoft`, `dangerSoft`, `amberSoft`) back badges, chips, and status banners.

### Spacing, Radii & Touch Targets

- **Spacing (`SPACING`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `xxl: 24` pt.
- **Radii (`RADIUS`):** `xs: 8`, `sm: 12`, `md: 16`, `card: 22`, `sheet: 28`, `pill: 999`.
- **Minimum Touch Target (`TOUCH_MIN`):** `44×44 pt` (enforced via `minHeight`/`width` or `hitSlop`).

### Typography (`TYPOGRAPHY` & `TABULAR`)

- `kicker`: 11pt, 700, uppercase, +0.7 tracking.
- `screenTitle`: 26pt, 800, −0.6 tracking.
- `title`: 20pt, 700, −0.35 tracking.
- `sectionTitle`: 16pt, 700, −0.2 tracking.
- `body` / `bodyStrong`: 15pt (400/600).
- `caption`: 13pt (500).
- `micro`: 11pt (600).
- `heroAmount`: 34pt, 800, −0.9 tracking.
- **Tabular Numbers:** `TABULAR = { fontVariant: ['tabular-nums'] }` is mandatory on every CHF amount, percentage, date, month count, and KPI metric.

---

## 2. Glass Quality & Accessibility

`resolveGlassQuality(glass, reduceTransparency)` in `mobile/src/settings.mjs`:

| Mode | Blur | Sheen | Reduce Transparency Override |
|---|---|---|---|
| `full` | `intensity: 48` (Android scaled ×0.6) | Full gradient + specular rim | Always full blur |
| `auto` (default) | `intensity: 32` | Standard gradient + rim | Switches to `lite` automatically when iOS Reduce Transparency is enabled |
| `lite` | Disabled | Opaque `panel` fallback | Flat solid high-contrast surfaces |

All animations check `theme.reduceMotion` (synced via `AccessibilityInfo.isReduceMotionEnabled()` + `reduceMotionChanged`) and fall back to instant state updates when enabled.

---

## 3. Native Vector Icons (`mobile/src/components/Icons.js`)

Built with `react-native-svg` (no WebView):
- All 26 icons from `js/modules/icons.mjs`: `income`, `theme`, `plus`, `menu`, `home`, `budget`, `expenses`, `history`, `goals`, `settings`, `more`, `food`, `restaurants`, `transport`, `health`, `insurance`, `communication`, `leisure`, `sport`, `clothing`, `education`, `subscriptions`, `care`, `gifts`, `taxes`, `other`.
- 23 utility icons: `chevron-right/left/down/up`, `check`, `close`, `search`, `sliders`, `calendar`, `edit`, `trash`, `external`, `info`, `lock`, `user`, `sun`, `moon`, `alert`, `refresh`, `sparkles`, `vibrate`, `arrow-up`, `arrow-down`.
- `<CategoryBadge categoryId theme size />`: tinted squircle tile mapped deterministically via `categoryIconName()` and `categoryColor()`.

---

## 4. Interactive Native SVG Charts (`mobile/src/components/Charts.js`)

Pure geometry helpers live in `mobile/src/charts-logic.mjs`:
- `CategoryDonutChart`: Interactive ring with center readout; tapping a slice highlights it and updates center CHF/% label; tapping center drills down to filtered `Ausgaben`.
- `SavingsLineChart`: Area + polyline chart with vertical gradient fill, dashed gridlines, null-gap handling, `3M/6M/1J` `SegmentedControl`, and 36pt tap targets displaying formatted month + CHF tooltips.
- `CashflowBarChart`: Semantic bar chart comparing `Netto`, `Ausgaben`, and `Übrig`.
- `HistoryBarChart`: 12-month bar chart supporting positive/negative baseline and tap-to-inspect tooltips with notes.

---

## 5. Core Reusable Primitives (`mobile/src/components/DesignSystem.js` & `DatePickerSheet.js`)

- `AlpineBackdrop` — ambient gradient screen canvas.
- `GlassCard` — layered blur + gradient sheen + luminous rim card.
- `PressableScale` — spring scale press state (`0.97`).
- `PillButton` — `primary`, `secondary`, `tinted`, `surface`, `ghost`, `danger` variants.
- `SegmentedControl` — measured spring-sliding pill thumb (`useNativeDriver: true`), supports `inverted` mode on `HeroBalanceCard`.
- `CollapsibleSection` — progressive disclosure accordion with `LayoutAnimation` (guarded by `reduceMotion`).
- `BottomSheet` — rounded 28pt sheet with fade backdrop, drag-handle swipe-down dismiss, `KeyboardAvoidingView`, scrollable body, sticky footer, and safe-area padding.
- `PaymentCheckButton` — 44×44 hit target circular checkbox with `SPRING.pop` scale animation and emerald check fill.
- `AnimatedBalance` — subtle vertical glide + fade on mode/value changes.
- `ProgressBar` — accessible bar turning red above 100%.
- `MonthPickerSheet` & `DatePickerSheet` — UTC-safe year/month grid and Monday-first Swiss calendar grid with `Heute`/`Gestern` quick chips and `YYYY-MM-DD` toggle.
- `EmptyState` & `LoadingState` — consistent zero-data and skeleton pulse states.

---

## 6. Motion & Gesture Conventions

Spring presets (`SPRING` in `theme.js`, all `useNativeDriver: true`):
- `snappy`: `{ tension: 210, friction: 24 }` — tab slider, segmented thumb, balance glide, swipe snap.
- `sheet`: `{ tension: 180, friction: 26 }` — bottom-sheet enter.
- `pop`: `{ tension: 260, friction: 16 }` — payment checkmark burst.

Swipe pager rules (`mobile/src/gesture-logic.mjs`):
- Edge guard: `28pt` from left/right screen edges (preserves OS Back gestures).
- Horizontal intent: `|dx| > 12` and `|dx| > |dy| * 1.45`.
- Rubber-band damping at ends: `0.28×`.
- Commit threshold: `0.22 * width` or `|vx| > 0.45`.
- Disabled during onboarding, `Mehr` subroutes, open modals, or when `nativeUi.swipe === false`.
- Scroll offsets are preserved per `${profileId}:${tabId}`.

---

## 7. Centralized Haptic Feedback (`mobile/src/haptics.js` & `haptics-logic.mjs`)

All haptic calls go through the `haptics` singleton backed by `expo-haptics`. Includes a `45ms` deduplication throttle (bypassed for critical notifications), silent `.catch()` fallback on unsupported devices, and user toggle `nativeUi.haptics` (default: `true`).

| Interaction | Method | `expo-haptics` Type |
|---|---|---|
| Tab/segment/chip/date/canton selection | `haptics.selection()` | `selectionAsync()` |
| Accordion toggle, sheet snap-back, hold press-in | `haptics.impactLight()` | `impactAsync(Light)` |
| Swipe tab switch commit, FAB tap | `haptics.impactMedium()` | `impactAsync(Medium)` |
| Operation created/saved, payment confirmed, top-up | `haptics.success()` | `notificationAsync(Success)` |
| Savings goal reaches 100% | `haptics.goalComplete()` | `Success` + delayed `Light` (120ms) |
| HoldConfirmation (1000ms) completed | `haptics.holdComplete()` | `notificationAsync(Warning)` |
| HoldConfirmation opened, duplicate category, last profile guard | `haptics.warning()` | `notificationAsync(Warning)` |
| Validation failure, JSON import error, link/storage failure | `haptics.error()` | `notificationAsync(Error)` |

No haptics fire during scrolling, rendering, or background refreshes.
