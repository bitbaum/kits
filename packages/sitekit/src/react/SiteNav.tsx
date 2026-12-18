/**
 * The masthead's section nav.
 *
 * A server component, deliberately: the injected `Link` is a component
 * function, and functions cannot cross into a 'use client' boundary. The one
 * client behaviour — scrolling the active item into view — lives in
 * `NavAutoScroll`, which takes only a string.
 */

import type { ReactNode } from 'react';
import { isDangerousHref, isExternalHref } from '../links.js';
import { isCurrentNavItem, navItemHref } from '../model.js';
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
export interface SiteNavLinkGroup {
  label: string;
  items: Array<SiteNavLink & { description?: string }>;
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
}

/** A flat nav item with its place among the panels (0.13.1, see SiteNavLinkGroup.order). */
export type SiteNavOrderedLink = SiteNavLink & { order?: number };

/**
 * One language of the page (0.12): rendered as a plain link with `hreflang`,
 * so switching works without JavaScript, at the foot of the phone sheet and in
 * the footer. `current` marks the language the page is in.
 */
export interface SiteLocale {
  href: string;
  label: string;
  hreflang: string;
  current?: boolean;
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
export function SiteLocaleRow({ locales, label }: { locales?: SiteLocale[]; label: string }) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown || shown.length < 2) return null;
  return (
    <div className="sk-locale-row" role="group" aria-label={label}>
      {shown.map((locale) => (
        <a
          key={`${locale.hreflang} ${locale.href}`}
          href={locale.href}
          hrefLang={locale.hreflang}
          lang={locale.hreflang}
          aria-current={locale.current ? 'true' : undefined}
          title={locale.label}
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
}: {
  locales?: SiteLocale[];
  label: string;
  /** See SiteChevronStyle. Default 'line'. */
  chevron?: SiteChevronStyle;
}) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown || shown.length < 2) return null;
  const current = shown.find((locale) => locale.current) ?? shown[0]!;
  return (
    <details className="sk-locale-switch" data-sitekit-menu>
      <summary>
        <span className="sk-visually-hidden">{label}: </span>
        <span lang={current.hreflang}>{shortCode(current)}</span>
        <Chevron style={chevron} />
      </summary>
      <SiteLocales locales={shown} label={label} />
    </details>
  );
}

/** The language links: plain anchors with hreflang; a refused href is left out. */
export function SiteLocales({ locales, label }: { locales?: SiteLocale[]; label: string }) {
  const shown = locales?.filter((locale) => !isDangerousHref(locale.href));
  if (!shown?.length) return null;
  return (
    <div className="sk-locales" role="group" aria-label={label}>
      {shown.map((locale) => (
        <a
          key={`${locale.hreflang} ${locale.href}`}
          href={locale.href}
          hrefLang={locale.hreflang}
          lang={locale.hreflang}
          aria-current={locale.current ? 'true' : undefined}
        >
          {locale.label}
        </a>
      ))}
    </div>
  );
}

/** The featured page of a section panel. `image.src` is used as given. */
export interface SiteNavFeatured {
  href: string;
  label: string;
  /** `srcSet` and `sizes` (0.13) let a 1x screen load a smaller picture. */
  image?: { src: string; alt?: string; srcSet?: string; sizes?: string };
}

