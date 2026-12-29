# Готовность к бета-тестированию (Module 4.8D)

> **Статус:** подготовка конфигурации и документации завершена в ветке `feat/module-4-8d-localization-beta`. Внешние аккаунты не регистрировались, платные сборки EAS не запускались, приложение не публиковалось. Совместимость с **Expo Go (SDK 58)** сохранена для текущей приёмки владельцем.

---

## 1. Конфигурация приложения, идентификаторы и версионирование

| Параметр | Значение | Файл |
|---|---|---|
| Имя приложения | `Swiss Budget` | [mobile/app.json](../mobile/app.json) |
| Slug | `swiss-budget` | [mobile/app.json](../mobile/app.json) |
| Версия приложения | `0.1.0` | [mobile/app.json](../mobile/app.json), [mobile/package.json](../mobile/package.json) |
| iOS Bundle Identifier | `ch.swissbudget.app` | [mobile/app.json](../mobile/app.json) |
| iOS Build Number | `1` | [mobile/app.json](../mobile/app.json) |
| Android Package | `ch.swissbudget.app` | [mobile/app.json](../mobile/app.json) |
| Android Version Code | `1` | [mobile/app.json](../mobile/app.json) |
| Expo SDK / RN / React | `~58.1.4` / `0.88.2` / `19.3.0` | [mobile/package.json](../mobile/package.json) |
| Config Plugins | `expo-sqlite`, `expo-sharing` | [mobile/app.json](../mobile/app.json) |
| Ориентация | `portrait` | [mobile/app.json](../mobile/app.json) |
| Тема ОС | `automatic` (в приложении: `Light` / `Dark` / `System`) | [mobile/app.json](../mobile/app.json) |
| Android Edge-to-Edge | `true` | [mobile/app.json](../mobile/app.json) |
| Export Compliance (iOS) | `ITSAppUsesNonExemptEncryption: false` | [mobile/app.json](../mobile/app.json) |
| Privacy Manifest (iOS) | `NSPrivacyTracking: false`, пустые `TrackingDomains` / `CollectedDataTypes` / `AccessedAPITypes` | [mobile/app.json](../mobile/app.json) |

Идентификаторы `ch.swissbudget.app` сохранены без изменений. Перед публикацией необходимо подтвердить уникальность `ch.swissbudget.app` в Apple Developer Portal и Google Play Console (а также право на бренд/домен).

### Экспортные требования и проверка графических ресурсов

Проверка текущих файлов в корне репозитория (`file`):

- `icon-512.png`: **512×512, 8-bit/color RGBA** (есть альфа-канал).
- `icon-maskable-512.png`: **512×512, 8-bit/color RGBA** (используется как `android.adaptiveIcon.foregroundImage` на фоне `#101a29`).

| Ресурс | Требование магазина | Текущее состояние | Блокер |
|---|---|---|---|
| iOS App Icon (App Store / TestFlight) | **1024×1024 PNG, RGB без альфа-канала** | Только `512×512 RGBA` | **Да** — нужно подготовить 1024×1024 RGB |
| iOS / Android Splash Screen | Рекомендуется вектор/1024+ px с safe area и поддержкой Dark | Использует `../icon-512.png` на `#f2f7fc` | Рекомендуется улучшить (отдельный Dark splash) |
| Google Play Icon | 512×512 PNG | `icon-512.png` (проверить safe margins) | Нет (желательно проверить в консоли) |
| Google Play Feature Graphic | **1024×500 PNG/JPG** | Отсутствует | **Да** |
| Скриншоты iOS & Android | Актуальные размеры (например, iPhone 6.7"/6.5", Android Phone) для 5 языков (минимум DE/EN) | Отсутствуют | **Да** |

---

## 2. Требования к сборкам и профили EAS

Файл [mobile/eas.json](../mobile/eas.json) настроен с `cli.appVersionSource: "local"` и без фиктивных ID аккаунтов:

