import { categoryList, incomeCategory, INCOME } from './expense-labels.mjs';
import { BASE, cents, MAX_CHF, validMonth } from './finance.mjs';
import { budgetName, escapeHtml as esc, money } from './i18n.mjs';
import { payrollKeys, zurichDate, isIncome } from './months.mjs';
import { payrollSummary } from './payroll-view.mjs';
import { RESERVE_ID } from './payroll.mjs';

const WORDS = {
  de: {
    title: 'Historischer Monatsabschluss',
    unknown: 'Für diesen Monat liegen keine vollständigen Plandaten vor.',
    carried: 'Quelle der übernommenen Planung und Lohndaten',
    edit: 'Monatsdaten bearbeiten',
    save: 'Monatsdaten speichern',
    gross: 'Brutto',
    net: 'Netto',
    tax: 'Quellensteuer',
    ahvIveo: 'AHV / IV / EO',
    alv: 'ALV',
    nbu: 'NBU',
    bvg: 'BVG',
    other: 'Weitere Abzüge',
    deductions: 'Abzüge gesamt',
    planned: 'Budget gesamt',
    actualExpenses: 'Tatsächliche Ausgaben gesamt',
    plannedRecurring: 'Geplante regelmässige Zahlungen',
    confirmedRecurring: 'Bestätigte Zahlungen',
    additionalExpenses: 'Zusätzliche Ausgaben',
    plannedSavings: 'Geplante Ersparnisse',
    actualSavings: 'Tatsächliche Ersparnisse',
    budget: 'Budget nach Position',
    recurring: 'Regelmässige Zahlungen',
    lineName: 'Bezeichnung',
    amount: 'Betrag (CHF)',
    addBudget: 'Budgetposition hinzufügen',
    addRecurring: 'Regelmässige Zahlung hinzufügen',
    category: 'Kategorie',
    remove: 'Aus Monatsplan entfernen',
  },
  ru: {
    title: 'Исторический снимок месяца',
    unknown: 'Полный план за этот месяц отсутствует.',
    carried: 'Источник перенесённого плана и зарплаты',
    edit: 'Редактировать данные месяца',
    save: 'Сохранить данные месяца',
    gross: 'Брутто',
    net: 'Нетто',
    tax: 'Налог у источника',
    ahvIveo: 'AHV / IV / EO',
    alv: 'ALV',
    nbu: 'NBU',
    bvg: 'BVG',
    other: 'Другие удержания',
    deductions: 'Всего удержаний',
    planned: 'Бюджет всего',
    actualExpenses: 'Фактические расходы всего',
    plannedRecurring: 'Плановые регулярные платежи',
    confirmedRecurring: 'Подтверждённые платежи',
    additionalExpenses: 'Дополнительные расходы',
    plannedSavings: 'Плановые накопления',
    actualSavings: 'Фактические накопления',
    budget: 'Статьи бюджета',
    recurring: 'Регулярные платежи',
    lineName: 'Название',
    amount: 'Сумма (CHF)',
    addBudget: 'Добавить статью бюджета',
    addRecurring: 'Добавить регулярный платёж',
    category: 'Категория',
    remove: 'Убрать из плана месяца',
  },
};

