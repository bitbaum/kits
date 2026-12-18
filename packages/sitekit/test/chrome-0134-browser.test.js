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

/** The page before any script has measured: hydration after `hydrate` ms, or never. */
async function firstPaint({
  width,
  hydrate,
  collapse = '',
  fit = 0,
  menu = '',
  from = '',
  locales = 0,
}) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.route(`${ORIGIN}/**`, (route) =>
    route.request().url().endsWith('/app.js')
      ? route.fulfill({ contentType: 'text/javascript', body: code })
      : route.request().url().endsWith('/late.woff2')
        ? route.fulfill({ contentType: 'font/woff2', body: font })
        : route.fulfill({ contentType: 'text/html', body: html }),
  );
  const page = await context.newPage();
  await page.goto(
    `${ORIGIN}/fr/chat?hydrate=${hydrate}&change=0&collapse=${collapse}&fit=${fit}&menu=${menu}&from=${from}&locales=${locales}`,
  );
  await page.evaluate(() => document.fonts.ready);
  page.close = () => context.close();
  return page;
}

/** Where the bar's parts are, and whether the script has measured yet. */
const boxes = (page) =>
  page.evaluate(() => {
    const row = document.querySelector('.sk-masthead-row');
    const menu = row.querySelector(':scope > .sk-grouped-menu--narrow');
    const actions = row.querySelector(':scope > .sk-account-actions');
    const edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    const parts = {
      brand: rect(row.querySelector(':scope > .sk-brand')),
      actions: rect(actions),
      menu: rect(menu),
    };
    for (const el of actions.children) parts[el.id] = rect(el);
    // Lines of text in an element (rows of its text boxes).
    const lines = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return new Set(Array.from(range.getClientRects(), (r) => Math.round(r.top))).size;
    };
    const inner = [menu, ...menu.querySelectorAll('summary, summary *')].filter(
      (el) => el.getClientRects().length,
    );
    return {
      measured: document.querySelector('.sk-masthead').hasAttribute('data-sk-fold'),
      over: Math.max(...Array.from(row.children, (el) => el.getBoundingClientRect().right)) - edge,
      page: document.documentElement.scrollWidth,
      // Taller than its min-height only if something wrapped.
      rowGrew: row.getBoundingClientRect().height - parseFloat(getComputedStyle(row).minHeight),
      // The Menu button and everything in it, inside the screen, not squeezed.
      menuOnScreen: inner.every(
        (el) =>
          el.getBoundingClientRect().left >= 0 &&
          el.getBoundingClientRect().right <= window.innerWidth,
      ),
      menuSqueezed: menu.scrollWidth - menu.clientWidth,
      menuLines: lines(menu.querySelector('.sk-menu-closed .sk-menu-word')),
      // The actions: every one inside its own box, nothing clipped.
      actionsClipped: Array.from(actions.children).some(
        (el) => el.getBoundingClientRect().right > actions.getBoundingClientRect().right + 0.5,
      ),
      actionsShown: getComputedStyle(actions).display !== 'none',
      // Lines of text in each action: a clipped action stays on one line.
      actionLines: Array.from(actions.children, lines),
      // Free room in the row: what the actions' auto margin takes up.
      room:
        actions.getBoundingClientRect().left -
        row.querySelector(':scope > .sk-brand').getBoundingClientRect().right -
        parseFloat(getComputedStyle(row).columnGap),
      parts,
    };
  });

test('the first paint is safe: nothing overflows and the Menu button stays on screen, before any script and without one', async () => {
  for (const width of [360, 390])
    for (const [collapse, menu] of [
      ['', ''],
      [1024, ''],
      ['', 'Menu principal'],
    ]) {
      const page = await firstPaint({ width, hydrate: 'never', collapse, menu });
      const b = await boxes(page);
      const at = `heidi's bar at ${width}, collapseAt ${collapse || 'default'}, ${menu || 'Menu'}`;
      assert.equal(b.measured, false, `${at}: no script has measured`);
      // (a) zero overflow
      assert.ok(b.over <= 0.5, `${at}: ${b.over.toFixed(1)}px past the row`);
      assert.ok(b.page <= width, `${at}: page ${b.page}px wide`);
      // (b) the Menu button whole and on screen
      assert.ok(b.menuOnScreen, `${at}: the Menu button runs off the screen`);
      assert.ok(b.menuSqueezed <= 0, `${at}: the Menu button squeezed by ${b.menuSqueezed}px`);
      assert.equal(b.menuLines, 1, `${at}: the Menu button's label wrapped`);
      // The actions give way on one line: the row keeps its height.
      assert.ok(b.rowGrew <= 0.5, `${at}: the row grew ${b.rowGrew}px`);
      assert.deepEqual(b.actionLines, [1, 1], `${at}: an action wrapped`);
      await page.close();
    }
});

