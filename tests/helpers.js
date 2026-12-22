const { expect } = require('@playwright/test');

const FIXED_TIME = new Date('2026-06-30T22:15:00Z');

async function start(page) {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/');
  await finishSetup(page);
  await expect(page.locator('#recommendation b').first()).toContainText('CHF');
}

async function finishSetup(page) {
  await page.locator('#setupNext').click();
  await page.locator('#setupNext').click();
  await page.locator('#continue').click();
  await expect(page.locator('#view-dashboard')).toBeVisible();
}

async function nav(page, name) {
  const desktop = page.locator('#nav');
  const root = await desktop.isVisible() ? desktop : page.locator('#mobileNav');
  const button = root.getByRole('button', { name, exact: true });
  if (!(await button.isVisible()) && await page.locator('#mobileNav').isVisible()) {
    if (!(await page.locator('#view-more').isVisible())) await page.locator('#mobileMore').click();
    await page.locator('#view-more').getByRole('button', { name, exact: true }).click();
  } else await button.click();
}

async function reveal(page, selector) {
  const details = page.locator(selector);
  if (!(await details.evaluate((element) => element.open)))
    await details.locator(':scope > summary').click();
}

async function income(page) {
  const lang = await page.locator('html').getAttribute('lang');
  await nav(page, lang === 'ru' ? 'Настройки' : 'Einstellungen');
  await reveal(page, '#incomeSettings');
}

async function homeMode(page, mode) {
  const ru = await page.locator('html').getAttribute('lang') === 'ru';
  await nav(page, ru ? 'Настройки' : 'Einstellungen');
  await reveal(page, '#homeModes');
  await page.locator(`#dashSegments [data-mode="${mode}"]`).click();
  await nav(page, ru ? 'Главная' : 'Home');
}

async function payment(page, selector, undo = false) {
  if (await page.locator('#view-dashboard').isVisible())
    await page.locator('#openBudgetPayments').click();
  const button = page.locator(selector);
  await button.click();
  if (undo) await confirmAction(page);
  await expect(button).toHaveCount(0);
  const lang = await page.locator('html').getAttribute('lang');
  await nav(page, lang === 'ru' ? 'Главная' : 'Home');
}

async function confirmAction(page) {
  await page.locator('dialog[open] [data-explicit]').check();
  await page.locator('dialog[open] [data-confirm]').click();
}

const chf = (amount, digits = 0, locale = 'de-CH') =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  }).format(amount);

async function amount(page, selector, value) {
  if (selector === '#gross') await page.locator('#view-dashboard.active, #view-settings.active').waitFor();
  const fromHome = selector === '#gross' && await page.locator('#view-dashboard').isVisible();
  if (fromHome) await income(page);
  await page.locator(selector).fill(String(value));
  await page.locator(selector).blur();
  if (fromHome) {
    const lang = await page.locator('html').getAttribute('lang');
    await nav(page, lang === 'ru' ? 'Главная' : 'Home');
  }
}

async function createExpense(
  page,
  {
    value,
    date = '2026-07-01',
    type = 'regular',
    category = 'sys-food',
    note = '',
    count,
  },
) {
  if (!(await page.locator('#exAmount').isVisible())) await page.locator('#quickExpense').click();
  await page.locator('#exAmount').fill(String(value));
  await page.locator('#exCategory').selectOption(category);
  await page.locator('#exType').selectOption(type);
  await page.locator('#exDate').fill(date);
  await page.locator('#exNote').fill(note);
  await page.locator('#expenseForm button[type=submit]').click();
  await expect(page.locator('#exAmount')).toHaveValue('');
  await expect(page.locator('#expenseApp')).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(page.locator('[data-ex-del]')).toHaveCount(count);
}

async function savedState(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('swiss-budget-expenses');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const txn = db.transaction(['state', 'expenses', 'categories']);
          const record = txn.objectStore('state').get('app');
          const expenses = txn.objectStore('expenses').getAll();
          const categories = txn.objectStore('categories').getAll();
          txn.oncomplete = () => {
            db.close();
            resolve({
              state: record.result.state,
              expenses: expenses.result,
              categories: categories.result,
            });
          };
          txn.onabort = () => {
            db.close();
            reject(txn.error);
          };
        };
      }),
  );
}

module.exports = {
  confirmAction,
  finishSetup, reveal, income, homeMode, payment,
  FIXED_TIME,
  start,
  nav,
  chf,
  amount,
  createExpense,
  savedState,
};
