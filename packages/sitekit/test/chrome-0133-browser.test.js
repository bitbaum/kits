/* global window, document, getComputedStyle, requestAnimationFrame */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.13.3, item by item (1–5 in the CHANGELOG). Every page is the fixture in
// test/fixtures/chrome-0133.jsx, served from a real origin.

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-0133.jsx', import.meta.url))],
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

const shown = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0);
const folded = (page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-sk-folded]'), (el) => el.textContent),
  );
const frames = (page, n = 3) =>
  page.evaluate(
    (count) =>
      new Promise((done) => {
        const next = (left) => (left ? requestAnimationFrame(() => next(left - 1)) : done());
        next(count);
      }),
    n,
  );

// A phone: overflow is clipped, as on heidi, so a row that grows too wide
// raises no scrollbar and so no window resize to re-run the fold by luck.
const CLIP = '<style>html, body { overflow-x: clip }</style>';
/** How far the row's furthest visible child reaches past the row's content edge. */
const past = (page) =>
  page.evaluate(() => {
    const row = document.querySelector('.sk-masthead-row');
    const edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
    const rights = Array.from(row.children)
      .filter((el) => el.getClientRects().length)
      .map((el) => el.getBoundingClientRect().right);
    return Math.max(...rights) - edge;
  });

test('1: the fold runs again when a control in the row changes width after load', async () => {
  // heidi's phone bar: a brand that never shrinks, the account control kept
  // while it fits. It resolves late, wider (heidi's audit: the menu button
  // 4–54px past the edge at 320–360px).
  for (const [width, grown] of [
    [320, 130],
    [360, 180],
  ]) {
    const page = await open({ width, scenario: 'heidiPhone', path: '/fr/chat', head: CLIP });
    assert.ok((await past(page)) <= 0, `${width}: fits at load`);
    await page.evaluate((px) => {
      document.querySelector('.sk-masthead-row > .sk-account-actions #account').style.width =
        `${px}px`;
    }, grown);
    await frames(page);
    const over = await past(page);
    assert.ok(over <= 0, `${width}: ${over}px past the row`);
    await page.done();
  }
  // A control added to the row late (a pinned one once the session is known).
  const page = await open({ width: 360, scenario: 'heidiPhone', path: '/fr/chat', head: CLIP });
  await page.evaluate(() => {
    const extra = document.createElement('button');
    extra.style.cssText = 'width: 120px; min-height: 44px; flex-shrink: 0';
    const row = document.querySelector('.sk-masthead-row');
    row.insertBefore(extra, row.querySelector(':scope > .sk-grouped-menu--narrow'));
  });
  await frames(page);
  const over = await past(page);
  assert.ok(over <= 0, `a late control: ${over}px past the row`);
  await page.done();
});

test('2: the menu button is as wide as before the drawn icon; its padding, weight and gap', async () => {
  const page = await open({ width: 390, scenario: 'heidi', path: '/de/chat' });
  const parts = await page.evaluate(() => {
    const s = document.querySelector('.sk-grouped-menu--narrow > summary');
    const c = getComputedStyle(s);
    const icon = s.querySelector('.sk-menu-closed .sk-menu-icon').getBoundingClientRect();
    const word = s.querySelector('.sk-menu-closed .sk-menu-word').getBoundingClientRect();
    return {
      icon: [icon.width, icon.height],
      chrome:
        s.getBoundingClientRect().width -
        word.width -
        parseFloat(c.paddingLeft) -
        parseFloat(c.paddingRight) -
        parseFloat(c.borderLeftWidth) -
        parseFloat(c.borderRightWidth),
    };
  });
  // The icon is the ☰ it replaced, 14px; with the 8px gap that is 22px beside the word.
  assert.deepEqual(parts.icon, [14, 14]);
  assert.ok(Math.abs(parts.chrome - 22) < 0.5, `icon and gap: ${parts.chrome}`);
  await page.done();
  const heidi = await open({
    width: 390,
    scenario: 'heidi',
    path: '/de/chat',
    head:
      '<style>.sk-masthead { --sk-menu-button-padding: 0 0.5rem; --sk-menu-button-weight: 500;' +
      ' --sk-menu-icon-gap: 6px }</style>',
  });
  assert.equal(await style(heidi, summary, 'paddingLeft'), '8px');
  assert.equal(await style(heidi, summary, 'fontWeight'), '500');
  assert.equal(await style(heidi, `${summary} .sk-menu-closed`, 'columnGap'), '6px');
  await heidi.done();
});

