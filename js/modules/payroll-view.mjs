import {
  CANTONS,
  YEARS,
  TYPES,
  DEDUCTIONS,
  defaultSource,
  defaultPayrollYear,
  validPayrollYear,
  payrollForMonth,
} from './payroll.mjs';
import { escapeHtml as esc, money } from './i18n.mjs';

const words = {
  title: ['Schweizer Lohnrechnung', 'Расчёт зарплаты в Швейцарии'],
  enable: [
    'Neue Lohnrechnung für dieses Profil verwenden',
    'Использовать новый расчёт для этого профиля',
  ],
  year: ['Tarifjahr', 'Тарифный год'],
  month: ['Monat der Vorschau', 'Месяц предпросмотра'],
  canton: ['Kanton', 'Кантон'],
  birthYear: ['Geburtsjahr', 'Год рождения'],
  referenceMonth: [
    'Monat des Referenzalters (im Übergangsjahr angeben)',
    'Месяц достижения референсного возраста (укажите в переходном году)',
  ],
  referenceHint: [
    'Referenzalter: 65 Jahre. Für Frauen: Jahrgang 1961 64 Jahre + 3 Monate, 1962 + 6 Monate, 1963 + 9 Monate.',
    'Референсный возраст — 65 лет. Для женщин 1961 г. р. — 64 года и 3 месяца, 1962 г. р. — 64 года и 6 месяцев, 1963 г. р. — 64 года и 9 месяцев.',
  ],
  taxMode: ['Besteuerung', 'Налогообложение'],
  ordinary: ['Ordentliche Jahressteuer (CHF)', 'Обычный налог за год (CHF)'],
  withholding: [
    'Quellensteuer normaler Monat (CHF)',
    'Quellensteuer за обычный месяц (CHF)',
  ],
  extraTax: [
    'Quellensteuer im Monat mit 13. Lohn (Gesamtbetrag CHF)',
    'Quellensteuer за месяц с 13-й зарплатой (вся сумма, CHF)',
  ],
  credit: [
    'Bestätigte Anrechnung der Quellensteuer pro Jahr (CHF)',
    'Подтверждённый годовой зачёт Quellensteuer (CHF)',
  ],
  sources: ['Einkommensquellen', 'Источники дохода'],
  employee: ['Arbeitnehmer', 'Работник'],
  apprentice: ['Lernende', 'Ученик'],
  self: [
    'Selbstständig (Einkommen nach Geschäftskosten)',
    'Самозанятость (доход после расходов бизнеса)',
  ],
  pension: ['Rente', 'Пенсия'],
  type: ['Art', 'Вид дохода'],
  gross: ['Brutto', 'Брутто'],
  net: ['Netto', 'Нетто'],
  mode: ['Eingabe', 'Ввод'],
  amount: [
    'Brutto je Zahlung oder gewünschtes durchschnittliches Monatsnetto (CHF)',
    'Брутто за выплату или целевое среднее нетто за месяц (CHF)',
  ],
  extraMonth: [
    'Monat des 13. Lohns (0 = keiner)',
    'Месяц выплаты 13-й зарплаты (0 = нет)',
  ],
  hours: ['Arbeitsstunden pro Woche', 'Рабочих часов в неделю'],
  add: ['Einkommensquelle hinzufügen', 'Добавить источник дохода'],
  remove: ['Quelle entfernen', 'Удалить источник'],
  save: ['Lohnprofil speichern', 'Сохранить параметры расчёта'],
  invalid: [
    'Prüfe die Angaben. Selbstständige Einkommen bitte zusammengefasst erfassen.',
    'Проверьте параметры. Доходы от самозанятости нужно указать одной суммой.',
  ],
  note: [
    'Automatische Steuern nicht verfügbar. Leere Steuerfelder bedeuten unbekannt, 0 bedeutet ausdrücklich keine Steuer. Soziale Schätzungen kann man mit Monatsbeträgen überschreiben.',
    'Автоматический расчёт налогов недоступен. Пустое поле налога означает неизвестную сумму, 0 означает отсутствие налога. Оценки взносов можно заменить месячными суммами.',
  ],
  ordinaryMode: ['Ordentliche Steuer', 'Обычный налог'],
  withholdingMode: ['Nur Quellensteuer', 'Только Quellensteuer'],
  mixed: [
    'Ordentliche Steuer und Quellensteuer',
    'Обычный налог и Quellensteuer',
  ],
  manual: ['Manuell', 'Вручную'],
  exact: ['Automatisch berechnet', 'Автоматический расчёт'],
  exactZero: ['Nach Tarif null / nicht anwendbar', 'По тарифу ноль или неприменимо'],
  estimate: ['Geschätzt', 'Оценка'],
  unavailable: ['Nicht verfügbar', 'Недоступно'],
  stale: ['Übernommen', 'Из предыдущего снимка'],
  override: ['Fester Monatsbetrag (CHF)', 'Фиксированная сумма за месяц (CHF)'],
  deductionsHint: [
    'Manuelle AHV/IV/EO-, ALV-, BVG-, NBU- und weitere Abzüge gelten einmal je Monat, auch bei 13. Lohn. Quellensteuer im Auszahlungsmonat separat als Gesamtbetrag eingeben.',
    'Ручные суммы AHV/IV/EO, ALV, BVG, NBU и прочих удержаний применяются один раз в месяц, включая месяц 13-й зарплаты. Quellensteuer за этот месяц вводится отдельно полной суммой.',
  ],
  bvgRiskHint: [
    'Die BVG-Schätzung enthält nur Altersgutschriften. Risikoprämien der Pensionskasse bei Bedarf als Teil des manuellen BVG-Gesamtbetrags erfassen.',
    'Оценка BVG включает только пенсионные накопления. Рисковую премию пенсионной кассы при необходимости включите в ручную общую сумму BVG.',
  ],
  advanced: ['Abzüge und Versicherungsdetails', 'Удержания и параметры страхования'],
  automatic: ['Automatische Sozialabzüge wiederherstellen', 'Вернуть автоматический расчёт взносов'],
  sourcesInfo: ['Quellen und Verfügbarkeit', 'Источники и доступность'],
  ahvIveo: ['AHV / IV / EO', 'AHV / IV / EO'],
  alv: ['ALV', 'ALV'],
  bvg: ['BVG', 'BVG'],
  nbu: ['NBU', 'NBU'],
  other: ['Weitere Abzüge', 'Прочие удержания'],
  tax: ['Quellensteuer', 'Quellensteuer'],
  smallExempt: [
    'Beitragsbefreiung für geringfügigen Erwerb bestätigt',
    'Освобождение для малого трудового дохода подтверждено',
  ],
  selfMinimumCovered: [
    'Für Selbstständigkeit tiefsten Satz anwenden (Mindestbeitrag aus Anstellung anerkannt)',
    'Применить для самозанятости минимальную ставку (зачёт минимального взноса по найму подтверждён)',
  ],
  retirementAllowance: [
    'AHV-Freibetrag nach Referenzalter verwenden',
    'Применять необлагаемый минимум после референсного возраста',
  ],
  reserve: ['Steuerrücklage', 'Налоговый резерв'],
  incomplete: [
    'Budget unvollständig: Steuerrücklage unbekannt.',
    'Бюджет неполный: налоговый резерв неизвестен.',
  ],
  averageGross: ['Monatsmittel Brutto', 'Среднемесячное брутто'],
  averageNet: ['Monatsmittel Netto', 'Среднемесячное нетто'],
  tariffUnavailable: [
    'Sozialtarif für dieses Jahr nicht hinterlegt.',
    'Социальные тарифы на этот год не загружены.',
  ],
};

