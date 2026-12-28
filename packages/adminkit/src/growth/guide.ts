import type { CallOutcome } from './calls.js';

/**
 * A PHONE GUIDE: what to say, what they are likely to answer, and what to
 * say to that. Written before the call and followed during it, so it is
 * there at once and says the same thing every time; no model writes it while
 * somebody is on the line.
 *
 * It is a conversation, not a speech: a step is one thing said aloud, then
 * the answers it usually gets. An answer may lead to another step, or end the
 * call with an outcome.
 */
export type GuideAnswer = {
  /** What they say, as short as they would say it. */
  they: string;
  /** What to say back. */
  you: string;
  /** The step this leads to; without it, the one after. */
  then?: string;
  /** The call ends here, with this result already chosen in the form. */
  outcome?: CallOutcome;
};

export type GuideStep = {
  id: string;
  /** What this step is for, in the caller's words: «The right person». */
  title: string;
  /** Read aloud. One breath or two. */
  say: string;
  /** What to listen for or write down. */
  listen?: string;
  answers?: readonly GuideAnswer[];
};

export type CallGuide = {
  /** What a good call ends with: one sentence. */
  goal: string;
  /** Checked before dialling. */
  before?: readonly string[];
  steps: readonly GuideStep[];
  /** What they may say at any moment. */
  objections: readonly { they: string; you: string }[];
  /** What is never said, however well the call goes. */
  never?: readonly string[];
  /** Said to a machine. */
  voicemail: string;
};

export type GuideProblem =
  | 'empty'
  | 'unfilled-slot'
  | 'too-long' // a step nobody lets you finish: over `MAX_SPOKEN`
  | 'dead-end' // an answer leads to a step that is not there
  | 'twice'; // two steps with one id

/** Words in one step: about twenty seconds of speaking. */
export const MAX_SPOKEN = 55;

const count = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** What is wrong with a guide, for a product's own test: a caller must never meet it on the phone. */
export function guideProblems(guide: CallGuide): GuideProblem[] {
  const found = new Set<GuideProblem>();
  const ids = guide.steps.map((step) => step.id);
  if (new Set(ids).size !== ids.length) found.add('twice');
  const spoken = [
    ...guide.steps.flatMap((s) => [s.say, ...(s.answers ?? []).map((a) => a.you)]),
    ...guide.objections.map((o) => o.you),
    guide.voicemail,
  ];
  if (guide.steps.length === 0 || !guide.goal.trim() || spoken.some((s) => !s.trim()))
    found.add('empty');
  if (/\{[a-z][a-zA-Z]*\}/.test(JSON.stringify(guide))) found.add('unfilled-slot');
  if (spoken.some((s) => count(s) > MAX_SPOKEN)) found.add('too-long');
  if (guide.steps.some((s) => s.answers?.some((a) => a.then && !ids.includes(a.then))))
    found.add('dead-end');
  return [...found];
}

/** The guide for one call: every `{slot}` filled. An unknown slot stays, and `guideProblems` names it. */
export function fillGuide(guide: CallGuide, values: Record<string, string>): CallGuide {
  const into = (value: unknown): unknown =>
    typeof value === 'string'
      ? value.replace(/\{([a-z][a-zA-Z]*)\}/g, (whole, key: string) =>
          Object.hasOwn(values, key) ? values[key]! : whole,
        )
      : Array.isArray(value)
        ? value.map(into)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, into(v)]))
          : value;
  return into(guide) as CallGuide;
}

/**
 * WHAT A CUSTOMER GOES THROUGH, from the first mail to the decision, each
 * step with the mail they get or the page they open. For the person who
 * sells: seen once before calling, and to answer «what happens then?».
 * The product hands in the mails it really sends.
 */
export type PathStep = {
  id: string;
  /** Who acts: the seller, the customer, or the product by itself. */
  who: 'you' | 'them' | 'auto';
  /** When: «Day 0», «after three first checks». */
  when: string;
  title: string;
  text?: string;
  mail?: { subject: string; body: string };
  /** What they open. */
  link?: { label: string; href: string };
};
