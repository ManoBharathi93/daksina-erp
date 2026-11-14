import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { users, sessions, websiteEnquiries } from '../src/db/schema';

// Uses uniquely named temporary fixtures; removes only its own records.
const base = process.env.ENQUIRY_TEST_URL || 'http://127.0.0.1:3001';
const marker = randomUUID();
const email = `qa-${marker}@example.com`;
const userIds: string[] = [];
async function request(path: string, method = 'GET', body?: unknown, token?: string) {
  return fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Cookie: `daksina_session=${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
}
async function main() {
  const tokens: string[] = [];
  for (const role of ['owner_admin', 'supervisor']) {
    const [user] = await db.insert(users).values({ username: `qa-${role}-${marker}`, fullName: 'Temporary Enquiry QA', passwordHash: 'disabled-test-account', role, mustChangePassword: false }).returning({ id: users.id });
    userIds.push(user.id);
    const token = randomBytes(32).toString('hex'); tokens.push(token);
    await db.insert(sessions).values({ id: createHash('sha256').update(token).digest('hex'), userId: user.id, expiresAt: new Date(Date.now() + 600000) });
  }
  const payload = { submissionKey: randomUUID(), name: 'Temporary QA', company: 'QA fixture', email, service: 'Structural fabrication', message: 'Temporary test enquiry; automatically removed.' };
  const first = await request('/api/enquiries', 'POST', payload); assert.equal(first.status, 201);
  const { reference } = await first.json();
  const retry = await request('/api/enquiries', 'POST', payload); assert.equal((await retry.json()).reference, reference);
  assert.equal((await request('/api/enquiries', 'POST', { ...payload, message: 'Changed duplicate payload' })).status, 409);
  assert.equal((await request('/api/enquiries', 'POST', { ...payload, email: 'invalid' })).status, 400);
  assert.equal((await request('/api/admin/enquiries')).status, 401);
  assert.equal((await request('/api/admin/enquiries', 'GET', undefined, tokens[1])).status, 403);
  assert.equal((await request(`/api/admin/enquiries/${reference}`, 'PATCH', { status: 'won' }, tokens[1])).status, 403);
  const list = await request(`/api/admin/enquiries?search=${encodeURIComponent(email)}`, 'GET', undefined, tokens[0]);
  assert.equal((await list.json()).total, 1);
  assert.equal((await request(`/api/admin/enquiries/${reference}`, 'PATCH', { status: 'contacted', note: 'QA follow-up note' }, tokens[0])).status, 200);
  const detail = await (await request(`/api/admin/enquiries/${reference}`, 'GET', undefined, tokens[0])).json();
  assert.equal(detail.item.status, 'contacted'); assert.equal(detail.history[0].note, 'QA follow-up note');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1234/chrome-win64/chrome.exe` });
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: 'daksina_session', value: tokens[0], url: base, httpOnly: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    await page.goto(`${base}/admin/enquiries`);
    await page.getByRole('heading', { name: 'Website Enquiries' }).waitFor();
    await page.getByPlaceholder('Name, company or email').fill(email);
    await page.getByRole('button', { name: /QA fixture/ }).click();
    await page.getByLabel(/Follow-up status/).selectOption('quoted');
    await page.getByLabel('Internal note', { exact: true }).fill('Browser QA quote follow-up');
    await page.getByRole('button', { name: 'Save follow-up' }).click();
    await page.getByText('Follow-up saved.', { exact: true }).waitFor();
    await page.getByText('Browser QA quote follow-up', { exact: true }).waitFor();
    console.log('PASS: administrator browser inbox, search, detail, status update, note and history.');
  } finally { await browser.close(); }
  for (let i = 0; i < 4; i++) assert.equal((await request('/api/enquiries', 'POST', { ...payload, submissionKey: randomUUID() })).status, 201);
  assert.equal((await request('/api/enquiries', 'POST', { ...payload, submissionKey: randomUUID() })).status, 429);
  console.log('PASS: saved enquiry, idempotency, validation, anonymous/role protection, search, status, notes/history, rate limit.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await db.delete(websiteEnquiries).where(eq(websiteEnquiries.email, email));
  if (userIds.length) await db.delete(users).where(inArray(users.id, userIds));
  await pool.end();
});
