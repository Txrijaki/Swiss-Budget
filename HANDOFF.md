# Передача между сессиями

**Дата:** 26.12.2026
**База:** `main` (`a680e9f`)
**Ветка:** `feat/module-4-8a2-shell-navigation` (PR без merge)

## Сделано (Module 4.8A.2)

- **Навигация и хаб `Mehr`:**
  - Нижний док переведён на 4 вкладки `Home` / `Budget` / `Ausgaben` / `Mehr` (`mobile/App.js`, `mobile/src/shell-helpers.mjs`); подмаршруты `history`, `goals`, `settings` подсвечивают вкладку `Mehr`.
  - Добавлен экран-хаб [mobile/src/screens/MoreScreen.js](mobile/src/screens/MoreScreen.js) с переходами в `Historie`, `Sparziele` (маршруты-заглушки до `4.8A.6`), `Einstellungen` и локализованным дисклеймером, а также заголовком возврата `← Mehr` / `← Ещё` и поддержкой системного `BackHandler`.
- **Шапка приложения:**
  - В [mobile/App.js](mobile/App.js) добавлены бейдж `SB`, выпадающий переключатель профилей ([mobile/src/components/ProfileSwitcherModal.js](mobile/src/components/ProfileSwitcherModal.js), скрыт в onboarding), кнопка языка `RU`/`DE` и кнопка быстрого переключения темы `◐`.
- **`HoldConfirmation` (идентично PWA):**
  - Создан [mobile/src/components/HoldConfirmationModal.js](mobile/src/components/HoldConfirmationModal.js): удержание 1000 мс с линейной полосой прогресса, отмена при отпускании или уходе приложения из foreground (`AppState`), хаптик-отклик и альтернативное подтверждение через переключатель «Я понимаю последствия» + кнопку «Подтвердить с клавиатуры».
  - Подключён ко всем разрушительным действиям на текущих экранах: удаление профиля (`SettingsScreen`), удаление расхода (`ExpensesScreen`), отмена оплаты (`BudgetScreen` и `ExpensesScreen`), с проверкой актуальности `activeProfileId`.
- **`Toast` и обработка ошибок:**
  - Создан [mobile/src/components/FeedbackOverlay.js](mobile/src/components/FeedbackOverlay.js) (`ToastBanner` 1700 мс и `StorageErrorBanner` с Retry/Dismiss).
  - При ошибке `readPeriod` состояние `period` сбрасывается в `null` и показывается предупреждение вместо нулевых сумм.
- **`AppState` rollover, защита от гонок и очистка `state.history`:**
  - В [mobile/src/shell-helpers.mjs](mobile/src/shell-helpers.mjs) вынесены `createRequestGuard`, `needsMonthRollover`, `removeProfileFromState`, `resolveActiveTab`, `resolveBackAction`.
  - В `mobile/App.js` добавлены `AppState`-слушатель и 30-секундная проверка смены месяца `Europe/Zurich` с вызовом `store.rollover()`, а также токен актуальности `readPeriod`.
  - Исправлена очистка `state.history` при удалении профиля (в `removeProfileFromState` и защитно в [mobile/src/storage/sqlite-store.mjs](mobile/src/storage/sqlite-store.mjs)).
- **Тесты:** добавлен [tests/unit/mobile-shell-48a2.test.mjs](tests/unit/mobile-shell-48a2.test.mjs) (3 новых теста).

## Проверено

- `npm run test:unit` (Node 22): **10/10 passed** (688 мс).
- `cd mobile && npm run export`: **Android** (670 модулей, `.hbc` 1.9 MB) и **iOS** (672 модуля, `.hbc` 1.9 MB) собраны без ошибок.
- `git diff --check`: чисто.

## Ограничения и не проверялось

- Ручная проверка на физическом iPhone (Expo Go) и Android не выполнялась — ожидается приёмка владельцем.
- Корень PWA (`index.html`, `js/`, `*.css`, `sw.js`) не изменялся; финансовое ядро `js/core/` не дублировалось; WebView не использовался.
- **Следующий шаг:** после ручной приёмки `4.8A.2` на iPhone и слияния PR — переход к **`4.8A.3`** (Native: Budget — план, редактирование строк, группировка и оплаты).
