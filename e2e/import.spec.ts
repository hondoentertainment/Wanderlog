import { test, expect } from '@playwright/test';

test('photos become trips, without anything leaving the device', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add from photos' }).click();
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || /nominatim|geocod/.test(r.url())) sent.push(r.url());
  });
  await page.getByTestId('travel-files').setInputFiles(
    ['lisbon-1', 'lisbon-2', 'sydney', 'no-place'].map((n) => `test/fixtures/${n}.jpg`),
  );
  await expect(page.getByRole('heading', { name: '2 stays found' })).toBeVisible();
  await expect(page.getByText('4 photos read, 1 without a place or date')).toBeVisible();
  await expect(page.getByText('May 3, 2025 to May 5, 2025')).toBeVisible();
  await page.getByRole('checkbox', { name: /Sydney/ }).uncheck();
  await page.getByRole('button', { name: 'Add 1 stay' }).click();

  const cards = page.getByTestId('place-card');
  await expect(cards.filter({ hasText: 'Lisbon' })).toContainText('Not rated');
  await expect(cards.filter({ hasText: 'Portugal' })).toBeVisible();
  await expect(cards.filter({ hasText: 'Sydney' })).toHaveCount(0);
  expect(sent).toEqual([]);

  await page.getByRole('button', { name: 'Add from photos' }).click();
  await page.getByTestId('travel-files').setInputFiles('test/fixtures/lisbon-1.jpg');
  await expect(page.getByText('1 stay already in your journal')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
