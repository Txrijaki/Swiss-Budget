# Swiss Budget Native · Design System (Swiss Clarity)

**Module:** 4.8B — Premium Product Experience (Refinement)
**Philosophy:** Revolut information architecture & progressive disclosure × Apple Wallet craft, native gestures & tactile feedback. Distinctive Swiss Budget identity, offline-first, Expo Go SDK 58 compatible (no WebView, no Reanimated/Gesture Handler dependency).

---

## 1. Visual Tokens (`mobile/src/theme.js`)

Resolved via `buildTheme({ mode, glass, reduceTransparency, reduceMotion })`.

### Surface & Semantic Palette (Swiss Clarity)

| Token | Light | Dark | Usage |
|---|---|---|---|
| `bg` | `#f4f6fa` | `#0a0f18` | Calm canvas backdrop behind grouped cards |
| `panel` / `surfaceElevated` | `#ffffff` / `#ffffff` | `#141d2b` / `#1a2536` | Elevated native cards (`GlassCard`), inputs, modals |
| `cardBorder` / `line` | `rgba(15,30,50,0.07–0.08)` | `rgba(160,195,235,0.11–0.12)` | Hairline borders and inset dividers |
| `dockBg` / `dockThumb` | `rgba(255,255,255,0.86)` / `rgba(230,238,249,0.95)` | `rgba(20,29,43,0.88)` / `rgba(46,68,99,0.72)` | Floating bottom dock with frosted blur |
| `heroStart` / `heroMid` / `heroEnd` | `#0f2340` / `#183763` / `#214b80` | `#122745` / `#1a355c` / `#224472` | Midnight-alpine hero cards (`Home`, `Payroll`, `Onboarding`) |
| `ink` / `muted` | `#0f1d30` / `#5c6f86` | `#f1f5fb` / `#93a5bc` | Primary and secondary text (WCAG AA contrast) |
| `accent` / `accentBright` | `#1d56a3` / `#3b7dd4` | `#8cbef8` / `#5897e6` | Primary actions, active tabs, selected states |
| `positive` / `danger` / `amber` | `#0f6e52` / `#b42f3a` / `#8a580c` | `#6cdbae` / `#ff949d` / `#ffcb7d` | Income/savings/paid, reversal/delete, incomplete/warning |

Soft semantic tints (`accentSoft`, `positiveSoft`, `dangerSoft`, `amberSoft`) back badges, chips, and inline notices.

### Layout Constants, Spacing, Radii & Touch Targets

