# Архитектура

Сверено с кодом main на 22.12.2026 (e3278c0): статические и динамические импорты, `sw.js`, `storage.mjs`, `state.mjs`.

## Общая схема

Статическое PWA без сборки и сервера данных. `index.html` подключает CSS (`app.css`, `arctic.css`, `premium.css`, `mobile.css`) и `js/app.mjs`. Клиентских зависимостей нет.

## Модули в `js/modules/`

| Слой | Модуль | Назначение | Импортирует |
|---|---|---|---|
| Расчёты | `payroll-tax` | налоговый резерв, Quellensteuer | — |
| | `payroll` | зарплата и удержания | payroll-tax |
| | `finance` | суммы в раппенах, даты, строки бюджета | payroll, payroll-tax |
| | `months` | снимки месяцев, факт и план | finance, payroll |
| | `dashboard` | режимы и сравнение | finance, months |
| Данные | `state` | профиль, миграции, формат копий | finance, months, payroll |
| | `storage` | IndexedDB, перенос из localStorage | finance, months, state |
| Тексты и значки | `i18n`, `icons` | DE/RU, SVG | — |
| | `expense-labels` | категории и подписи | icons, finance, i18n, payroll |
| UI | `dashboard-view` | Home, диаграммы | finance, expense-labels, i18n, dashboard, payroll-view |
| | `month-view` (ленивая загрузка) | редактор истории | expense-labels, finance, i18n, months, payroll-view, payroll |
| | `expenses` (ленивая загрузка) | журнал операций | months, arctic-view, expense-labels, finance, i18n, mobile-shell |
| | `payroll-view` | форма и сводка зарплаты | payroll, i18n |
| | `arctic-view` | подтверждение удержанием, график накоплений | i18n, expense-labels |
| | `mobile-shell` | навигация, свайпы, отклик | — |

`app.mjs` связывает формы, экраны и хранилище.

**Граница:** модули расчётов не обращаются к `document` и `window`. Сохраняй это: на этом строится план общего ядра (Module 4.6 в [ROADMAP.md](ROADMAP.md)).

## Данные и совместимость

- IndexedDB `swiss-budget-expenses`, версия 3; хранилища `state`, `expenses`, `categories`, `months`.
- Уникальный индекс `profilePayment` (профиль, план, месяц) не допускает двойной оплаты. Для строки Budget ID плана имеет вид `budget:<id строки>`.
- Журнал читает по индексу профиля и даты, регулярные записи по индексу профиля, типа и даты.
- Сохранение подтверждается завершением транзакции; ревизия защищает от записи из устаревшей вкладки (`ConflictError`). Импорт и сброс заменяют данные одной транзакцией.
- Удаление профиля удаляет его историю, расходы и категории.
- Копия JSON: версия 4 (`BACKUP_VERSION`); версии 2, 3 и прежние форматы поддерживаются.
- Старое состояние `localStorage.sbo_v2` переносится в IndexedDB и удаляется после успешной транзакции. Если старая версия перезаписала плановую сумму регулярным расходом, восстановить прежнюю сумму нельзя.
- Настройки оформления хранятся в localStorage с префиксом `sbo-`.
- Открытая вкладка старой версии может задержать обновление IndexedDB.

## Офлайн

`sw.js` кеширует явный список `APP_SHELL`; имя кеша на дату сверки `sbo-pwa-v27`. Новый ресурс добавляется в список, при изменении ресурсов имя кеша меняется. `swiss-budget-optimizer-pwa.zip` в корне относится к старой версии.

## Связанное

[Решения](docs/decisions/README.md) · [Нативная оболочка](MOBILE-READINESS.md) · [Прежнее описание](docs/history/PROJECT-architecture-2026-12.md)
