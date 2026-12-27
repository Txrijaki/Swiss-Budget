---
name: code-search
description: Поиск реализации, вызовов и тестов без полного обхода дерева.
---

Следуй корневому AGENTS.md. Начни с индекса git ls-files -- mobile/src js/core tests/unit. Сузь rg -n -F по имени функции в выбранных путях, прочти строки через sed -n. Сверь git diff -U3 и git diff --cached. Исключай node_modules, dist, build и логи.
