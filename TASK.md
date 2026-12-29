# 4.8B Premium Product Experience

PR #33 (`4.8A.4 Functional Parity`) merged в `main` (`8d33377`). Владелец успешно прошёл весь чеклист 4.8A.4 на физическом iPhone через Expo Go и разрешил продолжение к Module 4.8B.

Ветка: `feat/module-4-8b-premium-product-experience`. Направление дизайна: **Alpine Glass 3.0** (архитектура информации Revolut × плавность и тактильность Apple Wallet). Без изменений PWA, `js/core/`, схемы SQLite и финансовых правил.

- [ ] Checkpoint 1 · Зависимости (`react-native-svg`, `expo-linear-gradient`), дизайн-система, SVG-иконки, централизованная хаптика, базовые компоненты (`DesignSystem`, `DatePickerSheet`, `GlassCard`, `NativeForm`, `HoldConfirmationModal`, `FeedbackOverlay`, `CantonPicker`, `ProfileSwitcherModal`) и unit-тесты.
- [ ] Checkpoint 2 · Нативные SVG-графики (`Charts.js`), свайп-навигация и анимированный док (`App.js`), редизайн `HomeScreen`, `BudgetScreen`, `ExpensesScreen`.
- [ ] Checkpoint 3 · Редизайн `MoreScreen`, `PlanningScreens` (`Historie`, `Sparziele`), `SettingsScreen`, `PayrollEditor`, `CategorySettings`, `SettingsInfo`, `OnboardingFlow` и `i18n.js`.
- [ ] Checkpoint 4 · Интегрированный UX-аудит, документация (`docs/DESIGN-SYSTEM.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `HANDOFF.md`), полный прогон unit-тестов и экспорта iOS/Android, `git diff --check` и один PR.
