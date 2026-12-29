import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { collectRenderedText, findRenderedLanguageLeaks } from "../dist/rendered.js";

test("foreign markup is visible to the audit, and exemptions require a reason and the exact tag", () => {
  const fragments = [
    { lang: "fr-CH", text: "Quelques mots pour commencer le cours" },
    { lang: "de", text: "Fremder Inhalt" },
    { lang: "en", text: "Title", exception: "citation" },
    { lang: "en-US", text: "Wrong tag", exception: "citation" },
    { lang: "fr-CH", text: "Read this and open the menu", exception: "citation" },
  ];
  const findings = findRenderedLanguageLeaks(fragments, {
    locale: "fr",
    exceptions: { citation: { lang: "en", reason: "Original title of a source" } },
  });
  assert.deepEqual(
    findings.map(({ kind, text }) => [kind, text]),
    [
      ["foreign-lang", "Fremder Inhalt"],
      ["foreign-lang", "Wrong tag"],
      ["likely-english", "Read this and open the menu"],
    ],
  );
});

test("long identical fallback and Russian script leaks surface alongside explicit mismatches", () => {
  const text = "Hier findest du Hilfe für dein erstes Gespräch";
  const fragments = [
    { lang: "it", text },
    { lang: "it", text: "Chat" },
  ];
  assert.equal(
    findRenderedLanguageLeaks(fragments, {
      locale: "it",
      sources: [
        {
          locale: "de",
          fragments: [
            { lang: "de", text },
            { lang: "de", text: "Chat" },
          ],
        },
      ],
    })[0]?.kind,
    "same-as-source",
  );
  assert.equal(
    findRenderedLanguageLeaks([{ lang: "ru", text }], { locale: "ru" })[0]?.kind,
    "unexpected-script",
  );
  assert.deepEqual(
    findRenderedLanguageLeaks([{ lang: "de-CH", text }], {
      locale: "gsw",
      equivalents: ["de"],
    }),
    [],
  );
});

test("the browser collects visible content and labels, including foreign text in site chrome", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`<html lang="fr"><body>
      <header><input placeholder="Open this menu with another key"></header>
      <main><p lang="de">Weitere Hilfe</p><p hidden>Hidden text</p>
        <p style="display:none"><span>Also hidden</span></p>
        <details><summary>Menu</summary><p>Closed content</p></details>
        <p><span>Read this</span> and <b>try again</b>.</p></main>
      <footer><cite lang="en" data-langkit-exception="citation">Source</cite></footer></body></html>`);
    const fragments = await page.evaluate(collectRenderedText);
    assert.deepEqual(
      fragments.map((fragment) => fragment.text),
      [
        "Weitere Hilfe",
        "Menu",
        "Read this and try again .",
        "Source",
        "Open this menu with another key",
      ],
    );
    assert.equal(
      findRenderedLanguageLeaks(fragments, {
        locale: "fr",
        exceptions: { citation: { lang: "en", reason: "Source title" } },
      }).length,
      3,
    );
  } finally {
    await browser.close();
  }
});
