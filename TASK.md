# Текущая задача — Модуль 4.8D: Localization & Beta

- **Ветка:** `feat/module-4-8d-localization-beta` (от `main`, `d60de7e`, PR #36 merged).
- **Предшествующий модуль:** 4.8C Data & Reliability — принят владельцем (11/11 проверок на физическом iPhone через Expo Go).
- **Ограничения:** без аналитики/трекинга/облака, без платных EAS/подписок/публикации/эмуляторов (`DI.1`), с сохранением Expo Go SDK 58 и DE/RU паритета PWA.

## Контрольные точки

1. **Завершено:** Архитектура 5 языков (`de`, `fr`, `it`, `en`, `ru`), полные словари, `cantons.mjs`, `LanguagePickerSheet`, перевод всех экранов и компонентов, `tests/unit/localization-48d.test.mjs` (28/28 целевых тестов).
2. **В работе:** Адаптация мультиязычных макетов и доступности (длинные метки FR/IT/DE/RU, узкие экраны, масштабирование шрифтов, BottomSheet/модалки, static-аудит отсутствия бинарных DE/RU-веток).
3. **Ожидает:** Интегрированный аудит MVP-надёжности, приватности и безопасности (`backup-io.js`, `backup-helpers.mjs`, `sqlite-store.mjs`, `App.js`, `SettingsInfo.js`, `ExpensesScreen.js`, `mvp-reliability-48d.test.mjs`).
4. **Ожидает:** Подготовка бета-конфигурации (`mobile/app.json`, `mobile/eas.json`, `docs/BETA-READINESS.md`), обновление проектной документации, единый прогон полной матрицы проверок (`APP_SHELL`, `test:unit`, PWA smoke, Android/iOS Expo export, `git diff --check`), один PR и отчёт на русском.
