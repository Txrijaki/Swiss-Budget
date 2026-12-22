# Текущая задача: Module 4.5A · Прогноз и оплаченные планы

**Статус:** исправлено, ожидает приёмки владельца.

## Цель

Оплаченные регулярные расходы не выпадают из прогноза после удаления или изменения плана. Правила: [решение 0005](docs/decisions/0005-forecast-paid-amounts.md).

## Разрешённые файлы

`js/modules/dashboard.mjs`, `js/modules/expenses.mjs`, `js/modules/expense-labels.mjs`, пояснение в `js/modules/i18n.mjs`, `sw.js`, тесты прогноза и Dashboard, связанная документация.

## Проверки

`tests/forecast.spec.js`, `tests/income.spec.js`, `tests/dashboard.spec.js` (desktop Chromium), `tests/dashboard.mobile.spec.js` (android-pixel-7, android-360), `git diff --check`. Полная матрица не нужна.

## Критерий остановки

Отдельный PR без merge. Следующий этап (4.5B) начинать только по поручению.
