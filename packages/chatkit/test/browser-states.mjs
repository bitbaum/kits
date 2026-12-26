// Every waiting and failure state of a chat, looked at in a real browser at a
// phone's width, light and dark (demo/states.html).
//
//   pnpm run demo && node test/browser-states.mjs
//
// What it guards: the states exist, each says something, the waiting line
// changes after a while, nothing scrolls sideways, no word is cut in two, and
// Try again is a thumb's size and absent where trying again cannot help.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { BROKEN_WORDS_SOURCE } from "../dist/audit.js";
import { DEFAULT_TURN_FAILURE_LABELS, DEFAULT_WAITING_LABELS } from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(path);
    res
      .writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/demo/states.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const STATES = [
  "waiting",
  "waiting-slow",
  "status",
  "steps",
  "streaming",
  "crowded",
  "crowded-seconds",
  "crowded-minutes",
  "failed",
  "gone",
];
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
try {
  for (const [name, width, dark] of [
    ["phone", 390, false],
    ["phone-dark", 390, true],
    ["narrow", 320, false],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    if (dark) await page.evaluate(() => document.documentElement.classList.add("dark"));
    const text = (id) => page.locator(`[data-state="${id}"]`).innerText();

    for (const id of STATES)
      check((await page.locator(`[data-state="${id}"]`).count()) === 1, `${name}: ${id} is drawn`);

    check(
      (await text("waiting")).includes(DEFAULT_WAITING_LABELS.working),
      `${name}: a new turn says it is working`,
    );
    await page.locator('[data-state="waiting-slow"] [data-ck-waiting="slow"]').waitFor();
    check(
      (await text("waiting-slow")).includes(DEFAULT_WAITING_LABELS.stillWorking),
      `${name}: a quiet turn says it is still working`,
    );
    check(
      (await page.locator('[data-state="waiting"] [data-ck-waiting="new"]').count()) === 1,
      `${name}: a turn that just began does not say so yet`,
    );
    check(
      (await text("status")).includes("Reading the catalogue"),
      `${name}: what the app knows wins`,
    );
    check((await text("crowded-seconds")).includes("40 seconds"), `${name}: seconds are said`);
    check((await text("crowded-minutes")).includes("12 minutes"), `${name}: minutes are said`);
    check(
      (await text("crowded")).includes(DEFAULT_TURN_FAILURE_LABELS.crowded),
      `${name}: crowded without a time still says to come back`,
    );
    check((await text("gone")).includes(DEFAULT_TURN_FAILURE_LABELS.gone), `${name}: gone is said`);

    // Red means "this broke". A wait is a notice.
    const tone = (id) =>
      page
        .locator(`[data-state="${id}"] .ck-failed`)
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    check(
      (await tone("crowded")) !== (await tone("failed")),
      `${name}: crowded is not drawn as an error`,
    );
    const retry = (id) =>
      page.locator(`[data-state="${id}"]`).getByRole("button", { name: "Try again" });
    for (const id of ["crowded", "crowded-seconds", "failed"])
      check((await retry(id).count()) === 1, `${name}: ${id} offers Try again`);
    check((await retry("gone").count()) === 0, `${name}: gone offers no Try again`);
    const small = await page.locator("[data-state] button:visible").evaluateAll(
      (els) =>
        els.filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width < 44 || r.height < 44;
        }).length,
    );
    check(small === 0, `${name}: every button is a thumb's size`);

    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    check(!wide, `${name}: nothing scrolls sideways`);
    const broken = await page.evaluate(`(${BROKEN_WORDS_SOURCE})(document.body)`);
    check(
      broken.length === 0,
      `${name}: no word is cut in two${broken.length ? ` (${JSON.stringify(broken).slice(0, 200)})` : ""}`,
    );
    check(errors.length === 0, `${name}: no page error${errors.length ? ` (${errors[0]})` : ""}`);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/states-${name}.png`, fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
