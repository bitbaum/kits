import test from "node:test";
import assert from "node:assert/strict";
import { arrivalLimiter, rateLimitAuthRequest } from "../dist/auth/limits.js";

const post = (path, ip, email) =>
  new Request(`https://app.test/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ email }),
  });
async function passes(path, ip, n, arrivals, email = (i) => `p${i}@home.test`) {
  let ok = 0;
  for (let i = 0; i < n; i++)
    if (!(await rateLimitAuthRequest(post(path, ip, email(i)), arrivals))) ok++;
  return ok;
}

test("without the option the sixth sign-up in an hour from one address is refused", async () => {
  assert.equal(await passes("/sign-up/email", "10.0.0.1", 12, null), 5);
});

test("with it a team of fifteen signs up on one Wi-Fi, and only that is wider", async () => {
  const arrivals = arrivalLimiter(40);
  assert.equal(await passes("/sign-up/email", "10.0.0.2", 15, arrivals), 15);
  assert.equal(
    await passes(
      "/sign-up/email",
      "10.0.0.2",
      60,
      arrivals,
      (i) => `q${i}@home.test`,
    ),
    25,
    "40 in all",
  );
  assert.equal(
    await passes("/sign-in/email", "10.0.0.2", 15, arrivals),
    10,
    "guessing passwords is not wider",
  );
  assert.equal(
    await passes(
      "/request-password-reset",
      "10.0.0.2",
      9,
      arrivals,
      (i) => `r${i}@home.test`,
    ),
    5,
  );
});

test("one inbox still gets at most three mails an hour", async () => {
  assert.equal(
    await passes(
      "/sign-up/email",
      "10.0.0.3",
      9,
      arrivalLimiter(40),
      () => "one@inbox.test",
    ),
    3,
  );
});

test("a number that is no team is refused when the product starts", () => {
  for (const n of [0, 101, 2.5, NaN]) assert.throws(() => arrivalLimiter(n));
});
