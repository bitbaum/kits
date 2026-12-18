import { test } from "node:test";
import assert from "node:assert/strict";
import { meetsFloor } from "../scripts/check-vite.mjs";

test("the vite floor is 8.3.7 for vite 8 only", () => {
  for (const v of ["8.3.7", "8.3.8", "8.4.0", "9.0.0", "7.1.2"])
    assert.equal(meetsFloor(v), true, v);
  for (const v of ["8.3.6", "8.2.4", "8.0.0", "8.3.6-beta.1"])
    assert.equal(meetsFloor(v), false, v);
});
