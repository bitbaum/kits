/* global document, window, innerWidth */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// Section panels (menuStyle: 'panels'): one button per section on a wide
// screen, one panel open at a time, the section that owns the page marked,
// and on a phone the one full-screen grouped menu instead.
test('section panels: one open at a time, current section, dismissal, phone fallback', async () => {
  const bundle = await build({
    stdin: {
      contents: `import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead } from '@bitbaum/sitekit/react';
const pixel = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><rect width="4" height="3" fill="#357"/></svg>');
const root = createRoot(document.getElementById('root'));
window.navigate = (currentPath = 'safety/fire') => root.render(React.createElement(SiteMasthead, {
  appearance: 'application', menuStyle: 'panels',
  chrome: { name: 'Example', tagline: '', footerNote: '' },
  navItems: [], currentPath,
  navGroups: [
    { label: 'Act', href: '/act', blurb: 'What to do now.', covers: ['act', 'emergency'],
      items: [{ path: 'act', label: 'Checklists', description: 'Step by step.' }],
      featured: { href: '/act/protest', label: 'A protest near my shop', image: { src: pixel } } },
    { label: 'Library', href: '/library', blurb: 'Understand it first.', covers: ['library', 'safety'],
      items: [{ path: 'library', label: 'Fields', description: 'Ten fields of safety.' }, { path: 'guides', label: 'Guides', description: 'Longer reads.' }],
      featured: { href: 'javascript:alert(1)', label: 'Refused' } },
  ],
  actions: React.createElement('a', { href: '/signin' }, 'Sign in'),
}));
window.navigate();`,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const load = async (width) => {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(
        '<style>body { margin: 0 } * { box-sizing: border-box }</style><div id="root"></div><button id="outside" style="position:fixed;bottom:0;left:0">Outside</button>',
      );
      await page.addStyleTag({
        content: readFileSync(new URL('../styles.css', import.meta.url), 'utf8'),
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
    };

    // Wide: the panels are the navigation; the grouped Menu button is hidden.
    for (const width of [1280, 1440]) {
      await load(width);
      const act = page.locator('.sk-panel').nth(0);
      const library = page.locator('.sk-panel').nth(1);
      assert.equal(
        await page.locator('.sk-grouped-menu').isVisible(),
        false,
        `no Menu button at ${width}`,
      );
      assert.equal(await page.locator('.sk-panel summary').count(), 2);

      // The section that owns 'safety/fire' is Library (covers ['library','safety']).
      assert.equal(await library.locator('summary').getAttribute('aria-current'), 'page');
      assert.equal(await act.locator('summary').getAttribute('aria-current'), null);

      // Keyboard opens a panel; it spans the page under the masthead.
      await act.locator('summary').focus();
      await page.keyboard.press('Enter');
      const sheet = act.locator('.sk-panel-sheet');
      await sheet.waitFor({ state: 'visible' });
      const box = await sheet.boundingBox();
      const header = await page.locator('.sk-masthead').boundingBox();
      assert.ok(
        box.x <= 0.5 && box.x + box.width >= width - 0.5,
        `sheet spans the page at ${width}`,
      );
      assert.ok(
        Math.abs(box.y - (header.y + header.height)) <= 1,
        'sheet starts under the masthead',
      );
      assert.equal(await act.locator('.sk-panel-title').getAttribute('href'), '/act');
      assert.equal(await act.locator('.sk-panel-featured img').count(), 1, 'featured picture');
      for (const target of await act.locator('a:visible, summary').all())
        assert.ok((await target.boundingBox()).height >= 44, `44px target at ${width}`);

      // A refused featured href is not rendered.
      assert.equal(await library.locator('.sk-panel-featured').count(), 0);

      // Opening another closes the first: one at a time.
      await library.locator('summary').click();
      await library.locator('.sk-panel-sheet').waitFor({ state: 'visible' });
      assert.equal(await act.getAttribute('open'), null, 'the first panel closed');

      // Escape closes and returns focus to the section's button.
      await page.keyboard.press('Escape');
      assert.equal(await library.getAttribute('open'), null);
      assert.equal(
        await library.locator('summary').evaluate((el) => el === document.activeElement),
        true,
      );

      // An outside click closes; following a link closes; navigating closes.
      await act.locator('summary').click();
      await page.locator('#outside').click();
      assert.equal(await act.getAttribute('open'), null);
      await act.locator('summary').click();
      await page.evaluate(() =>
        document.addEventListener('click', (e) => e.preventDefault(), { once: true }),
      );
      await act.locator('.sk-panel-links a').first().click();
      assert.equal(await act.getAttribute('open'), null);
      await act.locator('summary').click();
      await page.evaluate(() => window.navigate('act'));
      await page.waitForFunction(() => !document.querySelector('.sk-panel').open);
      assert.equal(await act.locator('summary').getAttribute('aria-current'), 'page');

      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await act.locator('summary').click();
      await page.screenshot({ path: `/tmp/sitekit-panels-${width}.png` });
    }

    // Phone and tablet: no panels, the one grouped menu holds every section.
    for (const width of [390, 834]) {
      await load(width);
      assert.equal(await page.locator('.sk-panels').isVisible(), false, `no panels at ${width}`);
      const summary = page.locator('.sk-grouped-menu summary');
      assert.equal(await summary.isVisible(), true);
      await summary.click();
      await page.locator('.sk-grouped-panel').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.sk-grouped-panel .sk-nav-group').count(), 2);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

// menuStyle: 'links': the header's few places as links on a wide screen, every
// page grouped in the one menu on a narrow one (loki's public header).
test("menuStyle 'links': flat links wide, grouped menu narrow", async () => {
  const bundle = await build({
    stdin: {
      contents: `import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead } from '@bitbaum/sitekit/react';
createRoot(document.getElementById('root')).render(React.createElement(SiteMasthead, {
  appearance: 'application', menuStyle: 'links',
  chrome: { name: 'Example', tagline: '', footerNote: '' },
  currentPath: 'pricing',
  navItems: [{ path: 'how-it-works', label: 'How it works' }, { path: 'pricing', label: 'Pricing' }],
  navGroups: [
    { label: 'Product', items: [{ path: 'how-it-works', label: 'How it works' }, { path: 'pricing', label: 'Pricing' }, { path: 'docs', label: 'Docs' }] },
    { label: 'Company', items: [{ path: 'about', label: 'About' }] },
  ],
}));`,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    for (const [width, wide] of [
      [1440, true],
      [390, false],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent('<style>body { margin: 0 }</style><div id="root"></div>');
      await page.addStyleTag({
        content: readFileSync(new URL('../styles.css', import.meta.url), 'utf8'),
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const links = page.locator('.sk-desktop-nav--links');
      const menu = page.locator('.sk-grouped-menu summary');
      assert.equal(await links.isVisible(), wide, `flat links at ${width}`);
      assert.equal(await menu.isVisible(), !wide, `grouped menu at ${width}`);
      if (wide) {
        assert.equal(await links.locator('a').count(), 2);
        assert.equal(await links.locator('[aria-current="page"]').textContent(), 'Pricing');
      } else {
        await menu.click();
        assert.equal(await page.locator('.sk-grouped-panel .sk-nav-group').count(), 2);
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    }
  } finally {
    await browser.close();
  }
});
