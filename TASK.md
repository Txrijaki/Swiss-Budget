# Текущая задача: Module 4.8A.2 · Native: Оболочка, навигация (`Mehr`), `HoldConfirmation` и устойчивость состояния

**Статус:** реализовано, ожидает ручной приёмки владельца на физическом iPhone (Expo Go).

## Цель

Привести навигационную оболочку, шапку, подтверждение разрушительных действий и устойчивость жизненного цикла Native (`mobile/`) к паритету с PWA (пункты `#1, #2, #5, #31 (history/hold), #35, #41 (header)` матрицы паритета):

- 4 вкладки нижнего дока (`Home`, `Budget`, `Ausgaben`, `Mehr`) и экран-хаб `Mehr` с переходами в `Historie`, `Sparziele`, `Einstellungen` и дисклеймером (плюс маршруты-заглушки `Historie` и `Sparziele` до `4.8A.6` и стек `BackHandler`);
- верхняя шапка с бейджем `SB`, переключателем профилей (скрыт при onboarding), кнопками языка `DE`/`RU` и быстрого переключения темы `◐`;
- компонент `HoldConfirmationModal` (удержание 1000 мс с анимированной полосой + отмена при `AppState` + чекбокс-фолбэк «Я понимаю последствия» / «Подтвердить с клавиатуры») для удаления профиля, удаления расхода и отмены подтверждённого платежа;
- `ToastBanner` (1.7 с) и `StorageErrorBanner` (с «Повторить» и «Закрыть») без подмены ошибки чтения нулевыми расходами;
- подписка на `AppState` и 30-секундный интервал для `rollover()` по `Europe/Zurich`, а также защита от гонок асинхронного чтения (`createRequestGuard`);
- исправление очистки `state.history` при удалении профиля (`removeProfileFromState` + защита в `sqlite-store.mjs`).

## Разрешённые файлы

`mobile/App.js`, `mobile/src/*`, `tests/unit/mobile-shell-48a2.test.mjs`, документация (`ARCHITECTURE.md`, `TASK.md`, `HANDOFF.md`). Корень PWA и `sw.js` не изменяются.

## Проверки

- `npm run test:unit` (10/10 passed, включая новые тесты `mobile-shell-48a2.test.mjs`).
- `cd mobile && npm run export` (Android 670 модулей / 1.9 MB `.hbc`, iOS 672 модуля / 1.9 MB `.hbc`).
- `git diff --check`.

## Критерий остановки

Отдельная ветка `feat/module-4-8a2-shell-navigation` и PR без merge. Переход к `4.8A.3` (Native: Budget) только после ручной приёмки владельца на iPhone.
