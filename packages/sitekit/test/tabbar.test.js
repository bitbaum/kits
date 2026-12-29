import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { SiteTabBar } from '@bitbaum/sitekit/react';

test('tab bar marks the current section, including nested paths', () => {
  const html = renderToStaticMarkup(
    h(SiteTabBar, {
      currentPath: 'investigations/demo',
      items: [
        { path: '', label: 'Today', icon: '◎' },
        { path: 'investigations', label: 'Investigate', icon: '⌕' },
        { path: 'desk', label: 'My desk', icon: '★' },
      ],
    }),
  );
  assert.match(html, /aria-label="Main"/);
  assert.match(html, /href="\/investigations" aria-current="page"/);
  assert.doesNotMatch(html, /href="\/" aria-current/);
  assert.equal((html.match(/sk-tab"/g) || []).length, 3);
});

test('SiteIcon draws every named icon on currentColor and hides it from assistive tech', async () => {
  const { SiteIcon, SITE_ICON_NAMES } = await import('@bitbaum/sitekit/react');
  assert.ok(SITE_ICON_NAMES.includes('write'));
  for (const name of SITE_ICON_NAMES) {
    const html = renderToStaticMarkup(h(SiteIcon, { name }));
    assert.match(html, /aria-hidden="true"/, name);
    assert.match(html, /stroke="currentColor"/, name);
    assert.match(html, /<path|<circle|<rect/, name + ' has no drawing');
  }
});

test('a masthead that shares the page with a tab bar says so in its class', async () => {
  const { SiteMasthead } = await import('@bitbaum/sitekit/react');
  const props = {
    appearance: 'application',
    chrome: { name: 'Site', tagline: '', footerNote: '' },
    navItems: [{ path: '', label: 'Home' }],
    currentPath: '',
  };
  assert.match(
    renderToStaticMarkup(h(SiteMasthead, { ...props, tabBar: true })),
    /sk-masthead sk-masthead--tabbar/,
  );
  assert.doesNotMatch(renderToStaticMarkup(h(SiteMasthead, props)), /sk-masthead--tabbar/);
});

test('with a tab bar the menu button is dropped in every menu style, not only the plain one', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /\.sk-masthead--tabbar :is\(\.sk-mobile-menu, \.sk-grouped-menu\) \{\s*display: none;/,
  );
});

test('every rule that draws the current tab draws a pressed tab the same', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../styles.css', import.meta.url), 'utf8')).replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  const one = (selector) => selector.replace(/\s+/g, ' ').trim();
  // Rule heads that name the current tab; the tab being left (`data-sk-pressing`) is drawn apart.
  const heads = [...css.matchAll(/([^{}@;]+)\{/g)]
    .map((match) => match[1])
    .filter((head) => /\.sk-tab\S*\[aria-current='page'\]/.test(head))
    .filter((head) => !head.includes('data-sk-pressing'));
  assert.ok(heads.length >= 8, `${heads.length} rules draw the current tab`);
  for (const head of heads) {
    const selectors = head.split(/,(?![^()]*\))/).map(one);
    for (const current of selectors.filter((s) => s.includes("[aria-current='page']")))
      assert.ok(
        selectors.includes(current.replace("[aria-current='page']", '[data-sk-pressed]')),
        `a pressed tab would not look like the current one: ${current}`,
      );
  }
  // And the server sends no mark: a tab is pressed by a finger, in the browser.
  const html = renderToStaticMarkup(
    h(SiteTabBar, { currentPath: '', items: [{ path: '', label: 'Today', icon: '◎' }] }),
  );
  assert.doesNotMatch(html, /data-sk-press/);
});
