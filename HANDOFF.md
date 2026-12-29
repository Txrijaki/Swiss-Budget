# 4.8C Data & Reliability

База `main`: `678d398` (PR #35, Module 4.8B Swiss Clarity merged и принят владельцем на физическом iPhone через Expo Go; дефект импорта/экспорта профилей закрывается в 4.8C).
Ветка: `feat/module-4-8c-data-reliability`.

## Статус контрольных точек

- [x] Checkpoint 1 (`1af99ad`) — Expo SDK 58 пакеты (`expo-file-system@~58.0.18`, `expo-sharing@~58.0.25`, `expo-document-picker@~58.0.5`), `backup-helpers.mjs`, `backup-io.js`, иконки, DE/RU словарь, `backup-helpers.test.mjs`.
- [x] Checkpoint 2 (`5619854`) — `BackupError`, `nativeUi`, `js/core/backup.mjs`, `sw.js` `sbo-pwa-v34`, `BackupSheet.js`, интеграция в `SettingsScreen`/`OnboardingFlow`/`App.js`, `backup-portability.test.mjs`.
- [x] Checkpoint 3 (`6bc9fbd`) — Укрепление `sqlite-store.mjs` (`WAL`, `busy_timeout`, откат памяти, сериализованные чтения, проверка старта, `INSERT`, `recoveryBackup`, транзакционные backup/import/restore), фикс `cents()` в `js/core/finance.mjs`, `docs/FINANCIAL-AUDIT-48C.md`, `sqlite-reliability.test.mjs`, `financial-audit.test.mjs`.
- [x] Checkpoint 4 (текущий) — Документация (`ROADMAP.md`, `ARCHITECTURE.md`, `docs/NATIVE-PWA-PARITY.md`, `docs/history/PROJECT-log.md`, `TASK.md`, `HANDOFF.md`), финальные проверки и один PR (без merge).

## Проверено автоматически

- `APP_SHELL` (`sw.js`): **37/37** файлов на диске (`missing: []`).
- `npm run test:unit`: **40/40 pass** (`795 ms`).
- `EXPO_OFFLINE=1 npm --prefix mobile run export`: Android Hermes (`844` модуля, `2.5MB`) и iOS Hermes (`845` модулей, `2.5MB`) OK.
- `git diff --check`: чисто.

## Не проверено (требуется физическое устройство / CI)

- Ручная приёмка на физическом iPhone (Expo Go) и Android: системный Share Sheet для профиля и полной копии, выбор `.json` через Files/iCloud Drive (`expo-document-picker`), перенос PWA ↔ Native, повторный импорт `as-new` и `replace` с `HoldConfirmationModal`, восстановление из `recoveryBackup`, DE/RU и Light/Dark.
- Playwright E2E тесты PWA не запускались в этой среде (в checkout отсутствуют `node_modules` и браузеры Playwright).

## Следующее действие

1. Владелец проверяет PR на физическом iPhone (Expo Go) по чеклисту.
2. Не сливать PR и не начинать Module 4.8D без явного решения владельца.
