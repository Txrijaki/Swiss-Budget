# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` b655002 (PR #24) + `feat/module-4-6-financial-core` 64640c3 (PR #25)
**Ветка:** `feat/module-4-8a1-payroll-profiles` · [PR #26](https://github.com/Txrijaki/Swiss-Budget/pull/26), без merge

## Сделано

- В [ROADMAP.md](ROADMAP.md) Module 4.8 разделён на подэтапы `4.8A.1`–`4.8A.3`, `4.8B`, `4.8C`; зафиксирован статус отложенной ручной приёмки Module 4.7.
- Перенесён полный редактор Swiss Payroll Engine в Native ([mobile/src/components/PayrollEditor.js](mobile/src/components/PayrollEditor.js)) без дублирования формул (`js/core/`):
  - включение/выключение по профилю, выбор тарифного года (`2026`/`2027`) и месяца предпросмотра с сохранением черновиков по годам;
  - выбор любого из 26 кантонов ([mobile/src/components/CantonPicker.js](mobile/src/components/CantonPicker.js)), год рождения, `referenceMonth` (`YYYY-MM`), режимы налогообложения (`ordinary`/`withholding`/`mixed`), обычный налог и зачёт Quellensteuer;
  - до 30 источников дохода (`employee`/`apprentice`/`self`/`pension`), Brutto ↔ Netto (`gross`/`net`), 13-я зарплата (`extraMonth`), расширенные параметры (`hours`, `withholding`, `extraTax`, ручные удержания `ahvIveo`/`alv`/`bvg`/`nbu`/`other` и сброс к авторасчёту, флаги `smallExempt`/`retirementAllowance`/`selfMinimumCovered`);
  - живой предпросмотр расчёта (`payrollForMonth`), статусы удержаний, налоговый резерв и предупреждение о неполном бюджете на Home и в Payroll.
- Перенесены 3-шаговый onboarding ([mobile/src/components/OnboardingFlow.js](mobile/src/components/OnboardingFlow.js): Профиль → Доход с расчётом нетто → Стиль бюджета) и полное управление профилями ([mobile/src/screens/SettingsScreen.js](mobile/src/screens/SettingsScreen.js): создание, переключение, редактирование всех полей и базовой модели дохода, удаление профиля с каскадной очисткой в SQLite).
- Добавлен unit-тест [tests/unit/mobile-payroll-profiles.test.mjs](tests/unit/mobile-payroll-profiles.test.mjs) на файловой SQLite БД (`node:sqlite`): многоисточниковый Payroll, 13-я зарплата, Brutto ↔ Netto, налоговый резерв, неполный бюджет, холодный перезапуск и каскадное удаление профиля.

## Проверено

- `npm run test:unit` (Node 22, без браузера): **7/7 passed** (855 мс).
- `cd mobile && npm run export`: **Android** (665 модулей, `.hbc` 1.9 MB) и **iOS** (667 модулей, `.hbc` 1.8 MB) собраны без ошибок.
- `git diff --check`.

## Ограничения и не проверялось

- Проверка на физических iPhone и Android через Expo Go не выполнялась.
- Корень PWA и `sw.js` не изменялись.
- Следующий подэтап: `4.8A.2` (Budget, операции и регулярные платежи в Native).