- **Spacing (`SPACING`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `xxl: 24` pt.
- **Radii (`RADIUS`):** `xs: 8`, `sm: 12`, `md: 16`, `card: 20`, `sheet: 28`, `pill: 999`.
- **Touch & Chrome Constants:** `TOUCH_MIN = 44` pt, `DOCK_HEIGHT = 64` pt, `DOCK_BOTTOM_PAD = 112` pt, `FAB_BOTTOM_PAD = 164` pt (ensuring zero overlap between scrollable content and floating dock/FAB).

### Typography (`TYPOGRAPHY` & `TABULAR`)

Maximum font weight across UI chrome is `'700'` (calmer Swiss hierarchy without heavy `'800'`/`'900'` overload):
- `kicker`: 12pt, 600, uppercase, +0.4 tracking.
- `screenTitle`: 28pt, 700, −0.6 tracking.
- `title`: 20pt, 700, −0.35 tracking.
- `sectionTitle`: 15pt, 600, −0.15 tracking.
- `body` / `bodyStrong`: 15pt (400 / 600).
- `caption`: 13pt (400).
- `micro`: 11pt (600).
- `heroAmount`: 36pt, 700, −0.9 tracking.
- **Tabular Numbers:** `TABULAR = { fontVariant: ['tabular-nums'] }` on all CHF amounts, percentages, dates, and counters.

---

## 2. Floating-Chrome Blur & Automatic Accessibility

Per-card `BlurView` was removed in Swiss Clarity to eliminate heavy compositing during 60/120fps scrolling. `BlurView` is reserved strictly for floating chrome:
- Floating navigation dock (`mobile/App.js`)
- `BottomSheet` (`mobile/src/components/DesignSystem.js`)
- `HoldConfirmationModal` (`mobile/src/components/HoldConfirmationModal.js`)

Manual technical Settings switches (`Glass-Qualität`, `Haptisches Feedback`, `Swipe-Navigation`) are removed from production UI:
- **Reduce Transparency:** `buildTheme` automatically forces `liteGlass` (solid opaque `panel` chrome without `BlurView`) when iOS `AccessibilityInfo.isReduceTransparencyEnabled()` is active.
- **Reduce Motion:** All spring/layout/progress transitions check `theme.reduceMotion` (`AccessibilityInfo.isReduceMotionEnabled()`) and snap instantaneously when enabled.
- **Haptics:** Enabled automatically with platform-safe silent fallback (`haptics.setEnabled(true)`).

---

## 3. Navigation & Context-Aware Headers

The persistent global header (`SB` logo, `"Offline · Lokal gespeichert"`, global profile dropdown, global `DE/RU` and theme buttons) has been replaced by minimal, context-aware native headers:
- **Home:** Circular profile avatar button (1-tap profile switcher) + center month stepper pill + right customize sliders icon.
- **Budget:** Large title (`Budget` / `Бюджет`) + compact month stepper pill.
- **Ausgaben:** Large title (`Buchungen` / `Операции`) + `Filter` pill with active count badge + horizontal quick-filter strip (month, direction, removable active chips).
- **Mehr:** Large title (`Mehr` / `Ещё`), interactive profile card (`Wechseln ›`), grouped `ListRow` hub (`Historie`, `Sparziele`, `Einstellungen`).
- **Subroutes (`history`, `goals`, `settings`, `payroll`):** Native iOS-style `SubscreenHeader` with back button and safe-area top padding; floating dock and FAB automatically hide on subroutes and while the keyboard is open.
- **Language & Theme:** Managed cleanly in `Settings` (with a compact `DE | RU` toggle on `OnboardingFlow`).

Tab switching uses native **`react-native-pager-view@9.0.7`** (`offscreenPageLimit={3}`), with `onPageScroll` driving the sliding dock indicator continuously via `dockProgressToOffset()` (`mobile/src/gesture-logic.mjs`). Scroll positions persist per `${profileId}:${tabId}`.

---

## 4. Inline Payment Confirmation & Hold-to-Reverse

Replaces reversal confirmation popups on both **`BudgetScreen`** and **`ExpensesScreen`** (for recurring expenses **and** recurring incomes):

- **Component:** `PaymentHoldButton` (`mobile/src/components/PaymentHoldButton.js`) backed by pure controller `createHoldProgressController` (`mobile/src/hold-payment-logic.mjs`).
- **Unpaid → Paid:** Single tap confirms immediately with `SPRING.pop` scale animation and `haptics.success()`.
- **Paid → Unpaid:** Press and hold for **1000 ms** while an animated circular SVG progress ring fills around the 28pt badge (44×44 hit target, `pressRetentionOffset: 12pt`). Fires `impactLight` at start → `selection` at 500 ms → `holdComplete` at 1000 ms.
- **Safety & Cancellation:** Guarantees single execution; cancels cleanly on early release (< 1000 ms, showing a brief toast hint on short taps < 350 ms), `onResponderTerminate` (scroll takeover), `AppState` backgrounding, external state change, or unmount.
- **Scroll Preservation:** Both `BudgetScreen` and `ExpensesScreen` save and restore the vertical scroll offset via `requestAnimationFrame` on confirm/reverse.
- **Accessibility Alternative:** Paid rows open a Detail `BottomSheet` with a direct Undo action (no popup) plus `accessibilityActions` (`activate`, `reverse`).
- **`HoldConfirmationModal` retained for destructive actions:** actual transaction deletion, budget row deletion/zeroing, history entry deletion, category archiving, profile deletion, and full database reset.

---

## 5. Core Reusable Primitives & Components

- **`GlassCard` (`mobile/src/components/GlassCard.js`):** Crisp elevated native surface card (no per-card `BlurView`), supports `padded={false}` for edge-to-edge grouped lists with inset hairline dividers.
- **`SectionHeaderRow`:** Outside-card uppercase section title (`flex: 1, minWidth: 0`) + right-aligned tabular summary (`flexShrink: 0`), preventing horizontal overflow with long DE/RU labels and large CHF values.
- **`ListRow`:** Native grouped list row with optional icon slot, wrapping title/subtitle, tabular value, inset divider, and chevron/lock/check accessories.
- **`RadioList`:** Full-width selectable radio list eliminating truncation on sort orders, journal filter types, payroll tax modes, employment types, permits, tariffs, family status, and budget models.
- **`BottomSheet`:** Dynamic keyboard-aware sizing (`winHeight - insets.top - (kbOpen ? kbHeight + 16 : 24)` capped at `0.9 × winHeight - insets.top`), `flexShrink: 1` `ScrollView`, drag-handle swipe-down dismiss, optional `headerAction` (e.g., Filter reset), and sticky footer.
- **`SubscreenHeader`:** Minimal safe-area native back bar for `Historie`, `Sparziele`, `Einstellungen`, and standalone `Payroll`.
- **`PillButton` / `SegmentedControl` / `CollapsibleSection` / `AnimatedBalance` / `ProgressBar` / `EmptyState` / `LoadingState` / `PressableScale`:** Refined Swiss Clarity typography and `adjustsFontSizeToFit minimumFontScale={0.85}` on buttons.
- **`DatePickerSheet` & `MonthPickerSheet`:** UTC-safe, Monday-first Swiss calendar and month grid with duplicate haptic calls removed inside `PillButton` handlers.
- **`Icons.js`:** All 26 domain icons + 24 utility icons (including semantic curved `undo` arrow) in `react-native-svg`.
- **`Charts.js`:** Interactive `CategoryDonutChart`, `SavingsLineChart`, `CashflowBarChart`, and `HistoryBarChart` backed by `charts-logic.mjs`.

---

## 6. Performance Optimizations

- Native `PagerView` eliminates JS-thread `PanResponder` frame drops during horizontal tab swipes.
- Floating-chrome-only `BlurView` (removed from cards).
- Module-level `Map` caching of `Intl.NumberFormat` / `Intl.DateTimeFormat` instances in `mobile/src/i18n.js` (`formatChf`), `mobile/src/expenses.mjs`, and `mobile/src/date-picker-logic.mjs`.
- `React.memo` on primary tab screens (`HomeScreen`, `BudgetScreen`, `ExpensesScreen`, `MoreScreen`) + memoized callbacks in `App.js`.

---

## 7. Centralized Haptic Feedback (`mobile/src/haptics.js`)

Singletons backed by `expo-haptics` with `45ms` deduplication throttle and silent `.catch()` fallback on unsupported hardware (no manual toggle in Settings UI):

| Interaction | Method | `expo-haptics` Type |
|---|---|---|
| Tab/segment/chip/date/radio/canton selection | `haptics.selection()` | `selectionAsync()` |
| Accordion toggle, sheet snap-back, hold press-in | `haptics.impactLight()` | `impactAsync(Light)` |
| Hold reversal midpoint (500 ms) | `haptics.selection()` | `selectionAsync()` |
| FAB tap | `haptics.impactMedium()` | `impactAsync(Medium)` |
| Operation created/saved, payment confirmed, top-up | `haptics.success()` | `notificationAsync(Success)` |
| Savings goal reaches 100% | `haptics.goalComplete()` | `Success` + delayed `Light` (120 ms) |
| Hold-to-reverse / HoldConfirmation (1000 ms) completed | `haptics.holdComplete()` | `notificationAsync(Warning)` |
| HoldConfirmation opened, duplicate category, last profile guard | `haptics.warning()` | `notificationAsync(Warning)` |
| Validation error, JSON import error, link/storage failure | `haptics.error()` | `notificationAsync(Error)` |

No haptics fire during scrolling, background refreshes, or duplicated button wrappers.
