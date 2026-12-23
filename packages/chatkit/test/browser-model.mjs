// Choosing a model, checked in a real browser: the companies are in sight, a
// key is checked by itself, the list can be searched and used from a keyboard,
// a key is never sent to another company, and the model can be changed later
// without the key.
//
//   pnpm run demo && node test/browser-model.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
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
const base = `http://localhost:${server.address().port}/demo/model.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
try {
  for (const [name, width, dark] of [
    ["phone", 390, false],
    ["narrow", 320, true],
    ["desktop", 1280, false],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    if (dark) await page.evaluate(() => document.documentElement.classList.add("dark"));
    const asked = async () => JSON.parse(await page.locator("#asked").textContent());
    const saves = async () => JSON.parse(await page.locator("#saves").textContent());

    check((await page.locator("select").count()) === 0, `${name}: no drop-down`);
    const small = await page
      .locator(".ck-model-vendor")
      .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
    check(small === 0, `${name}: every company is a thumb's size`);
    await page.getByRole("radio", { name: "Anthropic", exact: true }).click();
    check(
      await page.getByRole("link", { name: /Get a key from Anthropic/ }).isVisible(),
      `${name}: the way to a key names the company`,
    );
    await page.locator("#ck-model-key").fill("wrong-key-123");
    await page.getByRole("alert").waitFor();
    check(
      (await page.getByRole("alert").textContent()).includes("invalid key"),
      `${name}: a refusal is said in the company's words`,
    );
    await page.locator("#ck-model-key").fill("good-key-12345");
    await page.locator("[data-model-list]").waitFor();
    check(
      await page.locator('input[value="lab/strong-1"]').isChecked(),
      `${name}: the strongest is chosen to begin with`,
    );
    const first = await page.locator(".ck-model-row").first().textContent();
    check(
      first.includes("Strong 1") && first.includes("$2 in") && first.includes("1M context"),
      `${name}: what the product knows stands beside the model`,
    );
    await page.getByRole("searchbox").fill("model-17");
    check((await page.locator(".ck-model-row").count()) === 1, `${name}: the search finds one`);
    await page.getByRole("searchbox").fill("nothing like it");
    check(
      await page.getByText("No model with that name.").isVisible(),
      `${name}: an empty search says so`,
    );
    await page.getByRole("searchbox").fill("model-1");
    await page.locator(".ck-model-row input").first().click();
    await page.keyboard.press("ArrowDown");
    check(
      await page.locator('input[value="lab/model-10"]').isChecked(),
      `${name}: the arrow keys move the choice`,
    );
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    check(!wide, `${name}: nothing scrolls sideways`);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/model-${name}.png` });
    await page.getByRole("button", { name: "Use this model" }).click();
    check(
      JSON.stringify(await saves()) ===
        JSON.stringify([{ vendor: "anthropic", key: "good-key-12345", model: "lab/model-10" }]),
      `${name}: the choice is saved with its key`,
    );

    await page.getByRole("radio", { name: "Groq", exact: true }).click();
    await page.waitForTimeout(900);
    check(
      !(await asked()).some((a) => a.startsWith("groq:good-")),
      `${name}: a key one company accepted is not sent to another`,
    );
    check((await page.locator("#ck-model-key").inputValue()) === "", `${name}: the field is empty`);
    // Back at the company whose key the product keeps: the list comes without a key.
    await page.getByRole("radio", { name: "Anthropic", exact: true }).click();
    await page.locator("[data-model-list]").waitFor();
    await page.locator('input[value="lab/model-2"]').click();
    await page.getByRole("button", { name: "Use this model" }).click();
    const last = (await saves()).at(-1);
    check(
      last.model === "lab/model-2" && last.key === "" && last.vendor === "anthropic",
      `${name}: the model changes without pasting the key again`,
    );
    check(errors.length === 0, `${name}: no errors on the page ${errors.join("; ")}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
process.exit(failures ? 1 : 0);
