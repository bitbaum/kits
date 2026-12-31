/**
 * A walkthrough: somebody's job, step by step, told in the real product.
 *
 * One text serves three places: the film over the product (`GuideFilm`, `/guide/react`),
 * the list on a website (`GuideSteps`) and the voice (`sitekit-guide-voice`).
 * So a promise on the website is a thing the walkthrough shows.
 *
 * WHY IT IS SHAPED THIS WAY. People finish a tour they chose to start and few
 * finish one past five steps, so a guide is offered and has five at most,
 * unless it follows ONE case from start to end and says so (`maxSteps`). It
 * starts from the reader's problem, and each step names their task first and
 * the product second. Libraries such as driver.js and NextStep.js (both MIT)
 * point at parts of a page; what they leave out is why the reader should care,
 * the other side of the same matter, and a voice. That is what this adds.
 *
 * Pure: no React, no DOM.
 */

import { sentences } from './film.js';

export { beatAt, beatsOf, readingTime, sentences, timeline } from './film.js';
export type { Beat, Recording } from './film.js';

export interface GuideStep {
  /** Whose screen this is, where a product has several sides. */
  as?: string;
  path: string;
  /** The part of the page this is about: one of the names in its `data-guide`. */
  spot: string;
  /**
   * Where to look, sentence by sentence of `text`: the close-ups inside the
   * part. One for each sentence; without them the whole part stays in the light.
   */
  shots?: readonly string[];
  /** The reader's own task, a few words: «Ask how it is going». */
  task: string;
  /** What easily gets lost in this task without the product. */
  lost?: string;
  /** How the product makes the task easy. The voice says this. */
  text: string;
  /** What to look at on this page, a few words each. Read, never spoken. */
  points?: readonly string[];
  /** Something to press right now: «Change the text and send it». */
  try?: string;
}

export interface Guide {
  /** The problem, in the words of the person who has it. */
  problem: string;
  /** Their job in one sentence. */
  work?: string;
  steps: readonly GuideStep[];
}

export type GuideSet = Readonly<Record<string, Guide>>;

/** Where a reader is: step -1 is the opening, past the last is the end. */
export interface GuideRun {
  id: string;
  step: number;
}

/** The file name of a step's voice, without its ending. */
export function voiceName(id: string, step: number): string {
  return `${id}-${step + 1}`;
}

/** What the voice says: the task, then how the product helps. */
export function spokenText(step: GuideStep): string {
  return `${step.task}. ${step.text}`;
}

/** Every spoken line by file name. */
export function voiceLines(guides: GuideSet): Record<string, string> {
  return Object.fromEntries(
    Object.entries(guides).flatMap(([id, guide]) =>
      guide.steps.map((step, index) => [voiceName(id, index), spokenText(step)]),
    ),
  );
}

/**
 * Which step is on screen. Somebody who opens the next page without our button
 * is simply one step on.
 */
export function currentStep(
  guide: Guide,
  step: number,
  isHere: (step: GuideStep) => boolean,
): number {
  const now = guide.steps[step];
  const next = guide.steps[step + 1];
  return step >= 0 && now && next && !isHere(now) && isHere(next) ? step + 1 : step;
}

export interface GuideRules {
  /** The `data-guide` values the product's source really has. */
  marked?: Iterable<string>;
  /** The sides a step may be shown as. */
  sides?: Iterable<string>;
  /** What the recordings say (`index.json`), to catch a changed sentence. */
  spoken?: Readonly<Record<string, string>>;
  maxSteps?: number;
  maxText?: number;
  /** Longest point or `try`. More than four points are not read. */
  maxPoint?: number;
}

/**
 * What is wrong with a set of guides, in words; empty when nothing is. For a
 * product's own test: a renamed part or a changed sentence fails there instead
 * of in front of a customer.
 */
export function guideProblems(guides: GuideSet, rules: GuideRules = {}): string[] {
  const { maxSteps = 5, maxText = 190, maxPoint = 110 } = rules;
  const marked = rules.marked && new Set(rules.marked);
  const sides = rules.sides && new Set(rules.sides);
  const used = new Set<string>();
  const problems: string[] = [];
  for (const [id, guide] of Object.entries(guides)) {
    if (!guide.problem.trim()) problems.push(`${id}: no problem to start from`);
    if (guide.steps.length < 2 || guide.steps.length > maxSteps)
      problems.push(`${id}: ${guide.steps.length} steps, 2 to ${maxSteps} get finished`);
    guide.steps.forEach((step, index) => {
      const at = `${id} ${index + 1}`;
      for (const spot of [step.spot, ...(step.shots ?? [])]) {
        used.add(spot);
        if (marked && !marked.has(spot))
          problems.push(`${at}: nothing is marked data-guide="${spot}"`);
      }
      if (step.shots && step.shots.length !== sentences(step.text).length)
        problems.push(
          `${at}: ${step.shots.length} shots for ${sentences(step.text).length} sentences`,
        );
      if (!step.task.trim()) problems.push(`${at}: names no task`);
      if (step.text.length > maxText)
        problems.push(`${at}: ${step.text.length} characters, at most ${maxText}`);
      if (step.points && step.points.length > 4)
        problems.push(`${at}: ${step.points.length} points, at most 4 are read`);
      for (const line of [...(step.points ?? []), ...(step.try === undefined ? [] : [step.try])])
        if (!line.trim() || line.length > maxPoint)
          problems.push(`${at}: a point of ${line.length} characters, 1 to ${maxPoint}`);
      if (sides && step.as !== undefined && !sides.has(step.as))
        problems.push(`${at}: there is no side «${step.as}»`);
    });
  }
  for (const spot of marked ?? [])
    if (!used.has(spot)) problems.push(`data-guide="${spot}" is used by no step`);
  if (rules.spoken) {
    const lines = voiceLines(guides);
    for (const [file, text] of Object.entries(lines))
      if (rules.spoken[file] !== text) problems.push(`${file}: the recording says something else`);
    for (const file of Object.keys(rules.spoken))
      if (!(file in lines)) problems.push(`${file}: a recording without a step`);
  }
  return problems;
}
