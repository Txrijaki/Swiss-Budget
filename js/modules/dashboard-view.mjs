import { BASE, validMonth } from './finance.mjs';
import { categoryList, WORDS } from './expense-labels.mjs';
import { budgetName, escapeHtml as esc } from './i18n.mjs';
import { previousMonth, comparison } from './dashboard.mjs';
import { payrollText } from './payroll-view.mjs';
import { zurichDate } from './months.mjs';

const labels = {
  month: ['Monat', 'Месяц'],
  mode: ['Ansicht', 'Режим'],
  settings: ['Dashboard anpassen', 'Настроить дэшборд'],
  actual: [
    'Netto − gebuchte Ausgaben. Rechnerischer Rest, kein Bankkontostand.',
    'Нетто − зарегистрированные расходы. Расчётный остаток, не банковский баланс.',
  ],
  budget: ['Netto − Budget', 'Нетто − бюджет'],
  total: [
    'Netto − Budget − zusätzliche Ausgaben',
    'Нетто − бюджет − дополнительные расходы',
  ],
  current: [
    'Laufender Monat · noch nicht abgeschlossen',
    'Текущий месяц ещё не завершён',
  ],
  source: ['Übernommen aus', 'Перенесено из'],
  overview: ['Übersicht', 'Обзор'],
  metrics: ['Monatsübersicht', 'Показатели месяца'],
  goal: ['Sparziel', 'Цель накоплений'],
  structure: ['Ausgaben nach Kategorie', 'Структура расходов'],
  top: ['Grösste Kategorien', 'Крупнейшие категории'],
  transactions: [
    'Grösste tatsächliche Buchungen',
    'Крупнейшие фактические операции',
  ],
  payments: ['Geplante Zahlungen', 'Плановые платежи'],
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
  up: ['Nach oben', 'Выше'],
  down: ['Nach unten', 'Ниже'],
  reset: [
    'Standard wiederherstellen',
    'Вернуть стандартный порядок и видимость',
  ],
  used: ['Verbraucht', 'Исполнение'],
};
const $ = (id) => document.getElementById(id);
const block = (id) => document.querySelector('[data-block="' + id + '"]');
const defaults = [...$('dashBlocks').children].map((el) => el.dataset.block);
const line = (key, value) =>
  `<div class="line"><span>${key}</span><b>${value}</b></div>`;
const pct = (n) => (n == null ? '—' : n.toFixed(1) + '%');
const progress = (value, max) =>
  max > 0
    ? `<progress max="${max}" value="${Math.min(value, max)}"></progress>`
    : '';
