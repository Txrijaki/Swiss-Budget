# Текущая задача: Module 4.8A.1 · Native: Payroll и управление профилями

**Статус:** реализовано, ожидает приёмки владельца.

## Цель

Перенести полный редактор Swiss Payroll Engine (типы занятости, 26 кантонов, источники дохода, Brutto ↔ Netto, 13-я зарплата, ручные удержания и налоговый резерв), 3-шаговый onboarding и управление профилями в нативное Expo-приложение (`mobile/`) поверх `js/core/` и `expo-sqlite`, а также разделить Module 4.8 в `ROADMAP.md` на подэтапы A.1–A.3, B и C.

## Разрешённые файлы

`mobile/App.js`, `mobile/src/*`, `tests/unit/mobile-payroll-profiles.test.mjs`, документация (`ROADMAP.md`, `ARCHITECTURE.md`, `TASK.md`, `HANDOFF.md`, `docs/history/PROJECT-log.md`). Корень PWA не изменяется.

## Проверки

`npm run test:unit` (7 тестов, включая SQLite Payroll/профили), `cd mobile && npm run export` (Android + iOS Hermes бандлы), `git diff --check`.

## Критерий остановки

Отдельная ветка и PR без merge. Следующий подэтап (Module 4.8A.2) начинать только по поручению.
