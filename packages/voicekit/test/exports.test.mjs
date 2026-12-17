/** The built package, as a consumer imports it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as kit from "../dist/index.js";
import * as server from "../dist/server.js";
import * as client from "../dist/client.js";

test("the three entry points export what the README says", () => {
  const names = {
    kit: ["extractFields", "extractWhenByRules", "resolvePrivacy", "quoteOccurs", "VoicekitError"],
    server: ["transcribe", "createIntakeHandler", "localHealth", "aiKitLlm", "VoicekitError"],
    client: ["createRecorder", "sendRecording", "VoicekitError"],
  };
  for (const [entry, module] of Object.entries({ kit, server, client })) {
    for (const name of names[entry]) {
      assert.equal(typeof module[name], "function", `${entry}: ${name}`);
    }
  }
  assert.equal(kit.DEFAULT_PRIVACY_BY_KIND.police_report, "local-only");
  assert.ok(kit.PRIVACY_NOTE.de["local-only"]);
});

test("the built code resolves a spoken date and fails closed", async () => {
  const fields = await kit.extractFields({
    transcript: "Gestern war es.",
    lang: "de",
    now: new Date("2026-12-16T10:00:00+01:00"),
    llm: async () => assert.fail("no kind means local-only"),
  });
  assert.equal(fields.when.iso, "2026-12-15");
});
