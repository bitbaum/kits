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
 */
import type { ReactNode } from 'react';

import { href } from '../model.js';
import { DefaultLink, type LinkLike } from './link.js';
import { TabBarKeyboard } from './TabBarKeyboard.js';

interface SiteTabCommon {
  label: string;
  /** Decorative glyph or SVG; hidden from assistive tech. */
  icon: ReactNode;
  /**
   * A count or short mark over the icon (3, '9+', '•'). It is drawn over the
   * icon's corner, so it never moves the tab's contents.
   */
  badge?: number | string;
  /** What the badge means, read instead of it: '3 unread'. Default: the badge. */
  badgeLabel?: string;
  /** The centre action, raised above the bar. One tab at most. */
  raised?: boolean;
  /**
   * More paths this tab stands for: a page under any of them marks the tab
   * current ('messages' and 'inbox' for one Chat tab).
   */
  covers?: string[];
}

export type SiteTabItem = SiteTabCommon &
  (
    | { path: string; onSelect?: never }
    | {
        /** A button, not a link: what the tab does. */
        onSelect: () => void;
        path?: never;
      }
  );

interface Props {
  items: SiteTabItem[];
  currentPath: string;
  Link?: LinkLike;
  label?: string;
  /** End links with a slash ('/work/'), as on SiteMasthead. Default false. */
  trailingSlash?: boolean;
}

const isUnder = (path: string, current: string) => {
  const a = href(path);
  const b = href(current);
  return a === '/' ? b === '/' : b === a || b.startsWith(a + '/');
};

const isCurrent = (item: SiteTabItem, current: string) =>
  (item.path !== undefined && isUnder(item.path, current)) ||
  Boolean(item.covers?.some((path) => isUnder(path, current)));

export function SiteTabBar({
  items,
  currentPath,
  Link = DefaultLink,
  label = 'Main',
  trailingSlash = false,
}: Props) {
  if (items.length === 0) return null;
  let raisedTaken = false;
  return (
    <>
      <div className="sk-tabbar-spacer" aria-hidden="true" />
      <nav className="sk-tabbar" aria-label={label}>
        {items.slice(0, 5).map((item) => {
          const current = isCurrent(item, currentPath);
          const raised = Boolean(item.raised) && !raisedTaken;
          if (raised) raisedTaken = true;
          const className = raised ? 'sk-tab sk-tab--raised' : 'sk-tab';
          const badge =
            item.badge !== undefined && item.badge !== '' ? (
              <>
                <span className="sk-tab-badge" aria-hidden="true">
                  {item.badge}
                </span>
                <span className="sk-visually-hidden">
                  {', '}
                  {item.badgeLabel ?? String(item.badge)}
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
                className={className}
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
              className={className}
            >
              {body}
            </Link>
          );
        })}
      </nav>
      <TabBarKeyboard />
    </>
  );
}
