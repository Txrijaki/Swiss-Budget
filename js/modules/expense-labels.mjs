import { icon } from './icons.mjs';
import { BASE } from './finance.mjs';
import { budgetName } from './i18n.mjs';
import { RESERVE_ID } from './payroll.mjs';

export const CATEGORIES = [
  ['housing', 'Wohnen', 'Жильё'],
  ['food', 'Lebensmittel', 'Продукты'],
  ['restaurants', 'Gastronomie', 'Рестораны'],
  ['transport', 'Transport', 'Транспорт'],
  ['health', 'Gesundheit', 'Здоровье'],
  ['insurance', 'Versicherungen', 'Страхование'],
  ['communication', 'Kommunikation', 'Связь'],
  ['leisure', 'Freizeit', 'Досуг'],
  ['sport', 'Sport', 'Спорт'],
  ['clothing', 'Kleidung', 'Одежда'],
  ['education', 'Bildung', 'Образование'],
  ['subscriptions', 'Abonnements', 'Подписки'],
  ['personal-care', 'Körperpflege', 'Личная гигиена'],
  ['gifts', 'Geschenke', 'Подарки'],
  ['taxes', 'Steuern', 'Налоги'],
  ['other', 'Sonstiges', 'Прочее'],
];

export const incomeCategory = (id) => id.startsWith('income-');

export const INCOME = {
  de: { direction: 'Richtung', expense: 'Ausgabe', income: 'Einnahme', received: 'Erhaltene Einnahmen',
    forecast: 'Erwartete Einnahmen', planned: 'Geplante Einnahme', confirmed: 'Erhalten',
    confirm: 'Erhalt bestätigen', undo: 'Erhalt zurücknehmen', recurring: 'Monatlicher Einnahmeplan. Bestätige den Erhalt pro Monat.',
    regular: 'Einzelne Buchung', once: 'Sonderbuchung', save: 'Buchung speichern', journal: 'Buchungen', paymentTitle: 'Regelmässige Zahlungen und Einnahmen', paymentDate: 'Zahlungs- oder Empfangsdatum' },
  ru: { direction: 'Направление', expense: 'Расход', income: 'Доход', received: 'Полученные доходы',
    forecast: 'Ожидаемые доходы', planned: 'Запланированный доход', confirmed: 'Получено',
    confirm: 'Подтвердить получение', undo: 'Отменить получение', recurring: 'Ежемесячный план дохода. Подтверждай получение за каждый месяц.',
    regular: 'Отдельная операция', once: 'Разовая операция', save: 'Сохранить операцию', journal: 'Операции', paymentTitle: 'Регулярные платежи и доходы', paymentDate: 'Дата оплаты или получения' },
};

const categoryIcons = {
  housing: 'home', food: 'food', restaurants: 'restaurants', transport: 'transport',
  health: 'health', insurance: 'insurance', communication: 'communication', leisure: 'leisure',
  sport: 'sport', clothing: 'clothing', education: 'education', subscriptions: 'subscriptions',
  'personal-care': 'care', gifts: 'gifts', taxes: 'taxes',
};
export function categorySymbol(id) {
  if (id && incomeCategory(id)) return icon('income');
  const key = id?.replace(/^sys-/, '');
  return icon(categoryIcons[key] ?? 'other');
}

export function paymentDisplayName(row, lang, profile) {
  const id = row.scheduleId?.startsWith('budget:') ? row.scheduleId.slice(7) : null;
  if (!id || Object.hasOwn(profile?.categoryNames ?? {}, id)) return row.name;
  const standard = BASE.find((item) => item.id === id && item.name === row.name);
  if (standard) return budgetName(standard, { categoryNames: {} }, lang);
  if (id === RESERVE_ID && row.name === 'Steuerrücklage')
    return lang === 'ru' ? 'Налоговый резерв' : row.name;
  return row.name;
}

