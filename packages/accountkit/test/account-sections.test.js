// Settings on several pages (`sections`), an account nobody adds a provider to
// (`linking`), and the words 0.47 brought, in every language.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { signInMethods } from "../dist/auth/methods.js";
import { AccountPanel } from "../dist/auth/react.js";
import {
  authLabelsFor,
  AUTH_LABEL_LOCALES,
} from "../dist/auth/translations.js";
import { DEFAULT_AUTH_LABELS } from "../dist/auth/labels.js";

const client = {
  passkey: { listUserPasskeys: async () => ({ data: [] }) },
  revokeOtherSessions: async () => ({}),
};
const panel = (props = {}) =>
  renderToStaticMarkup(
    h(AccountPanel, {
      client,
      methods: { ...signInMethods({}, true), orangecat: true },
      user: {
        name: "Ada",
        email: "ada@example.org",
        emailVerified: true,
        role: "customer",
        twoFactorEnabled: false,
      },
      linked: [],
      accountPath: "/account",
      homePath: "/",
      ...props,
    }),
  );
const parts = (html) =>
  [...html.matchAll(/<h2 id="acct-([a-z-]+)"/g)].map((m) => m[1]);

test("without `sections` every part is drawn, in one order", () => {
  assert.deepEqual(parts(panel()), [
    "profile",
    "methods",
    "passkeys",
    "two-factor",
    "devices",
    "leave",
  ]);
});

test("`sections` draws only what it names", () => {
  assert.deepEqual(parts(panel({ sections: ["profile", "leave"] })), [
    "profile",
    "leave",
  ]);
});

test("a client that cannot end other sessions gets no button for it", () => {
  const html = panel({ client: { passkey: client.passkey } });
  assert.ok(!parts(html).includes("devices"));
});

test("`linking={false}` says how a person signs in and offers nothing", () => {
  const html = panel({ linking: false, sections: ["methods"] });
  assert.match(html, /ada@example\.org/);
  assert.doesNotMatch(html, /<button|<details/);
  assert.match(panel({ sections: ["methods"] }), /<button/);
});

test("the new words are in every language", () => {
  const english = DEFAULT_AUTH_LABELS;
  for (const locale of AUTH_LABEL_LOCALES) {
    const words = authLabelsFor(locale);
    for (const [group, keys] of [
      ["passkey", ["elsewhere", "other"]],
      [
        "account",
        [
          "devices",
          "devicesLede",
          "signOutOthers",
          "othersSignedOut",
          "linkTaken",
          "linkFailed",
        ],
      ],
    ]) {
      for (const key of keys) {
        assert.ok(words[group]?.[key], `${locale} ${group}.${key}`);
        if (!locale.startsWith("en"))
          assert.notEqual(words[group][key], english[group][key], locale);
      }
    }
  }
});
