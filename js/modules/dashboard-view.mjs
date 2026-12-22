import { validMonth } from './finance.mjs';
import { categoryList, categorySymbol, paymentDisplayName, WORDS, INCOME } from './expense-labels.mjs';
import { escapeHtml as esc } from './i18n.mjs';
import { previousMonth, comparison } from './dashboard.mjs';
import { payrollText } from './payroll-view.mjs';

const labels = {
  month: ['Monat', 'Месяц'],
  mode: ['Ansicht', 'Режим'],
  settings: ['Home anpassen', 'Настроить Home'],
  actual: [
    'Netto + erhaltene Einnahmen − gebuchte Ausgaben. Rechnerischer Rest, kein Bankkontostand.',
    'Нетто + полученные доходы − зарегистрированные расходы. Расчётный остаток, не банковский баланс.',
  ],
  budget: ['Netto + erwartete Einnahmen − Budget', 'Нетто + ожидаемые доходы − бюджет'],
  total: [
    'Netto + erwartete Einnahmen − Budget − zusätzliche Ausgaben',
    'Нетто + ожидаемые доходы − бюджет − дополнительные расходы',
  ],
  current: [
    'Laufender Monat · noch nicht abgeschlossen',
    'Текущий месяц ещё не завершён',
  ],
  source: ['Übernommen aus', 'Перенесено из'],
  overview: ['Übersicht', 'Обзор'],
  metrics: ['Monatsübersicht', 'Показатели месяца'],
  savingsHistory: ['Sparverlauf', 'История накоплений'],
  goal: ['Sparziel', 'Цель накоплений'],
  structure: ['Ausgaben nach Kategorie', 'Структура расходов'],
  top: ['Grösste Kategorien', 'Крупнейшие категории'],
  transactions: [
    'Grösste tatsächliche Buchungen',
    'Крупнейшие фактические операции',
  ],
  payments: ['Offene Zahlungen', 'Оставшиеся обязательства'],
  manageBudget: ['Zahlungen in Budget ansehen', 'Открыть платежи в Budget'],
  detail: ['Aufschlüsselung anzeigen', 'Показать расчёт'],
  compare: ['Vergleich zum Vormonat', 'Сравнение с прошлым месяцем'],
  variance: ['Plan und Ist', 'План и факт'],
  deductions: ['Lohnabzüge', 'Удержания'],
  distribution: ['Verteilung', 'Распределение'],
  recommendation: ['Empfehlung', 'Рекомендация'],
  models: ['Lebensmodell', 'Модель расходов'],
  cashflow: ['Cashflow', 'Денежный поток'],
  plan: ['Plan', 'План'],
  fact: ['Ist', 'Факт'],
  delta: ['Abweichung', 'Отклонение'],
  empty: ['Keine Ausgaben', 'Нет расходов'],
  savings: ['Geplante Ersparnis', 'Плановые накопления'],
  gross: ['Brutto', 'Брутто'],
  net: ['Netto', 'Нетто'],
  up: ['Nach oben', 'Выше'],
  down: ['Nach unten', 'Ниже'],
  reset: [
    'Standard wiederherstellen',
    'Вернуть стандартный порядок и видимость',
  ],
  used: ['Verbraucht', 'Исполнение'],
  expenseDetail: ['Ausgaben', 'Расходы'],
};
const $ = (id) => document.getElementById(id);
const block = (id) => document.querySelector('[data-block="' + id + '"]');
const defaults = [...$('dashBlocks').children].map((el) => el.dataset.block);
const extraBlocks = new Set(['top', 'transactions', 'compare', 'variance', 'deductions', 'distribution', 'recommendation', 'models', 'cashflow']);
const destinationFor = (id) => id === 'goal' ? 'homeGoalSlot' : extraBlocks.has(id) ? 'homeExtraBlocks' : 'dashBlocks';
const line = (key, value) =>
  `<div class="line"><span>${key}</span><b>${value}</b></div>`;
const pct = (n) => (n == null ? '—' : n.toFixed(1) + '%');
const progress = (value, max) =>
  max > 0
    ? `<progress max="${max}" value="${Math.min(value, max)}"></progress>`
    : '';