export const WORDS = {
  de: {
    title: 'Ausgaben erfassen',
    lead: 'Erfasse tatsächliche Ausgaben. Sie werden getrennt vom geplanten Budget gespeichert.',
    amount: 'Betrag (CHF)',
    category: 'Kategorie',
    date: 'Datum',
    note: 'Notiz (optional)',
    type: 'Ausgabeart',
    regular: 'Einzelne Ausgabe',
    recurring: 'Regelmässig · monatlich',
    once: 'Einmalige Sonderausgabe',
    add: 'Ausgabe speichern',
    update: 'Änderungen speichern',
    cancel: 'Abbrechen',
    month: 'Monat',
    filter: 'Kategorie filtern',
    total: 'Ausgaben im Monat',
    count: 'Transaktionen',
    list: 'Transaktionsverlauf',
    newCat: '+ Eigene Kategorie',
    catSave: 'Kategorie speichern',
    catCancel: 'Abbrechen',
    empty: 'Keine Ausgaben für diesen Zeitraum.',
    edit: 'Bearbeiten',
    del: 'Löschen',
    confirm: 'Diese Ausgabe löschen?',
    catName: 'Name der neuen Kategorie',
    invalid: 'Bitte Betrag, Datum und Kategorie prüfen.',
    saved: 'Ausgabe gespeichert.',
    deleted: 'Ausgabe gelöscht.',
    catExists: 'Kategorie existiert bereits.',
    catAdded: 'Kategorie hinzugefügt.',
    all: 'Alle Kategorien',
    error: 'Speichern fehlgeschlagen. Browser-Speicher prüfen.',
    uncat: 'Ohne Kategorie',
  },
  ru: {
    title: 'Учёт расходов',
    lead: 'Записывай фактические расходы. Они хранятся отдельно от планового бюджета.',
    amount: 'Сумма (CHF)',
    category: 'Категория',
    date: 'Дата',
    note: 'Заметка (необязательно)',
    type: 'Тип расхода',
    regular: 'Обычный расход',
    recurring: 'Регулярный · ежемесячный',
    once: 'Разовый особый расход',
    add: 'Сохранить расход',
    update: 'Сохранить изменения',
    cancel: 'Отмена',
    month: 'Месяц',
    filter: 'Фильтр категории',
    total: 'Расходы за месяц',
    count: 'Операций',
    list: 'История операций',
    newCat: '+ Своя категория',
    catSave: 'Сохранить категорию',
    catCancel: 'Отмена',
    empty: 'За этот период расходов нет.',
    edit: 'Изменить',
    del: 'Удалить',
    confirm: 'Удалить этот расход?',
    catName: 'Название новой категории',
    invalid: 'Проверь сумму, дату и категорию.',
    saved: 'Расход сохранён.',
    deleted: 'Расход удалён.',
    catExists: 'Такая категория уже существует.',
    catAdded: 'Категория добавлена.',
    all: 'Все категории',
    error: 'Не удалось сохранить данные. Проверь хранилище.',
    uncat: 'Без категории',
  },
};

Object.assign(WORDS.de, {
  filters: 'Filter',
  filtersDone: 'Fertig',
  searchShort: 'Suchen',
  totalShort: 'Ausgegeben',
  kicker: 'AUSGABEN',
  readError: 'Ausgaben konnten nicht geladen werden.',
  recurringHint:
    'Regelmässige Ausgaben ergänzen ab dem erfassten Monat das Budget.',
});
Object.assign(WORDS.ru, {
  filters: 'Фильтры',
  filtersDone: 'Готово',
  searchShort: 'Поиск',
  totalShort: 'Потрачено',
  kicker: 'РАСХОДЫ',
  readError: 'Не удалось загрузить расходы.',
  recurringHint: 'Регулярные расходы дополняют бюджет с указанного месяца.',
});

export function categoryList(profile, custom, lang) {
  const categories = new Map(
    CATEGORIES.map(([id, de, ru]) => ['sys-' + id, lang === 'ru' ? ru : de]),
  );
  categories.set('income-default', lang === 'ru' ? 'Дополнительный доход' : 'Zusätzliche Einnahme');
  for (const [id, name] of Object.entries(profile.retainedCategories ?? {})) {
    if (!categories.has(id)) categories.set(id, name);
  }
  for (const category of custom) categories.set(category.id, category.name);
  for (const row of profile.custom) {
    categories.set(row.expenseCategoryId ?? 'budget-' + row.id, row.name);
  }
  return categories;
}

