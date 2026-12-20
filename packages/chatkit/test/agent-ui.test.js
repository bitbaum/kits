import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeContextMeter, summarizeToolSteps } from "../dist/agent-ui.js";

describe("chatkit/agent-ui", () => {
  it("summarizes running and completed tool steps cleanly", () => {
    assert.equal(
      summarizeToolSteps([
        { id: "1", name: "read", label: "Read 3 files", status: "done" },
        { id: "2", name: "test", label: "Running tests", status: "running" },
      ]),
      "Running tests",
    );
    assert.equal(
      summarizeToolSteps([
        { id: "1", name: "read", label: "Read 3 files", status: "done" },
        { id: "2", name: "test", label: "Ran pnpm test", status: "done" },
        { id: "3", name: "lint", label: "Lint failed", status: "error" },
      ]),
      "Read 3 files · Ran pnpm test +1 more (1 failed)",
    );
  });

  it("hides context meter below threshold and warns/criticals above", () => {
    assert.equal(computeContextMeter(4000, 10000).visible, false);
    const warn = computeContextMeter(7500, 10000);
    assert.equal(warn.visible, true);
    assert.equal(warn.tone, "warn");
    assert.equal(warn.percent, 75);
    assert.equal(computeContextMeter(9000, 10000).tone, "critical");
  });
});
