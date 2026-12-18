import type { PreparedAction } from '../actions.js';
import type { SpendAlarm } from './safety.js';

/** The product's words for the two alarms, in the reader's language. */
export type SpendWords = {
  /** "2 ways can cost money today" */
  open: (count: number) => string;
  openDetail: string;
  /** "Models cost CHF 12.40 more than payers fund" */
  over: (amount: string) => string;
  overDetail: string;
  /** The button: "See what can cost money" */
  act: string;
};

/**
 * The alarm as prepared work for the Inbox and the Overview: one item when a
 * path can run up a bill today, one when costs went past what payers fund.
 * Both are `now` and lead to the safety page (`href`, default `money/safety`).
 * `money` writes an amount in micro-units the way the reader reads money.
 */
export function spendActions(
  alarm: SpendAlarm,
  words: SpendWords,
  opts: { money: (micro: number) => string; href?: string },
): PreparedAction[] {
  const act = { label: words.act, href: opts.href ?? 'money/safety' };
  const out: PreparedAction[] = [];
  if (alarm.open.length) {
    out.push({
      id: 'money:spend-open',
      area: 'money',
      urgency: 'now',
      title: words.open(alarm.open.length),
      detail: words.openDetail,
      act,
    });
  }
  if (alarm.overMicro !== null) {
    out.push({
      id: 'money:spend-over',
      area: 'money',
      urgency: 'now',
      title: words.over(opts.money(alarm.overMicro)),
      detail: words.overDetail,
      act,
    });
  }
  return out;
}
