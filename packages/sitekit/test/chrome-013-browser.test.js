/* global document, window, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.13.0, item by item (1–11 in the CHANGELOG). Every page is the fixture in
// test/fixtures/chrome-013.jsx, served from a real origin; /img/<width>.svg
// answers with a picture that wide.

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-013.jsx', import.meta.url))],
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

const html = ({ dir, banner, head = '' }) =>
  `<!doctype html><html lang="en"${dir ? ` dir="${dir}"` : ''}><head>` +
  `<style>body { margin: 0 } * { box-sizing: border-box }</style><style>${styles}</style>${head}` +
  `</head><body>${banner ? '<div id="banner" style="height:48px">Banner</div>' : ''}` +
  `<div id="root"></div><script>${code}</script></body></html>`;

/** A page at ORIGIN + path, showing one fixture scenario. */
async function open({
  width,
  height = 800,
  scenario,
  arg,
  path = '/pricing',
  context: contextOptions = {},
  via = browser,
  ...page
}) {
  const context = await via.newContext({ viewport: { width, height }, ...contextOptions });
  await context.route(`${ORIGIN}/**`, (route) => {
    const picture = /\/img\/(\d+)\.svg$/.exec(route.request().url());
    return picture
      ? route.fulfill({
          contentType: 'image/svg+xml',
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${picture[1]}" height="10"/>`,
        })
      : route.fulfill({ contentType: 'text/html', body: html(page) });
  });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (error) => errors.push(error.message));
  tab.show = async (name = scenario, value = arg) => {
    await tab.evaluate(([n, v]) => window.show(n, v), [name, value]);
    await tab.locator('.sk-masthead, .sk-footer').first().waitFor({ state: 'attached' });
    await tab.waitForTimeout(60);
  };
  await tab.goto(`${ORIGIN}/start`);
  await tab.goto(`${ORIGIN}${path}`);
  await tab.show();
  tab.done = async () => {
    assert.deepEqual(errors, []);
    await context.close();
  };
  return tab;
}

const menu = '.sk-grouped-menu--narrow';
const summary = `${menu} > summary`;
const sheet = `${menu} .sk-grouped-panel`;
/** Open the phone sheet and let its slide in finish. */
const openSheet = async (page) => {
  await page.locator(summary).click();
  await page.waitForTimeout(250);
};
const box = (page, selector) => page.locator(selector).first().boundingBox();
const style = (page, selector, property, pseudo) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? null)[p], [property, pseudo]);

/** What has folded in the masthead now, and whether the brand's name is whole. */
const state = (page) =>
  page.evaluate(() => {
    const header = document.querySelector('.sk-masthead');
    const name = document.querySelector('.sk-brand .name');
    const brand = document.querySelector('.sk-brand');
    const visible = (el) => !!el && el.getClientRects().length > 0;
    return {
      localesCompact: !visible(document.querySelector('.sk-masthead-row > .sk-locale-row')),
      actionsInBar: visible(document.querySelector('.sk-masthead-row > .sk-account-actions')),
      // Whole: the brand box reaches past the end of the name.
      nameWhole:
        !name || brand.getBoundingClientRect().right >= name.getBoundingClientRect().right - 0.5,
      sideways: document.documentElement.scrollWidth > window.innerWidth,
      collapsed: header.hasAttribute('data-sk-collapsed'),
    };
  });