| Профиль | Назначение | Параметры | Примечание |
|---|---|---|---|
| `development` | Standalone dev-client для физических устройств (замена Expo Go при переходе к нативным модулям) | `developmentClient: true`, `distribution: "internal"`, `ios.simulator: false` | Требует регистрации UDID iPhone (ad-hoc) или платного аккаунта Apple |
| `preview` | Внутренняя закрытая установка (APK для Android / ad-hoc IPA для iOS) | `distribution: "internal"`, `android.buildType: "apk"` | Удобно для быстрой ручной проверки перед стором |
| `production` | Релизные артефакты для TestFlight и Google Play Internal Testing | `autoIncrement: false`, `android.buildType: "app-bundle"` (`.aab`) | Версии (`version`, `buildNumber`, `versionCode`) управляются локально в `mobile/app.json` |

### Требования окружения

- **Общий клиент:** Node.js 22+, `npm --prefix mobile ci`, EAS CLI (`eas-cli >= 16.0.0`, либо локальный `prebuild` + Xcode/Gradle).
- **iOS:** macOS с актуальным Xcode + Apple Developer Program (для подписи, архивирования, TestFlight) или облачный EAS Build (платные минуты/очереди).
- **Android:** Android SDK / JDK 17 (локальный Gradle) или EAS Build; загрузочный keystore (управляется через Play App Signing).
- **Не добавлено в `mobile/app.json`:** `expo-dev-client` намеренно **не** добавлен в зависимости, чтобы не ломать текущее тестирование через **Expo Go SDK 58**. Для перехода на `development`-сборку владелец установит `expo-dev-client` отдельным шагом после приёмки 4.8D.
- **Автоматизированные эмуляторы:** отложены под `DI.1` в [ROADMAP.md](../ROADMAP.md) (в этой среде не устанавливаются).

---

## 3. Затраты, требующие отдельного согласования владельца

Никакие подписки, аккаунты или платные сборки в рамках 4.8D **не создавались и не запускались**.

| Статья расходов | Ориентир стоимости | Обязательность | Статус |
|---|---|---|---|
| Apple Developer Program (TestFlight / App Store / ad-hoc iOS) | USD 99 / год | Обязательно для TestFlight и App Store | Требует решения владельца |
| Google Play Console (Internal Testing / Play Store) | USD 25 разово | Обязательно для Google Play | Требует решения владельца |
| EAS Build (Expo) | Free tier (ограниченная месячная квота сборок iOS/Android) или платные тарифы Starter/Production при превышении | Опционально (альтернатива: локальная сборка на Mac + Android Studio) | Не подключён |
| macOS CI / эмуляторы (`DI.1`) | Поминутная оплата облачных macOS-раннеров | Опционально (для автотестов UI) | Отложено (`DI.1`) |
| Домен / веб-страница Privacy Policy и Support URL | Домен/хостинг (или бесплатный GitHub Pages) | Обязательно для публикации в App Store и Google Play | Не оформлено |

---

## 4. Процедура TestFlight и Google Play Internal Testing

Выполняется **только после** приёмки 4.8D, регистрации аккаунтов и утверждения затрат владельцем.

### TestFlight (iOS)
1. Подтвердить `ch.swissbudget.app` в Apple Developer Portal и подготовить 1024×1024 RGB иконку + Privacy Policy URL + Support URL.
2. Запустить `eas build --platform ios --profile production` (или локальный archive в Xcode после `npx expo prebuild --platform ios`).
3. Проверить объединённый `PrivacyInfo.xcprivacy` (Xcode Privacy Report) с учётом библиотек `expo-sqlite`, `expo-file-system`, React Native.
4. Загрузить `.ipa` через App Store Connect / `eas submit --platform ios`.
5. Заполнить Export Compliance (`ITSAppUsesNonExemptEncryption = false`), App Privacy («Data Not Collected») и добавить группу внутренних тестировщиков (до 100 чел., без ревью Apple) или внешних (до 10 000 чел., требуется Beta App Review).
6. Увеличивать `ios.buildNumber` для каждой следующей сборки.

