/**
 * The masthead's section nav.
 *
 * A server component, deliberately: the injected `Link` is a component
 * function, and functions cannot cross into a 'use client' boundary. The one
 * client behaviour — scrolling the active item into view — lives in
 * `NavAutoScroll`, which takes only a string.
 */

import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { isDangerousHref, isExternalHref } from '../links.js';
import { navItemHref } from '../model.js';
import type { SiteNavItem, SiteNavLink } from '../schema.js';
import {
  DefaultLink,
  dataAttributes,
  externalProps,
  type LinkLike,
  type NewTabRule,
} from './link.js';
import { MenuDismiss } from './MenuDismiss.js';
import { NavAutoScroll } from './NavAutoScroll.js';

/** A group of in-site destinations; the type hosts already configure. */
export interface SiteNavGroup {
  label: string;
  items: Array<SiteNavItem & { description?: string }>;
}

/**
 * What the grouped menu renders: a {@link SiteNavGroup}, whose items may also
 * be links elsewhere (`href`). Every `SiteNavGroup` is one.
 */
/**
 * A page in a group (0.13.1 adds `icon` and `level`): a decorative icon
 * before the label in the panels and the sheet, and `level: 2` for a sub-row
 * the sheet indents under the row before it.
 */
export type SiteNavGroupItem = SiteNavLink & {
  description?: string;
  icon?: ReactNode;
  level?: 1 | 2;
  /**
   * A hairline before this page inside its group, in the phone sheet only
   * (0.13.6; `--sk-sheet-item-divider`). The bar's panels show none.
   */
  dividerBefore?: boolean;
};

export interface SiteNavLinkGroup {
  label: string;
  items: SiteNavGroupItem[];
  /**
   * The phone sheet (menuStyle 'links' or 'panels') shows this group first, in
   * large type and without its heading: the few places a visitor most wants.
   */
  primary?: boolean;
  /**
   * Section panels only (`menuStyle: 'panels'`). The section's own page, shown
   * as the panel's heading link.
   */
  href?: string;
  /** Section panels only: one or two lines on what the section is for. */
  blurb?: string;
  /**
   * Section panels only: the first path segments this section owns, so a page
   * deeper in it ('safety/fire' with covers ['safety']) marks the section as
   * current. Compared with the first segment of `currentPath`.
   */
  covers?: string[];
  /** Section panels only: one page the panel features, with a picture. */
  featured?: SiteNavFeatured;
  /**
   * A primary group only: a chevron (›, mirrored right to left) after each of
   * its links in the phone sheet, saying each leads somewhere. Default off.
   */
  chevron?: boolean;
  /**
   * 'links' and 'panels' (0.13): `wide: false` leaves the group out of the
   * wide panels (it is in the phone sheet only); `narrow: false` leaves it out
   * of the phone sheet (it is a panel only). Both default true.
   */
  wide?: boolean;
  narrow?: boolean;
  /**
   * 'panels' (0.13.1): where this section sits among the bar's sections and
   * the flat `items`, which take an `order` too. Lower first; an entry without
   * one keeps its place (the groups in order, then the items).
   */
  order?: number;
  /**
   * When the section is current (0.13.1): 'prefix' (default), any page its
   * `covers` own; 'exact', only one of its own pages.
   */
  match?: 'exact' | 'prefix';
  /** A hairline divider before the section's button in the bar (0.13.1). */
  separatorBefore?: boolean;
  /** See SiteNavOrderedLink.foldPriority (0.13.2). */
  foldPriority?: number;
  /** See SiteNavOrderedLink.showFrom (0.13.2). */
  showFrom?: number;
  /** Section panels (0.13.1): a row under the panel's links (heidi: the dialects). */
  extra?: ReactNode;
  /** `data-*` on the group's section, panel and sheet alike (0.13.1). */
  data?: Record<`data-${string}`, string>;
}

/**
 * A flat nav item (0.13.1): its place among the panels (`order`, see
 * SiteNavLinkGroup.order), when it is current (`match`: 'exact', the default,
 * or 'prefix', any page under it too), and a divider before it.
 */
export type SiteNavOrderedLink = SiteNavLink & {
  order?: number;
  match?: 'exact' | 'prefix';
  separatorBefore?: boolean;
  /**
   * 0.13.2: when the bar is short of room, entries with a `foldPriority` leave
   * it one at a time, lowest first (the menu button appears beside the bar),
   * before the whole bar collapses to the menu, which is the last resort.
   * An entry without one never folds on its own.
   */
  foldPriority?: number;
  /** 0.13.2: in the bar only from this viewport width (px) up. */
  showFrom?: number;
};

/** A number a prop may give as a width or a priority: finite, else nothing. */
const finite = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** The bar attributes of an entry with `foldPriority` or `showFrom`. */
function barAttributes(entry: { foldPriority?: number; showFrom?: number }) {
  const priority = finite(entry.foldPriority);
  const from = finite(entry.showFrom);
  return {
    'data-sk-fold-priority': priority === undefined ? undefined : String(priority),
    'data-sk-show-from': from === undefined || from <= 0 ? undefined : String(Math.round(from)),
  };
}