test('when the actions fit, the first paint is the final one: shown in the bar, and nothing moves at hydration', async () => {
  for (const width of [360, 390])
    for (const collapse of ['', 1024]) {
      const page = await firstPaint({ width, hydrate: 700, collapse, fit: 1 });
      const at = `solon's bar at ${width}, collapseAt ${collapse || 'default'}`;
      const before = await boxes(page);
      assert.equal(before.measured, false, `${at}: measured before the script ran`);
      // (c) visible at first paint, whole, with real room to spare
      assert.ok(before.actionsShown && !before.actionsClipped, `${at}: actions hidden or clipped`);
      assert.ok(before.room >= 16, `${at}: only ${before.room.toFixed(1)}px to spare`);
      assert.ok(before.over <= 0.5 && before.menuOnScreen, `${at}: the row does not fit`);
      await page.waitForFunction(
        () =>
          document.querySelector('.sk-masthead[data-sk-fold]') &&
          window.__events.includes('hydrate'),
        null,
        { timeout: 5000 },
      );
      await page.waitForTimeout(200);
      const after = await boxes(page);
      assert.equal(after.measured, true, `${at}: the fold ran`);
      // (c) no layout shift: every part where it was
      // 0.13.5: before the fold the actions' own box is the row's height
      // (it has no paint of its own); what is in it must not move.
      delete before.parts.actions;
      for (const [part, box] of Object.entries(before.parts))
        for (const [k, v] of Object.entries(box))
          assert.ok(
            Math.abs(after.parts[part][k] - v) <= 0.5,
            `${at}: ${part}.${k} moved ${v} -> ${after.parts[part][k]}`,
          );
      await page.close();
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

// 0.13.5: before the fold, an action that does not fit drops out whole
// (heidi's audit: «Für Teams» showed 80 of its 129px at 360, 11 of 504
// renders), and `menuLabelFrom` makes the menu button's word a media rule.

/** Each action: whole inside the bar's visible actions box, or entirely out of it. */
const actionParts = (page) =>
  page.evaluate(() => {
    const actions = document.querySelector('.sk-masthead-row > .sk-account-actions');
    const box = actions.getBoundingClientRect();
    // What shows: the box and its clip margin, within the screen.
    const margin = parseFloat(getComputedStyle(actions).overflowClipMargin) || 0;
    const view = {
      left: Math.max(0, box.left - margin),
      right: Math.min(window.innerWidth, box.right + margin),
      top: box.top - margin,
      bottom: box.bottom + margin,
    };
    return Array.from(actions.children, (el) => {
      const r = el.getBoundingClientRect();
      const inside =
        r.left >= view.left - 0.5 &&
        r.right <= view.right + 0.5 &&
        r.top >= view.top - 0.5 &&
        r.bottom <= view.bottom + 0.5;
      const out =
        r.right <= view.left ||
        r.left >= view.right ||
        r.bottom <= view.top ||
        r.top >= view.bottom;
      return { id: el.id, state: inside ? 'shown' : out ? 'hidden' : 'partial' };
    });
  });

test('before the fold, an action that does not fit drops out whole, never half-shown', async () => {
  const seen = new Set();
  for (const width of [320, 360, 390, 414, 480])
    for (const [collapse, from] of [
      ['', ''],
      [1024, ''],
      [1024, 380],
    ]) {
      const page = await firstPaint({ width, hydrate: 'never', collapse, from });
      const at = `heidi's bar at ${width}, collapseAt ${collapse || 'default'}, menuLabelFrom ${from || 'unset'}`;
      const b = await boxes(page);
      assert.equal(b.measured, false, `${at}: no script has measured`);
      assert.ok(b.over <= 0.5 && b.page <= width, `${at}: ${b.over.toFixed(1)}px past the row`);
      assert.ok(b.menuOnScreen && b.menuSqueezed <= 0, `${at}: the Menu button is not whole`);
      assert.ok(b.rowGrew <= 0.5, `${at}: the row grew ${b.rowGrew}px`);
      const parts = await actionParts(page);
      for (const { id, state } of parts) {
        assert.notEqual(state, 'partial', `${at}: #${id} is half-shown`);
        seen.add(state);
      }
      // What is shown keeps its order: never a later action without an earlier one.
      const shown = parts.map((x) => x.state === 'shown');
      assert.ok(!shown.some((v, i) => v && !shown[i - 1] && i > 0), `${at}: the order broke`);
      await page.close();
    }
  // The sweep met both: an action shown whole somewhere, one dropped somewhere.
  assert.deepEqual([...seen].sort(), ['hidden', 'shown']);
});

test('before the fold, actions that fit with less room than a gap to spare still show', async () => {
  // What solon's bar needs, from the parts that show (the actions from the
  // first's start to the last's end), then a width that leaves 4px over.
  const wide = await firstPaint({ width: 360, hydrate: 'never', fit: 1 });
  const need = await wide.evaluate(() => {
    const row = document.querySelector('.sk-masthead-row');
    const s = getComputedStyle(row);
    const r = (q) => row.querySelector(q).getBoundingClientRect();
    const menu = r(':scope > .sk-grouped-menu--narrow');
    return (
      r(':scope > .sk-brand').right +
      parseFloat(s.columnGap) +
      (r(':scope > .sk-account-actions > #theme').right -
        r(':scope > .sk-account-actions > #signin').left) +
      parseFloat(s.columnGap) +
      menu.width +
      (window.innerWidth - menu.right)
    );
  });
  await wide.close();
  const width = Math.round(need + 4);
  const page = await firstPaint({ width, hydrate: 'never', fit: 1 });
  const b = await boxes(page);
  assert.deepEqual(
    (await actionParts(page)).map((x) => x.state),
    ['shown', 'shown'],
    `at ${width}: an action that fits dropped`,
  );
  // Between the parts that show: 4px over, under a gap.
  const spare = b.parts.signin.left - (b.parts.brand.left + b.parts.brand.width) - 8;
  assert.ok(spare >= 2 && spare < 8, `at ${width}: ${spare}px to spare, not under a gap`);
  await page.close();
});

test("before the fold, a shown action's focus ring is not cut", async () => {
  // At 480 with the icon-only menu below 380 not in play, Pour les organisations shows.
  const page = await firstPaint({ width: 480, hydrate: 'never', collapse: 1024 });
  const parts = await actionParts(page);
  assert.equal(parts[0].state, 'shown', 'the first action shows at 480');
  await page.keyboard.press('Tab'); // skip link or brand first: tab until the action
  for (let i = 0; i < 6; i++) {
    if (await page.evaluate(() => document.activeElement?.id === 'orgs')) break;
    await page.keyboard.press('Tab');
  }
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const actions = el.closest('.sk-account-actions');
    const s = getComputedStyle(el);
    const reach = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const r = el.getBoundingClientRect();
    const box = actions.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(actions).overflowClipMargin) || 0;
    return {
      id: el.id,
      reach,
      // The clip: the box plus its clip margin, on every side.
      above: r.top - reach - (box.top - margin),
      below: box.bottom + margin - (r.bottom + reach),
      start: r.left - reach - (box.left - margin),
      end: box.right + margin - (r.right + reach),
    };
  });
  assert.equal(ring.id, 'orgs');
  assert.ok(ring.reach > 0, 'a focus ring is drawn');
  for (const side of ['above', 'below', 'start', 'end'])
    assert.ok(ring[side] >= -0.5, `ring cut ${side}: ${JSON.stringify(ring)}`);
  await page.close();
});

