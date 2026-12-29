import type { CSSProperties, ReactNode } from 'react';
/**
 * Masthead and footer.
 *
 * The masthead is a rule, not a bar. It sticks so the nav stays reachable on
 * a long page, but it carries no shadow, no fill beyond the page's own
 * surface, and no logo — a hairline and a wordmark are enough, and anything
 * heavier competes with the document.
 *
 * There is deliberately no "hosted on" or "built by" line. A generated site
 * belongs to its subject; its footer has no business advertising anyone else.
 */

import { isDangerousHref, isExternalHref } from '../links.js';
import { href } from '../model.js';
import type { SiteChrome as SiteChromeSpec } from '../schema.js';
import {
  DefaultLink,
  dataAttributes,
  externalProps,
  type LinkLike,
  type NewTabRule,
} from './link.js';
import {
  SiteLocales,
  SiteLocaleRow,
  SiteLocaleSwitch,
  SiteNav,
  type SiteChevronStyle,
  type SiteLocale,
  type SiteNavLinkGroup,
  type SiteNavOrderedLink,
} from './SiteNav.js';

interface Props {
  chrome: SiteChromeSpec;
  /**
   * In-site `path` items, or links elsewhere by `href` (see SiteNavLink). With
   * 'panels', an `order` places an item among the sections (0.13.1).
   */
  navItems: SiteNavOrderedLink[];
  /** Descriptive application navigation; product-owned group configuration. */
  navGroups?: SiteNavLinkGroup[];
  currentPath: string;
  /** Framework link component (e.g. next/link). Defaults to a plain anchor. */
  Link?: LinkLike;
  /** Opt-in application shell, styled by @bitbaum/sitekit/styles.css. */
  appearance?: 'application';
  brand?: ReactNode;
  /** Where the brand links. Default '/'; a signed-in app may send it to its home. */
  brandHref?: string;
  /** Before the brand, at every width: e.g. a sidebar toggle. */
  leading?: ReactNode;
  actions?: ReactNode;
  /**
   * In the bar at every width, never moved into the menu (unlike `actions`,
   * which a narrow phone shows at the foot of the menu): for the one control
   * a page must never hide, such as an emergency link.
   */
  pinned?: ReactNode;
  /**
   * A search control (0.12), in the bar at every width before the actions,
   * inside a `<search>` element: the host's form or button.
   */
  search?: ReactNode;
  /**
   * 'end' (default): the search sits before the actions. 'center': it sits
   * between the nav and the actions and grows wide (orangecat's search field).
   */
  searchPlacement?: 'center' | 'end';
  /**
   * The 'links' and 'panels' modes: the widest screen that still gets the
   * phone menu instead of the row. Default 1100. The row also collapses to
   * the menu, at any width, when it does not fit.
   */
  collapseAt?: 1024 | 1100 | 1280;
  /** Languages of the page, as no-JS hreflang links at the foot of the menu. */
  locales?: SiteLocale[];
  /** The language links' group label. Default 'Language'. */
  localesLabel?: string;
  /** Links to another origin in the menu open in a new tab. Default false. */
  /** Back closes the open phone sheet. Off by default; see MenuDismiss. */
  backCloses?: boolean;
  externalInNewTab?: boolean;
  /**
   * With `externalInNewTab`: hosts whose links open in the same tab
   * ('orangecat.ch', '*.orangecat.ch'), a product's own sibling apps.
   */
  sameTabHosts?: string[];
  mainId?: string;
  skipLabel?: string;
  navLabel?: string;
  menuLabel?: string;
  /** The open menu button's label in the 'links' and 'panels' modes. Default 'Close'. */
  closeLabel?: string;
  /**
   * The menu button's word (0.13.1). 'auto' (default): the word shows while
   * the row has room; a short row drops it to the icon alone before the
   * actions move into the menu. 'text': always the word (0.13.0). 'icon':
   * always the icon alone. The button stays a 44px target and keeps the word
   * as its accessible name in every mode.
   */
  menuLabelStyle?: 'auto' | 'text' | 'icon';
  /**
   * With `menuLabelStyle` 'auto' (0.13.5): below this width in px the menu
   * button is the icon alone, from it the word shows. A media rule, so the
   * server's HTML is already right and nothing changes at hydration. The
   * word stays the button's accessible name. Unset (default): as before.
   */
  menuLabelFrom?: number;
  /** Where the menu button sits (0.13.1): 'end' (default) or 'start', before the brand. */
  menuPlacement?: 'start' | 'end';
  /**
   * The brand's name gives up room when the row is short (default true): last,
   * after everything else has folded. false: it never shrinks or clips.
   */
  brandShrink?: boolean;
  /** The disclosures' chevron (0.13.1): 'line' (default) or 'solid' (▾). */
  chevrons?: SiteChevronStyle;
  /**
   * 'panels' only: open a section's panel when a mouse rests on its button.
   * 'switch' (0.13.1): a mouse only moves between panels while one is open.
   */
  hoverOpen?: boolean | 'switch';
  /** See SiteNav: the open menu button's accessible name, its word unchanged. */
  openLabel?: string;
  /** See SiteNav: a path prefix (a locale) taken off before matching the page. */
  basePath?: string;
  /** See SiteNav: 'columns' (default) or 'cards' panels. */
  panelLayout?: 'columns' | 'cards';
  /** See SiteNav: the sheet's current page as an 'underline' (default) or a 'dot'. */
  sheetCurrent?: 'underline' | 'dot';
  /** Headings for the languages' `group` keys, in the switch and the sheet (0.13.1). */
  localeGroupLabels?: Record<string, string>;
  /** At the foot of the language switch (0.13.1): e.g. appearance buttons. */
  localesExtra?: ReactNode;
  /** Additional choices inside the language disclosure on the bar and menu sheet. */
  localeChoices?: ReactNode;
  /** Before the language code in the bar (0.13.1): a globe. Decorative. */
  localesIcon?: ReactNode;
  /**
   * Where the bar shows the languages (0.13.1): 'always' (default), or 'wide'
   * only while the row has its links (the phone sheet lists them).
   */
  barLocales?: 'always' | 'wide';
  /** The phone sheet's languages as a disclosure (0.13.1). */
  localesFold?: boolean;
  /**
   * How the bar shows the languages (0.13.2): 'row' (default), a row of
   * codes while it fits and the switch when not; 'switch', always the switch.
   */
  barLocalesStyle?: 'row' | 'switch';
  /**
   * 0.13.3: the switch drops its code to the globe alone as a fold step, first
   * by default; a number ranks it among the bar entries' `foldPriority`.
   */
  localesFoldPriority?: number;
  /** Each language's code at the end of its row in the lists (0.13.2). */
  localeCodes?: boolean;
  /** The current language in the lists: 'underline' (default) or 'filled' (0.13.2). */
  localeCurrent?: 'underline' | 'filled';
  /** At the foot of the phone sheet (0.13.2). */
  sheetFooter?: ReactNode;
  /** Called as a language is chosen (0.13.1), so the app can remember it. */
  onLocaleChoose?: (locale: SiteLocale) => void;
  /** The phone sheet's own Close button ('links', 'panels'). Default true. */
  sheetClose?: boolean;
  /** A heading row at the top of the phone sheet, naming it (0.13.4). Default none. */
  sheetTitle?: ReactNode;
  /** Where the phone sheet puts the actions: after the primary group (default) or first. */
  sheetActionsPlacement?: 'afterPrimary' | 'top' | 'bottom';
  /** The sheet's primary group shows its heading (0.13.2). Default false. */
  primaryHeading?: boolean;
  /** Fold described groups in the phone sheet into native disclosures. Default false. */
  foldGroups?: boolean;
  /**
   * What the menu shows for the actions (0.13). Default: `actions`. A product
   * can keep a compact control in the bar and a list in the sheet.
   */
  sheetActions?: ReactNode;
  /**
   * On a phone, 'breakpoint' (default) moves the actions into the menu at
   * fixed widths (380px; 600px beside a leading or pinned control).
   * 'measure' keeps them in the bar for as long as they fit, measured, for a
   * small once-per-device control such as a theme switch.
   */
  barActionsNarrow?: 'breakpoint' | 'measure';
  /**
   * See SiteNav: 'panels' gives each nav group its own panel on a wide screen;
   * 'links' shows `navItems` as links there and keeps `navGroups` in the menu.
   */
  menuStyle?: 'sheet' | 'panels' | 'links';
  /**
   * The page also renders a `SiteTabBar` with these destinations. On phones
   * the tab bar is then the navigation, and the masthead's menu button is
   * dropped below the tab bar breakpoint instead of repeating it — one way to
   * each place, not two. The account actions stay in the masthead.
   */
  tabBar?: boolean;
  /**
   * End in-site nav links with a slash ('/work/'), for a static site that
   * serves each page as a directory. Default false ('/work'). When set,
   * `aria-current` also ignores slashes at either end of `currentPath`.
   */
  trailingSlash?: boolean;
}

