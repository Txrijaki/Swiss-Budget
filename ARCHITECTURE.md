# Архитектура

Сверено с кодом на 29.12.2026 (база `main` `d60de7e` + Module 4.8D): статические и динамические импорты, `js/core/`, `sw.js`, `storage.mjs`, `state.mjs`, `mobile/src/i18n/`.

## Общая схема

Статическое PWA без сборки и сервера данных. `index.html` подключает CSS (`app.css`, `arctic.css`, `premium.css`, `mobile.css`) и `js/app.mjs`. Клиентских зависимостей нет.

Финансовые вычисления, валидация, доменные операции и контракт хранилища вынесены в платформонезависимое ядро `js/core/` (ESM, без обращений к `window`, `document`, `localStorage` и `indexedDB`). Ядро используется напрямую текущей PWA и предназначено для переиспользования в React Native / Expo (Module 4.7).

## Общее финансовое ядро (`js/core/`)

Точка входа публичного API: `js/core/index.mjs`.

| Модуль | Назначение и публичный API | Импортирует |
|---|---|---|
| `payroll-tax` | налоговый резерв и Quellensteuer (`unavailableTax`, `withholdingTax`, `ordinaryTax`, `taxReserve`) | — |
| `payroll` | расчёт зарплаты и соцотчислений 2026–2027, Brutto ↔ Netto, Referenzalter (`CANTONS`, `YEARS`, `TYPES`, `DEDUCTIONS`, `RESERVE_ID`, `defaultSource`, `defaultPayrollYear`, `validPayrollYear`, `payrollForMonth`, `validPayrollSnapshot`) | `payroll-tax` |
| `finance` | суммы в раппенах, валидация дат, Serafe, базовый бюджет и сводка месяца (`BASE`, `MODELS`, `ALV_RATE`, `MAX_CHF`, `safeNum`, `cents`, `localDate`, `validMonth`, `validDate`, `estimateBvg`, `deductionsFor`, `calculatePayroll`, `monthlySerafe`, `budgetRows`, `summarizeMonth`) | `payroll`, `payroll-tax` |
| `months` | календарные периоды `Europe/Zurich`, снимки, перенос и агрегация доходов/расходов (`zurichDate`, `payrollKeys`, `nextMonth`, `budgetCategory`, `snapshot`, `carrySnapshot`, `isIncome`, `incomeTotals`, `expenseTotals`, `monthTotals`) | `finance`, `payroll` |
| `dashboard` | режимы Aktuell / Budget / Gesamt (прогноз), рейтинги и сравнение (`previousMonth`, `difference`, `dashboard`, `comparison`) | `finance`, `months` |
| `state` | профили, языковые константы, миграции и формат резервных копий JSON v2–v4 (`SUPPORTED_LANGS`, `DEFAULT_LANG`, `normalizeLang`, `DEFAULT_PROFILE_NAMES`, `DEFAULT_GOAL_NAMES`, `RECOVERED_PROFILE_NAMES`, `BACKUP_VERSION`, `BackupError`, `LEGACY_KEY`, `limits`, `profileNumber`, `newProfile`, `newState`, `migrateLegacy`, `decodeBackup`) | `finance`, `months`, `payroll` |
| `backup` | конверты полной копии v4 и отдельного профиля v1, разбор с BOM, предпросмотр, детект конфликтов и безопасный ремап ID `as-new`/`replace` (`parseBackupJson`, `buildFullBackupEnvelope`, `buildProfileBackup`, `decodeProfileBackup`, `inspectBackup`, `planProfileImport`) | `months`, `state` |
| `operations` | чистые доменные правила журнала, оплат, периодов и rollover (`ConflictError`, `matchesJournalType`, `filterJournal`, `groupRecurringByCategory`, `buildPeriodView`, `buildMonthReport`, `validateExpenseWrite`, `validatePaymentDate`, `resolvePaymentSchedule`, `buildPaymentRecord`, `planRolloverMonths`, `missingSnapshotsForProfile`) | `finance`, `months` |
| `memory-store` | эталонный платформонезависимый адаптер хранилища в памяти (`createMemoryStore`), реализующий контракт хранилища для тестов без браузера и прототипов | `months`, `state`, `operations` |

### Контракт адаптера хранилища

Любой платформенный адаптер хранилища (IndexedDB в PWA `js/modules/storage.mjs`, `createMemoryStore` в ядре, `expo-sqlite` в мобильном приложении `mobile/src/storage/sqlite-store.mjs`) реализует единый интерфейс:

- свойства `state`, `observedMonth`;
- асинхронные операции `rollover()`, `save(nextState)`, `readPeriod(profileId, month, end?)`, `saveExpense(item, editing?)`, `confirmPayment(profileId, month, scheduleId, date)`, `undoPayment(profileId, id)`, `saveCategory(item, nextState)`, `removeExpense(profileId, id)`, `removeProfile(profileId, nextState)`, `backup()`, `readMonth(profileId, month)`, `saveMonth(base)`, `replace(state, expenseData, months?, observedMonth?)`.

