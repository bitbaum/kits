import { MAX_SPOKEN } from './guide.js';
import type { GrowthEvent } from './pipeline.js';

/**
 * A CONVERSATION WITH SOMEBODY WHO DOES THE WORK, and a demo inside it. The
 * product brings the parts and the words; this keeps the order that makes it
 * worth their time: their work first, the product after, and at the end one
 * thing agreed. What they said is one event in the log, a note per part, so
 * the answers of several people can be read side by side.
 */
export type InterviewPart = {
  id: string;
  /** What this part is for: «Your day». */
  title: string;
  minutes?: number;
  /** Read aloud. One breath or two. */
  say: string;
  /** Further questions, when the answer is short. */
  ask?: readonly string[];
  /** What to listen for or write down. */
  listen?: string;
  /** What is opened and handed over: the demo in their role. */
  show?: { label: string; href: string };
};

export type InterviewGuide = {
  /** What a good conversation ends with: one sentence. */
  goal: string;
  before?: readonly string[];
  parts: readonly InterviewPart[];
  never?: readonly string[];
};

export type InterviewProblem =
  | 'empty'
  | 'unfilled-slot'
  | 'too-long' // over `MAX_SPOKEN` words in one go
  | 'twice' // two parts with one id
  | 'shows-first'; // the product before a single question about their work

/** What is wrong with a guide, for a product's own test. */
export function interviewProblems(guide: InterviewGuide): InterviewProblem[] {
  const found = new Set<InterviewProblem>();
  const spoken = guide.parts.flatMap((part) => [part.say, ...(part.ask ?? [])]);
  if (!guide.goal.trim() || guide.parts.length === 0 || spoken.some((s) => !s.trim()))
    found.add('empty');
  if (/\{[a-z][a-zA-Z]*\}/.test(JSON.stringify(guide))) found.add('unfilled-slot');
  if (spoken.some((s) => s.trim().split(/\s+/).length > MAX_SPOKEN)) found.add('too-long');
  if (new Set(guide.parts.map((part) => part.id)).size !== guide.parts.length) found.add('twice');
  const shown = guide.parts.findIndex((part) => part.show);
  const asked = guide.parts.findIndex((part) => !part.show && spokenQuestion(part));
  if (shown >= 0 && (asked < 0 || asked > shown)) found.add('shows-first');
  return [...found];
}

const spokenQuestion = (part: InterviewPart) =>
  [part.say, ...(part.ask ?? [])].join(' ').includes('?');

/** Would it help them at work? Asked at the end, in these three. */
export const HELPS = ['yes', 'partly', 'no'] as const;
export type Helps = (typeof HELPS)[number];

/** What `InterviewGuide` posts; a part's note is `note.<part id>`. */
export const INTERVIEW_FIELDS = {
  id: 'id',
  helps: 'helps',
  next: 'next',
  note: (part: string) => `${NOTE}${part}`,
} as const;
const NOTE = 'note.';

export type Interview = {
  at: string;
  helps?: Helps;
  /** What was agreed. */
  next?: string;
  /** What they said, by part. */
  notes: Record<string, string>;
};

/** Longer than anybody types during a conversation; a paste is cut here. */
export const MAX_NOTE = 4000;

/**
 * The posted form as the `data` of an `interviewed` event: only the guide's
 * own parts, only what was filled in. Null when nothing was.
 */
export function readInterview(
  form: { get(name: string): unknown },
  guide: Pick<InterviewGuide, 'parts'>,
): Record<string, string> | null {
  const data: Record<string, string> = {};
  const take = (name: string) => {
    const value = form.get(name);
    if (typeof value === 'string' && value.trim()) data[name] = value.trim().slice(0, MAX_NOTE);
  };
  for (const part of guide.parts) take(INTERVIEW_FIELDS.note(part.id));
  take(INTERVIEW_FIELDS.next);
  const helps = form.get(INTERVIEW_FIELDS.helps);
  if (isHelps(helps)) data[INTERVIEW_FIELDS.helps] = helps;
  return Object.keys(data).length > 0 ? data : null;
}

const isHelps = (value: unknown): value is Helps =>
  typeof value === 'string' && (HELPS as readonly string[]).includes(value);

/** The conversations in one log, oldest first. */
export function interviewsOf(events: readonly GrowthEvent[]): Interview[] {
  return events
    .filter((event) => event.kind === 'interviewed')
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(({ at, data = {} }) => ({
      at,
      ...(isHelps(data.helps) ? { helps: data.helps } : {}),
      ...(data.next ? { next: String(data.next) } : {}),
      notes: Object.fromEntries(
        Object.entries(data)
          .filter(([key]) => key.startsWith(NOTE))
          .map(([key, value]) => [key.slice(NOTE.length), String(value)]),
      ),
    }));
}

export type Said = { part: string; title: string; said: { who: string; text: string }[] };

/**
 * What everybody said, question by question instead of person by person: the
 * same sentence from three people is what to build next. Parts nobody
 * answered are left out.
 */
export function whatTheySaid(
  parts: readonly Pick<InterviewPart, 'id' | 'title'>[],
  people: readonly { who: string; interviews: readonly Interview[] }[],
): Said[] {
  return parts
    .map(({ id, title }) => ({
      part: id,
      title,
      said: people.flatMap(({ who, interviews }) =>
        interviews.flatMap(({ notes }) => (notes[id] ? [{ who, text: notes[id] }] : [])),
      ),
    }))
    .filter(({ said }) => said.length > 0);
}
