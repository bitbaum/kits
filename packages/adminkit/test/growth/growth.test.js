import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CADENCE,
  fill,
  gradeOf,
  growthProvider,
  growthToday,
  nextStep,
  postProblems,
  problemsOf,
  results,
  stateOf,
} from '@bitbaum/adminkit/growth';

const NOW = new Date('2026-12-13T09:00:00Z');
const day = (n) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const sent = (n, step) => ({ subject: 'prospect:a', kind: 'sent', at: day(n), data: { step } });

test("a sequence: first now, then on the cadence's days, and never past its end", () => {
  assert.deepEqual(nextStep(stateOf([]), NOW), { kind: 'write', step: 0, due: NOW.toISOString() });
  const once = stateOf([sent(0, 0)]);
  assert.equal(once.stage, 'contacted');
  assert.deepEqual(nextStep(once, new Date(day(1))), {
    kind: 'wait',
    step: 1,
    due: day(CADENCE[1]),
  });
  assert.equal(nextStep(once, new Date(day(CADENCE[1]))).kind, 'write');
  const all = stateOf(CADENCE.map((d, i) => sent(d, i)));
  assert.deepEqual(nextStep(all, new Date(day(60))), { kind: 'none', why: 'done' });
});

test("any answer stops the sequence, and a late 'sent' does not undo it", () => {
  const answered = stateOf([
    sent(0, 0),
    { subject: 'prospect:a', kind: 'replied', at: day(2) },
    sent(5, 1),
  ]);
  assert.equal(answered.stage, 'replied');
  assert.deepEqual(nextStep(answered, new Date(day(30))), { kind: 'none', why: 'answered' });
});

test('snoozed waits, closed stops, reopened picks up where it was, and results keep the furthest stage', () => {
  const snoozed = stateOf([
    sent(0, 0),
    { subject: 'prospect:a', kind: 'snoozed', at: day(1), data: { until: day(30) } },
  ]);
  assert.deepEqual(nextStep(snoozed, new Date(day(10))), { kind: 'none', why: 'snoozed' });
  assert.equal(nextStep(snoozed, new Date(day(31))).kind, 'write');
  const closed = stateOf([
    sent(0, 0),
    { subject: 'prospect:a', kind: 'meeting', at: day(3) },
    { subject: 'prospect:a', kind: 'closed', at: day(4), data: { reason: 'no budget' } },
  ]);
  assert.equal(closed.stage, 'closed');
  assert.equal(closed.closedReason, 'no budget');
  assert.equal(closed.furthest, 'meeting');
  const reopened = stateOf([
    sent(0, 0),
    { subject: 'prospect:a', kind: 'closed', at: day(4) },
    { subject: 'prospect:a', kind: 'reopened', at: day(5) },
  ]);
  assert.equal(reopened.stage, 'contacted');
  const r = results([closed, reopened, stateOf([])]);
  assert.equal(r.prospects, 3);
  assert.equal(r.contacted, 2);
  assert.equal(r.meetings, 1, 'a closed file still counts the meeting it had');
  assert.equal(r.rate(r.meetings, r.contacted), '1 of 2 (50%)');
  assert.equal(r.rate(0, 0), '–');
});

test('only signals that tie to the pain warm a prospect, and old ones count half', () => {
  const signal = (seen, tiesToPain) => ({
    kind: 'job-ad',
    text: '',
    url: 'https://example.org',
    seen,
    tiesToPain,
  });
  assert.equal(
    gradeOf({ signals: [signal('2026-12-01', false), signal('2026-12-01', false)] }, NOW),
    'cold',
  );
  assert.equal(gradeOf({ signals: [signal('2026-12-01', true)] }, NOW), 'warm');
  assert.equal(
    gradeOf({ signals: [signal('2026-12-01', true), signal('2026-11-01', true)] }, NOW),
    'hot',
  );
  assert.equal(
    gradeOf({ signals: [signal('2025-01-01', true), signal('2025-01-01', true)] }, NOW),
    'warm',
  );
});

test('a draft is short, plain, has one link and no slot left open', () => {
  const ok = {
    subject: 'Mundart im Pflegealltag',
    body: 'Guten Tag\n\nEin Satz. https://example.org/a\n\nGrüsse',
  };
  assert.deepEqual(problemsOf(ok), []);
  assert.deepEqual(problemsOf({ ...ok, subject: 'Hallo' }), ['subject-length']);
  assert.ok(
    problemsOf({ ...ok, body: ok.body + ' https://example.org/b' }).includes('too-many-links'),
  );
  assert.ok(problemsOf({ ...ok, body: 'Guten Tag {name}' }).includes('unfilled-slot'));
  assert.ok(problemsOf({ ...ok, body: ok.body + '<img src=x>' }).includes('markup'));
  assert.ok(
    problemsOf({ ...ok, body: `${'Wort '.repeat(200)} https://example.org` }).includes('too-long'),
  );
  assert.deepEqual(problemsOf({ subject: '', body: '' }), ['empty']);
  assert.equal(fill('{a} and {b}', { a: 'x' }), 'x and {b}');
});

test('a post fits its channel and carries its link', () => {
  const link = 'https://product.example/' + 'a'.repeat(200);
  assert.deepEqual(postProblems({ channel: 'x', link, body: `Short. ${link}` }), []);
  assert.deepEqual(postProblems({ channel: 'x', link, body: 'x'.repeat(300) }), [
    'too-long',
    'no-link',
  ]);
});

test('today: what is due comes with its draft, and the Overview gets the same', async () => {
  const prospect = (id, order) => ({
    id,
    organisation: id,
    segment: 's',
    region: 'ZH',
    language: 'de',
    contact: { role: 'Leitung' },
    signals: [],
    why: '',
    hook: '',
    ask: '',
    order,
  });
  const today = growthToday({
    prospects: [prospect('b', 2), prospect('a', 1), prospect('answered', 0)],
    events: new Map([
      ['prospect:answered', [{ subject: 'prospect:answered', kind: 'replied', at: day(0) }]],
    ]),
    now: NOW,
    draft: (p, step) => ({
      subject: `Eine Frage ${step}`,
      body: `Guten Tag ${p.id}. https://product.example`,
    }),
  });
  assert.deepEqual(
    today.due.map((v) => v.prospect.id),
    ['a', 'b'],
  );
  assert.deepEqual(today.due[0].problems, []);
  const words = {
    write: (o) => `Write to ${o}`,
    writeDetail: '',
    writeDo: 'Open',
    post: '',
    postDetail: '',
    postDo: '',
  };
  const actions = await growthProvider(async () => today, words)();
  assert.equal(actions[0].title, 'Write to a');
  assert.equal(actions[0].act.href, 'growth#p-a');
});
