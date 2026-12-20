import { createDashboard } from './modules/dashboard-view.mjs';
import { dashboard, previousMonth } from './modules/dashboard.mjs';
import { CANTONS, RESERVE_ID } from './modules/payroll.mjs';
import {
  createPayrollView,
  payrollSummary,
  payrollText,
} from './modules/payroll-view.mjs';
import { snapshot, zurichDate } from './modules/months.mjs';
import {
  BASE,
  MODELS,
  budgetRows,
  calculatePayroll,
  cents,
  localDate,
  safeNum,
  summarizeMonth,
  validMonth,
} from './modules/finance.mjs';
import { categoryList, WORDS } from './modules/expense-labels.mjs';
import {
  I18N,
  budgetName,
  escapeHtml as esc,
  money as currency,
} from './modules/i18n.mjs';
import {
  decodeBackup,
  migrateLegacy,
  newProfile,
  newState,
  profileNumber,
} from './modules/state.mjs';
import { ConflictError, openStore, readLegacy } from './modules/storage.mjs';

const $ = (id) => document.getElementById(id);
const NAV = [
  ['onboarding', 'navStart'],
  ['dashboard', 'navDash'],
  ['budget', 'navBudget'],
  ['history', 'navHistory'],
  ['expenses', 'navExpenses'],
  ['goals', 'navGoals'],
  ['settings', 'navSettings'],
];
const PROFILE_FIELDS = {
  profileName: 'name',
  pAge: 'age',
  pPermit: 'permit',
  pFamily: 'family',
  pChildren: 'children',
  pChurch: 'church',
  pCanton: 'canton',
  pMunicipality: 'municipality',
  pRent: 'rent',
  pHealth: 'health',
  pHousehold: 'householdSize',
  pSerafe: 'serafeAnnual',
  pHours: 'workHours',
  pNbu: 'nbuRate',
  pBvg: 'bvg',
  pTariff: 'taxTariff',
  pTax: 'taxRate',
};
const SETTINGS_FIELDS = [
  'age',
  'permit',
  'family',
  'church',
  'region',
  'taxRate',
  'socialRate',
  'bvg',
  'nbuRate',
  'otherDeduct',
];
const EMPTY_PERIOD = { extra: 0, recurring: [], categories: [] };
const periods = new Map();
const channel =
  typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('sbo-data')
    : null;
let state, store, expenseView, monthView, toastTimer, statusKey;
let current = 'onboarding',
  generation = 0,
  blocked = false,
  changingData = false;
let payrollProfile, payrollInputs, cachedPayroll, displayedMonth;

const activeProfile = () =>
  state.profiles.find((profile) => profile.id === state.activeProfileId);
const monthNow = () => localDate().slice(0, 7);
const tr = (key) => I18N[state.lang][key] ?? key;
const money = (amount, digits = 0) => currency(amount, state.lang, digits);
const cash = (amount) => currency(amount / 100, state.lang, 2, 0);

function notify(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1700);
}

function storageMessage(key) {
  statusKey = key;
  $('storageMessage').textContent = key ? tr(key) : '';
  $('storageMessage').classList.toggle('hide', !key);
}

function readError(error) {
  if (error instanceof ConflictError) {
    blocked = true;
    storageMessage('storageConflict');
  }
}

function writeError(error) {
  readError(error);
  if (!blocked) storageMessage('storageError');
}

async function write(action) {
  if (!store || blocked) throw new ConflictError();
  await action(store);
  if (!blocked) storageMessage(null);
  channel?.postMessage('changed');
}

function persist(message) {
  if (!store || blocked) return;
  write((db) => db.save(state))
    .then(() => {
      if (message) notify(tr(message));
    })
    .catch(writeError);
}

const periodKey = (profileId, month) => JSON.stringify([profileId, month]);

function readPeriod(profileId, month) {
  const key = periodKey(profileId, month);
  if (!periods.has(key)) {
    const read =
      store && !blocked
        ? store.readPeriod(profileId, month)
        : Promise.reject(new Error('Storage unavailable'));
    const entry = { read };
    periods.set(key, entry);
    if (periods.size > 2) periods.delete(periods.keys().next().value);
    read.then(
      (data) => {
        entry.data = data;
      },
      () => {
        if (periods.get(key) === entry) periods.delete(key);
      },
    );
  }
  return periods.get(key).read;
}

function payroll(profile) {
  const inputs = [
    profile.gross,
    profile.netInput,
    profile.salaryMode,
    profile.payments,
    profile.age,
    profile.socialRate,
    profile.taxRate,
    profile.nbuRate,
    profile.workHours,
    profile.bvg,
    profile.otherDeduct,
  ];
  if (
    profile !== payrollProfile ||
    !inputs.every((input, i) => input === payrollInputs[i])
  ) {
    payrollProfile = profile;
    payrollInputs = inputs;
    cachedPayroll = calculatePayroll(profile);
  }
  return cachedPayroll;
}

