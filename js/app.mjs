import { icon as svgIcon } from './modules/icons.mjs';
import { createDashboard } from './modules/dashboard-view.mjs';
import { holdConfirmation, renderSavings } from './modules/arctic-view.mjs';
import { bindMobileShell, feedback, mobileLayout } from './modules/mobile-shell.mjs';
import { dashboard, previousMonth } from './modules/dashboard.mjs';
import { CANTONS, RESERVE_ID } from './modules/payroll.mjs';
import {
  createPayrollView,
  payrollSummary,
  payrollText,
} from './modules/payroll-view.mjs';
import { budgetCategory, snapshot, zurichDate } from './modules/months.mjs';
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
import { categoryList, categorySymbol, paymentDisplayName, WORDS, INCOME, incomeCategory } from './modules/expense-labels.mjs';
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
  ['dashboard', 'navDash'],
  ['budget', 'navBudget'],
  ['expenses', 'navExpenses'],
  ['history', 'navHistory'],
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
let setupStep = 0, pendingProfile, budgetPeriod;
let mobileShell, budgetEditor, budgetView = 'payments', budgetComparisonOpen = false;
function syncBudgetView() {
  const planning = budgetView === 'plan';
  $('budgetEdit').hidden = !planning || budgetPeriod !== zurichDate().slice(0, 7);
  $('budgetPayments').hidden = planning;
  for (const button of $('budgetSegments').children) button.setAttribute('aria-pressed', String(button.dataset.budgetView === budgetView));
}
const scrollPositions = new Map();

const activeProfile = () =>
  state.profiles.find((profile) => profile.id === state.activeProfileId);
const editedProfile = () => pendingProfile ?? activeProfile();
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

function syncProfile(profile = activeProfile()) {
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
    editedProfile().salaryMode === 'net' ? 'netInput' : 'grossLabel',
  );
}

function renderProfileSelector() {
  const select = $('profileSelect');
  select.replaceChildren(
    ...state.profiles.map((profile) => new Option(profile.name, profile.id)),
  );
  select.value = state.activeProfileId;
  $('topProfile').replaceChildren(...Array.from(select.options, (option) => option.cloneNode(true)));
  $('topProfile').value = select.value;
  $('topProfile').title = activeProfile().name;
  $('deleteProfile').disabled = state.profiles.length < 2;
}

