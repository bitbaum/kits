import type { ReactElement, ReactNode } from 'react';
import { mayOpen, type AppScreen, type BackOffice, type BuiltInScreenId } from '../screens.js';
import { accountName, type ManagerRole } from '../people.js';
import type { ManagerActor } from '../access.js';
import type { LabelOverrides, Lang } from '../words.js';
import { BackOfficeFrame } from './Frame.js';
import { Health, type HealthProps } from './Health.js';
import { Inbox, type InboxProps } from './Inbox.js';
import { InvitationLanding } from './InvitationLanding.js';
import { Money, type MoneyProps } from './Money.js';
import { Overview, type OverviewProps } from './Overview.js';
import { People, type PeopleProps } from './People.js';
import type { DateProps, FormAction, LinkLike } from './shared.js';

/** What `backOfficePage` fills in itself, so a loader does not repeat it. */
type Shared = 'product' | 'lang' | 'labels' | 'base' | 'Link' | 'formatDate';
type Load<Props, Filled extends string = never> = (
  who: ManagerActor,
) => Promise<Omit<Props, Shared | Filled>> | Omit<Props, Shared | Filled>;

export type BackOfficePageConfig = DateProps & {
  office: BackOffice;
  /** From `screenOf(segments)`; null is an address no screen has. */
  screen: string | null;
  /** The signed-in manager, or null. */
  who: ManagerActor | null | undefined;
  /** The path of the back office: `/de/manage`. */
  base: string;
  lang?: Lang;
  labels?: LabelOverrides;
  Link?: LinkLike;
  /** The sentence under a screen's title, replaced. */
  leads?: Partial<Record<string, string>>;
  /** What each of the five shows. Only the one asked for is loaded. */
  overview: Load<OverviewProps>;
  inbox: Load<InboxProps>;
  people: Load<PeopleProps, 'actor'>;
  health: Load<HealthProps>;
  money: Load<MoneyProps>;
  /** The product's own screens, by the id given to `defineBackOffice`. */
  own?: Record<AppScreen['id'], (who: ManagerActor) => Promise<ReactNode> | ReactNode>;
};

/**
 * A whole back office from one catch-all route: who may open what, the one
 * screen asked for, and the frame around it.
 *
 * `null` MEANS 404: nobody is signed in, they do not manage this product,
 * the screen is not theirs, or there is no such screen. The product answers
 * all four the same way, so nobody learns that there is something here. No
 * loader runs before that is decided.
 */
export async function backOfficePage(config: BackOfficePageConfig): Promise<ReactElement | null> {
  const { office, screen, who, base, lang = 'en', labels, Link, formatDate, leads, own } = config;
  if (!who || !screen || !mayOpen(office, screen, who.role)) return null;
  const shared = { product: office.product, lang, labels, base, Link };
  const five: Record<BuiltInScreenId, () => Promise<ReactNode>> = {
    overview: async () => <Overview {...shared} {...await config.overview(who)} />,
    inbox: async () => <Inbox {...shared} formatDate={formatDate} {...await config.inbox(who)} />,
    people: async () => (
      <People {...shared} formatDate={formatDate} actor={who} {...await config.people(who)} />
    ),
    health: async () => (
      <Health {...shared} formatDate={formatDate} {...await config.health(who)} />
    ),
    money: async () => <Money {...shared} {...await config.money(who)} />,
  };
  const load = Object.hasOwn(five, screen)
    ? five[screen as BuiltInScreenId]
    : own && Object.hasOwn(own, screen)
      ? async () => own[screen]?.(who)
      : null;
  if (!load) return null;
  const shown = await load();
  return (
    <BackOfficeFrame
      office={office}
      current={screen}
      role={who.role}
      base={base}
      lang={lang}
      labels={labels}
      lead={leads?.[screen]}
      Link={Link}
    >
      {shown}
    </BackOfficeFrame>
  );
}

export type InvitationPageConfig = {
  product: string;
  /** The token in the link, as the address has it. */
  token: unknown;
  /** accountkit's `peek`: what an open invitation offers, without using it. */
  peek: (token: string) => Promise<ManagerRole | null>;
  /** The signed-in account that would get the access, or null. */
  user: { name?: string | null; email?: string | null } | null | undefined;
  /** Where "back" leads from a link that no longer works. */
  homeHref: string;
  /** The product's sign-in, coming back to this address. */
  signInHref: string;
  /** Accepts for the signed-in account; the token is the product's to bind. */
  accept: FormAction;
  lang?: Lang;
  labels?: LabelOverrides;
  Link?: LinkLike;
};

/** The page an invitation opens. Opening it changes nothing (`InvitationLanding`). */
export async function invitationPage(config: InvitationPageConfig): Promise<ReactElement> {
  const { product, token, peek, user, homeHref, signInHref, accept, lang, labels, Link } = config;
  const shared = { product, lang, labels, Link };
  const role = typeof token === 'string' && token ? await peek(token) : null;
  if (!role) return <InvitationLanding {...shared} state="dead" homeHref={homeHref} />;
  if (!user)
    return <InvitationLanding {...shared} state="signed-out" role={role} signInHref={signInHref} />;
  return (
    <InvitationLanding
      {...shared}
      state="signed-in"
      role={role}
      account={accountName(user)}
      accept={accept}
    />
  );
}