test("3: heidi's French bar: one entry folds at 1280 and 1440, two and the globe at 1024; the tools gap", async () => {
  for (const [width, entries, iconic] of [
    [1440, ['Pour les organisations'], false],
    [1280, ['Pour les organisations'], false],
    [1024, ['Pour les organisations', 'Offres'], true],
  ]) {
    const page = await open({ width, scenario: 'heidiBar', path: '/fr/chat' });
    const header = page.locator('.sk-masthead');
    assert.deepEqual(await folded(page), entries, `${width}`);
    assert.equal(await header.getAttribute('data-sk-collapsed'), null, `${width}: the bar stays`);
    assert.equal(await shown(page, '.sk-panels'), true);
    assert.equal(
      (await header.getAttribute('data-sk-locales-iconic')) !== null,
      iconic,
      `${width}: globe`,
    );
    const code = await page
      .locator('.sk-locale-switch .sk-locale-current')
      .evaluate((el) => el.getBoundingClientRect());
    assert.equal(code.width <= 1, iconic, `${width}: the code ${iconic ? 'leaves' : 'stays'}`);
    assert.match(await page.locator('.sk-locale-switch > summary').textContent(), /Langue: FR/);
    const end = await box(page, '.sk-masthead-row > .sk-account-actions #account');
    assert.ok(end.x + end.width <= width - 32 + 0.5, `${width}: nothing past the row`);
    // --sk-tools-gap: 8px between the languages and the controls.
    const sw = await box(page, '.sk-locale-switch');
    const tools = await box(page, '.sk-masthead-row > .sk-account-actions');
    assert.ok(Math.abs(tools.x - (sw.x + sw.width) - 8) < 0.5, `${width}: tools gap`);
    await page.done();
  }
});

test('4: an action takes showFrom and foldPriority (solon: Sign in leaves before the sections)', async () => {
  for (const [width, signin] of [
    [1024, false],
    [1279, false],
    [1280, true],
  ]) {
    const page = await open({
      width,
      scenario: 'solonAction',
      arg: { signin: { showFrom: 1280 } },
    });
    assert.equal(await shown(page, '#signin'), signin, `${width}`);
    assert.equal(await shown(page, '.sk-pinned'), signin, `${width}: no empty holder`);
    assert.equal(await shown(page, '.sk-panels'), true, `${width}: four sections stay`);
    await page.done();
  }
  const page = await open({
    width: 1100,
    scenario: 'solonAction',
    arg: { signin: { foldPriority: 1 } },
  });
  assert.deepEqual(await folded(page), ['SIGN IN']);
  assert.equal(await shown(page, '.sk-panels'), true);
  assert.equal(await shown(page, summary), true, 'the menu holds it');
  await page.done();
  // Too tight even so: the bar collapses and Sign in comes back, as it has no other place.
  const tight = await open({
    width: 1024,
    scenario: 'solonAction',
    arg: { signin: { foldPriority: 1 } },
  });
  assert.notEqual(await tight.locator('.sk-masthead').getAttribute('data-sk-collapsed'), null);
  assert.equal(await shown(tight, '#signin'), true);
  await tight.done();
  const wide = await open({
    width: 1280,
    scenario: 'solonAction',
    arg: { signin: { foldPriority: 1 } },
  });
  assert.deepEqual(await folded(wide), []);
  await wide.done();
});

test('5: fold heading colour, the narrow gap, the language fonts', async () => {
  const head =
    '<style>.sk-masthead { --sk-fold-heading-color: rgb(120, 120, 120); --sk-masthead-gap-narrow: 4px;' +
    ' --sk-locale-switch-font: 400 12px / 1 monospace; --sk-locale-group-label-font: monospace }</style>';
  const phone = await open({ width: 360, scenario: 'solon', head });
  assert.equal(await style(phone, '.sk-masthead-row', 'columnGap'), '4px');
  await openSheet(phone);
  assert.equal(
    await style(phone, `${sheet} .sk-nav-group--fold > summary h2`, 'color'),
    'rgb(120, 120, 120)',
  );
  await phone.done();
  const wide = await open({ width: 1440, scenario: 'heidiBar', head, path: '/fr/chat' });
  const font = await style(wide, '.sk-locale-switch > summary', 'fontFamily');
  assert.equal(font, 'monospace');
  assert.equal(await style(wide, '.sk-locale-switch > summary', 'fontSize'), '12px');
  await wide.locator('.sk-locale-switch > summary').click();
  assert.equal(await style(wide, '.sk-locale-group-label', 'fontFamily'), 'monospace');
  await wide.done();
});
