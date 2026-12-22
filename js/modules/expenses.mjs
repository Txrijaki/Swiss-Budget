import { expenseTotals, incomeTotals, isIncome, zurichDate } from './months.mjs';
import { holdConfirmation } from './arctic-view.mjs';
import { categoryList, categorySymbol, paymentDisplayName, WORDS, INCOME, incomeCategory } from './expense-labels.mjs';
import {
  cents,
  localDate,
  safeNum,
  validDate,
  validMonth,
} from './finance.mjs';
import { escapeHtml as esc, money } from './i18n.mjs';
import { mobileLayout } from './mobile-shell.mjs';

const TYPES = {
  regular: 'regular',
  recurring: 'recurring',
  'one-time': 'once',
};
const fields = [
  'exDirection',
  'exName',
  'exAmount',
  'exCategory',
  'exDate',
  'exType',
  'exNote',
];

function options(categories, selected) {
  return [...categories]
    .map(
      ([id, name]) =>
        `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(name)}</option>`,
    )
    .join('');
}

function matchesType(row, filter, paid) {
  if (filter === 'actual') return row.type !== 'recurring';
  if (filter === 'total') return row.type !== 'recurring' || !paid?.has(row.id);
  return !filter || row.type === filter;
}

export function createExpenses(root, api) {
  const byId = (id) => root.querySelector('#' + id);
  let profile,
    lang,
    generation = 0,
    period,
    categories;
  let month,
    filters,
    focus,
    endMonth,
    editing,
    draft,
    pending = false;
  let paintedProfile, paintedLang, paintedPeriod;
  const t = (key) => WORDS[lang][key];
  const capture = () =>
    Object.fromEntries(fields.map((id) => [id, byId(id)?.value]));

  function resetForm() {
    editing = null;
    draft = null;
  }

  const defaults = () => ({
    exFilter: 'all',
    exDirectionFilter: 'all',
    exSearch: '',
    exMin: '',
    exMax: '',
    exFilterType: '',
    exSort: 'newest',
  });

  const activeFilters = () => [
    month !== localDate().slice(0, 7), endMonth, filters.exFilter !== 'all', filters.exDirectionFilter !== 'all',
    filters.exMin !== '', filters.exMax !== '', filters.exFilterType,
    filters.exSort !== 'newest',
  ].filter(Boolean).length;

  const filterCaption = () => t('filters') + (activeFilters() ? ` · ${activeFilters()}` : '');

  function journalResults() {
    const query = filters.exSearch.trim().toLocaleLowerCase(lang);
    const source = period.journal ?? period.rows;
    const paid = new Set(
      source
        .filter((row) => row.type === 'recurring-payment')
        .map((row) => row.scheduleId),
    );
    const visible = source
      .filter(
        (row) =>
          (!focus?.operation || focus.operation === row.id) &&
          (filters.exFilter === 'all' || row.categoryId === filters.exFilter) &&
          (filters.exDirectionFilter === 'all' || isIncome(row) === (filters.exDirectionFilter === 'income')) &&
          matchesType(row, filters.exFilterType, paid) &&
          (filters.exMin === '' || cents(row.amount) >= cents(filters.exMin)) &&
          (filters.exMax === '' || cents(row.amount) <= cents(filters.exMax)) &&
          (!query ||
            [row.name, row.note, paymentDisplayName(row, lang, profile)].some((text) =>
              text?.toLocaleLowerCase(lang).includes(query),
            )),
      )
      .sort((a, b) => {
        const date = b.date.localeCompare(a.date);
        const amount = cents(b.amount) - cents(a.amount);
        const order = {
          newest: date,
          oldest: -date,
          high: amount,
          low: -amount,
        };
        return order[filters.exSort] || date || a.id.localeCompare(b.id);
      });
    const currency = (value) => money(value, lang, 2);
    const known = period.journalKnown || expenseTotals(source).count !== null;
    const actual = expenseTotals(visible, known).actualExpenses;
    const plans = visible.filter((row) => !isIncome(row) && row.type === 'recurring');
    const knownIncome = period.journalKnown || incomeTotals(source, [], false).receivedIncome !== null;
    const income = incomeTotals(visible, [], knownIncome).receivedIncome;
    const labels = INCOME[lang];
    const chronological = ['newest', 'oldest'].includes(filters.exSort);
    const formatDate = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-CH' : 'de-CH', { dateStyle: 'medium', timeZone: 'UTC' });
    return `
        ${focus?.operation ? '<div class="hint">' + t('count') + ' · ' + visible.length + ' · ' + t('clear') + ' ↑</div>' : ''}
        <p id="exFiltered" role="status" data-filtered="${!!(focus || query || activeFilters())}">${t('filtered')} <b id="exFilteredCount">${visible.length}</b> · ${labels.received} <b>${income === null ? '—' : currency(income / 100)}</b>
          · ${t('total')} <b id="exFilteredTotal">${actual === null ? '—' : currency(actual / 100)}</b>${
            plans.length
              ? ` · ${t('scheduled')} <b id="exFilteredPlan">${currency(plans.reduce((sum, row) => sum + cents(row.amount), 0) / 100)}</b>`
              : ''
          }</p>
        ${
          visible.length
            ? `<div class="expense-scroll" tabindex="0" role="region" aria-labelledby="exJournal">
          <table class="table expense-table">
            <thead><tr><th>${t('date')}</th><th>${t('nameOrCategory')}</th><th>${t('amount')}</th><th>${t('type')}</th><th></th></tr></thead>
            <tbody>${visible
              .map(
                (row, index) => `
              <tr ${chronological && visible[index - 1]?.date === row.date ? 'data-repeat-date' : ''}>
                <td><span class="journal-date-desktop">${esc(row.date)}</span><time class="journal-date-mobile" datetime="${esc(row.date)}">${formatDate.format(new Date(row.date + 'T00:00:00Z'))}</time></td>
                <td><span class="category-symbol" aria-hidden="true">${categorySymbol(row.categoryId)}</span><b>${esc(paymentDisplayName(row, lang, profile) || categories.get(row.categoryId) || t('uncat'))}</b>
                  ${row.name ? `<div class="hint">${esc(categories.get(row.categoryId) ?? t('uncat'))}</div>` : ''}
                  ${row.note ? `<div class="hint">${esc(row.note)}</div>` : ''}
                </td>
                <td class="${isIncome(row) ? 'income-amount' : ''}">${row.type === 'recurring' ? '' : isIncome(row) ? '+' : '−'}${currency(row.amount)}</td>
                <td><span class="pill">${isIncome(row) ? labels[row.type === 'recurring-payment' ? 'confirmed' : row.type === 'recurring' ? 'planned' : 'income'] : t(row.type === 'recurring-payment' ? 'paid' : (TYPES[row.type] ?? 'regular'))}</span></td>
                <td>${
                  row.type === 'recurring-payment'
                    ? `<button class="btn" type="button" data-undo-payment="${esc(row.id)}"> ${isIncome(row) ? labels.undo : t('undo')}</button>`
                    : `<button class="btn" type="button" data-ex-edit="${esc(row.id)}">${t('edit')}</button>
                     <button class="btn" type="button" data-ex-del="${esc(row.id)}">${t('del')}</button>`
                }</td>
              </tr>`,
              )
              .join('')}</tbody>
          </table>
        </div>`
            : `<p class="muted">${t('empty')}</p>`
        }`;
  }

  function paint() {
    const reopenFilters = byId('exFilterSheet')?.open;
    const reopenEntry = byId('exComposer')?.closest('dialog')?.open;
    const { rows } = period;
    const edit = (period.journal ?? rows).find((row) => row.id === editing);
    const type = draft?.exType ?? edit?.type ?? 'regular';
    const direction = draft?.exDirection || (edit && isIncome(edit) ? 'income' : 'expense');
    const labels = INCOME[lang];
    const selection = draft?.exCategory || edit?.categoryId;
    const archived = profile.archivedCategories ?? {};
    const categoryOptions = new Map(
      [...categories].filter(
        ([id]) => (incomeCategory(id) === (direction === 'income') || id === edit?.categoryId && direction === (isIncome(edit) ? 'income' : 'expense')) &&
          (!Object.hasOwn(archived, id) || id === edit?.categoryId),
      ),
    );
    if (
      edit &&
      selection &&
      !categoryOptions.has(selection) &&
      selection === edit.categoryId
    )
      categoryOptions.set(selection, t('uncat'));
    const currency = (value) => money(value, lang, 2);
    const today = zurichDate();
    const paymentDate = byId('exPaymentDate')?.value;
    const paid = new Map(
      rows
        .filter((row) => row.type === 'recurring-payment')
        .map((row) => [row.scheduleId, row]),
    );
    const planned = period.schedule ?? [];
    const plannedIds = new Set(planned.map((row) => row.id));
    const paidRows = [...paid.values()];
    const paymentRows = [
      ...planned,
      ...paidRows.filter((row) => !plannedIds.has(row.scheduleId)),
    ];
    const sum = (entries) =>
      currency(
        entries.reduce((total, row) => total + cents(row.amount), 0) / 100,
      );
    const paymentName = (row) =>
      esc(paymentDisplayName(row, lang, profile) || categories.get(row.categoryId) || t('uncat'));
    const totals = expenseTotals(rows, period.known);
    const income = incomeTotals(rows, planned, period.known);
    const expensePlans = planned.filter((row) => !isIncome(row));
    const display = (amount) =>
      amount === null ? '—' : currency(amount / 100);
    const plannedAmount = (entries) =>
      period.known || planned.length ? sum(entries) : '—';
    root.innerHTML = `
      <div class="kicker">${t('kicker')}</div>
      <h1 class="h1">${labels.journal}</h1>
      <div class="expense-period-slot" id="exPeriodSlot">
        <div class="field" id="exPeriodField">
          <label for="exMonth">${t('month')}</label>
          <input id="exMonth" type="month" value="${month}" placeholder="YYYY-MM" maxlength="7">
        </div>
      </div>
      <div class="grid stats expense-stats">
        <div class="card stat"><label>${t('totalShort')}</label><strong id="exTotal">${display(totals.actualExpenses)}</strong><small>${month}</small></div>
        <div class="card stat"><label>${labels.received}</label><strong class="income-amount" id="exIncome">${display(income.receivedIncome)}</strong></div>
        <div class="card stat"><label>${t('additional')}</label><strong id="exExtra">${display(totals.additionalExpenses)}</strong></div>
        <div class="card stat"><label>${t('count')}</label><strong id="exCount">${totals.count ?? '—'}</strong><small>${labels.journal}</small></div>
      </div>
      <div class="card expense-entry" id="exComposer">
        <h2>${edit ? t('update') : labels[direction]}</h2>
        <form id="expenseForm">
          <div class="field"><label for="exDirection">${labels.direction}</label>
            <select id="exDirection" ${edit ? 'disabled' : ''}>${options(new Map([['expense', labels.expense], ['income', labels.income]]), direction)}</select></div>
          <div class="grid three">
            <div class="field">
              <label for="exName">${t('name')}</label>
              <input id="exName" maxlength="120" value="${esc(draft?.exName ?? edit?.name)}">
            </div>
            <div class="field">
              <label for="exAmount">${t('amount')}</label>
              <input id="exAmount" type="number" inputmode="decimal" min=".01" step=".01" required value="${esc(draft?.exAmount ?? edit?.amount)}">
            </div>
            <div class="field">
              <label for="exCategory">${t('category')}</label>
              <select id="exCategory" required>${options(categoryOptions, selection)}</select>
            </div>
            <div class="field">
              <label for="exDate">${t('date')}</label>
              <input id="exDate" type="date" required value="${esc(draft?.exDate ?? edit?.date ?? localDate())}">
            </div>
            <div class="field">
              <label for="exType">${t('type')}</label>
              <select id="exType" aria-describedby="exRecurringHint">
                ${options(new Map(Object.entries(TYPES).map(([id, key]) => [id, direction === 'income' ? labels[key] ?? t(key) : t(key)])), type)}
              </select>
              <div class="hint ${type === 'recurring' ? '' : 'hide'}" id="exRecurringHint">${direction === 'income' ? labels.recurring : t('recurringHint')}</div>
            </div>
            <div class="field expense-note">
              <label for="exNote">${t('note')}</label>
              <input id="exNote" maxlength="240" value="${esc(draft?.exNote ?? edit?.note)}">
            </div>
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">${edit ? t('update') : direction === 'income' ? labels.save : t('add')}</button>
            ${edit ? `<button class="btn" id="exCancel" type="button">${t('cancel')}</button>` : ''}
          </div>
        </form>
      </div>
      <div class="card expense-entry">
        <h2>${paymentRows.some(isIncome) ? labels.paymentTitle : t('payments')} · ${month}</h2>
        <div class="line"><span>${t('scheduled')}</span><b id="exScheduled">${plannedAmount(expensePlans)}</b></div>
        <div class="line"><span>${t('paid')}</span><b id="exPaid">${display(totals.confirmedRecurring)}</b></div>
        <div class="line"><span>${t('remaining')}</span><b id="exRemaining">${plannedAmount(expensePlans.filter((row) => !paid.has(row.id)))}</b></div>
        ${
          planned.some((row) => !paid.has(row.id)) && month <= today.slice(0, 7)
            ? `<div class="field">
          <label for="exPaymentDate">${paymentRows.some(isIncome) ? labels.paymentDate : t('paymentDate')}</label>
          <input id="exPaymentDate" type="date" min="${month}-01" max="${today}" value="${
            paymentDate?.startsWith(month + '-')
              ? esc(paymentDate)
              : today.startsWith(month + '-')
                ? today
                : ''
          }">
        </div>`
            : ''
        }
        ${paymentRows
          .map((row) => {
            const actual =
              row.type === 'recurring-payment' ? row : paid.get(row.id);
            return `<div class="line payment-line">
            <span><b>${paymentName(actual ?? row)}</b><br>${isIncome(row) ? labels[actual ? 'confirmed' : 'planned'] : t(actual ? 'paid' : 'unpaid')} · ${currency((actual ?? row).amount)}${actual ? ' · ' + esc(actual.date) : ''}</span>
            ${
              actual
                ? `<button class="btn" type="button" data-undo-payment="${esc(actual.id)}">${isIncome(row) ? labels.undo : t('undo')}</button>`
                : month <= today.slice(0, 7)
                  ? `<button class="btn" type="button" data-confirm-payment="${esc(row.id)}">${isIncome(row) ? labels.confirm : t('confirmPayment')}</button>`
                  : ''
            }
          </div>`;
          })
          .join('')}
      </div>
      <div class="card" id="exJournalCard">
        <h2 id="exJournal">${t('list')}</h2>
        <div class="expense-search">
          <div class="field"><label for="exSearch">${t('search')}</label>
            <input id="exSearch" type="search" placeholder="${t('searchShort')}" value="${esc(filters.exSearch)}"></div>
          <button class="btn mobile-only" id="exOpenFilters" type="button" aria-haspopup="dialog">${filterCaption()}</button>
        </div>
        <div id="exAdvancedFilters">
          <div class="grid expense-filters" id="exFilterFields">
          <div class="field"><label for="exDirectionFilter">${labels.direction}</label><select id="exDirectionFilter">${options(new Map([['all', t('all')], ['expense', labels.expense], ['income', labels.income]]), filters.exDirectionFilter)}</select></div>
          <div class="field"><label for="exEndMonth">${t('endMonth')}</label>
            <input id="exEndMonth" type="month" value="${endMonth}" placeholder="YYYY-MM"></div>
          <div class="field">
            <label for="exFilter">${t('filter')}</label>
            <select id="exFilter">${options(new Map([['all', t('all')], ...categories]), filters.exFilter)}</select>
          </div>
          <div class="field"><label for="exMin">${t('min')}</label>
            <input id="exMin" type="number" min="0" step=".01" inputmode="decimal" value="${esc(filters.exMin)}"></div>
          <div class="field"><label for="exMax">${t('max')}</label>
            <input id="exMax" type="number" min="0" step=".01" inputmode="decimal" value="${esc(filters.exMax)}"></div>
          <div class="field"><label for="exFilterType">${t('type')}</label><select id="exFilterType">
            ${options(new Map([['', t('allTypes')], ['actual', t('count')], ['total', t('combinedFilter')], ...Object.entries(TYPES).map(([id, key]) => [id, t(key)]), ['recurring-payment', t('paid')]]), filters.exFilterType)}
          </select></div>
          <div class="field"><label for="exSort">${t('sort')}</label><select id="exSort">
            ${options(new Map(['newest', 'oldest', 'high', 'low'].map((key) => [key, t(key)])), filters.exSort)}
          </select></div>
          </div>
          <button class="btn" type="button" id="exClear">${t('clear')}</button>
        </div>
        <dialog id="exFilterSheet" class="arctic-dialog expense-sheet" aria-labelledby="exFiltersTitle">
          <h2 id="exFiltersTitle">${t('filters')}</h2>
          <div id="exSheetFields"></div>
          <button type="button" class="btn primary" id="exCloseFilters">${t('filtersDone')}</button>
        </dialog>
        <div id="exResults">${journalResults()}</div>
      </div>`;
    if (mobileLayout.matches) root.insertBefore(byId('exJournalCard'), byId('exComposer'));
    if (reopenFilters && mobileLayout.matches) openFilters();
    else if (reopenEntry) openEntry(document.getElementById('quickExpense'), false);
  }

  function openFilters() {
    const dialog = byId('exFilterSheet');
    if (dialog.open) return;
    const advanced = byId('exAdvancedFilters');
    const periodField = byId('exPeriodField');
    const periodSlot = byId('exPeriodSlot');
    const journal = byId('exJournalCard');
    byId('exSheetFields').append(advanced);
    byId('exFilterFields').prepend(periodField);
    dialog.showModal();
    dialog.addEventListener('close', () => {
      periodSlot.append(periodField);
      journal.insertBefore(advanced, dialog);
      byId('exOpenFilters')?.focus({ preventScroll: true });
    }, { once: true });
  }

  async function render(nextProfile, nextLang, target, force = false) {
    const sameProfile = profile?.id === nextProfile.id;
    if (!sameProfile || target) {
      focus = target;
      month = localDate().slice(0, 7);
      filters = defaults();
      endMonth = '';
      if (target) {
        month = target.month;
        filters.exFilter = target.category;
        filters.exDirectionFilter = 'expense';
        filters.exFilterType = target.operation
          ? 'actual'
          : ({
              actual: 'actual',
              budget: 'recurring',
              total: 'total',
            }[target.mode] ?? '');
      }
      resetForm();
      root.replaceChildren();
    }
    profile = nextProfile;
    lang = nextLang;
    const token = ++generation;
    root.setAttribute('aria-busy', 'true');
    try {
      const data = await api.readPeriod(profile.id, month, endMonth);
      if (token !== generation) return;
      if (!force && !target && paintedProfile === profile && paintedLang === lang && paintedPeriod === data && byId('exResults')) return;
      if (sameProfile && byId('expenseForm')) draft = capture();
      period = data;
      categories = categoryList(profile, data.categories, lang);
      if (focus && !categories.has(focus.category))
        categories.set(focus.category, focus.name);
      for (const row of data.journal ?? data.rows)
        if (!categories.has(row.categoryId))
          categories.set(row.categoryId, row.name || row.categoryId);
      if (!categories.has(filters.exFilter)) filters.exFilter = 'all';
      paint();
      paintedProfile = profile;
      paintedLang = lang;
      paintedPeriod = data;
      if (target) byId('exJournal').scrollIntoView({ block: 'center' });
    } catch (error) {
      if (token !== generation) return;
      const notice = document.createElement('div');
      notice.className = 'card notice warn';
      notice.setAttribute('role', 'alert');
      notice.textContent = t('readError');
      root.replaceChildren(notice);
      api.readError(error);
    } finally {
      if (token === generation) root.setAttribute('aria-busy', 'false');
    }
  }

  function formAction(form, action, message) {
    if (pending || root.getAttribute('aria-busy') === 'true') return;
    const profileId = profile.id;
    pending = true;
    form.inert = true;
    return Promise.resolve().then(() => action(profileId))
      .then(() => {
        api.notify(t(message));
        return api.changed(profileId);
      })
      .catch(api.writeError)
      .finally(() => {
        pending = false;
        form.inert = false;
      });
  }

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = capture();
    const amount = cents(safeNum(input.exAmount)) / 100;
    if (!(amount > 0 && validDate(input.exDate) && input.exCategory)) {
      api.notify(t('invalid'));
      return;
    }
    const isEdit = editing !== null;
    const form = event.target;
    formAction(
      form,
      async (profileId) => {
        const now = new Date().toISOString();
        await api.saveExpense(
          {
            id: editing ?? 'exp-' + crypto.randomUUID(),
            profileId,
            amount,
            ...(input.exDirection === 'income' ? { direction: 'income' } : {}),
            date: input.exDate,
            categoryId: input.exCategory,
            name: input.exName.trim(),
            note: input.exNote.trim(),
            type: Object.hasOwn(TYPES, input.exType) ? input.exType : 'regular',
            createdAt: now,
            updatedAt: now,
          },
          isEdit,
        );
        if (profile.id !== profileId) return;
        if (!isEdit || input.exDate.slice(0, 7) !== month) {
          focus = null;
          month = input.exDate.slice(0, 7);
          filters = defaults();
          endMonth = '';
        }
        resetForm();
        form.reset();
        byId('exAmount').value = '';
        byId('exNote').value = '';
        byId('exName').value = '';
        byId('exType').value = 'regular';
        byId('exDate').value = localDate();
        root.querySelector('dialog[open]')?.close();
      },
      'saved',
    );
  });

  root.addEventListener('change', ({ target }) => {
    if (target.id === 'exDirection') {
      draft = { ...capture(), exCategory: '' };
      paint();
      byId('exDirection').focus({ preventScroll: true });
    } else if (target.id === 'exType') {
      byId('exRecurringHint').classList.toggle(
        'hide',
        target.value !== 'recurring',
      );
    } else if (target.id === 'exMonth' || target.id === 'exEndMonth') {
      const start = target.id === 'exMonth' ? target.value : month;
      const end = target.id === 'exEndMonth' ? target.value : endMonth;
      if (!validMonth(start) || (end && (!validMonth(end) || end < start))) {
        target.value = target.id === 'exMonth' ? month : endMonth;
        api.notify(api.translate('invalidMonth'));
        return;
      }
      focus = null;
      month = start;
      endMonth = end;
      if (editing) {
        resetForm();
        paint();
      }
      render(profile, lang, undefined, true);
    } else if (Object.hasOwn(filters, target.id)) {
      focus = null;
      filters[target.id] = target.value;
      byId('exResults').innerHTML = journalResults();
      byId('exOpenFilters').textContent = filterCaption();
    }
  });

  root.addEventListener('input', ({ target }) => {
    if (
      ['exMonth', 'exEndMonth'].includes(target.id) &&
      target.type === 'text' &&
      validMonth(target.value)
    )
      target.dispatchEvent(new Event('change', { bubbles: true }));
    if (target.id !== 'exSearch' || !filters) return;
    focus = null;
    filters.exSearch = target.value;
    byId('exResults').innerHTML = journalResults();
  });

  let confirmingAction = false;
  async function authorize(button, id, message) {
    if (confirmingAction || pending) return false;
    const originalProfile = profile, originalPeriod = period;
    confirmingAction = true;
    try {
      return await holdConfirmation(message, lang) && profile === originalProfile && period === originalPeriod &&
        !pending && root.getAttribute('aria-busy') !== 'true' && button.isConnected &&
        (period.journal ?? period.rows).some((row) => row.id === id);
    } finally { confirmingAction = false; }
  }
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button || confirmingAction || pending || root.getAttribute('aria-busy') === 'true') return;
    if (button.dataset.confirmPayment) {
      const date = byId('exPaymentDate')?.value;
      if (
        !validDate(date) ||
        !date.startsWith(month + '-') ||
        date > zurichDate()
      ) {
        api.notify(t('invalidPaymentDate'));
        return;
      }
      const id = button.dataset.confirmPayment;
      formAction(
        root,
        (profileId) => api.confirmPayment(profileId, month, id, date),
        'paymentSaved',
      );
    }
    if (button.dataset.undoPayment) {
      const id = button.dataset.undoPayment;
      const receipt = (period.journal ?? period.rows).find((row) => row.id === id);
      if (!receipt || !await authorize(button, id, isIncome(receipt) ? INCOME[lang].undo + '?' : t('confirmUndo'))) return;
      formAction(
        root,
        (profileId) => api.undoPayment(profileId, id),
        'paymentSaved',
      );
    }
    if (button.id === 'exClear') {
      focus = null;
      filters = defaults();
      endMonth = '';
      month = localDate().slice(0, 7);
      render(profile, lang, undefined, true).then(() =>
        byId('exClear')?.focus({ preventScroll: true }),
      );
    }
    if (button.id === 'exOpenFilters') openFilters();
    if (button.id === 'exCloseFilters') byId('exFilterSheet').close();
    if (button.id === 'exCancel' || button.dataset.exEdit) {
      if (button.id === 'exCancel') byId('exComposer')?.closest('dialog')?.close();
      draft = null;
      editing = button.dataset.exEdit ?? null;
      paint();
      if (editing) openEntry(button);
      else byId('exAmount').focus();
    }
    if (button.dataset.exDel) {
      const id = button.dataset.exDel;
      const receipt = (period.journal ?? period.rows).find((row) => row.id === id);
      if (!receipt || !await authorize(button, id, isIncome(receipt) ? t('deleteIncome') : t('confirm'))) return;
      formAction(
        root,
        async (profileId) => {
          await api.removeExpense(profileId, id);
          if (profile.id === profileId && editing === id) {
            resetForm();
            paint();
          }
        },
        'deleted',
      );
    }
  });

  function openEntry(trigger, focus = true) {
    const entry = byId('exComposer');
    if (!entry || root.querySelector('dialog[open]')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'arctic-dialog expense-sheet';
    const title = entry.querySelector('h2');
    title.id = 'expenseSheetTitle';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn sheet-close';
    close.textContent = t('cancel');
    close.onclick = () => dialog.close();
    entry.before(dialog);
    dialog.append(entry);
    entry.prepend(close);
    dialog.addEventListener('close', () => {
      close.remove();
      dialog.replaceWith(entry);
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
    if (focus) byId('exAmount').focus();
  }

  return {
    render,
    openEntry,
    suspend() {
      generation++;
      root.setAttribute('aria-busy', 'true');
    },
  };
}
