# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` ef533cd ([PR #23](https://github.com/Txrijaki/Swiss-Budget/pull/23))
**Ветка:** `feat/module-4-6-financial-core` · [PR #24](https://github.com/Txrijaki/Swiss-Budget/pull/24), без merge

## Сделано

- Выделено платформонезависимое финансовое ядро `js/core/` с публичной точкой входа `js/core/index.mjs` (нулевые зависимости от `window`, `document`, `localStorage`, `indexedDB`):
  - `payroll-tax.mjs`, `payroll.mjs`, `finance.mjs`, `months.mjs`, `dashboard.mjs`, `state.mjs` (добавлен опциональный параметр `now` в `decodeBackup(backup, now)` для детерминированных проверок);
  - `operations.mjs`: чистые правила журнала (`matchesJournalType`, `filterJournal`), группировки регулярных расходов, сборки периодов и месячных отчётов (`buildPeriodView`, `buildMonthReport`), валидации записей и дат оплаты (`validateExpenseWrite`, `validatePaymentDate`, `resolvePaymentSchedule`, `buildPaymentRecord`), планирования rollover (`planRolloverMonths`, `missingSnapshotsForProfile`) и `ConflictError`;
  - `memory-store.mjs`: эталонный адаптер хранилища в памяти (`createMemoryStore`), реализующий полный контракт хранилища для тестов без браузера и будущих адаптеров React Native / Expo.
- Сохранена 100% совместимость PWA без изменения UI и формул: `js/modules/{payroll-tax,payroll,finance,months,dashboard,state}.mjs` оставлены реэкспорт-обёртками; `js/modules/storage.mjs` (IndexedDB-адаптер) и `js/modules/expenses.mjs` делегируют доменные правила в `js/core/operations.mjs`.
- Добавлены unit-тесты без браузера `tests/unit/core.test.mjs` (`npm run test:unit`, встроенный `node:test`, без новых зависимостей) и исключение `unit/**` в `playwright.config.js`.
- Обновлены `sw.js` (`APP_SHELL` включает все модули `js/core/*.mjs`, кеш `sbo-pwa-v33`), `ARCHITECTURE.md`, `PROJECT.md`, `ROADMAP.md`, `TASK.md`, `docs/history/PROJECT-log.md`.

## Проверено

- Без браузера (`npm run test:unit`, Node 22): **5/5 passed** (175 мс).
- Chromium (`desktop-chromium`): `finance.spec.js` (4), `payroll.spec.js` (6), `forecast.spec.js` (2), `income.spec.js` (1), `dates.spec.js` (3), `dashboard.spec.js` (8) — **24/24 passed**.
- Chromium (`android-pixel-7`): `dashboard.mobile.spec.js` (включая офлайн-перезагрузку с `sbo-pwa-v33`) — **2/2 passed**.
- `git diff --check`.

## Ограничения и не проверялось

- WebKit, полная мобильная матрица и физические устройства не проверялись.
- Приёмка Module 4.5C (PR #23) владельцем не зафиксирована (отмечен в `ROADMAP.md` как «В main»).
- Локализованные подписи категорий и форматирование валюты (`i18n.mjs`, `expense-labels.mjs`) остаются в UI-слое PWA и при необходимости переносятся/адаптируются в Module 4.7.
- Следующий этап: Module 4.7 (прототип React Native + Expo поверх `js/core/`).
