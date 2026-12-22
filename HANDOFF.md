# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` a808085 ([PR #22](https://github.com/Txrijaki/Swiss-Budget/pull/22))
**Ветка:** `fix/module-4-5c-date-policy` · [PR #23](https://github.com/Txrijaki/Swiss-Budget/pull/23), без merge

## Сделано

- Зафиксирована приёмка владельцем Module 4.5B в [ROADMAP.md](ROADMAP.md).
- Определена и зафиксирована в [PROJECT.md](PROJECT.md) единая политика календарных дат: текущий день, месяц и год во всех финансовых модулях определяются по `Europe/Zurich` (`zurichDate()`), пользовательские даты хранятся как `YYYY-MM-DD` / `YYYY-MM` и форматируются через UTC (`T00:00:00Z`, `timeZone: 'UTC'`) без смещения.
- Устранены расхождения `localDate()` vs `zurichDate()`: `monthNow()` в `js/app.mjs` и все определения текущего дня/месяца в `js/modules/expenses.mjs` переведены на `zurichDate()`. Убрано ветвление по `profile.payroll?.enabled` при расчёте текущего месяца. `localDate()` в `js/modules/finance.mjs` сохранена для обратной совместимости.
- Добавлены регрессионные тесты `tests/dates.spec.js`: полночь, смена месяца и года, переходы DST (весна/осень), устройства в `America/New_York` (UTC−4) и `Asia/Tokyo` (UTC+9).
- Кеш PWA обновлён до `sbo-pwa-v32`.

## Проверено

- Chromium (`desktop-chromium`): `tests/dates.spec.js` (3/3), `tests/forecast.spec.js` (2/2), `tests/payroll.spec.js` (6/6).
- `git diff --check`.

## Ограничения и не проверялось

- WebKit и физические устройства не проверялись.
- Технические метки `createdAt` / `updatedAt` остаются в UTC (`toISOString()`) и не участвуют в финансовых расчётах.
