import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formSectionSchema, mapSectionSchema, siteSectionSchema } from '@bitbaum/sitekit';
import { SiteSections, osmLink, osmEmbed } from '@bitbaum/sitekit/react';

const MAP = {
  kind: 'map',
  heading: 'So finden Sie uns',
  places: [{ name: 'Laden', address: 'Limmatquai 42, 8001 Zürich', lat: 47.3717, lon: 8.5432 }],
  showMapLabel: 'Karte anzeigen',
  openLabel: 'Auf OpenStreetMap öffnen',
};

test('a map parses; coordinates out of range are refused', () => {
  assert.ok(siteSectionSchema.safeParse(MAP).success);
  assert.equal(
    mapSectionSchema.safeParse({ ...MAP, places: [{ name: 'x', lat: 91, lon: 0 }] }).success,
    false,
  );
  assert.equal(mapSectionSchema.safeParse({ ...MAP, places: [] }).success, false);
});

test('rendered: an OSM link always; the embedded map only inside a closed details, lazy, no referrer', () => {
  const html = renderToStaticMarkup(h(SiteSections, { sections: [MAP] }));
  assert.match(html, /href="https:\/\/www\.openstreetmap\.org\/\?mlat=47\.3717&amp;mlon=8\.5432/);
  assert.match(html, /<details[^>]*><summary[^>]*>.*Karte anzeigen.*<\/summary><iframe/);
  assert.ok(!/<details[^>]*open/.test(html), 'closed by default');
  const iframe = /<iframe[^>]*>/.exec(html)[0];
  assert.match(iframe, /loading="lazy"/);
  assert.match(iframe, /referrerpolicy="no-referrer"/i);
  assert.match(iframe, /title="Laden"/);
  assert.ok(!/google|mapbox/i.test(html));
});

test('osm helpers build a marker link and a bounding box around the place', () => {
  assert.equal(osmLink(1, 2), 'https://www.openstreetmap.org/?mlat=1&mlon=2#map=17/1/2');
  assert.match(osmEmbed(47, 8), /bbox=7\.99600%2C46\.99600%2C8\.00400%2C47\.00400/);
});

test('a booking request is a form with date, time and people', () => {
  const booking = {
    kind: 'form',
    anchor: 'reservieren',
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'phone', label: 'Telefon', required: true },
      { name: 'date', label: 'Datum', required: true },
      { name: 'time', label: 'Zeit', required: true },
      { name: 'people', label: 'Personen', required: true },
    ],
    submitLabel: 'Anfragen',
    sentText: 'Danke — wir bestätigen per Telefon.',
    privacyNote: 'Nur für Ihre Reservation.',
  };
  assert.ok(formSectionSchema.safeParse(booking).success);
  const html = renderToStaticMarkup(
    h(SiteSections, { sections: [booking], forms: { action: '/f', page: '' } }),
  );
  assert.match(/<input[^>]*name="date"[^>]*>/.exec(html)[0], /type="date"/);
  assert.match(/<input[^>]*name="time"[^>]*>/.exec(html)[0], /type="time"/);
  const people = /<input[^>]*name="people"[^>]*>/.exec(html)[0];
  assert.match(people, /type="number"/);
  assert.match(people, /min="1"/);
  assert.match(people, /max="50"/);
});
