/* global document, window, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.13.1, item by item (1–12 in the CHANGELOG). Every page is the fixture in
// test/fixtures/chrome-0131.jsx, served from a real origin; /img/<width>.svg

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-0131.jsx', import.meta.url))],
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
    await tab
      .locator('.sk-masthead, .sk-footer, .sk-tabbar')
      .first()
      .waitFor({ state: 'attached' });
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

/** The row's state: what folded, what is in the bar, and the room left over. */
const row = (page) =>
  page.evaluate(() => {
    const header = document.querySelector('.sk-masthead');
    const frame = header.querySelector('.sk-masthead-row');
    const visible = (el) => !!el && el.getClientRects().length > 0;
    // The free room: what the brand's auto margin and the row's gaps leave.
    const gap = parseFloat(getComputedStyle(frame).columnGap);
    const boxes = [...frame.children]
      .filter(visible)
      .map((c) => c.getBoundingClientRect())
      .sort((a, b) => a.left - b.left);
    let room = 0;
    for (let i = 1; i < boxes.length; i++) room += boxes[i].left - boxes[i - 1].right - gap;
    const name = header.querySelector('.sk-brand .name');
    const brand = header.querySelector('.sk-brand');
    return {
      iconic: header.hasAttribute('data-sk-menu-iconic'),
      actionsCollapsed: header.hasAttribute('data-sk-actions-collapsed'),
      theme: visible(header.querySelector('.sk-account-actions #theme')),
      find: visible(header.querySelector('.sk-search #find')),
      signin: visible(header.querySelector('.sk-pinned #signin')),
      room,
      nameWhole:
        !name || brand.getBoundingClientRect().right >= name.getBoundingClientRect().right - 0.5,
      sideways: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

test('1: line chevrons on panels, folded sections and the language switch; solid on request', async () => {
  const page = await open({ width: 1280, scenario: 'solonLocales' });
  const chevron = '.sk-panel > summary .sk-panel-chevron';
  assert.equal(await page.locator(`${chevron} svg.sk-chevron`).count(), 5);
  assert.ok(!(await page.locator('.sk-panels').innerText()).includes('▾'), 'no ▾ left');
  const drawn = await page
    .locator(`${chevron} svg`)
    .first()
    .evaluate((svg) => {
      const path = svg.querySelector('path');
      const s = getComputedStyle(path);
      const r = svg.getBoundingClientRect();
      return {
        stroke: s.stroke,
        color: getComputedStyle(svg.closest('summary')).color,
        width: s.strokeWidth,
        fill: s.fill,
        size: [r.width, r.height],
      };
    });
  assert.equal(drawn.stroke, drawn.color, 'drawn in the text colour');
  assert.equal(drawn.width, '1.5px');
  assert.equal(drawn.fill, 'none');
  assert.deepEqual(drawn.size, [12, 12]);
  // It turns over when the panel opens.
  assert.equal(await style(page, chevron, 'transform'), 'none');
  await page.locator('.sk-panel > summary').first().click();
  await page.waitForTimeout(250);
  assert.match(await style(page, chevron, 'transform'), /^matrix\(-1, .*-1, /);
  // The phone sheet's folded sections and the language switch too.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  assert.equal(await page.locator('.sk-locale-switch .sk-panel-chevron svg').count(), 1);
  await openSheet(page);
  assert.equal(await page.locator(`${sheet} .sk-nav-group--fold svg.sk-chevron`).count(), 4);
  await page.done();
  // The opt-out: the ▾ of 0.13.0.
  const solid = await open({ width: 1280, scenario: 'solon', arg: { chevrons: 'solid' } });
  assert.equal(await solid.locator('.sk-panel svg.sk-chevron').count(), 0);
  assert.equal(await solid.locator('.sk-panel-chevron').first().innerText(), '▾');
  await solid.done();
});

test('2, 10: footer heading leading and colour, link gap, size and height, tagline, Legal heading', async () => {
  const page = await open({
    width: 1280,
    scenario: 'footer',
    head:
      '<style>.sk-footer { --sk-footer-heading-leading: 16px; --sk-footer-heading-color: rgb(1, 2, 3);' +
      ' --sk-footer-link-gap: 8px; --sk-footer-link-size: 14px; --sk-footer-link-min-height: 44px;' +
      ' --sk-footer-tagline-size: 16px }</style>',
  });
  const h2 = '.sk-footer-group h2';
  assert.equal(await style(page, h2, 'lineHeight'), '16px');
  assert.equal(await style(page, h2, 'color'), 'rgb(1, 2, 3)');
  const link = '.sk-footer-group a';
  assert.equal(await style(page, link, 'fontSize'), '14px');
  const [first, second] = await Promise.all(
    (await page.locator('.sk-footer-group').first().locator('a').all()).map((a) => a.boundingBox()),
  );
  assert.equal(Math.round(first.height), 44, 'a 44px row on a fine pointer too');
  assert.equal(Math.round(second.y - (first.y + first.height)), 8, 'the gap between links');
  assert.equal(await style(page, '.sk-footer-about p', 'fontSize'), '16px');
  await page.done();
  // Defaults as in 0.13.0.
  const plain = await open({ width: 1280, scenario: 'footer' });
  assert.equal(await style(plain, h2, 'lineHeight'), '18px');
  assert.equal(await style(plain, '.sk-footer-about p', 'fontSize'), '14px');
  const links = await Promise.all(
    (await plain.locator('.sk-footer-group').first().locator('a').all()).map((a) =>
      a.boundingBox(),
    ),
  );
  assert.equal(Math.round(links[1].y - (links[0].y + links[0].height)), 0);
  await plain.done();
  // On a phone, the inline last group keeps its heading with 'heading' only.
  for (const [inline, shown] of [
    [true, false],
    ['heading', true],
  ]) {
    const phone = await open({ width: 390, scenario: 'footer', arg: { inlineLastGroup: inline } });
    const legal = phone.locator('.sk-footer-group--inline');
    const heading = await legal.locator('h2').boundingBox();
    const firstLink = await legal.locator('a').first().boundingBox();
    assert.equal(heading.width > 20, shown, `inlineLastGroup ${inline}: heading shown ${shown}`);
    if (shown) assert.ok(heading.y + heading.height <= firstLink.y, 'the heading above the links');
    await phone.done();
  }
});

test('3, 8: the menu button drops its word before the actions move; placement and label style', async () => {
  // 390: mark, Find, Sign in, Theme and the menu all hold, with room to spare.
  const page = await open({ width: 390, scenario: 'solon' });
  let now = await row(page);
  assert.deepEqual(
    [now.iconic, now.theme, now.find, now.signin, now.nameWhole, now.sideways],
    [true, true, true, true, true, false],
    `390: ${JSON.stringify(now)}`,
  );
  assert.ok(now.room >= 8, `room to spare at 390 (${now.room}px), not a fit by a pixel`);
  const button = await box(page, summary);
  assert.ok(button.width >= 44 && button.width <= 45, `a 44px target (${button.width})`);
  assert.ok(button.height >= 44);
  assert.equal(await page.locator(`${summary} .sk-menu-closed .sk-menu-word`).innerText(), 'Menu');
  assert.match(await page.locator(summary).ariaSnapshot(), /Menu/);
  assert.doesNotMatch(await page.locator(summary).ariaSnapshot(), /Close/);
  await openSheet(page);
  assert.match(await page.locator(summary).ariaSnapshot(), /Close/);
  assert.ok(Math.abs((await box(page, summary)).width - button.width) < 0.5, 'Close is ✕ alone');
  await page.keyboard.press('Escape');
  // 360: the word went first; then Theme moved into the menu; the name whole.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(80);
  now = await row(page);
  assert.deepEqual(
    [now.iconic, now.actionsCollapsed, now.theme, now.signin, now.nameWhole, now.sideways],
    [true, true, false, true, true, false],
    `360: ${JSON.stringify(now)}`,
  );
  // Wide enough again: the word comes back.
  await page.setViewportSize({ width: 800, height: 800 });
  await page.waitForTimeout(80);
  now = await row(page);
  assert.equal(now.iconic, false, 'the word at 800');
  assert.ok((await box(page, summary)).width > 60);
  await page.done();

  // 'text': the word always; at 390 the theme is what gives way.
  const text = await open({ width: 390, scenario: 'solon', arg: { menuLabelStyle: 'text' } });
  now = await row(text);
  assert.deepEqual([now.iconic, now.theme], [false, false]);
  assert.equal(await text.locator(`${summary} .sk-menu-word`).first().isVisible(), true);
  await text.done();
  // 'icon': never the word, at any width; still named.
  const icon = await open({ width: 800, scenario: 'orangecat', arg: { menuLabelStyle: 'icon' } });
  const iconBox = await box(icon, summary);
  assert.ok(iconBox.width >= 44 && iconBox.width <= 45, `icon only (${iconBox.width})`);
  assert.match(await icon.locator(summary).ariaSnapshot(), /Menu/);
  // 8: menuPlacement 'start': the menu before the brand.
  assert.ok(iconBox.x + iconBox.width <= (await box(icon, '.sk-brand')).x, 'menu, then brand');
  await icon.done();
});

test('4, 5: a folded section is a compact row with neither the button nor the big heading', async () => {
  const page = await open({ width: 390, scenario: 'solon', path: '/act/more' });
  // The menu's own details is no folded section; solon reads this.
  assert.equal(
    await page.locator('.sk-masthead details[open]:not(.sk-nav-group--fold)').count(),
    0,
    'a folded section open in the closed sheet is not an open menu',
  );
  assert.equal(await page.locator(`${menu}.sk-nav-group--fold`).count(), 0);
  await openSheet(page);
  // 4: a host's own disclosure in the sheet is not styled as the menu button.
  const host = page.locator(`${sheet} #host > summary`);
  assert.equal(await host.evaluate((el) => getComputedStyle(el).borderTopWidth), '0px');
  assert.notEqual(await host.evaluate((el) => getComputedStyle(el).minHeight), '44px');
  const folds = page.locator(`${sheet} details.sk-nav-group.sk-nav-group--fold`);
  assert.equal(await folds.count(), 4, 'each folded section carries sk-nav-group--fold');
  assert.equal(
    await page.locator('.sk-masthead details[open]:not(.sk-nav-group--fold)').count(),
    1,
    'the open sheet is',
  );
  // Fold them all, then measure.
  for (const fold of await folds.all())
    if ((await fold.getAttribute('open')) !== null) await fold.locator('summary').click();
  const rows = [];
  for (const fold of await folds.all()) {
    const s = fold.locator(':scope > summary');
    const h2 = s.locator('h2');
    rows.push({
      box: await s.boundingBox(),
      border: await s.evaluate((el) => getComputedStyle(el).borderTopWidth),
      padding: await s.evaluate((el) => getComputedStyle(el).paddingLeft),
      size: parseFloat(await h2.evaluate((el) => getComputedStyle(el).fontSize)),
      margin: await h2.evaluate((el) => getComputedStyle(el).marginTop),
    });
  }
  for (const r of rows) {
    // 4: not the menu button's border and padding.
    assert.equal(r.border, '0px');
    assert.notEqual(r.padding, '13.6px');
    // 5: a compact row, not the 1.5rem heading.
    assert.ok(r.box.height >= 44 && r.box.height <= 56, `row ${r.box.height}px`);
    assert.ok(r.size <= 17, `label ${r.size}px`);
    assert.equal(r.margin, '0px');
  }
  const span = rows.at(-1).box.y + rows.at(-1).box.height - rows[0].box.y;
  assert.ok(span <= 230, `four folded sections take ${span}px`);
  await page.done();
});

test('6: footerColumns is a maximum: no column narrower than 10rem', async () => {
  for (const [width, most] of [
    [640, 3],
    [768, 4],
    [1280, 5],
  ]) {
    const page = await open({ width, scenario: 'footer' });
    const cells = await Promise.all(
      (await page.locator('.sk-footer-about, .sk-footer-group').all()).map((c) => c.boundingBox()),
    );
    const first = cells.filter((c) => Math.abs(c.y - cells[0].y) < 1);
    assert.ok(first.length <= most, `${width}: ${first.length} columns, at most ${most}`);
    if (width === 1280) assert.equal(first.length, 5, 'all five where they fit');
    for (const c of cells) assert.ok(c.width >= 159, `${width}: a ${c.width}px column`);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    await page.done();
  }
});

test('7, 11: items among the panels by order; label weight; a brand that never shrinks', async () => {
  const page = await open({ width: 1280, scenario: 'orangecat' });
  const bar = await page
    .locator('.sk-panels > :is(details, a)')
    .evaluateAll((els) =>
      els.map((el) =>
        (el.matches('details') ? el.querySelector('summary') : el).textContent.trim(),
      ),
    );
  assert.deepEqual(bar, ['Product', 'Pricing', 'Blog', 'About', 'Ecosystem']);
  assert.equal(await style(page, '.sk-panel > summary', 'fontWeight'), '550');
  await page.done();
  const weighted = await open({
    width: 1280,
    scenario: 'orangecat',
    head: '<style>.sk-masthead { --sk-nav-label-weight: 500 }</style>',
  });
  assert.equal(await style(weighted, '.sk-panel > summary', 'fontWeight'), '500');
  assert.equal(await style(weighted, '.sk-panel-link', 'fontWeight'), '500');
  await weighted.done();
  // 11: at 320 the name stays whole; the actions fold instead.
  const narrow = await open({ width: 320, scenario: 'orangecat' });
  const now = await row(narrow);
  assert.deepEqual(
    [now.nameWhole, now.sideways, now.actionsCollapsed],
    [true, false, true],
    JSON.stringify(now),
  );
  const brand = await box(narrow, '.sk-brand');
  assert.ok(brand.width >= 38 + 110, `the whole brand (${brand.width}px)`);
  // Even where nothing is left to fold, the name stays whole; by default it gives way.
  await narrow.setViewportSize({ width: 200, height: 800 });
  await narrow.waitForTimeout(80);
  assert.equal((await row(narrow)).nameWhole, true, 'brandShrink false at 200');
  await narrow.done();
  const shrinks = await open({ width: 200, scenario: 'orangecat', arg: { brandShrink: true } });
  assert.equal((await row(shrinks)).nameWhole, false, 'the default shrinks the name at 200');
  await shrinks.done();
});

test('9: the sheet primary group type is two variables', async () => {
  const label = `${sheet} .sk-nav-group--primary .sk-nav-link-label`;
  const page = await open({ width: 390, scenario: 'solon' });
  await openSheet(page);
  assert.equal(await style(page, label, 'fontSize'), '24px');
  assert.equal(await style(page, label, 'fontWeight'), '650');
  await page.done();
  const set = await open({
    width: 390,
    scenario: 'solon',
    head: '<style>:root { --sk-sheet-primary-size: 1rem; --sk-sheet-primary-weight: 400 }</style>',
  });
  await openSheet(set);
  assert.equal(await style(set, label, 'fontSize'), '16px');
  assert.equal(await style(set, label, 'fontWeight'), '400');
  await set.done();
});

test('12: tab bar: exact match, data and class, no spacer, a ref on a button, compact on scroll', async () => {
  const home = await open({ width: 390, scenario: 'tabbar', path: '/dashboard' });
  const current = () => home.locator('.sk-tab[aria-current="page"] .sk-tab-label').allInnerTexts();
  assert.deepEqual(await current(), ['Home']);
  assert.equal(await home.locator('nav.sk-tabbar.app-mobile-nav[data-fc-avoid]').count(), 1);
  assert.equal(await home.locator('.sk-tabbar-spacer').count(), 1, 'a spacer by default');
  assert.equal(
    await home.evaluate(() => window.createTab === document.querySelector('button.sk-tab')),
    true,
    'the ref is the Create button',
  );
  // Compact on the way down, full on the way up.
  const tab = '.sk-tab:not(.sk-tab--raised)';
  const full = (await box(home, tab)).height;
  await home.mouse.wheel(0, 600);
  await home.waitForTimeout(300);
  assert.equal(await home.locator('.sk-tabbar[data-sk-compact]').count(), 1);
  const compact = (await box(home, tab)).height;
  assert.ok(compact <= 49 && compact < full - 6, `compact ${compact}px from ${full}px`);
  await home.mouse.wheel(0, -300);
  await home.waitForTimeout(300);
  assert.equal(await home.locator('.sk-tabbar[data-sk-compact]').count(), 0);
  await home.done();
  // Home is exact: a page under it lights Cat alone.
  const cat = await open({
    width: 390,
    scenario: 'tabbar',
    arg: { spacer: false },
    path: '/dashboard/cat',
  });
  assert.deepEqual(
    await cat.locator('.sk-tab[aria-current="page"] .sk-tab-label').allInnerTexts(),
    ['Cat'],
  );
  assert.equal(await cat.locator('.sk-tabbar-spacer').count(), 0);
  await cat.done();
});
