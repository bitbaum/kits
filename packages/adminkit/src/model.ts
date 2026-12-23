/** What the product hands the Inbox, Health and Money screens. Plain data: the package reads nothing itself. */
import type { Act } from './actions.js';

/** Something somebody sent: a request, feedback, a report. */
export type InboxItem = {
  id: string;
  /** ISO. */
  receivedAt: string;
  /** Who it is from, as the headline: an organisation or a person. */
  from: string;
  /** Under the headline, in the product's words: «Anna Muster, Pflegeleitung · 12 Personen». */
  byline?: string;
  /** The product's word for what kind of thing it is: «Pflege», «Feedback». */
  kind?: string;
  /** What they wrote. */
  message?: string;
  /** The address a reply goes to. Without it the item can only be closed. */
  replyTo?: string;
  /** The reply already written, for the person to read, adjust and send. */
  draft?: string;
  done: boolean;
  /** Where it is dealt with, when that is not here: the conversation, the order. */
  act?: Act;
  /** The reply that was sent, kept with the item. */
  reply?: { text: string; at: string };
};

/** One of the four things every product has; the catalogue has their words. */
export const HEALTH_CHECKS = ['site', 'data', 'mail', 'chat'] as const;
export type BuiltInCheckId = (typeof HEALTH_CHECKS)[number];

export type HealthCheck =
  | {
      id: BuiltInCheckId;
      ok: boolean;
      /** Replaces the catalogue's sentence for this state. */
      status?: string;
      /** What to press when it is not working. */
      act?: Act;
    }
  | {
      /** A check of the product's own, in the product's words. */
      id: string;
      ok: boolean;
      name: string;
      status: string;
      act?: Act;
    };

/** For somebody helping: one kind of error, how often, when last. */
export type HealthError = {
  message: string;
  /** Where it happened, as the product recorded it. */
  where?: string;
  count: number;
  /** ISO. */
  lastSeen: string;
};

export type HealthSupport = {
  /** Which version is live, as support will ask for it. */
  version?: string;
  errors: readonly HealthError[];
  /** More for support, one tap away. */
  links?: readonly Act[];
};

export type MoneyFigure = { label: string; value: number | string };

/** A way to pay: on, or what it still needs. */
export type WayToPay = {
  name: string;
  on: boolean;
  /** When off: what is missing, in one sentence. */
  missing?: string;
  /** Where to switch it on or finish it. */
  act?: Act;
};

export type MoneyLink = { title: string; body?: string; href: string };

/**
 * The names of the form fields the screens post, for the product's actions
 * to read: `form.get(FIELDS.id)`. Inbox: `id`, `body` (reply), `done` (`1`
 * closes, `0` opens again). People: `role` (invite), `id` (revoke), `user`
 * (remove).
 */
export const FIELDS = { id: 'id', body: 'body', done: 'done', role: 'role', user: 'user' } as const;
