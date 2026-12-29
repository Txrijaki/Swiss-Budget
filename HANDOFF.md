# 4.8C Data & Reliability

База `main`: `678d398` (PR #35, Module 4.8B Swiss Clarity merged и принят владельцем на физическом iPhone через Expo Go; дефект импорта/экспорта профилей закрывается в 4.8C).
Ветка: `feat/module-4-8c-data-reliability`.

## Статус контрольных точек

- [x] Checkpoint 1 (`1af99ad`) — Expo SDK 58 пакеты (`expo-file-system`, `expo-sharing`, `expo-document-picker`), `backup-helpers.mjs`, `backup-io.js`, иконки, DE/RU словарь, `backup-helpers.test.mjs` (2/2).
- [x] Checkpoint 2 (`5619854`) — `BackupError`, `nativeUi`, `js/core/backup.mjs`, `sw.js` `sbo-pwa-v34`, `BackupSheet.js`, интеграция в `SettingsScreen`/`OnboardingFlow`/`App.js`, `backup-portability.test.mjs` (12/12 targeted).
- [x] Checkpoint 3 — Укреплён `mobile/src/storage/sqlite-store.mjs` (`WAL`, `busy_timeout`, откат `state`/`observedMonth` при ошибке транзакции, сериализованные чтения, проверка старта, `INSERT`, `recoveryBackup` в `meta`, транзакционные `exportFullBackup`/`exportProfileBackup`/`importFullBackup`/`importProfileBackup`/`getRecoveryInfo`/`restoreRecoverySnapshot`). Исправлена симметрия `cents()` для отрицательных полу-раппенов в `js/core/finance.mjs`. Проведён независимый аудит `js/core/` (`docs/FINANCIAL-AUDIT-48C.md`). Targeted: `sqlite-reliability.test.mjs` (5/5), `sqlite-store.test.mjs` (7/7), `financial-audit.test.mjs` (5/5).
- [ ] Checkpoint 4 — Документация, финальные проверки и PR.

## Следующее действие

Выполнить Checkpoint 4: обновить `ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, проверить `APP_SHELL`, прогнать `npm run test:unit`, `EXPO_OFFLINE=1 npm --prefix mobile run export`, `git diff --check`, запушить ветку и открыть один PR (без merge).
