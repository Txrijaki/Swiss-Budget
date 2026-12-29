# 4.8A.4 Functional Parity

База `ef2c2d7`, ветка `feat/module-4-8a4-functional-parity`. PR #30–32 merged, полный чеклист 4.8A.3 на iPhone подтверждён владельцем. Консолидация отмечена завершённой в TASK.md.

Подзадача A в работе. Эталон журнала и регулярных операций в js/modules/expenses.mjs, управление категориями в js/app.mjs (renderSettingsCategories, saveCategory, archiveCategory). Цели следующих подзадач в ROADMAP.md. Итоговые проверки предстоят.

A реализована в `d2cf394`. ExpensesScreen читает SQLite с защитой от устаревшего ответа. Сводные карточки за начальный месяц, журнал и фильтры за диапазон, как в PWA. NativeForm используется в модальных формах. CategorySettings сохраняет категорию и связанную бюджетную строку атомарно через существующий saveCategory. Целевой тест Native journal прошёл, JSX и diff проверены. Проверка iPhone предстоит.

Далее B. Источники — js/modules/dashboard-view.mjs (layout, paint), js/app.mjs (renderDashboard, paintDashboard, маршруты), js/core/dashboard.mjs (dashboard и comparison). Для истории использовать readMonth, текущий срез уже есть в App.js. В переходы передавать месяц, категорию, ID операции и тип фильтра. Подзадачи C и D не начаты.

B реализована в следующем commit после A. home.mjs строит текущий снимок и читает историю через readMonth. HomeScreen использует dashboard в выбранном режиме и Gesamt для прогноза, comparison для сравнения. App передаёт контекст drill-down в BudgetScreen и ExpensesScreen. Настройки порядка и видимости хранятся в profile.dashboard. Целевой тест Native Home прошёл. Cashflow показан числами до SVG в 4.8B. Далее C по js/app.mjs и js/modules/month-view.mjs.

B commit `631b0ff`. C реализована в следующем commit. PlanningScreens заменяет заглушки Historie/Sparziele, операции истории сохраняются по profileId и месяцу. Редактор снимка сохраняет исходные реквизиты, доходные планы и оплаченные факты, изменяет только исторический план. ETA использует summarizeMonth. Целевой тест Native history прошёл. Данные графиков отображаются списком до 4.8B. Далее D: js/app.mjs (salaryMode, reset, Information), js/modules/payroll-view.mjs (sourcesInfo), SettingsScreen и PayrollEditor.