function syncProfile() {
  const profile = activeProfile();
  $('pCanton').replaceChildren(
    ...CANTONS.map((canton) => new Option(canton, canton)),
  );
  for (const [id, key] of Object.entries(PROFILE_FIELDS))
    $(id).value = profile[key];
  for (const id of SETTINGS_FIELDS) $(id).value = profile[id];
  $('salaryMode').value = profile.salaryMode;
  $('payments').value = profile.payments;
  $('gross').value =
    profile.salaryMode === 'net' ? profile.netInput : profile.gross;
  $('goalName').value = profile.goal.name;
  $('goalTarget').value = profile.goal.target;
  $('alreadySaved').value = profile.goal.saved;
  $('goalContribution').value = '';
  $('historyMonth').value = monthNow();
  syncHistoryInput();
  renderProfileSelector();
  renderModelButtons();
  syncSalaryLabel();
}

function syncSalaryLabel() {
  $('salaryInputLabel').textContent = tr(
    activeProfile().salaryMode === 'net' ? 'netInput' : 'grossLabel',
  );
}

function renderProfileSelector() {
  const select = $('profileSelect');
  select.replaceChildren(
    ...state.profiles.map((profile) => new Option(profile.name, profile.id)),
  );
  select.value = state.activeProfileId;
  $('deleteProfile').disabled = state.profiles.length < 2;
}

function renderNav(rebuild = false) {
  for (const id of ['nav', 'mobileNav']) {
    const nav = $(id);
    if (rebuild || !nav.children.length) {
      nav.replaceChildren(
        ...NAV.map(([page, key]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.view = page;
          button.textContent = tr(key);
          button.addEventListener('click', () => show(page));
          return button;
        }),
      );
    }
    for (const button of nav.children) {
      const active = button.dataset.view === current;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }
  revealMobileNav();
}

function revealMobileNav() {
  const nav = $('mobileNav');
  const active = nav.querySelector('.active');
  if (!active || !nav.clientWidth) return;
  const target = active.getBoundingClientRect();
  const viewport = nav.getBoundingClientRect();
  if (target.right > viewport.right)
    nav.scrollLeft += target.right - viewport.right;
  if (target.left < viewport.left)
    nav.scrollLeft -= viewport.left - target.left;
}

function show(page) {
  if (changingData) return;
  const changed = current !== page;
  if (current === 'expenses' && changed) expenseView?.suspend();
  current = page;
  for (const view of document.querySelectorAll('.view'))
    view.classList.toggle('active', view.id === 'view-' + page);
  renderNav();
  if (changed) window.scrollTo(0, 0);
  return render();
}

function renderModelButtons() {
  for (const button of document.querySelectorAll('[data-model]')) {
    const selected = button.dataset.model === activeProfile().model;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
}

function translate() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]'))
    el.textContent = tr(el.dataset.i18n);
  $('brandSub').textContent = tr('brandSub');
  $('localNote').textContent = tr('localNote');
  $('language').textContent = state.lang === 'de' ? 'RU' : 'DE';
  for (const id of ['language', 'theme'])
    $(id).setAttribute('aria-label', tr(id));
  $('historyMonth').placeholder = tr('monthFormat');
  syncSalaryLabel();
  storageMessage(statusKey);
  renderNav(true);
  renderTestStatus();
}

function renderDeductions(target, profile, c) {
  const percent = (value) =>
    new Intl.NumberFormat(state.lang, { maximumFractionDigits: 2 }).format(
      value,
    ) + '%';
  const nbu =
    profile.workHours < 8
      ? tr('nbuNoCover')
      : profile.nbuRate > 0
        ? tr('nbuPersonal') + ' ' + percent(profile.nbuRate)
        : tr('nbuUnknown');
  const lines = [
    [tr('ahvDeduction') + ' · ' + percent(c.ahvRate), c.ahvIveo],
    [tr('alvDeduction') + ' · ' + percent(c.alvRate), c.alv],
    [tr('taxDeduction') + ' · ' + profile.taxTariff, c.tax],
    [nbu, c.nbu],
    [tr(c.bvgEstimated ? 'bvgEstimate' : 'bvgManual'), c.bvg],
    [tr('otherDeduct'), c.other],
    [tr('totalDeductions'), c.deductions],
    [tr('netEstimate'), c.net],
  ];
  $(target).innerHTML =
    lines
      .map(
        ([label, amount]) =>
          `<div class="line"><span>${esc(label)}</span><b>${money(amount, 2)}</b></div>`,
      )
      .join('') + `<p class="hint">${tr('deductionsHint')}</p>`;
}