Адаптер отвечает только за транзакционность, индексы и физическое хранение; все правила валидации, изоляции, расчёта периодов и подтверждения оплат делегируются в `js/core/operations.mjs`.

## Мобильное приложение (`mobile/`, Modules 4.7–4.8D)

Изолированный проект React Native + Expo в `mobile/` с собственными зависимостями (`mobile/package.json`), не влияющий на статическую публикацию PWA в корне репозитория ([решение 0006](docs/decisions/0006-mobile-expo-structure.md)).

- `mobile/metro.config.js` подключает `js/core/` напрямую через `watchFolders` и поддержку `.mjs` (без копирования кода).
- `mobile/src/storage/sqlite-store.mjs` реализует контракт хранилища поверх `expo-sqlite` (`meta`, `expenses`, `categories`, `months` с уникальным частичным индексом `idx_expenses_profile_payment` по `(profileId, scheduleId, paymentMonth)`). В 4.8C добавлены best-effort PRAGMAs (`busy_timeout=5000`, `WAL`, `synchronous=NORMAL`), откат in-memory `state`/`observedMonth` при ошибке транзакции, сериализация чтений (`readSerialized`), проверка целостности `meta.state` при старте, `INSERT` (без тихой перезаписи) при создании расхода, точка восстановления `recoveryBackup` в `meta` и транзакционные методы `exportFullBackup`, `exportProfileBackup`, `importFullBackup`, `importProfileBackup`, `getRecoveryInfo`, `restoreRecoverySnapshot` (без изменения схемы таблиц SQLite). В 4.8D в `importProfileBackup` (`as-new`) добавлена замена нетронутой пустой стартовой заглушки профиля при первом запуске (`!onboarded`, 1 профиль без записей).
- Нативный UI (`mobile/App.js`, `mobile/src/shell-helpers.mjs`, `mobile/src/screens/{HomeScreen,BudgetScreen,ExpensesScreen,MoreScreen,SettingsScreen,PlanningScreens}.js`, `mobile/src/components/{GlassCard,CantonPicker,OnboardingFlow,PayrollEditor,HoldConfirmationModal,ProfileSwitcherModal,FeedbackOverlay,BackupSheet,LanguagePickerSheet,SettingsInfo}.js`) использует `expo-blur`, `react-native-safe-area-context`, `expo-haptics`, `AppState`, `BackHandler` и токены Swiss Clarity (Light/Dark/System, DE/FR/IT/EN/RU, CHF). Инструкция запуска: [mobile/README.md](mobile/README.md).
- В 4.8A.3 Metro также видит `js/modules` для импорта словарей `i18n.mjs` и `expense-labels.mjs` без DOM. `mobile/src/budget.mjs` адаптирует `readMonth` к `dashboard` и применяет изменения плана к копии `store.state` перед `save`. Выбранный месяц Budget локален экрану. Схема SQLite не менялась.
- В 4.8A.4 Native Journal использует SQLite `readPeriod` и общий `filterJournal`. Home строит отчёты текущего и исторического месяца через `dashboard`/`comparison`. Historie сохраняет записи по профилю и месяцу и редактирует снимки через `readMonth`/`saveMonth`. Фактические платежи остаются отдельными записями с существующим уникальным индексом.
- Порядок Home хранится в `profile.dashboard`. Режим оформления (`appearance`) хранится в `nativeUi` в локальном состоянии SQLite и с 4.8C сохраняется в полных/профильных резервных копиях (при отсутствии в PWA-копиях остаётся `undefined`). Сброс использует транзакционную замену данных с пустыми журналом, категориями, снимками и очисткой `recoveryBackup`.
- В 4.8B (`Premium Product Experience` + **Swiss Clarity**) добавлены `react-native-svg` (`15.16.0`), `expo-linear-gradient` (`~58.0.4`) и `react-native-pager-view` (`9.0.7`), совместимые с Expo Go SDK 58 (без WebView, без Reanimated/Gesture Handler). Выделены чистые модули `mobile/src/{haptics-logic,date-picker-logic,charts-logic,gesture-logic,hold-payment-logic}.mjs`, `Icons.js`, `Charts.js`, `DesignSystem.js`, `PaymentHoldButton.js`, `DatePickerSheet.js`, подмаршрут `'payroll'` и 4-вкладочный `PagerView`.
- В 4.8C (`Data & Reliability`) добавлены Expo SDK 58 пакеты `expo-file-system` (`~58.0.18`), `expo-sharing` (`~58.0.25`, config plugin в `mobile/app.json`), `expo-document-picker` (`~58.0.5`), чистые хелперы `mobile/src/backup-helpers.mjs`, нативный адаптер `mobile/src/backup-io.js` (SDK 58 `File`/`Paths` API) и `mobile/src/components/BackupSheet.js` (`BackupExportSheet`, `BackupImportSheet` с превью, детектом конфликтов, `as-new`/`replace` и `HoldConfirmationModal` на перезапись). Импорт также доступен с шага 1 `OnboardingFlow`.
- В 4.8D (`Localization & Beta`) добавлена 5-язычная архитектура `mobile/src/i18n/{engine.mjs,cantons.mjs,index.mjs,locales/{de,fr,it,en,ru}.mjs}` (re-export `mobile/src/i18n.js`) с fallback на `de`, интерполяцией, `Intl.PluralRules` плюрализацией, локализованным форматированием CHF/дат (UTC / `Europe/Zurich`) и компонентом `LanguagePickerSheet.js`; в `mobile/src/backup-helpers.mjs` добавлены `isTemporaryBackupFilename()` и `sanitizeErrorDetail()`, в `mobile/src/backup-io.js` — `cleanupTemporaryBackupFiles()` (SDK 58 `Directory(Paths.cache)`); в `mobile/app.json` добавлены `buildNumber`, `versionCode`, `ITSAppUsesNonExemptEncryption: false` и `privacyManifests`; создан `mobile/eas.json` (`development`/`preview`/`production`) и документ готовности к бете [docs/BETA-READINESS.md](docs/BETA-READINESS.md).

