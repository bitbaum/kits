import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { spendSafety } from '@bitbaum/adminkit/spend';
import { SpendSafety } from '@bitbaum/adminkit/react';

const gate = (open) => ({
  killSwitch: !open,
  optedIn: open,
  killSwitchName: 'AI_PAID_DISABLED=0',
  optInName: 'SHOP_AI_PAID_OK=1',
});
const PATHS = [
  { id: 'models', kind: 'paid', models: ['SHOP_PAID_MODELS'], key: 'ROUTER_API_KEY' },
  { id: 'mail', kind: 'account', keys: ['RESEND_API_KEY'] },
];
const env = { SHOP_PAID_MODELS: 'm', ROUTER_API_KEY: 'secret-value-123', RESEND_API_KEY: 're_abc' };
const render = (props) =>
  renderToStaticMarkup(
    h(SpendSafety, { product: 'Shop', paths: { models: { name: 'Paid models' } }, ...props }),
  );

test('safe: the answer first, every path with its verdict, names but never values', () => {
  const markup = render({
    safety: spendSafety(env, { gate: gate(false), caps: null, paths: PATHS }),
  });
  assert.match(markup, /data-adk-verdict="good"[^>]*>Nothing can cost Shop money today\./);
  assert.match(markup, /data-adk-path="models" data-adk-spend="blocked"/);
  assert.match(markup, /Paid models/);
  assert.match(markup, /data-adk-path="mail" data-adk-spend="account"/);
  assert.match(markup, />mail</, 'a path without words shows its id');
  assert.match(markup, /ROUTER_API_KEY: set/);
  assert.doesNotMatch(markup, /secret-value-123|re_abc/, 'a value is never shown');
  assert.doesNotMatch(
    markup,
    /data-adk-funded|data-adk-caps|data-adk-free/,
    'what was not given is not drawn',
  );
});

test('open: said as danger, in German too; caps, funded and free when given', () => {
  const safety = spendSafety(env, { gate: gate(true), caps: null, paths: PATHS });
  const markup = render({
    lang: 'de',
    safety,
    caps: [{ label: 'Shop', line: '40 Aufrufe' }],
    funded: { revenue: 'CHF 10.00', budget: 'CHF 1.20', spent: 'CHF 0.00', payers: 1 },
    free: ['Gäste: nur Gratismodelle.'],
  });
  assert.match(
    markup,
    /adk-verdict adk-danger" data-adk-verdict="bad"[^>]*>Etwas kann heute Geld kosten/,
  );
  assert.match(markup, /Ein: kann Geld kosten, pro Tag begrenzt/);
  assert.match(markup, /40 Aufrufe/);
  assert.match(markup, /data-adk-funded="read"/);
  assert.match(markup, /1 Person zahlt/);
  assert.match(markup, /Gäste: nur Gratismodelle\./);
  assert.match(
    render({ safety, funded: null }),
    /data-adk-funded="unreadable"[\s\S]*could not be read/,
  );
  assert.match(
    render({ safety, funded: { revenue: 'a', budget: 'b', spent: 'c', payers: 0 } }),
    /Nobody has paid yet/,
  );
});
