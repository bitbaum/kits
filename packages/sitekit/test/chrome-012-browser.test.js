/* global document, window, getComputedStyle, history, PointerEvent */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.12.0: the header, menus, footer and tab bar, item by item (A–W in the
// CHANGELOG). Every page is the fixture in test/fixtures/chrome-012.jsx,
// served from a real origin so history, anchors and navigation behave as on
// a site.

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let code;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/chrome-012.jsx', import.meta.url))],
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
  await context.route(`${ORIGIN}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: html(page) }),
  );
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (error) => errors.push(error.message));
  tab.show = async (name = scenario, value = arg) => {
    await tab.evaluate(([n, v]) => window.show(n, v), [name, value]);
    await tab.locator('.sk-masthead, .sk-tabbar').first().waitFor({ state: 'attached' });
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

test('A, C, D, K, W: the phone sheet is a modal that Back closes', async () => {
  const page = await open({ width: 390, scenario: 'links', banner: true });

  // D: the button says Menu (☰) while closed, Close (✕) while open. Since
  // 0.13.2 the icons are drawn (svg), so the visible text is the word alone.
  assert.match(await page.locator(summary).innerText(), /^Menu$/);
  assert.equal(await page.locator(summary).getAttribute('aria-expanded'), 'false');
  const entries = await page.evaluate(() => history.length);
  await openSheet(page);
  assert.match(await page.locator(summary).innerText(), /^Close$/);
  assert.equal(await page.locator(summary).getAttribute('aria-expanded'), 'true');

  // A: everything outside the menu is inert; the page cannot scroll.
  for (const selector of ['#banner', 'main', '.sk-footer', '.sk-brand', '.sk-skip'])
    assert.equal(
      await page.locator(selector).evaluate((el) => el.inert || !!el.closest('[inert]')),
      true,
      `${selector} inert`,
    );
  assert.equal(await page.locator(menu).evaluate((el) => !!el.closest('[inert]')), false);
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
    'hidden',
  );
  await page.mouse.move(100, 80);
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'the page behind does not scroll');

  // K: the sheet starts at the masthead's real bottom, under the banner.
  const row = await box(page, '.sk-masthead-row');
  const top = (await box(page, sheet)).y;
  assert.ok(Math.abs(top - (row.y + row.height)) <= 1, `sheet top ${top} under the bar`);
  assert.ok(top >= 48 + 60, 'the banner is not covered');

  // W: a close button inside the sheet, a backdrop, a short slide in.
  assert.equal(await page.locator(`${sheet} .sk-sheet-close`).isVisible(), true);
  assert.match(await page.locator(`${sheet} .sk-sheet-close`).innerText(), /Close/);
  assert.notEqual(await style(page, menu, 'content', '::after'), 'none');
  assert.notEqual(await style(page, menu, 'backgroundColor', '::after'), 'rgba(0, 0, 0, 0)');
  assert.equal(await style(page, sheet, 'animationName'), 'sk-sheet-in');

  // A: focus stays inside: 45 presses of Tab, none escapes, and the menu
  // button stays in the cycle.
  let escapes = 0;
  let onSummary = 0;
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press(i % 9 === 8 ? 'Shift+Tab' : 'Tab');
    const where = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        inside: !!el?.closest('.sk-grouped-menu--narrow'),
        summary: el?.tagName === 'SUMMARY',
      };
    });
    if (!where.inside) escapes++;
    if (where.summary) onSummary++;
  }
  assert.equal(escapes, 0, 'no Tab press leaves the open sheet');
  assert.ok(onSummary > 0, 'the menu button is reachable');

  // W: the close button closes it; A: everything is given back; C: no entry left.
  await page.locator(`${sheet} .sk-sheet-close`).click();
  await page.waitForTimeout(100);
  assert.equal(await page.locator(menu).getAttribute('open'), null);
  assert.equal(await page.locator('#banner').evaluate((el) => el.inert), false);
  assert.notEqual(
    await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
    'hidden',
  );
  assert.equal(await page.evaluate(() => !!history.state?.__sitekitSheet), false);

  // C: Back closes the open sheet and stays on the page.
  await openSheet(page);
  assert.equal(await page.evaluate(() => history.length), entries + 1, 'one entry for the sheet');
  await page.goBack();
  await page.waitForTimeout(100);
  assert.equal(await page.locator(menu).getAttribute('open'), null, 'Back closed the sheet');
  assert.equal(page.url(), `${ORIGIN}/pricing`);
  // Escape closes it too, and leaves no entry: the next Back leaves the page.
  await openSheet(page);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => !!history.state?.__sitekitSheet), false);

  // C: following a link from the sheet leaves no entry behind: Back from the
  // next page comes here, and Back again leaves.
  await openSheet(page);
  await page.locator(`${sheet} a[href="/why"]`).first().click();
  await page.waitForURL(`${ORIGIN}/why`);
  await page.goBack();
  assert.equal(page.url(), `${ORIGIN}/pricing`);
  assert.equal(await page.evaluate(() => !!history.state?.__sitekitSheet), false, 'no stray entry');
  await page.goBack();
  assert.equal(page.url(), `${ORIGIN}/start`);
  await page.done();

  // Reduced motion: no slide.
  const still = await open({ width: 390, scenario: 'links', context: { reducedMotion: 'reduce' } });
  await still.locator(summary).click();
  assert.equal(await style(still, sheet, 'animationName'), 'none');
  await still.done();

  // A: with a classic scrollbar (Playwright hides them unless told not to),
  // locking the page moves nothing.
  const scrolling = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  try {
    const bar = await open({ width: 1000, scenario: 'links', via: scrolling });
    const gap = await bar.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
    const before = await box(bar, '.sk-account-actions');
    const frame = await box(bar, '.sk-masthead');
    await openSheet(bar);
    const after = await box(bar, '.sk-masthead');
    assert.equal(
      Math.round(after.width),
      Math.round(frame.width),
      `width kept (scrollbar ${gap}px)`,
    );
    // D: Close is no wider than Menu, so nothing beside the button moves.
    const lockedAt = await box(bar, '.sk-account-actions');
    assert.equal(Math.round(lockedAt.x), Math.round(before.x), 'nothing shifts');
    await bar.done();
  } finally {
    await scrolling.close();
  }
});

test('B: focus leaving an open panel or menu closes it', async () => {
  const page = await open({ width: 1280, scenario: 'panels' });
  const act = page.locator('.sk-panel').first();
  await act.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await act.getAttribute('open'), '');
  await page.keyboard.press('Tab'); // into the panel: stays open
  assert.equal(await act.getAttribute('open'), '');
  // Focus moving into a host's own layer (a portal dropdown) keeps it open.
  await page.locator('#portal-item').focus();
  assert.equal(await act.getAttribute('open'), '', 'a portal layer keeps the panel open');
  await act.locator('summary').focus();
  await page.locator('#content-link').focus();
  assert.equal(await act.getAttribute('open'), null, 'focus left the panel, so it closed');
  await page.show('dropdown');
  await page.setViewportSize({ width: 390, height: 800 });
  const dropdown = page.locator('.sk-grouped-menu');
  await dropdown.locator('summary').click();
  await page.locator('#content-link').focus();
  assert.equal(await dropdown.getAttribute('open'), null, 'the dropdown closed too');
  await page.done();
});

test('E, O: the current page is underlined, hover differs, data attributes pass through', async () => {
  const page = await open({ width: 1280, scenario: 'links' });
  const nav = '.sk-desktop-nav--links';
  // O: two items to one page: both render, the first is current.
  assert.equal(await page.locator(`${nav} a[href="/pricing"]`).count(), 2);
  assert.equal(await page.locator(`${nav} [aria-current="page"]`).count(), 1);
  assert.equal(await page.locator(`${nav} [aria-current="page"]`).innerText(), 'Pricing');
  const current = `${nav} [aria-current="page"]`;
  assert.match(await style(page, current, 'textDecorationLine'), /underline/);
  const why = page.locator(`${nav} a[href="/why"]`);
  const rest = await why.evaluate((el) => getComputedStyle(el).color);
  await why.hover();
  assert.notEqual(await why.evaluate((el) => getComputedStyle(el).color), rest, 'hover colour');
  assert.doesNotMatch(
    await why.evaluate((el) => getComputedStyle(el).textDecorationLine),
    /underline/,
  );

  // Footer: the first link to the page is current and underlined; hover;
  // a focus ring from the keyboard; O: the data attribute is on the anchor.
  const footerCurrent = '.sk-footer [aria-current="page"]';
  assert.equal(await page.locator(footerCurrent).count(), 1);
  assert.equal(await page.locator(footerCurrent).innerText(), 'Pricing');
  assert.match(await style(page, footerCurrent, 'textDecorationLine'), /underline/);
  const report = page.locator('.sk-footer a[data-report="footer"]');
  assert.equal(await report.getAttribute('href'), '/support');
  await page.locator('.sk-footer a[href="/about"]').focus();
  await page.keyboard.press('Tab');
  assert.equal(await report.evaluate((el) => el === document.activeElement), true);
  assert.equal(await report.evaluate((el) => getComputedStyle(el).outlineStyle), 'solid');
  // A product enhances the link with a delegated listener; the href stays.
  await page.evaluate(() =>
    document.addEventListener('click', (event) => {
      const link = event.target.closest('[data-report]');
      if (!link) return;
      event.preventDefault();
      window.reported = link.dataset.report;
    }),
  );
  await report.click();
  assert.equal(await page.evaluate(() => window.reported), 'footer');

  // Forced colours keep the mark, in Highlight.
  await page.emulateMedia({ forcedColors: 'active' });
  assert.match(await style(page, current, 'textDecorationLine'), /underline/);
  const highlight = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'Highlight';
    document.body.append(probe);
    return getComputedStyle(probe).color;
  });
  assert.equal(await style(page, current, 'textDecorationColor'), highlight);
  await page.emulateMedia({ forcedColors: 'none' });

  // The sheet: the primary 'Pricing' is current, the same page in another
  // group is not marked twice; O: the nav item's data attribute.
  await page.show('links');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(summary).click();
  assert.equal(await page.locator(`${sheet} [aria-current="page"]`).count(), 1);
  assert.match(
    await style(page, `${sheet} [aria-current="page"] .sk-nav-link-label`, 'textDecorationLine'),
    /underline/,
  );
  assert.equal(
    await page.locator(`${sheet} a[data-report="nav"]`).getAttribute('href'),
    '/support',
  );
  await page.done();

  const panels = await open({ width: 1280, scenario: 'panels', path: '/pricing' });
  // S: the flat items render as links beside the section buttons.
  assert.deepEqual(await panels.locator('.sk-panels > a.sk-panel-link').allInnerTexts(), [
    'Pricing',
    'Blog',
  ]);
  assert.equal(await panels.locator('.sk-panel-link').first().isVisible(), true);
  const pricing = '.sk-panels > a.sk-panel-link[aria-current="page"]';
  assert.match(await style(panels, pricing, 'textDecorationLine'), /underline/);
  const lastButton = await box(panels, '.sk-panel:last-of-type > summary');
  assert.ok((await box(panels, pricing)).x > lastButton.x, 'links after the sections');
  await panels.done();
});

test('F: a translucent, blurred masthead keeps the phone sheet full height', async () => {
  const page = await open({
    width: 390,
    scenario: 'links',
    head: '<style>.sk-masthead { --sk-masthead-bg: rgb(255 255 255 / 0.85); --sk-masthead-blur: blur(12px) }</style>',
  });
  assert.equal(await style(page, '.sk-masthead', 'backgroundColor'), 'rgba(255, 255, 255, 0.85)');
  assert.equal(await style(page, '.sk-masthead', 'backdropFilter', '::before'), 'blur(12px)');
  await openSheet(page);
  const sheetBox = await box(page, sheet);
  assert.ok(sheetBox.y + sheetBox.height >= 799, 'the sheet still reaches the bottom');
  await page.done();
  // Default: opaque, no blur, as before.
  const plain = await open({ width: 390, scenario: 'links' });
  assert.equal(await style(plain, '.sk-masthead', 'backdropFilter', '::before'), 'none');
  await plain.done();
});

test('G: at 360px the actions stay in the bar in the sheet modes', async () => {
  const page = await open({ width: 360, scenario: 'links' });
  assert.equal(await page.locator('.sk-account-actions #signin').isVisible(), true);
  assert.equal(await page.locator(summary).isVisible(), true);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  const actions = await box(page, '.sk-account-actions');
  assert.ok(actions.x + actions.width <= (await box(page, summary)).x + 1, 'actions before Menu');
  // The dropdown ('sheet') still moves them into the menu.
  await page.show('dropdown');
  assert.equal(await page.locator('.sk-account-actions #signin').isVisible(), false);
  await page.done();
});

test('H: a compact footer on a fine pointer, 44px on a finger, heading variables', async () => {
  const page = await open({
    width: 1280,
    scenario: 'links',
    head: '<style>.sk-footer { --sk-footer-heading-size: 1rem; --sk-footer-heading-weight: 700 }</style>',
  });
  const links = page.locator('.sk-footer-group:first-child a');
  const boxes = await Promise.all((await links.all()).map((link) => link.boundingBox()));
  for (const b of boxes) assert.ok(b.height >= 24 && b.height <= 32, `target ${b.height}px`);
  for (let i = 1; i < boxes.length; i++) {
    const pitch = boxes[i].y - boxes[i - 1].y;
    assert.ok(pitch >= 28 && pitch <= 32, `pitch ${pitch}px`);
  }
  assert.equal(await style(page, '.sk-footer-group h2', 'fontSize'), '16px');
  assert.equal(await style(page, '.sk-footer-group h2', 'fontWeight'), '700');
  await page.done();
  const touch = await open({
    width: 390,
    scenario: 'links',
    context: { hasTouch: true, isMobile: true },
  });
  for (const link of await touch.locator('.sk-footer-group a').all())
    assert.ok((await link.boundingBox()).height >= 43.5, 'a finger gets 44px');
  await touch.done();
});

test('I, Q (RTL): the primary chevron, mirrored; arrows and the skip link right to left', async () => {
  const page = await open({ width: 390, scenario: 'links' });
  await page.locator(summary).click();
  const link = `${sheet} .sk-nav-group--chevron a`;
  const label = await box(page, `${link} .sk-nav-link-label`);
  const chevron = await box(page, `${link} .sk-nav-chevron`);
  assert.ok(chevron.x > label.x + label.width, 'the chevron follows the label');
  assert.equal(await style(page, `${link} .sk-nav-chevron`, 'transform'), 'none');
  await page.done();

  const rtl = await open({ width: 390, scenario: 'links', dir: 'rtl' });
  await rtl.locator(summary).click();
  const rLabel = await box(rtl, `${link} .sk-nav-link-label`);
  const rChevron = await box(rtl, `${link} .sk-nav-chevron`);
  assert.ok(rChevron.x + rChevron.width < rLabel.x, 'the chevron follows the label leftwards');
  assert.match(await style(rtl, `${link} .sk-nav-chevron`, 'transform'), /^matrix\(-1/);
  await rtl.keyboard.press('Escape');
  await rtl.setViewportSize({ width: 1280, height: 800 });
  await rtl.show('panels');
  // 0.13.2: a shut panel's content is display:none, so it is opened to be measured.
  await rtl.locator('.sk-panel:has(.sk-panel-title) > summary').first().click();
  assert.match(await style(rtl, '.sk-panel-title .sk-arrow', 'transform'), /^matrix\(-1/);
  await rtl.keyboard.press('Escape');
  await rtl.evaluate(() => document.activeElement?.blur());
  await rtl.keyboard.press('Tab');
  const skip = await box(rtl, '.sk-skip');
  assert.ok(skip.x + skip.width >= 1280 - 17, 'the skip link starts at the right');
  await rtl.done();
});

test('J: an anchor lands below the sticky masthead', async () => {
  const page = await open({ width: 1280, scenario: 'links' });
  await page.locator('#content-link').click();
  await page.waitForTimeout(150);
  const header = await box(page, '.sk-masthead');
  const target = await box(page, '#target');
  assert.ok(
    target.y >= header.y + header.height - 1,
    `target at ${target.y}, bar ends ${header.height}`,
  );
  await page.done();
});

test('L: arrow keys move between section buttons, mirrored right to left', async () => {
  const keys = async (page, steps) => {
    await page.locator('.sk-panel > summary').first().focus();
    const seen = [];
    for (const key of steps) {
      await page.keyboard.press(key);
      seen.push(await page.evaluate(() => document.activeElement.textContent.replace('▾', '')));
    }
    return seen;
  };
  const page = await open({ width: 1280, scenario: 'panels' });
  assert.deepEqual(await keys(page, ['ArrowRight', 'End', 'Home', 'ArrowLeft']), [
    'Library',
    'About',
    'Act',
    'About',
  ]);
  await page.done();
  const rtl = await open({ width: 1280, scenario: 'panels', dir: 'rtl' });
  assert.deepEqual(await keys(rtl, ['ArrowLeft', 'ArrowRight']), ['Library', 'Act']);
  await rtl.done();
});

test('M, U: a row that does not fit collapses to the menu; collapseAt', async () => {
  for (const scenario of ['germanLinks', 'germanPanels'])
    for (const width of [1101, 1200, 1300]) {
      // A frame as wide as the screen, so a wider screen gives the row room.
      const page = await open({
        width,
        scenario,
        path: '/leitfaeden',
        head: '<style>.sk-masthead { --sk-width: 100% }</style>',
      });
      assert.equal(
        await page.locator('.sk-masthead').getAttribute('data-sk-collapsed'),
        '',
        `${scenario} collapses at ${width}`,
      );
      assert.equal(await page.locator(summary).isVisible(), true, `menu at ${width}`);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
      );
      await page.locator(summary).click();
      assert.equal(await page.locator(sheet).isVisible(), true, `the sheet opens at ${width}`);
      await page.keyboard.press('Escape');
      // Wide enough again: the row comes back.
      await page.setViewportSize({ width: 2200, height: 800 });
      await page.waitForTimeout(150);
      assert.equal(
        await page.locator('.sk-masthead').getAttribute('data-sk-collapsed'),
        null,
        `${scenario} back to the row at 2200`,
      );
      await page.done();
    }
  const short = await open({ width: 1101, scenario: 'shortPanels' });
  assert.equal(await short.locator('.sk-masthead').getAttribute('data-sk-collapsed'), null);
  assert.equal(await short.locator('.sk-panels').isVisible(), true);
  await short.done();

  // U: collapseAt 1024 keeps the row to 1024px; 1280 collapses up to 1280px.
  for (const [scenario, width, row] of [
    ['links', 1060, false],
    ['collapse1024', 1060, true],
    ['collapse1024', 1000, false],
    ['collapse1280', 1200, false],
    ['collapse1280', 1300, true],
  ]) {
    const page = await open({ width, scenario });
    assert.equal(
      await page.locator('.sk-desktop-nav--links').isVisible(),
      row,
      `${scenario} ${width}`,
    );
    assert.equal(await page.locator(summary).isVisible(), !row, `${scenario} ${width} menu`);
    if (!row) {
      await openSheet(page);
      const top = (await box(page, sheet)).y;
      const bar = await box(page, '.sk-masthead-row');
      assert.ok(Math.abs(top - (bar.y + bar.height)) <= 1, `${scenario} sheet under the bar`);
    }
    await page.done();
  }
});

test('N, T: search at every width, centred on request; languages as hreflang links', async () => {
  for (const width of [390, 1280]) {
    const page = await open({ width, scenario: 'search' });
    const search = page.locator('.sk-masthead-row > search.sk-search #q');
    assert.equal(await search.isVisible(), true, `search at ${width}`);
    // Before the actions; on a phone they may have moved to the menu (Y), so
    // before the menu button then.
    const after = (await page.locator('.sk-account-actions').isVisible())
      ? '.sk-account-actions'
      : '.sk-masthead details > summary';
    assert.ok((await search.boundingBox()).x < (await page.locator(after).last().boundingBox()).x);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    await page.done();
  }
  const center = await open({ width: 1440, scenario: 'search', arg: 'center' });
  const field = await box(center, '.sk-search');
  const nav = await box(center, '.sk-desktop-nav--links');
  const actions = await box(center, '.sk-account-actions');
  assert.ok(field.width >= 300, `a wide field (${field.width}px)`);
  assert.ok(field.x >= nav.x + nav.width && field.x + field.width <= actions.x, 'between');
  await center.done();

  const page = await open({ width: 390, scenario: 'links' });
  for (const where of [sheet, '.sk-footer'])
    assert.deepEqual(
      await page
        .locator(`${where} .sk-locales a`)
        .evaluateAll((links) =>
          links.map((a) => [a.getAttribute('hreflang'), a.getAttribute('aria-current')]),
        ),
      [
        ['en', 'true'],
        ['de', null],
      ],
      where,
    );
  await page.locator(summary).click();
  assert.equal(await page.locator(`${sheet} .sk-locales a[hreflang="de"]`).isVisible(), true);
  await page.done();
});

test('P: the tab bar: a button tab, a badge, a raised action, covers, the keyboard', async () => {
  const without = await open({ width: 390, scenario: 'tabbarPlain' });
  const plain = await Promise.all(
    ['.sk-tab:nth-child(2) .sk-tab-icon', '.sk-tab:nth-child(2) .sk-tab-label'].map((s) =>
      box(without, s),
    ),
  );
  const plainBar = await box(without, '.sk-tabbar');
  await without.done();
  const page = await open({ width: 390, scenario: 'tabbar' });
  // covers: 'inbox/1' marks the Chat tab.
  assert.equal(
    await page.locator('.sk-tab[aria-current="page"] .sk-tab-label').innerText(),
    'Chat',
  );
  // The badge is read as its label and moves nothing.
  assert.equal(await page.locator('.sk-tab-badge').isVisible(), true);
  assert.equal(await page.getByRole('link', { name: /^Chat\W+3 unread$/ }).count(), 1);
  const badged = await Promise.all(
    ['.sk-tab:nth-child(2) .sk-tab-icon', '.sk-tab:nth-child(2) .sk-tab-label'].map((s) =>
      box(page, s),
    ),
  );
  assert.deepEqual(badged, plain, 'nothing shifts for the badge');
  // The raised centre action is a button, above the bar, the bar no taller.
  const raised = page.locator('button.sk-tab--raised');
  assert.equal(await raised.locator('.sk-tab-label').innerText(), 'Write');
  const raisedIcon = await raised.locator('.sk-tab-icon').boundingBox();
  const bar = await box(page, '.sk-tabbar');
  assert.ok(raisedIcon.y < bar.y, 'raised above the bar');
  assert.equal(Math.round(bar.height), Math.round(plainBar.height), 'the bar is no taller');
  await raised.click();
  assert.equal(await page.evaluate(() => window.composed), 1);
  // Safe areas on every side.
  const rule = await page.evaluate(() =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((r) => r.selectorText === '.sk-tabbar')
      .map((r) => r.cssText)
      .join(' '),
  );
  for (const side of ['left', 'right', 'bottom'])
    assert.match(rule, new RegExp(`safe-area-inset-${side}`), side);
  // The on-screen keyboard: the bar steps aside while a field has focus.
  await page.locator('#field').focus();
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 400 });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(250);
  assert.equal(await style(page, '.sk-tabbar', 'visibility'), 'hidden');
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(250);
  assert.equal(await style(page, '.sk-tabbar', 'visibility'), 'visible');
  await page.done();
});

test('Q: print hides the chrome; safe areas on the masthead and the sheet', async () => {
  const page = await open({ width: 390, scenario: 'links' });
  await page.locator(summary).click();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ media: 'print' });
  for (const selector of ['.sk-masthead', '.sk-skip'])
    assert.equal(await style(page, selector, 'display'), 'none', selector);
  assert.equal(await page.locator('main').isVisible(), true);
  await page.emulateMedia({ media: 'screen' });
  const rules = await page.evaluate(() =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .map((r) => r.cssText)
      .join('\n'),
  );
  assert.match(
    rules,
    /\.sk-masthead > \.sk-shell-frame \{[^}]*safe-area-inset-left[^}]*safe-area-inset-right/,
  );
  assert.match(rules, /\.sk-grouped-menu--narrow \.sk-grouped-panel \{[^}]*safe-area-inset-bottom/);
  await page.show('tabbar');
  await page.emulateMedia({ media: 'print' });
  assert.equal(await style(page, '.sk-tabbar', 'display'), 'none');
  await page.done();
});

test('R: hoverOpen opens panels for a mouse only, with Radix timings', async () => {
  const page = await open({ width: 1280, scenario: 'panels' });
  const [act, library] = [page.locator('.sk-panel').nth(0), page.locator('.sk-panel').nth(1)];
  const centre = async (locator) => {
    const b = await locator.locator('summary').boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  await page.mouse.move(...(await centre(act)));
  await page.waitForTimeout(60);
  assert.equal(await act.getAttribute('open'), null, 'not at once');
  await page.waitForTimeout(400);
  assert.equal(await act.getAttribute('open'), '', 'open after resting');
  await page.mouse.move(...(await centre(library)));
  await page.waitForTimeout(60);
  assert.equal(await library.getAttribute('open'), '', 'switches without delay');
  assert.equal(await act.getAttribute('open'), null);
  await page.mouse.move(640, 790);
  await page.waitForTimeout(40);
  assert.equal(await library.getAttribute('open'), '', 'a grace period before closing');
  await page.waitForTimeout(400);
  assert.equal(await library.getAttribute('open'), null, 'closed after leaving');
  // Touch: nothing opens on a pointer that is not a mouse.
  await act.evaluate((el) =>
    el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' })),
  );
  await page.waitForTimeout(400);
  assert.equal(await act.getAttribute('open'), null, 'touch does not hover-open');
  await page.done();
});

test('V: the footer brand as a column, a slot under it, the last group as a row', async () => {
  const page = await open({ width: 1280, scenario: 'footerColumns' });
  const about = await box(page, '.sk-footer-about');
  const groups = await Promise.all(
    (await page.locator('.sk-footer-group').all()).map((g) => g.boundingBox()),
  );
  for (const g of groups) assert.ok(Math.abs(g.y - about.y) <= 1, 'one row with the brand');
  assert.ok(about.x < groups[0].x && about.width <= groups[0].width + 2, 'brand is a column');
  const social = await box(page, '.sk-footer-brand-extra #social');
  assert.ok(social.y > (await box(page, '.sk-footer-brand')).y, 'the slot is under the brand');
  await page.setViewportSize({ width: 390, height: 800 });
  const [terms, privacy] = await Promise.all(
    ['a[href="/terms"]', 'a[href="/privacy"]'].map((s) => box(page, `.sk-footer ${s}`)),
  );
  assert.equal(Math.round(terms.y), Math.round(privacy.y), 'legal links on one row');
  await page.done();
});

test('X: sibling hosts open in the same tab, every other outside link in a new one', async () => {
  const page = await open({ width: 390, scenario: 'siblings' });
  for (const where of [sheet, '.sk-footer']) {
    const link = (href) => page.locator(`${where} a[href="${href}"]`);
    for (const href of ['https://studio.orangecat.ch/', 'https://orangecat.ch/blog']) {
      assert.equal(await link(href).getAttribute('target'), null, `${href} same tab`);
      assert.equal(await link(href).getAttribute('rel'), 'noopener', href);
    }
    for (const href of ['https://example.org/', 'https://notorangecat.ch/']) {
      assert.equal(await link(href).getAttribute('target'), '_blank', `${href} new tab`);
      assert.equal(await link(href).getAttribute('rel'), 'noopener noreferrer', href);
    }
  }
  await page.done();
});

test('Y: actions that do not fit move into the menu; the language switch is one control', async () => {
  const codes = ['/signin', '/en', '/de', '/fr'];
  for (const style of ['flat', 'sheet', 'links'])
    for (const width of [360, 390, 414]) {
      const page = await open({ width, scenario: 'studio', arg: style });
      const where = `${style} at ${width}`;
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `no sideways scroll, ${where}`,
      );
      // Every control in the bar is whole and on the screen.
      for (const control of await page
        .locator(
          '.sk-masthead-row > :not(.sk-brand) :is(a, summary):visible, .sk-masthead-row > details > summary:visible',
        )
        .all()) {
        const b = await control.boundingBox();
        assert.ok(b.x >= 0 && b.x + b.width <= width + 0.5, `a control is cut off, ${where}`);
      }
      // The brand's mark is whole: only its name gives up room.
      const mark = await box(page, '.sk-brand > svg');
      const brand = await box(page, '.sk-brand');
      assert.ok(brand.width >= mark.width - 0.5, `the mark is not clipped, ${where}`);
      // Every action is reachable: in the bar, or in the menu once opened.
      const inBar = await page
        .locator('.sk-account-actions a:visible')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      if (inBar.length < codes.length) {
        await page.locator('.sk-masthead details > summary:visible').last().click();
        await page.waitForTimeout(250);
      }
      for (const href of codes)
        assert.equal(
          (await page.locator(`.sk-masthead a[href="${href}"]:visible`).count()) > 0,
          true,
          `${href} reachable, ${where}`,
        );
      await page.done();
    }
  // A wide screen keeps them in the bar.
  const wide = await open({ width: 1280, scenario: 'studio', arg: 'flat' });
  assert.equal(await wide.locator('.sk-account-actions a:visible').count(), 4);
  await wide.done();

  // The locales slot in the bar: one compact control, no script needed.
  const page = await open({ width: 390, scenario: 'studioLocales' });
  const control = page.locator('.sk-masthead-row > .sk-locale-switch');
  // 0.13.1: the chevron is drawn (svg), no longer a ▾ character.
  assert.match(await control.locator('summary').innerText(), /EN$/);
  assert.equal(await control.locator('summary svg.sk-chevron').count(), 1);
  assert.ok((await control.boundingBox()).width <= 80, 'compact');
  await control.locator('summary').click();
  assert.deepEqual(
    await control
      .locator('a:visible')
      .evaluateAll((links) => links.map((a) => a.getAttribute('hreflang'))),
    ['en', 'de', 'fr'],
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await page.done();
});

test("C off by default; the pinned control stays in the sheet's Tab cycle", async () => {
  const page = await open({ width: 390, scenario: 'noBack' });
  const entries = await page.evaluate(() => history.length);
  await openSheet(page);
  assert.equal(await page.evaluate(() => history.length), entries, 'no entry without backCloses');
  await page
    .locator('.sk-grouped-menu--narrow .sk-sheet-close, .sk-grouped-menu > summary')
    .first()
    .click();
  await page.show('pinnedSheet');
  await openSheet(page);
  const reached = new Set();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    reached.add(await page.evaluate(() => document.activeElement?.id || ''));
  }
  assert.ok(reached.has('sos'), 'Tab reaches the pinned control while the sheet is open');
  await page.done();
});
