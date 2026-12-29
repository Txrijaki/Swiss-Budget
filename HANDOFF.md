# 4.8A.4 Functional Parity

База main `ef2c2d7`, ветка `feat/module-4-8a4-functional-parity`. PR #30–32 merged. Владелец подтвердил полный чеклист 4.8A.3 на физическом iPhone и разрешил 4.8A.4. Объём 4.8A.4 и чеклист в TASK.md.

- A · `d2cf394`. ExpensesScreen читает диапазон через readPeriod и использует filterJournal. CategorySettings сохраняет категорию и её расходную бюджетную строку через saveCategory.
- B · `631b0ff`. HomeScreen и home.mjs используют dashboard/comparison, readMonth и фильтры переходов. Настройки порядка и видимости хранятся в profile.dashboard.
- C · `67ff9f3`. PlanningScreens и history.mjs сохраняют историю, цели и исторические снимки. Снимок сохраняет доходные планы и фактические оплаты. ETA использует summarizeMonth.
- D · последний commit с сообщением `feat(mobile): complete native profile and settings parity`. SettingsScreen, SettingsInfo, PayrollEditor и OnboardingFlow покрывают параметры, конвертацию, оформление, источники и помощь. App использует HoldConfirmationModal и SQLite replace для полного сброса. nativeUi хранит параметры оформления, режим стекла и предпочтение свайпов.

Все четыре целевых теста прошли. Общий npm run test:unit — 16/16. Expo export с EXPO_OFFLINE=1 создал Hermes-бандлы iOS и Android. git diff --check прошёл. Полная браузерная матрица не запускалась. Изменения PWA и платные EAS-сервисы не потребовались.

Ограничения 4.8B · SVG-графики, финальное оформление, жесты свайпа и анимации. Сейчас данные графиков доступны в числовом виде. Ввод дат в формах журнала, Home и Historie текстовый с проверкой. Физическая проверка 4.8A.4, приёмка и merge ожидаются.

Следующее действие · открыть ветку PR на физическом iPhone в Expo Go через `cd mobile && npm start` и пройти TASK.md. Зафиксировать результаты и решение владельца в PR. Остановиться до решения владельца.
