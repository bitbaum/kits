import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CALL_OUTCOMES,
  callList,
  callProposal,
  callWeek,
  fillGuide,
  GROWTH_WORDS,
  guideProblems,
  MAX_SPOKEN,
  stateOf,
} from '@bitbaum/adminkit/growth';
import { CallGuide, CustomerPath } from '@bitbaum/adminkit/growth/react';

const GUIDE = {
  goal: 'A meeting.',
  steps: [
    {
      id: 'a',
      title: 'First',
      say: 'Hello {name}.',
      answers: [{ they: 'Yes', you: 'Good.', then: 'b' }],
    },
    { id: 'b', title: 'Second', say: 'And today?' },
  ],
  objections: [{ they: 'No time', you: 'When then?' }],
  voicemail: 'I will call again.',
};
const NOW = new Date('2026-12-28T09:00:00Z');

test('a guide with an open slot, a speech or an answer to nowhere is refused', () => {
  assert.deepEqual(guideProblems(GUIDE), ['unfilled-slot']);
  const ready = fillGuide(GUIDE, { name: 'Muster' });
  assert.deepEqual(guideProblems(ready), []);
  assert.equal(ready.steps[0].say, 'Hello Muster.');
  assert.equal(GUIDE.steps[0].say, 'Hello {name}.');
  const changed = (over) => guideProblems({ ...ready, ...over });
  assert.deepEqual(changed({ voicemail: 'word '.repeat(MAX_SPOKEN + 1) }), ['too-long']);
  assert.deepEqual(changed({ steps: [ready.steps[0]] }), ['dead-end']);
  assert.deepEqual(changed({ steps: [ready.steps[1], ready.steps[1]] }), ['twice']);
  assert.deepEqual(changed({ steps: [] }), ['empty']);
});

test('every outcome has words in both languages and does something to the log', () => {
  for (const o of CALL_OUTCOMES) {
    assert.ok(GROWTH_WORDS.de.outcomes[o] && GROWTH_WORDS.en.outcomes[o]);
    assert.ok(callProposal(o, NOW).mark);
  }
  assert.equal(callProposal('no', NOW).mark, 'closed');
  assert.deepEqual(callProposal('later', NOW, '2027-01-11'), {
    mark: 'snoozed',
    until: '2027-01-11',
  });
});

test('who to call: the promised day first, then an unanswered try, never without a number', () => {
  const event = (kind, at, data) => ({ subject: 'prospect:x', kind, at, data });
  const states = {
    first: [],
    retry: [event('called', '2026-12-23T09:00:00Z', { outcome: 'unreached' })],
    promised: [event('snoozed', '2026-12-20T09:00:00Z', { until: '2026-12-28T00:00:00Z' })],
    closed: [event('closed', '2026-12-20T09:00:00Z')],
    silent: [],
  };
  const units = Object.keys(states).map((key) => ({
    key,
    status: 'working',
    group: key === 'silent' ? {} : { phone: '+41 44 000 00 00' },
    sites: [],
  }));
  const list = callList(units, (unit) => stateOf(states[unit.key]), NOW);
  assert.deepEqual(
    list.map((c) => [c.unit.key, c.reason]),
    [
      ['promised', 'callback'],
      ['retry', 'retry'],
      ['first', 'first'],
    ],
  );
  assert.deepEqual(callWeek(Object.values(states), NOW), { calls: 1, reached: 0, meetings: 0 });
});

test('the guide is readable before any script runs, and posts the outcome', () => {
  const html = renderToStaticMarkup(
    createElement(CallGuide, {
      guide: fillGuide(GUIDE, { name: 'Muster' }),
      phone: { href: 'tel:+41440000000', label: '+41 44 000 00 00' },
      save: '/save',
      id: 'x',
      lang: 'de',
      words: { goal: 'Worum es geht' },
    }),
  );
  assert.match(html, /Worum es geht/);
  assert.match(html, /Hello Muster\./);
  assert.match(html, /href="tel:\+41440000000"/);
  assert.equal(html.match(/name="outcome"/g).length, CALL_OUTCOMES.length);
  assert.match(html, /name="id" value="x"/);
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(CallGuide, { guide: GUIDE })),
    /<form|tel:/,
  );
});

test('the path shows the mail as it is sent and the page it opens', () => {
  const html = renderToStaticMarkup(
    createElement(CustomerPath, {
      steps: [
        {
          id: 'm',
          who: 'you',
          when: 'Day 0',
          title: 'Mail',
          mail: { subject: 'Hello', body: 'Text' },
          link: { label: 'Open', href: '/x' },
        },
      ],
    }),
  );
  assert.match(html, /You · Day 0/);
  assert.match(html, /<strong>Hello<\/strong>/);
  assert.match(html, /href="\/x"/);
});
