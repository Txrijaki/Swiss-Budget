# Передача между сессиями

**Дата:** 22.12.2026
**База:** `main` b7e318e ([PR #19](https://github.com/Txrijaki/Swiss-Budget/pull/19))
**Ветка:** `claude/fix-mobile-dialog-position` · [PR #20](https://github.com/Txrijaki/Swiss-Budget/pull/20), без merge

## Сделано

- Причина: общий класс `.expense-sheet` прижимал диалоги к низу; отступ safe-area добавлялся и окну, и ряду кнопок.
- Все мобильные `.arctic-dialog` центрируются в Visual Viewport (`--visible-top`, `--visible-height`), высота по содержимому. Кеш PWA v28.
- Проверено в эмуляции Chromium (Pixel 7, 360 px): тесты `keyboard-dialogs` и `hold`, 10 из 10. Снимки с настройками iPhone 13 в Chromium: категория, строка бюджета, расход.

## Не проверялось

WebKit (браузер не скачивается из этой среды), физический iPhone, реальная клавиатура (имитировались `--visible-*`). Desktop-тесты не запускались; изменённые стили действуют до 1023 px.

## Осталось

Приёмка на iPhone и решение о слиянии.
