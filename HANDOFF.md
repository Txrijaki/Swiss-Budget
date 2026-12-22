# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` 09ab445 ([PR #21](https://github.com/Txrijaki/Swiss-Budget/pull/21))
**Ветка:** `fix/module-4-5b-payroll-ahv` · [PR #22](https://github.com/Txrijaki/Swiss-Budget/pull/22), без merge

## Сделано

- Зафиксирована приёмка владельцем всех модулей до 4.5A включительно в [ROADMAP.md](ROADMAP.md) с сохранением технических ограничений (автоматические налоги Module 3, физический iPhone Module 4.4C).
- Module 4.5B ([Issue #7](https://github.com/Txrijaki/Swiss-Budget/issues/7)): в `js/modules/payroll.mjs` обновлены версии правил до `ch-2026.3` и `ch-2027.3`, добавлено округление базы самозанятого вниз до CHF 100 (AHVG Art. 8 Abs. 1), потолок Mindestbeitrag (CHF 530 в 2026, CHF 541 в 2027) при доходе ниже нижней границы шкалы после Referenzalter (KSR Rz 3012, AHVV Art. 21 Abs. 2) и раздельный расчёт переходного года достижения Referenzalter (KSR Rz 3013.6–3013.7) без переноса неиспользованного Freibetrag на период до Referenzalter.
- Добавлены контрольные примеры и регрессионные тесты в `tests/payroll.spec.js` (2026/2027, отказ от Freibetrag, переходный год ниже и выше нижней границы шкалы, когорты 1961–1964, обратный расчёт Brutto ↔ Netto); обновлены проверки версий в `tests/payroll.mobile.spec.js`.
- Кеш PWA обновлён до `sbo-pwa-v31`.

## Проверено

- Chromium (`desktop-chromium`): `tests/payroll.spec.js` (6/6).
- Chromium (`android-pixel-7`, `android-360`): `tests/payroll.mobile.spec.js` (2/2).
- `git diff --check`.

## Ограничения и не проверялось

- WebKit и физические устройства не проверялись.
- Issue #7 оставлен открытым до проверки и слияния PR владельцем.
- Оценка самозанятых в `payroll.mjs` остаётся упрощённой моделью (`estimate`) от введённого месячного брутто без Aufrechnung (WSN Rz 1170) и вычета процентов на собственный капитал; итоговый годовой взнос округляется до раппена и распределяется по 12 месяцам (официальные таблицы Ausgleichskassen округляют до 5 раппенов / кратно 12).