export function createMonthView(root, api) {
  let generation = 0;
  let data, profile, month, lang, categories;
  const t = (key) => WORDS[lang][key] ?? INCOME[lang][key];
  const showMoney = (value) =>
    value === null || value === undefined ? '—' : money(value / 100, lang, 2);
  const field = (
    key,
    label,
    value,
    { min = 0, readOnly = false } = {},
  ) => `<label class="field">${label}
    <input name="${key}" type="number" inputmode="decimal" min="${min}" max="${MAX_CHF}" step=".01" value="${value ?? ''}" ${readOnly ? 'readonly' : ''}></label>`;
  const line = (key, value) =>
    `<div class="line"><span>${t(key)}</span><b data-month-total="${key}">${showMoney(value)}</b></div>`;

  function displayBudgetName(row) {
    const standard = BASE.find(
      (candidate) => candidate.id === row.id && candidate.name === row.name,
    );
    return standard
      ? budgetName(standard, { categoryNames: {} }, lang)
      : row.name;
  }

  function budgetLine(row) {
    const reserve = row.id === RESERVE_ID;
    return `<div class="month-edit-line" data-budget-id="${esc(row.id)}">
      <label class="field">${t('lineName')}<input name="line-name" maxlength="120" value="${esc(displayBudgetName(row))}" ${reserve ? 'readonly' : ''}></label>
      ${field('line-amount', t('amount'), row.amount === null ? null : row.amount / 100, { readOnly: reserve })}
      ${reserve ? '' : `<button class="btn" type="button" data-remove-line aria-label="${t('remove')}">×</button>`}
    </div>`;
  }

  function recurringLine(row) {
    return `<div class="month-edit-line" data-schedule-id="${esc(row.id)}">
      <label class="field">${t('category')}<select name="line-category">
        ${[...categories].map(([id, name]) => `<option value="${esc(id)}" ${id === row.categoryId ? 'selected' : ''}>${esc(name)}</option>`).join('')}
      </select></label>
      ${field('line-amount', t('amount'), row.amount)}
      <button class="btn" type="button" data-remove-line aria-label="${t('remove')}">×</button>
    </div>`;
  }

  function paint() {
    const base = data.base;
    const payroll = base?.payroll ?? {};
    const deductions = payrollKeys.slice(2).map((key) => payroll[key]);
    const recurring = base?.recurring ?? data.knownRecurring;
    root.innerHTML = `<h2>${t('title')} · ${month}</h2>
      ${base?.carriedFrom ? `<p class="notice" id="historyCarried">${t('carried')} ${base.carriedFrom}</p>` : ''}
      ${!base || base.budget === null ? `<p class="hint">${t('unknown')}</p>` : ''}
      ${line('gross', payroll.gross)}${line('net', payroll.net)}
      ${payrollSummary(base?.payrollDetails, lang, base?.payrollCarried === true)}
      ${line('deductions', deductions.every(Number.isSafeInteger) ? deductions.reduce((a, b) => a + b, 0) : null)}
      ${['planned', 'plannedRecurring', 'confirmedRecurring', 'additionalExpenses', 'actualExpenses', 'plannedSavings', 'actualSavings'].map((key) => line(key, data[key])).join('')}
      ${line('received', data.receivedIncome)}${line('forecast', data.forecastIncome)}
      <details><summary>${t('edit')}</summary>
        <form id="historySnapshotForm">
          <div class="grid three">${payrollKeys.map((key) => field(key, t(key), payroll[key] == null ? null : payroll[key] / 100, { min: base?.payrollDetails && key === 'net' ? -MAX_CHF : 0 })).join('')}</div>
          <h3>${t('budget')}</h3><div id="historyBudgetLines">${(base?.budget ?? []).map(budgetLine).join('')}</div>
          <button class="btn" type="button" id="historyAddBudget">${t('addBudget')}</button>
          <h3>${t('recurring')}</h3><div id="historyScheduleLines">${recurring.filter((row) => !isIncome(row)).map(recurringLine).join('')}</div>
          <button class="btn" type="button" id="historyAddRecurring">${t('addRecurring')}</button>
          <button class="btn primary" type="submit">${t('save')}</button>
        </form>
      </details>`;
    root.hidden = false;
  }

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (button?.id === 'historyAddBudget') {
      root.querySelector('#historyBudgetLines').insertAdjacentHTML(
        'beforeend',
        budgetLine({
          id: 'historical-' + crypto.randomUUID(),
          name: '',
          amount: null,
        }),
      );
    } else if (button?.id === 'historyAddRecurring') {
      root.querySelector('#historyScheduleLines').insertAdjacentHTML(
        'beforeend',
        recurringLine({
          id: 'historical-' + crypto.randomUUID(),
          categoryId: '',
          amount: null,
        }),
      );
    } else if (button?.hasAttribute('data-remove-line')) {
      button.closest('.month-edit-line').remove();
    }
  });

  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const token = generation;
    const values = new FormData(form);
    const budget = [...form.querySelectorAll('[data-budget-id]')].flatMap(
      (row) => {
        const entered = row.querySelector('[name="line-name"]').value.trim();
        const original = data.base?.budget?.find(
          (item) => item.id === row.dataset.budgetId,
        );
        const name =
          original && entered === displayBudgetName(original)
            ? original.name
            : entered;
        const amount = row.querySelector('[name="line-amount"]').value;
        return name && amount !== ''
          ? [
              {
                ...original,
                id: row.dataset.budgetId,
                name,
                amount: cents(amount),
              },
            ]
          : [];
      },
    );
    const previous = data.base?.recurring ?? data.knownRecurring;
    const recurring = [...form.querySelectorAll('[data-schedule-id]')].flatMap(
      (row) => {
        const amount = Number(row.querySelector('[name="line-amount"]').value);
        if (!amount) return [];
        const id = row.dataset.scheduleId;
        const original = previous.find((plan) => plan.id === id);
        return [
          {
            ...original,
            id,
            profileId: profile.id,
            type: 'recurring',
            date: original?.date ?? month + '-01',
            categoryId: row.querySelector('[name="line-category"]').value,
            amount,
          },
        ];
      },
    );
    const payroll = Object.fromEntries(
      payrollKeys.map((key) => [
        key,
        values.get(key) === '' ? null : cents(values.get(key)),
      ]),
    );
    const payrollDetails = data.base?.payrollDetails && {
      ...data.base.payrollDetails,
      gross: payroll.gross,
      net: payroll.net,
      amounts: Object.fromEntries(
        Object.entries(data.base.payrollDetails.amounts).map(([key, value]) => [
          key,
          value.amount === payroll[key]
            ? value
            : {
                amount: payroll[key],
                status: payroll[key] === null ? 'unavailable' : 'manual',
              },
        ]),
      ),
    };
    const base = {
      profileId: profile.id,
      month,
      goal: data.base?.goal,
      ...(payrollDetails ? { payrollDetails } : {}),
      ...(data.base?.payrollCarried ? { payrollCarried: true } : {}),
      carriedFrom: data.base?.carriedFrom ?? null,
      standardSerafe: Boolean(
        data.base?.standardSerafe &&
        budget.find((row) => row.id === 'serafe')?.amount ===
          data.base.budget.find((row) => row.id === 'serafe')?.amount,
      ),
      payroll,
      budget: budget.length || data.base?.budget ? budget : null,
      recurring: [...previous.filter(isIncome), ...recurring],
      categories: data.base?.categories ?? data.categories,
    };
    form.inert = true;
    try {
      await api.save(base);
      if (token === generation) await render(profile, month, lang);
    } catch (error) {
      api.error(error);
    } finally {
      form.inert = false;
    }
  });

  async function render(nextProfile, nextMonth, nextLang) {
    const token = ++generation;
    root.hidden = true;
    if (!validMonth(nextMonth) || nextMonth >= zurichDate().slice(0, 7)) return;
    try {
      const result = await api.read(nextProfile.id, nextMonth);
      if (token !== generation) return;
      profile = nextProfile;
      month = nextMonth;
      lang = nextLang;
      data = result;
      categories = categoryList(
        data.base ? { custom: [] } : profile,
        data.base?.categories ?? data.categories,
        lang,
      );
      for (const id of categories.keys()) if (incomeCategory(id)) categories.delete(id);
      for (const row of data.base?.recurring ?? data.knownRecurring) {
        if (isIncome(row)) continue;
        if (!categories.has(row.categoryId))
          categories.set(row.categoryId, row.categoryId);
      }
      paint();
    } catch (error) {
      if (token === generation) api.error(error);
    }
  }

  return { render };
}
