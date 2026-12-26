import assert from "node:assert/strict";
import test from "node:test";
import { idpMark, idpOfIdToken, idpOfMark } from "../dist/auth/ways.js";
import { idpByRow } from "../dist/auth/ways-rows.js";
import {
  AUTH_LABEL_LOCALES,
  DEFAULT_AUTH_LABELS,
  authLabelsFor,
  fill,
  linkButtons,
  signinButtons,
} from "../dist/auth/index.js";

const token = (claims) =>
  `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;

test("the provider's label is read from an id_token, and nothing odd is", () => {
  assert.equal(idpOfIdToken(token({ idp: "Google" })), "Google");
  assert.equal(idpOfIdToken(token({ idp: "X" })), "X");
  assert.equal(idpOfIdToken(token({ sub: "a" })), undefined);
  assert.equal(idpOfIdToken(token({ idp: 7 })), undefined);
  assert.equal(idpOfIdToken(token({ idp: "<b>Google</b>" })), undefined);
  assert.equal(idpOfIdToken(token({ idp: "G".repeat(40) })), undefined);
  assert.equal(idpOfIdToken("not a token"), undefined);
  assert.equal(idpOfIdToken(null), undefined);
});

test("each row takes its own provider, also two rows of the shared sign-in", () => {
  const ways = [
    { providerId: "bitbaum-signin", idp: "Google" },
    { providerId: "credential" },
    { providerId: "bitbaum-signin", idp: "GitHub" },
  ];
  assert.deepEqual(
    idpByRow(["credential", "bitbaum-signin", "bitbaum-signin"], ways),
    [undefined, "Google", "GitHub"],
  );
  // An account from before the claim keeps the general name.
  assert.deepEqual(
    idpByRow(["bitbaum-signin"], [{ providerId: "bitbaum-signin" }]),
    [undefined],
  );
  assert.deepEqual(idpByRow(["bitbaum-signin"], []), [undefined]);
});

test("of an id_token only the provider's label is kept", () => {
  const kept = idpMark(token({ idp: "GitHub", sub: "secret-subject" }));
  assert.equal(kept, "idp:GitHub");
  assert.equal(idpOfMark(kept), "GitHub");
  assert.equal(idpMark(token({ sub: "secret-subject" })), null);
  // A real token left in the column by something else is never shown.
  assert.equal(idpOfMark(token({ idp: "Google" })), undefined);
  assert.equal(idpOfMark("idp:<script>"), undefined);
  assert.equal(idpOfMark(null), undefined);
});

const shared = {
  signin: true,
  signinProviders: ["Google", "GitHub"],
  orangecat: false,
};
const said = (buttons) => buttons.map((b) => b.label);

test("linking is one button for each provider, with the hint sign-in sends", () => {
  const buttons = linkButtons(DEFAULT_AUTH_LABELS, shared, ["credential"]);
  assert.deepEqual(buttons, [
    {
      key: "bitbaum-signin:google",
      id: "bitbaum-signin",
      name: "Google",
      label: "Add Google",
      hint: "Google",
    },
    {
      key: "bitbaum-signin:github",
      id: "bitbaum-signin",
      name: "GitHub",
      label: "Add GitHub",
      hint: "GitHub",
    },
  ]);
  // The same providers, keys and hints as the sign-in screen's buttons.
  assert.deepEqual(
    buttons.map((b) => [b.key, b.hint]),
    signinButtons(DEFAULT_AUTH_LABELS, shared.signinProviders).map((b) => [
      b.key,
      b.hint,
    ]),
  );
});

test("a connected provider is not offered again, whatever its row order", () => {
  const google = [{ providerId: "bitbaum-signin", idp: "google " }];
  assert.deepEqual(
    said(linkButtons(DEFAULT_AUTH_LABELS, shared, ["bitbaum-signin"], google)),
    ["Add GitHub"],
  );
  assert.deepEqual(
    said(
      linkButtons(
        DEFAULT_AUTH_LABELS,
        shared,
        ["bitbaum-signin", "credential", "bitbaum-signin"],
        [
          { providerId: "bitbaum-signin", idp: "GitHub" },
          { providerId: "credential" },
          { providerId: "bitbaum-signin", idp: "Google" },
        ],
      ),
    ),
    [],
  );
});

test("a shared row whose provider is not known offers none of them", () => {
  // An account from before the claim, or a client without waysClient():
  // the page cannot say which provider is the connected one.
  assert.deepEqual(
    linkButtons(DEFAULT_AUTH_LABELS, shared, ["bitbaum-signin"]),
    [],
  );
  assert.deepEqual(
    linkButtons(
      DEFAULT_AUTH_LABELS,
      shared,
      ["bitbaum-signin", "bitbaum-signin"],
      [
        { providerId: "bitbaum-signin", idp: "Google" },
        { providerId: "bitbaum-signin" },
      ],
    ),
    [],
  );
});

test("OrangeCat and the product's own GitHub app are each their own button", () => {
  const methods = { ...shared, orangecat: true, github: true };
  // GitHub is the product's own app here, so the shared sign-in adds Google only.
  assert.deepEqual(
    linkButtons(DEFAULT_AUTH_LABELS, methods, []).map((b) => [b.id, b.label]),
    [
      ["orangecat", "Add OrangeCat"],
      ["bitbaum-signin", "Add Google"],
      ["github", "Add GitHub"],
    ],
  );
  assert.deepEqual(
    said(linkButtons(DEFAULT_AUTH_LABELS, methods, ["github", "orangecat"])),
    ["Add Google"],
  );
  assert.deepEqual(
    linkButtons(DEFAULT_AUTH_LABELS, { signin: false, orangecat: false }, []),
    [],
  );
});

test("a deployment that does not say its providers keeps the one general button", () => {
  const old = { signin: true, orangecat: false };
  assert.deepEqual(said(linkButtons(DEFAULT_AUTH_LABELS, old, [])), [
    `Add ${DEFAULT_AUTH_LABELS.withSignin}`,
  ]);
  assert.deepEqual(
    linkButtons(DEFAULT_AUTH_LABELS, old, ["bitbaum-signin"]),
    [],
  );
});

for (const locale of AUTH_LABEL_LOCALES) {
  test(`${locale}: each link button names one provider, in that language`, () => {
    const labels = authLabelsFor(locale);
    const buttons = linkButtons(
      labels,
      { ...shared, signinProviders: ["Google", "GitHub", "Apple"] },
      [],
    );
    assert.equal(buttons.length, 3);
    for (const b of buttons) {
      assert.equal(b.label, fill(labels.account.link, { method: b.name }));
      const others = ["Google", "GitHub", "Apple"].filter((n) => n !== b.name);
      for (const other of others)
        assert.ok(!b.label.includes(other), `${locale}: ${b.label}`);
    }
  });
}
