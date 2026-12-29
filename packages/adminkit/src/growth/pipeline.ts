/**
 * GROWTH, the part of running a product that finds its next customer:
 * outreach to organisations, one person and one message at a time. The product
 * brings its prospects, its words and its storage; nothing here names a
 * sector, a language or a person.
 *
 * THE RULES IT ENFORCES:
 *
 *   - Nothing is sent without a person. A step is a DRAFT; the owner reads
 *     it, edits it, and presses send. Swiss law asks for consent before mass
 *     advertising mail, so there is no bulk path at all.
 *   - A signal counts only if it ties to the pain the offer solves. A job ad
 *     that asks for the skill is a signal; the size of the place is not.
 *   - A sequence is short (four touches at most), the gaps grow, every touch
 *     adds something new, and ANY answer stops it.
 *   - Counts sit beside every rate (`results`): five replies out of twelve is
 *     a different fact from five out of five hundred.
 *
 * STATE IS A FOLD OVER EVENTS. Nothing is updated in place: a sent mail, a
 * reply, a meeting, an address learned are each one row in the product's own
 * log, and where a prospect stands is computed from them. A wrong click is
 * undone by the next event rather than by editing the past.
 */

export const STAGES = [
  'new',
  'contacted',
  'replied',
  'meeting',
  'pilot',
  'customer',
  'closed',
] as const;
export type Stage = (typeof STAGES)[number];

/** Something seen in public that says this organisation has the problem now. */
export type Signal = {
  /** What kind of evidence: a job ad, a training offer, something they published, a figure. */
  kind: 'job-ad' | 'training' | 'published' | 'figure';
  /** What it says, quoted where possible. */
  text: string;
  /** Where it was read. A signal without a source is not a signal. */
  url: string;
  /** When it was read (ISO date). A signal goes stale. */
  seen: string;
  /** Whether it ties to the pain the offer solves. Only these raise the grade. */
  tiesToPain: boolean;
};

export type Contact = {
  /** The role first: a name changes, the role is who decides. */
  role: string;
  name?: string;
  /** Where the name was read, when there is one. */
  source?: string;
  /** They know the owner: asked like a person, not worked like a list (`KNOWN_CADENCE`). */
  known?: boolean;
  /** An address already known (from the market's contacts), offered in the send form. */
  email?: string;
};

/**
 * ONE PERSON to talk to, and the organisation they belong to. An organisation
 * is made of people: several prospects may name the same one, each with their
 * own log, and `byOrganisation` says where it stands as a whole.
 */
export type Prospect = {
  /** Stable, lowercase, hyphenated: it keys the event log. */
  id: string;
  organisation: string;
  /** The product's own segment id. */
  segment: string;
  /** Region, as the product names it. */
  region: string;
  /** The language the organisation is written to in (BCP 47). */
  language: string;
  contact: Contact;
  signals: readonly Signal[];
  /** Why them, in one sentence, for the owner. */
  why: string;
  /** The one sentence of the first mail that only fits THIS organisation. Ties to a signal. */
  hook: string;
  /** The question the first mail ends on. */
  ask: string;
  /** The first mail's subject, where the segment's would not fit (a partner is written to about one specific thing). */
  subject?: string;
  /** Lower comes first among equals; the strategy's order. */
  order: number;
};

/** One row of the log. `subject` is `prospect:<id>` or `post:<id>`. */
export type GrowthEvent = {
  subject: string;
  kind:
    | 'address' // the owner gave a mail address (`data.email`, `data.name`)
    | 'sent' // a touch went out (`data.step`, `data.body`, `data.via`: "here" | "elsewhere")
    | 'called' // a phone call (`data.outcome`, `data.note`): reaches them, but is not a mail touch
    | 'replied'
    | 'meeting' // agreed; `data.on` (ISO) when the time is known
    | 'interviewed' // a conversation took place (`interviews.ts`)
    | 'pilot'
    | 'customer'
    | 'snoozed' // `data.until` (ISO)
    | 'closed' // `data.reason`
    | 'reopened'
    | 'posted'; // a post went out (`data.channel`)
  at: string;
  data?: Record<string, string | number>;
};

export type ProspectState = {
  stage: Stage;
  /** The furthest stage ever reached, kept when the file is closed: the results count it. */
  furthest: Exclude<Stage, 'closed'>;
  email?: string;
  name?: string;
  /** Touches that went out, oldest first. */
  touches: { step: number; at: string }[];
  /** Calls, oldest first, with what came of each. */
  calls: { at: string; outcome?: string }[];
  /** The agreed time of a meeting that has not taken place yet. */
  meetingOn?: string;
  snoozedUntil?: string;
  closedReason?: string;
};

const RANK: Record<Stage, number> = {
  new: 0,
  contacted: 1,
  replied: 2,
  meeting: 3,
  pilot: 4,
  customer: 5,
  closed: 6,
};