test('1, 2: a short row folds in order: languages, then actions, then the brand name', async () => {
  for (const style of ['links', 'sheet', 'flat']) {
    const page = await open({ width: 1400, scenario: 'biaslens', arg: style });
    // Wide: the languages as a row of codes, the actions in the bar.
    const wide = await state(page);
    assert.equal(wide.localesCompact, false, `${style}: a row of languages when it fits`);
    assert.deepEqual(await page.locator('.sk-locale-row a').allInnerTexts(), [
      'EN',
      'DE',
      'FR',
      'RU',
    ]);
    assert.equal(wide.actionsInBar, true);
    // Narrowing step by step, the folds come in order and nothing scrolls sideways.
    for (let width = 1380; width >= 320; width -= 20) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(40);
      const now = await state(page);
      const at = `${style} at ${width}`;
      assert.equal(now.sideways, false, `no sideways scroll, ${at}`);
      if (!now.actionsInBar && width > 380)
        assert.equal(now.localesCompact, true, `languages fold before the actions, ${at}`);
      if (!now.nameWhole) {
        assert.equal(now.localesCompact, true, `languages fold before the name, ${at}`);
        assert.equal(now.actionsInBar, false, `actions fold before the name, ${at}`);
      }
      if (width === 360) assert.equal(now.nameWhole, true, `the whole name at 360, ${at}`);
    }
    await page.done();
  }
  // 360 from a fresh load, too, and the compact switch works.
  const page = await open({ width: 360, scenario: 'biaslens', arg: 'links' });
  const now = await state(page);
  assert.equal(now.nameWhole, true, 'BiasLens is whole at 360');
  assert.equal(now.localesCompact, true);
  await page.locator('.sk-locale-switch > summary').click();
  assert.equal(await page.locator('.sk-locale-switch a[hreflang="ru"]').isVisible(), true);
  await page.done();
});

test('3, 6, 7a: the sheet: no second Close, actions first, folded groups, its own actions', async () => {
  const page = await open({ width: 390, scenario: 'solon', path: '/act/more' });
  await openSheet(page);
  assert.equal(await page.locator(`${sheet} .sk-sheet-close`).isVisible(), true, 'default');
  // 6b: off by default: groups are sections.
  assert.equal(await page.locator(`${sheet} details.sk-nav-group`).count(), 0);
  await page.show('solon', {
    sheetClose: false,
    sheetActionsPlacement: 'top',
    foldGroups: true,
  });
  await page.waitForTimeout(250);
  // 3: no Close inside the sheet.
  assert.equal(await page.locator(`${sheet} .sk-sheet-close`).count(), 0);
  // 6a: the actions come first.
  const hire = await box(page, `${sheet} .sk-grouped-actions--sheet #hire`);
  const primary = await box(page, `${sheet} .sk-nav-group--primary`);
  assert.ok(hire.y + hire.height <= primary.y, 'Hire before the primary group');
  // 6b: described groups fold; the current section is open, the rest closed.
  const act = page.locator(`${sheet} details.sk-nav-group`, { hasText: 'Act' }).first();
  const library = page.locator(`${sheet} details.sk-nav-group`, { hasText: 'Library' });
  assert.equal(await act.getAttribute('open'), '');
  assert.equal(await library.getAttribute('open'), null);
  assert.equal(await library.locator('a').first().isVisible(), false);
  await library.locator('summary').click();
  assert.equal(await library.locator('a').first().isVisible(), true);
  await page.done();

  // 7a: the bar shows a compact control, the sheet a list.
  const own = await open({ width: 390, scenario: 'sheetActions' });
  assert.equal(await own.locator('.sk-account-actions #bar-control').isVisible(), true);
  await openSheet(own);
  assert.equal(await own.locator(`${sheet} #sheet-list a`).count(), 2);
  assert.equal(await own.locator(`${sheet} #bar-control`).count(), 0);
  await own.done();
});

test('7b: barActionsNarrow measure keeps a small control in the phone bar while it fits', async () => {
  const breakpoint = await open({ width: 390, scenario: 'measure', arg: 'breakpoint' });
  assert.equal(await breakpoint.locator('.sk-account-actions #theme').isVisible(), false);
  await breakpoint.done();
  const measure = await open({ width: 390, scenario: 'measure', arg: 'measure' });
  assert.equal(await measure.locator('.sk-account-actions #theme').isVisible(), true);
  assert.equal((await state(measure)).sideways, false);
  // Where it no longer fits, it moves into the menu.
  await measure.setViewportSize({ width: 250, height: 800 });
  await measure.waitForTimeout(80);
  assert.equal(await measure.locator('.sk-account-actions #theme').isVisible(), false);
  await openSheet(measure);
  assert.equal(await measure.locator(`${sheet} #theme`).isVisible(), true);
  await measure.done();
});

