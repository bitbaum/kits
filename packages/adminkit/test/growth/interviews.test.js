import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  byOrganisation,
  growthProvider,
  growthToday,
  INTERVIEW_FIELDS,
  interviewProblems,
  interviewsOf,
  readInterview,
  stateOf,
  whatTheySaid,
} from '@bitbaum/adminkit/growth';
import { InterviewGuide, WhatTheySaid } from '@bitbaum/adminkit/growth/react';

const GUIDE = {
  goal: 'One thing agreed.',
  parts: [
    { id: 'day', title: 'Your day', say: 'How did yesterday go?', ask: ['And then?'] },
    { id: 'demo', title: 'Try it', say: 'Please try this.', show: { label: 'Open', href: '/d' } },
  ],
};
const event = (kind, at, data) => ({ subject: 'prospect:x', kind, at, data });

test('a guide that shows before it asks, or repeats itself, is refused', () => {
  assert.deepEqual(interviewProblems(GUIDE), []);
  const turned = { ...GUIDE, parts: [...GUIDE.parts].reverse() };
  assert.deepEqual(interviewProblems(turned), ['shows-first']);
  assert.deepEqual(interviewProblems({ ...GUIDE, parts: [GUIDE.parts[0], GUIDE.parts[0]] }), [
    'twice',
  ]);
  assert.deepEqual(interviewProblems({ ...GUIDE, goal: '{who}' }), ['unfilled-slot']);
  assert.deepEqual(interviewProblems({ ...GUIDE, parts: [] }), ['empty']);
});

test('what was said goes into the log and comes back by question', () => {
  const form = new FormData();
  form.set(INTERVIEW_FIELDS.note('day'), ' Three lists ');
  form.set(INTERVIEW_FIELDS.note('other'), 'not a part of this guide');
  form.set(INTERVIEW_FIELDS.helps, 'partly');
  const data = readInterview(form, GUIDE);
  assert.deepEqual(data, { 'note.day': 'Three lists', helps: 'partly' });
  assert.equal(readInterview(new FormData(), GUIDE), null);
  const interviews = interviewsOf([event('interviewed', '2027-01-05T10:00:00Z', data)]);
  assert.deepEqual(interviews[0].notes, { day: 'Three lists' });
  assert.equal(interviews[0].helps, 'partly');
  const said = whatTheySaid(GUIDE.parts, [
    { who: 'A', interviews },
    { who: 'B', interviews: [] },
  ]);
  assert.deepEqual(said, [
    { part: 'day', title: 'Your day', said: [{ who: 'A', text: 'Three lists' }] },
  ]);
  const html = renderToStaticMarkup(createElement(WhatTheySaid, { said }));
  assert.match(html, /<blockquote[^>]*>Three lists<\/blockquote>/);
});

test('a meeting has a time until it took place, and is on the Overview the day before', async () => {
  const agreed = event('meeting', '2026-12-29T10:00:00Z', { on: '2027-01-05T10:00:00Z' });
  assert.equal(stateOf([agreed]).meetingOn, '2027-01-05T10:00:00Z');
  const held = stateOf([agreed, event('interviewed', '2027-01-05T11:00:00Z', {})]);
  assert.equal(held.meetingOn, undefined);
  assert.equal(held.stage, 'meeting');

  const load = async (on) =>
    growthToday({
      prospects: [{ id: 'x', organisation: 'O', contact: { role: 'r' }, signals: [], order: 0 }],
      events: new Map([['prospect:x', [event('meeting', '2026-12-01T10:00:00Z', { on })]]]),
      now: new Date(),
      draft: () => ({ subject: '', body: '' }),
    });
  const words = { meet: { title: (p) => `Talk: ${p.organisation}`, detail: '', do: 'Open' } };
  const actions = (on) => growthProvider(() => load(on), words)();
  const hours = (n) => new Date(Date.now() + n * 3_600_000).toISOString();
  assert.deepEqual(
    (await actions(hours(20))).map((a) => a.title),
    ['Talk: O'],
  );
  assert.deepEqual(await actions(hours(24 * 6)), []);
});

test('people of one organisation stand together, and one no does not close it', () => {
  const at = '2026-12-20T10:00:00Z';
  const person = (id, organisation, known) => ({
    id,
    organisation,
    contact: { role: 'r', known },
    signals: [],
    order: 0,
  });
  const { views } = growthToday({
    prospects: [person('a', 'House', true), person('b', 'house '), person('c', 'Other')],
    events: new Map([
      ['prospect:a', [event('sent', at, { step: 0 })]],
      ['prospect:b', [event('sent', at, { step: 0 }), event('closed', at)]],
      ['prospect:c', [event('closed', at)]],
    ]),
    now: new Date('2026-12-26T10:00:00Z'),
    draft: () => ({ subject: 'a b', body: 'c' }),
  });
  assert.deepEqual(
    byOrganisation(views).map((o) => [o.organisation, o.people.length, o.stage]),
    [
      ['House', 2, 'contacted'],
      ['Other', 1, 'closed'],
    ],
  );
  // Six days on a stranger would hear again; somebody the owner knows has a week.
  assert.equal(views[0].next.kind, 'wait');
});

test('the conversation is one form: every note is posted, whichever part is open', () => {
  const html = renderToStaticMarkup(
    createElement(InterviewGuide, { guide: GUIDE, save: '/save', id: 'x', lang: 'de' }),
  );
  assert.match(html, /name="note.day"/);
  assert.match(html, /name="note.demo"/);
  assert.match(html, /href="\/d" target="_blank"/);
  assert.match(html, /Teil 1 von 2 · Your day/);
});