### Google Play Internal Testing (Android)
1. Подтвердить `ch.swissbudget.app` в Google Play Console и включить Play App Signing.
2. Подготовить иконку 512×512, Feature Graphic 1024×500, скриншоты, Privacy Policy URL и заполнить форму Data Safety («No data collected / shared»).
3. Запустить `eas build --platform android --profile production` для сборки `.aab` (`app-bundle`).
4. Загрузить `.aab` в трек **Internal testing** (до 100 тестировщиков по email-списку, мгновенная публикация без длительного ревью).
5. Увеличивать `android.versionCode` для каждой следующей сборки.

---

## 5. Приватность, безопасность и честные ограничения

### Архитектура данных и разрешения
- **Offline-first, без бэкенда:** финансовые данные хранятся исключительно локально в SQLite (`expo-sqlite`, файл БД внутри приватной песочницы приложения на iOS/Android).
- **Zero-telemetry:** статический аудит `mobile/App.js`, `mobile/src` и `js/core` подтвердил **0 вызовов** `console.log`/`warn`/`error`/`debug`/`info`, `fetch`, `XMLHttpRequest`, Sentry, Amplitude, Mixpanel, Firebase и иных SDK аналитики/трекинга.
- **Нет лишних разрешений:** задействованы только системный диалог сохранения/шаринга (`expo-sharing`) и системный выбор документа (`expo-document-picker`, копия в cache). Доступ к камере, микрофону, геолокации, контактам и фоновым задачам не запрашивается.
- **Защита разрушительных операций:** удаление расходов/доходов, строк бюджета, истории, профилей, архивирование категорий, перезапись при импорте и полный сброс БД защищены `HoldConfirmationModal` (1000 мс + доступный чекбокс-фолбэк); отмена подтверждённой оплаты использует inline hold-to-reverse 1000 мс (`PaymentHoldButton`) или Undo в детальном листе.

### Что **не** реализовано (честные ограничения — не заявлять в сторах обратное!)
- **Шифрование SQLite на уровне приложения не реализовано:** файл базы данных `expo-sqlite` не зашифрован SQLCipher; защита обеспечивается только системной песочницей и шифрованием устройства (iOS Data Protection / Android File-Based Encryption).
- **Резервные копии JSON не зашифрованы:** экспортируемые файлы `.json` содержат открытые финансовые данные; ответственность за безопасное хранение (iCloud/локальный файл/менеджер паролей) лежит на пользователе.
- **Нет встроенного PIN/Face ID/Touch ID блокирования входа** в приложение (остаётся потенциальным расширением вне MVP).
- **Временные файлы:** `cleanupTemporaryBackupFiles()` (`mobile/src/backup-io.js`) удаляет временные файлы экспорта из `Paths.cache` перед новым экспортом, при старте приложения и после полного сброса, а копия `pickBackupJsonFile()` удаляется в `finally`. Однако если приложение принудительно закрыто ОС во время открытого системного диалога Share, файл может временно оставаться в `cache` до следующего запуска/экспорта.
- **Санитизация ошибок:** `sanitizeErrorDetail()` (`mobile/src/backup-helpers.mjs`) удаляет `file://`, системные пути (`/var/...`, `/private/...`, `/data/...`, `/storage/...`, `/Users/...`, `/home/...`, `/tmp/...`), скрывает строки с `{`/`"` (возможный JSON) и ограничивает длину 160 символами; экран ошибки старта (`loadError`) не отображает сырое исключение.

### Аудит зависимостей (`npm audit`)
- **Корень репозитория (PWA/инструменты):** `0` уязвимостей (клиентских npm-зависимостей у PWA нет).
- **`mobile/package-lock.json`:** `8` транзитивных предупреждений (**0 critical, 3 high, 5 moderate**):
  - `node-forge` (high) — build-time CLI через `@expo/code-signing-certificates` / `@expo/cli` (не выполняется в runtime на телефоне);
  - `minimatch` (moderate) → `@expo/fingerprint` → `expo` (build-time CLI);
  - `css-what` (moderate) + `domutils` (high) → `css-select` (high) → `react-native-svg` (moderate; приложению не передаются внешние/недоверенные SVG или CSS).
