# 4.8C Data & Reliability

База `main`: `678d398` (PR #35, Module 4.8B Swiss Clarity merged и принят владельцем на физическом iPhone через Expo Go; дефект импорта/экспорта профилей закрывается в 4.8C).
Ветка: `feat/module-4-8c-data-reliability`.

## Статус контрольных точек

- [x] Checkpoint 1 — Установлены `expo-file-system@~58.0.18`, `expo-sharing@~58.0.25`, `expo-document-picker@~58.0.5` (Expo SDK 58; `expo-sharing` plugin добавлен в `mobile/app.json`). Созданы `mobile/src/backup-helpers.mjs`, `mobile/src/backup-io.js` (SDK 58 `File`/`Paths` API), добавлены иконки `share`/`download`/`upload`/`shield`, полный DE/RU словарь `backup` в `mobile/src/i18n.js` и unit-тесты `tests/unit/backup-helpers.test.mjs` (2/2 pass).
- [ ] Checkpoint 2 — `BackupError`, `nativeUi`, `js/core/backup.mjs`, `sw.js` v34, `BackupSheet.js`, интеграция UI.
- [ ] Checkpoint 3 — Укрепление SQLite, `recoveryBackup`, фикс `cents()`, аудит `js/core/`.
- [ ] Checkpoint 4 — Документация, финальные проверки и PR.

## Следующее действие

Выполнить Checkpoint 2: `BackupError` и сохранение `nativeUi` в `js/core/state.mjs`, `js/core/backup.mjs`, `sw.js`, `BackupSheet.js` и интеграцию.
