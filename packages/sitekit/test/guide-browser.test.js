/* global window, document, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const styles = readFileSync(new URL('../guide.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let html;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/guide.jsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  html = `<!doctype html><html lang="en"><head><style>*{box-sizing:border-box}</style><style>${styles}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
});
after(async () => {
  await browser?.close();
});

async function open(width) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const voices = [];
  await context.route(`${ORIGIN}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith('/voice/'))
      return route.fulfill({ contentType: 'text/html', body: html });
    voices.push(pathname);
    return route.fulfill({ status: 404, body: '' });
  });
  const page = await context.newPage();
  await page.goto(`${ORIGIN}/`);
  return {
    page,
    voices,
    card: page.getByTestId('guide'),
    press: (name) => page.getByRole('button', { name }).click(),
  };
}

for (const width of [390, 1440]) {
  test(`a guide from offer to end at ${width}`, async () => {
    const { page, voices, card, press } = await open(width);
    await card.getByText('Too much to remember?').waitFor();
    assert.deepEqual(voices, [], 'nothing speaks before it is asked to');
    // On a phone the page matters more: the card never takes much of it.
    const slim = async (share, what) => {
      const { height } = await card.boundingBox();
      assert.ok(width > 1000 || height <= 800 * share, `${what} is ${Math.round(height)} high`);
    };
    await slim(0.28, 'the offer');
    const small = await card
      .getByRole('button')
      .evaluateAll((all) =>
        all
          .filter((b) => b.getClientRects().length > 0 && b.getBoundingClientRect().height < 44)
          .map((b) => b.textContent),
      );
    assert.deepEqual(small, []);
    await press('With sound');
    await card.getByText('See who waits').waitFor();
    // Points stand open where there is room and wait folded on a phone.
    assert.equal(await card.getByText('The oldest is on top').isVisible(), width > 1000);
    await slim(0.28, 'a step');
    if (width < 1000) {
      await press('More');
      await card.getByText('The oldest is on top').waitFor();
      await card.getByText('Open one.').waitFor();
      await press('Less');
    }
    assert.equal(await card.getByText('Open one.').isVisible(), width > 1000);
    // The part it is about is ringed and not underneath the card.
    const spot = page.locator('[data-guide="next"]');
    await spot.waitFor();
    assert.equal(await spot.evaluate((e) => getComputedStyle(e).outlineStyle), 'solid');
    await page.waitForTimeout(100);
    const [a, b] = [await spot.boundingBox(), await card.boundingBox()];
    assert.ok(width > 1000 || a.y + a.height <= b.y, 'the card covers the part it points at');
    await press('Next');
    await card.getByText('Answer them').waitFor();
    for (let i = 0; i < 50 && voices.length < 2; i++) await page.waitForTimeout(20);
    assert.deepEqual(voices, ['/voice/coach-1.m4a', '/voice/coach-2.m4a']);
    // Wander off, come back.
    await press('Other');
    await card.getByRole('button', { name: 'Back to the walkthrough' }).waitFor();
    await slim(0.17, 'the way back');
    await press('Back to the walkthrough');
    await page.locator('[data-guide="person"]').waitFor();
    await press('Done');
    await press('Done');
    assert.equal(await card.count(), 0);
    await page.reload();
    await page.locator('nav').waitFor();
    assert.equal(await card.count(), 0, 'closed stays closed');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
}

test('walking on without our button takes the guide along', async () => {
  const { card, press } = await open(390);
  await press('Without sound');
  await press('People');
  await card.getByText('Answer them').waitFor();
});
