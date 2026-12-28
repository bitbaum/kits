import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  pairingAddress,
  pairingName,
  readPairingCode,
  readPairingHash,
  showPairingCode,
} from "../dist/pairing/index.js";
import {
  isPairingSecret,
  newPairingCode,
  newPairingSecret,
  pairingHash,
} from "../dist/pairing/server.js";

test("a code is read back however it was typed, and nothing else is one", () => {
  const codes = new Set(Array.from({ length: 500 }, newPairingCode));
  assert.equal(codes.size, 500);
  for (const code of codes) {
    assert.match(
      code,
      /^[BCDFGHJKMNPQRSTVWXZ2-9]{4}-[BCDFGHJKMNPQRSTVWXZ2-9]{4}$/,
    );
    assert.equal(
      readPairingCode(` ${code.toLowerCase().replace("-", " ")} `),
      code,
    );
    assert.equal(showPairingCode(code.toLowerCase()), code);
  }
  for (const wrong of [
    "",
    "BCDF",
    "BCDF-GHJ",
    "BCDF-GHJKM",
    "BCDF-GHJ0",
    "BCDF-GHJA",
    null,
    7,
    "B".repeat(41),
  ])
    assert.equal(readPairingCode(wrong), null, String(wrong));
  assert.equal(showPairingCode("bcd"), "BCD");
});

test("the secret is long, new each time, and kept only as a hash", () => {
  const secret = newPairingSecret();
  assert.ok(isPairingSecret(secret));
  assert.notEqual(secret, newPairingSecret());
  for (const wrong of [secret.slice(1), `${secret}0`, null])
    assert.ok(!isPairingSecret(wrong));
  assert.match(pairingHash(secret), /^[0-9a-f]{64}$/);
});

test("a name cannot paint, hide or run away with the page", () => {
  assert.equal(pairingName("g-latitude5420"), "g-latitude5420");
  assert.equal(pairingName("Anna’s laptop"), "Anna’s laptop");
  assert.equal(pairingName("a\u202eb\n<b>x</b>"), "a b b x b");
  assert.equal(pairingName(" \n "), "");
  assert.equal(pairingName(undefined), "");
  assert.equal(pairingName("x".repeat(200)).length, 60);
  assert.equal(pairingName("x".repeat(200), 40).length, 40);
});

test("the address carries code and name behind the #, where no server sees them", () => {
  const to = pairingAddress(
    "https://example.org/link",
    "BCDF-2345",
    "Anna’s laptop: old",
  );
  const at = new URL(to);
  assert.equal(at.pathname + at.search, "/link");
  assert.deepEqual(readPairingHash(at.hash), {
    code: "BCDF-2345",
    name: "Anna’s laptop old",
  });
  assert.deepEqual(readPairingHash("#BCDF-2345"), {
    code: "BCDF-2345",
    name: "",
  });
  assert.deepEqual(readPairingHash("#BCDF-2345:%E0%A4%A"), {
    code: "BCDF-2345",
    name: "",
  });
  for (const wrong of ["", "#", "#top", "#ABCD-1234"])
    assert.equal(readPairingHash(wrong), null);
});

test("the page's half asks for nothing a browser does not have", async () => {
  assert.doesNotMatch(
    await readFile(
      new URL("../dist/pairing/index.js", import.meta.url),
      "utf8",
    ),
    /node:|import /,
  );
});