- **`npm audit fix --force` НЕ применялся**, так как он предлагает откатить `expo` с SDK 58 до SDK 52 и сломает совместимость с Expo Go и React Native 0.88.2. Повторная проверка выполняется при плановом обновлении Expo SDK.

### Раскрытие приватности для магазинов (App Privacy / Data Safety)
- **App Store (App Privacy):** *Data Not Collected*, *Tracking: No* (приложение не передаёт данные разработчику и третьим лицам).
- **Google Play (Data Safety):** *No data collected*, *No data shared with third parties*.
- **nDSG (Швейцария) / GDPR:** поскольку разработчик не собирает и не получает персональные данные, обработка ведётся локально на устройстве пользователя. Тем не менее для публикации в сторах потребуется публичная страница Privacy Policy с описанием локального хранения, экспорта/импорта файлов пользователем и внешних ссылок на официальные швейцарские ресурсы (AHV/IV, BSV, ESTV).
- Примечание: перед отправкой в App Store Connect нужно проверить итоговый merged `PrivacyInfo.xcprivacy` в Xcode Privacy Report — в частности, API категорий Required Reason (`NSPrivacyAccessedAPICategory*`), которые добавляют нативные SDK.

---

## 6. Онбординг бета-тестировщиков (пилот 20–50 пользователей) и шаблон обратной связи

### Инструкция для тестировщиков
1. Выбрать язык при первом запуске (`DE`, `FR`, `IT`, `EN`, `RU`) — язык сохраняется между перезапусками, профилями и в резервных копиях.
2. Пройти онбординг (имя профиля, тип занятости, доход, кантон/налоговый резерв) **или** импортировать JSON-копию из PWA/прошлого теста.
3. Пользоваться приложением 1–2 недели на реальном телефоне (включая хотя бы один запуск в Авиарежиме, смену светлой/тёмной темы и, по возможности, переход через границу месяца).
4. **Важно:** использовать синтетические данные или понимать ограничения нешифрованных JSON-копий; перед удалением приложения сохранять резервную копию (`Einstellungen → Daten & Backup`).
5. **Не отправлять** в отчётах реальные суммы зарплаты, ФИО, IBAN, сканы счетов или содержимое JSON-файлов.

### Шаблон отчёта о дефекте / предложении
- Устройство и модель (например, `iPhone 15` / `Pixel 8`):
- ОС и способ запуска (`Expo Go` / `TestFlight` / `Play Internal`), версия сборки (`0.1.0 (1)`):
- Язык интерфейса (`DE` / `FR` / `IT` / `EN` / `RU`), тема (`Light` / `Dark` / `System`), размер шрифта (обычный / увеличенный):
- Экран и шаг, где возникла проблема:
- Ожидаемое поведение vs фактическое:
- Воспроизводимость (всегда / иногда / 1 раз):
- Обезличенный скриншот (без личных сумм/имён):

---

## 7. Классификация оставшихся некритичных замечаний

| Категория | Пункт | Классификация | Куда относится |
|---|---|---|---|
| PWA UI | Интерфейс PWA в браузере остаётся DE/RU (общие словари в `js/modules/` уже расширены до 5 языков, без редизайна PWA) | Осознанно вне объёма 4.8D | Отдельная задача при необходимости |
| Безопасность | Шифрование БД (SQLCipher), PIN/Face ID, шифрование экспортируемых JSON | Не заявляется в бете; улучшение безопасности | Module 8 (Commercial Release) |
| Инфраструктура | Автоматизированные UI-тесты на эмуляторах Android/iOS и скриншот-регрессия | Отложено решением владельца | `DI.1` |
| Нативные доработки | `expo-dev-client` не подключён ради совместимости с Expo Go | Осознанно до старта standalone-сборок | Переход к TestFlight / Play Internal |
| Графика и UX | Dark-вариант splash-экрана, проверка локализованных скриншотов сторов | Подготовка публикации | Релизная подготовка беты |
| Налоговые расчёты | Автоматизация обычных налогов (ESTV) и полного Quellensteuer | Запланированный модуль | Module 3 / 5+ |
| Аналитика и прогнозы | Симуляторы, расширенная аналитика, долгосрочный прогноз, AI-ассистент | Будущие модули | Modules 5–10 |

