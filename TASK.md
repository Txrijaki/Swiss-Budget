# Текущая задача — Модуль 4.8D: Localization & Beta

- **Ветка:** `feat/module-4-8d-localization-beta` (от `main`, `d60de7e`, PR #36 merged).
- **Предшествующий модуль:** 4.8C Data & Reliability — принят владельцем (11/11 проверок на физическом iPhone через Expo Go).
- **Ограничения:** без аналитики/трекинга/облака, без платных EAS/подписок/публикации/эмуляторов (`DI.1`), с сохранением Expo Go SDK 58 и DE/RU паритета PWA.

## Контрольные точки

1. **Завершено (`c568e7e`):** Архитектура 5 языков (`de`, `fr`, `it`, `en`, `ru`), полные словари, `cantons.mjs`, `LanguagePickerSheet`, перевод всех экранов и компонентов, `localization-48d.test.mjs` (28/28).
2. **Завершено (`f521537`):** Мультиязычная адаптация вёрстки и доступности, static-аудит отсутствия бинарных DE/RU-веток (17/17).
3. **Завершено:** Интегрированный аудит MVP-надёжности, приватности и безопасности (`backup-helpers.mjs`, `backup-io.js`, `sqlite-store.mjs`, `App.js`, `ExpensesScreen.js`, `SettingsInfo.js`, `mvp-reliability-48d.test.mjs` — 17/17, static-аудит логов/сети чистый).
4. **В работе:** Подготовка бета-конфигурации (`mobile/app.json`, `mobile/eas.json`, `docs/BETA-READINESS.md`, `mobile/README.md`), обновление проектной документации (`ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `TASK.md`, `HANDOFF.md`), единый прогон полной матрицы проверок (`APP_SHELL`, `test:unit`, PWA smoke, Android/iOS Expo export, `git diff --check`), один PR и отчёт на русском.
