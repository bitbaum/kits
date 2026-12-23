/**
 * Who signed up, who uses the product and what they do in it: the figures of
 * the Numbers screen, from rows the product keeps anyway. Pure functions; no
 * tracking is added for them. Money, burn and the investor's figures are
 * `@bitbaum/adminkit/metrics`.
 *
 * DAYS are `YYYY-MM-DD` strings, in whichever time zone the product's query
 * writes them; `now` is turned into a day with `dayOf` (Europe/Zurich).
 */

/** Somebody with an account. */
export type Person = {
  id: string;
  /** When the account was made. */
  joined: Date;
  /** How they came or signed in: a provider, a channel, in the product's words. */
  via?: string | null;
  /** Only where the product's privacy text lets the people who run it see who somebody is. */
  name?: string | null;
  email?: string | null;
  /**
   * When they were last here, from the newest sign-in the product still keeps
   * (accountkit's `accountUsage`). It says who is here now. It says nothing
   * about earlier weeks: a session holds its last use only and expires.
   */
  lastSeen?: Date | null;
};

/** What somebody did on one day. One row per person, day and kind is enough. */
export type Use = {
  /** The person's id; `null` for somebody without an account: their acts count, they do not. */
  actor: string | null;
  day: string;
  /** What they did, in the product's words: "Asked a question". */
  what?: string;
  /** How often that day. Default 1. */
  times?: number;
};

export type UsageFacts = {
  people: readonly Person[];
  use: readonly Use[];
  /** Ids of the owner and the team: left out everywhere, or their own testing is the busiest customer. */
  team?: readonly string[];
};

/** A figure over a period and over the same length of time before it. */
export type Compared = { now: number; before: number };
/** `of` people, `n` of them. A share of nobody is not 0 %: it is not a figure yet. */
export type Share = { n: number; of: number };

export type UsageReport = {
  /** Everybody with an account. */
  people: number;
  /** Accounts made in the last 7 and 30 days. */
  joined: { week: Compared; month: Compared };
  /**
   * Different people. `today` is the day so far. `by: 'acts'`: they did
   * something. `by: 'visits'`: the product keeps no acts, so these were signed
   * in; `before` is then null, because earlier visits are not kept.
   */
  active: {
    by: 'acts' | 'visits';
    today: number;
    week: { now: number; before: number | null };
    month: { now: number; before: number | null };
  };
  /** Of the people who joined in the last 30 days, those who did anything; null without acts. */
  started: Share | null;
  /** Of the people who joined 8 to 67 days ago, those who were there a week or more after joining. */
  cameBack: Share;
  /** One entry per day, oldest first, no day left out. */
  days: { day: string; joined: number; active: number }[];
  /** One entry per 7 days ending today, oldest first; `from` is its first day. */
  weeks: { from: string; joined: number }[];
  /** What was done in the last 30 days, by the number of people, then of times. */
  did: { what: string; people: number; times: Compared }[];
  /** How everybody came, most first. Empty when the product does not say. */
  via: { name: string; people: number }[];
  /** The newest accounts, each with when they were last active and on how many of the last 30 days. */
  newest: (Person & { lastActive: string | null; activeDays: number })[];
};

const DAY = 24 * 60 * 60_000;

/** The calendar day of a moment. */
export function dayOf(at: Date, timeZone = 'Europe/Zurich'): string {
  // en-CA writes YYYY-MM-DD.
  return at.toLocaleDateString('en-CA', { timeZone });
}

