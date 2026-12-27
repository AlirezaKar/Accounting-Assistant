const { chromium, devices } = require('playwright');
const fs = require('node:fs/promises');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({
    ...devices['iPhone 13'],
    defaultBrowserType: 'chromium',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'en-US',
    recordVideo: { dir: 'recordings', size: { width: 390, height: 844 } },
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto('https://accounting-assistant-ios-webapp.vercel.app/');
    await page.locator('#btnTutorialSkip').click();
    await page.locator('#btnLangToggle').click();
    const home = page.locator('[data-tab="dashboard"]');
    const ledger = page.locator('[data-tab="transactions"]');
    const title = page.locator('#fTitle');
    const amount = page.locator('#fAmount');
    const pause = (ms = 1700) => page.waitForTimeout(ms);

    await fs.mkdir('preview', { recursive: true });
    await pause(2500);
    for (const [kind, name, value] of [
      ['Income', 'Sample freelance payment', '7500000'],
      ['Expense', 'Groceries', '820000'],
      ['Expense', 'Electricity bill', '455000'],
    ]) {
      await home.click();
      await page.locator('#btnQuick' + kind).click();
      await pause(850);
      await title.fill(name);
      await amount.fill(value);
      if (name === 'Electricity bill') {
        await page.locator('#fCategory').selectOption('housing_bills');
      }
      await pause(2200);
      if (name === 'Electricity bill') {
        await amount.scrollIntoViewIfNeeded();
        await page.screenshot({ path: 'preview/expense-entry.png', animations: 'disabled' });
      }
      await page.locator('#btnSubmitTx').click();
      await title.waitFor({ state: 'hidden' });
      await pause();
    }

    await ledger.click();
    await page.locator('#txListContainer').getByText('Groceries', { exact: true }).waitFor();
    await page.locator('#txListContainer').getByText('Electricity bill', { exact: true }).waitFor();
    await page.locator('#txListContainer').scrollIntoViewIfNeeded();
    await pause(2100);
    await page.screenshot({ path: 'preview/transactions.png', animations: 'disabled' });
    await pause(4500);
    await home.click();
    await page.locator('#btnOpenWeeklyOverview').waitFor();
    await pause(2000);
    await page.screenshot({ path: 'preview/dashboard.png', animations: 'disabled' });
    await page.locator('#btnOpenWeeklyOverview').click();
    await page.locator('.week-hero').waitFor();
    await pause(4500);
    await context.close();
    await page.video().saveAs('recordings/walkthrough.webm');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