/**
 * The rule that keeps `showFrom` entries out of a narrower bar: one media
 * query per width, so it holds without script.
 */
function ShowFromStyle({ entries }: { entries: Array<{ showFrom?: number }> }) {
  const widths = [
    ...new Set(
      entries
        .map((entry) => finite(entry.showFrom))
        .filter((n): n is number => n !== undefined && n > 0)
        .map(Math.round),
    ),
  ];
  if (widths.length === 0) return null;
  return (
    <style>
      {widths
        .map(
          (n) =>
            `@media (max-width: ${n - 0.02}px) { .sk-masthead-row [data-sk-show-from="${n}"],` +
            ` .sk-masthead-row > :has(> [data-sk-show-from="${n}"]:only-child) { display: none; } }`,
        )
        .join('\n')}
    </style>
  );
}

/**
 * One control in the masthead's `actions`, `pinned` or `search` (0.13.3), with
 * the bar entries' `foldPriority` and `showFrom`: it leaves the bar one at a
 * time with them, lowest first, or below a width. A folded control is not
 * moved anywhere, so give the menu its copy (`sheetActions`) if it must stay
 * reachable on a wide screen.
 */
export function SiteAction({
  foldPriority,
  showFrom,
  children,
}: {
  foldPriority?: number;
  showFrom?: number;
  children: ReactNode;
}) {
  return (
    <span className="sk-action" {...barAttributes({ foldPriority, showFrom })}>
      <ShowFromStyle entries={[{ showFrom }]} />
      {children}
    </span>
  );
}

/**
 * Where the page is, for matching (0.13.1): `currentPath` and every item's
 * path with a `basePath` ('de', a locale) taken off the front. Without one, a
 * first segment that is one of `locales` is taken off, so a section's
 * `covers` match on /de/... as on /...
 */
export function navMatcher({
  currentPath,
  basePath,
  locales,
  trailingSlash = false,
}: {
  currentPath: string;
  basePath?: string;
  locales?: SiteLocale[];
  trailingSlash?: boolean;
}) {
  const trim = (value: string) => value.replace(/^\/+|\/+$/g, '');
  const first = trim(currentPath).split('/')[0] ?? '';
  const codes = new Set(
    (locales ?? []).flatMap((locale) => [
      locale.hreflang.toLowerCase(),
      shortCode(locale).toLowerCase(),
    ]),
  );
  const base =
    basePath !== undefined ? trim(basePath) : first && codes.has(first.toLowerCase()) ? first : '';
  const strip = (path: string) => {
    if (!base) return path;
    const t = trim(path);
    if (t === base) return '';
    return t.startsWith(base + '/') ? t.slice(base.length + 1) : path;
  };
  const here = strip(currentPath);
  const item = (link: SiteNavLink & { match?: 'exact' | 'prefix' }) => {
    if (link.href !== undefined || link.path === undefined) return false;
    const path = strip(link.path);
    if (link.match === 'prefix') {
      const a = trim(path);
      const b = trim(here);
      return a === '' ? b === '' : b === a || b.startsWith(a + '/');
    }
    return trailingSlash || base ? trim(path) === trim(here) : path === here;
  };
  const section = (group: Pick<SiteNavLinkGroup, 'covers' | 'match'>) =>
    group.match !== 'exact' && Boolean(group.covers?.includes(trim(here).split('/')[0] ?? ''));
  return { item, section, here };
}

/**
 * One language of the page (0.12): rendered as a plain link with `hreflang`,
 * so switching works without JavaScript, at the foot of the phone sheet and in
 * the footer. `current` marks the language the page is in.
 */
export interface SiteLocale {
  /** Used as given (0.13.1: the caller's, so a switch can keep the current page). */
  href: string;
  label: string;
  hreflang: string;
  current?: boolean;
  /** The heading it is listed under (0.13.1): a key of `localeGroupLabels`. */
  group?: string;
  /** `data-*` on the language's link (0.13.1). */
  data?: Record<`data-${string}`, string>;
  /** The short code the masthead's switch shows ('EN'). Default: hreflang's language, upper case. */
  short?: string;
}

const shortCode = (locale: SiteLocale) =>
  locale.short ?? (locale.hreflang.split('-')[0] ?? locale.hreflang).toUpperCase();

/**
 * How a disclosure says it opens (0.13.1): 'line' (default), a thin drawn
 * chevron in the text colour; 'solid', the small ▾ of 0.13.0 and before.
 */
export type SiteChevronStyle = 'line' | 'solid';

/**
 * The menu button's icon (0.13.2): three lines, or a cross while open, drawn
 * in the text colour in a 24px box, in place of the ☰ and ✕ glyphs.
 */
function MenuIcon({ open = false }: { open?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="sk-menu-icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      focusable="false"
    >
      <path d={open ? 'M6 6l12 12M18 6 6 18' : 'M3 5h18M3 12h18M3 19h18'} />
    </svg>
  );
}