test('menuLabelFrom: the icon alone below it, the word from it, the same before and after hydration', async () => {
  for (const width of [379, 380]) {
    const page = await firstPaint({ width, hydrate: 600, fit: 1, from: 380 });
    const at = `menuLabelFrom 380 at ${width}`;
    const menu = () =>
      page.evaluate(() => {
        const summary = document.querySelector('.sk-grouped-menu--narrow > summary');
        const word = summary.querySelector('.sk-menu-closed .sk-menu-word');
        const r = summary.getBoundingClientRect();
        return {
          measured: document.querySelector('.sk-masthead').hasAttribute('data-sk-fold'),
          box: [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 2) / 2),
          wordWidth: word.getBoundingClientRect().width,
          text: word.textContent,
        };
      });
    const before = await menu();
    const b = await boxes(page);
    assert.equal(before.measured, false, `${at}: measured before the script ran`);
    assert.ok(b.over <= 0.5 && b.page <= width, `${at}: overflow at first paint`);
    if (width < 380) {
      assert.equal(before.box[2], 44, `${at}: the button is ${before.box[2]}px, not the 44px icon`);
      assert.ok(before.wordWidth <= 1, `${at}: the word shows`);
    } else {
      assert.ok(
        before.box[2] >= 64,
        `${at}: the button is ${before.box[2]}px, no room for the word`,
      );
      assert.ok(before.wordWidth > 20, `${at}: the word is hidden`);
    }
    // The accessible name is the word, either way.
    assert.match(
      await page.locator('.sk-grouped-menu--narrow > summary').ariaSnapshot(),
      /Menu/,
      `${at}: no name`,
    );
    await page.waitForFunction(
      () =>
        document.querySelector('.sk-masthead[data-sk-fold]') && window.__events.includes('hydrate'),
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(200);
    const after = await menu();
    assert.deepEqual(after.box, before.box, `${at}: the button changed at hydration`);
    assert.equal(
      Math.abs(after.wordWidth - before.wordWidth) <= 0.5,
      true,
      `${at}: the word changed`,
    );
    const a = await boxes(page);
    assert.ok(a.over <= 0.5 && a.page <= width, `${at}: overflow after hydration`);
    await page.close();
  }
});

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

