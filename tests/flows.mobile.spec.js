const { finishSetup, homeMode } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve } = require('node:path');
const { FIXED_TIME, chf } = require('./helpers');

const tapNav = async (page, name) => {
  const nav = page.locator('#mobileNav');
  const button = nav.getByRole('button', { name, exact: true });
  if (!(await button.isVisible())) {
    if (!(await page.locator('#view-more').isVisible())) await nav.locator('#mobileMore').tap();
    await page.locator('#view-more').getByRole('button', { name, exact: true }).tap();
  } else await button.tap();
};

async function fit(page, section) {
  await expect(page.locator('#view-' + section)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(1);
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('touch, forms, localized views, modals and charts fit the mobile viewport', async ({
  page,
}) => {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/');
  await fit(page, 'onboarding');
  await page.locator('#profileName').tap();
  await expect(page.locator('#profileName')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(' Mobile');
  await page.locator('#pRent').tap();
  await expect(page.locator('#pRent')).toHaveAttribute('inputmode', 'decimal');
  await finishSetup(page);

  await fit(page, 'dashboard');
  await expect(page.locator('#chart .col')).toHaveCount(3);
  await tapNav(page, 'Einstellungen');
  await page.locator('#incomeSettings > summary').tap();
  await page.locator('#gross').tap();
  await expect(page.locator('#gross')).toBeFocused();
  await expect(page.locator('#gross')).toHaveAttribute('inputmode', 'decimal');
  await page.locator('#gross').fill('5000.50');
  await page.locator('#payments').selectOption('13');
  await page.locator('#recalc').tap();
  await tapNav(page, 'Home');
  await expect(page.locator('#net')).toHaveText(/CHF\s+4['’]826\.73/);
  await expect(page.locator('#chart .col i').nth(0)).toHaveAttribute(
    'style',
    'height:100%',
  );
  await tapNav(page, 'Budget');
  await fit(page, 'budget');
  await page.locator('[data-budget-view="plan"]').tap();
  await page.locator('[data-edit-budget="food"]').tap();
  await page.locator('#budgetRowAmount').fill('200.35');
  await page.locator('#budgetRowForm [type=submit]').tap();
  await page.locator('#addCategory').tap();
  await page.locator('#budgetEntryName').fill('Fahrkosten Zusatz');
  await page.locator('#budgetEntrySave').tap();
  await expect(page.locator('[data-edit-budget="food"]')).toContainText(chf(200.35));
  await expect(
    page.locator('#budgetMobileRows button', { hasText: 'Fahrkosten Zusatz' }),
  ).toBeVisible();

  await tapNav(page, 'Einstellungen');
  await page.locator('#settingsCategories:not([open]) > summary').click();
  await page.locator('#settingsCategoryName').fill('Telefon Mobil');
  await page.locator('#settingsCategoryForm button').tap();
  await expect(page.locator('#settingsCategoryList')).toContainText('Telefon Mobil');
  await tapNav(page, 'Ausgaben');
  await fit(page, 'expenses');
  await page.locator('#quickExpense').tap();
  await page.locator('#exAmount').tap();
  await expect(page.locator('#exAmount')).toBeFocused();
  await expect(page.locator('#exAmount')).toHaveAttribute(
    'inputmode',
    'decimal',
  );
  await page.locator('#exAmount').fill('34.52');
  await expect(page.locator('#exDate')).toHaveValue('2026-07-01');
  await page
    .locator('#exCategory')
    .selectOption({ label: 'Fahrkosten Zusatz' });
  await page.locator('#exCategory').selectOption({ label: 'Telefon Mobil' });
  await expect(page.locator('#exAmount')).toHaveValue('34.52');
  await page.locator('#expenseForm button[type=submit]').tap();
  await expect(page.locator('#exTotal')).toHaveText(chf(34.52, 2));
  await page.locator('#exOpenFilters').tap();
  await page.locator('#exFilter').selectOption({ label: 'Lebensmittel' });
  await expect(page.locator('[data-ex-del]')).toHaveCount(0);
  await page.locator('#exFilter').selectOption('all');
  await page.locator('#exCloseFilters').tap();
  await expect(page.locator('[data-ex-del]')).toHaveCount(1);

  const scroller = page.locator('.expense-scroll');
  await scroller.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator('[data-ex-edit]').tap();
  await expect(page.locator('#exAmount')).toHaveValue('34.52');
  await page.locator('#exCancel').tap();
  await expect(page.locator('#exAmount')).toHaveValue('');
  await page.locator('[data-ex-del]').tap();
  await page.locator('dialog[open] [data-cancel]').click();
  await expect(page.locator('[data-ex-del]')).toHaveCount(1);

  await tapNav(page, 'Historie');
  await fit(page, 'history');
  for (let index = 1; index <= 12; index++) {
    await page
      .locator('#historyMonth')
      .fill('2025-' + String(index).padStart(2, '0'));
    await page.locator('#actualSaved').fill(String(index * 10 + 0.25));
    await page.locator('#saveHistory').tap();
  }
  await expect(page.locator('#historyChart .history-bar')).toHaveCount(12);
  await expect(page.locator('#historyTotal')).toHaveText(chf(783, 2));
  const chart = page.locator('#historyChart');
  await chart.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  expect(await chart.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  const bars = await chart
    .locator('.history-bar-fill')
    .evaluateAll((els) => els.map((el) => el.offsetHeight));
  expect(bars.at(-1)).toBeGreaterThan(bars[0]);

  await tapNav(page, 'Sparziele');
  await fit(page, 'goals');
  await page.locator('#goalContribution').fill('50.50');
  await page.locator('#addGoalContribution').tap();
  await expect(page.locator('#goalSoFar')).toHaveText(chf(350.5, 2));
  const eta = await page.locator('#goalEta').textContent();
  expect(eta).toContain('Monaten');

  await tapNav(page, 'Einstellungen');
  await fit(page, 'settings');
  await expect(page.locator('#profileSelect option:checked')).toHaveText(
    /Mobile/,
  );
  await expect(page.locator('#mobileNav > *')).toHaveCount(4);
  await expect(page.locator('#mobileNav')).toHaveAttribute('data-tab', '3');
  await page.locator('#theme').tap();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('#language').tap();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#deductionRows')).toContainText(
    'Расчётные удержания всего',
  );
  await tapNav(page, 'Расходы');
  await expect(page.locator('#exCategory option[value="sys-food"]')).toHaveText(
    'Продукты',
  );
  await tapNav(page, 'Главная');
  await expect(page.locator('#mobileNav [aria-current="page"]')).toHaveAccessibleName(
    'Главная',
  );
  expect(
    await page.locator('#mobileNav [aria-current="page"]').evaluate((el) => {
      const nav = el.parentElement.getBoundingClientRect();
      return (
        el.getBoundingClientRect().left >= nav.left - 1 &&
        el.getBoundingClientRect().right <= nav.right + 1
      );
    }),
  ).toBe(true);

  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page.locator('#homeActual').evaluate((el) => {
      const node = el.firstChild;
      const offset = node.textContent.indexOf('CHF');
      const range = document.createRange();
      range.setStart(node, offset);
      range.setEnd(node, offset + 3);
      return range.getClientRects().length;
    }),
  ).toBe(1);
  for (const [label, section] of [
    ['Главная', 'dashboard'],
    ['Бюджет', 'budget'],
    ['История', 'history'],
    ['Расходы', 'expenses'],
    ['Накопления', 'goals'],
    ['Настройки', 'settings'],
  ]) {
    await tapNav(page, label);
    await fit(page, section);
  }
});

async function updateServer() {
  let updated = false;
  const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
  };
  const root = resolve(__dirname, '..');
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    const name = path === '/app/' ? 'index.html' : path.slice('/app/'.length);
    const type = types[extname(name)];
    const filepath = resolve(root, name);
    if (
      !path.startsWith('/app/') ||
      !type ||
      !filepath.startsWith(root + '/')
    ) {
      response.writeHead(404).end();
      return;
    }
    try {
      let body = await readFile(filepath);
      if (updated && name === 'sw.js')
        body = body.toString().replace(/sbo-pwa-v\d+/, 'sbo-pwa-v-update-test');
      if (updated && name === 'index.html')
        body = body.toString().replace('</title>', ' updated</title>');
      response
        .writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
        .end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: 'http://localhost:' + server.address().port + '/app/',
    update() {
      updated = true;
    },
    close() {
      server.close();
    },
  };
}

test('PWA loads and saves offline, then upgrades its shell with profile data intact', async ({
  page,
  context,
  request,
  browserName,
}) => {
  const server = await updateServer();
  try {
    await page.clock.setFixedTime(FIXED_TIME);
    await page.goto(server.url);
    await finishSetup(page);
    await expect(page.locator('#chart .col')).toHaveCount(3);
    await page.waitForFunction(() =>
      Boolean(navigator.serviceWorker.controller),
    );
    const manifestResponse = await request.get(
      new URL('manifest.webmanifest', server.url).href,
    );
    expect(manifestResponse.ok()).toBe(true);
    const manifest = await manifestResponse.json();
    expect(manifest).toMatchObject({
      start_url: './',
      scope: './',
      display: 'standalone',
    });
    for (const icon of manifest.icons) {
      expect((await request.get(new URL(icon.src, server.url).href)).ok()).toBe(
        true,
      );
    }
    if (browserName === 'chromium') {
      const cdp = await context.newCDPSession(page);
      expect(
        (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors,
      ).toEqual([]);
      await cdp.detach();
    }

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#view-dashboard')).toBeVisible();
    await tapNav(page, 'Ausgaben');
    await page.locator('#quickExpense').tap();
    await page.locator('#exAmount').fill('42.75');
    await page.locator('#expenseForm button[type=submit]').tap();
    await expect(page.locator('#exTotal')).toHaveText(chf(42.75, 2));
    await page.reload();
    await tapNav(page, 'Ausgaben');
    await expect(page.locator('#exTotal')).toHaveText(chf(42.75, 2));

    await context.setOffline(false);
    server.update();
    await page.evaluate(async () => {
      window.previousWorker = navigator.serviceWorker.controller;
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    });
    await page.waitForFunction(
      () =>
        navigator.serviceWorker.controller !== window.previousWorker &&
        navigator.serviceWorker.controller?.state === 'activated',
    );
    await expect
      .poll(() => page.evaluate(() => caches.keys()))
      .toEqual(['sbo-pwa-v-update-test']);
    await page.reload();
    await expect(page).toHaveTitle(/updated/);
    await tapNav(page, 'Ausgaben');
    await expect(page.locator('#exTotal')).toHaveText(chf(42.75, 2));
    await context.setOffline(true);
    await page.reload();
    await expect(page).toHaveTitle(/updated/);
    await tapNav(page, 'Ausgaben');
    await expect(page.locator('#exTotal')).toHaveText(chf(42.75, 2));
  } finally {
    await context.setOffline(false);
    server.close();
  }
});

test('Module 1 filters, archive and recurring confirmation are usable offline on small screens', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/');
  await finishSetup(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.setViewportSize({ width: 320, height: 568 });
  await tapNav(page, 'Ausgaben');
  await fit(page, 'expenses');
  await page.locator('#quickExpense').tap();
  await page.locator('#exName').fill('Mobil Abo');
  await page.locator('#exAmount').fill('17.90');
  await page.locator('#exType').selectOption('recurring');
  await page.locator('#expenseForm [type=submit]').tap();
  await expect(page.locator('#exScheduled')).toHaveText(chf(17.9, 2));
  await expect(page.locator('#exTotal')).toHaveText(chf(0, 2));
  await tapNav(page, 'Home');
  await expect(page.locator('#spend')).not.toHaveText('—');
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).not.toHaveText('—');
  const before = await page.locator('#spend').innerText();

  await context.setOffline(true);
  await page.reload();
  await tapNav(page, 'Ausgaben');
  await page.locator('[data-confirm-payment]').tap();
  await expect(page.locator('#exPaid')).toHaveText(chf(17.9, 2));
  await expect(page.locator('#exExtra')).toHaveText(chf(0, 2));
  await expect(page.locator('#exTotal')).toHaveText(chf(17.9, 2));
  await tapNav(page, 'Home');
  await homeMode(page, 'actual');
  await expect(page.locator('#spend')).toHaveText(chf(17.9));
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).toHaveText(before);
  await tapNav(page, 'Ausgaben');
  await page.locator('#exSearch').fill('Mobil');
  await page.locator('#exOpenFilters').tap();
  await page.locator('#exFilterType').selectOption('recurring-payment');
  await expect(page.locator('#exFilteredCount')).toHaveText('1');
  await page.locator('#exCloseFilters').tap();
  await tapNav(page, 'Einstellungen');
  if (!(await page.locator('#settingsCategories').evaluate((el) => el.open))) await page.locator('#settingsCategories > summary').tap();
  await page.locator('[data-category-archive="sys-housing"]').tap();
  await tapNav(page, 'Ausgaben');
  await expect(
    page.locator('#exCategory option[value="sys-housing"]'),
  ).toHaveCount(0);
  await page.reload();
  await tapNav(page, 'Ausgaben');
  await expect(page.locator('#exPaid')).toHaveText(chf(17.9, 2));
  await expect(
    page.locator('#exCategory option[value="sys-housing"]'),
  ).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-07-31T22:15:00Z'));
  await page.reload();
  await tapNav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-06');
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    '—',
  );
  await page.locator('#historyMonth').fill('2026-07');
  await expect(
    page.locator('[data-month-total="plannedRecurring"]'),
  ).toHaveText(chf(17.9, 2));
  await expect(
    page.locator('[data-month-total="confirmedRecurring"]'),
  ).toHaveText(chf(17.9, 2));
  await expect(
    page.locator('[data-month-total="additionalExpenses"]'),
  ).toHaveText(chf(0, 2));
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(17.9, 2),
  );
  await page.locator('#historySnapshot summary').tap();
  await page.locator('#historySnapshotForm [name="net"]').fill('900');
  await page.locator('#historySnapshotForm [type="submit"]').tap();
  await expect(page.locator('[data-month-total="net"]')).toHaveText(
    chf(900, 2),
  );
  await fit(page, 'history');
});
