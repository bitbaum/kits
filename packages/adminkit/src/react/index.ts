/**
 * The frame and the screens. Every component here renders on the server (no
 * hook, no state, not async) and also in a browser; the two small client
 * files (`CopyLink`, `NavScroll`) carry their own `'use client'`.
 */
export { BackOfficeFrame, type BackOfficeFrameProps } from './Frame.js';
export { Overview, type OverviewProps } from './Overview.js';
export { Inbox, type InboxProps, type ReplyFieldProps } from './Inbox.js';
export { People, type PeopleProps } from './People.js';
export { Health, type HealthProps } from './Health.js';
export { Money, type MoneyProps } from './Money.js';
export { SpendSafety, type SpendSafetyProps } from './SpendSafety.js';
export { AiMoney, type AiMoneyProps } from './AiMoney.js';
export { NavScroll } from './NavScroll.js';
export { InvitationLanding, type InvitationLandingProps } from './InvitationLanding.js';
export {
  backOfficePage,
  invitationPage,
  type BackOfficePageConfig,
  type InvitationPageConfig,
} from './page.js';
export { CopyLink } from './CopyLink.js';
export {
  DefaultLink,
  type DateProps,
  type FormAction,
  type LinkLike,
  type LinkProps,
  type ScreenProps,
} from './shared.js';
