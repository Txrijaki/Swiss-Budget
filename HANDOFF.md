# 27.12.2026 · 4.8A.3
main d89c3d21ac2090a9b94f3ec539001a9987a6c99b → feat/module-4-8a3-native-budget
[Предыдущий этап](docs/history/HANDOFF-4.8A.2.md) merged #29, приёмка неизвестна.
Реализованы BudgetScreen, budget.mjs и подключение App.js. См. результаты ниже.

## Передача на ревью
- BudgetScreen.js хранит месяц отдельно от Home. Текущий отчёт использует period из App.js, история — readMonth и dashboard. Оплаты уже в раппенах. changeBudget меняет копию активного профиля и архивирует категории по правилам js/app.mjs. Metro подключает общие словари. PWA, sw.js, ядро и схема не изменены.
- Node 24.22.3, npm ci в корне и mobile с кешем /tmp/npm. Целевые Native Budget в tests/unit/sqlite-store.test.mjs прошли после исправления onboarding в фикстуре rollover. npm run test:unit 12/12. В mobile npm run export создал оба Hermes-бандла после разрешения записи ~/.expo. Полная браузерная матрица не запускалась.
- Встроенные Git, gh, rg и GitHub доступны. Новых пакетов, плагинов и серверов MCP нет. Для воспроизведения открыть корень ветки в Codex с поддержкой .agents/skills или использовать указатель .agent/rules/swiss-budget.md в Antigravity. Пять инструкций читаются и вручную как Markdown, правила в AGENTS.md. Автозагрузка в Antigravity не проверялась.
- Блокеров реализации нет. Выбор месяца и дня пошаговый, вместо SVG используются символы. Жесты, клавиатура, форматирование и прокрутка требуют устройства. Приёмка 4.8A.3 и merge не выполнены.
- Далее открыть ветку PR в Expo Go на iPhone через cd mobile && npm start и пройти TASK.md. Уточнить состояние PR через gh pr view feat/module-4-8a3-native-budget. Не переходить к следующему этапу.
- git diff --cached --check прошёл. Состав изменений проверен.
