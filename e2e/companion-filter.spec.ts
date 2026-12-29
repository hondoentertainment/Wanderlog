import { test, expect } from '@playwright/test';

test('filters memories by who came along', async ({ page }) => {
  await page.goto('/');
  const count = page.getByTestId('memories-count');
  await expect(count).toHaveText('2 memories');

  await page.getByTestId('companion-filter-family').click();
  await expect(count).toHaveText('1 memory (family), 2 total');

  await page.getByTestId('companion-filter-solo').click();
  await expect(count).toContainText('1 memory (solo)');

  await page.getByTestId('companion-filter-solo').click();
  await expect(count).toHaveText('2 memories');
});