const renderPayrollSettings = createPayrollView(
  $('payrollSettings'),
  (profile, settings) => {
    if (blocked || changingData || activeProfile() !== profile) return;
    profile.payroll = settings;
    $('legacyDeductions').hidden = settings.enabled;
    persist('saved');
  },
);

let journalTarget;
const dash = createDashboard({
  cash,
  tr,
  persist,
  refresh: () => render(),
  open(target) {
    journalTarget = target;
    show('expenses');
  },
  async pay(profileId, month, id, date, revoke) {
    try {
      await write((db) =>
        revoke
          ? db.undoPayment(profileId, revoke)
          : db.confirmPayment(profileId, month, id, date),
      );
      periods.clear();
      if (activeProfile().id === profileId) {
        notify(WORDS[state.lang].paymentSaved);
        await render();
      }
    } catch (error) {
      writeError(error);
    }
  },
});

async function renderDashboard(profile, isCurrent) {
  const today = zurichDate().slice(0, 7);
  const { month, mode } = dash.prepare(profile, state.lang, today);
  paintDashboard(profile, null, null, 'expenseLoading');
  try {
    if (!store || blocked) throw new ConflictError();
    const current = month === today;
    const [data, prior] = await Promise.all([
      current
        ? readPeriod(profile.id, month)
        : store.readMonth(profile.id, month),
      store.readMonth(profile.id, previousMonth(month)),
    ]);
    if (!isCurrent()) return;
    if (today !== zurichDate().slice(0, 7)) return render();
    const base = current
      ? snapshot(profile, month, data.schedule, data.categories)
      : data.base;
    const report = dashboard(
      base,
      current ? data.rows : [...data.operations, ...data.knownRecurring],
      mode,
    );
    const previous = dashboard(
      prior.base,
      [...prior.operations, ...prior.knownRecurring],
      mode,
    );
    const largest = dash.paint(report, previous, month);
    if (base?.payrollDetails)
      $('dashboardDeductions').innerHTML = payrollSummary(
        base.payrollDetails,
        state.lang,
        base.payrollCarried === true,
      );
    else if (current)
      renderDeductions('dashboardDeductions', profile, payroll(profile));
    paintDashboard(profile, report, largest, null, current);
  } catch (error) {
    if (!isCurrent()) return;
    readError(error);
    paintDashboard(profile, null, null, 'expenseUnavailable');
  }
}

function paintDashboard(profile, summary, largest, status, current) {
  const modelText = tr(
    'model' + profile.model[0].toUpperCase() + profile.model.slice(1),
  );
  $('modelText').textContent = modelText;
  const el = $('actualExpenseSummary');
  el.textContent = status ? tr(status) : '';
  el.classList.toggle('notice', status === 'expenseUnavailable');
  el.classList.toggle('warn', status === 'expenseUnavailable');
  $('net').textContent = summary?.net == null ? '—' : cash(summary.net);
  $('spend').textContent =
    summary?.spending == null ? '—' : cash(summary.spending);
  if (summary?.balance == null) {
    for (const id of ['left', 'rate']) $(id).textContent = '—';
    $('left').className = '';
    for (const id of ['distribution', 'chart', 'recommendation'])
      $(id).replaceChildren();
    return;
  }
  const { net, spending, balance, rate } = summary;
  $('left').textContent = cash(balance);
  $('left').className = balance >= 0 ? 'good' : 'bad';
  $('rate').textContent = rate === null ? '—' : rate.toFixed(1) + '%';
  const dist = [
    [tr('netLegend'), net],
    [tr('expenseLegend'), spending],
    [tr('savingLegend'), Math.max(0, balance)],
  ];
  const chartMax = Math.max(...dist.map(([, amount]) => amount), 1);
  $('distribution').innerHTML = dist
    .map(
      ([name, value]) =>
        `<div class="line"><span>${name}</span><b>${cash(value)}</b></div>
      <div class="bar"><span style="width:${(Math.max(0, value) / chartMax) * 100}%"></span></div>`,
    )
    .join('');
  $('chart').innerHTML = dist
    .map(
      ([name, value]) =>
        `<div class="col"><i style="height:${(Math.max(0, value) / chartMax) * 100}%"></i><small>${name}</small></div>`,
    )
    .join('');
  $('recommendation').innerHTML = `
    <div class="notice ${balance < 0 ? 'warn' : ''}">${tr(balance < 0 ? 'deficit' : 'surplus')} · <b>${cash(Math.abs(balance))}</b></div>
    <p class="muted">${tr('largest')} · <b>${largest ? esc(largest) : '—'}</b></p>
    <p class="muted">${tr('savePotential')} <b>${cash(Math.max(0, balance))}</b>.</p><p class="hint">${current ? modelText : ''}</p>`;
}

