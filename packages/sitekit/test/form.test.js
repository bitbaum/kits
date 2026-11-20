/**
 * A form is the first section with a server half, so the two things it must
 * get right are: it cannot ask for something nobody handles, and it works as
 * plain HTML (no JavaScript) with a honeypot a person never reaches.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formSectionSchema, siteSectionSchema, siteSettingsSchema } from '@bitbaum/sitekit';
import { SiteSections } from '@bitbaum/sitekit/react';

const FORM = {
  kind: 'form',
  heading: 'Schreiben Sie uns',
  anchor: 'kontakt',
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'email', label: 'E-Mail', required: true },
    { name: 'message', label: 'Nachricht', required: true },
  ],
  submitLabel: 'Senden',
  sentText: 'Danke — wir melden uns.',
  privacyNote: 'Ihre Nachricht geht nur an uns.',
};

test('a contact form parses, through the section union too', () => {
  assert.ok(formSectionSchema.safeParse(FORM).success);
  assert.ok(siteSectionSchema.safeParse(FORM).success);
});

test('a form that nobody could answer, or that asks twice, is refused', () => {
  const noReply = formSectionSchema.safeParse({
    ...FORM,
    fields: [{ name: 'message', label: 'x' }],
  });
  assert.equal(noReply.success, false);
  const twice = formSectionSchema.safeParse({
    ...FORM,
    fields: [...FORM.fields, { name: 'email', label: 'again' }],
  });
  assert.equal(twice.success, false);
  assert.equal(
    formSectionSchema.safeParse({ ...FORM, fields: [{ name: 'password', label: 'x' }] }).success,
    false,
  );
  assert.equal(formSectionSchema.safeParse({ ...FORM, privacyNote: '' }).success, false);
  assert.equal(formSectionSchema.safeParse({ ...FORM, anchor: undefined }).success, false);
});

test('settings take an address for forms, and refuse what is not one', () => {
  assert.equal(siteSettingsSchema.parse({ formTo: 'hallo@camille.ch' }).formTo, 'hallo@camille.ch');
  assert.equal(siteSettingsSchema.safeParse({ formTo: 'not an address' }).success, false);
});

test('with a host: a plain POST form with page, form id and an unreachable honeypot', () => {
  const html = renderToStaticMarkup(
    h(SiteSections, { sections: [FORM], forms: { action: '/_sites/forms', page: 'about' } }),
  );
  const form = /<form[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(form, /action="\/_sites\/forms"/);
  assert.match(form, /method="post"/);
  assert.match(html, /name="_page" value="about"/);
  assert.match(html, /name="_form" value="kontakt"/);
  const trap = /<input[^>]*name="website"[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(trap, /tabindex="-1"/);
  assert.match(trap, /autocomplete="off"/i);
  assert.match(html, /aria-hidden="true"/);
  const email = /<input[^>]*name="email"[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(email, /type="email"/);
  assert.match(email, /autocomplete="email"/i);
  assert.match(html, /<textarea[^>]*name="message"/);
  assert.match(html, /<label for="kontakt-email"/);
  assert.ok(!html.includes('Danke — wir melden uns.'), 'no sent notice before sending');
});

test('after a send the notice shows in a live region; an error names the problem', () => {
  const sent = renderToStaticMarkup(
    h(SiteSections, { sections: [FORM], forms: { action: '/x', page: '', sent: 'kontakt' } }),
  );
  assert.match(sent, /aria-live="polite"><p[^>]*>Danke — wir melden uns\./);
  const err = renderToStaticMarkup(
    h(SiteSections, {
      sections: [FORM],
      forms: {
        action: '/x',
        page: '',
        error: { anchor: 'kontakt', message: 'Bitte E-Mail prüfen.' },
      },
    }),
  );
  assert.match(err, /Bitte E-Mail prüfen\./);
});

test('without a host that handles forms, it renders words — never a dead form', () => {
  const html = renderToStaticMarkup(h(SiteSections, { sections: [FORM] }));
  assert.ok(!html.includes('<form'));
  assert.match(html, /Ihre Nachricht geht nur an uns\./);
});