test('--sk-sheet-title-divider: a hairline under the sheetTitle row; unset, none', async () => {
  const head = `${sheet} > .sk-sheet-head`;
  const plain = await open({ width: 390, scenario: 'ocSheet', arg: { sheetTitle: 'Menu' } });
  await openSheet(plain);
  assert.equal(await style(plain, head, 'borderBottomWidth'), '0px');
  await plain.done();
  const lined = await open({
    width: 390,
    scenario: 'ocSheet',
    arg: { sheetTitle: 'Menu' },
    head: '<style>.sk-masthead { --sk-sheet-title-divider: 1px solid red }</style>',
  });
  await openSheet(lined);
  assert.equal(await style(lined, head, 'borderBottomWidth'), '1px');
  await lined.done();
});

test('--sk-sheet-group-divider: a hairline between sheet groups, not rows, apart from the row divider', async () => {
  const groups = `${sheet} .sk-nav-groups > .sk-nav-group`;
  const tops = (page) =>
    page.locator(groups).evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopWidth));
  const rows = (page) =>
    page
      .locator(`${sheet} .sk-nav-group a`)
      .evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).borderTopWidth))]);
  const plain = await open({ width: 390, scenario: 'ocSheet' });
  await openSheet(plain);
  const unset = await tops(plain);
  assert.ok(unset.length >= 2, 'the sheet has groups after the main one');
  assert.deepEqual([...new Set(unset)], ['0px']);
  await plain.done();
  // Set, with the rows' divider off: every group has its line, no row gains one.
  const lined = await open({
    width: 390,
    scenario: 'ocSheet',
    head: '<style>.sk-masthead { --sk-sheet-group-divider: 1px solid red; --sk-sheet-row-divider: 0 }</style>',
  });
  await openSheet(lined);
  assert.deepEqual([...new Set(await tops(lined))], ['1px']);
  assert.deepEqual(await rows(lined), ['0px']);
  assert.equal(await style(lined, `${sheet} .sk-nav-group--primary`, 'borderTopWidth'), '0px');
  await lined.done();
});

// 0.13.6: barLocales 'wide' hides the switch below collapseAt by a media
// rule (heidi CI run 50387599768: before hydration the switch took 51px of
// the phone row, the actions wrapped, the header grew to 128px).

const switchBox = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.sk-masthead-row > .sk-locale-switch');
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  });

test("barLocales 'wide': no switch in the phone row before any script, and the row stays one line", async () => {
  for (const [width, collapse] of [
    [320, ''],
    [360, ''],
    [390, ''],
    [320, 1024],
    [360, 1024],
    [390, 1024],
    // collapseAt 1280: collapsed at 1200 too.
    [1200, 1280],
  ]) {
    const page = await firstPaint({ width, hydrate: 'never', collapse, locales: 1 });
    const at = `at ${width}, collapseAt ${collapse || 'default'}`;
    assert.equal(
      await page.locator('.sk-masthead-row > .sk-locale-switch').count(),
      1,
      `${at}: the switch is in the markup`,
    );
    assert.equal(await switchBox(page), null, `${at}: the switch has a box in the row`);
    const b = await boxes(page);
    assert.equal(b.measured, false, `${at}: no script has measured`);
    assert.ok(b.rowGrew <= 0.5, `${at}: the row grew ${b.rowGrew}px`);
    const header = await page
      .locator('.sk-masthead')
      .evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(header <= (width > 1100 ? 81 : 73), `${at}: the header is ${header}px tall`);
    assert.ok(b.over <= 0.5 && b.page <= width, `${at}: overflow`);
    await page.close();
  }
});

