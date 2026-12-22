export const CATEGORIES = [
  { id: 'sys-food', de: 'Lebensmittel', ru: 'Продукты' },
  { id: 'sys-housing', de: 'Wohnen', ru: 'Жильё' },
  { id: 'sys-transport', de: 'Transport', ru: 'Транспорт' },
  { id: 'sys-restaurants', de: 'Gastronomie', ru: 'Рестораны' },
  { id: 'sys-health', de: 'Gesundheit', ru: 'Здоровье' },
  { id: 'sys-leisure', de: 'Freizeit', ru: 'Досуг' },
  { id: 'sys-subscriptions', de: 'Abonnements', ru: 'Подписки' },
  { id: 'sys-other', de: 'Sonstiges', ru: 'Прочее' },
];

export const STRINGS = {
  de: {
    appTitle: 'Swiss Budget',
    subtitle: 'Offline · Lokal gespeichert',
    tabs: {
      home: 'Home',
      budget: 'Budget',
      expenses: 'Ausgaben',
      settings: 'Einstellungen',
    },
    modes: {
      actual: 'Aktuell',
      budget: 'Budget',
      total: 'Gesamt',
    },
    welcomeTitle: 'Profil erstellen',
    welcomeHint: 'Starte offline mit deinem monatlichen Bruttoeinkommen in CHF.',
    profileName: 'Profilname',
    monthlyGross: 'Brutto / Monat (CHF)',
    startApp: 'Profil anlegen & starten',
    balance: 'Restbetrag',
    netIncome: 'Nettoeinkommen',
    spending: 'Ausgaben',
    plannedSavings: 'Geplante Ersparnis',
    topCategories: 'Ausgaben nach Kategorie',
    noExpenses: 'Noch keine Ausgaben in diesem Monat.',
    budgetPlan: 'Monatsbudget & Zahlungen',
    paid: 'Bezahlt',
    open: 'Offen',
    pay: 'Bezahlen',
    undo: 'Rückgängig',
    addExpense: 'Ausgabe hinzufügen',
    amountChf: 'Betrag (CHF)',
    category: 'Kategorie',
    noteOptional: 'Notiz (optional)',
    saveExpense: 'Ausgabe speichern',
    journal: 'Buchungen',
    delete: 'Löschen',
    profiles: 'Profile',
    newProfile: 'Neues Profil',
    createProfile: 'Profil anlegen',
    updateSalary: 'Brutto speichern',
    language: 'Sprache',
    theme: 'Darstellung',
    light: 'Hell',
    dark: 'Dunkel',
    backupImport: 'Backup importieren (JSON)',
    backupPlaceholder: 'JSON-Backup aus der PWA hier einfügen...',
    importNow: 'Backup importieren',
    importOk: 'Backup importiert.',
    importErr: 'Ungültiges JSON-Backup.',
    invalidAmount: 'Bitte gültigen Betrag > 0 eingeben.',
    offlineBadge: 'Offline bereit · SQLite',
    active: 'Aktiv',
  },
  ru: {
    appTitle: 'Swiss Budget',
    subtitle: 'Офлайн · Хранится локально',
    tabs: {
      home: 'Главная',
      budget: 'Бюджет',
      expenses: 'Расходы',
      settings: 'Настройки',
    },
    modes: {
      actual: 'Факт',
      budget: 'Бюджет',
      total: 'Итого',
    },
    welcomeTitle: 'Создать профиль',
    welcomeHint: 'Начни офлайн с указания ежемесячного дохода брутто в CHF.',
    profileName: 'Имя профиля',
    monthlyGross: 'Брутто / месяц (CHF)',
    startApp: 'Создать профиль и начать',
    balance: 'Остаток',
    netIncome: 'Доход нетто',
    spending: 'Расходы',
    plannedSavings: 'Плановые накопления',
    topCategories: 'Расходы по категориям',
    noExpenses: 'В этом месяце пока нет расходов.',
    budgetPlan: 'Бюджет месяца и платежи',
    paid: 'Оплачено',
    open: 'Открыто',
    pay: 'Оплатить',
    undo: 'Отменить',
    addExpense: 'Добавить расход',
    amountChf: 'Сумма (CHF)',
    category: 'Категория',
    noteOptional: 'Заметка (необязательно)',
    saveExpense: 'Сохранить расход',
    journal: 'Операции',
    delete: 'Удалить',
    profiles: 'Профили',
    newProfile: 'Новый профиль',
    createProfile: 'Создать профиль',
    updateSalary: 'Сохранить брутто',
    language: 'Язык',
    theme: 'Тема',
    light: 'Светлая',
    dark: 'Тёмная',
    backupImport: 'Импорт резервной копии (JSON)',
    backupPlaceholder: 'Вставьте JSON-копию из PWA...',
    importNow: 'Импортировать копию',
    importOk: 'Резервная копия импортирована.',
    importErr: 'Некорректная JSON-копия.',
    invalidAmount: 'Введите корректную сумму больше 0.',
    offlineBadge: 'Офлайн · SQLite',
    active: 'Активен',
  },
};

export function tr(lang) {
  return STRINGS[lang === 'ru' ? 'ru' : 'de'];
}

export function categoryLabel(id, lang) {
  const found = CATEGORIES.find((c) => c.id === id);
  if (found) return found[lang === 'ru' ? 'ru' : 'de'];
  return id?.replace(/^(sys-|budget-)/, '') || '—';
}

export function formatChf(rappen, lang = 'de') {
  if (rappen == null || !Number.isFinite(rappen)) return '—';
  const chf = rappen / 100;
  try {
    return new Intl.NumberFormat(lang === 'ru' ? 'ru-CH' : 'de-CH', {
      style: 'currency',
      currency: 'CHF',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(chf);
  } catch {
    return `CHF ${chf.toFixed(2)}`;
  }
}
