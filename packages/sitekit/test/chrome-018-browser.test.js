/* global window, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.18: a tapped tab answers at once. The page is test/fixtures/chrome-018.jsx:
// a tab bar whose links stay in the page, as a client router's do, so the
// test says when the next page has arrived (heidi's five buttons took 0.3 to
// 1.7 s to answer on 2026-12-29, and showed nothing meanwhile).

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-018.jsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  code = bundle.outputFiles[0].text;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
});
after(async () => {
  await browser?.close();
});

const html =
  '<!doctype html><html lang="en"><head>' +
  `<style>body { margin: 0 } * { box-sizing: border-box }</style><style>${styles}</style>` +
  '</head><body><main style="height: 1200px">Page</main><div id="root"></div>' +
  '<script src="/app.js"></script></body></html>';

/** The bar on a phone, on `currentPath`, in one of its two styles. */
async function open(currentPath, currentStyle) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await context.route(`${ORIGIN}/**`, (route) =>
    route.request().url().endsWith('/app.js')
      ? route.fulfill({ contentType: 'text/javascript', body: code })
      : route.fulfill({ contentType: 'text/html', body: html }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  /** The page for `path` has arrived, its tabs under `under` if given. */
  page.show = async (path = currentPath, under = '') => {
    await page.evaluate(([p, s, u]) => window.show(p, s, u), [path, currentStyle ?? null, under]);
    await page.locator('.sk-tabbar').waitFor({ state: 'attached' });
    await page.waitForTimeout(60);
  };
  await page.goto(`${ORIGIN}/${currentPath}`);
  await page.show();
  page.done = async () => {
    assert.deepEqual(errors, []);
    await context.close();
  };
  return page;
}

const tab = (page, name) => page.locator('.sk-tab', { hasText: name });
const labels = (page, selector) => page.locator(`${selector} .sk-tab-label`).allInnerTexts();
const marks = (page) => page.locator('[data-sk-pressed], [data-sk-pressing]').count();
const colour = (page, name) => tab(page, name).evaluate((el) => getComputedStyle(el).color);
/** Is the short rule above a tab's icon drawn? */
const ruled = (page, name) =>
  tab(page, name).evaluate((el) => {
    const rule = getComputedStyle(el, '::before');
    return rule.content !== 'none' && rule.display !== 'none';
  });
const scale = (page, name) =>
  tab(page, name)
    .locator('.sk-tab-icon')
    .evaluate((el) => getComputedStyle(el).transform);

test('a tapped tab is drawn as the current one until its page arrives', async () => {
  const page = await open('dashboard');
  const lit = await colour(page, 'Home');
  const quiet = await colour(page, 'Cat');
  assert.notEqual(lit, quiet);
  assert.equal(await marks(page), 0);

  await tab(page, 'Cat').click();
  assert.deepEqual(await labels(page, '.sk-tab[data-sk-pressed]'), ['Cat']);
  assert.equal(await page.locator('.sk-tabbar[data-sk-pressing]').count(), 1);
  assert.equal(await colour(page, 'Cat'), lit, 'the pressed tab reads as the current one');
  assert.equal(await colour(page, 'Home'), quiet, 'and the one being left as any other');
  assert.equal(await ruled(page, 'Cat'), true, 'the rule is above the pressed tab');
  assert.equal(await ruled(page, 'Home'), false);
  // Where the reader IS has not changed: only the drawing has.
  assert.deepEqual(await labels(page, '.sk-tab[aria-current="page"]'), ['Home']);

  // The page arrives.
  await page.show('cat');
  assert.deepEqual(await labels(page, '.sk-tab[aria-current="page"]'), ['Cat']);
  assert.equal(await marks(page), 0);
  assert.equal(await colour(page, 'Cat'), lit);
  assert.equal(await colour(page, 'Home'), quiet);
  assert.equal(await ruled(page, 'Cat'), true);
  assert.equal(await ruled(page, 'Home'), false);
  await page.done();
});

test('a tap that leads nowhere new presses nothing', async () => {
  const page = await open('dashboard');
  // The tab the reader is on.
  await tab(page, 'Home').click();
  assert.equal(await marks(page), 0);
  // A button: what it opens is in this page.
  await tab(page, 'Create').click();
  assert.equal(await marks(page), 0);
  // With a key held the page opens beside this one.
  await tab(page, 'Cat').click({ modifiers: ['Control'] });
  assert.equal(await marks(page), 0);
  await tab(page, 'Cat').click({ modifiers: ['Shift'] });
  assert.equal(await marks(page), 0);
  await page.done();
});

test('a second tap moves the mark, and a page that never comes gives the bar back', async () => {
  const page = await open('dashboard');
  await tab(page, 'Cat').click();
  await tab(page, 'Desk').click();
  assert.deepEqual(await labels(page, '.sk-tab[data-sk-pressed]'), ['Desk']);
  assert.equal(await page.locator('[data-sk-pressed]').count(), 1);
  // Eight seconds and no page: the bar says again where the reader is.
  await page.waitForTimeout(8300);
  assert.equal(await marks(page), 0);
  assert.deepEqual(await labels(page, '.sk-tab[aria-current="page"]'), ['Home']);
  await page.done();
});

test('a bar whose tabs were drawn afresh is not left pressed', async () => {
  const page = await open('dashboard');
  await tab(page, 'Cat').click();
  assert.equal(await page.locator('.sk-tabbar[data-sk-pressing]').count(), 1);
  // The same place in another language: every tab is a new element, and the
  // current one is still Home, so no `aria-current` moved.
  await page.show('fr/dashboard', 'fr/');
  assert.deepEqual(await labels(page, '.sk-tab[aria-current="page"]'), ['Home']);
  assert.equal(await marks(page), 0);
  await page.done();
});

test("in the 'ink' style the pressed tab takes the ink and the larger icon, and no rule", async () => {
  const page = await open('dashboard', 'ink');
  const lit = await colour(page, 'Home');
  const quiet = await colour(page, 'Cat');
  const large = await scale(page, 'Home');
  assert.notEqual(lit, quiet);
  assert.notEqual(large, 'none');
  assert.equal(await scale(page, 'Cat'), 'none');

  await tab(page, 'Cat').click();
  assert.equal(await colour(page, 'Cat'), lit);
  assert.equal(await colour(page, 'Home'), quiet);
  assert.equal(await scale(page, 'Cat'), large);
  assert.equal(await scale(page, 'Home'), 'none');
  assert.equal(await ruled(page, 'Cat'), false, "the 'ink' style draws no rule");
  assert.equal(await ruled(page, 'Home'), false);
  await page.done();
});
