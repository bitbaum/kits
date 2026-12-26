// The account screens render every method a deployment offers, in the words
// the product passes, and nothing it does not offer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import {
  SignInForm,
  SignUpForm,
  AccountPanel,
  DEFAULT_AUTH_LABELS,
} from "../dist/auth/react.js";
import { authErrorText, fill } from "../dist/auth/index.js";

const client = new Proxy(
  {},
  {
    get: () =>
      new Proxy(() => Promise.resolve({}), {
        get: () => () => Promise.resolve({}),
      }),
  },
);
const all = {
  password: true,
  passkey: true,
  twoFactor: true,
  magicLink: true,
  verifyEmail: true,
  signin: true,
  orangecat: true,
};
const none = { ...all, magicLink: false, signin: false, orangecat: false };

// The words a person reads: a hyphenated word sits in its own nowrap span.
const text = (html) => html.replace(/<[^>]+>/g, "");

test("sign-in offers exactly the switched-on methods", () => {
  const full = text(
    renderToString(
      h(SignInForm, {
        client,
        methods: all,
        next: "/a",
        signInPath: "/s",
        signUpLink: "x",
      }),
    ),
  );
  for (const label of [
    DEFAULT_AUTH_LABELS.withSignin,
    DEFAULT_AUTH_LABELS.withOrangecat,
    DEFAULT_AUTH_LABELS.withPasskey,
    DEFAULT_AUTH_LABELS.withLink,
  ]) {
    assert.ok(full.includes(label), label);
  }
  const bare = renderToString(
    h(SignInForm, {
      client,
      methods: none,
      next: "/a",
      signInPath: "/s",
      signUpLink: "x",
    }),
  );
  for (const label of [
    DEFAULT_AUTH_LABELS.withSignin,
    DEFAULT_AUTH_LABELS.withOrangecat,
    DEFAULT_AUTH_LABELS.withLink,
  ]) {
    assert.ok(!bare.includes(label), label);
  }
  assert.ok(bare.includes('type="password"'));
});

test("OrangeCat comes before the shared sign-in, so neither reads as the other's heading", () => {
  const html = text(
    renderToString(
      h(SignInForm, {
        client,
        methods: all,
        next: "/a",
        signInPath: "/s",
        signUpLink: "x",
      }),
    ),
  );
  const orangecat = html.indexOf(DEFAULT_AUTH_LABELS.withOrangecat);
  const shared = html.indexOf(DEFAULT_AUTH_LABELS.withSignin);
  assert.ok(orangecat >= 0 && shared >= 0);
  assert.ok(orangecat < shared, "OrangeCat first");
});

test("the product's own words and classes are used", () => {
  const labels = {
    ...DEFAULT_AUTH_LABELS,
    signIn: "Anmelden",
    createAccount: "Konto erstellen",
  };
  const html = renderToString(
    h(SignUpForm, {
      client,
      methods: none,
      labels,
      classes: { button: "my-btn" },
      next: "/a",
      signUpPath: "/u",
      signInLink: "x",
    }),
  );
  assert.ok(html.includes("Konto erstellen"));
  assert.ok(html.includes('class="my-btn"'));
  assert.ok(html.includes('minLength="1"'));
  assert.ok(!html.includes("acct-password-hint"));
});

test("signing up asks for an email and one password, nothing else", () => {
  const signUp = (methods) =>
    renderToString(
      h(SignUpForm, {
        client,
        methods,
        next: "/a",
        signUpPath: "/u",
        signInLink: "x",
      }),
    );
  const bare = signUp(none);
  assert.equal((bare.match(/<input/g) ?? []).length, 2, "email + one password");
  assert.ok(!bare.includes(DEFAULT_AUTH_LABELS.displayName));
  assert.ok(
    !bare.includes(DEFAULT_AUTH_LABELS.orEmail),
    "no divider with nothing above it",
  );
  assert.ok(
    signUp(all).includes(DEFAULT_AUTH_LABELS.orEmail),
    "a divider under the providers",
  );
});

test("the account page names the methods a person has", () => {
  const html = renderToString(
    h(AccountPanel, {
      client,
      methods: all,
      user: {
        name: "Ada",
        email: null,
        emailVerified: false,
        role: "customer",
        twoFactorEnabled: false,
      },
      linked: ["credential"],
      accountPath: "/account",
      homePath: "/",
    }),
  );
  assert.ok(html.includes(DEFAULT_AUTH_LABELS.account.methodPassword));
  assert.ok(
    text(html).includes(
      fill(DEFAULT_AUTH_LABELS.account.link, { method: "OrangeCat" }),
    ),
    "a way to add is named by its provider alone",
  );
  assert.ok(html.includes(DEFAULT_AUTH_LABELS.account.noEmail));
});

