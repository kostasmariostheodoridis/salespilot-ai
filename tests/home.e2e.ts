import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

function account(index: number) {
  const directory = process.env.DEMO_CREDENTIAL_DIR ?? '.local';
  return (JSON.parse(readFileSync(resolve(directory, 'demo-credentials.json'), 'utf8')) as
    { email: string; password: string }[])[index];
}

async function signIn(page: Page, index: number) {
  const { email, password } = account(index);
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
}

test('protects the CRM and renders a responsive English login', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to SalesPilot AI' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await signIn(page, 0);
  const session = (await page.context().cookies()).find(cookie => cookie.name === 'salespilot-session');
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.context().addCookies([session!]);
  await page.goto('/leads');
  await expect(page).toHaveURL(/\/login$/);
});

test('scopes representative access, saves lead and notes, moves stage, runs simulated AI, completes tasks, and deletes lead', async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile dark', 'Desktop covers the end-to-end CRM workflow.');
  const unique = randomUUID().slice(0, 8);
  const name = `Test ${unique}`;
  await signIn(page, 1);
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Leads', exact: true }).click();
  await page.getByText('Add lead', { exact: true }).click();
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Last name').fill(unique);
  await page.getByLabel('Email').fill(`e2e-${unique}@example.test`);
  await page.getByLabel('Lead source').fill('E2E');
  await page.getByLabel('Permission to contact').check();
  await page.getByRole('button', { name: 'Create lead', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const url = page.url();

  const another = await browser.newContext({ baseURL: new URL(url).origin });
  try {
    const outsider = await another.newPage();
    await signIn(outsider, 2);
    await outsider.goto(url);
    await expect(outsider.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
    const response = await outsider.request.get('/api/leads/export');
    expect(await response.text()).not.toContain(`e2e-${unique}@example.test`);
    await outsider.goto('/assistant?lead=' + new URL(url).pathname.split('/').at(-1));
    await expect(outsider.getByRole('heading', { name: 'AI Assistant' })).toBeVisible();
    await expect(outsider.getByRole('button', { name: 'Generate', exact: true })).toHaveCount(0);
  } finally {
    await another.close();
  }

  await page.getByLabel('Company').fill('Synthetic Sales Studio');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Synthetic Sales Studio · New')).toBeVisible();
  await page.getByLabel('Add a note').fill('Confirm renewal timing.');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('paragraph').filter({ hasText: /^Confirm renewal timing\.$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Analyze lead' }).click();
  await expect(page.getByText(/Simulated AI response/)).toBeVisible();

  await page.getByRole('link', { name: 'Sales Pipeline' }).click();
  const card = page.getByRole('link', { name, exact: true }).locator('..');
  await card.getByLabel('Move stage').selectOption('qualified');
  await expect(page.getByText('Lead moved.', { exact: true })).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Synthetic Sales Studio · Qualified')).toBeVisible();

  await page.goto('/assistant?lead=' + new URL(url).pathname.split('/').at(-1));
  await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption('email');
  await page.getByLabel('Save as a draft').check();
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  await expect(page.getByText('Simulated AI response · Draft saved')).toBeVisible();
  await page.getByLabel('Your question').fill('What are the next actions?');
  await page.getByRole('button', { name: 'Ask assistant' }).click();
  const chat = page.getByRole('heading', { name: 'Ask about this lead' }).locator('..');
  await expect(chat.getByRole('paragraph').filter({ hasText: /^What are the next actions\?$/ })).toBeVisible();
  await expect(chat.getByText('Confirm renewal timing and identify the purchasing decision-maker.', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Follow-ups', exact: true }).click();
  await page.getByRole('combobox', { name: 'Lead', exact: true }).selectOption({ label: name });
  await page.getByLabel('Task title').fill(`Check renewal ${unique}`);
  await page.getByLabel('Due date (UTC)').fill('2026-12-31');
  await page.getByRole('button', { name: 'Create follow-up' }).click();
  const task = page.locator('article').filter({ has: page.getByRole('heading', { name: `Check renewal ${unique}` }) });
  await task.getByRole('button', { name: 'Complete' }).click();
  await expect(task.getByText(/Completed .* UTC/)).toBeVisible();
  await page.goto(url);
  await page.getByRole('button', { name: 'Delete lead' }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
});

test('administrator can assign a lead and a representative can see only the new assignment', async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile dark', 'Desktop covers assignment changes.');
  const id = '59c8ed02-432e-4607-928b-000000000000';
  await signIn(page, 0);
  await page.goto('/leads/' + id);
  const owner = page.getByLabel('Assigned representative');
  await expect(owner.locator('option:checked')).toHaveText('Mira Solmere');
  await owner.selectOption({ label: 'Rowan Caelwick' });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(owner.locator('option:checked')).toHaveText('Rowan Caelwick');
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    const rep = await context.newPage();
    await signIn(rep, 2);
    await rep.goto('/leads/' + id);
    await expect(rep.getByRole('heading', { name: 'Elowen Alderwick' })).toBeVisible();
    await expect(rep.getByLabel('Assigned representative')).toHaveCount(0);
  } finally {
    await context.close();
    await owner.selectOption({ label: 'Mira Solmere' });
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(owner.locator('option:checked')).toHaveText('Mira Solmere');
  }
});
