import { test, expect, type Page } from '@playwright/test';

const card = (page: Page, name: string) => page.getByTestId('place-card').filter({ hasText: name });

async function logPlace(page: Page, name: string) {
  await page.locator('#main-search-input').fill(`go ${name}`);
  await page.locator('#main-search-input').press('Enter');
  await expect(page.getByLabel('Place', { exact: true })).toHaveValue(name);
}

test.beforeEach(async ({ page }) => {
  // City lookups go to OpenStreetMap; the tests must not.
  await page.route('https://nominatim.openstreetmap.org/**', (route) =>
    route.fulfill({ json: [{ lat: '38.72', lon: '-9.14' }] }),
  );
  await page.goto('/');
});

test('a guest can log a place, and it is still there after a reload', async ({ page }) => {
  await logPlace(page, 'Lisbon');
  await page.getByLabel('Notes').fill('Rode the number 28 tram');
  await page.getByLabel('Highs').fill('Pastel de nata');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await expect(card(page, 'Lisbon')).toBeVisible();

  await page.reload();
  await card(page, 'Lisbon').getByRole('button', { name: 'Open' }).click();
  await expect(page.getByText('Rode the number 28 tram')).toBeVisible();
  await expect(page.getByText('Pastel de nata')).toBeVisible();
});

test('a place can be edited, deleted and brought back', async ({ page }) => {
  await logPlace(page, 'Lisbon');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await card(page, 'Lisbon').getByRole('button', { name: 'Open' }).click();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Place', { exact: true }).fill('Porto');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Porto' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('memories-count')).toHaveText('2 memories');
  await expect(card(page, 'Porto')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card(page, 'Porto')).toBeVisible();
});

test('the end date cannot come before the start date', async ({ page }) => {
  await logPlace(page, 'Lisbon');
  await page.getByLabel('First day').fill('2024-05-10');
  await page.getByLabel('Last day (optional)').fill('2024-05-01');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await expect(page.getByRole('heading', { name: 'Log a place' })).toBeVisible();
});

test('places without a position can be found and put on the map', async ({ page }) => {
  await page.getByRole('button', { name: 'Open map' }).click();
  const map = page.getByRole('dialog', { name: /^Map/ });
  await expect(map.getByText('2 places are not on the map yet.')).toBeVisible();
  await map.getByRole('button', { name: 'Find them' }).click();
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(2);
  await page.getByRole('button', { name: 'Close map' }).click();
  await expect(map).toHaveCount(0);
});

test('search narrows the list and says how many match', async ({ page }) => {
  await page.getByLabel('Filter your places').fill('zzzz');
  await expect(page.getByText('Nothing here matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByTestId('place-card')).toHaveCount(2);
});

test('a backup file can be downloaded and restored', async ({ page }) => {
  await logPlace(page, 'Lisbon');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profile and settings' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const file = await (await download).path();

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(card(page, 'Lisbon')).toHaveCount(0);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profile and settings' }).click();
  await page.getByLabel('Backup file').setInputFiles(file);
  await expect(page.getByText('1 place restored')).toBeVisible();
});
