import assert from "node:assert/strict";
import { test } from "node:test";
import { authAttempt, authEvent } from "../dist/auth/events.js";

const request = (method, path) =>
  new Request(`https://demo.example/api/auth${path}`, { method });

test("records registration requests and credential failures without request data", () => {
  assert.deepEqual(
    authEvent(
      authAttempt(request("POST", "/sign-up/email")),
      new Response(null, { status: 200 }),
    ),
    {
      action: "registration",
      method: "password",
      status: 200,
      outcome: "accepted",
    },
  );
  assert.deepEqual(
    authEvent(
      authAttempt(request("POST", "/sign-in/email")),
      Response.json({ message: "private@example.test" }, { status: 401 }),
    ),
    {
      action: "sign_in",
      method: "password",
      status: 401,
      outcome: "rejected",
    },
  );
  assert.equal(
    authEvent(
      authAttempt(request("POST", "/sign-up/email")),
      new Response(null, { status: 429 }),
    ).outcome,
    "rate_limited",
  );
  assert.equal(authAttempt(request("GET", "/get-session")), undefined);
});

test("categorizes OAuth error redirects without retaining callback parameters", () => {
  const attempt = authAttempt(request("GET", "/callback/bitbaum-signin"));
  const response = new Response(null, {
    status: 302,
    headers: { location: "/sign-in?error=account_not_linked&state=private" },
  });
  assert.deepEqual(authEvent(attempt, response), {
    action: "sign_in",
    method: "google",
    status: 302,
    outcome: "rejected",
  });
  assert.deepEqual(authAttempt(request("GET", "/oauth2/callback/orangecat")), {
    action: "sign_in",
    method: "orangecat",
  });
});
