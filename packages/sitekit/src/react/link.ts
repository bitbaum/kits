/**
 * The one framework seam in the package.
 *
 * The chrome needs to render links, and every framework has its own Link with
 * its own prefetching. Rather than depending on any of them, components that
 * link accept a `Link` component and default to a plain anchor — correct
 * everywhere, and a Next.js consumer passes `next/link` to get client-side
 * navigation back.
 */

import { createElement, type ComponentType, type ReactNode } from 'react';

export interface LinkProps {
  href: string;
  className?: string;
  'aria-current'?: 'page';
  /** 'noopener' on a link to another origin. */
  rel?: string;
  /** '_blank' on a link to another origin, only where the host asks for it. */
  target?: '_blank';
  children?: ReactNode;
  /** A product's own hooks on a link (0.12): passed through to the anchor. */
  [data: `data-${string}`]: string | undefined;
}

/**
 * Whether a link to another origin opens in a new tab: only when the host asks
 * (`externalInNewTab`), and never to a host in `sameTabHosts` ('orangecat.ch'
 * exactly, '*.orangecat.ch' any subdomain), a product's own sibling apps.
 */
export type NewTabRule = false | { sameTabHosts?: string[] };

function sameTabHost(href: string, hosts: string[] = []): boolean {
  let host: string;
  try {
    host = new URL(href, 'https://sitekit.invalid/').hostname.toLowerCase();
  } catch {
    return false;
  }
  return hosts.some((pattern) => {
    const p = pattern.toLowerCase();
    return p.startsWith('*.')
      ? host.endsWith(p.slice(1)) && host.length > p.length - 1
      : host === p;
  });
}

/** rel and target for a link: `noopener` to another origin, `_blank` where the rule says. */
export function externalProps(
  href: string,
  external: boolean,
  rule: NewTabRule,
): { rel?: string; target?: '_blank' } {
  if (!external) return {};
  const blank = rule !== false && !sameTabHost(href, rule.sameTabHosts);
  return blank ? { rel: 'noopener noreferrer', target: '_blank' } : { rel: 'noopener' };
}

/** The `data-*` attributes of a link item, and nothing else: an untyped caller's other keys are dropped. */
export function dataAttributes(data: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data) return out;
  for (const [key, value] of Object.entries(data))
    if (/^data-[a-z0-9_.:-]+$/i.test(key) && typeof value === 'string') out[key] = value;
  return out;
}

export type LinkLike = ComponentType<LinkProps>;

export const DefaultLink: LinkLike = (props) => createElement('a', props);
