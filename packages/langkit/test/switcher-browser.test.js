/* global document, window, getComputedStyle */
/**
 * The switcher in a real browser, inside sitekit's application masthead, on a
 * phone and a desktop: every language is a 44px target, the row never wraps,
 * nineteen languages scroll inside the switcher instead of pushing the page
 * sideways, and sitekit's account-button styling does not reach its links.
 *
 * Up to 380px wide sitekit moves the masthead's actions into the menu (its
 * styles.css, "The narrowest phones"), so there the menu is opened first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";

import { SiteMasthead } from "@bitbaum/sitekit/react";
import { LANGUAGES, defineLanguages } from "@bitbaum/langkit";
import { LanguageSwitcher } from "@bitbaum/langkit/react";

const require = createRequire(import.meta.url);
const sitekitCss = readFileSync(require.resolve("@bitbaum/sitekit/styles.css"), "utf8");
const langkitCss = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

const few = defineLanguages({ locales: ["de", "fr", "it", "en"], defaultLocale: "de" });
const all = defineLanguages({ locales: Object.keys(LANGUAGES), defaultLocale: "en" });

function page(languages) {
  const switcher = h(LanguageSwitcher, {
    languages,
    current: languages.defaultLocale,
    hrefFor: (l) => `/${l}/about`,
    label: "Language",
  });
  const masthead = renderToStaticMarkup(
    h(SiteMasthead, {
      appearance: "application",
      chrome: { name: "Example" },
      currentPath: "/about",
      navItems: [
        { path: "/about", label: "About" },
        { path: "/work", label: "Work" },
      ],
      actions: switcher,
    }),
  );
  return `<style>body { margin: 0 }</style><style>${sitekitCss}</style><style>${langkitCss}</style>${masthead}<main><p>Body</p></main>`;
}

const launch = () =>
  chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ["--no-sandbox"],
  });

test("the switcher fits a phone and a desktop, one row of 44px links", async () => {
  const browser = await launch();
  try {
    const tab = await browser.newPage();
    for (const [name, languages] of [
      ["four languages", few],
      ["nineteen languages", all],
    ]) {
      for (const width of [320, 390, 1280]) {
        const where = `${name} at ${width}px`;
        await tab.setViewportSize({ width, height: 800 });
        await tab.setContent(page(languages));
        const scroll = await tab.evaluate(() => document.documentElement.scrollWidth);
        assert.equal(scroll, width, `the page does not scroll sideways: ${where}`);

        if ((await tab.locator(".lk-switcher-link:visible").count()) === 0) {
          assert.ok(width <= 380, `only the narrowest phones put it in the menu: ${where}`);
          await tab.locator(".sk-masthead summary:visible").first().click();
        }
        const links = await tab.locator(".lk-switcher-link:visible").all();
        assert.ok(links.length > 0, `the switcher is visible: ${where}`);
        const tops = new Set();
        for (const link of links) {
          const box = await link.boundingBox();
          assert.ok(
            box.height >= 44 && box.width >= 44,
            `${box.width}×${box.height} is a 44px target: ${where}`,
          );
          tops.add(Math.round(box.y));
          const look = await link.evaluate((el) => {
            const s = getComputedStyle(el);
            return { border: s.borderTopWidth, decoration: s.textDecorationLine };
          });
          // sitekit draws `.sk-account-actions > a` as a bordered button.
          assert.equal(look.border, "0px", `no account-button border: ${where}`);
          assert.equal(look.decoration, "none", `no underline: ${where}`);
        }
        assert.equal(tops.size, 1, `one row, never wrapped: ${where}`);

        if (languages === all && width < 1280) {
          const inside = await tab
            .locator(".lk-switcher:visible")
            .first()
            .evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
          assert.ok(
            inside.scroll > inside.client,
            `the languages scroll inside the switcher: ${where}`,
          );
        }
        const box = await tab.locator(".lk-switcher:visible").first().boundingBox();
        assert.ok(
          box.x >= 0 && box.x + box.width <= width,
          `the switcher stays on screen: ${where}`,
        );
      }
    }
  } finally {
    await browser.close();
  }
});

test("the current language reads as current, and focus is visible", async () => {
  const browser = await launch();
  try {
    const tab = await browser.newPage();
    await tab.setViewportSize({ width: 1280, height: 800 });
    await tab.setContent(page(few));
    const weight = (selector) =>
      tab
        .locator(selector)
        .first()
        .evaluate((el) => Number(getComputedStyle(el).fontWeight));
    assert.ok((await weight('.lk-switcher-link[aria-current="true"]')) >= 600);
    assert.ok((await weight(".lk-switcher-link:not([aria-current])")) < 600);
    // As a keyboard reader gets there: Tab until a language has focus.
    let focused = null;
    for (let i = 0; i < 20 && !focused; i++) {
      await tab.keyboard.press("Tab");
      focused = await tab.evaluate(() =>
        document.activeElement?.classList.contains("lk-switcher-link")
          ? getComputedStyle(document.activeElement).outlineStyle
          : null,
      );
    }
    assert.equal(focused, "solid");
    assert.equal(await tab.evaluate(() => window.innerWidth), 1280);
  } finally {
    await browser.close();
  }
});
