# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` 584fcb2 ([PR #20](https://github.com/Txrijaki/Swiss-Budget/pull/20))
**Ветка:** `claude/module-4-5a-forecast` · [PR #21](https://github.com/Txrijaki/Swiss-Budget/pull/21), без merge

## Сделано

Module 4.5A: прогноз считает оплаченное по факту, неоплаченное по плану. Кеш PWA v29. Зафиксирована приёмка Module 4.4E.

## Проверено

Desktop Chromium: `forecast.spec.js` (2) и `income.spec.js` проходят.

## Известные проблемы (не исправлялись)

- На main 584fcb2 падают `dashboard.spec.js` (сценарии «Budget payment is unique…» и «archived category…») и два сценария `dashboard.mobile.spec.js`. Из-за этого обновлённое ожидание прогноза в первом из них не выполнялось.
- Переход из диаграммы Gesamt в журнал фильтрует по прежним типам записей, поэтому сумма журнала может отличаться от суммы категории.

## Не проверялось

WebKit, физические устройства. Приёмка исправления диалогов (PR #20) на iPhone не зафиксирована.
