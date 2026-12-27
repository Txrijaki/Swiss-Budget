---
name: targeted-testing
description: Выбор регрессий для изменённых модулей.
---

Следуй корневому AGENTS.md. По git diff --name-only и rg -l имени API в tests/unit выбери файлы. Используй node --test --test-name-pattern="имя" tests/unit/файл.test.mjs. Для Native проверь export в mobile. Сопоставь с обязательными командами TASK.md, запиши результаты и после правок повторяй только затронутые проверки.