/** The chevron after a panel's, a folded section's or the language switch's label. */
function Chevron({ style = 'line' }: { style?: SiteChevronStyle }) {
  return (
    <span aria-hidden="true" className="sk-panel-chevron">
      {style === 'solid' ? (
        '▾'
      ) : (
        <svg
          className="sk-chevron"
          viewBox="0 0 12 12"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <path d="M2.5 4.25 6 7.75l3.5-3.5" />
        </svg>
      )}
    </span>
  );
}

/**
 * The masthead's languages as a row of short codes (EN DE FR), shown while
 * the row has room for them (0.13, measured by MenuDismiss); the compact
 * switch below takes their place when it does not, and without script.
 */
export function SiteLocaleRow({
  locales,
  label,
  onChoose,
}: {
  locales?: SiteLocale[];
  label: string;
  onChoose?: (locale: SiteLocale) => void;
}) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown || shown.length < 2) return null;
  return (
    <div className="sk-locale-row" role="group" aria-label={label}>
      {shown.map((locale) => (
        <a
          key={`${locale.hreflang} ${locale.href}`}
          {...dataAttributes(locale.data)}
          href={locale.href}
          hrefLang={locale.hreflang}
          lang={locale.hreflang}
          aria-current={locale.current ? 'true' : undefined}
          title={locale.label}
          onClick={onChoose && (() => onChoose(locale))}
        >
          {shortCode(locale)}
        </a>
      ))}
    </div>
  );
}

/**
 * The masthead's language switch: one compact native disclosure showing the
 * current language ('EN ▾') and listing every language as an hreflang link.
 * It opens and closes without JavaScript; MenuDismiss adds Escape and the rest.
 */
export function SiteLocaleSwitch({
  locales,
  label,
  chevron,
  icon,
  extra,
  groupLabels,
  onChoose,
  codes,
  currentStyle,
  iconicPriority,
}: {
  locales?: SiteLocale[];
  label: string;
  /** See SiteChevronStyle. Default 'line'. */
  chevron?: SiteChevronStyle;
  /** Before the code (0.13.1): a globe. Decorative. */
  icon?: ReactNode;
  /** At the foot of the open list (0.13.1): heidi's appearance buttons. */
  extra?: ReactNode;
  groupLabels?: Record<string, string>;
  onChoose?: (locale: SiteLocale) => void;
  /** See SiteLocales (0.13.2). */
  codes?: boolean;
  currentStyle?: 'underline' | 'filled';
  /** Where dropping the code to the globe ranks among the bar's `foldPriority` (0.13.3). */
  iconicPriority?: number;
}) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown || shown.length < 2) return null;
  const current = shown.find((locale) => locale.current) ?? shown[0]!;
  return (
    <details
      className="sk-locale-switch"
      data-sitekit-menu
      data-sk-iconic-priority={
        finite(iconicPriority) === undefined ? undefined : String(iconicPriority)
      }
    >
      <summary>
        {icon && (
          <span aria-hidden="true" className="sk-locale-icon">
            {icon}
          </span>
        )}
        <span className="sk-visually-hidden">{label}: </span>
        <span className="sk-locale-current" lang={current.hreflang}>
          {shortCode(current)}
        </span>
        <Chevron style={chevron} />
      </summary>
      <div className="sk-locale-list">
        <SiteLocales
          locales={shown}
          label={label}
          groupLabels={groupLabels}
          onChoose={onChoose}
          codes={codes}
          currentStyle={currentStyle}
        />
        {extra && <div className="sk-locale-extra">{extra}</div>}
      </div>
    </details>
  );
}

/**
 * The language links: plain anchors with hreflang; a refused href is left out.
 * With `groupLabels` (0.13.1), languages with a `group` are listed under its
 * heading (heidi: Dialekt, Landessprachen, Weitere). With `fold`, the list is
 * a native disclosure showing the current language (the phone sheet).
 */
