// The account screens are complete before every provider is connected, and a
// change that needs a younger session can be made (0.41.0). Until then "Add a
// passkey" answered "That did not work" to everybody signed in for more than
// 15 minutes, and trying again could never work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pushSchema } from "drizzle-kit/api";
import { createAuthInstance } from "../dist/auth/server.js";
import * as schema from "../dist/auth/schema.js";
import { signInMethods } from "../dist/auth/methods.js";
import { needsFreshSession } from "../dist/auth/confirm.js";
import { deviceName } from "../dist/auth/device.js";
import { acceptablePicture, PICTURE_MAX_CHARS } from "../dist/auth/picture.js";
import { unconnectedProviders } from "../dist/auth/providers.js";
import { AccountPanel, SignInForm, SignUpForm } from "../dist/auth/react.js";

const env = { NODE_ENV: "production" };
const methods = signInMethods(env, true, { passwords: false });
const client = {
  signIn: {},
  signUp: {},
  passkey: { listUserPasskeys: async () => ({ data: [] }) },
};
const names = (m) => unconnectedProviders(m).map((p) => p.name);

test("a provider waits behind the arrow until the shared sign-in publishes it", () => {
  assert.deepEqual(names(methods), ["Google", "Apple", "GitHub", "Meta", "X"]);
  assert.deepEqual(
    names({
      ...methods,
      signin: true,
      signinProviders: ["Google", "GitHub", "Facebook"],
    }),
    ["Apple", "X"],
  );
  assert.deepEqual(names({ ...methods, github: true }), [
    "Google",
    "Apple",
    "Meta",
    "X",
  ]);
});