const color = (id) => {
  const hash = Array.from(id).reduce((value, char) => (Math.imul(value, 31) + char.codePointAt(0)) >>> 0, 0);
  return `hsl(${hash % 360} 48% 46%)`;
};
export function createDashboard({ cash, tr, refresh, persist, open, openBudget }) {
  let selected, profile, lang, paintedMonth;
  const t = (key) => labels[key][Number(lang === 'ru')];
  const money = (n) => (n == null ? '—' : cash(n));
  const change = (item) =>
    item.delta == null ? '—' : (item.delta > 0 ? '↑ ' : item.delta < 0 ? '↓ ' : '') + money(item.delta) + ' · ' + pct(item.percent);
  const layout = () => {
    const settings = profile.dashboard ?? {};
    const savedOrder = [
      ...new Set([
        ...(settings.order ?? []).filter((id) => defaults.includes(id)),
        ...defaults,
      ]),
    ];
    const order = ['dashBlocks', 'homeExtraBlocks', 'homeGoalSlot']
      .flatMap((destination) => savedOrder.filter((id) => destinationFor(id) === destination));
    const hidden = new Set(settings.hidden ?? ['overview']);
    const positions = { dashBlocks: 0, homeExtraBlocks: 0, homeGoalSlot: 0 };
    $('dashOrder').innerHTML =
      order
        .map((id, i) => {
          const el = block(id);
          el.hidden = hidden.has(id) || (id === 'models' && !!selected);
          const destination = destinationFor(id);
          const host = $(destination);
          const next = host.children[positions[destination]++] ?? null;
          if (next !== el) host.insertBefore(el, next);
          return `<div class="line dash-order-item" data-order-item="${id}"><span class="dash-order-handle" aria-hidden="true">⠿</span><label><input type="checkbox" role="switch" data-toggle="${id}" ${hidden.has(id) ? '' : 'checked'}> ${t(id)}</label>
     ${[-1, 1].map((step) => `<button class="btn" data-move="${step}" data-key="${id}" aria-label="${t(step < 0 ? 'up' : 'down')} · ${t(id)}" ${order[i + step] && destinationFor(order[i + step]) === destination ? '' : 'disabled'}>${step < 0 ? '↑' : '↓'}</button>`).join('')}</div>`;
        })
        .join('') + `<button class="btn" id="dashReset">${t('reset')}</button>`;
    let dragging;
    const list = $('dashOrder');
    list.onpointerdown = (event) => {
      const handle = event.target.closest('.dash-order-handle');
      if (!handle || !event.isPrimary || event.button !== 0) return;
      dragging = handle.parentElement.dataset.orderItem;
      handle.setPointerCapture(event.pointerId);
    };
    const dropTarget = (event) => document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-order-item]');
    const clearDrop = () => list.querySelector('[data-drop]')?.removeAttribute('data-drop');
    list.onpointermove = (event) => {
      if (!dragging) return;
      clearDrop();
      dropTarget(event)?.setAttribute('data-drop', '');
    };
    list.onpointercancel = list.onlostpointercapture = () => { dragging = null; clearDrop(); };
    list.onpointerup = (event) => {
      const source = dragging;
      dragging = null;
      clearDrop();
      const target = dropTarget(event)?.dataset.orderItem;
      if (!source || !target || source === target || destinationFor(source) !== destinationFor(target)) return;
      const destination = order.indexOf(target);
      order.splice(order.indexOf(source), 1);
      order.splice(destination, 0, source);
      profile.dashboard = { order, hidden: [...hidden] };
      persist();
      layout();
    };
    $('dashOrder').onclick = ({ target }) => {
      const { toggle, move, key } = target.dataset;
      if (toggle) target.checked ? hidden.delete(toggle) : hidden.add(toggle);
      else if (move) {
        const i = order.indexOf(key),
          j = i + Number(move);
        [order[i], order[j]] = [order[j], order[i]];
      } else if (target.id !== 'dashReset') return;
      profile.dashboard =
        target.id === 'dashReset' ? {} : { order, hidden: [...hidden] };
      persist();
      layout();
      if (move || toggle)
        $('dashOrder')
          .querySelector(
            toggle
              ? '[data-toggle="' + toggle + '"]'
              : '[data-key="' + key + '"]:not(:disabled)',
          )
          ?.focus({ preventScroll: true });
    };
  };
  const field = $('dashMonth');
  field[field.type === 'text' ? 'oninput' : 'onchange'] = ({ target }) => {
    if (target.type === 'text' && !validMonth(target.value)) return;
    selected =
      validMonth(target.value) && target.value < target.max
        ? target.value
        : null;
    refresh();
  };
  field.onblur = () => {
    field.value = selected || field.max;
  };
  $('dashMode').onchange = () => refresh();
  function prepare(next, language, today) {
    const profileChanged = profile !== next;
    if (profileChanged) {
      $('dashSettings').open = false;
      selected = null;
      $('dashMode').value = 'actual';
    }
    profile = next;
    lang = language;
    const month = selected || today,
      mode = $('dashMode').value;
    $('dashMonth').max = today;
    $('dashMonth').value = month;
    $('dashMonth').labels[0].textContent = t('month');
    $('dashMode').labels[0].textContent = t('mode');
    const segments = $('dashSegments');
    segments.setAttribute('aria-label', t('mode'));
    if (!segments.children.length) {
      for (const option of $('dashMode').options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.mode = option.value;
        button.onclick = () => {
          $('dashMode').value = option.value;
          refresh();
        };
        segments.append(button);
      }
    }
    const names = language === 'ru' ? ['Факт', 'Бюджет', 'Итого'] : ['Aktuell', 'Budget', 'Gesamt'];
    [...segments.children].forEach((button, index) => {
      button.textContent = names[index];
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      if (button.dataset.mode === mode) segments.style.setProperty('--segment', index);
    });
    $('dashSettings').querySelector('summary').textContent = t('settings');
    $('dashExplain').textContent = t(mode);
    $('dashSource').textContent = selected ? month : '';
    layout();
    if (profileChanged || month !== paintedMonth) clear();
    return { month, mode };
  }
  function clear() {
    for (const id of ['metrics', 'goal', 'structure', 'top', 'transactions', 'payments', 'compare', 'variance'])
      block(id).replaceChildren();
    $('dashboardDeductions').replaceChildren();
    paintedMonth = null;
  }
  function paint(report, prior, month) {
    paintedMonth = month;
    const { base, ranked, spending, transactions, lines, categories } = report;
    const w = WORDS[lang];
    if (base?.carriedFrom)
      $('dashSource').textContent =
        month + ' · ' + t('source') + ' ' + base.carriedFrom;
    const names = categoryList(
      { custom: [] },
      [...(prior.base?.categories ?? []), ...(base?.categories ?? [])],
      lang,
    );
    for (const tx of transactions)
      if (!names.has(tx.categoryId) && tx.name)
        names.set(tx.categoryId, tx.name);
    for (const data of [report, prior])
      for (const row of data.lines)
        if (!names.has(row.categoryId))
          names.set(row.categoryId, row.name || row.paid?.name || w.uncat);
    const name = (id) => esc(names.get(id) ?? id);
    const set = (id, html) =>
      (block(id).innerHTML = '<h2>' + t(id) + '</h2>' + html);
    const link = (id, title, amount, tx = '') =>
      `<button class="line dash-link" data-category="${esc(id)}" data-operation="${esc(tx)}"><span>${title}</span><b>${amount}</b></button>`;
    const p = base?.payroll;
    const keys = ['ahvIveo', 'alv', 'tax', 'nbu', 'bvg', 'other'];
    const deductions = report.deductionTotal;
    if (selected)
      $('dashboardDeductions').innerHTML =
        keys
          .map((k, i) =>
            line(
              [
                'AHV / IV / EO',
                'ALV',
                tr('taxDeduction'),
                'NBU',
                'BVG',
                tr('otherDeduct'),
              ][i],
              money(p?.[k]),
            ),
          )
          .join('') + line(t('deductions'), money(deductions));
    const metricsExpanded = block('metrics').querySelector('details')?.open;
    set(
      'metrics',
      line(t('net'), money(p?.net)) +
        (report.receivedIncome ? line(INCOME[lang].received, money(report.receivedIncome)) : '') +
        line(w.total, money(report.actualExpenses)) +
        `<details ${metricsExpanded ? 'open' : ''}><summary>${t('detail')}</summary>` +
        line(t('gross'), money(p?.gross)) +
        line(t('deductions'), money(deductions)) +
        (base?.payrollDetails
          ? line(payrollText(lang, 'reserve'), money(base.payrollDetails.reserve.amount))
          : '') +
        `<h3>${t('expenseDetail')}</h3>` +
        line(
          'Budget',
          `<span id="dashBudget">${money(report.planned)}</span>`,
        ) +
        line(w.paid, money(report.confirmedRecurring)) +
        line(w.additional, money(report.additionalExpenses)) +
        line(w.remaining, money(report.remaining)) +
        (report.actualExpenses === null ? '' : progress(report.actualExpenses, report.planned)) +
        (base?.payrollDetails?.reserve.amount === null
          ? `<p class="notice warn">${payrollText(lang, 'incomplete')}</p>`
          : '') + '</details>',
    );
    const g = base?.goal;
    const { saved, target, goalPercent } = report;
    set(
      'goal',
      (g
        ? line(esc(g.name), money(saved) + ' / ' + money(target)) +
          progress(saved, target) +
          line(t('used'), pct(goalPercent)) +
          line(w.remaining, money(Math.max(0, target - saved)))
        : '—') + line(t('savings'), money(report.plannedSavings)),
    );
    const empty = spending === null ? '—' : t('empty');
    const categoryLink = (item) =>
      link(
        item.id,
        `<i class="dash-key" style="background:${color(item.id)}"></i><span class="category-symbol" aria-hidden="true">${categorySymbol(item.id)}</span>${name(item.id)}`,
        money(item.amount) + ' · ' + pct((100 * item.amount) / spending),
      );
    let offset = 0;
    const arcs = ranked
      .map((item) => {
        const length = (item.amount * 100) / spending;
        const arc = `<circle data-category="${esc(item.id)}" cx="21" cy="21" r="${50 / Math.PI}" stroke="${color(item.id)}" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 21 21)"><title>${name(item.id)} · ${money(item.amount)} · ${pct(length)}</title></circle>`;
        offset += length;
        return arc;
      })
      .join('');
    set(
      'structure',
      arcs
        ? `<div class="dash-ring"><svg viewBox="0 0 42 42" aria-label="${t('structure')}"><g fill="none" stroke-width="7">${arcs}</g><text x="21" y="22" text-anchor="middle">${money(spending)}</text></svg><div>${ranked.map(categoryLink).join('')}</div></div>`
        : empty,
    );
    set('top', ranked.slice(0, 5).map(categoryLink).join('') || empty);
    set(
      'transactions',
      transactions
        .slice(0, 5)
        .map((row) =>
          link(
            row.categoryId,
            esc(paymentDisplayName(row, lang, profile) || row.note || names.get(row.categoryId) || w.uncat) +
              ' · ' +
              esc(row.date),
            money(row.amount),
            row.id,
          ),
        )
        .join('') || (report.actualExpenses === null ? '—' : t('empty')),
    );
    const diff = comparison(report, prior);
    set(
      'compare',
      '<div class="hint">' +
        month +
        ' / ' +
        previousMonth(month) +
        '</div>' +
        line(month, money(spending)) +
        line(previousMonth(month), money(prior.spending)) +
        line(tr('expenseLegend'), change(diff.total)) +
        (diff.total.delta === null
          ? ''
          : diff.items
              .map((item) => line(name(item.id), change(item)))
              .join('')),
    );
    set(
      'variance',
      categories.size
        ? `<div class="dash-variance">${[...categories.values()]
            .map((item) => {
              const used = item.used;
              return `<div>${link(item.id, name(item.id), t('used') + ' · ' + pct(used))}${progress(item.actual, item.plan)}${line(t('plan'), money(item.plan))}${line(t('fact'), money(item.actual))}${line(t('delta'), change(item))}${line(w.remaining, money(item.remaining))}</div>`;
            })
            .join('')}</div>`
        : empty,
    );
    set(
      'payments',
      line(w.unpaid, report.remaining === null ? '—' : lines.filter((row) => !row.paid).length) +
        line(w.remaining, money(report.remaining)) +
        `<button type="button" class="btn" id="openBudgetPayments">${t('manageBudget')} →</button>`,
    );
    $('openBudgetPayments').onclick = () => openBudget(month);
    $('dashBlocks').onclick = $('homeExtraBlocks').onclick = ({ target }) => {
      const el = target.closest('[data-category]');
      if (!el) return;
      const { category, operation } = el.dataset;
      open({ month, category, operation, mode: $('dashMode').value, name: names.get(category) ?? category });
    };
    return ranked.length ? (names.get(ranked[0].id) ?? ranked[0].id) : null;
  }
  return {
    prepare,
    paint,
    clear,
    selectMonth(month) {
      selected = validMonth(month) && month < $('dashMonth').max ? month : null;
    },
  };
}
