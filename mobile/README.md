# Swiss Budget Mobile (React Native + Expo)

Нативное приложение Swiss Budget поверх общего финансового ядра [`../js/core/`](../js/core/index.mjs) и локального хранилища `expo-sqlite`. Работает полностью офлайн, без сервера, аккаунтов, аналитики и облачной синхронизации.

Подготовка к бета-тестированию (профили EAS, иконки, приватность, затраты, чек-лист приёмки и блокеры релиза): [docs/BETA-READINESS.md](../docs/BETA-READINESS.md).

## Что включено (по итогам Modules 4.7–4.8D)

- **Навигация (4 вкладки + хаб):** `Home`, `Budget`, `Ausgaben`, `Mehr` (переходы в `Historie`, `Sparziele`, `Einstellungen`, `Payroll Studio`) поверх нативного `PagerView` с учётом Safe Area, Android Back и клавиатуры.
- **Дизайн-система Swiss Clarity:** спокойные приподнятые карточки (`BlurView` только на плавающем хроме), векторные SVG-иконки (`react-native-svg`), графики (`Charts.js`), темы `Light` / `Dark` / `System`, inline hold-to-reverse 1000 мс и `HoldConfirmationModal`.
- **5 языков (Module 4.8D):** `DE` (по умолчанию), `FR`, `IT`, `EN`, `RU` со швейцарской финансовой терминологией, плюрализацией, интерполяцией, fallback, локализованным форматированием CHF/дат (с сохранением `Europe/Zurich`) и полным сохранением пользовательских названий категорий/операций.
- **Общее ядро без дублирования:** Metro (`metro.config.js`) подключает `../js/core/` и словари `../js/modules/` напрямую.
- **Надёжное офлайн-хранилище и резервные копии:** `expo-sqlite` (`src/storage/sqlite-store.mjs`, уникальный индекс `idx_expenses_profile_payment`, PRAGMAs, откат транзакций, точка восстановления `recoveryBackup`), нативный экспорт/импорт файлов JSON (полная копия v4 и профиль v1, `as-new`/`replace`, очистка временных файлов в `Paths.cache`, санитизация ошибок).

## Требования

- Node.js 22+ и npm.
- На телефоне установлено приложение **Expo Go** (App Store / Google Play), совместимое с **Expo SDK 58**.
- Компьютер и телефон в одной Wi-Fi сети (или флаг `--tunnel`).

## Запуск на физическом iPhone и Android (Expo Go)

1. Установи зависимости нативного приложения (корень PWA не затрагивается):

```sh
npm --prefix mobile ci
```

2. Запусти сервер разработки Expo:

```sh
npm --prefix mobile start
```

Если сеть блокирует локальное подключение, используй туннель:

```sh
npm --prefix mobile exec -- expo start --tunnel
```

3. Открой приложение на устройстве:
   - **iPhone (iOS):** наведи стандартную камеру на QR-код → нажми баннер **Expo Go**.
   - **Android:** открой **Expo Go** → **Scan QR code**.

## Будущие standalone-сборки (EAS Build)

В [eas.json](eas.json) подготовлены профили:
- `development` — internal dev-client (`developmentClient: true`, требует отдельного добавления `expo-dev-client` после завершения приёмки в Expo Go);
- `preview` — внутренняя сборка (Android APK / iOS internal);
- `production` — релизные артефакты (Android `.aab` / iOS для TestFlight).

Платные сборки, регистрация аккаунтов разработчика и публикация требуют отдельного согласования владельца (см. [../docs/BETA-READINESS.md](../docs/BETA-READINESS.md)).

## Проверки без устройства

```sh
# Unit-тесты ядра, SQLite, резервных копий, 5 языков и MVP-надёжности (из корня репозитория)
npm run test:unit

# Офлайн-экспорт Hermes-бандлов Android и iOS через Metro
EXPO_OFFLINE=1 npm --prefix mobile run export
```

Проверка офлайн-бандлов **не** заменяет ручную приёмку на физических iPhone и Android (чек-лист: [../docs/BETA-READINESS.md#8-чек-лист-приёмки-module-48d-на-физическом-устройстве-iphone-и-android](../docs/BETA-READINESS.md#8-чек-лист-приёмки-module-48d-на-физическом-устройстве-iphone-и-android)).
