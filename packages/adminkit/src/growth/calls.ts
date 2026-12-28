import type { ProspectState } from './pipeline.js';

/** What a call does to a prospect in the log; `keep` moves nothing. */
export type CallMark = 'meeting' | 'replied' | 'snoozed' | 'closed' | 'keep';

/**
 * CALLS, the other half of reaching someone. A call is one event
 * (`called`, with its outcome and the owner's note) and, like a reply, may
 * move the prospect: a meeting is a meeting, "not now" pauses it, "no" closes
 * it. Calls do not count as mail touches, so calling first does not make the
 * first mail read like a follow-up.
 */

export const CALL_OUTCOMES = [
  'meeting',
  'interested',
  'info',
  'later',
  'referral',
  'no',
  'unreached',
] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

/** What each outcome means, for a model that reads a note into the form. */
export const CALL_MEANS: Record<CallOutcome, string> = {
  meeting: 'a meeting, call or visit was agreed, or a date or time for one',
  interested: 'the right person was reached and is interested, no meeting fixed yet',
  info: 'they asked to get information by e-mail first',
  later: 'not now: call again later or on a day they named',
  referral: 'they named another person who is responsible',
  no: 'they are not interested',
  unreached: 'nobody was reached: no answer, a voicemail, or the person was not there',
};

const isDay = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The log step a call usually means. A call nobody answered moves nothing. */
export function callProposal(
  outcome: CallOutcome,
  now: Date,
  until?: string,
): { mark: CallMark; until?: string } {
  switch (outcome) {
    case 'meeting':
      return { mark: 'meeting' };
    case 'interested':
    case 'info':
    case 'referral':
      return { mark: 'replied' };
    case 'no':
      return { mark: 'closed' };
    case 'later': {
      const day =
        isDay(until) && until! > now.toISOString().slice(0, 10)
          ? until!
          : new Date(now.getTime() + 90 * 86_400_000).toISOString().slice(0, 10);
      return { mark: 'snoozed', until: day };
    }
    case 'unreached':
      return { mark: 'keep' };
  }
}

export const isCallOutcome = (v: unknown): v is CallOutcome =>
  typeof v === 'string' && (CALL_OUTCOMES as readonly string[]).includes(v);

// ---------------------------------------------------------------- who to call today

export type CallReason = 'callback' | 'retry' | 'after-mail' | 'first';
export type CallItem<U> = { unit: U; reason: CallReason; phone: string; since?: string };

/** What the call list needs of an organisation: a group and its sites, each with a phone or none. */
type Callable = {
  status: string;
  group: { phone?: string } | null;
  sites: readonly { phone?: string }[];
};

const DAY = 86_400_000;
const SETTLED = new Set(['meeting', 'pilot', 'customer', 'closed']);

/**
 * WHO TO CALL TODAY, in the order a calling hour should take them:
 *
 *   callback    a day they named has come ("call again on …")
 *   retry       nobody answered, two days or more ago
 *   after-mail  a mail went out three days or more ago and nothing came back
 *   first       never called nor written: the ones being worked on first,
 *               then the rest of the market, in the market's order (focus,
 *               then size)
 *
 * Only organisations with a phone number; none that is parked, settled
 * (meeting and beyond, or closed) or paused to a later day. Knows no
 * product: the caller passes the units in market order and each one's state.
 */
export function callList<U extends Callable>(
  units: readonly U[],
  stateOf: (unit: U) => ProspectState,
  now: Date,
  max = 12,
): CallItem<U>[] {
  const today = now.toISOString().slice(0, 10);
  const groups: Record<CallReason | 'listed', CallItem<U>[]> = {
    callback: [],
    retry: [],
    'after-mail': [],
    first: [],
    listed: [],
  };
  for (const unit of units) {
    if (unit.status === 'parked') continue;
    const phone = unit.group?.phone ?? unit.sites.find((s) => s.phone)?.phone;
    if (!phone) continue;
    const state = stateOf(unit);
    if (SETTLED.has(state.stage)) continue;
    if (state.snoozedUntil) {
      if (state.snoozedUntil.slice(0, 10) > today) continue;
      groups.callback.push({
        unit,
        reason: 'callback',
        phone,
        since: state.snoozedUntil.slice(0, 10),
      });
      continue;
    }
    const call = state.calls.at(-1);
    const touch = state.touches.at(-1);
    if (call) {
      if (call.outcome === 'unreached' && now.getTime() - Date.parse(call.at) >= 2 * DAY)
        groups.retry.push({ unit, reason: 'retry', phone, since: call.at });
      continue;
    }
    if (touch) {
      if (state.stage === 'contacted' && now.getTime() - Date.parse(touch.at) >= 3 * DAY)
        groups['after-mail'].push({ unit, reason: 'after-mail', phone, since: touch.at });
      continue;
    }
    (unit.status === 'working' ? groups.first : groups.listed).push({
      unit,
      reason: 'first',
      phone,
    });
  }
  return [
    ...groups.callback,
    ...groups.retry,
    ...groups['after-mail'],
    ...groups.first,
    ...groups.listed,
  ].slice(0, max);
}

export type CallWeek = { calls: number; reached: number; meetings: number };

/**
 * The last seven days of calling, across every organisation's log: calls
 * made, calls where somebody was reached, and meetings agreed on a call.
 */
export function callWeek(
  logs: Iterable<readonly { kind: string; at: string; data?: Record<string, unknown> }[]>,
  now: Date,
): CallWeek {
  const since = now.getTime() - 7 * DAY;
  const week: CallWeek = { calls: 0, reached: 0, meetings: 0 };
  for (const log of logs) {
    for (const e of log) {
      if (e.kind !== 'called') continue;
      const at = Date.parse(e.at);
      if (!(at > since && at <= now.getTime())) continue;
      week.calls += 1;
      if (e.data?.outcome !== 'unreached') week.reached += 1;
      if (e.data?.outcome === 'meeting') week.meetings += 1;
    }
  }
  return week;
}

/** The inputs `CallGuide`'s form posts, to read in the product's action: `form.get(CALL_FIELDS.outcome)`. */
export const CALL_FIELDS = { id: 'id', outcome: 'outcome', note: 'note', until: 'until' } as const;
