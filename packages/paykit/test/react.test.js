import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlanPicker, PlanReview } from '../dist/react/index.js';

const tiers = [
  { id: 'free', name: 'Free', price: 'CHF 0', benefits: ['100 questions a day'], action: { kind: 'link', href: '/join', label: 'Start free' } },
  {
    id: 'plus',
    name: 'Plus',
    badge: 'Recommended',
    periodsLabel: 'Billing period',
    defaultPeriod: 'month',
    periods: [
      { id: 'month', label: 'Monthly', price: 'CHF 12', per: '/ month', highlight: 'First 3 months CHF 6' },
      { id: 'year', label: 'Yearly', price: 'CHF 99', per: '/ year', detail: 'CHF 8.25 / month', badge: 'Save 31%' },
    ],
    benefits: ['Own daily allowance'],
    action: { kind: 'button', label: 'Continue with Plus', onSelect: () => {} },
    fine: 'Renews automatically until you cancel.',
  },
  { id: 'key', name: 'Your own key', price: 'CHF 0', per: 'You pay your AI provider directly', benefits: ['No daily limit'], action: { kind: 'link', href: '/settings#model', label: 'Connect your key' } },
  { id: 'org', name: 'Organisations', price: 'Contact us', benefits: [], action: { kind: 'link', href: '/organisations', label: 'Get in touch' } },
];

test('PlanPicker draws the switch, the chosen tier, both period cards and one button', () => {
  const html = renderToStaticMarkup(h(PlanPicker, { tiers, defaultTier: 'plus', label: 'Plan' }));
  assert.equal((html.match(/role="tab"/g) ?? []).length, 4);
  assert.match(html, /aria-selected="true"[^>]*data-tier="plus"/);
  assert.match(html, /data-pk="badge">Recommended</);
  assert.match(html, /data-period="month" data-checked="true"/);
  assert.match(html, /data-pk="intro">First 3 months CHF 6</);
  assert.match(html, /data-pk="save">Save 31%</);
  assert.equal((html.match(/data-pk="action"/g) ?? []).length, 1);
  assert.match(html, /Renews automatically until you cancel\./);
  assert.match(html, /<legend class="pk-visually-hidden">Billing period<\/legend>/);
});

test('a tier without periods shows its price line and its link', () => {
  const html = renderToStaticMarkup(h(PlanPicker, { tiers, defaultTier: 'key', label: 'Plan' }));
  assert.match(html, /You pay your AI provider directly/);
  assert.match(html, /href="\/settings#model"/);
  assert.equal(html.includes('pk-periods'), false);
});

const review = {
  title: 'Review your plan',
  step: 'Step 2 of 2',
  summary: { name: 'Plus, monthly', price: 'CHF 12', per: 'per month', detail: 'First 3 months CHF 6' },
  notes: [{ id: 'cancel', title: 'Cancel anytime', line: 'In Settings', more: 'Access lasts to the end of the period.' }],
  account: { label: 'Account', value: 'a@example.ch' },
  terms: [
    { id: 'renew', label: 'It renews automatically', required: true },
    { id: 'terms', label: 'I accept the terms', required: true },
    { id: 'mail', label: 'Practice reminders', required: false },
  ],
  requiredHint: 'Tick the {n} required boxes to continue',
  confirm: { label: 'Continue to payment', onConfirm: () => {} },
};

test('PlanReview keeps the button off until the required terms are ticked, and says how many', () => {
  const html = renderToStaticMarkup(h(PlanReview, review));
  assert.match(html, /data-pk="confirm" disabled=""/);
  assert.match(html, /Tick the 2 required boxes to continue/);
  assert.match(html, /<details class="pk-note">/);
  assert.match(html, /a@example\.ch/);
  const ticked = renderToStaticMarkup(h(PlanReview, { ...review, terms: review.terms.map((t) => ({ ...t, defaultChecked: t.required })) }));
  assert.doesNotMatch(ticked, /data-pk="confirm" disabled/);
  assert.doesNotMatch(ticked, /required boxes/);
});

test('with an overlapping plan the buy button is replaced by the way to manage it', () => {
  const html = renderToStaticMarkup(h(PlanReview, { ...review, overlap: { title: 'You already have Plus', body: 'Change it instead.', manage: { label: 'Manage', href: '/manage' } } }));
  assert.match(html, /data-pk="overlap"/);
  assert.match(html, /href="\/manage" data-pk="manage"/);
  assert.equal(html.includes('data-pk="confirm"'), false);
});

test('the stylesheet styles every class the components use, through --pk-* variables', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const html = renderToStaticMarkup(h('div', null, h(PlanPicker, { tiers, defaultTier: 'plus', label: 'Plan' }), h(PlanReview, review)));
  const used = new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)));
  for (const name of used) assert.ok(css.includes(`.${name}`), `.${name} is styled`);
  // Colours are variables with system fallbacks; the only literal is the last fallback of the warning colour.
  const literal = css.split('\n').filter((line) => /#[0-9a-f]{3,6}\b/i.test(line) && !line.trim().startsWith('*'));
  assert.deepEqual(literal.map((line) => line.trim().split(':')[0]), ['--pk-warning-']);
});
