import { test } from "node:test";
import assert from "node:assert/strict";
import { PRIVACY_NOTE, resolvePrivacy } from "./privacy.ts";
import { LANGS } from "./types.ts";

const effective = (input: Parameters<typeof resolvePrivacy>[0]) => resolvePrivacy(input).privacy;

test("police reports, complaints and appeals stay local until the person opts in", () => {
  for (const kind of ["police_report", "complaint", "appeal"]) {
    assert.equal(effective({ kind }), "local-only");
    assert.equal(effective({ kind, consent: {} }), "local-only");
    assert.equal(effective({ kind, consent: { externalProcessing: false } }), "local-only");
    assert.deepEqual(resolvePrivacy({ kind, consent: { externalProcessing: true } }), {
      privacy: "standard",
      reason: "consent",
    });
  }
});

test("only a literal true is consent", () => {
  const consent = { externalProcessing: "1" as unknown as boolean };
  assert.equal(effective({ kind: "appeal", consent }), "local-only");
});

test("an explicit local-only wins over consent and over the kind", () => {
  const out = resolvePrivacy({
    kind: "request",
    privacy: "local-only",
    consent: { externalProcessing: true },
  });
  assert.deepEqual(out, { privacy: "local-only", reason: "caller-strict" });
});

test("a misspelt privacy value is read as the strict one", () => {
  assert.equal(effective({ kind: "request", privacy: "local_only" as "local-only" }), "local-only");
});

test("an asked standard does not loosen a local-only kind", () => {
  assert.equal(effective({ kind: "appeal", privacy: "standard" }), "local-only");
});

test("other kinds are standard; unknown kinds follow the fallback", () => {
  assert.equal(effective({ kind: "request" }), "standard");
  assert.equal(effective({ kind: "law_proposal" }), "standard");
  assert.equal(effective({ kind: "something" }), "standard");
  assert.equal(effective({ kind: "something", policy: { fallback: "local-only" } }), "local-only");
  for (const kind of ["constructor", "toString", "__proto__"]) {
    assert.equal(effective({ kind }), "standard", kind);
  }
});

test("no kind fails closed unless the policy says otherwise", () => {
  assert.deepEqual(resolvePrivacy({}), {
    privacy: "local-only",
    reason: "no-kind-fail-closed",
  });
  assert.equal(effective({ policy: { fallback: "standard" } }), "standard");
});

test("a consumer's per-kind policy overrides the defaults", () => {
  const policy = { byKind: { request: "local-only", complaint: "standard" } } as const;
  assert.deepEqual(resolvePrivacy({ kind: "request", policy }), {
    privacy: "local-only",
    reason: "policy",
  });
  assert.equal(effective({ kind: "complaint", policy }), "standard");
});

test("there is a privacy note for every language and mode", () => {
  for (const lang of LANGS) {
    assert.match(PRIVACY_NOTE[lang].standard, /Groq/);
    assert.doesNotMatch(PRIVACY_NOTE[lang]["local-only"], /Groq|OpenRouter/);
  }
});
