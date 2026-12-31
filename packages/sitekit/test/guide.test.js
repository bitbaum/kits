import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  beatAt,
  beatsOf,
  currentStep,
  guideProblems,
  sentences,
  timeline,
  voiceLines,
} from '@bitbaum/sitekit/guide';
import { GUIDE_WORDS, GuideFilm, GuideSteps } from '@bitbaum/sitekit/guide/react';

const step = (over) => ({
  path: '/',
  spot: 'next',
  task: 'Answer',
  text: 'The list says who waits.',
  ...over,
});
const guide = {
  problem: 'Too much to remember?',
  steps: [step(), step({ path: '/people', spot: 'person', lost: 'What was agreed.' })],
};

test('a good guide has no problems', () => {
  assert.deepEqual(
    guideProblems(
      { coach: guide },
      { marked: ['next', 'person'], spoken: voiceLines({ coach: guide }) },
    ),
    [],
  );
});

test('every way a guide breaks is named', () => {
  const broken = {
    coach: {
      problem: '',
      steps: [step({ task: ' ', spot: 'gone', as: 'nobody', text: 'x'.repeat(191) })],
    },
  };
  const said = guideProblems(broken, {
    marked: ['next'],
    sides: ['coach'],
    spoken: { 'coach-1': 'old', 'coach-9': 'left over' },
  }).join('\n');
  for (const part of [
    'no problem to start from',
    '1 steps',
    'names no task',
    '191 characters',
    'nothing is marked data-guide="gone"',
    'no side «nobody»',
    'data-guide="next" is used by no step',
    'coach-1: the recording says something else',
    'coach-9: a recording without a step',
  ])
    assert.ok(said.includes(part), `${part}\n---\n${said}`);
});

test('points and things to try are short, few, listed on the page and never spoken', () => {
  const rich = {
    ...guide,
    steps: [step({ points: ['Who waits', 'Since when'], try: 'Send it.' }), step()],
  };
  assert.deepEqual(guideProblems({ coach: rich }), []);
  assert.deepEqual(
    voiceLines({ coach: rich }),
    voiceLines({ coach: { ...guide, steps: [step(), step()] } }),
  );
  assert.match(
    renderToStaticMarkup(h(GuideSteps, { guide: rich, words: GUIDE_WORDS.en })),
    /Since when/,
  );
  const said = guideProblems({
    coach: {
      ...guide,
      steps: [step({ points: ['a', 'b', 'c', 'd', ''] }), step({ try: 'x'.repeat(111) })],
    },
  }).join('\n');
  for (const part of ['5 points', 'a point of 0', 'a point of 111'])
    assert.ok(said.includes(part), said);
});

test('a step is a film: its task, a line for each sentence, and what to try', () => {
  assert.deepEqual(sentences('Who waits? The list says so. It took 2.5 days.'), [
    'Who waits?',
    'The list says so.',
    'It took 2.5 days.',
  ]);
  const beats = beatsOf(step({ text: 'One. Two.', shots: ['a', 'b'], try: 'Send it.' }));
  assert.deepEqual(
    beats.map(({ say, spot, kind }) => [say, spot, kind]),
    [
      ['Answer', 'next', 'task'],
      ['One.', 'a', 'text'],
      ['Two.', 'b', 'text'],
      ['Send it.', 'next', 'try'],
    ],
  );
  // With a voice the lines follow it; the thing to try comes after it.
  const marked = timeline(beats, { duration: 4, starts: [0, 1, 2.5] });
  assert.deepEqual(marked.slice(0, 4), [0, 1, 2.5, 4]);
  assert.deepEqual(
    [0, 1.2, 3, 4.1, 99].map((at) => beatAt(marked, at)),
    [0, 1, 2, 3, 3],
  );
  // A recording without marks: by the letters. No voice: by reading.
  const shared = timeline(beats, { duration: 14 });
  assert.deepEqual(shared.slice(0, 4), [0, 6 * (14 / 14), 10, 14]);
  assert.ok(timeline(beats).every((at, i, all) => i === 0 || at > all[i - 1]));
});

test('close-ups are one for each sentence and really there', () => {
  const said = guideProblems(
    { coach: { ...guide, steps: [step({ shots: ['a', 'b'] }), step()] } },
    { marked: ['next', 'a', 'person'] },
  ).join('\n');
  for (const part of ['2 shots for 1 sentences', 'nothing is marked data-guide="b"'])
    assert.ok(said.includes(part), said);
  assert.ok(!said.includes('"a" is used by no step'), said);
});

test('the opening says how long it takes', () => {
  assert.match(GUIDE_WORDS.en.length(5), /5 steps, about a minute/);
  assert.match(GUIDE_WORDS.de.length(9), /9 Schritte, etwa 3 Minuten/);
  assert.match(GUIDE_WORDS.ru.length(5), /5 шагов, примерно минута/);
  assert.match(GUIDE_WORDS.ru.length(9), /9 шагов, примерно 3 минуты/);
});

test('walking on by yourself moves the guide one step, never more', () => {
  const at = (path) => (s) => s.path === path;
  assert.equal(currentStep(guide, 0, at('/people')), 1);
  assert.equal(currentStep(guide, 0, at('/elsewhere')), 0);
  assert.equal(currentStep(guide, 1, at('/')), 1);
  assert.equal(currentStep(guide, -1, at('/')), -1);
});

test('the film says nothing on the server, the list says everything', () => {
  const card = h(GuideFilm, {
    guides: { coach: guide },
    offer: 'coach',
    label: () => 'Coach',
    isHere: () => true,
    go: () => {},
  });
  assert.equal(renderToStaticMarkup(card), '');
  const list = renderToStaticMarkup(h(GuideSteps, { guide, words: GUIDE_WORDS.en }));
  assert.match(list, /What was agreed\./);
  assert.equal(list.match(/<li/g).length, 2);
  assert.equal(list.match(/What gets lost easily/g).length, 1);
});