---

## 8. Чек-лист приёмки Module 4.8D на физическом устройстве (iPhone и Android)

Отметить по факту на **реальном** устройстве (проверка в облачном экспорте и автотестах **не** заменяет этот список):

1. [ ] **5 языков и сохранение:** переключение `DE → FR → IT → EN → RU → DE` без перезапуска; перезапуск приложения сохраняет выбранный язык; пользовательские названия категорий и описания операций не перезаписываются.
2. [ ] **Швейцарское форматирование:** суммы CHF и даты (`de-CH`, `fr-CH`, `it-CH`, `en-CH`, `ru-CH`) корректны, нет смещения дат на день.
3. [ ] **Длинные строки и узкий экран (375 pt):** проверить FR, IT, DE и RU на `Home`, `Budget`, `Ausgaben`, `Mehr`, `Payroll`, `Settings`, `BackupSheet`, `HoldConfirmationModal` — нет критической обрезки и горизонтального переполнения.
4. [ ] **Увеличенные шрифты / доступность:** системный Dynamic Type / Font Scale (крупный текст), VoiceOver/TalkBack подписи кнопок дока, `BottomSheet`, `CantonPicker`, `DatePickerSheet`, `HoldConfirmationModal`.
5. [ ] **Темы и клавиатура:** `Light` / `Dark` / `System`, свайпы `PagerView`, открытие клавиатуры в формах (`BottomSheet`, `PayrollEditor`, `ExpensesScreen`), скрытие дока при вводе.
6. [ ] **Полный цикл MVP:** первый запуск/онбординг, создание и переключение 2 профилей (изоляция данных), расходы/доходы/регулярные платежи, оплата и inline hold-to-reverse (1000 мс), история и цели.
7. [ ] **Импорт пустого старта (`as-new`):** на свежей базе (до завершения онбординга) импорт одиночного профиля заменяет пустую заглушку, не создавая лишний профиль.
8. [ ] **Бэкап, восстановление и очистка:** экспорт полной копии и профиля через системный Share, импорт с конфликтом (`as-new`/`replace`), восстановление из `recoveryBackup`, проверка отсутствия утечки сырых путей в ошибках.
9. [ ] **Офлайн и смена фона:** включение Авиарежима, закрытие/повторное открытие (данные SQLite целы), переход в фон и возврат.
10. [ ] **Раздел «Приватность» и версия:** в `Settings → Information` отображаются раскрывающийся пункт приватности и версия `0.1.0`.
11. [ ] **Android-специфика (при наличии устройства):** системная кнопка/жест «Назад» по всем подэкранам и листам, edge-to-edge отступы, системный DocumentPicker/Share.

---

## 9. Оставшиеся блокеры релиза (перед публичным запуском или внешней бетой)

1. Приёмка владельцем **Module 4.8D** на физическом iPhone (и проверка на Android).
2. Регистрация аккаунтов **Apple Developer Program** (USD 99/год) и **Google Play Console** (USD 25 разово) после согласования затрат владельцем.
3. Подтверждение уникальности идентификатора `ch.swissbudget.app` и прав на название приложения в обоих сторах.
4. Подготовка **1024×1024 RGB** иконки (без альфа-канала), **1024×500 Feature Graphic** для Google Play, локализованных скриншотов и (рекомендуемо) Dark splash-экрана.
5. Публикация **Privacy Policy URL** и **Support URL** и проверка объединённого `PrivacyInfo.xcprivacy` в Xcode Privacy Report.
6. Подключение `expo-dev-client` (при необходимости standalone dev-client) и успешный прогон первых сборок TestFlight / Google Play Internal Testing.
7. Повторный разбор транзитивных advisories при следующем плановом обновлении Expo SDK.
