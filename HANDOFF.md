# 4.8C Data & Reliability

База `main`: `678d398` (PR #35, Module 4.8B Swiss Clarity merged и принят владельцем на физическом iPhone через Expo Go; дефект импорта/экспорта профилей закрывается в 4.8C).
Ветка: `feat/module-4-8c-data-reliability`.

## Статус контрольных точек

- [x] Checkpoint 1 (`1af99ad`) — Expo SDK 58 пакеты (`expo-file-system`, `expo-sharing`, `expo-document-picker`), `backup-helpers.mjs`, `backup-io.js`, иконки, DE/RU словарь, `backup-helpers.test.mjs` (2/2).
- [x] Checkpoint 2 — `BackupError` и сохранение `nativeUi` в `js/core/state.mjs`, новый модуль `js/core/backup.mjs`, `sw.js` `sbo-pwa-v34`, `BackupSheet.js` (Export + Import с превью, конфликтами, `as-new`/`replace`, full-restore/single-profile, `smartQuotesType="no"` fallback), интеграция в `SettingsScreen.js`, `OnboardingFlow.js`, `App.js` (`surfaceError` после `HoldConfirmationModal`) и `tests/unit/backup-portability.test.mjs` (12/12 targeted).
- [ ] Checkpoint 3 — Укрепление SQLite (`WAL`, `busy_timeout`, откат памяти, сериализованные чтения, `INSERT`, `recoveryBackup`, транзакционные методы backup/import/restore), исправление симметрии `cents()`, аудит `js/core/` и эталонные фикстуры (`docs/FINANCIAL-AUDIT-48C.md`).
- [ ] Checkpoint 4 — Документация, финальные проверки и PR.

## Следующее действие

Выполнить Checkpoint 3: укрепить `mobile/src/storage/sqlite-store.mjs`, исправить `cents()` в `js/core/finance.mjs`, добавить `tests/unit/sqlite-reliability.test.mjs`, `tests/unit/financial-audit.test.mjs` и `docs/FINANCIAL-AUDIT-48C.md`.