/** Where a prospect stands, from its events in the order they happened. */
export function stateOf(events: readonly GrowthEvent[]): ProspectState {
  const state: ProspectState = { stage: 'new', furthest: 'new', touches: [], calls: [] };
  // A stage only moves forward, except through `closed` and `reopened`: a
  // late "sent" after a reply does not undo the reply.
  const advance = (to: Stage) => {
    if (state.stage === 'closed') return;
    if (RANK[to] > RANK[state.stage]) state.stage = to;
    if (to !== 'closed' && RANK[to] > RANK[state.furthest]) state.furthest = to;
  };
  for (const event of [...events].sort((a, b) => a.at.localeCompare(b.at))) {
    switch (event.kind) {
      case 'address':
        if (typeof event.data?.email === 'string' && event.data.email)
          state.email = event.data.email;
        if (typeof event.data?.name === 'string' && event.data.name) state.name = event.data.name;
        break;
      case 'sent':
        state.touches.push({
          step: Number(event.data?.step ?? state.touches.length),
          at: event.at,
        });
        advance('contacted');
        break;
      case 'called':
        state.calls.push({
          at: event.at,
          ...(typeof event.data?.outcome === 'string' ? { outcome: event.data.outcome } : {}),
        });
        advance('contacted');
        break;
      case 'meeting':
        state.meetingOn = typeof event.data?.on === 'string' ? event.data.on : undefined;
        advance('meeting');
        break;
      case 'interviewed':
        state.meetingOn = undefined;
        advance('meeting');
        break;
      case 'replied':
      case 'pilot':
      case 'customer':
        advance(event.kind);
        break;
      case 'snoozed':
        state.snoozedUntil = typeof event.data?.until === 'string' ? event.data.until : undefined;
        break;
      case 'closed':
        state.stage = 'closed';
        state.meetingOn = undefined;
        state.closedReason = typeof event.data?.reason === 'string' ? event.data.reason : undefined;
        break;
      case 'reopened':
        state.stage = state.touches.length > 0 || state.calls.length > 0 ? 'contacted' : 'new';
        state.closedReason = undefined;
        break;
      case 'posted':
        break;
    }
  }
  return state;
}

/**
 * How warm a prospect is, from what can be checked from outside: signals
 * that tie to the pain, and how fresh they are. A signal older than
 * `staleAfterDays` counts half. Not a score to admire: an order to work in.
 */
export type Grade = 'hot' | 'warm' | 'cold';

export function gradeOf(
  prospect: Pick<Prospect, 'signals'>,
  now: Date,
  staleAfterDays = 120,
): Grade {
  const weight = prospect.signals
    .filter((s) => s.tiesToPain)
    .reduce((sum, s) => sum + (daysBetween(s.seen, now) > staleAfterDays ? 0.5 : 1), 0);
  return weight >= 2 ? 'hot' : weight >= 1 ? 'warm' : 'cold';
}

/**
 * The days after the first touch on which each further touch is due. Gaps
 * grow; four touches in all, the last of which closes the file politely.
 */
export const CADENCE: readonly number[] = [0, 4, 9, 16];

/** Somebody who knows the owner is asked once and reminded once. */
export const KNOWN_CADENCE: readonly number[] = [0, 7];

export type NextStep =
  | { kind: 'write'; step: number; due: string }
  | { kind: 'wait'; step: number; due: string }
  | { kind: 'none'; why: 'answered' | 'closed' | 'done' | 'snoozed' };

/** What to do next with a prospect, on `now`. */
export function nextStep(
  state: ProspectState,
  now: Date,
  cadence: readonly number[] = CADENCE,
): NextStep {
  if (state.stage === 'closed') return { kind: 'none', why: 'closed' };
  // Any answer ends the sequence: from here it is a conversation, not a cadence.
  if (RANK[state.stage] >= RANK.replied) return { kind: 'none', why: 'answered' };
  if (state.snoozedUntil && state.snoozedUntil > now.toISOString())
    return { kind: 'none', why: 'snoozed' };
  const step = state.touches.length;
  if (step >= cadence.length) return { kind: 'none', why: 'done' };
  if (step === 0) return { kind: 'write', step: 0, due: now.toISOString() };
  const first = state.touches[0]!.at;
  const due = new Date(new Date(first).getTime() + cadence[step]! * DAY).toISOString();
  return due <= now.toISOString() ? { kind: 'write', step, due } : { kind: 'wait', step, due };
}

/** The results, every rate with the count it came from. */
export type Results = {
  prospects: number;
  contacted: number;
  replied: number;
  meetings: number;
  pilots: number;
  customers: number;
  /** "3 of 12": never a bare percentage. */
  rate: (part: number, whole: number) => string;
};

export function results(states: readonly ProspectState[]): Results {
  const reached = (stage: Stage) => states.filter((s) => RANK[s.furthest] >= RANK[stage]).length;
  return {
    prospects: states.length,
    contacted: states.filter((s) => s.touches.length > 0 || s.calls.length > 0).length,
    replied: reached('replied'),
    meetings: reached('meeting'),
    pilots: reached('pilot'),
    customers: reached('customer'),
    rate: (part, whole) =>
      whole === 0 ? '–' : `${part} of ${whole} (${Math.round((100 * part) / whole)}%)`,
  };
}

const DAY = 86_400_000;

function daysBetween(isoDate: string, now: Date): number {
  return (now.getTime() - new Date(isoDate).getTime()) / DAY;
}
