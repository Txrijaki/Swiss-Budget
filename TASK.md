# 4.8B Premium Native Experience Refinement

PR #34 (`c7a8a9d`) merged в `main`. Владелец протестировал Alpine Glass 3.0 на физическом iPhone (Expo Go) и передал список UX/layout-проблем: переполнение сумм и итогов групп в Budget, обрезка длинных подписей и опций сортировки, переполнение `BottomSheet` и футеров, перекрытие контента нижним доком, избыточная текстовая/жирная плотность и вложенные карточки, «десктопный» вид Payroll/Settings, недостаточно плавные жесты/анимации.

Ветка: `feat/module-4-8b-ux-refinement`. Направление: **Swiss Clarity** (нативный iOS/Revolut стиль без глобальной шапки и технических переключателей, `BlurView` только на плавающем хроме, `react-native-pager-view@9.0.7`, inline hold-to-reverse 1000 мс с кольцевым SVG-прогрессом). Без изменений PWA, `js/core/`, схемы SQLite и финансовых формул.

- [ ] Checkpoint 1 · Ветка, `react-native-pager-view@9.0.7`, `hold-payment-logic.mjs`, `gesture-logic.mjs`, `shell-helpers.mjs`, кеширование `Intl`, `theme.js`, `GlassCard.js`, `DesignSystem.js` (`BottomSheet` фикс, `SectionHeaderRow`, `ListRow`, `RadioList`, `SubscreenHeader`), `PaymentHoldButton.js`, unit-тесты.
- [ ] Checkpoint 2 · `App.js` (без глобального хедера, `PagerView`, скрытие дока на подэкранах/клавиатуре, `route === 'payroll'`), редизайн `HomeScreen` и `BudgetScreen` (inline hold-to-reverse, zero overflow).
- [ ] Checkpoint 3 · Редизайн `ExpensesScreen` (быстрые фильтры, 2×2 KPI, `RadioList` сортировки/фильтров, топ-3 недавних категорий, inline hold-to-reverse), `MoreScreen`, `PlanningScreens` (`Historie`, `Sparziele`).
- [ ] Checkpoint 4 · Нативный `SettingsScreen` (язык и тема здесь, без `Glass-Qualität`/`Haptics`/`Swipe`), выделенный `PayrollEditor` (`route === 'payroll'`), `CategorySettings`, `SettingsInfo`, `OnboardingFlow`.
- [ ] Checkpoint 5 · Интегрированный UX-аудит, обновление `docs/DESIGN-SYSTEM.md`, `ROADMAP.md` (пункт про автоматизированное emulator/visual regression тестирование), `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `HANDOFF.md`, полный прогон `npm run test:unit`, `EXPO_OFFLINE=1 npm run export`, `git diff --check` и один PR.
