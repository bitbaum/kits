import assert from "node:assert/strict";
import { createServer } from "node:http";
import { build } from "esbuild";
import { chromium } from "playwright";

const bundle = await build({
  entryPoints: ["test/provider-email-fixture.tsx"],
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const server = createServer((request, response) => {
  if (request.url === "/fixture.js")
    return response
      .writeHead(200, { "content-type": "text/javascript" })
      .end(bundle.outputFiles[0].text);
  response
    .writeHead(200, { "content-type": "text/html" })
    .end(
      '<!doctype html><div id="root"></div><script src="/fixture.js"></script>',
    );
}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {},
);
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByLabel("Add an email address").fill("learner@example.test");
  await page.getByRole("button", { name: "Send confirmation" }).click();
  await page
    .getByRole("status")
    .getByText(/confirmation link is on its way/)
    .waitFor();
  assert.deepEqual(await page.evaluate(() => window.testCalls[0]), {
    method: "changeEmail",
    input: { newEmail: "learner@example.test", callbackURL: "/ru/account" },
  });
  await page.evaluate(() => window.showVerifiedAddress());
  await page.getByRole("button", { name: "Add a password by email" }).click();
  await page
    .getByRole("status")
    .getByText(/password link is on its way/)
    .waitFor();
  assert.deepEqual(await page.evaluate(() => window.testCalls[1]), {
    method: "requestPasswordReset",
    input: { email: "learner@example.test", redirectTo: "/ru/sign-in" },
  });
  await page.reload();
  await page.evaluate(() => window.failNextChange());
  await page.getByLabel("Add an email address").fill("learner@example.test");
  await page.getByRole("button", { name: "Send confirmation" }).click();
  await page.getByRole("alert").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Send confirmation" }).isEnabled(),
    true,
  );
  assert.equal(await page.getByRole("status").count(), 0);
  console.log(
    "Provider-first email and password controls work in a browser and report connection failures.",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
