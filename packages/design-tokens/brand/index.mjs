/**
 * The brand contract: who a product is, written once.
 *
 * A product's name, domain and promise live in ONE object made by
 * `defineBrand`. The header and footer (`brandChrome`, the shape
 * @bitbaum/sitekit's masthead takes), page titles and share cards
 * (`brandMetadata`), mail senders and the logo (`brand.mark`) are derived
 * from it, so renaming or rebranding a product is an edit to that one file.
 * `design-tokens-brand-check` keeps it true: it counts the product's name
 * typed anywhere else and fails when the count rises.
 *
 * Colour is not here: it is the `[data-brand='<slug>']` block in tokens.css,
 * selected by `brandHtmlAttributes(brand)`. The mark is MARKS[slug].
 */
import { markFor } from '../marks/index.mjs';

const SLUG = /^[a-z][a-z0-9-]*$/;
const HOST = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class BrandError extends Error {
  /** @param {string[]} problems */
  constructor(problems) {
    super(`defineBrand: ${problems.join('; ')}`);
    this.name = 'BrandError';
    this.problems = problems;
  }
}

/** @param {unknown} v */
const text = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * @param {import('./index.d.mts').BrandInput} input
 * @returns {import('./index.d.mts').Brand}
 */
export function defineBrand(input) {
  const problems = [];
  const i = input ?? /** @type {any} */ ({});
  if (!text(i.name)) problems.push('name is required');
  if (!text(i.slug) || !SLUG.test(i.slug))
    problems.push('slug must be lowercase letters, digits and dashes, starting with a letter');
  if (!text(i.domain) || !HOST.test(i.domain))
    problems.push('domain must be a bare host such as "orangecat.ch" (no https://, no path)');
  if (!text(i.promise)) problems.push('promise is required: the one sentence the product claims');
  if (i.url !== undefined && !/^https?:\/\/[^\s/]+/.test(i.url))
    problems.push('url, when given, must start with http:// or https://');
  if (i.contactEmail !== undefined && !EMAIL.test(i.contactEmail))
    problems.push('contactEmail must be an email address');
  if (i.sourceUrl !== undefined && !/^https:\/\//.test(i.sourceUrl))
    problems.push('sourceUrl, when given, must start with https://');
  if (problems.length) throw new BrandError(problems);

  const promise = i.promise.trim();
  const tagline = promise.replace(/[.!]$/, '');
  const url = (i.url ?? `https://${i.domain}`).replace(/\/+$/, '');
  const description = i.promiseHow ? `${promise} ${i.promiseHow.trim()}` : promise;

  return Object.freeze({
    name: i.name.trim(),
    slug: i.slug,
    domain: i.domain,
    url,
    kicker: i.kicker?.trim() ?? null,
    promise,
    promiseHow: i.promiseHow?.trim() ?? null,
    tagline,
    description,
    contactEmail: i.contactEmail ?? null,
    sourceUrl: i.sourceUrl ?? null,
    footerNote: i.footerNote?.trim() ?? description,
    mark: markFor(i.slug),
    /** A sender line: `Name <local@domain>`. */
    emailFrom: (local = 'notifications') => `${i.name.trim()} <${local}@${i.domain}>`,
    /** A page title: `Page · Name`, or the name alone. */
    title: (page) => (page && page.trim() ? `${page.trim()} · ${i.name.trim()}` : i.name.trim()),
  });
}

/**
 * The object @bitbaum/sitekit's SiteMasthead / SiteFooter take as `chrome`.
 * @param {import('./index.d.mts').Brand} brand
 */
export function brandChrome(brand) {
  return {
    name: brand.name,
    tagline: brand.tagline,
    footerNote: brand.footerNote,
    host: brand.domain,
  };
}

/**
 * Next.js `metadata` for the root layout: title template, description, share
 * card. Spread it and add only what the page needs.
 * @param {import('./index.d.mts').Brand} brand
 */
export function brandMetadata(brand) {
  return {
    metadataBase: new URL(brand.url),
    applicationName: brand.name,
    title: { default: `${brand.name}: ${brand.tagline}`, template: `%s · ${brand.name}` },
    description: brand.description,
    openGraph: {
      siteName: brand.name,
      url: brand.url,
      title: `${brand.name}: ${brand.tagline}`,
      description: brand.description,
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: brand.name, description: brand.description },
  };
}

/**
 * Attributes for <html>: selects the brand's colour block in tokens.css.
 * @param {import('./index.d.mts').Brand} brand
 */
export function brandHtmlAttributes(brand) {
  return { 'data-brand': brand.slug };
}

/**
 * Values for translated messages. Messages say `{brand}`, never the name:
 * `t('welcome', brandMessageValues(brand))`.
 * @param {import('./index.d.mts').Brand} brand
 */
export function brandMessageValues(brand) {
  return { brand: brand.name, domain: brand.domain };
}