export function SiteLocales({
  locales,
  label,
  groupLabels,
  onChoose,
  fold = false,
  extra,
  chevron,
  codes = false,
  currentStyle = 'underline',
}: {
  locales?: SiteLocale[];
  label: string;
  groupLabels?: Record<string, string>;
  /** Called as a language is chosen (0.13.1), so the app can remember it. */
  onChoose?: (locale: SiteLocale) => void;
  fold?: boolean;
  /** Additional choices in the same language disclosure. */
  extra?: ReactNode;
  chevron?: SiteChevronStyle;
  /** Each language's short code at the row's end (0.13.2; heidi: DE, FR). */
  codes?: boolean;
  /** The current language underlined (default) or 'filled' (0.13.2). */
  currentStyle?: 'underline' | 'filled';
}) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown?.length) return null;
  const link = (locale: SiteLocale) => (
    <a
      key={`${locale.hreflang} ${locale.href}`}
      {...dataAttributes(locale.data)}
      href={locale.href}
      hrefLang={locale.hreflang}
      lang={locale.hreflang}
      aria-current={locale.current ? 'true' : undefined}
      onClick={onChoose && (() => onChoose(locale))}
    >
      {codes ? <span className="sk-locale-name">{locale.label}</span> : locale.label}
      {codes && (
        <span aria-hidden="true" className="sk-locale-code">
          {shortCode(locale)}
        </span>
      )}
    </a>
  );
  const filled = currentStyle === 'filled' ? 'filled' : undefined;
  // Grouped in the order the groups first appear; ungrouped ones last.
  const keys = groupLabels
    ? [...new Set(shown.map((locale) => locale.group ?? ''))].sort(
        (a, b) => Number(a === '') - Number(b === ''),
      )
    : [];
  const list =
    keys.length > 0 && groupLabels ? (
      <div
        className="sk-locales sk-locales--grouped"
        role="group"
        aria-label={label}
        data-sk-current={filled}
      >
        {keys.map((key) => {
          const heading = key ? groupLabels[key] : undefined;
          return (
            <div
              className="sk-locale-group"
              key={key || '-'}
              role={heading ? 'group' : undefined}
              aria-label={heading}
            >
              {heading && (
                <span className="sk-locale-group-label" aria-hidden="true">
                  {heading}
                </span>
              )}
              {shown.filter((locale) => (locale.group ?? '') === key).map(link)}
            </div>
          );
        })}
      </div>
    ) : (
      <div className="sk-locales" role="group" aria-label={label} data-sk-current={filled}>
        {shown.map(link)}
      </div>
    );
  const content = extra ? (
    <>
      {list}
      <div className="sk-locale-extra">{extra}</div>
    </>
  ) : (
    list
  );
  if (!fold) return content;
  const current = shown.find((locale) => locale.current);
  return (
    <details className="sk-locales-fold">
      <summary>
        <span className="sk-locales-fold-label">{label}</span>
        {current && <span lang={current.hreflang}>{current.label}</span>}
        <Chevron style={chevron} />
      </summary>
      {content}
    </details>
  );
}

/** The featured page of a section panel. `image.src` is used as given. */
export interface SiteNavFeatured {
  href: string;
  label: string;
  /** `srcSet` and `sizes` (0.13) let a 1x screen load a smaller picture. */
  image?: { src: string; alt?: string; srcSet?: string; sizes?: string };
}

/**
 * Whether a section owns the current page: its `covers` holds the first
 * segment, after a `basePath` (0.13.1, a locale) is taken off the front.
 */
export function isCurrentNavGroup(
  group: Pick<SiteNavLinkGroup, 'covers' | 'match'>,
  currentPath: string,
  options: { basePath?: string; locales?: SiteLocale[] } = {},
): boolean {
  return navMatcher({ currentPath, ...options }).section(group);
}