Object.assign(WORDS.de, {
  total: 'Tatsächliche Ausgaben gesamt',
  additional: 'Zusätzliche Ausgaben',
  count: 'Tatsächliche Buchungen',
  nameOrCategory: 'Bezeichnung / Kategorie',
  name: 'Bezeichnung (optional)',
  search: 'Bezeichnung oder Notiz suchen',
  endMonth: 'Bis Monat (optional)',
  min: 'Mindestbetrag (CHF)',
  max: 'Höchstbetrag (CHF)',
  allTypes: 'Alle Arten',
  combinedFilter: 'Offene Pläne, bezahlte Verpflichtungen und zusätzliche Ausgaben',
  sort: 'Sortieren',
  newest: 'Neueste zuerst',
  oldest: 'Älteste zuerst',
  high: 'Höchster Betrag',
  low: 'Niedrigster Betrag',
  clear: 'Filter zurücksetzen',
  filtered: 'Gefilterte Ausgaben',
  categories: 'Kategorien verwalten',
  archive: 'Archivieren',
  deleteCategory: 'Kategorie endgültig löschen?',
  archiveCategory: 'Kategorie archivieren? Bestehende Buchungen bleiben erhalten.',
  deleteObligation: 'Verpflichtung entfernen bzw. auf null setzen?',
  deleteIncome: 'Diese Einnahme löschen?',
  holdAction: '1 Sekunde halten',
  keyboardConfirm: 'Mit Tastatur bestätigen',
  restore: 'Wiederherstellen',
  archived: 'Archiviert',
  categorySaved: 'Kategorie aktualisiert.',
  payments: 'Regelmässige Zahlungen',
  scheduled: 'Geplante regelmässige Zahlungen',
  paid: 'Bezahlt',
  unpaid: 'Offen',
  remaining: 'Verbleibend',
  paymentDate: 'Zahlungsdatum',
  invalidPaymentDate: 'Gib ein Zahlungsdatum im gewählten Monat ein.',
  confirmUndo: 'Diese Zahlungsbestätigung aufheben?',
  confirmPayment: 'Als bezahlt bestätigen',
  undo: 'Zahlung rückgängig machen',
  paymentSaved: 'Zahlung aktualisiert.',
});
Object.assign(WORDS.ru, {
  total: 'Фактические расходы всего',
  additional: 'Дополнительные расходы',
  count: 'Фактические операции',
  nameOrCategory: 'Название / категория',
  name: 'Название (необязательно)',
  search: 'Поиск по названию или заметке',
  endMonth: 'По месяц (необязательно)',
  min: 'От суммы (CHF)',
  max: 'До суммы (CHF)',
  allTypes: 'Все типы',
  combinedFilter: 'Открытые планы, оплаченные обязательства и дополнительные расходы',
  sort: 'Сортировка',
  newest: 'Сначала новые',
  oldest: 'Сначала старые',
  high: 'Сначала крупные суммы',
  low: 'Сначала малые суммы',
  clear: 'Сбросить фильтры',
  filtered: 'Расходы по фильтрам',
  categories: 'Управление категориями',
  archive: 'Архивировать',
  deleteCategory: 'Удалить категорию без возможности восстановления?',
  archiveCategory: 'Архивировать категорию? Существующие операции сохранятся.',
  deleteObligation: 'Удалить обязательство или обнулить его сумму?',
  deleteIncome: 'Удалить этот доход?',
  holdAction: 'Удерживать 1 секунду',
  keyboardConfirm: 'Подтвердить с клавиатуры',
  restore: 'Восстановить',
  archived: 'В архиве',
  categorySaved: 'Категория обновлена.',
  payments: 'Регулярные платежи',
  scheduled: 'Плановые регулярные платежи',
  paid: 'Оплачено',
  unpaid: 'Не оплачено',
  remaining: 'Осталось',
  paymentDate: 'Дата оплаты',
  invalidPaymentDate: 'Укажи дату оплаты в выбранном месяце.',
  confirmUndo: 'Отменить подтверждение этого платежа?',
  confirmPayment: 'Подтвердить оплату',
  undo: 'Отменить подтверждение',
  paymentSaved: 'Платёж обновлён.',
});
