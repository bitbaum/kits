/**
 * @bitbaum/adminkit: the back office every product installs (fleet
 * AGENTS.md, "The back office"). Types and pure functions here; the frame and
 * the screens in `@bitbaum/adminkit/react`; the look in
 * `@bitbaum/adminkit/styles.css`. Nothing in this package reads a database,
 * sends mail or knows who is signed in: the product passes data and functions.
 */
export {
  AREAS,
  SHOWN,
  prepared,
  trendWord,
  officeHref,
  type Act,
  type Area,
  type Draft,
  type PreparedAction,
  type Provider,
  type Trend,
} from './actions.js';
export {
  BUILT_IN_SCREENS,
  defineBackOffice,
  screensFor,
  mayOpen,
  screenOf,
  type AppScreen,
  type BackOffice,
  type BuiltInScreenId,
  type Screen,
} from './screens.js';
export {
  ACCESS_ACTIONS,
  mayRemove,
  accountName,
  type AccessAction,
  type AccessEvent,
  type Actor,
  type Manager,
  type ManagerRole,
  type PendingInvite,
} from './people.js';
export { accessForms, type AccessChanges, type AccessForms, type ManagerActor } from './access.js';
export {
  FIELDS,
  HEALTH_CHECKS,
  type BuiltInCheckId,
  type HealthCheck,
  type HealthError,
  type HealthSupport,
  type InboxItem,
  type MoneyFigure,
  type MoneyLink,
  type WayToPay,
} from './model.js';
export {
  LANGS,
  BACK_OFFICE_WORDS,
  backOfficeLang,
  backOfficeWords,
  counted,
  fill,
  formatDay,
  type Counted,
  type LabelOverrides,
  type Lang,
  type Words,
} from './words.js';
