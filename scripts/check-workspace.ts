import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { inArray } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { users, sessions } from '../src/db/schema';

const base = process.env.WORKSPACE_TEST_URL || 'http://localhost:3012';
const ids: string[] = [];
async function tokenFor(role: string) {
  const [user] = await db.insert(users).values({ username: `workspace-qa-${randomUUID()}`, fullName: 'Workspace QA', passwordHash: 'disabled-test-account', role, mustChangePassword: false }).returning({ id: users.id });
  ids.push(user.id);
  const token = randomBytes(32).toString('hex');
  await db.insert(sessions).values({ id: createHash('sha256').update(token).digest('hex'), userId: user.id, expiresAt: new Date(Date.now() + 600000) });
  return token;
}
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1234/chrome-win64/chrome.exe` });
  try {
    await mkdir('artifacts/workspace', { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'daksina_session', value: await tokenFor('owner_admin'), url: base, httpOnly: true }]);
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/dashboard');
    await page.getByRole('heading', { name: 'Project snapshot' }).waitFor();
    const response = await context.request.get(base + '/api/dashboard');
    assert.equal(response.status(), 200);
    const data = await response.json();
    assert.equal(typeof data.operations.checkedIn, 'number');
    assert.match(data.operations.date, /^\d{4}-\d{2}-\d{2}$/);
    await page.screenshot({ path: 'artifacts/workspace/dashboard.png', fullPage: true });
    await page.getByRole('button', { name: 'Financial details', exact: true }).click();
    await page.getByRole('heading', { name: 'Forecast at project completion' }).waitFor();
    await page.getByLabel('Search projects').fill('no-match-workspace-qa');
    await page.getByText('No projects match these filters.').waitFor();
    for (const [path, heading] of [['employees', 'Employees'], ['projects', 'Projects'], ['payroll', 'Payroll & advances'], ['attendance', 'Mark attendance'], ['guide', 'How to use Daksina TechnoFab Portal']]) {
      await page.goto(base + '/' + path);
      await page.getByRole('heading', { name: heading, exact: true }).waitFor();
      await page.waitForTimeout(800);
      assert.equal(await page.locator('.workspace-nav a[aria-current="page"]').count(), 1);
      await page.screenshot({ path: `artifacts/workspace/${path}.png`, fullPage: true });
      if (path === 'payroll') {
        assert.equal(await page.getByRole('button', { name: 'Record Advance', exact: true }).count(), 0);
        await page.getByRole('button', { name: 'Employee advances', exact: true }).click();
        await page.getByLabel('Advance employee').waitFor();
      }
    }
    await page.goto(base + '/attendance/review');
    await page.getByRole('heading', { name: 'Attendance review', exact: true }).waitFor();
    assert.equal(await page.locator('.workspace-nav a[aria-current="page"]').count(), 1);
    await page.getByLabel('Find a page').fill('enquiries');
    assert.equal(await page.locator('.workspace-nav a').count(), 1);
    await page.getByLabel('Find a page').fill('');
    for (const path of ['dashboard', 'employees', 'projects', 'payroll', 'attendance']) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base + '/' + path);
      await page.getByRole('button', { name: 'Open navigation', exact: true }).waitFor();
      await page.waitForTimeout(500);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) console.log(await page.locator('body *').evaluateAll(elements => elements.filter(el => el.getBoundingClientRect().right > innerWidth && getComputedStyle(el).position !== 'fixed').slice(0, 12).map(el => ({tag:el.tagName,cls:el.className,width:el.getBoundingClientRect().width}))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Overflow: ${path}`);
      await page.screenshot({ path: `artifacts/workspace/${path}-mobile.png`, fullPage: true });
    }
    await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
    await page.getByRole('dialog', { name: 'Navigation' }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog', { name: 'Navigation' }).count(), 0);
    const customer = await browser.newContext();
    await customer.addCookies([{ name: 'daksina_session', value: await tokenFor('customer_client'), url: base, httpOnly: true }]);
    assert.equal((await customer.request.get(base + '/api/dashboard')).status(), 403);
    const clientPage = await customer.newPage();
    await clientPage.goto(base + '/projects');
    await clientPage.getByRole('heading', { name: 'Your projects', exact: true }).waitFor();
    assert.equal(await clientPage.getByRole('button', { name: 'Add project' }).count(), 0);
    assert.equal(await clientPage.locator('.workspace-nav a[href="/admin/users"]').count(), 0);
    for (const [role, count] of [['owner_admin', 13], ['hr_manager', 6], ['payroll_manager', 4], ['project_manager', 4], ['supervisor', 4], ['accountant', 2], ['employee', 3], ['customer_client', 2]] as const) {
      const roleContext = await browser.newContext();
      await roleContext.addCookies([{ name: 'daksina_session', value: await tokenFor(role), url: base, httpOnly: true }]);
      const guidePage = await roleContext.newPage();
      await guidePage.goto(base + '/guide');
      await guidePage.getByRole('heading', { name: 'How to use Daksina TechnoFab Portal', exact: true }).waitFor();
      assert.equal(await guidePage.locator('main section.workspace-panel').count(), count, role);
      assert.equal(await guidePage.getByRole('heading', { name: 'Follow your project progress', exact: true }).count(), role === 'owner_admin' || role === 'customer_client' ? 1 : 0);
      await roleContext.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: dashboard API, financial tab, project search, main pages, single active navigation, navigation search, payroll tabs, mobile layouts/menu and customer access boundaries.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (ids.length) await db.delete(users).where(inArray(users.id, ids)); await pool.end(); });