function renderNav(rebuild = false) {
  const main = ['dashboard', 'budget', 'expenses'];
  const makeButton = ([page, key]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.view = page;
    const text = tr(key);
    button.setAttribute('aria-label', text);
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.className = 'nav-icon';
    icon.innerHTML = svgIcon(({ dashboard: 'home', budget: 'budget', expenses: 'expenses', history: 'history', goals: 'goals', settings: 'settings', more: 'more' })[page]);
    const caption = document.createElement('span');
    caption.className = 'nav-caption';
    caption.textContent = text;
    button.append(icon, caption);
    button.onclick = () => {
      if (document.querySelector('dialog[open]')) return;
      show(page, true);
    };
    return button;
  };
  if (rebuild || !$('nav').children.length) {
    $('nav').replaceChildren(...NAV.map((item) => makeButton(item)));
    const more = makeButton(['more', 'navMore']);
    more.id = 'mobileMore';
    $('moreLinks').replaceChildren(...NAV.filter(([page]) => !main.includes(page)).map(makeButton));
    $('mobileNav').replaceChildren(...main.map((page) => makeButton(NAV.find(([id]) => page === id))), more);
  }
  for (const nav of [$('nav'), $('mobileNav')]) {
    for (const button of nav.querySelectorAll('[data-view]')) {
      const active = button.dataset.view === current;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }
  $('mobileNav').dataset.tab = String(main.includes(current) ? main.indexOf(current) : 3);
  $('quickExpense').hidden = !state.onboarded || current !== 'expenses';
}

function show(page, remember = false) {
  if (changingData) return;
  if (!state.onboarded) page = 'onboarding';
  const changed = current !== page;
  mobileShell?.cancel();
  const profileId = state.activeProfileId;
  const currentView = $('view-' + current);
  if (changed && mobileLayout.matches && currentView && current !== 'onboarding')
    scrollPositions.set(profileId + '/' + current, currentView.scrollTop);
  if (changed && remember) history.pushState({ page }, '', '#' + page);
  if (changed && current === 'dashboard' && page === 'history' && validMonth($('dashMonth').value)) {
    $('historyMonth').value = $('dashMonth').value;
    syncHistoryInput();
  }
  if (changed && !mobileLayout.matches && current === 'dashboard' && page === 'expenses' && !journalTarget &&
      validMonth($('dashMonth').value) && $('dashMonth').value < $('dashMonth').max)
    journalTarget = { month: $('dashMonth').value, category: 'all' };
  if (current === 'expenses' && changed) expenseView?.suspend();
  if (changed && current === 'onboarding' && pendingProfile) {
    pendingProfile = undefined;
    syncProfile();
  }
  if (changed && !mobileLayout.matches && page === 'budget' && current === 'dashboard')
    budgetPeriod = $('dashMonth').value || undefined;
  if (changed && !mobileLayout.matches && page === 'dashboard' && current === 'budget' && budgetPeriod &&
      budgetPeriod !== $('dashMonth').value) dash.selectMonth(budgetPeriod);
  current = page;
  document.documentElement.dataset.setup = String(page === 'onboarding');
  $('topProfile').disabled = page === 'onboarding';
  placeProfileFields();
  if (page === 'onboarding') renderSetup();
  for (const view of document.querySelectorAll('.view'))
    view.classList.toggle('active', view.id === 'view-' + page);
  renderNav();
  const restore = changed && mobileLayout.matches && !(page === 'expenses' && journalTarget);
  const view = $('view-' + page);
  const position = scrollPositions.get(profileId + '/' + page) || 0;
  if (restore) view.scrollTop = position;
  if (changed && !mobileLayout.matches) window.scrollTo(0, 0);
  return render().then(() => {
    if (restore && position > 0 && current === page && state.activeProfileId === profileId && view.scrollTop < position)
      view.scrollTop = position;
  });
}

function placeProfileFields() {
  const setup = current === 'onboarding';
  for (const [id, slot] of [
    ['profileCreateCard', setup ? 'setupProfile' : 'profileFieldsSlot'],
    ['dashSalary', setup ? 'setupIncome' : 'profileIncomeSlot'],
    ['lifestyleCard', setup ? 'setupLifestyle' : 'profileLifestyleSlot'],
  ]) {
    if ($(id).parentElement !== $(slot)) $(slot).append($(id));
  }
  $('dashSalary').hidden = !setup && !!activeProfile().payroll?.enabled;
}

function renderSetup(focus = false) {
  const steps = ['setupOne', 'setupTwo', 'setupThree'];
  $('setupSteps').replaceChildren(...steps.map((key, i) => {
    const item = document.createElement('li');
    item.textContent = tr(key);
    if (i === setupStep) item.setAttribute('aria-current', 'step');
    return item;
  }));
  $('setupSteps').style.setProperty('--setup-progress', setupStep / (steps.length - 1));
  const stages = ['setupProfile', 'setupIncome', 'setupLifestyle'];
  stages.forEach((id, i) => { $(id).hidden = i !== setupStep; });
  $('setupBack').hidden = setupStep === 0;
  $('setupNext').hidden = setupStep === steps.length - 1;
  $('continue').hidden = !$('setupNext').hidden;
  $('setupCancel').hidden = !pendingProfile;
  if (focus) {
    $(stages[setupStep]).querySelector('input, select, button')?.focus({ preventScroll: true });
    if (mobileLayout.matches) $('view-onboarding').scrollTop = 0;
    else window.scrollTo(0, 0);
  }
}

const darkPreference = matchMedia('(prefers-color-scheme: dark)');
const readUi = (key) => {
  try { return localStorage.getItem('sbo-' + key); } catch { return null; }
};
function saveUi(key, value) {
  try { localStorage.setItem('sbo-' + key, value); } catch { /* session remains usable */ }
}
let appearance = readUi('appearance');
let glass = readUi('glass') || 'auto';
function applyAppearance() {
  const choice = appearance || state.theme;
  document.documentElement.dataset.theme = choice === 'system'
    ? (darkPreference.matches ? 'dark' : 'light') : choice;
  document.documentElement.dataset.glass = glass;
  $('appearance').value = choice;
  $('glassQuality').value = glass;
}

function translateAppearance() {
  const ru = state.lang === 'ru';
  $('appearanceTitle').textContent = ru ? 'Персонализация' : 'Personalisierung';
  $('appearanceLabel').textContent = ru ? 'Оформление' : 'Erscheinungsbild';
  $('glassLabel').textContent = ru ? 'Эффекты стекла' : 'Glass-Qualität';
  $('dangerTitle').textContent = ru ? 'Удаление данных' : 'Daten löschen';
  $('budgetEntryTitle').textContent = tr('newCategory');
  $('budgetEntryCancel').textContent = ru ? 'Отмена' : 'Abbrechen';
  $('budgetEntrySave').textContent = ru ? 'Добавить' : 'Hinzufügen';
  $('topProfile').setAttribute('aria-label', tr('activeProfile'));
  $('sidebarToggle').setAttribute('aria-label', ru ? 'Свернуть или развернуть навигацию' : 'Navigation ein- oder ausklappen');
  [...$('budgetSegments').children].forEach((button, i) => button.textContent = ru ? ['Платежи', 'Бюджет месяца'][i] : ['Zahlungen', 'Monatsbudget'][i]);
  $('informationTitle').textContent = ru ? 'Информация' : 'Information';
  $('categoriesTitle').textContent = ru ? 'Категории' : 'Kategorien';
  $('settingsCategoriesSummary').textContent = WORDS[state.lang].categories;
  $('settingsCategoryLabel').textContent = WORDS[state.lang].catName;
  $('settingsCategorySave').textContent = WORDS[state.lang].catSave;
  $('categoryDirectionLabel').textContent = INCOME[state.lang].direction;
  for (const option of $('categoryDirection').options)
    option.textContent = INCOME[state.lang][option.value];
  $('budgetSummaryDetailsLabel').textContent = ru ? 'Подробнее' : 'Details';
  $('calculationMethodTitle').textContent = ru ? 'Методика расчётов' : 'Berechnungsmethode';
  $('calculationMethodText').textContent = ru
    ? 'Месячное брутто учитывает 12 или 13 выплат. Нетто рассчитывается после удержаний и налогов. План включает регулярные платежи и бюджетные позиции; накопления для цели рассчитаны по плановому остатку.'
    : 'Das Monatsbrutto berücksichtigt 12 oder 13 Zahlungen. Netto entsteht nach Abzügen und Steuern. Der Plan umfasst regelmässige Zahlungen und Budgetpositionen; das Sparziel basiert auf dem geplanten Rest.';
  $('deductionsInfo').textContent = ru ? 'Автоматические удержания учитывают параметры профиля и выбранный год. NBU обычно оплачивает работник; BUV — работодатель.' : 'Automatische Abzüge berücksichtigen Profil und gewähltes Jahr. NBU trägt üblicherweise der Arbeitnehmer, BUV der Arbeitgeber.';
  $('ratesTitle').textContent = ru ? 'Источники ставок' : 'Quellen der Ansätze';
  $('ratesText').textContent = ru
    ? 'Социальные взносы рассчитываются по локальным правилам за выбранный год. Налоговые суммы вводятся вручную, если автоматический расчёт недоступен.'
    : 'Sozialbeiträge folgen den lokalen Regeln des gewählten Jahres. Steuerbeträge werden manuell erfasst, wenn keine automatische Berechnung verfügbar ist.';
  $('theme').innerHTML = svgIcon('theme');
  $('sidebarToggle').innerHTML = svgIcon('menu');
  $('quickExpense').innerHTML = svgIcon('plus');
  $('quickExpense').setAttribute('aria-label', ru ? 'Добавить расход' : 'Ausgabe hinzufügen');
  $('appearance').replaceChildren(...(ru ? ['Светлая', 'Тёмная', 'Системная'] : ['Hell', 'Dunkel', 'System']).map((name, i) => new Option(name, ['light', 'dark', 'system'][i])));
  $('glassQuality').replaceChildren(...(ru ? ['Автоматически', 'Полные', 'Упрощённые'] : ['Automatisch', 'Full Glass', 'Lite Glass']).map((name, i) => new Option(name, ['auto', 'full', 'lite'][i])));
  applyAppearance();
}

function renderModelButtons() {
  for (const button of document.querySelectorAll('[data-model]')) {
    const selected = button.dataset.model === editedProfile().model;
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
  $('language').setAttribute('aria-label', $('language').textContent + ' · ' + tr('language'));
  $('theme').setAttribute('aria-label', tr('theme'));
  $('historyMonth').placeholder = tr('monthFormat');
  syncSalaryLabel();
  storageMessage(statusKey);
  renderNav(true);
  if (current === 'onboarding') renderSetup();
  translateAppearance();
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
function paymentAnchor(id) {
  const card = $('budgetPayments');
  const row = [...card.querySelectorAll('[data-budget-pay], [data-budget-revoke]')]
    .find((button) => button.dataset.budgetPay === id || button.dataset.budgetRevoke === id);
  if (!row) return null;
  const line = row.closest('.budget-payment');
  let scroller = line.parentElement;
  while (scroller && scroller !== document.body) {
    const overflowY = getComputedStyle(scroller).overflowY;
    if (scroller.scrollHeight > scroller.clientHeight + 1 && ['auto', 'scroll'].includes(overflowY)) break;
    scroller = scroller.parentElement;
  }
  return {
    key: row.dataset.budgetRow,
    label: line.querySelector('b')?.textContent,
    top: line.getBoundingClientRect().top,
    scroller: scroller === document.body || scroller === document.documentElement ? null : scroller,
  };
}

function restorePaymentAnchor(anchor) {
  if (!anchor) return;
  const card = $('budgetPayments');
  const buttons = [...card.querySelectorAll('[data-budget-row]')];
  const line = (buttons.find((button) => button.dataset.budgetRow === anchor.key) ||
    buttons.find((button) => button.closest('.budget-payment')?.querySelector('b')?.textContent === anchor.label))
    ?.closest('.budget-payment');
  if (!line) return;
  const delta = line.getBoundingClientRect().top - anchor.top;
  if (anchor.scroller) anchor.scroller.scrollTop += delta;
  else line.scrollIntoView({ block: 'center', behavior: 'instant' });
}

async function changePayment(profileId, month, id, date, revoke) {
  const anchor = current === 'budget' ? paymentAnchor(revoke || id) : null;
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
      if (current === 'budget') restorePaymentAnchor(anchor);
    }
    return true;
  } catch (error) {
    writeError(error);
    return false;
  }
}
const dash = createDashboard({
  cash,
  tr,
  persist,
  refresh: () => render(),
  open(target) {
    journalTarget = target;
    show('expenses', true);
  },
  openBudget(month) {
    budgetView = 'payments';
    budgetPeriod = month;
    show('budget', true);
  },
});

let homeKey, displayedMode;
function paintHome(actual, total) {
  for (const [id, amount] of [
    ['homeActual', actual?.balance],
    ['homeForecast', total?.balance],
    ['homeRemaining', total?.remaining],
  ]) {
    const element = $(id);
    const value = amount == null ? '—' : cash(amount);
    if (element.textContent === value) continue;
    element.textContent = value;
    if (amount != null && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      element.animate([{ opacity: .68, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 250, easing: 'ease-out' });
  }
  $('homeIncomplete').hidden = total?.balance != null;
}

async function renderDashboard(profile, isCurrent) {
  const today = zurichDate().slice(0, 7);
  const { month, mode } = dash.prepare(profile, state.lang, today);
  $('homeBalanceLabel').textContent = mode === 'actual' ? tr('availableNow') :
    mode === 'budget' ? (state.lang === 'ru' ? 'Остаток по бюджету' : 'Rest nach Budget') :
      (state.lang === 'ru' ? 'Остаток с расходами' : 'Rest mit Ausgaben');
  renderSavings($('dashboardSavings'), activeHistory(), month, state.lang, (value) => money(value, 2), tr('noHistory'));
  const key = profile.id + '/' + month;
  if (homeKey !== key) paintHome(null, null);
  if (homeKey !== key || displayedMode !== mode) {
    if (homeKey === key) dash.clear();
    homeKey = key;
    displayedMode = mode;
    paintDashboard(profile, null, null, 'expenseLoading');
  }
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
    const rows = current ? data.rows : [...data.operations, ...data.knownRecurring];
    const report = dashboard(base, rows, mode);
    paintHome(
      report,
      mode === 'total' ? report : dashboard(base, rows, 'total'),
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
    dash.clear();
    paintHome(null, null);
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

const budgetTypes = new Map(BASE.map((row) => [row.id, row.type]));
const budgetGroup = (id) => id === RESERVE_ID ? 'reserve' : (budgetTypes.get(id) ?? 'custom');
const budgetGroups = ['fixed', 'variable', 'reserve', 'custom'];
const groupTitle = (group) => tr('budgetGroup' + group);
const displayAmount = (value) => value == null ? '—' : cash(value);

function budgetLabel(row, profile, historical = false) {
  if (row.id === RESERVE_ID) return payrollText(state.lang, 'reserve');
  const standard = BASE.find((item) => item.id === row.id);
  if (historical && standard && row.name !== standard.name) return row.name;
  return budgetName(row, historical ? { categoryNames: {} } : profile, state.lang);
}

function paintMobileBudget(profile, report, paid) {
  const rows = report?.base?.budget ?? [];
  $('budgetMobileRows').innerHTML = budgetGroups.map((group) => {
    const items = rows.filter((row) => budgetGroup(row.id) === group);
    if (!items.length) return '';
    return `<section class="budget-line-group"><h3>${groupTitle(group)}</h3>
      ${items.map((row) => {
        const label = esc(budgetLabel(row, profile));
        const status = paid.get('budget:' + row.id) ? WORDS[state.lang].paid : '';
        const content = `<span class="category-symbol" aria-hidden="true">${categorySymbol(row.categoryId)}</span>
          <span class="budget-item-name">${label}${status ? `<small>${status}</small>` : ''}</span>
          <b>${cash(row.amount)}</b>`;
        return row.id === RESERVE_ID ? `<div class="budget-item">${content}</div>` :
          `<button class="budget-item" type="button" data-edit-budget="${esc(row.id)}">${content}<span aria-hidden="true">›</span></button>`;
      }).join('')}</section>`;
  }).join('');
}

function paintBudgetOverview(report) {
  const plan = report?.planned;
  const actual = report?.actualExpenses;
  $('budgetTotal').textContent = displayAmount(plan);
  $('budgetActual').textContent = displayAmount(actual);
  $('budgetLeft').textContent = displayAmount(plan == null || actual == null ? null : plan - actual);
  $('budgetOpen').textContent = displayAmount(report?.remaining);
  const bar = $('budgetProgress');
  bar.hidden = !(plan > 0 && actual != null);
  if (!bar.hidden) {
    const percentage = Math.round(100 * actual / plan);
    bar.firstElementChild.style.width = Math.max(0, Math.min(percentage, 100)) + '%';
    bar.classList.toggle('budget-overplan', percentage > 100);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', tr('budgetSummaryActual') + ' ' + percentage + '%');
  }
}

function paintBudgetTotals(profile, summary, data, status, report) {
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
  paintMobileBudget(profile, report, paid);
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

function paintBudgetComparison(profile, report) {
  const names = categoryList(profile, report.base?.categories ?? [], state.lang);
  const w = WORDS[state.lang];
  const amount = (value) => value === null ? '—' : cash(value);
  $('budgetComparison').innerHTML =
      `<details ${budgetComparisonOpen ? 'open' : ''}><summary>${state.lang === 'ru' ? 'Категории и оплаты' : 'Kategorien und Zahlungen'}</summary>
        <div class="budget-categories">${[...report.categories.values()].map((item) =>
          `<div class="notice"><b>${esc(names.get(item.id) ?? w.uncat)}</b>
            <div class="line"><span>Budget</span><b>${amount(item.plan)}</b></div>
            <div class="line"><span>${w.total}</span><b>${amount(item.actual)}</b></div>
            <div class="line"><span>${w.remaining}</span><b>${amount(item.remaining)}</b></div>
            ${item.plan > 0 && item.actual !== null ? `<progress aria-label="${esc(names.get(item.id) ?? w.uncat)}" max="${item.plan}" value="${Math.min(item.plan, item.actual)}"></progress>` : ''}
          </div>`).join('')}</div>
        </details>`;
}

function paintBudgetPayments(profile, report, month, status) {
  paintBudgetOverview(report);
  const panel = $('budgetPayments');
  if (status) {
    $('budgetComparison').replaceChildren();
    panel.textContent = tr(status);
    return;
  }
  paintBudgetComparison(profile, report);
  const open = panel.querySelector('details')?.open ?? true;
  const previousDate = $('budgetDate')?.value;
  const today = zurichDate();
  const max = month === today.slice(0, 7) ? today :
    new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10);
  const min = month + '-01';
  const date = previousDate >= min && previousDate <= max ? previousDate :
    month === today.slice(0, 7) ? today : min;
  const names = categoryList(profile, report.base?.categories, state.lang);
  const w = WORDS[state.lang];
  panel.innerHTML = `<details ${open ? 'open' : ''}>
    <summary>${tr('managePayments')}</summary>
    ${report.remaining === null ? `<p class="hint">${tr('forecastIncomplete')}</p>` : ''}
    ${report.lines.some((row) => !row.paid) ? `<div class="field budget-date"><label for="budgetDate">${w.paymentDate}</label><input id="budgetDate" type="date" min="${min}" max="${max}" value="${date}" required></div>` : ''}
    ${budgetGroups.map((group) => {
      const lines = report.lines.filter((row) => (row.budgetId ? budgetGroup(row.budgetId) : row.paid && !row.id ? 'custom' : 'fixed') === group);
      if (!lines.length) return '';
      return `<section class="budget-payment-group"><h3>${groupTitle(group)}</h3>
        ${group === 'variable' || group === 'reserve' ? `<p class="hint">${tr('budgetNotInvoice')}</p>` : ''}
        ${lines.map((row) => {
      const label = row.budgetId ? budgetLabel({ ...row, id: row.budgetId }, profile, month !== today.slice(0, 7)) :
        row.name || (row.paid && paymentDisplayName(row.paid, state.lang, profile)) || names.get(row.categoryId) || w.uncat;
      const amount = cash(row.paid?.amount ?? row.amount);
      return `<div class="line budget-payment"><span><span class="category-symbol" aria-hidden="true">${categorySymbol(row.categoryId)}</span><b>${esc(label)}</b><small>${amount} · ${row.paid ? w.paid + ' · ' + esc(row.paid.date) : w.unpaid}</small></span>
        <button class="btn payment-toggle ${row.paid ? 'is-paid' : ''}" type="button"
          aria-label="${esc((row.paid ? w.undo : w.confirmPayment) + ' · ' + label)}"
          data-budget-row="${esc(row.id)}" ${row.paid ? `data-budget-revoke="${esc(row.paid.id)}"` : `data-budget-pay="${esc(row.id)}"`}><span aria-hidden="true">${row.paid ? '✓' : ''}</span></button>
      </div>`;
        }).join('')}</section>`;
    }).join('') || `<p class="hint">${tr('noPaymentEntries')}</p>`}
  </details>`;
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
  renderSavings($('historySavings'), rows, rows.at(-1)?.month || monthNow(), state.lang, (value) => money(value, 2), tr('noHistory'));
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
  if (page === 'onboarding' || page === 'more') return;
  if (page === 'settings') {
    dash.prepare(profile, state.lang, zurichDate().slice(0, 7));
    $('legacyDeductions').hidden = !!profile.payroll?.enabled;
    $('dashSalary').hidden = !!profile.payroll?.enabled;
    renderPayrollSettings(profile, state.lang, zurichDate().slice(0, 7));
    renderDeductions('deductionRows', profile, payroll(profile));
    await renderSettingsCategories(profile, isCurrent);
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
  if (page === 'budget') {
    const today = zurichDate().slice(0, 7);
    $('budgetMonth').max = today;
    if (!validMonth(budgetPeriod) || budgetPeriod > today) budgetPeriod = today;
    $('budgetMonth').value = budgetPeriod;
    syncBudgetView();
    if (budgetPeriod !== today) {
      const selected = budgetPeriod;
      paintBudgetPayments(profile, null, selected, 'expenseLoading');
      try {
        const data = await store.readMonth(profile.id, selected);
        if (isCurrent() && budgetPeriod === selected)
          paintBudgetPayments(profile, dashboard(data.base, [...data.operations, ...data.knownRecurring], 'actual'), selected);
      } catch (error) {
        if (!isCurrent()) return;
        readError(error);
        paintBudgetPayments(profile, null, selected, 'expenseUnavailable');
      }
      return;
    }
  }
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
    if (page === 'budget') {
      const report = data && dashboard(snapshot(profile, month, data.schedule, data.categories), data.rows, 'actual');
      paintBudgetTotals(profile, summary, data, status, report);
      paintBudgetPayments(profile, report, month, status);
    }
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

async function renderSettingsCategories(profile, isCurrent) {
  const root = $('settingsCategoryList');
  root.setAttribute('aria-busy', 'true');
  try {
    const data = await readPeriod(profile.id, monthNow());
    if (!isCurrent()) return;
    const categories = categoryList(profile, data.categories, state.lang);
    const words = WORDS[state.lang];
    root.innerHTML = [...categories].map(([id, name]) => {
      const archived = Object.hasOwn(profile.archivedCategories ?? {}, id);
      return `<div class="line settings-category"><span><span class="category-symbol" aria-hidden="true">${categorySymbol(id)}</span>${esc(name)}</span><button class="btn" type="button" data-category-archive="${esc(id)}" data-category-name="${esc(name)}">${archived ? words.restore : words.archive}</button></div>`;
    }).join('');
  } catch (error) {
    if (isCurrent()) { root.textContent = WORDS[state.lang].readError; readError(error); }
  } finally {
    if (isCurrent()) root.setAttribute('aria-busy', 'false');
  }
}

function editProfileField(input, key) {
  if (!key || blocked || changingData) return;
  const profile = editedProfile();
  const previous = profile[key];
  if (input.type === 'number') {
    profile[key] = profileNumber(key, input.value);
  } else {
    profile[key] = input.value.trim() || previous;
  }
  input.value = profile[key];
  if (previous === profile[key]) return;
  if (pendingProfile) return;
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
    if (!incomeCategory(item.id))
      next.profiles.find((candidate) => candidate.id === item.profileId).custom.push(row);
    await write((db) => db.saveCategory(item, next));
    if (!incomeCategory(item.id)) profile.custom.push(row);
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
    renameBudgetRow(profile, id, input.value);
    const row = budgetRows(profile, Number(monthNow().slice(0, 4))).find(
      (row) => row.id === id,
    );
    input.value = budgetName(row, profile, state.lang);
  } else return;
  persist();
  render({ rebuildBudget: false });
}

function renameBudgetRow(profile, id, value) {
  const name = value.trim();
  const custom = profile.custom.find((row) => row.id === id);
  if (custom && name) custom.name = name;
  else if (!custom && name) profile.categoryNames[id] = name;
  else if (!custom) delete profile.categoryNames[id];
}

async function deleteBudgetRow(event) {
  const id = event.target.closest('[data-remove]')?.dataset.remove;
  if (!id || blocked || changingData) return;
  const profile = activeProfile();
  if (!await holdConfirmation(WORDS[state.lang].deleteObligation, state.lang) || blocked || changingData || activeProfile() !== profile) return;
  removeBudgetRow(profile, id);
}

function removeBudgetRow(profile, id) {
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
    profile.amounts[id] = 0;
    persist();
    render();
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
  budgetPeriod = undefined;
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
  $('budgetComparison').addEventListener('toggle', (event) => {
    if (event.target.matches('details')) budgetComparisonOpen = event.target.open;
  }, true);
  $('settingsCategoryForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget, input = $('settingsCategoryName');
    const name = input.value.trim(), profile = activeProfile(), profileId = profile.id;
    const income = $('categoryDirection').value === 'income';
    if (!name || changingData || blocked) return;
    form.inert = true;
    try {
      const data = await readPeriod(profileId, monthNow());
      if (profileId !== state.activeProfileId || current !== 'settings') return;
      const names = categoryList(profile, data.categories, state.lang);
      if ([...names].some(([id, value]) => incomeCategory(id) === income && value.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        notify(WORDS[state.lang].catExists); return;
      }
      await saveCategory({ id: (income ? 'income-cat-' : 'cat-') + crypto.randomUUID(), profileId, name, createdAt: new Date().toISOString() });
      periods.clear(); input.value = ''; notify(WORDS[state.lang].catAdded);
      if (profileId === state.activeProfileId && current === 'settings') await render();
    } catch (error) { writeError(error); }
    finally { form.inert = false; }
  });
  $('settingsCategoryList').addEventListener('click', async ({ target }) => {
    const button = target.closest('[data-category-archive]');
    if (!button || blocked || changingData) return;
    const profile = activeProfile();
    if (!Object.hasOwn(activeProfile().archivedCategories ?? {}, button.dataset.categoryArchive) &&
        !await holdConfirmation(WORDS[state.lang].archiveCategory, state.lang)) return;
    if (blocked || changingData || profile !== activeProfile()) return;
    const profileId = state.activeProfileId;
    button.disabled = true;
    try {
      await archiveCategory(profileId, button.dataset.categoryArchive, button.dataset.categoryName);
      periods.clear(); notify(WORDS[state.lang].categorySaved);
      if (profileId === state.activeProfileId && current === 'settings') await render();
    } catch (error) { writeError(error); }
    finally { button.disabled = false; }
  });

  const preference = $('swipePreference');
  preference.checked = readUi('swipe') !== 'off';
  preference.onchange = () => saveUi('swipe', preference.checked ? 'on' : 'off');
  mobileShell = bindMobileShell($('pageViewport'), {
    current: () => current,
    navigate: (page) => show(page, true),
    scrollPosition: (page) => scrollPositions.get(state.activeProfileId + '/' + page) || 0,
    enabled: () => preference.checked && !changingData,
  });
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
      editedProfile().model = button.dataset.model;
      if (!pendingProfile) persist();
      renderModelButtons();
      render();
    });
  }
  $('setupNext').onclick = () => {
    if (setupStep < 2) setupStep++;
    renderSetup(true);
  };
  $('setupBack').onclick = () => {
    if (setupStep > 0) setupStep--;
    renderSetup(true);
  };
  $('setupCancel').onclick = () => show('settings');
  $('continue').onclick = async () => {
    if (setupStep !== 2 || blocked || changingData) return;
    const profile = pendingProfile;
    const next = {
      ...state,
      onboarded: true,
      ...(profile ? { profiles: [...state.profiles, profile], activeProfileId: profile.id } : {}),
    };
    if (store) {
      changingData = true;
      try {
        await write((db) => db.save(next));
      } catch (error) {
        writeError(error);
        return;
      } finally {
        changingData = false;
      }
    }
    pendingProfile = undefined;
    state = next;
    budgetPeriod = undefined;
    syncProfile();
    show('dashboard');
  };
  const updateSalary = (message) => {
    if (blocked || changingData) return;
    const profile = editedProfile();
    const key = profile.salaryMode === 'net' ? 'netInput' : 'gross';
    profile[key] = cents(safeNum($('gross').value)) / 100;
    profile.payments = Number($('payments').value);
    if (!pendingProfile) persist(message);
    render();
  };
  $('recalc').onclick = () => updateSalary('saved');
  $('gross').onchange = () => updateSalary();
  $('payments').onchange = () => updateSalary();
  $('salaryMode').onchange = () => {
    if (blocked || changingData) return;
    const profile = editedProfile();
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
    if (!pendingProfile) persist();
    render();
  };
  $('budgetRows').addEventListener('change', budgetChange);
  $('budgetRows').addEventListener('click', deleteBudgetRow);
  $('budgetSegments').onclick = ({ target }) => {
    const button = target.closest('[data-budget-view]');
    if (!button) return;
    budgetView = button.dataset.budgetView;
    syncBudgetView();
  };
  $('budgetPaymentJump').onclick = () => {
    budgetView = 'payments';
    syncBudgetView();
    const summary = $('budgetPayments').querySelector('summary');
    if (!summary) return;
    summary.parentElement.open = true;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start' });
  };
  const rowSheet = $('budgetRowSheet');
  $('budgetMobileRows').onclick = ({ target }) => {
    const button = target.closest('[data-edit-budget]');
    if (!button || blocked || changingData || rowSheet.open) return;
    const profile = activeProfile();
    const id = button.dataset.editBudget;
    const [year, month] = budgetPeriod.split('-').map(Number);
    const row = budgetRows(profile, year, month).find((item) => item.id === id);
    if (!row || id === RESERVE_ID) return;
    const name = budgetName(row, profile, state.lang);
    budgetEditor = { id, profile, period: budgetPeriod, name };
    $('budgetRowName').value = name;
    $('budgetRowAmount').value = row.amount / 100;
    rowSheet.showModal();
  };
  const canEditBudget = () => budgetEditor && !blocked && !changingData &&
    activeProfile() === budgetEditor.profile && budgetPeriod === budgetEditor.period;
  $('budgetRowCancel').onclick = () => rowSheet.close();
  rowSheet.addEventListener('close', () => { budgetEditor = null; });
  $('budgetRowForm').onsubmit = (event) => {
    event.preventDefault();
    if (!canEditBudget()) return;
    const { id, name, profile } = budgetEditor;
    if ($('budgetRowName').value.trim() !== name) renameBudgetRow(profile, id, $('budgetRowName').value);
    profile.amounts[id] = cents(safeNum($('budgetRowAmount').value)) / 100;
    rowSheet.close();
    persist('saved');
    render();
  };
  $('budgetRowDelete').onclick = () => {
    if (!canEditBudget()) return;
    const { profile, id } = budgetEditor;
    holdConfirmation(WORDS[state.lang].deleteObligation, state.lang).then((confirmed) => {
      if (!confirmed || !canEditBudget()) return;
      rowSheet.close();
      removeBudgetRow(profile, id);
    });
  };
  const budgetMonth = $('budgetMonth');
  budgetMonth[budgetMonth.type === 'text' ? 'oninput' : 'onchange'] = ({ target }) => {
    if (!validMonth(target.value) || target.value > zurichDate().slice(0, 7)) return;
    budgetPeriod = target.value;
    render();
  };
  $('budgetPayments').onclick = async (event) => {
    const button = event.target.closest('[data-budget-pay], [data-budget-revoke]');
    if (!button || changingData || blocked) return;
    const { budgetPay, budgetRevoke } = button.dataset;
    const profileId = state.activeProfileId, period = budgetPeriod;
    if (budgetRevoke && !await holdConfirmation(WORDS[state.lang].confirmUndo, state.lang)) return;
    if (blocked || changingData || profileId !== state.activeProfileId || period !== budgetPeriod || !button.isConnected) return;
    const date = $('budgetDate');
    if (!budgetRevoke && (!date?.reportValidity() || !date.value.startsWith(budgetPeriod + '-'))) return;
    button.disabled = true;
    if (await changePayment(profileId, period, budgetPay, date?.value, budgetRevoke))
      feedback();
    button.disabled = false;
  };
  $('addCategory').onclick = () => {
    if (!blocked && !changingData) $('budgetEntry').showModal();
  };
  $('budgetEntryCancel').onclick = () => $('budgetEntry').close();
  $('budgetEntryForm').onsubmit = (event) => {
    event.preventDefault();
    if (blocked || changingData) return;
    const name = $('budgetEntryName').value.trim();
    if (!name) return;
    const id = 'custom-' + crypto.randomUUID();
    activeProfile().custom.push({
      id,
      name,
      base: 0,
      type: 'custom',
      expenseCategoryId: 'budget-' + id,
    });
    event.currentTarget.reset();
    $('budgetEntry').close();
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
  $('historyRows').onclick = async (event) => {
    const month = event.target.closest('[data-del-month]')?.dataset.delMonth;
    if (!month || blocked || changingData) return;
    const profileId = state.activeProfileId;
    if (!await holdConfirmation(tr('delete') + '?', state.lang) || blocked || changingData || profileId !== state.activeProfileId) return;
    state.history = state.history.filter(
      (row) => row.profileId !== state.activeProfileId || row.month !== month,
    );
    persist();
    syncHistoryInput();
    renderHistory();
    renderMonthView();
  };
  $('profileSelect').onchange = ({ target }) => switchProfile(target.value);
  $('topProfile').onchange = $('profileSelect').onchange;
  $('sidebarToggle').onclick = (event) => {
    const collapsed = document.querySelector('.shell').classList.toggle('sidebar-collapsed');
    event.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  };
  window.addEventListener('popstate', (event) => {
    const page = event.state?.page;
    show(page === 'more' || NAV.some(([id]) => id === page) ? page : state.onboarded ? 'dashboard' : 'onboarding');
  });
  $('quickExpense').onclick = async () => {
    await show('expenses', true);
    if (current === 'expenses') expenseView?.openEntry($('quickExpense'));
  };
  $('newProfile').onclick = () => {
    if (blocked || changingData) return;
    pendingProfile = newProfile('p-' + crypto.randomUUID(), state.lang);
    pendingProfile.name = tr('newProfile').replace(/^\+ /, '');
    setupStep = 0;
    syncProfile(pendingProfile);
    show('onboarding');
  };
  $('editProfile').onclick = () => {
    $('profileSettings').open = true;
    $('profileName').focus();
  };
  $('deleteProfile').onclick = async () => {
    const id = state.activeProfileId;
    if (
      state.profiles.length < 2 ||
      blocked ||
      changingData ||
      !await holdConfirmation(tr('confirmProfile'), state.lang) ||
      id !== state.activeProfileId || blocked || changingData
    )
      return;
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
    state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    appearance = state.theme;
    saveUi('appearance', appearance);
    applyAppearance();
    persist();
  };
  $('appearance').onchange = ({ target }) => {
    appearance = target.value;
    saveUi('appearance', appearance);
    if (appearance !== 'system') { state.theme = appearance; persist(); }
    applyAppearance();
  };
  $('glassQuality').onchange = ({ target }) => {
    glass = target.value;
    saveUi('glass', glass);
    applyAppearance();
  };
  darkPreference.addEventListener('change', applyAppearance);
  $('export').onclick = exportJson;
  $('import').onclick = () => $('importFile').click();
  $('importFile').onchange = ({ target }) => {
    const file = target.files[0];
    target.value = '';
    if (file) importJson(file);
  };
  $('reset').onclick = async () => {
    if (blocked || changingData || !store ||
        !await holdConfirmation(tr('confirmReset'), state.lang) ||
        blocked || changingData)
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