/** Whether a section owns the current page: its `covers` holds the first segment. */
export function isCurrentNavGroup(
  group: Pick<SiteNavLinkGroup, 'covers'>,
  currentPath: string,
): boolean {
  const first = currentPath.replace(/^\/+/, '').split('/')[0] ?? '';
  return Boolean(group.covers?.includes(first));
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
  hoverOpen?: boolean;
  /**
   * The phone sheet's own Close button, under the bar's ('links', 'panels').
   * Default true; false leaves it out where the bar's Close sits right above.
   */
  sheetClose?: boolean;
  /** Where the sheet puts the actions: after the primary group (default) or first. */
  sheetActionsPlacement?: 'afterPrimary' | 'top';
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
  currentPath: string,
  trailingSlash: boolean,
  newTab: NewTabRule = false,
  claim: CurrentClaim = { claimed: false },
) {
  return items.flatMap((item) => {
    const target = navItemHref(item, { trailingSlash });
    if (target === null) return [];
    const current = !claim.claimed && isCurrentNavItem(item, currentPath, { trailingSlash });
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
  sheetClose = true,
  sheetActionsPlacement = 'afterPrimary',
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
        isCurrentNavGroup(group, currentPath) ||
        group.items.some((item) => isCurrentNavItem(item, currentPath, { trailingSlash }));
      // One claim for the whole menu: a page listed in two groups is marked once.
      const menuClaim: CurrentClaim = { claimed: false };
      const groupLinks = (group: SiteNavLinkGroup, chevron = false) =>
        navLinks(group.items, currentPath, trailingSlash, newTab, menuClaim).map(
          ({ item, key, props }) =>
            chevron ? (
              <Link key={key} {...props}>
                <span className="sk-nav-link-text">
                  <span className="sk-nav-link-label">{item.label}</span>
                  {item.description && (
                    <span className="sk-nav-description">{item.description}</span>
                  )}
                </span>
                <span aria-hidden="true" className="sk-nav-chevron">
                  ›
                </span>
              </Link>
            ) : (
              <Link key={key} {...props}>
                <span className="sk-nav-link-label">{item.label}</span>
                {item.description && <span className="sk-nav-description">{item.description}</span>}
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
              {navLinks(items, currentPath, trailingSlash, newTab).map(({ item, key, props }) => (
                <Link key={key} {...props}>
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
          {panels && (
            <nav
              className="sk-panels"
              aria-label={label}
              data-sk-hover-open={hoverOpen ? '' : undefined}
            >
              {panelEntries.map(({ group, item }) =>
                item ? (
                  // A flat item as a plain link beside the sections (orangecat:
                  // Pricing and Blog among its panels).
                  navLinks([item], currentPath, trailingSlash, newTab, panelClaim).map(
                    ({ key, props }) => (
                      <Link key={key} {...props} className="sk-panel-link">
                        {item.label}
                      </Link>
                    ),
                  )
                ) : group ? (
                  <details
                    className="sk-panel"
                    data-sitekit-menu
                    data-sitekit-panel
                    key={group.label}
                  >
                    <summary
                      aria-current={isCurrentNavGroup(group, currentPath) ? 'page' : undefined}
                    >
                      {group.label}
                      <Chevron style={chevrons} />
                    </summary>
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
                        {navLinks(group.items, currentPath, trailingSlash, newTab, panelClaim).map(
                          ({ item, key, props }) => (
                            <Link key={key} {...props}>
                              <span className="sk-nav-link-label">{item.label}</span>
                              {item.description && (
                                <span className="sk-nav-description">{item.description}</span>
                              )}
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
                    </div>
                  </details>
                ) : null,
              )}
            </nav>
          )}
          <details
            className={narrowSheet ? 'sk-grouped-menu sk-grouped-menu--narrow' : 'sk-grouped-menu'}
            data-sitekit-menu
          >
            {narrowSheet ? (
              // Both states are in the markup and CSS shows the one that is
              // true, so the button says Close while open even without JS.
              <summary>
                <span className="sk-menu-closed">
                  <span className="sk-menu-word">{menuLabel}</span>
                  <span aria-hidden="true">☰</span>
                </span>
                <span className="sk-menu-open">
                  <span className="sk-menu-word">{closeLabel}</span>
                  <span aria-hidden="true">✕</span>
                </span>
              </summary>
            ) : (
              <summary>
                <span className="sk-menu-word">{menuLabel}</span>
                <span aria-hidden="true">☰</span>
              </summary>
            )}
            <nav className="sk-grouped-panel" aria-label={label}>
              {narrowSheet && sheetClose && (
                // Shown only once the script that makes it work has run; the
                // menu button closes the sheet without it.
                <button type="button" className="sk-sheet-close" data-sitekit-close>
                  <span aria-hidden="true">✕</span>
                  {closeLabel}
                </button>
              )}
              {/* The phone sheet (links/panels): the primary group first, large,
                  then the actions, then every other group in two columns. */}
              {narrowSheet && menuActions && sheetActionsPlacement === 'top' && (
                <div className="sk-grouped-actions sk-grouped-actions--sheet">{menuActions}</div>
              )}
              {narrowSheet &&
                primaryGroups.map((group) => (
                  <section
                    className={
                      group.chevron
                        ? 'sk-nav-group sk-nav-group--primary sk-nav-group--chevron'
                        : 'sk-nav-group sk-nav-group--primary'
                    }
                    key={group.label}
                    aria-label={group.label}
                  >
                    {groupLinks(group, group.chevron)}
                  </section>
                ))}
              {narrowSheet && menuActions && sheetActionsPlacement !== 'top' && (
                <div className="sk-grouped-actions sk-grouped-actions--sheet">{menuActions}</div>
              )}
              <div className="sk-nav-groups">
                {(narrowSheet ? otherGroups : populatedGroups).map((group) =>
                  narrowSheet && foldGroups && group.items.some((item) => item.description) ? (
                    // A native disclosure: folds without JavaScript.
                    <details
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
                    <section className="sk-nav-group" key={group.label} aria-label={group.label}>
                      <h2>{group.label}</h2>
                      {groupLinks(group)}
                    </section>
                  ),
                )}
              </div>
              {!narrowSheet && menuActions && (
                <div className="sk-grouped-actions">{menuActions}</div>
              )}
              <SiteLocales locales={locales} label={localesLabel} />
            </nav>
          </details>
          <MenuDismiss currentPath={currentPath} backCloses={backCloses} />
        </>
      );
    }
    if (items.length === 0) return null;
    const links = () =>
      navLinks(items, currentPath, trailingSlash, newTab).map(({ item, key, props }) => (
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
            <span aria-hidden="true">☰</span>
          </summary>
          <nav aria-label={label}>
            {links()}
            {menuActions && <div className="sk-menu-actions">{menuActions}</div>}
            <SiteLocales locales={locales} label={localesLabel} />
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
      {navLinks(items, currentPath, trailingSlash, newTab).map(({ item, key, props }) => {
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
