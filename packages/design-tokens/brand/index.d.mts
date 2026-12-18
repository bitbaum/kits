import type { MarkDefinition } from '../marks/index.mjs';

/** What a product writes, once, in its brand file. */
export interface BrandInput {
  /** Display name, e.g. 'OrangeCat'. The only place it is typed. */
  name: string;
  /** Fleet slug: data-brand, MARKS key, repo name. Lowercase, dashes. */
  slug: string;
  /** Canonical bare host, e.g. 'orangecat.ch'. */
  domain: string;
  /** The one sentence the product claims, e.g. 'Turn who you are into income.' */
  promise: string;
  /** How the promise comes true, in a sentence or two. */
  promiseHow?: string;
  /** A short category line above the hero, e.g. 'AI economic agent'. */
  kicker?: string;
  /** Overrides https://<domain>, e.g. from NEXT_PUBLIC_SITE_URL. */
  url?: string;
  /** The one public contact address. */
  contactEmail?: string;
  /** Where the public reads the source. */
  sourceUrl?: string;
  /** The footer line. Defaults to the description. */
  footerNote?: string;
}

/** A product's brand, validated and with everything derived from it. */
export interface Brand {
  readonly name: string;
  readonly slug: string;
  readonly domain: string;
  /** https://<domain>, or the given url, without a trailing slash. */
  readonly url: string;
  readonly kicker: string | null;
  readonly promise: string;
  readonly promiseHow: string | null;
  /** The promise as a title part: no closing full stop. */
  readonly tagline: string;
  /** promise + promiseHow: meta description and share text. */
  readonly description: string;
  readonly contactEmail: string | null;
  readonly sourceUrl: string | null;
  readonly footerNote: string;
  /** MARKS[slug], or null while the product has no mark yet. */
  readonly mark: MarkDefinition | null;
  /** `Name <local@domain>`; local defaults to 'notifications'. */
  emailFrom(local?: string): string;
  /** `Page · Name`, or the name alone. */
  title(page?: string): string;
}

export declare class BrandError extends Error {
  readonly problems: string[];
}

/** Validate a product's brand once; throws BrandError listing every problem. */
export declare function defineBrand(input: BrandInput): Brand;

/** The `chrome` object @bitbaum/sitekit's SiteMasthead and SiteFooter take. */
export declare function brandChrome(brand: Brand): {
  name: string;
  tagline: string;
  footerNote: string;
  host: string;
};

/** Root-layout metadata for Next.js (title template, description, share card). */
export declare function brandMetadata(brand: Brand): {
  metadataBase: URL;
  applicationName: string;
  title: { default: string; template: string };
  description: string;
  openGraph: {
    siteName: string;
    url: string;
    title: string;
    description: string;
    type: 'website';
  };
  twitter: { card: 'summary_large_image'; title: string; description: string };
};

/** `{ 'data-brand': slug }` for <html>: selects the colour block in tokens.css. */
export declare function brandHtmlAttributes(brand: Brand): { 'data-brand': string };

/** `{ brand, domain }` for translated messages that say `{brand}`. */
export declare function brandMessageValues(brand: Brand): { brand: string; domain: string };