function paintBudget(profile, rows) {
  $('budgetRows').innerHTML = rows
    .map((row) =>
      row.id === RESERVE_ID
        ? `<tr><td>${payrollText(state.lang, 'reserve')}</td><td>${cash(row.amount)}</td><td></td></tr>`
        : `
    <tr><td><input aria-label="${tr('category')}" data-rowname="${esc(row.id)}" value="${esc(budgetName(row, profile, state.lang))}"></td>
    <td><input aria-label="${tr('manualBudget')}" type="number" inputmode="decimal" min="0" step=".01" data-rowamount="${esc(row.id)}" value="${row.amount / 100}"><small class="good"></small></td>
    <td><button class="btn" type="button" data-remove="${esc(row.id)}" aria-label="${tr('delete')}">×</button></td></tr>`,
    )
    .join('');
}

function paintBudgetTotals(profile, summary, data, status) {
  const categories = data?.categories;
  const paid = new Map(
    (data?.rows ?? [])
      .filter((row) => row.type === 'recurring-payment')
      .map((row) => [row.scheduleId, row]),
  );
  for (const input of $('budgetRows').querySelectorAll('[data-rowamount]')) {
    const payment = paid.get('budget:' + input.dataset.rowamount);
    const label = input.nextElementSibling;
    label.textContent = payment
      ? WORDS[state.lang].paid + ' · ' + cash(cents(payment.amount))
      : '';
  }
  $('budgetTotal').textContent =
    summary?.budget != null ? cash(summary.budget) : '—';
  const groups = $('budgetRecurring');
  groups.replaceChildren();
  if (status) {
    const note = document.createElement('p');
    note.className = status === 'expenseUnavailable' ? 'notice warn' : 'hint';
    note.textContent = tr(status);
    groups.append(note);
  } else {
    const names = categoryList(profile, categories, state.lang);
    groups.innerHTML =
      (summary.reserve?.amount === null
        ? `<p class="notice warn">${payrollText(state.lang, 'incomplete')}</p>`
        : '') +
      (summary.recurring.length ? `<h3>${tr('recurringBudget')}</h3>` : '') +
      summary.recurring
        .map(
          (row) =>
            `<div class="line"><span>${esc(names.get(row.categoryId) ?? WORDS[state.lang].uncat)}</span><b>${money(row.amount / 100, 2)}</b></div>`,
        )
        .join('');
  }
}

function paintGoal(profile, summary, status) {
  const goal = profile.goal;
  const pct =
    goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
  const remaining = Math.max(0, goal.target - goal.saved);
  $('goalLabel').textContent = goal.name;
  $('goalPercent').textContent = pct.toFixed(1) + '%';
  $('goalBar').style.width = pct + '%';
  $('goalSoFar').textContent = money(goal.saved, 2);
  $('goalRemain').textContent = money(remaining, 2);
  $('goalEta').textContent = status
    ? tr(status)
    : remaining === 0
      ? tr('goalComplete')
      : summary.reserve?.amount === null
        ? payrollText(state.lang, 'incomplete')
        : summary.plannedBalance > 0
          ? `${tr('goalEta')} ${Math.ceil(cents(remaining) / summary.plannedBalance)} ${tr('months')}`
          : tr('goalNoRate');
}

function activeHistory() {
  return state.history
    .filter((row) => row.profileId === state.activeProfileId)
    .sort((a, b) => a.month.localeCompare(b.month));
}

function syncHistoryInput() {
  const row = state.history.find(
    (row) =>
      row.profileId === state.activeProfileId &&
      row.month === $('historyMonth').value,
  );
  $('actualSaved').value = row?.actual ?? '';
  $('historyNote').value = row?.note ?? '';
}

