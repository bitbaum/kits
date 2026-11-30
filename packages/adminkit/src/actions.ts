/**
 * What the back office puts in front of somebody: work that is PREPARED.
 *
 * WHY. The first Overview (heidi, 2026-11-30) listed what was wrong («1 pilot
 * request waiting») and left the work to the reader, under a table of sixteen
 * visitor counts nobody could act on. The owner's bar that day: "one person
 * should be able to run any organisation … the thing would be proactive". So
 * an item here is not a notice. It says what happened, and it carries the
 * next step already done as far as a machine can do it: the reply written,
 * the post worded, the page to open named. The person approves, edits or
 * skips.
 *
 * THE CONTRACT every product fills (this file knows no product): a product
 * has providers, one per area of running it, each returning the actions it
 * sees now. An action without something to do is refused by the type.
 */
export const AREAS = ['customers', 'growth', 'quality', 'money', 'health', 'people'] as const;
export type Area = (typeof AREAS)[number];

export type Draft = {
  /** What kind of thing was written: a mail to send from here, or words to post somewhere else. */
  kind: 'mail' | 'post';
  body: string;
  /** For a mail: who it goes to and under which subject. */
  to?: string;
  subject?: string;
};

/** The one thing to press. `href` is a path inside the back office (`inbox`), or a full path or address used as written. */
export type Act = { label: string; href: string };

export type PreparedAction = {
  /** Stable for the same thing, so a list does not flicker and a done item can be told apart. */
  id: string;
  area: Area;
  /** `now`: somebody is waiting or something is broken. `soon`: it helps, today or this week. */
  urgency: 'now' | 'soon';
  /** What happened, in one plain sentence. */
  title: string;
  /** Why it matters, or what is proposed. */
  detail?: string;
  /** The work already done. */
  draft?: Draft;
  /** The one thing to press, and where it leads. Required: a notice is not an action. */
  act: Act;
  /** When the thing happened (ISO), for ordering: the oldest waiting goes first. */
  since?: string;
};

export type Provider = () => Promise<PreparedAction[]>;

/** Most to show on the Overview; the rest are one tap away. */
export const SHOWN = 5;

/**
 * Every provider's actions, the urgent first, then the oldest waiting; an
 * action without `since` goes after the dated ones. The same `id` twice is
 * shown once (the first provider's). A provider that fails says nothing
 * rather than taking the page down: the Health screen is where a failure is
 * reported, not a blank Overview.
 */
export async function prepared(providers: readonly Provider[]): Promise<PreparedAction[]> {
  const found = (
    await Promise.all(
      providers.map(async (provider) => {
        try {
          return await provider();
        } catch {
          return [] as PreparedAction[];
        }
      }),
    )
  ).flat();
  const seen = new Set<string>();
  return found
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) =>
      a.urgency === b.urgency
        ? (a.since ?? '9').localeCompare(b.since ?? '9')
        : a.urgency === 'now'
          ? -1
          : 1,
    );
}

/** This week against last week, as the Overview's tiles show it. `label` is the product's word for the number. */
export type Trend = { label: string; now: number; before: number };

export function trendWord(t: Pick<Trend, 'now' | 'before'>): 'up' | 'down' | 'same' {
  return t.now > t.before ? 'up' : t.now < t.before ? 'down' : 'same';
}

/**
 * Where an `href` of the back office leads. A bare path (`inbox`,
 * `inbox#r-7`, ``) is inside the back office, under `base`; anything that
 * starts with `/`, `#`, `?` or a scheme is used as written.
 */
export function officeHref(base: string, href: string): string {
  if (/^([/#?]|[a-z][a-z0-9+.-]*:)/i.test(href)) return href;
  const root = base.replace(/\/+$/, '');
  return href ? `${root}/${href}` : root || '/';
}
