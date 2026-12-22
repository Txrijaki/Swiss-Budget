# Передача между сессиями

**Дата:** 22.12.2026
**База:** `feat/module-4-6-financial-core` c0c4c5f ([PR #24](https://github.com/Txrijaki/Swiss-Budget/pull/24), т. к. PR #24 ещё открыт; `main` ef533cd)
**Ветка:** `feat/module-4-7-mobile-prototype` · [PR #25](https://github.com/Txrijaki/Swiss-Budget/pull/25), без merge

## Сделано

- Проверен `tests/expense-management.spec.js` после рефакторинга Module 4.6 (**7/7 passed**).
- Создан мобильный прототип React Native + Expo SDK 58 в `mobile/` без изменения PWA в корне репозитория ([решение 0006](docs/decisions/0006-mobile-expo-structure.md)):
  - `mobile/metro.config.js` и `mobile/src/core.js` подключают общее ядро `js/core/index.mjs` напрямую без копирования формул;
  - `mobile/src/storage/sqlite-store.mjs` и `mobile/src/storage/index.js` реализуют постоянное офлайн-хранилище на `expo-sqlite` по контракту хранилища (уникальный индекс оплат `idx_expenses_profile_payment`, изоляция профилей, rollover снимков, импорт резервных копий JSON v2–v4);
  - Нативный Arctic Glass UI (`expo-blur`, `react-native-safe-area-context`, `expo-haptics`, `BackHandler`, `KeyboardAvoidingView`, Light/Dark, DE/RU, CHF) с 4 вкладками (`Home`, `Budget`, `Ausgaben`, `Einstellungen`) и минимальным сценарием: стартовое создание профиля, отображение дохода нетто, добавление/удаление расхода, оплата/отмена строк Budget, пересчёт остатка в режимах `Aktuell`/`Budget`/`Gesamt` и импорт JSON-копии;
  - Подготовлена инструкция запуска на физическом Android и iPhone: [mobile/README.md](mobile/README.md).
- Добавлен тест `tests/unit/sqlite-store.test.mjs` на реальной файловой базе SQLite (`node:sqlite` `DatabaseSync`), проверяющий сохранность после перезапуска, уникальность оплат, изоляцию профилей, rollover 2026→2027 и импорт копии.

## Проверено

- `desktop-chromium`: `tests/expense-management.spec.js` — **7/7 passed**.
- Без браузера (`npm run test:unit`, Node 22): **6/6 passed** (`core.test.mjs` + `sqlite-store.test.mjs`).
- Expo Metro export (`cd mobile && npm run export`): **Android** (662 модуля, `.hbc` 1.8 MB) и **iOS** (664 модуля, `.hbc` 1.8 MB) собраны без ошибок.
- `git diff --check`.

## Ограничения и не проверялось

- Проверка на физических iPhone и Android через Expo Go не выполнялась в облачной среде (требует проверки владельцем по [mobile/README.md](mobile/README.md)).
- PR по Module 4.7 базируется на ветке PR #24 (`feat/module-4-6-financial-core`), пока PR #24 не слит в `main`.
- В прототипе реализован только ограниченный срез Module 4.7; расширенный редактор Payroll, графики истории, редактирование категорий бюджета и удержание для удаления относятся к Module 4.8.
- Корень PWA и `sw.js` не изменялись (кеш остаётся `sbo-pwa-v33`).
