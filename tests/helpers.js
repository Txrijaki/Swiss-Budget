const { expect } = require('@playwright/test');

const FIXED_TIME = new Date('2026-06-30T22:15:00Z');

async function start(page) {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/');
  await page.locator('#continue').click();
  await expect(page.locator('#recommendation b').first()).toContainText('CHF');
}

const nav = (page, name) =>
  page.locator('#nav').getByRole('button', { name, exact: true }).click();

const chf = (amount, digits = 0, locale = 'de-CH') =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  }).format(amount);

async function amount(page, selector, value) {
  await page.locator(selector).fill(String(value));
  await page.locator(selector).blur();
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
  FIXED_TIME,
  start,
  nav,
  chf,
  amount,
  createExpense,
  savedState,
};
