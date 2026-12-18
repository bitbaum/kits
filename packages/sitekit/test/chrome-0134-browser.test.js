/* global window, document, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.13.4: the masthead never overflows a phone, from the server's first paint
// through a late font, a late hydration and a control that changes after
// mount (heidi #559's audit: 5 of 504 renders at 360/390 with the menu
// button pushed off, measured 350ms after domcontentloaded). The page is
// test/fixtures/chrome-0134.jsx: rendered to a string, hydrated late.

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
// A font wider than the fallback, served late (IBM Plex Mono, OFL, from design-tokens).
const font = readFileSync(
  new URL('../../design-tokens/fonts/ibm-plex-mono/ibm-plex-mono-400-latin.woff2', import.meta.url),
);
const ORIGIN = 'http://sitekit.test';
let browser;
let code;
// 0.13.3's scenarios, for the smaller items.
let scenes;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-0134.jsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  code = bundle.outputFiles[0].text;
  const scenesBundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-0133.jsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  scenes = scenesBundle.outputFiles[0].text;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
});
after(async () => {
  await browser?.close();
});

const html =
  '<!doctype html><html lang="fr"><head>' +
  '<style>body { margin: 0 } * { box-sizing: border-box }' +
  ' @font-face { font-family: Late; src: url(/late.woff2) format("woff2"); font-display: swap }' +
  ' .sk-masthead { --sk-font: Late, system-ui, sans-serif; --sk-gutter: 1.25rem }</style>' +
  `<style>${styles}</style></head><body><div id="root"></div>` +
  '<main style="height: 2400px">Contenu</main>' +
  // A file, not inline: react-dom/server's own code holds the text </script>.
  '<script src="/app.js"></script></body></html>';

/** One render: the font after `font` ms, hydration after `hydrate`, the account change after `change`. */
async function render({ width, font: fontAfter, hydrate, change, collapse }) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.route(`${ORIGIN}/**`, async (route) => {
    if (route.request().url().endsWith('/late.woff2')) {
      await new Promise((done) => setTimeout(done, fontAfter));
      return route.fulfill({ contentType: 'font/woff2', body: font });
    }
    if (route.request().url().endsWith('/app.js'))
      return route.fulfill({ contentType: 'text/javascript', body: code });
    return route.fulfill({ contentType: 'text/html', body: html });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${ORIGIN}/fr/chat?hydrate=${hydrate}&change=${change}&collapse=${collapse}`);
  await page.waitForTimeout(50);
  if (errors.length) assert.deepEqual(errors, []);
  // Everything has happened, and settled.
  await page.waitForFunction(
    () =>
      window.__events && ['font', 'hydrate', 'change'].every((e) => window.__events.includes(e)),
    null,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(300);
  const samples = await page.evaluate(() => {
    window.__settle('final');
    return new Promise((done) => setTimeout(() => done(window.__samples), 200));
  });
  const folds = await page.evaluate(() =>
    Array.from(document.querySelector('.sk-masthead').attributes, (a) => a.name)
      .filter((n) => n.startsWith('data-sk-'))
      .join(' '),
  );
  assert.deepEqual(errors, []);
  await context.close();
  return { samples, folds };
}

test('the phone bar never overflows: server paint, late font, late hydration, a control changing after mount (×20)', async () => {
  const failures = [];
  for (let i = 0; i < 20; i++) {
    const run = {
      width: i % 2 ? 390 : 360,
      font: [30, 150, 400, 700][i % 4],
      hydrate: [0, 80, 160, 320, 600][i % 5],
      change: [50, 250, 500][i % 3],
      // heidi's collapseAt 1024, and the default.
      collapse: i % 4 < 2 ? 1024 : '',
    };
    const { samples, folds } = await render(run);
    assert.ok(
      samples.some((s) => s.label === 'final settled'),
      'measured at the end',
    );
    for (const s of samples)
      if (s.over > 0.5 || s.page > run.width)
        failures.push(
          `${JSON.stringify(run)} ${s.label}: ${s.over.toFixed(1)}px past the row, page ${s.page}px [${folds}]`,
        );
  }
  assert.deepEqual(failures, []);
});

test("before the script has measured, 'measure' actions start in the menu below each collapseAt", async () => {
  for (const [collapse, width, inBar] of [
    ['', 1000, false],
    [1024, 1000, false],
    [1280, 1200, false],
    [1024, 1060, true],
    ['', 1300, true],
  ]) {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    await context.route(`${ORIGIN}/**`, (route) =>
      route.request().url().endsWith('/app.js')
        ? route.fulfill({ contentType: 'text/javascript', body: code })
        : route.request().url().endsWith('/late.woff2')
          ? route.fulfill({ contentType: 'font/woff2', body: font })
          : route.fulfill({ contentType: 'text/html', body: html }),
    );
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/fr/chat?hydrate=never&change=0&collapse=${collapse}`);
    const shown = await page
      .locator('.sk-masthead-row > .sk-account-actions')
      .evaluate((el) => getComputedStyle(el).display !== 'none');
    assert.equal(shown, inBar, `collapseAt ${collapse || 'default'} at ${width}`);
    await context.close();
  }
});

/** A page showing one of 0.13.3's fixture scenarios, with extra CSS in `head`. */
async function open({ width, scenario, arg, head = '', path = '/pricing' }) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.route(`${ORIGIN}/**`, (route) =>
    route.request().url().endsWith('/scenes.js')
      ? route.fulfill({ contentType: 'text/javascript', body: scenes })
      : route.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><html lang="en"><head><style>body { margin: 0 } * { box-sizing: border-box }</style>' +
            `<style>${styles}</style>${head}</head><body><div id="root"></div>` +
            '<script src="/scenes.js"></script></body></html>',
        }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${ORIGIN}${path}`);
  await page.evaluate(([n, v]) => window.show(n, v), [scenario, arg]);
  await page.locator('.sk-masthead').waitFor({ state: 'attached' });
  await page.waitForTimeout(100);
  page.done = async () => {
    assert.deepEqual(errors, []);
    await context.close();
  };
  return page;
}
const summary = '.sk-grouped-menu--narrow > summary';
const sheet = '.sk-grouped-menu--narrow .sk-grouped-panel';
const openSheet = async (page) => {
  await page.locator(summary).click();
  await page.waitForTimeout(250);
};
const style = (page, selector, property) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el)[p], property);
const width = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);

test('--sk-nav-item-min-width keeps a target with tight padding; unset, nothing changes', async () => {
  const blog = '.sk-panels > a.sk-panel-link[href="/blog"]';
  // Tight padding alone: the link is its word and 8px, under 60px.
  const plain = await open({
    width: 1440,
    scenario: 'orangecat',
    head: '<style>.sk-masthead { --sk-nav-item-padding: 4px }</style>',
  });
  const natural = await width(plain, blog);
  assert.ok(natural < 60, `Blog is ${natural}px by itself`);
  await plain.done();
  const tight = await open({
    width: 1440,
    scenario: 'orangecat',
    head: '<style>.sk-masthead { --sk-nav-item-padding: 4px; --sk-nav-item-min-width: 64px }</style>',
  });
  assert.equal(await width(tight, blog), 64);
  assert.equal(await style(tight, blog, 'paddingLeft'), '4px');
  await tight.done();
});

test('--sk-locale-switch-chevron: none drops the switch chevron; unset, it stays', async () => {
  const arg = { barLocalesStyle: 'switch' };
  const chevron = '.sk-masthead-row > .sk-locale-switch .sk-panel-chevron';
  const switcher = '.sk-masthead-row > .sk-locale-switch';
  const plain = await open({ width: 1440, scenario: 'heidi', arg, path: '/de/chat' });
  assert.notEqual(await style(plain, chevron, 'display'), 'none');
  const withChevron = await width(plain, switcher);
  await plain.done();
  const bare = await open({
    width: 1440,
    scenario: 'heidi',
    arg,
    path: '/de/chat',
    head: '<style>.sk-masthead { --sk-locale-switch-chevron: none }</style>',
  });
  assert.equal(await style(bare, chevron, 'display'), 'none');
  const without = await width(bare, switcher);
  assert.ok(withChevron - without >= 10, `the chevron took ${withChevron - without}px`);
  await bare.done();
});

test("--sk-sheet-row-divider reaches the sheet's main group; unset, its hairline stays", async () => {
  const row = `${sheet} .sk-nav-group--primary a`;
  const plain = await open({ width: 390, scenario: 'ocSheet' });
  await openSheet(plain);
  assert.equal(await style(plain, row, 'borderBottomWidth'), '1px');
  await plain.done();
  const none = await open({
    width: 390,
    scenario: 'ocSheet',
    head: '<style>.sk-masthead { --sk-sheet-row-divider: 0 }</style>',
  });
  await openSheet(none);
  assert.equal(await style(none, row, 'borderBottomWidth'), '0px');
  await none.done();
});

test('sheetTitle: a heading row that names the sheet; unset, none', async () => {
  const titled = await open({ width: 390, scenario: 'ocSheet', arg: { sheetTitle: 'Menu' } });
  await openSheet(titled);
  assert.equal(
    await titled.locator(`${sheet} > .sk-sheet-head > h2.sk-sheet-title`).textContent(),
    'Menu',
  );
  assert.equal(await titled.getByRole('navigation', { name: 'Menu', exact: true }).count(), 1);
  assert.equal(await titled.locator(`${sheet} > .sk-sheet-head > .sk-sheet-close`).count(), 1);
  const head = await titled.locator(`${sheet} > .sk-sheet-head`).boundingBox();
  assert.ok(head.height >= 44, 'a full row');
  await titled.done();
  const plain = await open({ width: 390, scenario: 'ocSheet' });
  await openSheet(plain);
  assert.equal(await plain.locator('.sk-sheet-title').count(), 0);
  await plain.done();
});
