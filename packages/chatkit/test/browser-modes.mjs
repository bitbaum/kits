// A composer that asks how it should answer (`modes`), under a finger
// (demo/modes.html, a phone with a touch screen).
//
//   pnpm run demo && node test/browser-modes.mjs
//
// What it guards: each mode is a thumb's size (44px), two modes are far enough
// apart that a thumb lands on one, a row that wraps stays on the page, and a
// tap chooses. Under a mouse they stay the small pills they were. They were
// 32px high on heidi's phone while every other control of the box was 44px:
// no demo page had modes, so the check in test/browser.mjs never saw them.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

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
const base = `http://localhost:${server.address().port}/demo/modes.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};
/** Every mode of one composer: its box, and whether it is the chosen one. */
const modes = (page, id) =>
  page.locator(`#${id} .ck-mode`).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        pressed: el.getAttribute("aria-pressed") === "true",
      };
    }),
  );
/** The least room between two boxes that do not overlap, across or down. */
const apart = (boxes) => {
  let least = Infinity;
  for (const a of boxes)
    for (const b of boxes) {
      if (a === b) continue;
      const across = Math.max(b.left - a.right, a.left - b.right);
      const down = Math.max(b.top - a.bottom, a.top - b.bottom);
      least = Math.min(least, Math.max(across, down));
    }
  return least;
};

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
try {
  for (const [name, width] of [
    ["phone", 390],
    ["small phone", 320],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForSelector("#modes-many .ck-mode");
    check(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
      `${name}: the page is under a finger`,
    );
    for (const [id, count] of [
      ["modes-two", 2],
      ["modes-many", 5],
    ]) {
      const boxes = await modes(page, id);
      const small = boxes.filter((b) => b.width < 44 || b.height < 44);
      check(
        boxes.length === count && small.length === 0,
        `${name} ${id}: ${boxes.length} modes, each a thumb's size (${small.length} smaller, least ${Math.min(...boxes.map((b) => b.height))}px high)`,
      );
      check(
        apart(boxes) >= 8,
        `${name} ${id}: two modes are 8px apart or more (${apart(boxes)}px)`,
      );
      check(
        boxes.every((b) => b.left >= 0 && b.right <= width),
        `${name} ${id}: every mode is on the page`,
      );
    }
    const rows = new Set((await modes(page, "modes-many")).map((b) => Math.round(b.top)));
    check(rows.size > 1, `${name}: five modes wrap (${rows.size} rows)`);
    check(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      `${name}: nothing scrolls sideways`,
    );

    // A tap chooses, and only one is chosen.
    await page.locator("#modes-two .ck-mode", { hasText: "Talk" }).tap();
    const after = await modes(page, "modes-two");
    check(
      after.filter((b) => b.pressed).length === 1 && after[1].pressed,
      `${name}: a tap chooses the mode`,
    );
    check(errors.length === 0, `${name}: no page error${errors.length ? ` (${errors[0]})` : ""}`);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/modes-${width}.png`, fullPage: true });
    await page.close();
  }

  // Under a mouse nothing changed: the pills are as small as they were.
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desk.goto(base);
  await desk.waitForSelector("#modes-two .ck-mode");
  const pills = await modes(desk, "modes-two");
  check(
    pills.every((b) => b.height === 32),
    `desktop: a mode is 32px high under a mouse (${pills.map((b) => b.height).join(" / ")})`,
  );
  await desk.close();
} finally {
  await browser.close();
  server.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