// The buttons of the "Ways to sign in" section, as a person reads them.
const linkWords = (props) => {
  const html = renderToString(
    h(AccountPanel, {
      client,
      user: {
        name: "Ada",
        email: null,
        emailVerified: false,
        role: "customer",
        twoFactorEnabled: false,
      },
      accountPath: "/account",
      homePath: "/",
      moreWays: false,
      ...props,
    }),
  );
  const section = html.slice(
    html.indexOf('id="acct-methods"'),
    html.indexOf('id="acct-passkeys"'),
  );
  return {
    section,
    buttons: [...section.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map(
      (m) => ({ words: text(m[1]), mark: m[1].includes("<svg") }),
    ),
    rows: [...section.matchAll(/<li>(.*?)<\/li>/gs)].map((m) => ({
      words: text(m[1]),
      mark: m[1].includes("<svg"),
    })),
  };
};
const shared = {
  ...none,
  signin: true,
  signinProviders: ["Google", "GitHub"],
};

test("the account page has one button for each provider to connect", () => {
  const { buttons, section } = linkWords({
    methods: shared,
    linked: ["credential"],
  });
  assert.deepEqual(buttons, [
    { words: "Add Google", mark: true },
    { words: "Add GitHub", mark: true },
  ]);
  assert.ok(!/Google[^<]* or /.test(text(section)), "never two on a button");
});

test("a provider that is connected is a row, not a button", () => {
  const { buttons, rows } = linkWords({
    methods: shared,
    linked: ["credential", "bitbaum-signin"],
    ways: [
      { providerId: "credential" },
      { providerId: "bitbaum-signin", idp: "Google" },
    ],
  });
  assert.deepEqual(buttons, [{ words: "Add GitHub", mark: true }]);
  assert.deepEqual(rows[1], { words: "Google", mark: true });
  const both = linkWords({
    methods: shared,
    linked: ["bitbaum-signin", "bitbaum-signin"],
    ways: [
      { providerId: "bitbaum-signin", idp: "GitHub" },
      { providerId: "bitbaum-signin", idp: "Google" },
    ],
  });
  assert.deepEqual(both.buttons, []);
  assert.deepEqual(
    both.rows.map((r) => r.words),
    ["GitHub", "Google"],
  );
});

test("the product's own GitHub and OrangeCat are named alone as well", () => {
  const methods = { ...shared, orangecat: true, github: true };
  const open = linkWords({ methods, linked: ["credential"] });
  assert.deepEqual(open.buttons, [
    { words: "Add OrangeCat", mark: false },
    { words: "Add Google", mark: true },
    { words: "Add GitHub", mark: true },
  ]);
  const had = linkWords({ methods, linked: ["github", "orangecat"] });
  assert.deepEqual(had.rows, [
    { words: "GitHub", mark: true },
    { words: "OrangeCat", mark: false },
  ]);
  assert.deepEqual(had.buttons, [{ words: "Add Google", mark: true }]);
});

test("the account page leaves out a role that has no name", () => {
  const { account } = DEFAULT_AUTH_LABELS;
  const page = (role, roles) =>
    renderToString(
      h(AccountPanel, {
        client,
        methods: all,
        labels: { ...DEFAULT_AUTH_LABELS, account: { ...account, roles } },
        user: {
          name: "Ada",
          email: "ada@example.invalid",
          emailVerified: true,
          role,
          twoFactorEnabled: false,
        },
        linked: ["credential"],
        accountPath: "/account",
        homePath: "/",
      }),
    );
  const line = `>${account.role}<`; // the term of the line, before its colon
  assert.ok(page("customer", account.roles).includes(line));
  assert.ok(
    !page("customer", { ...account.roles, customer: "" }).includes(line),
  );
  assert.ok(page("admin", { ...account.roles, customer: "" }).includes(line));
});

test("the account page shows a product's own way out in place of deletion", () => {
  const props = {
    client,
    methods: all,
    user: {
      name: "Ada",
      email: "ada@example.invalid",
      emailVerified: true,
      role: "customer",
      twoFactorEnabled: false,
    },
    linked: ["credential"],
    accountPath: "/account",
    homePath: "/",
  };
  const standard = renderToString(h(AccountPanel, props));
  assert.ok(standard.includes(DEFAULT_AUTH_LABELS.account.delete));
  const kept = renderToString(
    h(AccountPanel, {
      ...props,
      deletion: h("a", { href: "/privacy#erasure" }, "Request erasure"),
    }),
  );
  assert.ok(kept.includes("Request erasure"));
  assert.ok(!kept.includes(DEFAULT_AUTH_LABELS.account.delete));
  assert.ok(!kept.includes("acct-confirm-delete"));
  assert.ok(
    kept.includes(DEFAULT_AUTH_LABELS.account.signOut),
    "sign-out stays",
  );
});

test("a product that owns the person's name keeps the panel out of it", () => {
  const props = {
    client,
    methods: all,
    user: {
      name: "Ada",
      email: "ada@example.invalid",
      emailVerified: true,
      role: "customer",
      twoFactorEnabled: false,
    },
    linked: ["credential"],
    accountPath: "/account",
    homePath: "/",
  };
  assert.ok(
    renderToString(h(AccountPanel, props)).includes("acct-display-name"),
  );
  const owned = renderToString(h(AccountPanel, { ...props, ownProfile: true }));
  assert.ok(!owned.includes("acct-display-name"));
  assert.ok(!owned.includes('id="acct-profile"'));
  assert.ok(
    owned.includes(DEFAULT_AUTH_LABELS.account.passkeys),
    "the rest stays",
  );
});

test("errors are sentences, never a provider's raw message", () => {
  assert.equal(
    authErrorText(DEFAULT_AUTH_LABELS, { code: "INVALID_EMAIL_OR_PASSWORD" }),
    DEFAULT_AUTH_LABELS.errors.INVALID_EMAIL_OR_PASSWORD,
  );
  assert.equal(
    authErrorText(DEFAULT_AUTH_LABELS, { status: 429 }),
    DEFAULT_AUTH_LABELS.errors.rateLimited,
  );
  assert.equal(
    authErrorText(DEFAULT_AUTH_LABELS, {
      code: "WEIRD",
      message: "secret detail",
    }),
    DEFAULT_AUTH_LABELS.errors.generic,
  );
  assert.equal(authErrorText(DEFAULT_AUTH_LABELS, null), null);
});
