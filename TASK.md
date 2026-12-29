# Текущая задача — Модуль 4.8D: Localization & Beta

- **Ветка:** `feat/module-4-8d-localization-beta` (от `main`, `d60de7e`, PR #36 merged).
- **Предшествующий модуль:** 4.8C Data & Reliability — принят владельцем (11/11 проверок на физическом iPhone через Expo Go).
- **Ограничения:** без аналитики/трекинга/облака, без платных EAS/подписок/публикации/эмуляторов (`DI.1`), с сохранением Expo Go SDK 58 и DE/RU паритета PWA.

## Контрольные точки

1. **Завершено (`c568e7e`):** Архитектура 5 языков (`de`, `fr`, `it`, `en`, `ru`), полные словари, `cantons.mjs`, `LanguagePickerSheet`, перевод всех экранов и компонентов, `localization-48d.test.mjs` (28/28).
2. **Завершено:** Мультиязычная адаптация вёрстки и доступности (dock, `DesignSystem`, `HomeScreen`, `BudgetScreen`, `ExpensesScreen`, `PayrollEditor`, `BackupSheet`, `HoldConfirmationModal`, `DatePickerSheet`, `CantonPicker`), static-аудит отсутствия бинарных DE/RU-веток (17/17 целевых тестов).
3. **В работе:** Интегрированный аудит MVP-надёжности, приватности и безопасности (`backup-helpers.mjs`, `backup-io.js`, `sqlite-store.mjs`, `App.js`, `ExpensesScreen.js`, `SettingsInfo.js`, `mvp-reliability-48d.test.mjs`).
4. **Ожидает:** Подготовка бета-конфигурации (`mobile/app.json`, `mobile/eas.json`, `docs/BETA-READINESS.md`), обновление проектной документации, единый прогон полной матрицы проверок (`APP_SHELL`, `test:unit`, PWA smoke, Android/iOS Expo export, `git diff --check`), один PR и отчёт на русском.
