// A passwordless product (`passwords: false`): a passkey, a sign-in link and
// the OIDC buttons are the ways in, the forms ask for no password, and the
// server refuses one. And for every product: a session keeps no user agent.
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
import { AccountPanel, SignInForm, SignUpForm } from "../dist/auth/react.js";
import { DEFAULT_AUTH_LABELS } from "../dist/auth/labels.js";
import {
  authLabelsFor,
  AUTH_LABEL_LOCALES,
} from "../dist/auth/translations.js";

const SECRET = "synthetic-passwordless-fixture-secret-longer-than-32";
const L = DEFAULT_AUTH_LABELS;

test("signInMethods: passwords off means no password and no recovery", () => {
  const off = signInMethods({ NODE_ENV: "production" }, true, {
    passwords: false,
    emailConfirmation: "before-sign-in",
  });
  assert.equal(off.password, false);
  assert.equal(off.passwordReset, false);
  assert.equal(off.verifyEmail, false, "a link proves the address itself");
  assert.equal(off.passkey, true);
  assert.equal(off.magicLink, true);
  const on = signInMethods({ NODE_ENV: "production" }, true);
  assert.equal(on.password, true);
  assert.equal(on.passwordReset, true);
});

test("every language has the passwordless link button", () => {
  for (const locale of AUTH_LABEL_LOCALES) {
    const words = authLabelsFor(locale).sendLink;
    assert.ok(words && words.length > 0, locale);
  }
});

const client = {
  signIn: {},
  signUp: {},
  passkey: { listUserPasskeys: async () => ({ data: [] }) },
  requestPasswordReset: async () => ({}),
  resetPassword: async () => ({}),
};
const passwordless = signInMethods({ NODE_ENV: "production" }, true, {
  passwords: false,
});
const visible = (html) =>
  html.replace(/<[^<>]*>/g, " ").replace(/\u00a0|&nbsp;/g, " ");
const buttonClass = (html, label) => {
  for (const [, cls, inner] of html.matchAll(
    /<button[^>]*class="([^"]*)"[^>]*>(.*?)<\/button>/g,
  )) {
    if (visible(inner).trim() === label) return cls;
  }
  assert.fail(`no button reads "${label}"`);
};

test("the sign-in form asks for no password; the passkey leads", () => {
  const html = renderToStaticMarkup(
    createElement(SignInForm, {
      client,
      methods: passwordless,
      next: "/me",
      signInPath: "/sign-in",
      signUpLink: createElement("a", { href: "/sign-up" }, "Create"),
    }),
  );
  assert.doesNotMatch(html, /type="password"/);
  assert.doesNotMatch(visible(html), new RegExp(L.recovery.forgot));
  assert.doesNotMatch(html, /href="\/sign-up"/, "the link creates the account");
  assert.equal(buttonClass(html, L.withPasskey), "acct-auth-button");
  assert.equal(buttonClass(html, L.sendLink), "acct-auth-button-quiet");
  assert.ok(
    html.indexOf(L.withPasskey) < html.indexOf('type="email"'),
    "the passkey comes before the email field",
  );
});

test("with a password the form is as before", () => {
  const html = renderToStaticMarkup(
    createElement(SignInForm, {
      client,
      methods: signInMethods({ NODE_ENV: "production" }, true),
      next: "/me",
      signInPath: "/sign-in",
      signUpLink: createElement("a", { href: "/sign-up" }, "Create"),
    }),
  );
  assert.match(html, /type="password"/);
  assert.match(html, /href="\/sign-up"/);
  assert.equal(buttonClass(html, L.withPasskey), "acct-auth-button-quiet");
});

test("the sign-up form sends a link instead of asking for a password", () => {
  const html = renderToStaticMarkup(
    createElement(SignUpForm, {
      client,
      methods: passwordless,
      next: "/me",
      signUpPath: "/sign-up",
      signInLink: null,
    }),
  );
  assert.doesNotMatch(html, /type="password"/);
  assert.equal(buttonClass(html, L.sendLink), "acct-auth-button");
});

test("the account panel asks for a password only from an account that has one", () => {
  const panel = (linked) =>
    renderToStaticMarkup(
      createElement(AccountPanel, {
        client,
        methods: passwordless,
        user: {
          name: "",
          email: "a@example.test",
          emailVerified: true,
          role: "customer",
          twoFactorEnabled: false,
        },
        linked,
        accountPath: "/me",
        homePath: "/",
      }),
    );
  assert.doesNotMatch(panel([]), /acct-current-password/);
  assert.match(panel(["credential"]), /acct-current-password/);
});

async function harness(options = {}) {
  const pg = new PGlite();
  const db = drizzle(pg, { schema: schema.authSchema });
  await (await pushSchema(schema.authSchema, db)).apply();
  const site = {
    url: "https://passwordless.example.test",
    title: "Passwordless fixture",
    slug: "passwordless",
  };
  const sent = [];
  const auth = createAuthInstance({
    site,
    database: db,
    env: { NODE_ENV: "test", BETTER_AUTH_SECRET: SECRET },
    mail: {
      configured: true,
      send: async (kind, to, url) => void sent.push({ kind, to, url }),
    },
    ...options,
  });
  const call = (path, body) =>
    auth.handler(
      new Request(new URL(path, site.url), {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: site.url,
          "content-type": "application/json",
          "user-agent": "Synthetic/1.0 (fixture browser)",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
  return { pg, sent, call };
}

test("the server refuses a password when passwords are off, and a link still creates the account", async () => {
  const h = await harness({ passwords: false });
  try {
    const signUp = await h.call("/api/auth/sign-up/email", {
      email: "nopw@example.test",
      password: "a synthetic passphrase",
      name: "",
    });
    assert.notEqual(signUp.status, 200);
    const users = await h.pg.query("SELECT count(*)::int AS n FROM users");
    assert.equal(users.rows[0].n, 0);

    const link = await h.call("/api/auth/sign-in/magic-link", {
      email: "nopw@example.test",
      callbackURL: "/me",
    });
    assert.equal(link.status, 200);
    assert.equal(h.sent.at(-1).kind, "magicLink");
    assert.equal((await h.call(h.sent.at(-1).url)).status, 302);
    const after = await h.pg.query("SELECT count(*)::int AS n FROM users");
    assert.equal(after.rows[0].n, 1);
  } finally {
    await h.pg.close();
  }
});

test("a session keeps no user agent and no IP address", async () => {
  const h = await harness();
  try {
    const r = await h.call("/api/auth/sign-up/email", {
      email: "ua@example.test",
      password: "a synthetic passphrase",
      name: "",
    });
    assert.equal(r.status, 200);
    const rows = await h.pg.query(
      "SELECT user_agent, ip_address FROM sessions",
    );
    assert.ok(rows.rows.length > 0);
    for (const row of rows.rows) {
      assert.equal(row.user_agent, null);
      assert.equal(row.ip_address, null);
    }
  } finally {
    await h.pg.close();
  }
});
