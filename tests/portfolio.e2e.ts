import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const firstLead = '59c8ed02-432e-4607-928b-000000000000';

async function login(page: Page) {
  const [admin] = JSON.parse(readFileSync(resolve(process.env.DEMO_CREDENTIAL_DIR ?? '.local', 'demo-credentials.json'), 'utf8')) as { email: string; password: string }[];
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
}

async function capture(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (!process.env.PORTFOLIO_SCREENSHOTS) return;
  if (await page.locator('.recharts-responsive-container').count()) await page.waitForTimeout(1700);
  await page.screenshot({
    path: resolve(process.env.PORTFOLIO_SCREENSHOTS, name + '.png'), animations: 'disabled', scale: 'css',
  });
}

async function open(page: Page, url: string, heading: string) {
  await page.goto(url);
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
}

test('verifies dark mobile layout and captures the mobile routes', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await login(page);
  await capture(page, 'mobile-dashboard');
  await open(page, '/leads', 'Leads');
  await page.getByRole('table').evaluate(table => table.scrollIntoView({ block: 'center' }));
  await capture(page, 'mobile-leads');
});

test('verifies portfolio screens, CSV round trip, pipeline drag, and automation', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile dark');
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/login', 'Sign in to SalesPilot AI');
  await capture(page, 'login');
  await login(page);
  await capture(page, 'overview-dashboard');
  await open(page, '/leads', 'Leads');
  await capture(page, 'leads-management');
  await page.getByLabel('Search').fill('Elowen Alderwick');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Elowen Alderwick', exact: true })).toBeVisible();
  const stage = page.getByRole('combobox', { name: 'Stage', exact: true });
  await stage.selectOption('won');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByText('No leads match your filters.')).toBeVisible();
  const csv = await page.request.get('/api/leads/export');
  expect(csv.ok()).toBe(true);
  expect(await csv.text()).toContain('buyer-1@evermere.example.test');
  const header = (await csv.text()).split('\r\n')[0];
  const fixture = {
    name: 'synthetic.csv', mimeType: 'text/csv',
    buffer: Buffer.from(header + '\r\nBelara,Portfoliofixture,portfolio-fixture@example.test,,Calewick,Referral,medium,1200,,,,true'),
  };
  await page.getByText('Import CSV', { exact: true }).click();
  await page.getByLabel('Lead CSV').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Upload CSV' }).click();
  await expect(page.getByText('Imported 1 leads. Skipped 0 duplicates.')).toBeVisible();
  await page.getByLabel('Lead CSV').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Upload CSV' }).click();
  await expect(page.getByText('Imported 0 leads. Skipped 1 duplicates.')).toBeVisible();
  await open(page, '/leads?q=Belara+Portfoliofixture', 'Leads');
  await page.getByRole('link', { name: 'Belara Portfoliofixture' }).click();
  await expect(page.getByRole('heading', { name: 'Belara Portfoliofixture' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete lead' }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page).toHaveURL(/\/leads$/);

  await open(page, '/leads/' + firstLead, 'Elowen Alderwick');
  await capture(page, 'lead-details');
  await page.getByRole('heading', { name: 'Lead scoring' }).evaluate(heading => heading.scrollIntoView({ block: 'start' }));
  await expect(page.getByText(/Simulated AI response/)).toBeVisible();
  await capture(page, 'ai-lead-scoring');
  await open(page, '/pipeline', 'Sales Pipeline');
  await capture(page, 'sales-pipeline');
  const card = page.getByRole('link', { name: 'Elowen Alderwick', exact: true }).locator('..');
  const target = page.getByRole('heading', { name: /^Contacted/ });
  await card.dragTo(target, { sourcePosition: { x: 158, y: 17 } });
  await expect(page.getByText('Lead moved.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(card.getByRole('combobox', { name: 'Move stage' })).toHaveValue('contacted');
  await card.getByRole('combobox', { name: 'Move stage' }).selectOption('new');
  await expect(card.getByRole('combobox', { name: 'Move stage' })).toHaveValue('new');

  await open(page, '/assistant?lead=' + firstLead, 'AI Assistant');
  await expect(page.getByText(/Simulated AI response/).first()).toBeVisible();
  await capture(page, 'ai-assistant');
  await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption('email');
  await page.getByLabel('Save as a draft').check();
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  await expect(page.getByText('Simulated AI response · Draft saved')).toBeVisible();
  await capture(page, 'email-draft');
  await page.getByLabel('Your question').fill('What are the next actions?');
  await page.getByRole('button', { name: 'Ask assistant' }).click();
  const chat = page.getByRole('heading', { name: 'Ask about this lead' });
  await expect(chat.locator('..').getByText('Simulated AI response', { exact: true })).toBeVisible();
  await chat.scrollIntoViewIfNeeded();
  await capture(page, 'ai-chat');

  await open(page, '/follow-ups', 'Follow-ups');
  await page.getByRole('button', { name: 'Run automation' }).click();
  await expect(page.getByText(/Created \d+ follow-ups and \d+ notifications\./)).toBeVisible();
  await page.getByRole('button', { name: 'Run automation' }).click();
  await expect(page.getByText('Created 0 follow-ups and 0 notifications.')).toBeVisible();
  await capture(page, 'follow-up-management');
  await open(page, '/analytics', 'Analytics');
  await capture(page, 'sales-analytics');
  await open(page, '/activity', 'Activity Log');
  await capture(page, 'activity-log');
  await open(page, '/settings', 'Settings');
  await capture(page, 'automation-rules');
  await page.getByRole('combobox', { name: 'Appearance' }).selectOption('dark');
  await capture(page, 'settings');
  await open(page, '/', 'Overview');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await capture(page, 'dark-mode-dashboard');
});