/**
 * `menuLabelFrom`: the menu button as the icon alone below a width, by a media
 * rule. The declarations are 0.13.1's icon-only button (styles.css, "The menu
 * button without its word"); the word stays, visually hidden, as its name.
 */
function MenuLabelFromStyle({ from }: { from: number }) {
  const at = `.sk-masthead[data-sk-menu-label-from="${from}"] :is(.sk-grouped-menu, .sk-mobile-menu) > summary`;
  return (
    <style>
      {`@media (max-width: ${from - 0.02}px) {` +
        ` ${at} { position: relative; box-sizing: border-box; min-width: 44px; min-height: 44px; padding-inline: 0; gap: 0; }` +
        ` ${at} :is(.sk-menu-closed, .sk-menu-open) { gap: 0; }` +
        ` ${at} .sk-menu-word { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }`}
    </style>
  );
}

export function SiteMasthead({
  chrome,
  navItems,
  navGroups,
  currentPath,
  Link = DefaultLink,
  appearance,
  brand,
  brandHref = '/',
  leading,
  actions,
  pinned,
  search,
  searchPlacement = 'end',
  collapseAt = 1100,
  locales,
  localesLabel,
  backCloses = false,
  externalInNewTab = false,
  sameTabHosts,
  mainId,
  skipLabel = 'Skip to content',
  navLabel = 'Main navigation',
  menuLabel = 'Menu',
  closeLabel,
  menuLabelStyle = 'auto',
  menuLabelFrom,
  menuPlacement = 'end',
  brandShrink = true,
  chevrons,
  hoverOpen,
  openLabel,
  basePath,
  panelLayout,
  sheetCurrent,
  localeGroupLabels,
  localesExtra,
  localeChoices,
  localesIcon,
  barLocales = 'always',
  localesFold,
  onLocaleChoose,
  barLocalesStyle = 'row',
  localesFoldPriority,
  localeCodes,
  localeCurrent,
  sheetFooter,
  sheetClose,
  sheetTitle,
  sheetActionsPlacement,
  primaryHeading,
  foldGroups,
  sheetActions,
  barActionsNarrow = 'breakpoint',
  menuStyle = 'sheet',
  tabBar = false,
  trailingSlash = false,
}: Props) {
  const labelFrom =
    menuLabelStyle === 'auto' && Number.isFinite(menuLabelFrom) && Number(menuLabelFrom) > 0
      ? Math.round(Number(menuLabelFrom))
      : undefined;
  if (appearance === 'application')
    return (
      <>
        {labelFrom !== undefined && <MenuLabelFromStyle from={labelFrom} />}
        {mainId && (
          <a className="sk-skip" href={'#' + mainId}>
            {skipLabel}
          </a>
        )}
        <header
          className={tabBar ? 'sk-masthead sk-masthead--tabbar' : 'sk-masthead'}
          data-sk-collapse-at={collapseAt !== 1100 ? String(collapseAt) : undefined}
          data-sk-bar-actions={barActionsNarrow === 'measure' ? 'measure' : undefined}
          data-sk-menu-label={menuLabelStyle !== 'auto' ? menuLabelStyle : undefined}
          data-sk-menu-label-from={labelFrom === undefined ? undefined : String(labelFrom)}
          data-sk-menu-placement={menuPlacement === 'start' ? 'start' : undefined}
          data-sk-brand-fixed={brandShrink ? undefined : ''}
          data-sk-bar-locales={barLocales === 'wide' ? 'wide' : undefined}
        >
          <div className="sk-shell-frame sk-masthead-row">
            {leading && <div className="sk-leading">{leading}</div>}
            <Link href={brandHref} className="sk-brand">
              {brand ?? chrome.name}
            </Link>
            <SiteNav
              items={navItems}
              groups={navGroups}
              currentPath={currentPath}
              Link={Link}
              appearance="application"
              label={navLabel}
              menuLabel={menuLabel}
              closeLabel={closeLabel}
              hoverOpen={hoverOpen}
              openLabel={openLabel}
              basePath={basePath}
              panelLayout={panelLayout}
              sheetCurrent={sheetCurrent}
              localeGroupLabels={localeGroupLabels}
              localesFold={localesFold}
              onLocaleChoose={onLocaleChoose}
              localeCodes={localeCodes}
              localeCurrent={localeCurrent}
              localesExtra={localesExtra}
              localeChoices={localeChoices}
              sheetFooter={sheetFooter}
              sheetClose={sheetClose}
              sheetTitle={sheetTitle}
              sheetActionsPlacement={sheetActionsPlacement}
              primaryHeading={primaryHeading}
              foldGroups={foldGroups}
              chevrons={chevrons}
              locales={locales}
              localesLabel={localesLabel}
              menuActions={sheetActions ?? actions}
              menuStyle={menuStyle}
              backCloses={backCloses}
              externalInNewTab={externalInNewTab}
              sameTabHosts={sameTabHosts}
              trailingSlash={trailingSlash}
            />
            {search && (
              <search
                className={
                  searchPlacement === 'center' ? 'sk-search sk-search--center' : 'sk-search'
                }
              >
                {search}
              </search>
            )}
            {barLocalesStyle !== 'switch' && (
              <SiteLocaleRow
                locales={locales}
                label={localesLabel ?? 'Language'}
                onChoose={onLocaleChoose}
              />
            )}
            <SiteLocaleSwitch
              locales={locales}
              label={localesLabel ?? 'Language'}
              chevron={chevrons}
              icon={localesIcon}
              extra={
                localeChoices ? (
                  <>
                    {localeChoices}
                    {localesExtra}
                  </>
                ) : (
                  localesExtra
                )
              }
              groupLabels={localeGroupLabels}
              onChoose={onLocaleChoose}
              codes={localeCodes}
              currentStyle={localeCurrent}
              iconicPriority={localesFoldPriority}
            />
            {pinned && <div className="sk-pinned">{pinned}</div>}
            {actions && <div className="sk-account-actions">{actions}</div>}
          </div>
        </header>
      </>
    );
  return (
    <header className="sticky top-0 z-30 border-b border-subtle bg-surface-page/85 backdrop-blur">
      <div className="mx-auto max-w-shell px-4 sm:px-6 lg:px-8">
        {/* One row while the nav fits beside the wordmark. When it does not,
            the nav drops to a row of its own - exactly one, never more: the
            nav itself never wraps, so a long one still scrolls sideways there
            instead of stacking into a masthead that eats a phone screen.
            Sharing the row with the wordmark on a phone left the nav ~290px,
            and camille's third section painted as a lone "Ü" at 390px (fleet
            render sweep, nav rule 7) - a label nobody reads as a link. */}
        {/* py-2, not py-4: the nav's items are 44px tall (the touch floor),
            and the row pays for that out of its own padding so the masthead
            keeps the same height it always had on one row. */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 py-2">
          <Link
            href={href()}
            className="inline-flex min-h-11 shrink-0 items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="font-heading text-lg font-semibold tracking-display text-fg-primary">
              {chrome.name}
            </span>
          </Link>

          <SiteNav
            items={navItems}
            currentPath={currentPath}
            Link={Link}
            trailingSlash={trailingSlash}
          />
        </div>
      </div>
    </header>
  );
}

type FooterLink = {
  href: string;
  label: string;
  /** Passed through to the anchor (0.12): a product's hook on a link. */
  data?: Record<`data-${string}`, string>;
};

const trimSlashes = (value: string) => value.replace(/^\/+|\/+$/g, '');

/**
 * Footer links as rendered: a javascript:, vbscript: or data: link is dropped,
 * another origin gets rel; every other link renders as given. With a
 * `currentPath`, the first link to it is `aria-current`.
 */
function footerLinks(
  Link: LinkLike,
  links: FooterLink[],
  newTab: NewTabRule = false,
  current?: { path: string; claimed: boolean },
) {
  return links
    .filter((item) => !isDangerousHref(item.href))
    .map((item) => {
      const external = isExternalHref(item.href);
      const here =
        current !== undefined &&
        !current.claimed &&
        !external &&
        item.href.startsWith('/') &&
        trimSlashes(item.href) === trimSlashes(current.path);
      if (here && current) current.claimed = true;
      return (
        // Keyed by both: two links may share an address (Support, Report a problem).
        <Link
          key={`${item.href} ${item.label}`}
          {...dataAttributes(item.data)}
          href={item.href}
          {...externalProps(item.href, external, newTab)}
          aria-current={here ? 'page' : undefined}
        >
          {item.label}
        </Link>
      );
    });
}

/**
 * The copyright year: an integer from 1 to 9999, or null for none. Anything
 * else (an untyped caller's string, false, NaN, 0, 1e21) counts as omitted,
 * and the clock is read.
 */
function copyrightYear(year: unknown): number | null {
  if (year === null) return null;
  if (typeof year === 'number' && Number.isInteger(year) && year >= 1 && year <= 9999) return year;
  return new Date().getFullYear();
}

export function SiteFooter({
  chrome,
  appearance,
  links = [],
  groups,
  Link = DefaultLink,
  label = 'Footer navigation',
  extra,
  year,
  brand,
  brandHref = '/',
  copyright,
  externalInNewTab = false,
  sameTabHosts,
  currentPath,
  locales,
  localesLabel = 'Language',
  brandColumn = false,
  footerColumns,
  brandExtra,
  inlineLastGroup = false,
  footerNarrowFlow = 'row',
}: {
  chrome: SiteChromeSpec;
  appearance?: 'application';
  /** In place of the name at the top of the footer: e.g. the mark and the name. */
  brand?: ReactNode;
  /** Where the footer's brand links. Default '/'. */
  brandHref?: string;
  /**
   * In place of the copyright line ('© <year> <name>'). `null` prints none.
   * Omitted, the line is printed as before.
   */
  copyright?: ReactNode | null;
  /** Links to another origin open in a new tab. Default false. */
  externalInNewTab?: boolean;
  /**
   * With `externalInNewTab`: hosts whose links open in the same tab
   * ('orangecat.ch', '*.orangecat.ch'), a product's own sibling apps.
   */
  sameTabHosts?: string[];
  /**
   * The page being shown (0.12): the first footer link to it is marked
   * `aria-current="page"`. Compared as an in-site path, slashes at either end
   * ignored. Omitted, no link is marked, as before.
   */
  currentPath?: string;
  /** Languages of the page, as no-JS hreflang links in the footer's foot. */
  locales?: SiteLocale[];
  /** The language links' group label. Default 'Language'. */
  localesLabel?: string;
  /**
   * With `groups`: the brand is the first column of the group grid instead of
   * a column of its own (orangecat's six-column footer). Default false.
   */
  brandColumn?: boolean;
  /**
   * With `groups` (0.13): how many columns the group grid has (the brand's
   * included with `brandColumn`); groups past it wrap to the next row.
   * Default: one per group. A maximum (0.13.1): a column is dropped when it
   * would be narrower than `--sk-footer-col-min` (default 10rem).
   */
  footerColumns?: number;
  /** Under the footer's brand and note: e.g. social links. */
  brandExtra?: ReactNode;
  /**
   * With `groups`: on a phone the last group (the legal links) is one row of
   * inline links instead of a column. Default false. 'heading' (0.13.1): the
   * same, with the group's heading shown above the row (orangecat's Legal).
   */
  inlineLastGroup?: boolean | 'heading';
  /**
   * With `groups`, on a phone (0.13.1): 'row' (default) places the groups
   * left to right; 'column' fills two columns top to bottom, each group whole.
   */
  footerNarrowFlow?: 'row' | 'column';
  links?: FooterLink[];
  /** Optional semantic link groups; flat links remain supported. */
  groups?: Array<{ label: string; links: FooterLink[] }>;
  Link?: LinkLike;
  label?: string;
  extra?: ReactNode;
  /**
   * The year in the copyright line of the application footer. An integer
   * from 1 to 9999 is printed as given; `null` prints no year. Omitted (or any
   * other value), the footer reads the clock at render time, so a statically
   * generated page should pass the year it means, or its output changes on
   * 1 January. The document footer prints no year and never reads the clock.
   */
  year?: number | null;
}) {
  if (appearance === 'application') {
    const shownYear = copyrightYear(year);
    // A group whose every link is dropped is left out with its heading; a
    // group given no links renders as in 0.7.0.
    const shownGroups = groups?.filter(
      (group) =>
        group.links.length === 0 || group.links.some((item) => !isDangerousHref(item.href)),
    );
    const newTab: NewTabRule = externalInNewTab && { sameTabHosts };
    const columns =
      typeof footerColumns === 'number' && Number.isInteger(footerColumns) && footerColumns > 0
        ? footerColumns
        : undefined;
    const current = currentPath === undefined ? undefined : { path: currentPath, claimed: false };
    return (
      <footer
        className="sk-footer"
        data-sk-narrow-flow={footerNarrowFlow === 'column' ? 'column' : undefined}
      >
        <div className="sk-shell-frame">
          <div
            className={
              brandColumn && shownGroups
                ? 'sk-footer-top sk-footer-top--brand-column'
                : 'sk-footer-top'
            }
            data-sk-columns-max={brandColumn && shownGroups && columns ? '' : undefined}
            style={
              brandColumn && shownGroups
                ? ({ '--sk-footer-columns': columns ?? shownGroups.length + 1 } as CSSProperties)
                : undefined
            }
          >
            <div className="sk-footer-about">
              <Link href={brandHref} className="sk-footer-brand">
                {brand ?? chrome.name}
              </Link>
              <p>{chrome.footerNote}</p>
              {brandExtra && <div className="sk-footer-brand-extra">{brandExtra}</div>}
            </div>
            {shownGroups ? (
              <nav
                aria-label={label}
                className="sk-footer-groups"
                data-sk-columns-max={!brandColumn && columns ? '' : undefined}
                style={{ '--sk-footer-columns': columns ?? shownGroups.length } as CSSProperties}
              >
                {shownGroups.map((group, index) => (
                  <div
                    className={
                      inlineLastGroup && index === shownGroups.length - 1 && index > 0
                        ? inlineLastGroup === 'heading'
                          ? 'sk-footer-group sk-footer-group--inline sk-footer-group--inline-heading'
                          : 'sk-footer-group sk-footer-group--inline'
                        : 'sk-footer-group'
                    }
                    key={group.label}
                  >
                    <h2>{group.label}</h2>
                    {footerLinks(Link, group.links, newTab, current)}
                  </div>
                ))}
              </nav>
            ) : (
              <nav aria-label={label}>{footerLinks(Link, links, newTab, current)}</nav>
            )}
          </div>
          <div className="sk-footer-bottom">
            {copyright !== undefined ? (
              copyright !== null && <span>{copyright}</span>
            ) : (
              <span>
                {shownYear === null ? (
                  <>© {chrome.name}</>
                ) : (
                  <>
                    © {shownYear} {chrome.name}
                  </>
                )}
              </span>
            )}
            <SiteLocales locales={locales} label={localesLabel} />
            {extra}
          </div>
        </div>
      </footer>
    );
  }
  return (
    <footer className="mt-24 border-t border-subtle">
      <div className="mx-auto max-w-shell px-4 py-12 sm:px-6 lg:px-8">
        <p className="max-w-prose text-sm leading-relaxed text-fg-secondary">{chrome.footerNote}</p>
        <div className="mt-8 flex flex-col gap-2 border-t border-subtle pt-6 font-mono text-xs uppercase tracking-caps text-fg-muted sm:flex-row sm:items-center sm:justify-between">
          {chrome.host && <span>{chrome.host}</span>}
          <span className="normal-case tracking-normal">© {chrome.name}</span>
        </div>
      </div>
    </footer>
  );
}