test("the waiting providers are behind the arrow on both screens, and none can be pressed", () => {
  const form = (extra, Form = SignInForm) =>
    renderToStaticMarkup(
      createElement(Form, {
        client,
        methods,
        next: "/me",
        signInPath: "/sign-in",
        signUpLink: null,
        signUpPath: "/sign-up",
        signInLink: null,
        ...extra,
      }),
    );
  for (const Form of [SignInForm, SignUpForm]) {
    assert.doesNotMatch(form({ moreWays: false }, Form), /Apple/);
    const html = form({}, Form);
    // Not on the screen until the arrow is opened: a way that is not set up
    // is never a button beside the ones that work.
    assert.doesNotMatch(html, /<details[^>]*acct-auth-more"[^>]* open/);
    const rows = [
      ...html.matchAll(/<button[^>]*acct-auth-provider"[^>]*>/g),
    ].map((m) => m[0]);
    assert.equal(rows.length, 5);
    for (const row of rows) assert.match(row, /disabled/);
    assert.match(html, /<details class="acct-auth-more"><summary>/);
  }
});

test("somebody who signs in by a link sees that way in, not an empty list", () => {
  const html = renderToStaticMarkup(
    createElement(AccountPanel, {
      client,
      methods,
      user: {
        name: "",
        email: "a@example.test",
        emailVerified: true,
        role: "customer",
        twoFactorEnabled: false,
      },
      linked: [],
      accountPath: "/me",
      homePath: "/",
    }),
  );
  assert.match(html, /acct-auth-rows.*a@example\.test/s);
});

test("a passkey is named after the device it was made on", () => {
  const linux =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
  const mac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15";
  assert.deepEqual(deviceName(linux), { browser: "Chrome", system: "Linux" });
  assert.deepEqual(deviceName(mac), { browser: "Safari", system: "Mac" });
  assert.deepEqual(deviceName(mac, 5), { browser: "Safari", system: "iPad" });
  assert.deepEqual(deviceName(`${linux} Edg/159.0`), {
    browser: "Edge",
    system: "Linux",
  });
  assert.equal(deviceName("curl/8"), null);
});

test("only a small picture or an ordinary address is kept as a picture", () => {
  const small = `data:image/webp;base64,${"A".repeat(400)}`;
  for (const yes of [null, "", small, "https://example.test/a.png", "/me.png"])
    assert.ok(acceptablePicture(yes), String(yes).slice(0, 40));
  for (const no of [
    `data:image/webp;base64,${"A".repeat(PICTURE_MAX_CHARS)}`,
    "data:image/svg+xml;base64,AAAA",
    "data:text/html,<b>",
    "javascript:alert(1)",
    "//example.test/a.png",
    7,
  ])
    assert.ok(!acceptablePicture(no), String(no).slice(0, 40));
});

test("a session older than 15 minutes is asked to confirm, and a big picture is refused", async () => {
  const pg = new PGlite();
  const db = drizzle(pg, { schema: schema.authSchema });
  await (await pushSchema(schema.authSchema, db)).apply();
  const site = {
    url: "https://account.example.test",
    title: "Fixture",
    slug: "account",
  };
  const sent = [];
  const auth = createAuthInstance({
    site,
    database: db,
    passwords: false,
    env: {
      NODE_ENV: "test",
      BETTER_AUTH_SECRET: "synthetic-complete-fixture-secret-longer-than-32",
    },
    mail: { configured: true, send: async (k, to, url) => void sent.push(url) },
  });
  let cookie = "";
  const call = (path, body) =>
    auth.handler(
      new Request(new URL(path, site.url), {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: site.url,
          "content-type": "application/json",
          cookie,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
  await call("/api/auth/sign-in/magic-link", {
    email: "a@example.test",
    callbackURL: "/me",
  });
  const opened = await call(sent[0]);
  cookie = opened.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  const ask = () => call("/api/auth/passkey/generate-register-options");
  assert.equal((await ask()).status, 200, "just signed in");
  await pg.query(
    `update sessions set created_at = now() - interval '20 minutes'`,
  );
  const refused = await ask();
  assert.equal(refused.status, 403);
  const error = await refused.json();
  // The code the panel listens for: if better-auth renames it, this says so.
  assert.ok(needsFreshSession(error), JSON.stringify(error));

  const picture = (image) => call("/api/auth/update-user", { image });
  const small = `data:image/webp;base64,${"A".repeat(400)}`;
  assert.equal((await picture(small)).status, 200);
  assert.equal(
    (await picture(`data:image/webp;base64,${"A".repeat(90_000)}`)).status,
    400,
  );
  const kept = await pg.query(`select image from users`);
  assert.equal(kept.rows[0].image, small);
});

test("a provider-first account is offered a verified email and then a password link", () => {
  const offered = signInMethods({ NODE_ENV: "production" }, true);
  const withEmail = {
    ...client,
    changeEmail: async () => ({}),
    requestPasswordReset: async () => ({}),
  };
  const panel = (user, linked, accountClient = withEmail) =>
    renderToStaticMarkup(
      createElement(AccountPanel, {
        client: accountClient,
        methods: offered,
        user: {
          name: "",
          emailVerified: false,
          role: "customer",
          twoFactorEnabled: false,
          ...user,
        },
        linked,
        accountPath: "/account",
        homePath: "/",
      }),
    );
  const providerOnly = panel({ email: null }, ["orangecat"]);
  assert.match(providerOnly, /Add an email address/);
  assert.match(providerOnly, /Send confirmation/);
  assert.doesNotMatch(providerOnly, /Add a password by email/);
  const emailAdded = panel({ email: "owner@example.test" }, ["orangecat"]);
  assert.match(emailAdded, /Add a password by email/);
  const passwordAlreadySet = panel({ email: "owner@example.test" }, [
    "credential",
  ]);
  assert.doesNotMatch(passwordAlreadySet, /Add a password by email/);
  assert.doesNotMatch(
    panel({ email: null }, ["orangecat"], client),
    /Add an email address/,
  );
  const noMail = renderToStaticMarkup(
    createElement(AccountPanel, {
      client: withEmail,
      methods: signInMethods({ NODE_ENV: "development" }, false),
      user: {
        name: "",
        email: null,
        emailVerified: false,
        role: "customer",
        twoFactorEnabled: false,
      },
      linked: ["orangecat"],
      accountPath: "/account",
      homePath: "/",
    }),
  );
  assert.doesNotMatch(
    noMail,
    /Add an email address/,
    "development magic links do not imply change-email mail is configured",
  );
});
