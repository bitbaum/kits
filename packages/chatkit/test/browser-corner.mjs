// The assistant's corner in a real browser (demo/corner.html), on a phone and
// a wide screen: where the button is, what opens, and that the chat is kept.
//
//   pnpm run demo && node test/browser-corner.mjs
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
const base = `http://localhost:${server.address().port}/demo/corner.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
try {
  for (const [name, width, height] of [
    ["phone", 390, 844],
    ["wide", 1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    await page.goto(base);
    const button = page.locator(".ck-corner-button");
    const box = await button.boundingBox();
    check(
      width - (box.x + box.width) <= 24 && height - (box.y + box.height) <= 24,
      `${name}: the button is in the bottom right corner`,
    );
    check(box.width >= 44 && box.height >= 44, `${name}: it is a thumb's size`);
    check(
      (await page.locator(".ck-corner-label").isVisible()) === (name === "wide"),
      `${name}: it says its name where there is room`,
    );
    await button.click();
    const panel = await page.locator(".ck-corner").boundingBox();
    check(
      name === "phone"
        ? panel.width === width && panel.height === height
        : panel.width < 500 && width - (panel.x + panel.width) <= 24,
      `${name}: the chat is ${name === "phone" ? "the whole screen" : "a panel beside the page"}`,
    );
    const reached = await page.evaluate(() => {
      const r = document.getElementById("host").getBoundingClientRect();
      return document.elementFromPoint(r.left + 5, r.top + 5)?.id === "host";
    });
    check(
      reached === (name === "wide"),
      `${name}: the page ${name === "wide" ? "stays usable" : "is covered"}`,
    );
    await page.locator(".ck-corner textarea").fill("hello");
    await page.keyboard.press("Enter");
    await page.getByText("You said: hello").waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".ck-corner")?.open);
    check(await button.isVisible(), `${name}: Escape closes it and the button is back`);
    await button.click();
    check(await page.getByText("You said: hello").isVisible(), `${name}: the chat is still there`);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/corner-${name}.png` });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
