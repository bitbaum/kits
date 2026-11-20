import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gallerySectionSchema, siteSectionSchema } from '@bitbaum/sitekit';
import { SiteSections } from '@bitbaum/sitekit/react';

const G = {
  kind: 'gallery',
  heading: 'Werke',
  columns: 2,
  images: [
    {
      src: '/_assets/a.webp',
      alt: 'Ein rotes Bild',
      width: 1200,
      height: 800,
      caption: 'Rot, 2024',
    },
    { src: '/_assets/b.webp', alt: 'Ein blaues Bild', width: 800, height: 1200 },
  ],
};

test('a gallery parses, through the union too', () => {
  assert.ok(gallerySectionSchema.safeParse(G).success);
  assert.ok(siteSectionSchema.safeParse(G).success);
});

test('every picture needs words and its own size', () => {
  const img = G.images[0];
  for (const bad of [
    { ...img, alt: '' },
    { ...img, width: 0 },
    { ...img, height: undefined },
  ]) {
    assert.equal(
      gallerySectionSchema.safeParse({ ...G, images: [bad] }).success,
      false,
      JSON.stringify(bad),
    );
  }
  assert.equal(gallerySectionSchema.safeParse({ ...G, images: [] }).success, false);
  assert.equal(gallerySectionSchema.safeParse({ ...G, columns: 5 }).success, false);
});

test('rendered: sized, lazy, never stretched, captions belong to their picture', () => {
  const html = renderToStaticMarkup(h(SiteSections, { sections: [G] }));
  const imgs = html.match(/<img[^>]*>/g) ?? [];
  assert.equal(imgs.length, 2);
  for (const i of imgs) {
    assert.match(i, /width="\d+"/);
    assert.match(i, /height="\d+"/);
    assert.match(i, /loading="lazy"/);
    assert.match(i, /h-auto/);
    assert.ok(!/object-cover|object-fill/.test(i), 'no cropping or stretching');
  }
  assert.match(
    html,
    /<figure[^>]*><img[^>]*alt="Ein rotes Bild"[^>]*\/?><figcaption[^>]*>Rot, 2024<\/figcaption><\/figure>/,
  );
  assert.match(html, /sm:grid-cols-2/);
});