export const payrollText = (lang, key) => words[key][Number(lang === 'ru')];

export function payrollSummary(report, lang, carried = false) {
  if (!report) return '';
  const t = (key) => payrollText(lang, key);
  const cash = (value) => (value === null ? '—' : money(value / 100, lang, 2));
  const line = (label, value, status = '') =>
    `<div class="line"><span>${label}${status ? ` · ${status}` : ''}</span><b>${cash(value)}</b></div>`;
  return (
    `<p class="hint">${report.year} ${report.canton ?? ''} · ${report.version ? esc(report.version) : t('tariffUnavailable')}${carried ? ` · ${t('stale')}` : ''}</p>` +
    ['gross', 'net', 'averageGross', 'averageNet']
      .map((key) => line(t(key), report[key]))
      .join('') +
    DEDUCTIONS.map((key) => {
      const entry = report.amounts[key];
      return line(t(key), entry.amount, t(entry.status === 'exact' && entry.amount === 0 ? 'exactZero' : entry.status));
    }).join('') +
    (report.amounts.bvg.status === 'estimate' ? `<p class="hint">${t('bvgRiskHint')}</p>` : '') +
    line(t('reserve'), report.reserve.amount, t(report.reserve.status)) +
    (report.reserve.amount === null
      ? `<p class="notice warn">${t('incomplete')}</p>`
      : '')
  );
}

