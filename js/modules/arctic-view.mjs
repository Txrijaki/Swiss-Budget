import { escapeHtml as esc } from './i18n.mjs';
import { WORDS } from './expense-labels.mjs';

let confirming = false;
export function holdConfirmation(message, lang, { actionLabel } = {}) {
  if (confirming) return Promise.resolve(false);
  confirming = true;
  const duration = 1000;
  const ru = lang === 'ru';
  const dialog = document.createElement('dialog');
  dialog.className = 'arctic-dialog';
  dialog.innerHTML = `<p id="hold-description">${esc(message)}</p>
    <div class="actions">
      <button type="button" class="btn" data-cancel autofocus>${ru ? 'Отмена' : 'Abbrechen'}</button>
      <button type="button" class="btn danger hold-button" aria-label="${esc(actionLabel || (ru ? 'Удерживать для подтверждения' : 'Zum Bestätigen halten'))}" aria-describedby="hold-description"><span class="hold-progress" aria-hidden="true"></span><span class="hold-label">${esc(actionLabel || WORDS[lang].holdAction)}</span></button>
      <label><input type="checkbox" data-explicit> ${ru ? 'Я понимаю последствия' : 'Ich verstehe die Folgen'}</label>
      <button type="button" class="btn danger" data-confirm disabled>${WORDS[lang].keyboardConfirm}</button>
    </div>`;
  dialog.setAttribute('aria-labelledby', 'hold-description');
  const hold = dialog.querySelector('.hold-button');
  let timer;
  let completed = false;
  const stop = () => {
    clearTimeout(timer);
    hold.classList.remove('holding');
    hold.style.setProperty('--hold-duration', '0ms');
  };
  const confirm = () => {
    if (completed || !dialog.open) return;
    completed = true;
    dialog.close('confirmed');
  };
  hold.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    stop();
    hold.setPointerCapture(event.pointerId);
    hold.classList.add('holding');
    hold.style.setProperty('--hold-duration', `${duration}ms`);
    timer = setTimeout(confirm, duration);
  };
  for (const type of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
    'blur',
  ])
    hold.addEventListener(type, stop);
  hold.onpointerleave = (event) => {
    if (event.buttons) stop();
  };
  hold.onpointermove = (event) => {
    const rect = hold.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) stop();
  };
  dialog.querySelector('[data-explicit]').onchange = (event) => {
    dialog.querySelector('[data-confirm]').disabled = !event.target.checked;
  };
  dialog.querySelector('[data-confirm]').onclick = confirm;
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  document.body.append(dialog);
  try { dialog.showModal(); }
  catch (error) {
    stop();
    dialog.remove();
    confirming = false;
    return Promise.resolve(false);
  }
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  return new Promise((resolve) =>
    dialog.addEventListener(
      'close',
      () => {
        stop();
        window.removeEventListener('blur', stop);
        document.removeEventListener('visibilitychange', stop);
        dialog.remove();
        confirming = false;
        resolve(completed);
      },
      { once: true },
    ),
  );
}

export function renderSavings(root, rows, period, lang, money, empty) {
  const months = Number(root.dataset.range || 12);
  const last = new Date(period + '-01T00:00:00Z');
  const first = new Date(
    Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - months + 1, 1),
  );
  const month = (date) => date.toISOString().slice(0, 7);
  const values = new Map(rows.map((row) => [row.month, row.actual]));
  const selected = Array.from({ length: months }, (_, i) => {
    const date = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1),
    );
    return { date, value: values.get(month(date)) };
  });
  const valid = selected.filter(({ value }) => Number.isFinite(value));
  const min = Math.min(0, ...valid.map(({ value }) => value));
  const max = Math.max(min + 1, ...valid.map(({ value }) => value));
  const dateFormat = new Intl.DateTimeFormat(lang, {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
  const points = selected.map(({ date, value }, index) =>
    Number.isFinite(value)
      ? {
          x: 7 + (86 * index) / (months - 1),
          y: 10 + (78 * (max - value)) / (max - min),
          label: dateFormat.format(date) + ' · ' + money(value),
        }
      : null,
  );
  const paths = points
    .map((point, index) =>
      point && points[index - 1]
        ? `<line x1="${points[index - 1].x}" y1="${points[index - 1].y}" x2="${point.x}" y2="${point.y}"/>`
        : '',
    )
    .join('');
  root.innerHTML = `<div class="savings-head"><h2>${lang === 'ru' ? 'История накоплений' : 'Sparverlauf'}</h2>
    <div class="segmented savings-range">${[3, 6, 12]
      .map(
        (range) =>
          `<button type="button" data-range="${range}" aria-pressed="${range === months}">${range === 12 ? (lang === 'ru' ? '1Г' : '1J') : range + (lang === 'ru' ? 'М' : 'M')}</button>`,
      )
      .join('')}</div></div>
    ${
      valid.length
        ? `<div class="savings-axis"><span>${money(max)}</span><span>${money(min)}</span></div>
    <div class="savings-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
      ${points
        .filter(Boolean)
        .map(
          ({ x, y, label }) =>
            `<button type="button" class="savings-point" style="--x:${x}%;--y:${y}%" aria-label="${esc(label)}" title="${esc(label)}"></button>`,
        )
        .join('')}
    </div>
    <div class="savings-axis"><span>${esc(dateFormat.format(first))}</span><span>${esc(dateFormat.format(last))}</span></div>
    <output class="savings-tooltip" aria-live="polite"></output>`
        : `<p class="hint">${esc(empty)}</p>`
    }`;
  root.onclick = ({ target }) => {
    if (target.dataset.range) {
      root.dataset.range = target.dataset.range;
      renderSavings(root, rows, period, lang, money, empty);
      root.querySelector('[aria-pressed="true"]').focus();
    } else if (target.matches('.savings-point')) {
      root.querySelector('output').textContent =
        target.getAttribute('aria-label');
    }
  };
}
