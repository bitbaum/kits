/* global document, window, getComputedStyle */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 0.11.0: the phone sheet for menuStyle 'links' and 'panels' (full screen, the
// primary group large, the actions in it at every narrow width, the other
// groups in two columns), the leading and pinned slots, a configurable brand
// link, and the footer's brand, copyright and new-tab outside links.
test('phone sheet, leading/pinned slots, brand href, footer slots', async () => {
  const bundle = await build({
    stdin: {
      contents: `import React from 'react';
import { createRoot } from 'react-dom/client';
import { SiteMasthead, SiteFooter } from '@bitbaum/sitekit/react';
const h = React.createElement;
const chrome = { name: 'Example', tagline: '', footerNote: 'A note.' };
createRoot(document.getElementById('root')).render(h(React.Fragment, null,
  h(SiteMasthead, {
    appearance: 'application', menuStyle: 'links', externalInNewTab: true,
    chrome, currentPath: 'pricing', brandHref: '/home',
    leading: h('button', { id: 'toggle', type: 'button' }, 'Sidebar'),
    pinned: h('a', { id: 'sos', href: '/emergency' }, 'Emergency'),
    actions: h('a', { id: 'signin', href: '/signin' }, 'Sign in'),
    navItems: [{ path: 'why', label: 'Why' }, { path: 'pricing', label: 'Pricing' }],
    navGroups: [
      { label: 'Main', primary: true, items: [{ path: 'why', label: 'Why' }, { path: 'pricing', label: 'Pricing' }] },
      { label: 'Product', items: [{ path: 'how', label: 'How it works' }, { path: 'compare', label: 'Compare' }] },
      { label: 'Elsewhere', items: [{ href: 'https://example.org/', label: 'Sibling' }] },
      { label: 'Library', items: [{ path: 'fields', label: 'The ten fields', description: 'What can go wrong, and every step that helps.' }] },
    ],
  }),
  h(SiteFooter, {
    appearance: 'application', chrome, externalInNewTab: true, brandHref: '/home',
    brand: h('span', { id: 'footer-brand' }, 'Mark Example'),
    copyright: '© 2026 Example · Run by someone',
    groups: [{ label: 'Company', links: [
      { href: '/support', label: 'Support' },
      { href: '/support', label: 'Report a problem' },
      { href: 'https://example.org/', label: 'Sibling' },
    ] }],
  }),
));`,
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
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(
        '<style>body { margin: 0 } * { box-sizing: border-box }</style><div id="root"></div>',
      );
      await page.addStyleTag({
        content: readFileSync(new URL('../styles.css', import.meta.url), 'utf8'),
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.locator('.sk-masthead').waitFor();
    };

    for (const width of [360, 390, 834]) {
      await load(width);
      // The leading slot comes before the brand; the brand links where told.
      const order = await page.evaluate(() => {
        const row = document.querySelector('.sk-masthead-row');
        return [...row.children].map((el) => el.className.split(' ')[0]);
      });
      assert.ok(
        order.indexOf('sk-leading') < order.indexOf('sk-brand'),
        `leading first at ${width}`,
      );
      assert.equal(await page.locator('.sk-brand').getAttribute('href'), '/home');
      // The pinned control stays in the bar at every width, even where the
      // account actions move into the menu (360).
      assert.equal(await page.locator('.sk-pinned #sos').isVisible(), true, `pinned at ${width}`);

      // The Menu button is the rightmost thing in the bar.
      const menuRight = (await page.locator('.sk-grouped-menu > summary').boundingBox()).x;
      const pinnedBox = await page.locator('.sk-pinned').boundingBox();
      assert.ok(
        menuRight >= pinnedBox.x + pinnedBox.width - 1,
        `Menu at the right edge at ${width}`,
      );

      await page.locator('.sk-grouped-menu > summary').click();
      // 0.12: the sheet slides in (180ms); measure where it comes to rest.
      await page.waitForTimeout(250);
      const sheet = page.locator('.sk-grouped-menu--narrow .sk-grouped-panel');
      assert.equal(await sheet.isVisible(), true);
      const box = await sheet.boundingBox();
      // Full screen under the bar: edge to edge, down to the bottom.
      assert.equal(Math.round(box.x), 0, `sheet starts at the left edge at ${width}`);
      assert.equal(Math.round(box.width), width, `sheet is full width at ${width}`);
      assert.ok(Math.round(box.y + box.height) >= 799, `sheet reaches the bottom at ${width}`);

      // The primary group comes first, with no heading, in large type.
      const primary = sheet.locator('.sk-nav-group--primary');
      assert.equal(await primary.locator('h2').count(), 0);
      const size = await primary
        .locator('.sk-nav-link-label')
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      assert.ok(size >= 22, `primary links are large (${size}px) at ${width}`);
      // Then the actions, inside the sheet, at every narrow width.
      const actions = sheet.locator('.sk-grouped-actions--sheet');
      assert.equal(
        await actions.locator('#signin').isVisible(),
        true,
        `actions in sheet at ${width}`,
      );
      const primaryBottom = (await primary.boundingBox()).y;
      assert.ok((await actions.boundingBox()).y > primaryBottom, 'actions after the primary group');
      // Then the other groups, two to a row.
      const groups = sheet.locator('.sk-nav-groups > .sk-nav-group');
      assert.equal(await groups.count(), 3);
      const [a, b] = [await groups.nth(0).boundingBox(), await groups.nth(1).boundingBox()];
      assert.equal(Math.round(a.y), Math.round(b.y), `two columns at ${width}`);
      assert.ok(b.x > a.x + a.width - 1, 'side by side');
      // A group whose pages carry a line each takes the whole width, below.
      const described = await groups.nth(2).boundingBox();
      assert.ok(described.y > a.y, 'described group on its own row');
      assert.ok(
        described.width >= b.x + b.width - a.x - 1,
        `described group full width at ${width}`,
      );
      // An outside link opens in a new tab when asked.
      const sibling = sheet.locator('a[href="https://example.org/"]');
      assert.equal(await sibling.getAttribute('target'), '_blank');
      assert.equal(await sibling.getAttribute('rel'), 'noopener noreferrer');
      // No sideways scroll.
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `no sideways scroll at ${width}`,
      );
    }

    // Wide: the flat links, no Menu button; the pinned control still there.
    await load(1440);
    assert.equal(await page.locator('.sk-grouped-menu').isVisible(), false);
    assert.equal(await page.locator('.sk-pinned #sos').isVisible(), true);

    // Footer: the brand slot and its link, the given copyright line, both
    // /support links (keyed by href and label), the outside one in a new tab.
    const footer = page.locator('.sk-footer');
    assert.equal(await footer.locator('.sk-footer-brand #footer-brand').count(), 1);
    assert.equal(await footer.locator('.sk-footer-brand').getAttribute('href'), '/home');
    assert.match(await footer.locator('.sk-footer-bottom').innerText(), /Run by someone/);
    assert.equal(await footer.locator('a[href="/support"]').count(), 2);
    const outside = footer.locator('a[href="https://example.org/"]');
    assert.equal(await outside.getAttribute('target'), '_blank');
    assert.equal(await outside.getAttribute('rel'), 'noopener noreferrer');

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
