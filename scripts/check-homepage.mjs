import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const base = process.env.HOMEPAGE_TEST_URL || 'http://localhost:3012';
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1234/chrome-win64/chrome.exe` });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await mkdir('artifacts/homepage', { recursive: true });
try {
  const response = await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
  assert.equal(response.status(), 200);
  assert.equal(await page.locator('h1').count(), 1);
  assert.match(await page.title(), /Industrial Engineering/);
  for (const id of ['capabilities', 'projects', 'about', 'testimonials', 'contact']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
  }
  await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/homepage/desktop.png', fullPage: true });
  await page.screenshot({ path: 'artifacts/homepage/desktop-hero.png' });
  await page.locator('summary').first().click();
  assert.equal(await page.locator('details').first().getAttribute('open'), '');
  assert.equal((await context.request.get(`${base}/company/daksina-company-profile.pdf`)).status(), 200);
  await page.getByLabel('Your name', { exact: true }).fill('Website Preview');
  await page.getByLabel('Company', { exact: true }).fill('Preview Company');
  await page.getByLabel('Work email', { exact: true }).fill('preview@example.com');
  await page.locator('#enquiry-service').selectOption('Fabrication workshop & structural works');
  await page.getByLabel('Project brief', { exact: true }).fill('Fabrication enquiry for a project in Salem. Please discuss scope and timeline.');
  await page.route('**/api/enquiries', route => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ reference: '18609b18-dbe2-49b5-8d44-a1a58f8e8049' }) }));
  await page.getByRole('button', { name: 'Send project enquiry' }).click();
  await page.getByRole('status').waitFor();
  assert.match(await page.getByRole('status').innerText(), /Your enquiry has been received/);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `Horizontal overflow at ${width}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await page.getByRole('navigation', { name: 'Mobile navigation', exact: true }).getByRole('link', { name: 'Our work', exact: true }).click();
  assert.equal(await page.locator('#mobile-home-nav').count(), 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/homepage/mobile.png', fullPage: true });
  await page.screenshot({ path: 'artifacts/homepage/mobile-hero.png' });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ publicHomepage: 200, allImagesLoaded: true, projectDetails: 'passed', brochureDownload: 200, enquirySubmissionWithMockApi: 'passed', responsiveWidths: [320, 390, 768, 1440], mobileNavigation: 'passed', browserErrors: errors }, null, 2));
} finally {
  await browser.close();
}