function renderHistory() {
  const rows = activeHistory();
  const recent = rows.slice(-12);
  const max = Math.max(1, ...recent.map((row) => row.actual));
  const date = new Intl.DateTimeFormat(state.lang, {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
  const label = (month) => date.format(new Date(month + '-01T00:00:00Z'));
  $('historyChart').innerHTML = recent.length
    ? recent
        .map(
          (row) => `
    <div class="history-bar" title="${esc(row.note)}">
      <b>${money(row.actual, 2)}</b><div class="history-bar-fill" style="height:${Math.max(2, (row.actual / max) * 125)}px"></div>
      <small>${label(row.month)}</small>
    </div>`,
        )
        .join('')
    : tr('noHistory');
  $('historyTotal').textContent = money(
    rows.reduce((sum, row) => sum + cents(row.actual), 0) / 100,
    2,
  );
  $('historyRows').innerHTML = rows.length
    ? rows
        .reverse()
        .map(
          (row) => `
    <div class="history-row"><span><b>${label(row.month)}</b><small class="muted">${esc(row.note)}</small></span>
    <b>${money(row.actual, 2)}</b><button class="btn" type="button" data-del-month="${row.month}">${tr('delete')}</button></div>`,
        )
        .join('')
    : tr('noHistory');
}

async function renderMonthView() {
  const id = state.activeProfileId;
  const month = $('historyMonth').value;
  try {
    if (!store || blocked) return;
    const { createMonthView } = await import('./modules/month-view.mjs');
    if (
      current !== 'history' ||
      id !== state.activeProfileId ||
      month !== $('historyMonth').value
    )
      return;
    monthView ??= createMonthView($('historySnapshot'), {
      read: (...args) => store.readMonth(...args),
      save: async (base) => {
        await write((db) => db.saveMonth(base));
        periods.clear();
        notify(tr('saved'));
      },
      error: writeError,
    });
    await monthView.render(activeProfile(), month, state.lang);
  } catch (error) {
    writeError(error);
  }
}

async function render({ rebuildBudget = true } = {}) {
  const token = ++generation;
  if (store && !blocked && store.observedMonth < zurichDate().slice(0, 7)) {
    try {
      await write((db) => db.rollover());
      periods.clear();
    } catch (error) {
      writeError(error);
    }
    if (token !== generation) return;
  }
  const page = current;
  const profile = activeProfile();
  const month = profile.payroll?.enabled
    ? zurichDate().slice(0, 7)
    : monthNow();
  displayedMonth = monthNow();
  const isCurrent = () =>
    token === generation &&
    current === page &&
    profile.id === state.activeProfileId;
  if (page === 'onboarding') return;
  if (page === 'settings') {
    $('legacyDeductions').hidden = !!profile.payroll?.enabled;
    renderPayrollSettings(profile, state.lang, zurichDate().slice(0, 7));
    renderDeductions('deductionRows', profile, payroll(profile));
    return;
  }
  if (page === 'history') {
    renderHistory();
    return renderMonthView();
  }
  if (page === 'expenses') {
    const target = journalTarget;
    journalTarget = null;
    if (expenseView) return expenseView.render(profile, state.lang, target);
    try {
      const { createExpenses } = await import('./modules/expenses.mjs');
      if (isCurrent()) {
        expenseView ??= createExpenses($('expenseApp'), {
          readPeriod: (id, month, end) =>
            end && end !== month
              ? store.readPeriod(id, month, end)
              : readPeriod(id, month),
          archiveCategory,
          confirmPayment: (...args) =>
            write((db) => db.confirmPayment(...args)),
          undoPayment: (...args) => write((db) => db.undoPayment(...args)),
          notify,
          translate: tr,
          writeError,
          readError,
          saveExpense: (item, editing) =>
            write((db) => db.saveExpense(item, editing)),
          saveCategory: (item) => saveCategory(item),
          removeExpense: (id, entry) =>
            write((db) => db.removeExpense(id, entry)),
          changed(profileId) {
            periods.clear();
            if (profileId === state.activeProfileId) return render();
          },
        });
        await expenseView.render(profile, state.lang, target);
      }
    } catch (error) {
      readError(error);
      if (isCurrent()) $('expenseApp').textContent = tr('expenseUnavailable');
    }
    return;
  }

  if (page === 'dashboard') return renderDashboard(profile, isCurrent);
  const salary = profile.payroll?.enabled
    ? calculatePayroll(profile, month)
    : payroll(profile);
  if (page === 'budget' && rebuildBudget)
    paintBudget(
      profile,
      budgetRows(profile, Number(month.slice(0, 4)), Number(month.slice(5))),
    );
  const paint = (data, status) => {
    const summary = data ? summarizeMonth(profile, month, data, salary) : null;
    if (page === 'budget') paintBudgetTotals(profile, summary, data, status);
    if (page === 'goals') paintGoal(profile, summary, status);
  };
  const cached = periods.get(periodKey(profile.id, month))?.data;
  if (cached) {
    paint(cached);
    return;
  }
  paint(null, 'expenseLoading');

  try {
    const data = await readPeriod(profile.id, month);
    if (!isCurrent()) return;
    if (
      (profile.payroll?.enabled ? zurichDate().slice(0, 7) : monthNow()) !==
      month
    )
      return render();
    paint(data);
  } catch (error) {
    if (!isCurrent()) return;
    readError(error);
    paint(null, 'expenseUnavailable');
  }
}

function editProfileField(input, key) {
  if (!key || blocked || changingData) return;
  const profile = activeProfile();
  const previous = profile[key];
  if (input.type === 'number') {
    profile[key] = profileNumber(key, input.value);
  } else {
    profile[key] = input.value.trim() || previous;
  }
  input.value = profile[key];
  if (previous === profile[key]) return;
  for (const [id, field] of Object.entries(PROFILE_FIELDS))
    if (field === key) $(id).value = profile[key];
  if (SETTINGS_FIELDS.includes(key)) $(key).value = profile[key];
  if (key === 'name') renderProfileSelector();
  persist();
  if (current === 'settings') render();
}

async function saveCategory(item) {
  const profile = activeProfile();
  if (profile.id !== item.profileId) throw new ConflictError();
  // The category and its optional manual Budget row enter storage together.
  const row = {
    id: 'custom-exp-' + item.id,
    name: item.name,
    base: 0,
    type: 'custom',
    expenseCategoryId: item.id,
  };
  if (changingData) throw new ConflictError();
  changingData = true;
  try {
    const next = structuredClone(state);
    next.profiles
      .find((candidate) => candidate.id === item.profileId)
      .custom.push(row);
    await write((db) => db.saveCategory(item, next));
    profile.custom.push(row);
  } finally {
    changingData = false;
  }
}

async function archiveCategory(profileId, id, name) {
  if (changingData || profileId !== state.activeProfileId)
    throw new ConflictError();
  changingData = true;
  const profile = activeProfile();
  const archived = { ...profile.archivedCategories };
  if (Object.hasOwn(archived, id)) delete archived[id];
  else Object.defineProperty(archived, id, { value: name, enumerable: true });
  const next = {
    ...state,
    profiles: state.profiles.map((row) =>
      row.id === profileId ? { ...row, archivedCategories: archived } : row,
    ),
  };
  try {
    await write((db) => db.save(next));
    profile.archivedCategories = archived;
  } finally {
    changingData = false;
  }
}

function budgetChange(event) {
  if (blocked || changingData) return;
  const input = event.target;
  const profile = activeProfile();
  if (input.dataset.rowamount) {
    profile.amounts[input.dataset.rowamount] =
      cents(safeNum(input.value)) / 100;
    input.value = profile.amounts[input.dataset.rowamount];
  } else if (input.dataset.rowname) {
    const id = input.dataset.rowname;
    const name = input.value.trim();
    const custom = profile.custom.find((row) => row.id === id);
    if (custom && name) custom.name = name;
    else if (!custom && name) profile.categoryNames[id] = name;
    else if (!custom) delete profile.categoryNames[id];
    const row = budgetRows(profile, Number(monthNow().slice(0, 4))).find(
      (row) => row.id === id,
    );
    input.value = budgetName(row, profile, state.lang);
  } else return;
  persist();
  render({ rebuildBudget: false });
}

function deleteBudgetRow(event) {
  const id = event.target.closest('[data-remove]')?.dataset.remove;
  if (!id || blocked || changingData) return;
  const profile = activeProfile();
  const custom = profile.custom.find((row) => row.id === id);
  if (custom) {
    const categoryId = custom.expenseCategoryId ?? 'budget-' + id;
    profile.retainedCategories = {
      ...profile.retainedCategories,
      [categoryId]: custom.name,
    };
    profile.archivedCategories = {
      ...profile.archivedCategories,
      [categoryId]: custom.name,
    };
    profile.custom = profile.custom.filter((row) => row.id !== id);
    delete profile.amounts[id];
    delete profile.categoryNames[id];
    persist();
    render();
  } else {
    const input = $('budgetRows').querySelector(
      '[data-rowamount="' + id + '"]',
    );
    input.value = 0;
    budgetChange({ target: input });
  }
}

function switchProfile(id, message) {
  if (
    blocked ||
    changingData ||
    !state.profiles.some((profile) => profile.id === id)
  )
    return;
  state.activeProfileId = id;
  syncProfile();
  persist(message);
  render();
}

async function replaceData(action, after) {
  if (changingData || blocked || !store) return;
  changingData = true;
  $('view-settings').inert = true;
  try {
    await write(action);
    periods.clear();
    changingData = false;
    after();
  } catch (error) {
    writeError(error);
  } finally {
    changingData = false;
    $('view-settings').inert = false;
  }
}

async function exportJson() {
  try {
    await store.rollover();
    const backup = await store.backup();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'swiss-budget-optimizer.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    writeError(error);
  }
}

async function importJson(file) {
  let backup;
  try {
    backup = decodeBackup(JSON.parse(await file.text()));
  } catch {
    notify(tr('invalidFile'));
    return;
  }
  if (!confirm(tr('confirmImport'))) return;
  return replaceData(
    (db) =>
      db.replace(
        backup.state,
        backup.expenseData,
        backup.months,
        backup.observedMonth,
      ),
    () => location.reload(),
  );
}

function bind() {
  for (const [id, field] of Object.entries(PROFILE_FIELDS)) {
    $(id).addEventListener('change', ({ target }) =>
      editProfileField(target, field),
    );
  }
  for (const id of SETTINGS_FIELDS)
    $(id).addEventListener('change', ({ target }) =>
      editProfileField(target, id),
    );
  for (const button of document.querySelectorAll('[data-model]')) {
    button.addEventListener('click', () => {
      if (
        blocked ||
        changingData ||
        !Object.hasOwn(MODELS, button.dataset.model)
      )
        return;
      activeProfile().model = button.dataset.model;
      persist();
      renderModelButtons();
      render();
    });
  }
  $('continue').onclick = () => {
    state.onboarded = true;
    persist();
    show('dashboard');
  };
  const updateSalary = (message) => {
    if (blocked || changingData) return;
    const profile = activeProfile();
    const key = profile.salaryMode === 'net' ? 'netInput' : 'gross';
    profile[key] = cents(safeNum($('gross').value)) / 100;
    profile.payments = Number($('payments').value);
    persist(message);
    render();
  };
  $('recalc').onclick = () => updateSalary('saved');
  $('gross').onchange = () => updateSalary();
  $('payments').onchange = () => updateSalary();
  $('salaryMode').onchange = () => {
    if (blocked || changingData) return;
    const profile = activeProfile();
    const result = payroll(profile);
    profile.salaryMode = $('salaryMode').value;
    if (profile.salaryMode === 'net')
      profile.netInput = cents(result.net) / 100;
    else
      profile.gross =
        cents((result.monthlyGross * 12) / profile.payments) / 100;
    $('gross').value =
      profile.salaryMode === 'net' ? profile.netInput : profile.gross;
    syncSalaryLabel();
    persist();
    render();
  };
  $('budgetRows').addEventListener('change', budgetChange);
  $('budgetRows').addEventListener('click', deleteBudgetRow);
  $('addCategory').onclick = () => {
    if (blocked || changingData) return;
    const name = prompt(tr('newCategory'))?.trim();
    if (!name) return;
    const id = 'custom-' + crypto.randomUUID();
    activeProfile().custom.push({
      id,
      name,
      base: 0,
      type: 'custom',
      expenseCategoryId: 'budget-' + id,
    });
    persist();
    render();
  };
  $('saveGoal').onclick = () => {
    if (blocked || changingData) return;
    activeProfile().goal = {
      name: $('goalName').value.trim() || tr('defaultGoal'),
      target: Math.max(1, cents(safeNum($('goalTarget').value)) / 100),
      saved: cents(safeNum($('alreadySaved').value)) / 100,
    };
    persist('saved');
    render();
  };
  $('addGoalContribution').onclick = () => {
    if (blocked || changingData) return;
    const amount = cents(safeNum($('goalContribution').value));
    if (!amount) return;
    const goal = activeProfile().goal;
    goal.saved = safeNum((cents(goal.saved) + amount) / 100);
    $('alreadySaved').value = goal.saved;
    $('goalContribution').value = '';
    persist('goalAdded');
    render();
  };
  // Desktop WebKit uses a text fallback. A second render on blur would close the editor.
  const historyField = $('historyMonth');
  historyField[historyField.type === 'text' ? 'oninput' : 'onchange'] = () => {
    syncHistoryInput();
    renderMonthView();
  };
  $('saveHistory').onclick = () => {
    if (blocked || changingData) return;
    const month = $('historyMonth').value;
    if (!validMonth(month)) {
      notify(tr('invalidMonth'));
      return;
    }
    const profileId = state.activeProfileId;
    const record = {
      month,
      profileId,
      actual: cents(safeNum($('actualSaved').value)) / 100,
      note: $('historyNote').value.trim(),
    };
    state.history = state.history.filter(
      (row) => row.profileId !== profileId || row.month !== month,
    );
    state.history.push(record);
    persist('saved');
    renderHistory();
    renderMonthView();
  };
  $('historyRows').onclick = (event) => {
    const month = event.target.closest('[data-del-month]')?.dataset.delMonth;
    if (!month || blocked || changingData) return;
    state.history = state.history.filter(
      (row) => row.profileId !== state.activeProfileId || row.month !== month,
    );
    persist();
    syncHistoryInput();
    renderHistory();
    renderMonthView();
  };
  $('profileSelect').onchange = ({ target }) => switchProfile(target.value);
  $('newProfile').onclick = () => {
    if (blocked || changingData) return;
    const profile = newProfile('p-' + crypto.randomUUID(), state.lang);
    profile.name = tr('newProfile').replace(/^\+ /, '');
    state.profiles.push(profile);
    switchProfile(profile.id, 'saved');
  };
  $('editProfile').onclick = () => show('onboarding');
  $('deleteProfile').onclick = () => {
    if (
      state.profiles.length < 2 ||
      blocked ||
      changingData ||
      !confirm(tr('confirmProfile'))
    )
      return;
    const id = state.activeProfileId;
    const profiles = state.profiles.filter((profile) => profile.id !== id);
    const next = {
      ...state,
      profiles,
      activeProfileId: profiles[0].id,
      history: state.history.filter((row) => row.profileId !== id),
    };
    replaceData(
      (db) => db.removeProfile(id, next),
      () => {
        state = next;
        syncProfile();
        render();
      },
    );
  };
  $('saveSettings').onclick = () => persist('saved');
  $('language').onclick = async () => {
    if (changingData) return;
    const lang = state.lang === 'de' ? 'ru' : 'de';
    if (store && !blocked) {
      changingData = true;
      try {
        await write((db) => db.save({ ...state, lang }));
      } catch (error) {
        writeError(error);
        return;
      } finally {
        changingData = false;
      }
    }
    state.lang = lang;
    translate();
    render();
  };
  $('theme').onclick = () => {
    if (changingData) return;
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    persist();
  };
  $('export').onclick = exportJson;
  $('import').onclick = () => $('importFile').click();
  $('importFile').onchange = ({ target }) => {
    const file = target.files[0];
    target.value = '';
    if (file) importJson(file);
  };
  $('reset').onclick = () => {
    if (blocked || changingData || !store || !confirm(tr('confirmReset')))
      return;
    replaceData(
      (db) => db.replace(newState(), { expenses: [], categories: [] }),
      () => location.reload(),
    );
  };
  channel?.addEventListener('message', () => {
    blocked = true;
    periods.clear();
    storageMessage('storageConflict');
    render({ rebuildBudget: false });
  });

  const refreshMonth = () => {
    if (
      displayedMonth !== monthNow() ||
      (store && !blocked && store.observedMonth < zurichDate().slice(0, 7))
    )
      render();
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshMonth();
  });
  window.addEventListener('focus', refreshMonth);
  setInterval(refreshMonth, 30_000);
}

function renderTestStatus() {
  const profile = newProfile();
  const localeKeys = Object.keys(I18N.de);
  const tests = [
    [
      'gross to net',
      Math.abs(calculatePayroll({ ...profile, gross: 5000 }).net - 4455) < 0.01,
    ],
    [
      '13 salary annual average',
      Math.abs(
        calculatePayroll({ ...profile, gross: 1300, payments: 13 })
          .monthlyGross - 1408.333333,
      ) < 0.01,
    ],
    [
      'model affects variable costs',
      summarizeMonth({ ...profile, model: 'comfort' }, '2026-01', EMPTY_PERIOD)
        .budget >
        summarizeMonth({ ...profile, model: 'saver' }, '2026-01', EMPTY_PERIOD)
          .budget,
    ],
    [
      'negative surplus supported',
      summarizeMonth({ ...profile, gross: 0 }, '2026-01', EMPTY_PERIOD)
        .balance < 0,
    ],
    [
      'translation keys',
      localeKeys.length === Object.keys(I18N.ru).length &&
        localeKeys.every((key) => key in I18N.ru),
    ],
    ['navigation views exist', NAV.every(([page]) => !!$('view-' + page))],
    ['budget rows generated', budgetRows(profile, 2026).length >= BASE.length],
  ];
  const failed = tests.filter(([, passed]) => !passed);
  $('calcStatus').textContent =
    (failed.length ? '✕ ' + tr('testFail') : '✓ ' + tr('testOk')) +
    ' · ' +
    tests.length +
    ' ' +
    tr('checks');
  $('calcStatus').title = tests
    .map(([name, ok]) => (ok ? 'PASS ' : 'FAIL ') + name)
    .join('\n');
  if (failed.length) console.error('Module tests', failed);
}

async function init() {
  state = newState();
  try {
    store = await openStore();
    state = store.initial;
  } catch (error) {
    blocked = true;
    try {
      state = migrateLegacy(readLegacy(), { expenses: [], categories: [] });
    } catch {
      // Keep the inaccessible legacy copy on disk and present the read-only error.
    }
    statusKey =
      error instanceof SyntaxError
        ? 'legacyError'
        : error.name === 'BlockedUpgradeError'
          ? 'upgradeBlocked'
          : 'storageError';
  }
  bind();
  syncProfile();
  document.documentElement.dataset.theme = state.theme;
  translate();
  show(state.onboarded ? 'dashboard' : 'onboarding');
}

init();

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .catch((error) => console.warn('PWA service worker:', error));
  });
}
