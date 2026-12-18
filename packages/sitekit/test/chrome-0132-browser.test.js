/* global window, document, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.13.2, item by item (1–9 in the CHANGELOG). Every page is the fixture in
// test/fixtures/chrome-0132.jsx, served from a real origin.

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-0132.jsx', import.meta.url))],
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

test('1, 3: the sheet actions carry no extra rule at 360; the actions gap is a token', async () => {
  const page = await open({ width: 360, scenario: 'solon' });
  await openSheet(page);
  const actions = `${sheet} .sk-grouped-actions--sheet`;
  assert.equal(await style(page, actions, 'borderTopWidth'), '0px', 'no second hairline');
  assert.equal(await style(page, actions, 'paddingTop'), '0px');
  assert.equal(await style(page, actions, 'marginTop'), '20px', 'its own 1.25rem, as above 380px');
  await page.done();
  const gaps = await open({
    width: 390,
    scenario: 'solon',
    head: '<style>:root { --sk-actions-gap: 24px; --sk-actions-gap-narrow: 4px }</style>',
  });
  assert.equal(await style(gaps, '.sk-account-actions', 'columnGap'), '24px');
  await gaps.setViewportSize({ width: 360, height: 800 });
  assert.equal(await style(gaps, '.sk-account-actions', 'columnGap'), '4px');
  await gaps.done();
  const plain = await open({ width: 390, scenario: 'solon' });
  assert.equal(await style(plain, '.sk-account-actions', 'columnGap'), '8px');
  await plain.done();
});

test('2: folded section labels can be small caps', async () => {
  const page = await open({
    width: 390,
    scenario: 'solon',
    head:
      '<style>:root { --sk-fold-heading-transform: uppercase; --sk-fold-heading-size: 13px;' +
      ' --sk-fold-heading-tracking: 1px; --sk-fold-heading-weight: 700 }</style>',
  });
  await openSheet(page);
  const h2 = `${sheet} .sk-nav-group--fold > summary > h2`;
  assert.equal(await style(page, h2, 'textTransform'), 'uppercase');
  assert.equal(await style(page, h2, 'fontSize'), '13px');
  assert.equal(await style(page, h2, 'letterSpacing'), '1px');
  assert.equal(await style(page, h2, 'fontWeight'), '700');
  await page.done();
  const plain = await open({ width: 390, scenario: 'solon' });
  await openSheet(plain);
  assert.equal(await style(plain, h2, 'textTransform'), 'none');
  assert.equal(await style(plain, h2, 'fontWeight'), '600');
  await plain.done();
});

test('4, 5: the menu button draws its icon; its box is a token', async () => {
  const page = await open({ width: 390, scenario: 'ocSheet', arg: { menuLabelStyle: 'text' } });
  assert.doesNotMatch(await page.locator(summary).innerText(), /[☰✕]/);
  const icon = (state) => page.locator(`${summary} .sk-menu-${state} svg.sk-menu-icon`);
  const drawn = await icon('closed').evaluate((svg) => {
    const path = svg.querySelector('path');
    const s = getComputedStyle(path);
    const r = svg.getBoundingClientRect();
    const b = path.getBBox();
    return {
      box: [r.width, r.height],
      lines: [b.width, b.height],
      stroke: s.stroke === getComputedStyle(svg.closest('summary')).color,
      width: s.strokeWidth,
    };
  });
  // 0.13.3: a 14px box, the viewBox cropped to the lines (as wide as the ☰ it replaced).
  assert.deepEqual(drawn, { box: [14, 14], lines: [18, 14], stroke: true, width: '1.75px' });
  assert.equal(await icon('open').count(), 1, 'Close draws a cross');
  await openSheet(page);
  assert.equal(await page.locator(`${sheet} .sk-sheet-close svg.sk-menu-icon`).count(), 1);
  assert.equal(await style(page, summary, 'borderTopWidth'), '1px', 'a box by default');
  await page.done();
  const bare = await open({
    width: 390,
    scenario: 'ocSheet',
    head: '<style>:root { --sk-menu-button-border: 0; --sk-menu-button-bg: rgb(1, 2, 3); --sk-menu-button-radius: 0px }</style>',
  });
  assert.equal(await style(bare, summary, 'borderTopWidth'), '0px');
  assert.equal(await style(bare, summary, 'backgroundColor'), 'rgb(1, 2, 3)');
  assert.equal(await style(bare, summary, 'borderTopLeftRadius'), '0px');
  await bare.done();
});

test('6, 7: the primary group can show its heading; the sheet heading weight', async () => {
  const page = await open({
    width: 390,
    scenario: 'ocSheet',
    arg: { primaryHeading: true },
    head: '<style>:root { --sk-sheet-heading-weight: 650 }</style>',
  });
  await openSheet(page);
  const primary = `${sheet} .sk-nav-group--primary > h2`;
  assert.equal(await page.locator(primary).innerText(), 'PRODUCT');
  assert.equal(await style(page, primary, 'fontWeight'), '650');
  const other = `${sheet} .sk-nav-groups .sk-nav-group h2`;
  assert.equal(await style(page, other, 'fontWeight'), '650');
  await page.done();
  const plain = await open({ width: 390, scenario: 'ocSheet' });
  await openSheet(plain);
  assert.equal(await plain.locator(primary).count(), 0, 'no heading by default');
  assert.equal(await style(plain, other, 'fontWeight'), '700', 'the heading as before');
  await plain.done();
});

test("8: sheetActionsPlacement 'bottom' pins the actions to the sheet's foot", async () => {
  const page = await open({
    width: 390,
    height: 600,
    scenario: 'ocSheet',
    arg: { sheetActionsPlacement: 'bottom' },
  });
  await openSheet(page);
  const actions = `${sheet} .sk-grouped-actions--bottom`;
  const scroller = page.locator(sheet);
  assert.ok(
    await scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 100),
    'the sheet scrolls',
  );
  for (const at of [0, 200, 100000]) {
    await scroller.evaluate((el, y) => el.scrollTo(0, y), at);
    await page.waitForTimeout(50);
    const b = await box(page, actions);
    assert.ok(Math.abs(b.y + b.height - 600) <= 1, `at the foot when scrolled to ${at}`);
  }
  const last = await page.locator(`${sheet} .sk-nav-groups a`).last().boundingBox();
  const b = await box(page, actions);
  assert.ok(last.y + last.height <= b.y, 'the last link clears the actions');
  assert.equal(await page.locator(`${sheet} #login`).isVisible(), true);
  await page.done();
});

test('9: tab bar: ink current, heights and lip, label weights, raised disc, badge node, shadow', async () => {
  const head =
    '<style>:root { --sk-tabbar-height: 64px; --sk-tabbar-compact-height: 56px; --sk-tab-lip: 8px;' +
    ' --sk-tab-lip-compact: 4px; --sk-tab-label-weight: 500; --sk-tab-label-weight-current: 600;' +
    ' --sk-tab-label-size-compact: 10px; --sk-tab-raised-size: 48px; --sk-tab-raised-size-compact: 44px;' +
    ' --sk-tab-raised-lift: 18px; --sk-tab-raised-shadow: 0 2px 6px rgb(0 0 0 / 0.2);' +
    ' --sk-tabbar-shadow: 0 -1px 8px rgb(0 0 0 / 0.1) }</style>';
  const page = await open({
    width: 390,
    scenario: 'tabbar',
    path: '/dashboard/cat',
    arg: { currentStyle: 'ink' },
    head,
  });
  const cat = page.locator('.sk-tab[aria-current="page"]');
  const home = page.locator('.sk-tab', { hasText: 'Home' });
  assert.equal(Math.round((await home.boundingBox()).height), 64);
  assert.equal(await cat.evaluate((el) => getComputedStyle(el, '::before').display), 'none');
  assert.equal(await cat.evaluate((el) => getComputedStyle(el).fontWeight), '600');
  assert.equal(await home.evaluate((el) => getComputedStyle(el).fontWeight), '500');
  assert.match(
    await cat.locator('.sk-tab-icon').evaluate((el) => getComputedStyle(el).transform),
    /^matrix\(1\.1, 0, 0, 1\.1/,
  );
  assert.equal(await style(page, '#cat-path', 'strokeWidth'), '2.25px');
  const raised = page.locator('.sk-tab--raised .sk-tab-icon');
  assert.equal((await raised.boundingBox()).width, 48);
  assert.equal(await raised.evaluate((el) => getComputedStyle(el).marginTop), '-18px');
  assert.equal(
    await raised.evaluate((el) => getComputedStyle(el).boxShadow),
    'rgba(0, 0, 0, 0.2) 0px 2px 6px 0px',
  );
  assert.notEqual(await style(page, '.sk-tabbar', 'boxShadow'), 'none');
  assert.equal(await page.locator('.sk-tab-badge #dot').count(), 1, 'a node as the badge');
  assert.match(await page.locator('.sk-tab', { hasText: 'Chat' }).innerText(), /new messages/);
  // Compact: 56px, a 4px lip, a smaller label and disc.
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  assert.equal(Math.round((await home.boundingBox()).height), 56);
  assert.equal(await home.evaluate((el) => getComputedStyle(el).paddingTop), '4px');
  assert.equal(await style(page, '.sk-tab-label', 'fontSize'), '10px');
  assert.equal((await raised.boundingBox()).width, 44);
  await page.done();
  // Defaults as in 0.13.1: the rule, 56px, no bar shadow.
  const plain = await open({ width: 390, scenario: 'tabbar', path: '/dashboard/cat' });
  const current = plain.locator('.sk-tab[aria-current="page"]');
  assert.equal(await current.evaluate((el) => getComputedStyle(el, '::before').display), 'block');
  assert.equal(Math.round((await plain.locator('.sk-tab').first().boundingBox()).height), 56);
  assert.equal(await style(plain, '.sk-tabbar', 'boxShadow'), 'none');
  assert.equal(
    await plain
      .locator('.sk-tab--raised .sk-tab-icon')
      .evaluate((el) => el.getBoundingClientRect().width),
    52,
  );
  await plain.done();
});

// heidi in French, every bar entry a fixed width so the fit is the same with
// any font: «Pour les organisations» 200px, the rest 120px, the menu 60px.
const FIXED =
  '<style>.sk-panel > summary, .sk-panel-link { width: 120px; justify-content: center;' +
  ' overflow: hidden; padding: 0 !important } .sk-panels > * { flex-shrink: 0 }' +
  ' [data-nav-orgs] { width: 200px !important }' +
  ' .sk-grouped-menu--narrow > summary { width: 60px; overflow: hidden }' +
  ' .sk-locale-switch > summary { width: 80px; overflow: hidden }</style>';
const folded = (page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-sk-folded]'), (el) => el.textContent),
  );
const shown = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0);

test('10: foldPriority folds the bar one entry at a time before it collapses; showFrom', async () => {
  // 1280–1440: the bar stays with «Pour les organisations» folded (>60px spare).
  for (const width of [1280, 1440]) {
    const page = await open({ width, scenario: 'heidiFr', head: FIXED, path: '/de/chat' });
    assert.deepEqual(await folded(page), ['Pour les organisations'], `${width}`);
    const header = page.locator('.sk-masthead');
    assert.equal(await header.getAttribute('data-sk-collapsed'), null, `${width}: bar kept`);
    assert.equal(await shown(page, '.sk-panels'), true);
    assert.equal(await shown(page, '[data-nav-orgs]'), false);
    assert.equal(await shown(page, summary), true, `${width}: the menu beside the bar`);
    assert.equal(await shown(page, '.sk-locale-switch'), true, `${width}: not the phone row`);
    assert.equal(
      await page
        .locator('.sk-nav-separator:has(+ [data-nav-orgs])')
        .evaluate((el) => getComputedStyle(el).display),
      'none',
      'its separator goes with it',
    );
    await page.done();
  }
  // Less room: «Tarifs» (priority 2) folds next, still no collapse.
  const tight = await open({ width: 1060, scenario: 'heidiFr', head: FIXED, path: '/de/chat' });
  assert.deepEqual(await folded(tight), ['Pour les organisations', 'Tarifs']);
  assert.equal(await tight.locator('.sk-masthead').getAttribute('data-sk-collapsed'), null);
  assert.equal(await shown(tight, '.sk-panels'), true);
  await tight.done();
  // Room for all: nothing folds, no menu.
  const roomy = await open({
    width: 1440,
    scenario: 'heidiFr',
    head: FIXED.replace('200px', '120px'),
    path: '/de/chat',
  });
  assert.deepEqual(await folded(roomy), []);
  assert.equal(await roomy.locator('.sk-masthead').getAttribute('data-sk-partial'), null);
  assert.equal(await shown(roomy, summary), false);
  await roomy.done();
  // showFrom 1500: «Accueil» from 1500px up, without script too.
  for (const [width, on] of [
    [1499, false],
    [1500, true],
  ]) {
    const page = await open({
      width,
      scenario: 'heidiFr',
      arg: {
        navItems: [
          { path: '', label: 'Accueil', showFrom: 1500, data: { 'data-nav-home': '' } },
          { path: 'chat', label: 'Chat' },
        ],
      },
      path: '/de/chat',
    });
    assert.equal(await shown(page, '[data-nav-home]'), on, `${width}`);
    await page.done();
  }
});

test('11: collapseAt N keeps the bar at exactly N, collapses below', async () => {
  const navItems = [{ path: 'chat', label: 'Chat' }];
  for (const [collapseAt, width, bar] of [
    [1024, 1024, true],
    [1024, 1023, false],
    [1280, 1280, true],
    [1280, 1279, false],
  ]) {
    const page = await open({
      width,
      scenario: 'heidiFr',
      arg: { collapseAt, navItems },
      path: '/de/chat',
    });
    assert.equal(await shown(page, '.sk-panels'), bar, `collapseAt ${collapseAt} at ${width}`);
    await page.done();
  }
});

test('12: the sheet holds localesExtra and a sheetFooter', async () => {
  const page = await open({ width: 390, scenario: 'heidiFr', path: '/de/chat' });
  await openSheet(page);
  assert.equal(await shown(page, `${sheet} .sk-sheet-extra #appearance`), true);
  assert.equal(await shown(page, `${sheet} .sk-sheet-footer #sheet-foot`), true);
  await page.done();
});

const TOKENS =
  '<style>.sk-masthead { --sk-current-line-color: rgb(1, 1, 1); --sk-current-card-color: rgb(200, 0, 0);' +
  ' --sk-sheet-current-color: rgb(0, 150, 0); --sk-sheet-current-bg: rgb(0, 0, 200) }</style>';
test('13: the card outline and the sheet current have their own colours', async () => {
  const wide = await open({
    width: 1440,
    scenario: 'heidiFr',
    head: TOKENS,
    path: '/de/learn/dialects',
  });
  await wide.locator('.sk-panel[data-menu-learn] > summary').click();
  await wide.waitForTimeout(100);
  const card = '.sk-panel-cards > a[aria-current="page"]';
  assert.equal(await style(wide, card, 'borderTopColor'), 'rgb(200, 0, 0)');
  assert.equal(
    await style(wide, '.sk-panel > summary[aria-current="page"]', 'textDecorationColor'),
    'rgb(1, 1, 1)',
    'the bar keeps the line colour',
  );
  await wide.done();
  const phone = await open({
    width: 390,
    scenario: 'heidiFr',
    head: TOKENS,
    path: '/de/learn/dialects',
  });
  await openSheet(phone);
  const row = `${sheet} .sk-nav-group a[aria-current="page"]`;
  assert.equal(await style(phone, row, 'backgroundColor'), 'rgb(0, 0, 200)');
  assert.equal(await style(phone, row, 'backgroundColor', '::after'), 'rgb(0, 150, 0)');
  await phone.done();
});

test("14: barLocalesStyle 'switch', the list's width and size, codes, a filled current", async () => {
  const head =
    '<style>.sk-masthead { --sk-locale-list-width: 16rem; --sk-locale-link-size: 14px }</style>';
  const page = await open({ width: 1440, scenario: 'heidiFr', head, path: '/de/chat' });
  assert.equal(await page.locator('.sk-locale-row').count(), 0, 'no row of codes');
  assert.equal(await shown(page, '.sk-locale-switch'), true);
  await page.locator('.sk-locale-switch > summary').click();
  assert.equal(Math.round((await box(page, '.sk-locale-list')).width), 256);
  const fr = '.sk-locale-list a[hreflang="fr"]';
  assert.equal(await style(page, fr, 'fontSize'), '14px');
  assert.equal(await page.locator(`${fr} .sk-locale-code`).textContent(), 'FR');
  const current = '.sk-locale-list a[aria-current="true"]';
  assert.equal(await style(page, current, 'textDecorationLine'), 'none');
  assert.notEqual(await style(page, current, 'backgroundColor'), 'rgba(0, 0, 0, 0)');
  await page.done();
  // The default keeps the row of codes.
  const row = await open({
    width: 1440,
    scenario: 'heidiFr',
    arg: { barLocalesStyle: 'row' },
    path: '/de/chat',
  });
  assert.equal(await row.locator('.sk-locale-row').count(), 1);
  await row.done();
});

const VARS =
  '<style>.sk-masthead { --sk-nav-item-padding: 12px; --sk-nav-item-gap: 0px;' +
  ' --sk-nav-separator-height: 16px; --sk-nav-separator-margin: 8px;' +
  ' --sk-panel-link-hover-bg: rgb(9, 9, 9); --sk-masthead-gap: 8px; --sk-focus-width: 2px;' +
  ' --sk-focus-offset: 2px; --sk-sheet-row-padding: 10px; --sk-sheet-row-radius: 0px;' +
  ' --sk-sheet-row-divider: 1px solid rgb(5, 5, 5); --sk-sheet-row-blurb-size: 13px;' +
  ' --sk-sheet-row-blurb-leading: 20px; --sk-sheet-row-blurb-color: rgb(6, 6, 6) }</style>';
test('15: bar padding and gaps, link hover, row gap, focus ring, sheet rows', async () => {
  const page = await open({
    width: 1440,
    scenario: 'heidiFr',
    arg: {
      navItems: [
        { path: 'chat', label: 'Chat' },
        { path: 'plans', label: 'Tarifs', separatorBefore: true },
      ],
    },
    head: VARS,
    path: '/de/chat',
  });
  assert.equal(await style(page, '.sk-panel-link', 'paddingLeft'), '12px');
  assert.equal(await style(page, '.sk-panel > summary', 'paddingRight'), '12px');
  assert.equal(await style(page, '.sk-panels', 'columnGap'), '0px');
  assert.equal(await style(page, '.sk-nav-separator', 'height'), '16px');
  assert.equal(await style(page, '.sk-nav-separator', 'marginLeft'), '8px');
  assert.equal(await style(page, '.sk-masthead-row', 'columnGap'), '8px');
  await page.locator('.sk-panel-link').first().hover();
  assert.equal(await style(page, '.sk-panel-link', 'backgroundColor'), 'rgb(9, 9, 9)');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const s = getComputedStyle(el);
    return [el.matches(':focus-visible'), s.outlineWidth, s.outlineOffset];
  });
  assert.deepEqual(ring, [true, '2px', '2px']);
  await page.done();
  const phone = await open({ width: 390, scenario: 'heidiFr', head: VARS, path: '/de/chat' });
  await openSheet(phone);
  const rowLink = `${sheet} .sk-nav-group:has(.sk-nav-description) a`;
  assert.equal(await style(phone, rowLink, 'paddingTop'), '10px');
  assert.equal(await style(phone, rowLink, 'borderTopLeftRadius'), '0px');
  assert.equal(await style(phone, rowLink, 'borderBottom'), '1px solid rgb(5, 5, 5)');
  const blurb = `${sheet} .sk-nav-description`;
  assert.equal(await style(phone, blurb, 'fontSize'), '13px');
  assert.equal(await style(phone, blurb, 'lineHeight'), '20px');
  assert.equal(await style(phone, blurb, 'color'), 'rgb(6, 6, 6)');
  await phone.done();
});

test('16: a shut menu is display:none; the sheet still slides in', async () => {
  const wide = await open({ width: 1440, scenario: 'heidiFr', path: '/de/chat' });
  assert.equal(await style(wide, '.sk-panel:not([open]) > .sk-panel-sheet', 'display'), 'none');
  assert.equal(
    await style(wide, '.sk-locale-switch:not([open]) > .sk-locale-list', 'display'),
    'none',
  );
  await wide.done();
  const phone = await open({ width: 390, scenario: 'heidiFr', path: '/de/chat' });
  assert.equal(await style(phone, sheet, 'display'), 'none');
  await phone.locator(summary).click();
  assert.equal(await style(phone, sheet, 'animationName'), 'sk-sheet-in');
  assert.notEqual(await style(phone, sheet, 'display'), 'none');
  await phone.done();
});
