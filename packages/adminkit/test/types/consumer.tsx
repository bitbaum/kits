/**
 * Compiled by `pnpm run typecheck`: the promises the types make to a product.
 * A line under `@ts-expect-error` must FAIL to compile; if it starts to
 * compile, the typecheck fails.
 */
import type { ComponentProps } from 'react';
import type {
  AdminEvent as AccountEvent,
  Actor as AccountActor,
  Manager as AccountManager,
  PendingInvite as AccountInvite,
} from '@bitbaum/accountkit/auth/managers';
import { mayRemove as accountMayRemove } from '@bitbaum/accountkit/auth/managers';

import {
  defineBackOffice,
  prepared,
  type AccessEvent,
  type Actor,
  type HealthCheck,
  type LabelOverrides,
  type Manager,
  type PendingInvite,
  type PreparedAction,
  type Provider,
} from '../../src/index.js';
import {
  Inbox,
  InvitationLanding,
  Overview,
  People,
  type FormAction,
} from '../../src/react/index.js';

// A prepared action carries the thing to press.
export const whole: PreparedAction = {
  id: 'a',
  area: 'customers',
  urgency: 'now',
  title: 'Somebody asked.',
  act: { label: 'See the reply and send it', href: 'inbox' },
};

// @ts-expect-error a notice is not an action: `act` is required
export const notice: PreparedAction = {
  id: 'a',
  area: 'customers',
  urgency: 'now',
  title: '1 request waiting',
};

export const half: PreparedAction = {
  id: 'a',
  area: 'customers',
  urgency: 'now',
  title: 'Somebody asked.',
  // @ts-expect-error something to press says where it leads
  act: { label: 'Open' },
};

// @ts-expect-error a provider returns actions, and each has `act`
export const provider: Provider = async () => [
  { id: 'a', area: 'money', urgency: 'soon', title: 't' },
];

export const list: Promise<PreparedAction[]> = prepared([async () => [whole]]);

export const office = defineBackOffice({
  product: 'Example',
  screens: [{ id: 'quality', title: { de: 'Qualität', en: 'Quality' }, adminOnly: true }],
});

// What accountkit returns goes straight into the People screen.
declare const accountManagers: AccountManager[];
declare const accountInvites: AccountInvite[];
declare const accountEvents: AccountEvent[];
declare const accountActor: AccountActor;
export const managers: readonly Manager[] = accountManagers;
export const invites: readonly PendingInvite[] = accountInvites;
export const events: readonly AccessEvent[] = accountEvents;
export const actor: Actor = accountActor;

declare const action: FormAction;
export const people = (
  <People
    product="Example"
    managers={accountManagers}
    pending={accountInvites}
    events={accountEvents}
    actor={accountActor}
    invite={action}
    revoke={action}
    remove={action}
    mayRemove={accountMayRemove}
  />
);

// @ts-expect-error the People screen cannot be shown without its three actions
export const peopleWithoutActions: ComponentProps<typeof People> = {
  product: 'Example',
  managers: [],
  pending: [],
  events: [],
  actor: accountActor,
};

// A check of the product's own says its name and its state; the four known ones need neither.
export const checks: HealthCheck[] = [
  { id: 'mail', ok: false },
  { id: 'payments', ok: true, name: 'Payments', status: 'Arriving' },
];

// Any part of the words, and only words that exist.
export const labels: LabelOverrides = {
  inbox: { none: 'No feedback yet.' },
  screens: { inbox: 'Feedback' },
};
// @ts-expect-error not a key of the catalogue
export const unknownLabel: LabelOverrides = { inbox: { nope: 'x' } };

export const overview = <Overview product="Example" base="/manage" actions={[whole]} />;
export const inbox = (
  <Inbox
    product="Example"
    items={[]}
    reply={action}
    setDone={action}
    renderReplyField={({ name, defaultValue, label }) => (
      <textarea name={name} defaultValue={defaultValue} aria-label={label} />
    )}
  />
);

// An invitation that can be accepted names the account and carries the action.
export const landing = (
  <InvitationLanding
    product="Example"
    state="signed-in"
    role="staff"
    account={null}
    accept={action}
  />
);
// @ts-expect-error signed in, but nothing to accept with
export const landingWithoutAccept: ComponentProps<typeof InvitationLanding> = {
  product: 'Example',
  state: 'signed-in',
  role: 'staff',
  account: null,
};
