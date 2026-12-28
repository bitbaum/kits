// Several voices answer one message, in a real browser, at a phone's width
// and a desktop's: a group of bots, where each answer is its own message.
//
//   pnpm run demo && node test/browser-group.mjs
//
// Drives demo/group.html (three fake voices, the device store, `single`):
// every voice's answer stands under its own name and survives a reload; one
// conversation has no chat list and no New chat; a voice that fails says so
// in its own name and Retry asks only for what is missing; a turn nobody
// answered is a failed turn; and one returned string still is one answer.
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
const base = `http://localhost:${server.address().port}/demo/group.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};

/** Every answer in the thread: who said it, what, and whether it failed. */
const answers = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".ck-turn-answer")].map((turn) => ({
      who: turn.querySelector(".ck-speaker")?.textContent?.trim() ?? null,
      text: (turn.querySelector(".ck-failed") ?? turn.querySelector(".ck-md") ?? turn).textContent
        .trim()
        .slice(0, 60),
      failed: turn.classList.contains("ck-turn-failed"),
    })),
  );
const idle = (page) =>
  page.waitForFunction(
    () => !document.querySelector(".ck-app [aria-label='Stop generating']"),
    null,
    {
      timeout: 8000,
    },
  );
/** Send, then wait for the line that ends the turn: never a guessed pause. */
async function say(page, text, last) {
  await page.locator(".ck-app textarea").fill(text);
  await page.keyboard.press("Enter");
  await page.locator(".ck-turn-answer").filter({ hasText: last }).last().waitFor({ timeout: 8000 });
  await idle(page);
}
const turns = (page) => page.evaluate(() => window.__groupTurns);

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
try {
  for (const [name, width, height] of [
    ["phone", 390, 844],
    ["wide", 1440, 900],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(base);
    await page.locator(".ck-app textarea").waitFor({ timeout: 5000 });

    // One conversation: nothing in the header leads to another.
    check(
      (await page.getByRole("button", { name: "New chat" }).count()) === 0 &&
        (await page.getByRole("button", { name: "Open your chats" }).count()) === 0 &&
        (await page.locator(".ck-app-rail, .ck-app-drawer").count()) === 0,
      `${name}: one conversation has no chat list and no New chat`,
    );
    check(
      (await page.getByRole("button", { name: "More for this chat" }).count()) === 0,
      `${name}: and no menu to rename, delete or go temporary`,
    );

    await say(page, "hello group", "Cy says: hello group");
    let got = await answers(page);
    check(
      got.length === 3 &&
        got.map((a) => a.who).join() === "Ada,Ben,Cy" &&
        got.every((a, i) => a.text === `${["Ada", "Ben", "Cy"][i]} says: hello group`),
      `${name}: each of three voices answers as its own message, under its name`,
    );
    check(
      (await page.getByText("half").count()) === 0,
      `${name}: nothing of a voice's half-written line is left behind`,
    );

    await page.reload();
    await page.getByText("Cy says: hello group").waitFor({ timeout: 5000 });
    got = await answers(page);
    check(
      got.length === 3 && got.map((a) => a.who).join() === "Ada,Ben,Cy",
      `${name}: all three, with their names, are there after a reload`,
    );

    await say(page, "second", "Cy says: second");
    let seen = await turns(page);
    check(
      seen.at(-1).history === 4 && seen.at(-1).retry === false && seen.at(-1).answered.length === 0,
      `${name}: the next turn is told everything said before, every voice included`,
    );

    await say(page, "ben fails", "Ben could not answer.");
    got = await answers(page);
    const tail = got.slice(-2);
    check(
      tail[0].who === "Ada" &&
        !tail[0].failed &&
        tail[1].who === "Ben" &&
        tail[1].failed &&
        tail[1].text === "Ben could not answer.",
      `${name}: a voice that fails says so in its own name, after the one that answered`,
    );
    const retry = page.getByRole("button", { name: "Try again" });
    check((await retry.count()) === 1, `${name}: Retry is offered once`);
    const before = got.length;
    await retry.click();
    await page.getByText("Cy says: ben fails").waitFor({ timeout: 5000 });
    await idle(page);
    got = await answers(page);
    seen = await turns(page);
    check(
      seen.at(-1).retry === true && seen.at(-1).answered.join() === "Ada",
      `${name}: the retry is told which voice had already answered`,
    );
    check(
      got.length === before + 1 &&
        got
          .slice(-3)
          .map((a) => `${a.who}${a.failed ? "!" : ""}`)
          .join() === "Ada,Ben,Cy" &&
        got.filter((a) => a.text === "Ada says: ben fails").length === 1,
      `${name}: the failed line is gone, the missing voices answered, nobody answered twice`,
    );

    // The only voice asked has answered, then the round hangs and is stopped.
    await page.locator(".ck-app textarea").fill("only ada");
    await page.keyboard.press("Enter");
    await page.getByText("Ada says: only ada").waitFor({ timeout: 8000 });
    await page.getByRole("button", { name: "Stop generating" }).click();
    await page.getByText("Stopped. Send it again to retry.").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Try again" }).last().click();
    await page.waitForFunction(() => window.__groupTurns.at(-1).retry === true);
    await idle(page);
    await page.waitForTimeout(200);
    got = await answers(page);
    seen = await turns(page);
    check(
      seen.at(-1).answered.join() === "Ada" &&
        got.at(-1).text === "Ada says: only ada" &&
        !got.at(-1).failed &&
        got.filter((a) => a.text === "Ada says: only ada").length === 1,
      `${name}: a retry that finds everyone already answered adds nothing and fails nothing`,
    );

    await say(page, "nobody", "That did not go through.");
    got = await answers(page);
    check(
      got.at(-1).failed && got.at(-1).text === "That did not go through.",
      `${name}: a turn nobody answered is a failed turn, never silence`,
    );
    await page.reload();
    await page.getByText("Cy says: ben fails").waitFor({ timeout: 5000 });
    got = await answers(page);
    check(
      got.filter((a) => a.failed).length === 0 && got.filter((a) => a.who === "Ben").length === 3,
      `${name}: after a reload the failed lines are gone and every real answer is kept`,
    );

    await say(page, "plain", "One voice: plain");
    got = await answers(page);
    check(
      got.at(-1).text === "One voice: plain" && !got.at(-1).failed,
      `${name}: one returned string still is one answer`,
    );

    const box = await page.locator(".ck-app textarea").boundingBox();
    check(
      box.width > Math.min(width, 760) * 0.6,
      `${name}: the box to write in has the width of the chat`,
    );
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    check(!sideways, `${name}: nothing scrolls sideways`);
    check(errors.length === 0, `${name}: no page errors${errors.length ? `: ${errors[0]}` : ""}`);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/group-${name}.png` });
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