## Адаптеры и UI PWA в `js/modules/`

| Слой | Модуль | Назначение | Импортирует |
|---|---|---|---|
| Совместимость | `payroll-tax`, `payroll`, `finance`, `months`, `dashboard`, `state` | реэкспорт из `js/core/` для обратной совместимости импортов PWA | `../core/*` |
| Адаптер БД | `storage` | адаптер IndexedDB и перенос из `localStorage` | `../core/months`, `../core/state`, `../core/operations` |
| Тексты и значки | `i18n`, `icons` | общие словари DE/FR/IT/EN/RU и `money()` (UI PWA сохраняет DE/RU), SVG | `../core/state` |
| | `expense-labels` | категории и подписи (5 языков) | `icons`, `finance`, `i18n`, `payroll` |
| UI | `dashboard-view` | Home, диаграммы | `finance`, `expense-labels`, `i18n`, `dashboard`, `payroll-view` |
| | `month-view` (ленивая загрузка) | редактор истории | `expense-labels`, `finance`, `i18n`, `months`, `payroll-view`, `payroll` |
| | `expenses` (ленивая загрузка) | UI журнала операций; фильтрацию и итоги делегирует `../core/operations` | `../core/operations`, `months`, `arctic-view`, `expense-labels`, `finance`, `i18n`, `mobile-shell` |
| | `payroll-view` | форма и сводка зарплаты | `payroll`, `i18n` |
| | `arctic-view` | подтверждение удержанием, график накоплений | `i18n`, `expense-labels` |
| | `mobile-shell` | навигация, свайпы, отклик | — |

`app.mjs` связывает формы, экраны и адаптер хранилища.

**Граница:** модули в `js/core/` не обращаются к `document`, `window`, `localStorage`, `indexedDB` и другим браузерным API. Проверка выполняется без браузера командой `npm run test:unit` (`tests/unit/core.test.mjs`).

## Данные и совместимость

- IndexedDB `swiss-budget-expenses`, версия 3; хранилища `state`, `expenses`, `categories`, `months`.
- Уникальный индекс `profilePayment` (профиль, план, месяц) не допускает двойной оплаты. Для строки Budget ID плана имеет вид `budget:<id строки>`.
- Журнал читает по индексу профиля и даты, регулярные записи по индексу профиля, типа и даты.
- Сохранение подтверждается завершением транзакции; ревизия защищает от записи из устаревшей вкладки (`ConflictError`). Импорт и сброс заменяют данные одной транзакцией.
- Удаление профиля удаляет его историю, расходы и категории.
- Полная копия JSON: версия 4 (`BACKUP_VERSION`), `kind: 'full'`, совместима с PWA и Native; версии 2, 3 и прежние форматы поддерживаются с миграцией. Копия отдельного профиля: `kind: 'profile'`, `version: 1`, `backupVersion: 4`. `decodeBackup(backup, now?)` возвращает типизированный `BackupError`.
- Старое состояние `localStorage.sbo_v2` переносится в IndexedDB и удаляется после успешной транзакции. Если старая версия перезаписала плановую сумму регулярным расходом, восстановить прежнюю сумму нельзя.
- Настройки оформления PWA хранятся в localStorage с префиксом `sbo-`.
- Открытая вкладка старой версии может задержать обновление IndexedDB.

## Офлайн

`sw.js` кеширует явный список `APP_SHELL` (включая все модули `js/core/*.mjs`, в т.ч. `backup.mjs`); имя кеша `sbo-pwa-v35`. Новый ресурс добавляется в список, при изменении ресурсов имя кеша меняется. `swiss-budget-optimizer-pwa.zip` в корне относится к старой версии.

## Связанное

[Решения](docs/decisions/README.md) · [Готовность к бете](docs/BETA-READINESS.md) · [Нативная оболочка](MOBILE-READINESS.md) · [Прежнее описание](docs/history/PROJECT-architecture-2026-12.md)
