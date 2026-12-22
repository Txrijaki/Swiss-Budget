# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` 584fcb2 ([PR #20](https://github.com/Txrijaki/Swiss-Budget/pull/20))
**Ветка:** `claude/module-4-5a-forecast` · [PR #21](https://github.com/Txrijaki/Swiss-Budget/pull/21), без merge

## Сделано

- Module 4.5A: прогноз считает оплаченное по факту, неоплаченное по плану ([решение 0005](docs/decisions/0005-forecast-paid-amounts.md)). Зафиксирована приёмка Module 4.4E.
- Фильтр `total` в журнале (`js/modules/expenses.mjs`) теперь включает подтверждённые платежи `recurring-payment` и скрывает только оплаченные записи `recurring` (по `scheduleId`), чтобы сумма журнала при переходе из категории Gesamt совпадала с диаграммой без двойного учёта. Обновлены подписи `combinedFilter` DE/RU (`js/modules/expense-labels.mjs`).
- Диагностированы 4 ранее падавших теста Dashboard — все вызваны устаревшими ожиданиями после прошлых изменений UI (`7e15f63`, `6e6ff47`, `holdConfirmation` 4.4D и inline SVG-иконки категорий), а не дефектами расчёта. Тесты обновлены без ослабления проверок; в `category drill-down` добавлена регрессия оплаты регулярного плана в режиме Gesamt.
- Кеш PWA обновлён до `sbo-pwa-v30`.

## Проверено

- Chromium (`desktop-chromium`): `forecast.spec.js` (2/2), `income.spec.js` (1/1), `dashboard.spec.js` (8/8).
- Chromium (`android-pixel-7`, `android-360`): `dashboard.mobile.spec.js` (4/4).
- `git diff --check` и проверка слияния PR #21 (`MERGEABLE`, `CLEAN`, без merge).

## Ограничения и не проверялось

- WebKit и физические устройства не проверялись.
- Приёмка исправления диалогов (PR #20) на iPhone не зафиксирована.
- Для многомесячного диапазона в журнале фильтр `total` сопоставляет `scheduleId` по всему выбранному периоду; перенесённые из прошлых месяцев неоплаченные планы в журнале не отображаются (существующее поведение `monthRows`).