interface Props {
  /**
   * Deliberately NOT `SitePage[]`. Everything the nav receives ends up in the
   * payload of every page it renders on.
   */
  items: SiteNavOrderedLink[];
  currentPath: string;
  /** Opt-in grouped application menu. Flat items remain unchanged when omitted. */
  groups?: SiteNavLinkGroup[];
  /**
   * How grouped navigation opens on a wide screen. 'sheet' (default): one Menu
   * button opens every group at once. 'panels': one button per group, each
   * opening a full-width panel with the section's link, blurb, pages and a
   * featured page. 'links': the flat `items` as links on a wide screen, and the
   * groups in the one menu below it, for a site whose header names a few places
   * while its menu reaches every page. Phones always get the one full-screen
   * menu.
   */
  menuStyle?: 'sheet' | 'panels' | 'links';
  /** Back closes the open phone sheet. Off by default; see MenuDismiss. */
  backCloses?: boolean;
  /** Links to another origin open in a new tab. Default false. */
  externalInNewTab?: boolean;
  /**
   * With `externalInNewTab`: hosts whose links open in the same tab
   * ('orangecat.ch', '*.orangecat.ch'), a product's own sibling apps.
   */
  sameTabHosts?: string[];
  /** Framework link component (e.g. next/link). Defaults to a plain anchor. */
  Link?: LinkLike;
  appearance?: 'application';
  label?: string;
  menuLabel?: string;
  /** The open menu button's label in the 'links' and 'panels' modes. Default 'Close'. */
  closeLabel?: string;
  /**
   * 'panels' only: a mouse resting on a section's button opens its panel
   * (after 200ms; moving to the next section switches at once; leaving closes
   * after 150ms). Touch and keyboard are unchanged. Default off.
   */
  hoverOpen?: boolean | 'switch';
  /**
   * The open menu button's accessible name (0.13.1), where the visible word
   * stays as it was (heidi: 'Menü' shown, 'Menü schliessen' read). Without
   * it, the button shows and reads `closeLabel` while open.
   */
  openLabel?: string;
  /**
   * A prefix the site's paths carry ('de', a locale), taken off before
   * matching the current page (0.13.1). Without it, a first segment that is
   * one of `locales` is taken off.
   */
  basePath?: string;
  /**
   * 'panels' (0.13.1): 'columns' (default) is the section's name and blurb,
   * its pages and a featured page; 'cards' is the pages alone, each a card
   * (icon, name, line), three to five a row.
   */
  panelLayout?: 'columns' | 'cards';
  /** The phone sheet's current page (0.13.1): 'underline' (default) or a 'dot' at the row's end. */
  sheetCurrent?: 'underline' | 'dot';
  /** Headings for the languages' `group` keys (0.13.1). */
  localeGroupLabels?: Record<string, string>;
  /** The phone sheet's language list as a disclosure showing the current one (0.13.1). */
  localesFold?: boolean;
  /** Called as a language link is chosen (0.13.1): the app may remember it. */
  onLocaleChoose?: (locale: SiteLocale) => void;
  /** See SiteLocales (0.13.2): codes in the language lists, the current one filled. */
  localeCodes?: boolean;
  localeCurrent?: 'underline' | 'filled';
  /** Under the sheet's languages (0.13.2): the switch's `localesExtra`, e.g. appearance. */
  localesExtra?: ReactNode;
  /** Additional choices inside the menu sheet’s language list. */
  localeChoices?: ReactNode;
  /** At the foot of the sheet (0.13.2): anything the product adds there. */
  sheetFooter?: ReactNode;
  /**
   * The phone sheet's own Close button, under the bar's ('links', 'panels').
   * Default true; false leaves it out where the bar's Close sits right above.
   */
  sheetClose?: boolean;
  /**
   * 0.13.4: a heading row at the top of the phone sheet ("Menu"), beside its
   * Close button, which names the sheet for assistive technology. Default none.
   */
  sheetTitle?: ReactNode;
  /**
   * Where the sheet puts the actions: after the primary group (default),
   * first, or 'bottom' (0.13.2): pinned to the sheet's foot, clear of the
   * home indicator, with the sheet scrolling above them.
   */
  sheetActionsPlacement?: 'afterPrimary' | 'top' | 'bottom';
  /** The sheet's primary group shows its heading (0.13.2; orangecat: PRODUCT). Default false. */
  primaryHeading?: boolean;
  /**
   * The phone sheet: a group whose pages carry a line each folds into a
   * native disclosure, the current section open, the rest closed. Default false.
   */
  foldGroups?: boolean;
  /** The disclosures' chevron (0.13.1): 'line' (default) or 'solid' (▾). */
  chevrons?: SiteChevronStyle;
  /** Languages of the page, at the foot of the menu (see SiteLocale). */
  locales?: SiteLocale[];
  /** The language links' group label. Default 'Language'. */
  localesLabel?: string;
  /**
   * The masthead's account actions, repeated at the foot of the mobile menu.
   * On the narrowest phones the row has no room for them beside the brand and
   * the menu button, so styles.css shows them here instead (one tap away).
   */
  menuActions?: ReactNode;
  /**
   * End in-site links with a slash ('/work/'), for a static site that serves
   * each page as a directory. Default false. Items given by `href` are
   * used verbatim; with it, `aria-current` also ignores slashes at either end.
   */
  trailingSlash?: boolean;
}

/**
 * Which surface (the bar's links, the panels, the sheet) has already marked
 * the current page: two items to one page are not both `aria-current`, the
 * first wins.
 */
interface CurrentClaim {
  claimed: boolean;
}

/**
 * The links to render, with the props every nav link shares: where it goes,
 * whether it is here, rel, the item's own data attributes. An item whose
 * `href` is refused (see `isAllowedHref`) is left out, never rendered.
 */
function navLinks<T extends SiteNavLink>(
  items: T[],
  isHere: (item: T) => boolean,
  trailingSlash: boolean,
  newTab: NewTabRule = false,
  claim: CurrentClaim = { claimed: false },
) {
  return items.flatMap((item) => {
    const target = navItemHref(item, { trailingSlash });
    if (target === null) return [];
    const current = !claim.claimed && isHere(item);
    if (current) claim.claimed = true;
    return [
      {
        item,
        // Keyed by both, as the footer is: two items may share an address.
        key: `${item.href ?? item.path} ${item.label}`,
        props: {
          ...dataAttributes(item.data),
          href: target,
          ...externalProps(target, isExternalHref(target), newTab),
          'aria-current': current ? ('page' as const) : undefined,
        },
      },
    ];
  });
}

/** The items that render: an item whose `href` is refused is left out. */
function renderable<T extends SiteNavLink>(items: T[]): T[] {
  return items.filter((item) => navItemHref(item) !== null);
}

