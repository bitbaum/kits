/**
 * The metrics views as the server renders them: every view renders from the
 * engine's own output, reads only `--mk-*` variables (each with a fallback),
 * and says where a figure cannot be computed instead of drawing a zero.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LENSES, covenantTestsFor, readout, ties } from '@bitbaum/adminkit/metrics';
import { Board, Definitions, MetricsBoard, Pack } from '@bitbaum/adminkit/metrics/react';

const D = (s) => new Date(`${s}T00:00:00.000Z`);
const asOf = D('2026-12-14');
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

function facts() {
  const payments = [];
  for (const m of MONTHS) {
    const at = D(`${m}-01`);
    const until = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
    payments.push({
      id: `a-${m}`,
      customer: 'a',
      amount: 200_000,
      at,
      kind: 'recurring',
      covers: { from: at, until },
    });
  }
  return {
    currency: 'CHF',
    payments,
    costs: MONTHS.map((m) => ({
      id: `p-${m}`,
      category: 'opex.people',
      amount: 90_000,
      at: D(`${m}-02`),
    })),
    signups: [],
    activity: [],
    cash: { balance: 6_000_000, at: D('2026-12-01') },
    loans: [
      {
        id: 'bank',
        lender: 'Bank',
        balance: 2_000_000,
        at: D('2026-09-01'),
        service: 90_000,
        covenants: { minCash: 5_000_000 },
      },
    ],
  };
}

const html = (type, props) => renderToStaticMarkup(h(type, props));
const lens = (id) => LENSES.find((l) => l.id === id);

test('each view renders from the engine, with figures and no stylesheet of its own', () => {
  const f = facts();
  const r = readout(f, asOf);
  const pages = [
    html(MetricsBoard, { report: r.report, locale: 'de-CH' }),
    html(Board, { readout: r, lens: lens('operate'), hrefFor: (id) => `?lens=${id}` }),
    html(Pack, {
      readout: r,
      lens: lens('lender'),
      company: 'Shop',
      tieList: ties(r),
      tests: covenantTestsFor(f, r.report, asOf),
      asOfText: '14 December 2026',
    }),
    html(Definitions, { ids: ['mrr', 'runway'], readout: r }),
  ];
  for (const markup of pages) {
    assert.ok(markup.length > 200);
    assert.doesNotMatch(markup, /\bNaN\b|undefined|\[object Object\]/);
    for (const v of markup.match(/var\(--[a-z0-9-]+\)?/g) ?? [])
      assert.match(v, /^var\(--mk-/, `only --mk-* variables: ${v}`);
    for (const v of markup.match(/var\(--mk-[a-z0-9-]+\)/g) ?? [])
      assert.fail(`a variable without a fallback: ${v}`);
  }
  const pack = pages.find((markup) => markup.includes('class="mk-pack"'));
  assert.match(
    pack ?? '',
    /\.mk-pack section\{[^}]*min-width:0;overflow-x:auto\}/,
    'a wide table scrolls in its section, not the page',
  );
  assert.match(
    pages[0],
    /CHF.2(&#x27;|’|\.)000/,
    'the monthly revenue is shown, in the reader’s format',
  );
  assert.match(pages[2], /Shop/);
});

test('the board links each lens through the product', () => {
  const markup = html(Board, {
    readout: readout(facts(), asOf),
    lens: lens('operate'),
    hrefFor: (id) => `/admin/metrics?lens=${id}`,
  });
  for (const l of LENSES) assert.ok(markup.includes(`/admin/metrics?lens=${l.id}`), l.id);
});