test("barLocales 'wide': at and above collapseAt the switch shows, in the same place before and after hydration", async () => {
  for (const [width, collapse] of [
    [1300, ''],
    [1100, 1024],
    [1024, 1024],
    [1300, 1280],
  ]) {
    // fit: actions that do not change after mount, so only hydration could move it.
    const page = await firstPaint({ width, hydrate: 600, collapse, locales: 1, fit: 1 });
    const at = `at ${width}, collapseAt ${collapse || 'default'}`;
    const before = await switchBox(page);
    assert.ok(before, `${at}: no switch before hydration`);
    await page.waitForFunction(
      () =>
        document.querySelector('.sk-masthead[data-sk-fold]') && window.__events.includes('hydrate'),
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(200);
    const after = await switchBox(page);
    assert.ok(after, `${at}: no switch after hydration`);
    after.forEach((v, i) =>
      assert.ok(Math.abs(v - before[i]) <= 0.5, `${at}: moved ${before} -> ${after}`),
    );
    await page.close();
  }
});

test('--sk-sheet-title-divider-inset: 0 (or 0px) runs the title divider edge to edge; unset, it stops at the margins', async () => {
  const head = `${sheet} > .sk-sheet-head`;
  const measure = (page) =>
    page.locator(head).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const t = el.querySelector('.sk-sheet-title').getBoundingClientRect();
      const c = el.querySelector('.sk-sheet-close').getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        title: t.left,
        close: c.right,
        line: getComputedStyle(el).borderBottomWidth,
      };
    });
  const style = '--sk-sheet-title-divider: 1px solid red';
  const plain = await open({
    width: 390,
    scenario: 'ocSheet',
    arg: { sheetTitle: 'Menu' },
    head: `<style>.sk-masthead { ${style} }</style>`,
  });
  await openSheet(plain);
  const p = await measure(plain);
  assert.ok(p.left >= 12 && 390 - p.right >= 12, `unset: ${JSON.stringify(p)}`);
  await plain.done();
  for (const inset of ['0', '0px']) {
    const full = await open({
      width: 390,
      scenario: 'ocSheet',
      arg: { sheetTitle: 'Menu' },
      head: `<style>.sk-masthead { ${style}; --sk-sheet-title-divider-inset: ${inset} }</style>`,
    });
    await openSheet(full);
    const f = await measure(full);
    assert.equal(f.line, '1px');
    assert.deepEqual([f.left, f.right], [0, 390], `${inset}, edge to edge: ${JSON.stringify(f)}`);
    // The title and Close stay where they were.
    assert.deepEqual([f.title, f.close], [p.title, p.close]);
    await full.done();
  }
});

test('dividerBefore: a hairline before the page inside its group, in the sheet only', async () => {
  const link = (page) => page.locator('a[href$="/about/2"]').filter({ visible: true }).first();
  const sheetPage = await open({ width: 390, scenario: 'ocSheet', arg: { divided: true } });
  await openSheet(sheetPage);
  const divided = await link(sheetPage).evaluate((el) => getComputedStyle(el).borderTopWidth);
  assert.equal(divided, '1px', 'the sheet shows the divider');
  const others = await sheetPage
    .locator(`${sheet} .sk-nav-group a:not(.sk-nav-link--divided)`)
    .evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).borderTopWidth))]);
  assert.deepEqual(others, ['0px'], 'no other page has one');
  await sheetPage.done();
  const plain = await open({ width: 390, scenario: 'ocSheet' });
  await openSheet(plain);
  assert.equal(await link(plain).evaluate((el) => getComputedStyle(el).borderTopWidth), '0px');
  await plain.done();
  // The bar's panel: the same page, no divider.
  const bar = await open({ width: 1440, scenario: 'ocSheet', arg: { divided: true } });
  const inPanel = bar.locator('.sk-panels a[href$="/about/2"]').first();
  await inPanel.evaluate((el) => (el.closest('details').open = true));
  assert.equal(await inPanel.getAttribute('class'), 'sk-nav-link--divided');
  assert.equal(await inPanel.evaluate((el) => getComputedStyle(el).borderTopWidth), '0px');
  await bar.done();
});
