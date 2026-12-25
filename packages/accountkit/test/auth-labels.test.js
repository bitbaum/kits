// Every language carries every sentence the screens show, with the same
// placeholders — a missing key renders as "undefined" on someone's sign-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AUTH_LABEL_LOCALES,
  DEFAULT_AUTH_LABELS,
  authLabelsFor,
} from "../dist/auth/index.js";

function leaves(value, path = "") {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value).flatMap(([k, v]) =>
    leaves(v, path ? `${path}.${k}` : k),
  );
}
const placeholders = (s) =>
  [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const reference = new Map(leaves(DEFAULT_AUTH_LABELS));

for (const locale of AUTH_LABEL_LOCALES) {
  test(`${locale} has every label, with the same placeholders`, () => {
    const got = new Map(leaves(authLabelsFor(locale)));
    for (const [key, english] of reference) {
      assert.ok(got.get(key), `${locale} is missing ${key}`);
      assert.deepEqual(
        placeholders(got.get(key)),
        placeholders(english),
        `${locale} ${key}`,
      );
    }
  });
}

test("German is written the Swiss way", () => {
  for (const [key, text] of leaves(authLabelsFor("de"))) {
    assert.ok(!text.includes("ß"), `de ${key}: ${text}`);
  }
});

test("German has a full set that says du, and neither set mixes the two", () => {
  const du = authLabelsFor("de-CH", { informal: true });
  const formal = /\b(Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)\b/;
  const informal =
    /\b(du|dir|dich|dein|deine|deinen|deinem|deiner|gib|nimm|prüfe|öffne)\b/i;
  assert.deepEqual(
    leaves(du).map(([key]) => key),
    leaves(authLabelsFor("de")).map(([key]) => key),
  );
  for (const [key, text] of leaves(du)) {
    assert.ok(!formal.test(text), `du ${key}: ${text}`);
    assert.ok(!text.includes("ß"), `du ${key}: ${text}`);
    assert.deepEqual(placeholders(text), placeholders(reference.get(key)), key);
  }
  for (const [key, text] of leaves(authLabelsFor("de"))) {
    assert.ok(!informal.test(text), `de ${key}: ${text}`);
  }
  // one set where a language has one
  assert.equal(authLabelsFor("fr", { informal: true }), authLabelsFor("fr"));
});

test("regions and unknown languages resolve sensibly", () => {
  assert.equal(authLabelsFor("de-CH"), authLabelsFor("de"));
  assert.equal(authLabelsFor("gsw"), authLabelsFor("de"));
  assert.equal(authLabelsFor("fr_CH").signIn, authLabelsFor("fr").signIn);
  assert.equal(authLabelsFor("xx"), DEFAULT_AUTH_LABELS);
  assert.equal(authLabelsFor(undefined), DEFAULT_AUTH_LABELS);
});

test("Spanish locales retain translated recovery and account labels", () => {
  const es = authLabelsFor("es");
  assert.ok(AUTH_LABEL_LOCALES.includes("es"));
  assert.equal(authLabelsFor("es-ES"), es);
  assert.equal(authLabelsFor("es_MX"), es);
  assert.equal(es.signIn, "Iniciar sesión");
  assert.equal(es.recovery.reset, "Restablecer contraseña");
  assert.equal(es.account.signOut, "Cerrar sesión");
});

test("Portuguese is one full set, for Brazil and Portugal", () => {
  const pt = authLabelsFor("pt-BR");
  assert.ok(AUTH_LABEL_LOCALES.includes("pt"));
  assert.equal(authLabelsFor("pt-PT"), pt);
  assert.equal(pt.signIn, "Entrar");
  assert.equal(pt.recovery.reset, "Redefinir a senha");
  assert.equal(pt.account.signOut, "Sair");
});

test("the password rule is one pure function a product can call anywhere", async () => {
  const { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem } =
    await import("@bitbaum/accountkit/auth/password");
  assert.equal(MIN_PASSWORD_LENGTH, 1);
  assert.equal(passwordProblem(""), "empty");
  assert.equal(passwordProblem(undefined), "empty");
  assert.equal(passwordProblem("a"), null);
  assert.equal(passwordProblem("x".repeat(MAX_PASSWORD_LENGTH)), null);
  assert.equal(
    passwordProblem("x".repeat(MAX_PASSWORD_LENGTH + 1)),
    "too_long",
  );
});
