import { categoryList, WORDS } from './expense-labels.mjs';
import {
  cents,
  localDate,
  safeNum,
  validDate,
  validMonth,
} from './finance.mjs';
import { escapeHtml as esc, money } from './i18n.mjs';

const TYPES = {
  regular: 'regular',
  recurring: 'recurring',
  'one-time': 'once',
};
const fields = ['exAmount', 'exCategory', 'exDate', 'exType', 'exNote'];

function options(categories, selected) {
  return [...categories]
    .map(
      ([id, name]) =>
        `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(name)}</option>`,
    )
    .join('');
}

export function createExpenses(root, api) {
  const byId = (id) => root.querySelector('#' + id);
  let profile,
    lang,
    generation = 0,
    period,
    categories;
  let month,
    filter,
    editing,
    draft,
    pending = false;
  const t = (key) => WORDS[lang][key];
  const capture = () =>
    Object.fromEntries(fields.map((id) => [id, byId(id)?.value]));

  function resetForm() {
    editing = null;
    draft = null;
  }

  function paint() {
    const { rows } = period;
    const visible = rows
      .filter((row) => filter === 'all' || row.categoryId === filter)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.createdAt || '').localeCompare(a.createdAt || ''),
      );
    const edit = rows.find((row) => row.id === editing);
    const type = draft?.exType ?? edit?.type ?? 'regular';
    const selection = draft?.exCategory || edit?.categoryId;
    const categoryOptions = new Map(categories);
    if (selection && !categoryOptions.has(selection))
      categoryOptions.set(selection, t('uncat'));
    const currency = (value) => money(value, lang, 2);
    const total = rows.reduce((sum, row) => sum + cents(row.amount), 0) / 100;
    root.innerHTML = `
      <div class="kicker">${t('kicker')}</div>
      <h1 class="h1">${t('title')}</h1>
      <p class="lead">${t('lead')}</p>
      <div class="grid stats">
        <div class="card stat"><label>${t('total')}</label><strong id="exTotal">${currency(total)}</strong><small>${month}</small></div>
        <div class="card stat"><label>${t('count')}</label><strong id="exCount">${rows.length}</strong><small>${t('list')}</small></div>
      </div>
      <div class="card expense-entry">
        <h2>${edit ? t('update') : t('title')}</h2>
        <form id="expenseForm">
          <div class="grid three">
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
                ${options(new Map(Object.entries(TYPES).map(([id, key]) => [id, t(key)])), type)}
              </select>
              <div class="hint ${type === 'recurring' ? '' : 'hide'}" id="exRecurringHint">${t('recurringHint')}</div>
            </div>
            <div class="field expense-note">
              <label for="exNote">${t('note')}</label>
              <input id="exNote" maxlength="240" value="${esc(draft?.exNote ?? edit?.note)}">
            </div>
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">${edit ? t('update') : t('add')}</button>
            ${edit ? `<button class="btn" id="exCancel" type="button">${t('cancel')}</button>` : ''}
            <button class="btn" id="exNewCat" type="button" aria-expanded="false" aria-controls="exCategoryCreator">${t('newCat')}</button>
          </div>
          <div id="exCategoryCreator" class="hide">
            <div class="field"><label for="exNewCatName">${t('catName')}</label><input id="exNewCatName" maxlength="50"></div>
            <div class="actions">
              <button class="btn primary" id="exSaveCat" type="button">${t('catSave')}</button>
              <button class="btn" id="exCancelCat" type="button">${t('catCancel')}</button>
            </div>
          </div>
        </form>
      </div>
      <div class="card">
        <h2 id="exJournal">${t('list')}</h2>
        <div class="grid expense-filters">
          <div class="field">
            <label for="exMonth">${t('month')}</label>
            <input id="exMonth" type="month" value="${month}" placeholder="YYYY-MM" maxlength="7">
          </div>
          <div class="field">
            <label for="exFilter">${t('filter')}</label>
            <select id="exFilter">${options(new Map([['all', t('all')], ...categories]), filter)}</select>
          </div>
        </div>
        ${
          visible.length
            ? `<div class="expense-scroll" tabindex="0" role="region" aria-labelledby="exJournal">
          <table class="table expense-table">
            <thead><tr><th>${t('date')}</th><th>${t('category')}</th><th>${t('amount')}</th><th>${t('type')}</th><th></th></tr></thead>
            <tbody>${visible
              .map(
                (row) => `
              <tr>
                <td>${esc(row.date)}</td>
                <td><b>${esc(categories.get(row.categoryId) ?? t('uncat'))}</b>
                  ${row.note ? `<div class="hint">${esc(row.note)}</div>` : ''}
                </td>
                <td>${currency(row.amount)}</td>
                <td><span class="pill">${t(TYPES[row.type] ?? 'regular')}</span></td>
                <td><button class="btn" type="button" data-ex-edit="${esc(row.id)}">${t('edit')}</button>
                  <button class="btn" type="button" data-ex-del="${esc(row.id)}">${t('del')}</button></td>
              </tr>`,
              )
              .join('')}</tbody>
          </table>
        </div>`
            : `<p class="muted">${t('empty')}</p>`
        }
      </div>`;
  }

  async function render(nextProfile, nextLang) {
    const sameProfile = profile?.id === nextProfile.id;
    if (!sameProfile) {
      month = localDate().slice(0, 7);
      filter = 'all';
      resetForm();
      root.replaceChildren();
    }
    profile = nextProfile;
    lang = nextLang;
    const token = ++generation;
    root.setAttribute('aria-busy', 'true');
    try {
      const data = await api.readPeriod(profile.id, month);
      if (token !== generation) return;
      if (sameProfile && byId('expenseForm')) draft = capture();
      period = data;
      categories = categoryList(profile, data.categories, lang);
      if (!categories.has(filter)) filter = 'all';
      paint();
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
    return action(profileId)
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
            date: input.exDate,
            categoryId: input.exCategory,
            note: input.exNote.trim(),
            type: Object.hasOwn(TYPES, input.exType) ? input.exType : 'regular',
            createdAt: now,
            updatedAt: now,
          },
          isEdit,
        );
        if (profile.id !== profileId) return;
        if (!isEdit || input.exDate.slice(0, 7) !== month) {
          month = input.exDate.slice(0, 7);
          filter = 'all';
        }
        resetForm();
        form.reset();
        byId('exAmount').value = '';
        byId('exNote').value = '';
        byId('exType').value = 'regular';
        byId('exDate').value = localDate();
      },
      'saved',
    );
  });

  root.addEventListener('change', ({ target }) => {
    if (target.id === 'exType') {
      byId('exRecurringHint').classList.toggle(
        'hide',
        target.value !== 'recurring',
      );
    } else if (target.id === 'exMonth') {
      if (!validMonth(target.value)) {
        target.value = month;
        api.notify(api.translate('invalidMonth'));
        return;
      }
      month = target.value;
      // An edit belongs to the selected journal period.
      if (editing) {
        resetForm();
        paint();
      }
      render(profile, lang);
    } else if (target.id === 'exFilter') {
      filter = target.value;
      draft = capture();
      paint();
      byId('exFilter').focus({ preventScroll: true });
    }
  });

  function categoryEditor(open) {
    byId('exCategoryCreator').classList.toggle('hide', !open);
    byId('exNewCat').setAttribute('aria-expanded', String(open));
    byId(open ? 'exNewCatName' : 'exNewCat').focus();
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || pending || root.getAttribute('aria-busy') === 'true') return;
    if (button.id === 'exNewCat' || button.id === 'exCancelCat')
      categoryEditor(button.id === 'exNewCat');
    if (button.id === 'exCancel' || button.dataset.exEdit) {
      draft = null;
      editing = button.dataset.exEdit ?? null;
      paint();
      byId('exAmount').focus();
    }
    if (button.id === 'exSaveCat') {
      const name = byId('exNewCatName').value.trim();
      if (!name) return;
      const norm = name.toLocaleLowerCase();
      if (
        [...categories.values()].some(
          (value) => value.toLocaleLowerCase() === norm,
        )
      ) {
        api.notify(t('catExists'));
        return;
      }
      formAction(
        byId('expenseForm'),
        async (profileId) => {
          const id = 'cat-' + crypto.randomUUID();
          await api.saveCategory({
            id,
            profileId,
            name,
            createdAt: new Date().toISOString(),
          });
          if (profile.id === profileId) {
            const option = new Option(name, id, false, true);
            byId('exCategory').add(option);
          }
        },
        'catAdded',
      );
    }
    if (button.dataset.exDel && confirm(t('confirm'))) {
      const id = button.dataset.exDel;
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

  return {
    render,
    suspend() {
      generation++;
      root.setAttribute('aria-busy', 'true');
    },
  };
}
