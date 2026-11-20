/**
 * SiteDocument is the frame every engine-served page and every exported
 * repository render. It must reproduce the frame consumers wrote by hand
 * (camille-boulangerie's catch-all route) and keep the masthead/footer seams.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { sitePageAt } from '@bitbaum/sitekit';
import { SiteDocument } from '@bitbaum/sitekit/react';

const SPEC = {
  chrome: { name: 'Muster', tagline: 'Brot', footerNote: 'Ein Beispiel.' },
  pages: [
    {
      path: '',
      navLabel: 'Start',
      title: 'Willkommen',
      sections: [{ kind: 'hero', statement: 'Frisches Brot', lead: ['Ab sechs.'] }],
    },
    {
      path: 'angebot',
      navLabel: 'Angebot',
      title: 'Angebot',
      intro: 'Was es gibt.',
      sections: [{ kind: 'prose', paragraphs: ['Brot und Gipfeli.'] }],
    },
  ],
};

const render = (path, extra = {}) =>
  renderToStaticMarkup(
    h(SiteDocument, {
      spec: SPEC,
      page: sitePageAt(SPEC.pages, path),
      currentPath: path,
      ...extra,
    }),
  );

test('a page without a hero gets the page header with its title and intro', () => {
  const html = render('angebot');
  assert.match(html, /<header class="mb-14 border-b border-subtle pb-10"><h1[^>]*>Angebot<\/h1>/);
  assert.match(html, /Was es gibt\./);
  assert.match(html, /Brot und Gipfeli\./);
});

test('a page that opens with a hero renders no second header', () => {
  const html = render('');
  assert.ok(!html.includes('mb-14 border-b'), 'hero page must not get the page header');
  assert.match(html, /Frisches Brot/);
});

test('the frame is the hand-written one: shell, main, masthead, footer', () => {
  const html = render('angebot');
  assert.match(html, /^<div class="flex min-h-screen flex-col bg-surface-page">/);
  assert.match(
    html,
    /<main class="flex-1"><div class="mx-auto max-w-shell px-4 py-14 sm:px-6 sm:py-20 lg:px-8">/,
  );
  assert.match(html, /Muster/);
  assert.match(html, /Ein Beispiel\./);
  assert.match(html, /aria-current="page"[^>]*>Angebot|>Angebot<[^]*aria-current/);
});

test('banner renders first, mainId wires main and the skip link', () => {
  const html = render('angebot', { banner: h('p', { id: 'demo' }, 'Demo'), mainId: 'inhalt' });
  assert.ok(html.startsWith('<p id="demo">Demo</p>'));
  assert.match(html, /<main id="inhalt" class="flex-1">/);
});

test('the Link seam is used for nav links', () => {
  const Link = ({ href, children, ...rest }) =>
    h('a', { ...rest, href, 'data-seam': '1' }, children);
  assert.match(render('angebot', { Link }), /data-seam="1"/);
});
