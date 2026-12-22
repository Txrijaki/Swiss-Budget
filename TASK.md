# Текущая задача: Module 4.6 · Общее финансовое ядро

**Статус:** реализовано, ожидает приёмки владельца.

## Цель

Выделить платформонезависимое финансовое ядро (`js/core/`) без зависимостей от DOM, браузерных API и IndexedDB, определить его публичный API и контракт адаптера хранилища, сохранить совместимость PWA и добавить unit-тесты без браузера.

## Разрешённые файлы

`js/core/*`, `js/modules/*` (совместимость и адаптеры `storage.mjs`, `expenses.mjs`), `sw.js`, `package.json`, `playwright.config.js`, `tests/unit/core.test.mjs`, документация (`ARCHITECTURE.md`, `PROJECT.md`, `ROADMAP.md`, `TASK.md`, `HANDOFF.md`, `docs/history/PROJECT-log.md`).

## Проверки

`npm run test:unit`, целевые Playwright-регрессии (`finance`, `payroll`, `forecast`, `income`, `dates`, `dashboard`, `expense-management` на `desktop-chromium` и `dashboard.mobile` на `android-pixel-7`), `git diff --check`.

## Критерий остановки

Отдельная ветка и PR без merge. Следующий этап (Module 4.7 · React Native / Expo прототип) начинать только по поручению.