test('4, 8, 11: panels: srcset, groups per width, a space before the arrow', async () => {
  const page = await open({ width: 1280, scenario: 'solon' });
  // 8: 'Sheet only' is no panel; 'Wide only' is.
  const panels = await page.locator('.sk-panel > summary').allInnerTexts();
  assert.ok(panels.some((t) => t.includes('Wide only')));
  assert.ok(!panels.some((t) => t.includes('Sheet only')));
  // 4: the featured picture offers sizes; a 1x screen takes the small one.
  const act = page.locator('.sk-panel').nth(1);
  await act.locator('summary').click();
  const img = act.locator('.sk-panel-featured img');
  assert.equal(await img.getAttribute('sizes'), '400px');
  await page.waitForFunction(() => document.querySelector('.sk-panel[open] img')?.complete);
  assert.match(await img.evaluate((el) => el.currentSrc), /\/img\/400\.svg$/);
  // 11: a visible space between the title and its arrow.
  const gap = await act.locator('.sk-panel-title').evaluate((title) => {
    const range = document.createRange();
    range.selectNodeContents(title.firstChild);
    return (
      title.querySelector('.sk-arrow').getBoundingClientRect().left -
      range.getBoundingClientRect().right
    );
  });
  assert.ok(gap >= 4, `a space before the arrow (${gap}px)`);
  // 8, narrow: 'Wide only' is not in the sheet; 'Sheet only' is.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.keyboard.press('Escape');
  await openSheet(page);
  const sheetText = await page.locator(sheet).innerText();
  assert.ok(sheetText.includes('Sheet only') && !sheetText.includes('Wide only'));
  await page.done();
});

test('5, 10: footer heading variables; brandColumn with a column count', async () => {
  const page = await open({
    width: 1280,
    scenario: 'footer',
    head: '<style>.sk-footer { --sk-footer-heading-font: monospace; --sk-footer-heading-tracking: 0.1em; --sk-footer-heading-transform: uppercase }</style>',
  });
  const h2 = '.sk-footer-group h2';
  assert.equal(await style(page, h2, 'fontFamily'), 'monospace');
  assert.equal(await style(page, h2, 'textTransform'), 'uppercase');
  assert.ok(parseFloat(await style(page, h2, 'letterSpacing')) > 0);
  const cells = await Promise.all(
    (await page.locator('.sk-footer-about, .sk-footer-group').all()).map((g) => g.boundingBox()),
  );
  assert.equal(cells.length, 10);
  const rows = [...new Set(cells.map((c) => Math.round(c.y)))];
  assert.equal(rows.length, 2, 'ten cells in two rows of five');
  assert.equal(cells.filter((c) => Math.round(c.y) === rows[0]).length, 5);
  for (const c of cells) assert.ok(Math.abs(c.width - cells[0].width) <= 1, 'equal columns');
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await page.done();
  // Defaults: no tracking, no transform, as before.
  const plain = await open({ width: 1280, scenario: 'footer' });
  assert.equal(await style(plain, h2, 'textTransform'), 'none');
  assert.equal(await style(plain, h2, 'letterSpacing'), 'normal');
  await plain.done();
});

test('9: the search at the end sits beside the actions', async () => {
  for (const [style, width] of [
    ['links', 1400],
    ['sheet', 1400],
    ['links', 834],
  ]) {
    const page = await open({ width, scenario: 'search', arg: style });
    const search = await box(page, '.sk-search');
    const actions = await box(page, '.sk-account-actions');
    const gap = actions.x - (search.x + search.width);
    assert.ok(gap >= 0 && gap <= 32, `${style} at ${width}: ${gap}px between search and actions`);
    await page.done();
  }
});
