import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { siteSectionSchema } from '@bitbaum/sitekit';
import { SiteSections } from '@bitbaum/sitekit/react';

const SHOP = {
  kind: 'cards',
  heading: 'Aus dem Ofen',
  cards: [
    {
      title: 'Croissant',
      body: '27 Schichten.',
      meta: 'CHF 3.20',
      action: { label: 'Bestellen', href: 'https://orangecat.ch/x/camille/croissant' },
    },
    { title: 'Tarte', body: 'Äpfel.', meta: 'CHF 6.50' },
  ],
};

test('a card may link to where the product is sold', () => {
  assert.ok(siteSectionSchema.safeParse(SHOP).success);
  const html = renderToStaticMarkup(h(SiteSections, { sections: [SHOP] }));
  const a = /<a[^>]*>Bestellen<\/a>/.exec(html)?.[0] ?? '';
  assert.match(a, /href="https:\/\/orangecat\.ch\/x\/camille\/croissant"/);
  assert.match(a, /rel="noopener"/);
  assert.match(a, /min-h-11/);
  assert.equal((html.match(/<a /g) ?? []).length, 1, 'a card without an action has no link');
});

test('a dangerous link is refused by the schema', () => {
  for (const href of ['javascript:alert(1)', 'data:text/html,x', ' JavaScript:x']) {
    const bad = { ...SHOP, cards: [{ ...SHOP.cards[0], action: { label: 'x', href } }] };
    assert.equal(siteSectionSchema.safeParse(bad).success, false, href);
  }
});

test('a card leads to a page of the same site, but never runs code', () => {
  const cards = (href) => ({
    kind: 'cards',
    heading: 'More',
    cards: [{ title: 'One', body: 'Text', action: { label: 'Go', href } }],
  });
  for (const href of ['/compare', '/#mix', '#top', 'https://example.org'])
    assert.ok(siteSectionSchema.safeParse(cards(href)).success, href);
  for (const href of ['javascript:alert(1)', ' /x', 'compare', 'data:text/html,x'])
    assert.ok(!siteSectionSchema.safeParse(cards(href)).success, href);
});
