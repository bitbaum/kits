/**
 * The switcher renders on the server with no client code, and sits in
 * sitekit's masthead where account actions go.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SiteMasthead } from "@bitbaum/sitekit/react";
import { defineLanguages } from "@bitbaum/langkit";
import { LanguageSwitcher } from "@bitbaum/langkit/react";

const languages = defineLanguages({ locales: ["en", "de", "fr", "ar", "zh"], defaultLocale: "en" });
const hrefFor = (locale) => `/${locale}/about`;

const render = (props) =>
  renderToStaticMarkup(
    h(LanguageSwitcher, { languages, current: "de", hrefFor, label: "Sprache", ...props }),
  );

test("every language is a real link to the same page, named and marked in itself", () => {
  const html = render();
  assert.match(html, /^<nav aria-label="Sprache" class="lk-switcher">/);
  assert.equal(html.match(/<a /g).length, 5);
  assert.match(
    html,
    /<a href="\/fr\/about" lang="fr" hrefLang="fr" class="lk-switcher-link" title="Français">FR<\/a>/,
  );
  assert.match(html, /href="\/ar\/about" lang="ar"[^>]*title="العربية">AR</);
  assert.match(html, /href="\/zh\/about" lang="zh-Hans" hrefLang="zh-Hans"/);
});

test("the current language is marked once, and is still a link", () => {
  const html = render();
  assert.equal(html.match(/aria-current="true"/g).length, 1);
  assert.match(html, /href="\/de\/about"[^>]*aria-current="true">DE</);
});

test("it can show names instead of codes", () => {
  const html = render({ show: "name" });
  assert.match(html, />Deutsch<\/a>/);
  assert.doesNotMatch(html, /title=/);
});

test("two variants of one language are told apart", () => {
  const both = defineLanguages({ locales: ["en", "de", "de-CH"], defaultLocale: "en" });
  const html = renderToStaticMarkup(
    h(LanguageSwitcher, { languages: both, current: "en", hrefFor, label: "Language" }),
  );
  assert.match(html, />EN<\/a>/);
  assert.match(html, />DE<\/a>/);
  assert.match(html, />DE-CH<\/a>/);
});

test("a framework link takes over, with the same attributes", () => {
  const seen = [];
  const Link = (props) => {
    seen.push(props);
    return h("a", { href: props.href, "data-next": "" }, props.children);
  };
  const html = render({ Link });
  assert.equal(seen.length, 5);
  assert.deepEqual(
    { href: seen[1].href, lang: seen[1].lang, current: seen[1]["aria-current"] },
    { href: "/de/about", lang: "de", current: "true" },
  );
  assert.equal(html.match(/data-next/g).length, 5);
});

test("it sits in sitekit's masthead as an action, without becoming an account button", () => {
  const html = renderToStaticMarkup(
    h(SiteMasthead, {
      chrome: { name: "Example" },
      appearance: "application",
      navItems: [{ label: "About", path: "/about" }],
      currentPath: "/about",
      actions: h(LanguageSwitcher, { languages, current: "en", hrefFor, label: "Language" }),
    }),
  );
  assert.match(html, /class="sk-account-actions"><nav aria-label="Language" class="lk-switcher">/);
  // sitekit boxes `.sk-account-actions > a` as a bordered button; the
  // switcher's links are inside its own nav, so they keep their own shape.
  assert.doesNotMatch(html, /class="sk-account-actions"><a /);
  // On a phone the same actions are repeated inside the menu.
  assert.ok(html.match(/class="lk-switcher"/g).length >= 1);
});

test("no client code: the component file and its stylesheet say so", () => {
  const source = readFileSync(
    new URL("../src/react/LanguageSwitcher.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /["']use client["']/);
  assert.doesNotMatch(source, /\buse(State|Effect|Ref|Context)\b/);
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  // 44px targets, one row that scrolls rather than wraps.
  assert.match(css, /min-height: 2\.75rem/);
  assert.match(css, /overflow-x: auto/);
  assert.doesNotMatch(css, /flex-wrap: wrap/);
});
