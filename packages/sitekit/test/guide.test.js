import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { currentStep, guideProblems, voiceLines } from '@bitbaum/sitekit/guide';
import { GUIDE_WORDS, GuideCard, GuideSteps } from '@bitbaum/sitekit/guide/react';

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

test('the opening card says how long it takes', () => {
  assert.match(GUIDE_WORDS.en.length(5), /5 steps, about a minute/);
  assert.match(GUIDE_WORDS.de.length(9), /9 Schritte, etwa 2 Minuten/);
});

test('walking on by yourself moves the guide one step, never more', () => {
  const at = (path) => (s) => s.path === path;
  assert.equal(currentStep(guide, 0, at('/people')), 1);
  assert.equal(currentStep(guide, 0, at('/elsewhere')), 0);
  assert.equal(currentStep(guide, 1, at('/')), 1);
  assert.equal(currentStep(guide, -1, at('/')), -1);
});

test('the card says nothing on the server, the list says everything', () => {
  const card = h(GuideCard, {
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
