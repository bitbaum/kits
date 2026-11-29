/**
 * The same page in another language.
 *
 * Every choice is a real link, so it works without JavaScript, renders in a
 * server component and costs no client bundle. It is one row of equal cells
 * (the fleet's rule for "pick one of a few"); with many languages the row
 * scrolls sideways instead of wrapping. Each language is named in itself and
 * marked with its own `lang`, so a screen reader pronounces it correctly.
 *
 * It goes where account actions go: `<SiteMasthead actions={…}>` in sitekit.
 * Style with `@bitbaum/langkit/styles.css`; colours come from the app's
 * design tokens through the `--lk-*` variables.
 */
import { createElement, type ComponentType, type ReactNode } from "react";
import type { Languages } from "../languages.js";

/** A framework link (next/link, next-intl's Link). Same contract as sitekit's. */
export type LinkLike = ComponentType<{
  href: string;
  children?: ReactNode;
  className?: string;
  lang?: string;
  hrefLang?: string;
  title?: string;
  "aria-current"?: "true";
}>;

export interface LanguageSwitcherProps<L extends string> {
  languages: Languages<L>;
  /** The language this page is in. */
  current: L;
  /**
   * Where this page lives in another language: `/de/about` for a `[locale]`
   * app, or the route that remembers the choice (`/api/locale?to=de&next=…`)
   * for an app that keeps it in a cookie.
   */
  hrefFor: (locale: L) => string;
  /** What the row is, for a screen reader, in the current language. */
  label: string;
  /** `code` shows "DE" with the name as tooltip; `name` shows "Deutsch". */
  show?: "code" | "name";
  Link?: LinkLike;
  className?: string;
}

const short = (locale: string) => (locale.split("-")[0] ?? locale).toUpperCase();

export function LanguageSwitcher<L extends string>({
  languages,
  current,
  hrefFor,
  label,
  show = "code",
  Link,
  className,
}: LanguageSwitcherProps<L>) {
  // Two variants of one language (de, de-CH) cannot both be "DE".
  const codes = languages.locales.map(short);
  const ambiguous = new Set(codes.filter((c, i) => codes.indexOf(c) !== i));
  return (
    <nav aria-label={label} className={["lk-switcher", className].filter(Boolean).join(" ")}>
      <ul className="lk-switcher-list">
        {languages.locales.map((locale) => {
          const { lang } = languages.html(locale);
          const name = languages.name(locale);
          const code = ambiguous.has(short(locale)) ? locale.toUpperCase() : short(locale);
          const props = {
            href: hrefFor(locale),
            lang,
            hrefLang: lang,
            className: "lk-switcher-link",
            title: show === "code" ? name : undefined,
            "aria-current": locale === current ? ("true" as const) : undefined,
          };
          const text = show === "code" ? code : name;
          return (
            <li key={locale} className="lk-switcher-item">
              {Link ? createElement(Link, props, text) : <a {...props}>{text}</a>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