/** The day `n` days after `day` (before it, when negative). */
export function plusDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** The figures of the Numbers screen. */
export function usageReport(
  facts: UsageFacts,
  now: Date,
  { days = 91, newest = 50, timeZone = 'Europe/Zurich' } = {},
): UsageReport {
  const team = new Set(facts.team);
  const people = facts.people.filter((p) => !team.has(p.id));
  const use = facts.use.filter((u) => u.actor === null || !team.has(u.actor));
  const today = dayOf(now, timeZone);
  const byActs = use.some((u) => u.actor !== null);
  const seenOn = new Map(
    people.flatMap((p) => (p.lastSeen ? [[p.id, dayOf(p.lastSeen, timeZone)] as const] : [])),
  );
  const joinedOn = new Map(people.map((p) => [p.id, dayOf(p.joined, timeZone)]));

  /** The last `length` days (today included), and the `length` before them. */
  const within = (day: string, length: number, back = 0) =>
    day > plusDays(today, -length * (back + 1)) && day <= plusDays(today, -length * back);
  const compare = (count: (back: number) => number): Compared => ({
    now: count(0),
    before: count(1),
  });
  const joinedIn = (length: number) =>
    compare((back) => [...joinedOn.values()].filter((day) => within(day, length, back)).length);
  const actorsOf = (rows: readonly Use[]) =>
    new Set(rows.flatMap((u) => (u.actor === null ? [] : [u.actor])));
  const seenIn = (length: number) =>
    [...seenOn.values()].filter((day) => within(day, length)).length;
  const activeIn = (length: number) =>
    byActs
      ? compare((back) => actorsOf(use.filter((u) => within(u.day, length, back))).size)
      : { now: seenIn(length), before: null };

  const daysOf = new Map<string, Set<string>>();
  const byDay = new Map<string, Set<string>>();
  for (const { actor, day } of use) {
    if (actor === null || day > today) continue;
    daysOf.set(actor, (daysOf.get(actor) ?? new Set()).add(day));
    byDay.set(day, (byDay.get(day) ?? new Set()).add(actor));
  }
  const joinedPerDay = new Map<string, number>();
  for (const day of joinedOn.values()) joinedPerDay.set(day, (joinedPerDay.get(day) ?? 0) + 1);

  const recent = [...joinedOn].filter(([, day]) => within(day, 30));
  // Long enough ago that a week has passed since; recent enough to say how it is now.
  const older = [...joinedOn].filter(
    ([, day]) => day <= plusDays(today, -8) && day >= plusDays(today, -67),
  );

  const did = new Map<string, { people: Set<string>; now: number; before: number }>();
  for (const { actor, day, what, times = 1 } of use) {
    if (!what) continue;
    const period = within(day, 30) ? 'now' : within(day, 30, 1) ? 'before' : null;
    if (!period) continue;
    const row = did.get(what) ?? { people: new Set(), now: 0, before: 0 };
    row[period] += times;
    if (period === 'now' && actor !== null) row.people.add(actor);
    did.set(what, row);
  }
  const via = new Map<string, number>();
  for (const { via: name } of people) if (name) via.set(name, (via.get(name) ?? 0) + 1);

  return {
    people: people.length,
    joined: { week: joinedIn(7), month: joinedIn(30) },
    active: {
      by: byActs ? 'acts' : 'visits',
      today: byActs ? (byDay.get(today)?.size ?? 0) : seenIn(1),
      week: activeIn(7),
      month: activeIn(30),
    },
    started: byActs
      ? { n: recent.filter(([id]) => daysOf.has(id)).length, of: recent.length }
      : null,
    cameBack: {
      n: older.filter(([id, day]) =>
        [...(daysOf.get(id) ?? []), seenOn.get(id) ?? ''].some(
          (there) => there >= plusDays(day, 7),
        ),
      ).length,
      of: older.length,
    },
    days: Array.from({ length: days }, (_, i) => {
      const day = plusDays(today, i - days + 1);
      return { day, joined: joinedPerDay.get(day) ?? 0, active: byDay.get(day)?.size ?? 0 };
    }),
    weeks: Array.from({ length: Math.floor(days / 7) }, (_, i, all = Math.floor(days / 7)) => {
      const from = plusDays(today, (i - all) * 7 + 1);
      const joined = Array.from({ length: 7 }, (_, d) => joinedPerDay.get(plusDays(from, d)) ?? 0);
      return { from, joined: joined.reduce((a, b) => a + b, 0) };
    }),
    did: [...did]
      .map(([what, row]) => ({
        what,
        people: row.people.size,
        times: { now: row.now, before: row.before },
      }))
      .sort(
        (a, b) => b.people - a.people || b.times.now - a.times.now || a.what.localeCompare(b.what),
      ),
    via: [...via]
      .map(([name, n]) => ({ name, people: n }))
      .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name)),
    newest: [...people]
      .sort((a, b) => b.joined.getTime() - a.joined.getTime())
      .slice(0, newest)
      .map((person) => {
        const active = [...(daysOf.get(person.id) ?? [])].sort();
        const there = [active.at(-1), seenOn.get(person.id)].filter((day) => day !== undefined);
        return {
          ...person,
          lastActive: there.sort().at(-1) ?? null,
          activeDays: active.filter((day) => within(day, 30)).length,
        };
      }),
  };
}
