# Текущая задача: Module 4.5B · Payroll и AHV

**Статус:** исправлено, ожидает приёмки владельца.

## Цель

Проверить и исправить подтверждённые случаи [Issue #7](https://github.com/Txrijaki/Swiss-Budget/issues/7) для самозанятых после Referenzalter и в переходном году достижения Referenzalter на 2026–2027 годы по официальным правилам BSV KSR, AHVG и AHVV.

## Разрешённые файлы

`js/modules/payroll.mjs`, `sw.js`, `tests/payroll.spec.js`, `tests/payroll.mobile.spec.js`, связанная документация (`TASK.md`, `HANDOFF.md`, `ROADMAP.md`, `docs/history/PROJECT-log.md`).

## Проверки

`tests/payroll.spec.js` (`desktop-chromium`), `tests/payroll.mobile.spec.js` (`android-pixel-7`, `android-360`), `git diff --check`. Полная матрица не нужна.

## Критерий остановки

Отдельная ветка и PR без merge. Issue #7 не закрывается до проверки и слияния владельцем. Следующий этап (4.5C) начинать только по поручению.
