import { test } from "node:test";
import assert from "node:assert/strict";

import {
  alternateLanguages,
  defineLanguages,
  isSafeNextPath,
  localeCookie,
  rememberLocale,
  switchLocaleHref,
} from "@bitbaum/langkit";

const languages = defineLanguages({ locales: ["de", "fr", "it", "en", "zh"], defaultLocale: "de" });

test("only a path on this site is a safe place to send the reader back to", () => {
  for (const ok of ["/", "/fundsachen", "/a/b?x=1&y=2#top", "/de/%C3%BCber"]) {
    assert.equal(isSafeNextPath(ok), true, ok);
  }
  for (const bad of [
    "//evil.example",
    "/\\evil.example",
    "/ok\\..\\evil",
    "https://evil.example",
    "evil.example",
    "javascript:alert(1)",
    "",
    "/with space",
    null,
    undefined,
    42,
  ]) {
    assert.equal(isSafeNextPath(bad), false, String(bad));
  }
});

test("the cookie lasts a year, for the whole site, and is Secure only when asked", () => {
  assert.equal(localeCookie("fr"), "NEXT_LOCALE=fr; Path=/; Max-Age=31536000; SameSite=Lax");
  assert.equal(
    localeCookie("de-CH", { name: "locale", secure: true }),
    "locale=de-CH; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
  );
});

test("the switcher's link names the language and the page to come back to", () => {
  assert.equal(
    switchLocaleHref("fr", "/fundsachen?q=velo"),
    "/api/locale?to=fr&next=%2Ffundsachen%3Fq%3Dvelo",
  );
  assert.equal(switchLocaleHref("fr", "//evil.example"), "/api/locale?to=fr&next=%2F");
  assert.equal(switchLocaleHref("it", "/", "/sprache"), "/sprache?to=it&next=%2F");
});

test("the route sets the cookie and goes back with a relative 303", () => {
  // Behind the box's proxy the app sees its own loopback address.
  const response = rememberLocale(
    languages,
    new Request("http://127.0.0.1:4016/api/locale?to=fr&next=%2Ffundsachen%3Fq%3Dvelo"),
  );
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/fundsachen?q=velo");
  assert.equal(
    response.headers.get("set-cookie"),
    "NEXT_LOCALE=fr; Path=/; Max-Age=31536000; SameSite=Lax",
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("an unknown language is the default, a foreign next is home", () => {
  const response = rememberLocale(
    languages,
    new Request("http://127.0.0.1:4016/api/locale?to=xx&next=%2F%2Fevil.example"),
  );
  assert.equal(response.headers.get("location"), "/");
  assert.match(response.headers.get("set-cookie"), /^NEXT_LOCALE=de;/);
  const bare = rememberLocale(languages, new Request("http://127.0.0.1/api/locale"));
  assert.equal(bare.headers.get("location"), "/");
});

test("Secure when the reader came over HTTPS, as the request or the proxy says", () => {
  const direct = rememberLocale(languages, new Request("https://example.ch/api/locale?to=it"));
  assert.match(direct.headers.get("set-cookie"), /; Secure$/);
  const proxied = rememberLocale(
    languages,
    new Request("http://127.0.0.1:4016/api/locale?to=it", {
      headers: { "x-forwarded-proto": "https, http" },
    }),
  );
  assert.match(proxied.headers.get("set-cookie"), /; Secure$/);
  const custom = rememberLocale(
    languages,
    new Request("http://127.0.0.1/sprache?lang=it&back=%2Fx"),
    { name: "aoz_locale", localeParam: "lang", nextParam: "back" },
  );
  assert.equal(custom.headers.get("location"), "/x");
  assert.match(custom.headers.get("set-cookie"), /^aoz_locale=it;/);
});

test("hreflang alternates: every language by its lang, plus x-default", () => {
  assert.deepEqual(
    alternateLanguages(languages, (l) => `/${l}/about`, "https://example.ch/"),
    {
      de: "https://example.ch/de/about",
      fr: "https://example.ch/fr/about",
      it: "https://example.ch/it/about",
      en: "https://example.ch/en/about",
      "zh-Hans": "https://example.ch/zh/about",
      "x-default": "https://example.ch/de/about",
    },
  );
  assert.equal(alternateLanguages(languages, (l) => `/${l}`)["x-default"], "/de");
});