export function SiteNav({
  items: givenItems,
  groups,
  currentPath,
  Link = DefaultLink,
  appearance,
  label = 'Sections',
  menuLabel = 'Menu',
  closeLabel = 'Close',
  hoverOpen = false,
  openLabel,
  basePath,
  panelLayout = 'columns',
  sheetCurrent = 'underline',
  localeGroupLabels,
  localesFold = false,
  onLocaleChoose,
  localeCodes = false,
  localeCurrent = 'underline',
  localesExtra,
  localeChoices,
  sheetFooter,
  sheetClose = true,
  sheetTitle,
  sheetActionsPlacement = 'afterPrimary',
  primaryHeading = false,
  foldGroups = false,
  chevrons = 'line',
  locales,
  localesLabel = 'Language',
  menuActions,
  menuStyle = 'sheet',
  backCloses = false,
  externalInNewTab = false,
  sameTabHosts,
  trailingSlash = false,
}: Props) {
  // A refused href is dropped before anything is counted, so a nav or group
  // whose every item is refused renders as one that was given none.
  const items = renderable(givenItems);
  const newTab: NewTabRule = externalInNewTab && { sameTabHosts };
  const match = navMatcher({ currentPath, basePath, locales, trailingSlash });
  const isHere = match.item;
  const separator = (on?: boolean, entry: { showFrom?: number } = {}) =>
    on ? (
      <span
        aria-hidden="true"
        className="sk-nav-separator"
        data-sk-show-from={barAttributes(entry)['data-sk-show-from']}
      />
    ) : null;
  const sheetLocales = (
    <SiteLocales
      locales={locales}
      label={localesLabel}
      groupLabels={localeGroupLabels}
      onChoose={onLocaleChoose}
      fold={localesFold}
      extra={localeChoices}
      chevron={chevrons}
      codes={localeCodes}
      currentStyle={localeCurrent}
    />
  );
  if (appearance === 'application') {
    const populatedGroups = groups
      ?.map((group) => ({ ...group, items: renderable(group.items) }))
      .filter((group) => group.items.length > 0);
    if (populatedGroups?.length) {
      const panels = menuStyle === 'panels';
      const wideLinks = menuStyle === 'links' && items.length > 0;
      // The new modes get the full-screen phone sheet; 'sheet' keeps its
      // dropdown exactly as before.
      const narrowSheet = menuStyle === 'panels' || menuStyle === 'links';
      // A group may stay out of the wide panels or out of the phone sheet.
      const sheetGroups = narrowSheet
        ? populatedGroups.filter((group) => group.narrow !== false)
        : populatedGroups;
      const panelGroups = populatedGroups.filter((group) => group.wide !== false);
      const primaryGroups = sheetGroups.filter((group) => group.primary);
      const otherGroups = sheetGroups.filter((group) => !group.primary);
      const holdsPage = (group: SiteNavLinkGroup) =>
        match.section(group) || group.items.some(isHere);
      // A page's label and line, after its icon where it has one.
      const linkBody = (item: SiteNavGroupItem) => {
        const text = (
          <>
            <span className="sk-nav-link-label">{item.label}</span>
            {item.description && <span className="sk-nav-description">{item.description}</span>}
          </>
        );
        return item.icon ? (
          <>
            <span aria-hidden="true" className="sk-nav-icon">
              {item.icon}
            </span>
            <span className="sk-nav-link-text">{text}</span>
          </>
        ) : (
          text
        );
      };
      const linkClass = (item: SiteNavGroupItem) =>
        [
          item.icon ? 'sk-nav-link--icon' : '',
          item.level === 2 ? 'sk-nav-link--sub' : '',
          item.dividerBefore ? 'sk-nav-link--divided' : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined;
      // One claim for the whole menu: a page listed in two groups is marked once.
      const menuClaim: CurrentClaim = { claimed: false };
      const groupLinks = (group: SiteNavLinkGroup, chevron = false) =>
        navLinks(group.items, isHere, trailingSlash, newTab, menuClaim).map(
          ({ item, key, props }) =>
            chevron ? (
              <Link key={key} {...props} className={linkClass(item)}>
                {item.icon ? (
                  linkBody(item)
                ) : (
                  <span className="sk-nav-link-text">{linkBody(item)}</span>
                )}
                <span aria-hidden="true" className="sk-nav-chevron">
                  ›
                </span>
              </Link>
            ) : (
              <Link key={key} {...props} className={linkClass(item)}>
                {linkBody(item)}
              </Link>
            ),
        );
      const panelClaim: CurrentClaim = { claimed: false };
      // The bar's sections and flat items in one row, by `order` where given;
      // without one, the sections in order and then the items, as before.
      const panelEntries = [
        ...panelGroups.map((group, index) => ({ group, item: undefined, at: index })),
        ...items.map((item, index) => ({
          group: undefined,
          item,
          at: panelGroups.length + index,
        })),
      ]
        .map((entry) => ({ ...entry, rank: (entry.group ?? entry.item)?.order ?? entry.at }))
        .sort((a, b) => a.rank - b.rank || a.at - b.at);
      return (
        <>
          {wideLinks && (
            <nav
              className="sk-desktop-nav sk-desktop-nav--links"
              aria-label={label}
              data-sitekit-nav
            >
              {navLinks(items, isHere, trailingSlash, newTab).map(({ item, key, props }) => (
                <Fragment key={key}>
                  {separator(item.separatorBefore, item)}
                  <Link {...props} {...barAttributes(item)}>
                    {item.label}
                  </Link>
                </Fragment>
              ))}
              <ShowFromStyle entries={items} />
            </nav>
          )}
          {panels && (
            <nav
              className="sk-panels"
              aria-label={label}
              data-sk-hover-open={hoverOpen === 'switch' ? 'switch' : hoverOpen ? '' : undefined}
            >
              {panelEntries.map(({ group, item }) =>
                item ? (
                  // A flat item as a plain link beside the sections (orangecat:
                  // Pricing and Blog among its panels).
                  navLinks([item], isHere, trailingSlash, newTab, panelClaim).map(
                    ({ key, props }) => (
                      <Fragment key={key}>
                        {separator(item.separatorBefore, item)}
                        <Link {...props} {...barAttributes(item)} className="sk-panel-link">
                          {item.label}
                        </Link>
                      </Fragment>
                    ),
                  )
                ) : group ? (
                  <Fragment key={group.label}>
                    {separator(group.separatorBefore, group)}
                    <details
                      {...dataAttributes(group.data)}
                      {...barAttributes(group)}
                      className="sk-panel"
                      data-sitekit-menu
                      data-sitekit-panel
                    >
                      <summary aria-current={match.section(group) ? 'page' : undefined}>
                        {group.label}
                        <Chevron style={chevrons} />
                      </summary>
                      {panelLayout === 'cards' ? (
                        <div
                          className="sk-panel-sheet sk-panel-sheet--cards"
                          style={
                            {
                              '--sk-panel-cols': Math.min(5, Math.max(3, group.items.length)),
                            } as CSSProperties
                          }
                        >
                          <div className="sk-panel-links sk-panel-cards">
                            {navLinks(group.items, isHere, trailingSlash, newTab, panelClaim).map(
                              ({ item, key, props }) => (
                                <Link key={key} {...props} className={linkClass(item)}>
                                  {linkBody(item)}
                                </Link>
                              ),
                            )}
                          </div>
                          {group.extra && <div className="sk-panel-extra">{group.extra}</div>}
                        </div>
                      ) : (
                        <div className="sk-panel-sheet">
                          <div className="sk-panel-intro">
                            {group.href && !isDangerousHref(group.href) ? (
                              <Link href={group.href} className="sk-panel-title">
                                {group.label} <span className="sk-arrow">→</span>
                              </Link>
                            ) : (
                              <span className="sk-panel-title">{group.label}</span>
                            )}
                            {group.blurb && <p className="sk-panel-blurb">{group.blurb}</p>}
                          </div>
                          <div className="sk-panel-links">
                            {navLinks(group.items, isHere, trailingSlash, newTab, panelClaim).map(
                              ({ item, key, props }) => (
                                <Link key={key} {...props} className={linkClass(item)}>
                                  {linkBody(item)}
                                </Link>
                              ),
                            )}
                          </div>
                          {group.featured && !isDangerousHref(group.featured.href) && (
                            <Link href={group.featured.href} className="sk-panel-featured">
                              {group.featured.image && (
                                <img
                                  src={group.featured.image.src}
                                  srcSet={group.featured.image.srcSet}
                                  sizes={group.featured.image.sizes}
                                  alt={group.featured.image.alt ?? ''}
                                  loading="lazy"
                                  decoding="async"
                                />
                              )}
                              <span>
                                {group.featured.label} <span className="sk-arrow">→</span>
                              </span>
                            </Link>
                          )}
                          {group.extra && <div className="sk-panel-extra">{group.extra}</div>}
                        </div>
                      )}
                    </details>
                  </Fragment>
                ) : null,
              )}
              {/* Under an open panel, dimming the page where --sk-panel-backdrop
                  is set; a click on it closes the panel. */}
              <span aria-hidden="true" className="sk-panel-scrim" />
              <ShowFromStyle entries={[...panelGroups, ...items]} />
            </nav>
          )}
          <details
            className={narrowSheet ? 'sk-grouped-menu sk-grouped-menu--narrow' : 'sk-grouped-menu'}
            data-sitekit-menu
            data-sk-sheet-current={narrowSheet && sheetCurrent === 'dot' ? 'dot' : undefined}
          >
            {narrowSheet ? (
              // Both states are in the markup and CSS shows the one that is
              // true, so the button says Close while open even without JS.
              <summary>
                <span className="sk-menu-closed">
                  <span className="sk-menu-word">{menuLabel}</span>
                  <MenuIcon />
                </span>
                <span className="sk-menu-open">
                  {openLabel ? (
                    <>
                      <span className="sk-menu-word" aria-hidden="true">
                        {menuLabel}
                      </span>
                      <span className="sk-visually-hidden">{openLabel}</span>
                    </>
                  ) : (
                    <span className="sk-menu-word">{closeLabel}</span>
                  )}
                  <MenuIcon open />
                </span>
              </summary>
            ) : (
              <summary>
                <span className="sk-menu-word">{menuLabel}</span>
                <MenuIcon />
              </summary>
            )}
            <nav
              className="sk-grouped-panel"
              aria-label={narrowSheet && sheetTitle ? undefined : label}
              aria-labelledby={narrowSheet && sheetTitle ? 'sk-sheet-title' : undefined}
            >
              {narrowSheet && sheetTitle ? (
                <div className="sk-sheet-head">
                  <h2 id="sk-sheet-title" className="sk-sheet-title">
                    {sheetTitle}
                  </h2>
                  {sheetClose && (
                    <button type="button" className="sk-sheet-close" data-sitekit-close>
                      <MenuIcon open />
                      {closeLabel}
                    </button>
                  )}
                </div>
              ) : (
                narrowSheet &&
                sheetClose && (
                  // Shown only once the script that makes it work has run; the
                  // menu button closes the sheet without it.
                  <button type="button" className="sk-sheet-close" data-sitekit-close>
                    <MenuIcon open />
                    {closeLabel}
                  </button>
                )
              )}
              {/* The phone sheet (links/panels): the primary group first, large,
                  then the actions, then every other group in two columns. */}
              {narrowSheet && menuActions && sheetActionsPlacement === 'top' && (
                <div className="sk-grouped-actions sk-grouped-actions--sheet">{menuActions}</div>
              )}
              {narrowSheet &&
                primaryGroups.map((group) => (
                  <section
                    {...dataAttributes(group.data)}
                    className={
                      group.chevron
                        ? 'sk-nav-group sk-nav-group--primary sk-nav-group--chevron'
                        : 'sk-nav-group sk-nav-group--primary'
                    }
                    key={group.label}
                    aria-label={group.label}
                  >
                    {primaryHeading && <h2>{group.label}</h2>}
                    {groupLinks(group, group.chevron)}
                  </section>
                ))}
              {narrowSheet && menuActions && sheetActionsPlacement === 'afterPrimary' && (
                <div className="sk-grouped-actions sk-grouped-actions--sheet">{menuActions}</div>
              )}
              <div className="sk-nav-groups">
                {(narrowSheet ? otherGroups : populatedGroups).map((group) =>
                  narrowSheet && foldGroups && group.items.some((item) => item.description) ? (
                    // A native disclosure: folds without JavaScript.
                    <details
                      {...dataAttributes(group.data)}
                      className="sk-nav-group sk-nav-group--fold"
                      key={group.label}
                      open={holdsPage(group) || undefined}
                    >
                      <summary>
                        <h2>{group.label}</h2>
                        <Chevron style={chevrons} />
                      </summary>
                      {groupLinks(group)}
                    </details>
                  ) : (
                    <section
                      {...dataAttributes(group.data)}
                      className="sk-nav-group"
                      key={group.label}
                      aria-label={group.label}
                    >
                      <h2>{group.label}</h2>
                      {groupLinks(group)}
                    </section>
                  ),
                )}
              </div>
              {!narrowSheet && menuActions && (
                <div className="sk-grouped-actions">{menuActions}</div>
              )}
              {sheetLocales}
              {localesExtra && <div className="sk-sheet-extra">{localesExtra}</div>}
              {sheetFooter && <div className="sk-sheet-footer">{sheetFooter}</div>}
              {narrowSheet && menuActions && sheetActionsPlacement === 'bottom' && (
                // Pinned to the sheet's foot while its content scrolls above.
                <div className="sk-grouped-actions sk-grouped-actions--sheet sk-grouped-actions--bottom">
                  {menuActions}
                </div>
              )}
            </nav>
          </details>
          <MenuDismiss currentPath={currentPath} backCloses={backCloses} />
        </>
      );
    }
    if (items.length === 0) return null;
    const links = () =>
      navLinks(items, isHere, trailingSlash, newTab).map(({ item, key, props }) => (
        <Link key={key} {...props}>
          {item.label}
        </Link>
      ));
    return (
      <>
        <nav className="sk-desktop-nav" aria-label={label} data-sitekit-nav>
          {links()}
        </nav>
        <details className="sk-mobile-menu" data-sitekit-menu>
          <summary>
            <span className="sk-menu-word">{menuLabel}</span>
            <MenuIcon />
          </summary>
          <nav aria-label={label}>
            {links()}
            {menuActions && <div className="sk-menu-actions">{menuActions}</div>}
            {sheetLocales}
          </nav>
        </details>
        <MenuDismiss currentPath={currentPath} backCloses={backCloses} />
      </>
    );
  }
  return (
    <nav
      data-sitekit-nav
      aria-label={label}
      className="scrollbar-hide -mx-1 flex max-w-full flex-nowrap items-center gap-x-1 overflow-x-auto"
    >
      {navLinks(items, isHere, trailingSlash, newTab).map(({ item, key, props }) => {
        const isCurrent = props['aria-current'] === 'page';
        return (
          <Link
            key={key || 'home'}
            {...props}
            className={[
              // min-h-11 is the 44px touch floor. `px-2 py-1` on text-xs came out
              // around 28px, which is a fiddly target on a phone and below the
              // floor the rest of the fleet holds. The masthead row drops from
              // py-4 to py-2 to pay for it, so the sticky header does NOT get
              // taller — see the comment in SiteChrome.
              'inline-flex min-h-11 shrink-0 items-center rounded px-2 font-mono text-xs uppercase tracking-caps transition-colors',
              // A consumer's CSS reset can remove the UA focus ring, and this
              // package shipped nothing to replace it — so keyboard users had no
              // visible position in the nav on every site that installs it.
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              isCurrent
                ? 'text-fg-primary underline decoration-accent decoration-2 underline-offset-8'
                : 'text-fg-tertiary hover:text-fg-primary',
            ].join(' ')}
          >
            {item.label}
          </Link>
        );
      })}
      <NavAutoScroll currentPath={currentPath} />
    </nav>
  );
}
