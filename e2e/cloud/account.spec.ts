import { test, expect, type Browser, type Page } from '@playwright/test';

const card = (page: Page, name: string) => page.getByTestId('place-card').filter({ hasText: name });

async function logPlace(page: Page, name: string) {
  await page.locator('#main-search-input').fill(`go ${name}`);
  await page.locator('#main-search-input').press('Enter');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await expect(card(page, name)).toBeVisible();
}

async function openSignIn(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign in or join' }).click();
}

async function signUp(page: Page, email: string) {
  await openSignIn(page);
  await page.getByRole('button', { name: /create an account|sign up/i }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-long-password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create an account' })).toHaveCount(0);
}

async function freshPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://nominatim.openstreetmap.org/**', (route) => route.fulfill({ json: [] }));
  await page.goto('/');
  return page;
}

const uniqueEmail = (who: string) => `${who}-${Date.now()}@example.test`;

test('places follow the account to another device, including those logged before joining', async ({ browser }) => {
  const email = uniqueEmail('ana');
  const phone = await freshPage(browser);
  await logPlace(phone, 'Japan');
  await signUp(phone, email);
  await expect(phone.getByText('1 place added to your account')).toBeVisible();
  // No end date, no companions, no photos: this save used to be rejected.
  await logPlace(phone, 'Peru');
  await phone.waitForTimeout(2500);

  const laptop = await freshPage(browser);
  await openSignIn(laptop);
  await laptop.getByLabel('Email').fill(email);
  await laptop.getByLabel('Password').fill('a-long-password');
  await laptop.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(card(laptop, 'Japan')).toBeVisible();
  await expect(card(laptop, 'Peru')).toBeVisible();
});

test('a squad can be shared by code and seen by both people', async ({ browser }) => {
  const ana = await freshPage(browser);
  await signUp(ana, uniqueEmail('ana'));
  await ana.getByTestId('nav-squad').click();
  await ana.getByRole('button', { name: 'Start a squad' }).first().click();
  await ana.getByPlaceholder(/trip name|name/i).first().fill('Kyoto in spring');
  await ana.getByPlaceholder(/destination|where/i).first().fill('Kyoto');
  await ana.getByRole('button', { name: 'Create squad' }).click();
  await ana.getByText('Kyoto in spring').first().click();
  const code = await ana.getByTestId('squad-code').innerText();
  await ana.waitForTimeout(1500);

  const ben = await freshPage(browser);
  await signUp(ben, uniqueEmail('ben'));
  await ben.getByTestId('nav-squad').click();
  await ben.getByRole('button', { name: 'Join squad' }).click();
  await ben.getByPlaceholder('Paste squad code here...').fill(code);
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ben.getByText('You joined Kyoto in spring')).toBeVisible();

  // What Ana does next reaches Ben, and the chat works both ways.
  await ben.getByText('Kyoto in spring').first().click();
  await ben.getByRole('button', { name: 'Chat' }).click();
  await ben.getByPlaceholder(/message/i).fill('Which week?');
  await ben.getByPlaceholder(/message/i).press('Enter');
  await ana.getByRole('button', { name: 'Chat' }).click();
  await expect(ana.getByText('Which week?')).toBeVisible();
});

test('a trip shared by link opens for someone without an account', async ({ browser }) => {
  const ana = await freshPage(browser);
  await signUp(ana, uniqueEmail('ana'));
  await logPlace(ana, 'Norway');
  await card(ana, 'Norway').getByRole('button', { name: 'Open' }).click();
  await ana.getByRole('button', { name: 'Share', exact: true }).click();
  await ana.getByRole('button', { name: /create.*link/i }).click();
  const link = await ana.getByTestId('share-link').inputValue();

  const guest = await freshPage(browser);
  await guest.goto(link);
  await expect(guest.getByText('Norway').first()).toBeVisible();
});
