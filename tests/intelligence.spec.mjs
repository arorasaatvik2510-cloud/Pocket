import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

async function openApp(page) {
  await page.goto('http://127.0.0.1:4173/');
  const skip = page.getByRole('button', { name: 'Skip', exact: true });
  if (await skip.isVisible()) {
    await skip.click().catch(() => {});
  }
  await expect(page.locator('#learningProgressText')).toBeVisible();
}

test('learning checks persist and reset separately from ledger', async ({ page }) => {
  await openApp(page);
  const module = page.locator('#learn-money');
  await module.locator('summary').click();
  await module.locator('input[value="1"]').check();
  await module.getByRole('button', { name: 'Check understanding' }).click();
  await expect(module.locator('[data-feedback]')).toContainText('Not quite');
  await expect(page.locator('#learningProgress')).toHaveAttribute('value', '0');
  await module.locator('input[value="0"]').check();
  await module.getByRole('button', { name: 'Check understanding' }).click();
  await expect(page.locator('#learningProgressText')).toContainText('1 of 6');
  await page.reload();
  await expect(page.locator('#learningProgressText')).toContainText('1 of 6');
  const ledgerBefore = await page.evaluate(() => localStorage.getItem('pocketwise.transactions.v1'));
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#learningReset').click();
  await expect(page.locator('#learningProgressText')).toContainText('0 of 6');
  expect(await page.evaluate(() => localStorage.getItem('pocketwise.transactions.v1'))).toBe(ledgerBefore);
});

test('savings and compound interest arithmetic', async ({ page }) => {
  await openApp(page);
  await page.locator('#intGoal').fill('1200');
  await page.locator('#intMonthly').fill('300');
  await page.locator('#intSavings').getByRole('button', { name: 'Calculate months' }).click();
  await expect(page.locator('#intSavingsResult')).toContainText('4 months');
  await page.locator('#intMonthly').fill('0');
  await page.locator('#intSavings').getByRole('button', { name: 'Calculate months' }).click();
  expect(await page.locator('#intMonthly').evaluate(el => el.validity.valid)).toBe(false);
  await page.locator('#intPrincipal').fill('1000');
  await page.locator('#intRate').fill('5');
  await page.locator('#intYears').fill('2');
  await page.locator('#intCompound').getByRole('button', { name: 'Calculate example' }).click();
  await expect(page.locator('#intCompoundResult')).toContainText('1,102.50');
});

test('quiz scores and accessible section navigation', async ({ page }) => {
  await openApp(page);
  await page.locator('#intQuiz input[name="intQ1"][value="a"]').check();
  await page.locator('#intQuiz input[name="intQ2"][value="b"]').check();
  await page.locator('#intQuiz input[name="intQ3"][value="c"]').check();
  await page.locator('#intQuiz').getByRole('button', { name: 'Check answers' }).click();
  await expect(page.locator('#intQuizResult')).toContainText('3/3 correct');
  await page.locator('#intQuiz').getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#intQuizResult')).toBeEmpty();
  const nav = page.getByRole('navigation', { name: 'Intelligence learning sections' });
  for (const href of await nav.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')))) {
    expect(await page.locator(href).count()).toBe(1);
  }
  expect(await page.locator('#intelligence').evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
});
