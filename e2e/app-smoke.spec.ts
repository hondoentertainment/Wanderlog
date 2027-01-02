import { test, expect } from '@playwright/test';

test('opens for a guest, with no simulated features on show', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');

    await expect(page).toHaveTitle(/Wanderlog/);
    await expect(page.locator('#main-search-input')).toBeVisible();
    await expect(page.getByTestId('memories-count')).toHaveText('2 memories');
    await expect(page.getByText(/mesh|autopilot|creator hub|agency/i)).toHaveCount(0);

    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(page.getByRole('menuitem', { name: /sign in or join/i })).toBeVisible();
    expect(errors).toEqual([]);
});

test('says so when Jules is not available, instead of making up an answer', async ({ page }) => {
    await page.route('**/api/gemini', (route) => route.fulfill({ status: 502, json: { error: 'down' } }));
    await page.goto('/');
    await page.locator('#main-search-input').fill('?Plan a weekend in Lisbon');
    await page.locator('#main-search-input').press('Enter');

    await expect(page.getByRole('heading', { name: 'Ask Jules' })).toBeVisible();
    await expect(page.getByText('Plan a weekend in Lisbon')).toBeVisible();
    await expect(page.getByText(/not available|could not|trouble|try again/i).first()).toBeVisible();
});

test('nothing runs off the side of the screen', async ({ page, isMobile }) => {
    await page.goto('/');
    const nav = isMobile ? 'mobile-nav' : 'nav';
    for (const view of ['history', 'stats', 'bucketlist', 'squad', 'jules']) {
        await page.getByTestId(`${nav}-${view}`).click();
        await expect(page.locator('main')).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, view).toBeLessThanOrEqual(0);
    }
});
