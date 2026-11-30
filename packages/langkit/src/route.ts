/**
 * Remembering the reader's choice, for an app with no language in its URL.
 *
 * The switcher links to a route; the route sets the cookie and sends the
 * reader back to the page they were on. sbb-fundbuero learnt three things
 * writing this route (app/api/locale/route.ts), and each is kept here:
 *
 *  - `next` comes from the query string, so it is checked: one leading slash,
 *    then not a slash or a backslash (`//evil.example` and `/\evil.example`
 *    are both addresses elsewhere). Anything else goes to `/`.
 *  - The Location is RELATIVE. Behind the box's proxy the app's own origin is
 *    `http://127.0.0.1:<port>`, so an absolute redirect sent readers to a port
 *    on their own machine. A relative one resolves against the address the
 *    browser asked for, which is the public one.
 *  - An unknown language is not an error page: the link was clicked by a
 *    person; they get the default language.
 *
 * Plain web `Request` and `Response`, so it is a Next route handler as it
 * stands: `export const GET = (request: Request) => rememberLocale(languages, request);`
 */
import type { Languages } from "./languages.js";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "./pick.js";

/** A path on this site that is safe to redirect to. */
export function isSafeNextPath(value: unknown): value is string {
  return typeof value === "string" && /^\/(?![/\\])[^\s\\]*$/.test(value);
}

export interface CookieOptions {
  /** Default: the cookie langkit and next-intl read, `NEXT_LOCALE`. */
  name?: string;
  /** Add `Secure`. Default false: a display preference is no secret, and a
   *  Secure cookie is dropped on a plain-HTTP local build. */
  secure?: boolean;
}

/** The `Set-Cookie` value that remembers a language for a year. */
export function localeCookie(locale: string, options: CookieOptions = {}): string {
  const { name = LOCALE_COOKIE, secure = false } = options;
  // Not HttpOnly: a client component may read the preference.
  const parts = [
    `${name}=${encodeURIComponent(locale)}`,
    "Path=/",
    `Max-Age=${LOCALE_COOKIE_MAX_AGE}`,
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Where the switcher links in an app that remembers the choice in a cookie. */
export function switchLocaleHref(locale: string, next: string, route = "/api/locale"): string {
  const params = new URLSearchParams({ to: locale, next: isSafeNextPath(next) ? next : "/" });
  return `${route}?${params}`;
}

export interface RememberOptions extends CookieOptions {
  /** Default `to`. */
  localeParam?: string;
  /** Default `next`. */
  nextParam?: string;
}

/**
 * The route the switcher links to: a 303 back to `next`, with the cookie set.
 * `Secure` is added when the request arrived over HTTPS — directly, or as the
 * proxy's `X-Forwarded-Proto` says (a wrong header can only drop the cookie,
 * never send it anywhere).
 */
export function rememberLocale<L extends string>(
  languages: Languages<L>,
  request: Request,
  options: RememberOptions = {},
): Response {
  const { localeParam = "to", nextParam = "next", ...cookie } = options;
  const url = new URL(request.url);
  const asked = url.searchParams.get(localeParam);
  const locale = languages.isLocale(asked) ? asked : languages.defaultLocale;
  const next = url.searchParams.get(nextParam);
  const https =
    url.protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  return new Response(null, {
    status: 303,
    headers: {
      Location: isSafeNextPath(next) ? next : "/",
      "Set-Cookie": localeCookie(locale, { secure: https, ...cookie }),
      "Cache-Control": "no-store",
    },
  });
}

/**
 * The same page in every language, for search engines: Next's
 * `metadata.alternates.languages`, or `<link rel="alternate" hreflang>`.
 * Keys are each language's `lang` (zh → zh-Hans); `x-default` is the default
 * language's page. Pass `origin` for absolute URLs, which Google asks for.
 */
export function alternateLanguages<L extends string>(
  languages: Languages<L>,
  hrefFor: (locale: L) => string,
  origin = "",
): Record<string, string> {
  const base = origin.replace(/\/+$/, "");
  const out: Record<string, string> = {};
  for (const locale of languages.locales) out[languages.html(locale).lang] = base + hrefFor(locale);
  out["x-default"] = base + hrefFor(languages.defaultLocale);
  return out;
}