export function createPayrollView(root, save) {
  let profile, lang, year, month, drafts, enabled;
  const t = (key) => payrollText(lang, key);
  const select = (key, value, options, label = t(key)) =>
    `<label class="field">${label}<select name="${key}">${options
      .map(
        ([id, text]) =>
          `<option value="${id}" ${id === value ? 'selected' : ''}>${text}</option>`,
      )
      .join('')}</select></label>`;
  const number = (
    key,
    value,
    {
      max = 100000000,
      min = 0,
      step = '.01',
      required = false,
      label = t(key),
    } = {},
  ) =>
    `<label class="field">${label}<input name="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${value ?? ''}" ${required ? 'required' : ''}></label>`;
  const check = (key, value) =>
    `<label><input name="${key}" type="checkbox" ${value ? 'checked' : ''}> ${t(key)}</label>`;
  const chf = (value) => (value === null ? null : value / 100);
  const labels = (keys) => keys.map((key) => [key, t(key)]);
  const active = () => (drafts[year] ??= defaultPayrollYear(profile));
  const schoolYears = () => YEARS.map((year) => [year, year]);
  function paint() {
    const current = active();
    root.innerHTML = `<h2>${t('title')}</h2>
      <form id="payrollForm" novalidate>
        ${check('enable', enabled)}
        <div class="grid two">
          ${select('year', year, schoolYears())}
          ${select(
            'month',
            month,
            Array.from({ length: 12 }, (_, i) => [i + 1, i + 1]),
          )}
          ${select(
            'canton',
            current.canton,
            CANTONS.map((canton) => [canton, canton]),
          )}
          ${number('birthYear', current.birthYear, { min: year - 120, max: year, step: 1 })}
          <label class="field">${t('referenceMonth')}<input name="referenceMonth" type="month" placeholder="YYYY-MM" value="${esc(current.referenceMonth)}"></label>
          ${select('taxMode', current.taxMode, [
            ['ordinary', t('ordinaryMode')],
            ['withholding', t('withholdingMode')],
            ...labels(['mixed']),
          ])}
          ${number('ordinary', chf(current.ordinary))}
          ${number('credit', chf(current.credit))}
        </div>
        <p class="hint">${t('note')}</p>
        <p class="hint">${t('referenceHint')}</p>
        <h3>${t('sources')}</h3>
        <p class="hint">${t('deductionsHint')}</p>
        ${current.sources
          .map(
            (source, index) => `<fieldset class="payroll-source">
          <legend>${index + 1}</legend>
          <div class="grid two">
            ${select('type', source.type, labels(TYPES))}
            ${select('mode', source.mode, labels(['gross', 'net']))}
            ${number('amount', chf(source.amount), { required: true })}
            ${number('extraMonth', source.extraMonth, { max: 12, step: 1, required: true })}
          </div>
          <details class="payroll-extra"><summary>${t('advanced')}</summary>
          <div class="grid two">
            ${number('hours', source.hours, { max: 80, required: true })}
            ${number('withholding', chf(source.withholding))}
            ${number('extraTax', chf(source.extraTax))}
            ${['ahvIveo', 'alv', 'bvg', 'nbu', 'other']
              .map((key) =>
                number(key, chf(source[key]), {
                  label: t(key) + ' · ' + t('override'),
                }),
              )
              .join('')}
          </div>
          ${check('smallExempt', source.smallExempt)}
          ${check('retirementAllowance', source.retirementAllowance)}
          ${check('selfMinimumCovered', source.selfMinimumCovered)}
          <button type="button" class="btn" data-payroll-auto>${t('automatic')}</button>
          </details>
          ${current.sources.length > 1 ? `<button type="button" class="btn" data-remove-source="${index}">${t('remove')}</button>` : ''}
        </fieldset>`,
          )
          .join('')}
        ${current.sources.length < 30 ? `<button type="button" class="btn" id="payrollAddSource">${t('add')}</button>` : ''}
        <button type="submit" class="btn primary">${t('save')}</button>
        <p id="payrollError" role="alert"></p>
      </form>
      <div id="payrollPreview"></div>
      <details class="source-note"><summary>${t('sourcesInfo')}</summary>
        <p><a href="https://www.ahv-iv.ch/p/2.01.d" target="_blank" rel="noopener">AHV / IV / EO · ALV</a> ·
        <a href="https://www.bsv.admin.ch/de/beitraege-im-ueberblick" target="_blank" rel="noopener">BSV · BVG / NBU</a></p>
        <p><a href="https://www.estv.admin.ch/de/quellensteuertarife-import-in-lohnbuchhaltungssysteme" target="_blank" rel="noopener">ESTV · Quellensteuer</a> ·
        <a href="https://swisstaxcalculator.estv.admin.ch/" target="_blank" rel="noopener">ESTV · ${t('ordinaryMode')}</a> — ${t('unavailable')}</p>
        <p>${t('note')}</p>
      </details>`;
    preview();
  }
  function readForm() {
    const form = root.querySelector('form');
    const read = (scope, key) => scope.querySelector(`[name="${key}"]`);
    const monetary = (scope, key) =>
      read(scope, key).value === ''
        ? null
        : Math.round(Number(read(scope, key).value) * 100);
    const readValue = (key) => read(form, key).value;
    enabled = read(form, 'enable').checked;
    return {
      canton: readValue('canton'),
      birthYear:
        readValue('birthYear') === '' ? null : Number(readValue('birthYear')),
      referenceMonth: readValue('referenceMonth') || null,
      taxMode: readValue('taxMode'),
      ordinary: monetary(form, 'ordinary'),
      credit: monetary(form, 'credit'),
      sources: [...form.querySelectorAll('.payroll-source')].map((scope) => ({
        type: read(scope, 'type').value,
        mode: read(scope, 'mode').value,
        amount: monetary(scope, 'amount'),
        extraMonth: Number(read(scope, 'extraMonth').value),
        hours: Number(read(scope, 'hours').value),
        ...Object.fromEntries(
          [
            'ahvIveo',
            'alv',
            'bvg',
            'nbu',
            'other',
            'withholding',
            'extraTax',
          ].map((key) => [key, monetary(scope, key)]),
        ),
        smallExempt: read(scope, 'smallExempt').checked,
        retirementAllowance: read(scope, 'retirementAllowance').checked,
        selfMinimumCovered: read(scope, 'selfMinimumCovered').checked,
      })),
    };
  }
  function preview() {
    const entry = readForm();
    root.querySelector('#payrollPreview').innerHTML = validPayrollYear(
      entry,
      year,
    )
      ? payrollSummary(
          payrollForMonth(
            { payroll: { enabled: true, years: { [year]: entry } } },
            `${year}-${String(month).padStart(2, '0')}`,
          ),
          lang,
        )
      : '';
  }
  root.addEventListener('input', (event) => {
    if (!['year', 'month'].includes(event.target.name)) preview();
  });
  root.addEventListener('change', ({ target }) => {
    if (target.name === 'month') {
      month = Number(target.value);
      preview();
    }
    if (target.name === 'year') {
      drafts[year] = readForm();
      year = Number(target.value);
      paint();
    }
  });
  root.addEventListener('click', ({ target }) => {
    if (target.hasAttribute('data-payroll-auto')) {
      const scope = target.closest('.payroll-source');
      for (const key of ['ahvIveo', 'alv', 'bvg', 'nbu'])
        scope.querySelector(`[name="${key}"]`).value = '';
      preview();
      return;
    }
    if (
      target.id !== 'payrollAddSource' &&
      target.dataset.removeSource === undefined
    )
      return;
    drafts[year] = readForm();
    if (target.id === 'payrollAddSource')
      active().sources.push(defaultSource());
    else active().sources.splice(Number(target.dataset.removeSource), 1);
    paint();
  });
  root.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    drafts[year] = readForm();
    if (
      Object.entries(drafts).some(
        ([key, value]) => !validPayrollYear(value, Number(key)),
      )
    ) {
      root.querySelector('#payrollError').textContent = t('invalid');
      return;
    }
    root.querySelector('#payrollError').textContent = '';
    save(profile, { enabled, years: structuredClone(drafts) });
  });
  return (activeProfile, language, period) => {
    if (profile === activeProfile && lang === language) return;
    if (profile !== activeProfile) {
      profile = activeProfile;
      year = YEARS.includes(Number(period.slice(0, 4)))
        ? Number(period.slice(0, 4))
        : YEARS.at(-1);
      month = Number(period.slice(5));
      drafts = structuredClone(profile.payroll?.years ?? {});
      enabled = profile.payroll?.enabled ?? false;
    } else drafts[year] = readForm();
    lang = language;
    paint();
  };
}
