import { test, expect } from '@playwright/test';

test('a guest can plan a squad trip and split its costs', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByTestId(isMobile ? 'mobile-nav-squad' : 'nav-squad').click();
  await expect(page.getByTestId('squad-hub')).toBeVisible();

  await page.getByRole('button', { name: 'Start a squad' }).first().click();
  await page.getByPlaceholder(/trip name|name/i).first().fill('Lisbon with friends');
  await page.getByPlaceholder(/destination|where/i).first().fill('Lisbon');
  await page.getByRole('button', { name: 'Create squad' }).click();
  await page.getByText('Lisbon with friends').first().click();

  await page.getByLabel('Add a person').fill('Ana');
  await page.getByLabel('Add a person').press('Enter');
  await page.getByLabel('Add a person').fill('Ben');
  await page.getByLabel('Add a person').press('Enter');
  await page.getByLabel('Add an activity').fill('Tram 28');
  await page.getByLabel('Add an activity').press('Enter');
  await expect(page.getByText('Tram 28')).toBeVisible();

  await page.getByRole('button', { name: 'Costs' }).click();
  await page.getByLabel('What was it for?').fill('Dinner');
  await page.getByLabel('Amount').fill('60');
  await page.getByLabel('Who paid?').selectOption('Ana');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Dinner')).toBeVisible();
  await expect(page.getByText(/Ben/).filter({ hasText: /Ana/ }).first()).toBeVisible();
});
