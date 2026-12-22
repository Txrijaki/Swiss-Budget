# Текущая задача: Module 4.7 · Мобильный прототип (React Native + Expo)

**Статус:** реализовано, ожидает проверки на физических устройствах и приёмки владельца.

## Цель

Создать рабочий офлайн-прототип React Native + Expo в `mobile/` поверх общего ядра `js/core/` и постоянного хранилища `expo-sqlite` с нативной навигацией (Home, Budget, Ausgaben, Einstellungen), концепцией Arctic Glass, поддержкой DE/RU и CHF, а также проверить `tests/expense-management.spec.js` после Module 4.6.

## Разрешённые файлы

`mobile/*`, `tests/unit/sqlite-store.test.mjs`, `.gitignore`, документация (`ARCHITECTURE.md`, `ROADMAP.md`, `TASK.md`, `HANDOFF.md`, `docs/decisions/0006-mobile-expo-structure.md`, `docs/decisions/README.md`, `docs/history/PROJECT-log.md`). Корень PWA не изменяется.

## Проверки

`tests/expense-management.spec.js` (`desktop-chromium`), `npm run test:unit` (ядро + SQLite-адаптер), `cd mobile && npm run export` (Android + iOS Hermes бандлы), `git diff --check`.

## Критерий остановки

Отдельная ветка и PR без merge (поверх ветки PR #24 до её слияния в `main`). Перенос полного функционала (Module 4.8) начинать только по поручению.
