# Текущая задача — Модуль 4.8D: Localization & Beta

- **Ветка:** `feat/module-4-8d-localization-beta` (от `main`, `d60de7e`, PR #36 merged).
- **Предшествующий модуль:** 4.8C Data & Reliability — принят владельцем 29.12.2026 (11/11 проверок на физическом iPhone через Expo Go).
- **Статус:** все 4 контрольные точки выполнены, PR готов к проверке владельцем. Merge, публикация и переход к Module 5 не выполняются без явного согласования.
- **Ограничения:** без аналитики/трекинга/облака, без платных EAS/подписок/публикации/эмуляторов (`DI.1`), с сохранением Expo Go SDK 58 и DE/RU паритета PWA.

## Контрольные точки

1. **Завершено (`c568e7e`):** Архитектура 5 языков (`de` default, `fr`, `it`, `en`, `ru`), полные словари, `cantons.mjs`, `LanguagePickerSheet`, перевод всех экранов и компонентов, `sw.js` (`sbo-pwa-v35`), фикс французского `one` для `0`, `localization-48d.test.mjs`.
2. **Завершено (`f521537`):** Мультиязычная адаптация вёрстки и доступности (13 файлов), static-аудит отсутствия бинарных DE/RU-веток и `onToggleLang`.
3. **Завершено (`24b4a3b`):** Интегрированный аудит MVP-надёжности, приватности и безопасности (`backup-helpers.mjs`, `backup-io.js`, `sqlite-store.mjs`, `App.js`, `ExpensesScreen.js`, `SettingsInfo.js`, `mvp-reliability-48d.test.mjs`, static-аудит логов/сети чистый).
4. **Завершено:** Подготовка бета-конфигурации (`mobile/app.json`, `mobile/eas.json`, `docs/BETA-READINESS.md`, `mobile/README.md`), обновление документации (`ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `TASK.md`, `HANDOFF.md`), единый прогон полной проверки (`APP_SHELL` 37/37, `test:unit` 53/53, PWA Node smoke, Android/iOS Expo export 2.6MB каждый, `git diff --check`) и один PR против `main`.

## Критерий остановки

Ожидание ручной приёмки владельцем на физическом iPhone (Expo Go) и Android по чек-листу [docs/BETA-READINESS.md](docs/BETA-READINESS.md#8-чек-лист-приёмки-module-48d-на-физическом-устройстве-iphone-и-android) и явного решения о слиянии PR.
