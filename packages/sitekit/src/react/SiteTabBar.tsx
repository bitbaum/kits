/**
 * The mobile bottom tab bar: three to five destinations within thumb reach.
 *
 * A server component like SiteNav (the injected Link is a function). It is
 * hidden from the desktop breakpoint up by styles.css (`--sk-tabbar-hide`,
 * default 48rem) so the masthead nav stays the one desktop navigation.
 * Consumers add `padding-bottom: var(--sk-tabbar-height)` to their page body
 * on small screens, or use the `.sk-tabbar-spacer` the component renders.
 *
 * A tab given `onSelect` instead of a `path` is a button (orangecat's compose
 * action), which needs a client component around the bar, as any handler does.
 *
 * A tapped tab answers at once (0.18, `TabBarPress`): it is drawn as the
 * current one until its page arrives. Nothing to pass, and no handler.
 */
import type { ReactNode, Ref } from 'react';

import { href } from '../model.js';
import { DefaultLink, dataAttributes, type LinkLike } from './link.js';
import { TabBarKeyboard } from './TabBarKeyboard.js';
import { TabBarPress } from './TabBarPress.js';
import { TabBarScroll } from './TabBarScroll.js';

interface SiteTabCommon {
  label: string;
  /** Decorative glyph or SVG; hidden from assistive tech. */
  icon: ReactNode;
  /**
   * A count or short mark over the icon (3, '9+', '•'). It is drawn over the
   * icon's corner, so it never moves the tab's contents.
   */
  badge?: ReactNode;
  /**
   * What the badge means, read instead of it: '3 unread'. Default: the badge
   * when it is a number or text; give one for any other badge (0.13.2).
   */
  badgeLabel?: string;
  /** The centre action, raised above the bar. One tab at most. */
  raised?: boolean;
  /**
   * More paths this tab stands for: a page under any of them marks the tab
   * current ('messages' and 'inbox' for one Chat tab).
   */
  covers?: string[];
  /**
   * 'prefix' (default): a page under the tab's path marks it current.
   * 'exact' (0.13.1): only the path itself (Home at /dashboard stays unlit on
   * /dashboard/cat). `covers` follow the same rule.
   */
  match?: 'exact' | 'prefix';
}

export type SiteTabItem = SiteTabCommon &
  (
    | { path: string; onSelect?: never }
    | {
        /** A button, not a link: what the tab does. */
        onSelect: () => void;
        path?: never;
        /** The button (0.13.1), so a sheet it opens can give focus back to it. */
        ref?: Ref<HTMLButtonElement>;
      }
  );

interface Props {
  items: SiteTabItem[];
  currentPath: string;
  Link?: LinkLike;
  label?: string;
  /** End links with a slash ('/work/'), as on SiteMasthead. Default false. */
  trailingSlash?: boolean;
  /**
   * The spacer after the page that keeps its end clear of the bar (default
   * true). false leaves it out, for a page that already clears the bar.
   */
  spacer?: boolean;
  /**
   * Scrolling down makes the bar compact (0.13.1, opt-in): shorter, to
   * `--sk-tabbar-compact-height` (default 48px); scrolling up restores it.
   */
  compactOnScroll?: boolean;
  /** More classes on the bar (0.13.1), for the host's own hooks. */
  className?: string;
  /** `data-*` attributes on the bar (0.13.1), passed through. */
  data?: Record<`data-${string}`, string>;
  /**
   * How the current tab is marked (0.13.2): 'rule' (default), a short rule
   * above its icon; 'ink', full ink, a semibold label and a larger, heavier
   * icon (orangecat). The sizes are the --sk-tab-* variables in styles.css.
   */
  currentStyle?: 'rule' | 'ink';
}

const isUnder = (path: string, current: string, exact: boolean) => {
  const a = href(path);
  const b = href(current);
  return a === '/' || exact ? b === a : b === a || b.startsWith(a + '/');
};

const isCurrent = (item: SiteTabItem, current: string) => {
  const exact = item.match === 'exact';
  return (
    (item.path !== undefined && isUnder(item.path, current, exact)) ||
    Boolean(item.covers?.some((path) => isUnder(path, current, exact)))
  );
};

export function SiteTabBar({
  items,
  currentPath,
  Link = DefaultLink,
  label = 'Main',
  trailingSlash = false,
  spacer = true,
  compactOnScroll = false,
  className,
  data,
  currentStyle = 'rule',
}: Props) {
  if (items.length === 0) return null;
  let raisedTaken = false;
  return (
    <>
      {spacer && <div className="sk-tabbar-spacer" aria-hidden="true" />}
      <nav
        {...dataAttributes(data)}
        className={className ? `sk-tabbar ${className}` : 'sk-tabbar'}
        aria-label={label}
        data-sk-current={currentStyle === 'ink' ? 'ink' : undefined}
      >
        {items.slice(0, 5).map((item) => {
          const current = isCurrent(item, currentPath);
          const raised = Boolean(item.raised) && !raisedTaken;
          if (raised) raisedTaken = true;
          const tabClass = raised ? 'sk-tab sk-tab--raised' : 'sk-tab';
          const badge =
            item.badge !== undefined &&
            item.badge !== null &&
            item.badge !== false &&
            item.badge !== '' ? (
              <>
                <span className="sk-tab-badge" aria-hidden="true">
                  {item.badge}
                </span>
                <span className="sk-visually-hidden">
                  {', '}
                  {item.badgeLabel ??
                    (typeof item.badge === 'number' || typeof item.badge === 'string'
                      ? String(item.badge)
                      : '')}
                </span>
              </>
            ) : null;
          const body = (
            <>
              <span className="sk-tab-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="sk-tab-label">{item.label}</span>
              {badge}
            </>
          );
          if (item.path === undefined)
            return (
              <button
                key={`button ${item.label}`}
                type="button"
                ref={item.ref}
                className={tabClass}
                onClick={item.onSelect}
              >
                {body}
              </button>
            );
          return (
            <Link
              key={item.path}
              href={href(item.path, { trailingSlash })}
              aria-current={current ? 'page' : undefined}
              className={tabClass}
            >
              {body}
            </Link>
          );
        })}
      </nav>
      <TabBarKeyboard />
      <TabBarPress />
      {compactOnScroll && <TabBarScroll />}
    </>
  );
}
