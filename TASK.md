# 4.8C Data & Reliability

База `main`: `678d398` (PR #35, Module 4.8B Swiss Clarity — принят владельцем на физическом iPhone через Expo Go; дефект импорта/экспорта профилей закрывается здесь).
Ветка: `feat/module-4-8c-data-reliability`.

## Контрольные точки

- [x] Checkpoint 1 · Ветка, Expo SDK 58 пакеты (`expo-file-system`, `expo-sharing`, `expo-document-picker`), чистые хелперы `mobile/src/backup-helpers.mjs`, нативный адаптер `mobile/src/backup-io.js`, иконки, DE/RU словарь и unit-тесты хелперов.
- [x] Checkpoint 2 · Типизированный `BackupError` и сохранение `nativeUi` в `js/core/state.mjs`, новый модуль `js/core/backup.mjs` (экспорт/импорт профиля v1 и полной копии v4, миграция legacy/v2/v3, детект конфликтов, безопасный ремап ID `as-new`/`replace`), обновление `sw.js`, нативный UI `BackupSheet.js`, интеграция в `SettingsScreen`, `App.js`, `OnboardingFlow` и unit-тесты переносимости.
- [x] Checkpoint 3 · Укрепление SQLite (`WAL`, `busy_timeout`, откат памяти при ошибке транзакции, сериализованные чтения, `INSERT` без тихой перезаписи, `recoveryBackup` в `meta`, проверка целостности старта), исправление симметрии округления `cents()` для отрицательных значений, независимый аудит `js/core/` с эталонными фикстурами 2026–2027 (`docs/FINANCIAL-AUDIT-48C.md`) и регрессионные тесты.
- [x] Checkpoint 4 · Документация (`ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `TASK.md`, `HANDOFF.md`), финальные проверки (`APP_SHELL` 37/37, `npm run test:unit` 40/40, `EXPO_OFFLINE=1 npm --prefix mobile run export` Android/iOS Hermes 2.5MB, `git diff --check`) и один PR (без merge).