const color = (i) => `hsl(${(158 + i * 137.508) % 360} 48% 44%)`;
export function createDashboard({ cash, tr, refresh, persist, pay, open }) {
  let selected, profile, lang;
  const t = (key) => labels[key][Number(lang === 'ru')];
  const money = (n) => (n == null ? '—' : cash(n));
  const change = (item) =>
    item.delta == null ? '—' : money(item.delta) + ' · ' + pct(item.percent);
  const layout = () => {
    const settings = profile.dashboard ?? {};
    const order = [
      ...new Set([
        ...(settings.order ?? []).filter((id) => defaults.includes(id)),
        ...defaults,
      ]),
    ];
    const hidden = new Set(settings.hidden);
    $('dashOrder').innerHTML =
      order
        .map((id, i) => {
          const el = block(id);
          el.hidden = hidden.has(id) || (id === 'models' && !!selected);
          $('dashBlocks').append(el);
          return `<div class="line"><label><input type="checkbox" data-toggle="${id}" ${hidden.has(id) ? '' : 'checked'}> ${t(id)}</label>
     ${[-1, 1].map((step) => `<button class="btn" data-move="${step}" data-key="${id}" aria-label="${t(step < 0 ? 'up' : 'down')} · ${t(id)}" ${order[i + step] ? '' : 'disabled'}>${step < 0 ? '↑' : '↓'}</button>`).join('')}</div>`;
        })
        .join('') + `<button class="btn" id="dashReset">${t('reset')}</button>`;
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
    if (profile !== next) {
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
    $('dashSettings').querySelector('summary').textContent = t('settings');
    $('dashExplain').textContent = t(mode);
    $('dashSalary').hidden = !!selected || !!next.payroll?.enabled;
    $('dashSource').textContent = selected ? month : t('current');
    layout();
    for (const id of [
      'metrics',
      'goal',
      'structure',
      'top',
      'transactions',
      'payments',
      'compare',
      'variance',
    ])
      block(id).replaceChildren();
    $('dashboardDeductions').replaceChildren();
    return { month, mode };
  }
  function paint(report, prior, month) {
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
    set(
      'metrics',
      line(t('gross'), money(p?.gross)) +
        line(t('deductions'), money(deductions)) +
        line(
          'Budget',
          `<span id="dashBudget">${money(report.planned)}</span>`,
        ) +
        line(w.paid, money(report.confirmedRecurring)) +
        line(w.additional, money(report.additionalExpenses)) +
        line(w.total, money(report.actualExpenses)) +
        line(w.remaining, money(report.remaining)) +
        (base?.payrollDetails?.reserve.amount === null
          ? `<p class="notice warn">${payrollText(lang, 'incomplete')}</p>`
          : ''),
    );
    const g = base?.goal;
    const { saved, target, goalPercent } = report;
    set(
      'goal',
      (g
        ? line(esc(g.name), money(saved) + ' / ' + money(target)) +
          progress(saved, target) +
          pct(goalPercent)
        : '—') + line(t('savings'), money(report.plannedSavings)),
    );
    const empty = spending === null ? '—' : t('empty');
    const categoryLink = (item, i) =>
      link(
        item.id,
        `<i class="dash-key" style="background:${color(i)}"></i>${name(item.id)}`,
        money(item.amount) + ' · ' + pct((100 * item.amount) / spending),
      );
    let offset = 0;
    const arcs = ranked
      .map((item, i) => {
        const length = (item.amount * 100) / spending;
        const arc = `<circle data-category="${esc(item.id)}" cx="21" cy="21" r="${50 / Math.PI}" stroke="${color(i)}" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 21 21)"><title>${name(item.id)} · ${money(item.amount)}</title></circle>`;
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
            esc(row.name || row.note || names.get(row.categoryId) || w.uncat) +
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
    const today = zurichDate();

    const date = selected ? month + '-01' : today;
    set(
      'payments',
      line(t('plan'), money(report.planned)) +
        line(w.paid, money(report.confirmedRecurring)) +
        line(w.unpaid, money(report.remaining)) +
        (lines.some((row) => !row.paid)
          ? `<div class="field"><label for="dashDate">${w.paymentDate}</label><input type="date" id="dashDate" min="${month}-01" max="${selected ? new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10) : today}" value="${date}" required></div>`
          : '') +
        lines
          .map((row) => {
            const standard = BASE.find(
              (item) => item.id === row.budgetId && item.name === row.name,
            );
            const title = standard
              ? budgetName(standard, { categoryNames: {} }, lang)
              : row.name || row.paid?.name;
            return `<div class="line payment-line"><span><b>${title ? esc(title) : name(row.categoryId)}</b> · ${money(row.amount)}<br>${row.paid ? w.paid + ' · ' + money(row.paid.amount) + ' · ' + esc(row.paid.date) : w.unpaid}</span><button class="btn" ${row.paid ? 'data-revoke="' + esc(row.paid.id) + '"' : 'data-pay="' + esc(row.id) + '"'}>${row.paid ? w.undo : w.confirmPayment}</button></div>`;
          })
          .join(''),
    );
    $('dashBlocks').onclick = ({ target }) => {
      const el = target.closest('[data-category],[data-pay],[data-revoke]');
      if (!el) return;
      const { category, operation, pay: id, revoke } = el.dataset;
      if (category)
        return open({
          month,
          category,
          operation,
          mode: $('dashMode').value,
          name: names.get(category) ?? category,
        });
      if (revoke ? !confirm(w.confirmUndo) : !$('dashDate').reportValidity())
        return;
      if (
        !revoke &&
        (!$('dashDate').value.startsWith(month + '-') ||
          $('dashDate').value > today)
      ) {
        $('dashDate').focus();
        return;
      }
      el.disabled = true;
      pay(profile.id, month, id, $('dashDate')?.value, revoke).finally(
        () => (el.disabled = false),
      );
    };
    return ranked.length ? (names.get(ranked[0].id) ?? ranked[0].id) : null;
  }
  return { prepare, paint };
}
