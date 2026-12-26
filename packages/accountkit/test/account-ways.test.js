import assert from "node:assert/strict";
import test from "node:test";
import { idpMark, idpOfIdToken, idpOfMark } from "../dist/auth/ways.js";
import { idpByRow } from "../dist/auth/ways-rows.js";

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
