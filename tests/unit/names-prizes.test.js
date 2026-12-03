import test from "node:test";
import assert from "node:assert/strict";
import { validateName } from "../../public/js/lib/names.js";
import { validatePrizes } from "../../public/js/lib/prizes.js";

test("normalizes and validates participant names", () => {
  assert.deepEqual(validateName("  Alice  "), { name: "Alice", error: null });
  assert.ok(validateName("   ").error);
  assert.ok(validateName("x".repeat(21)).error);
});

test("requires non-negative integer prizes totaling at least 20", () => {
  assert.equal(validatePrizes({ double: 5, single: 15 }).valid, true);
  assert.equal(validatePrizes({ double: 4, single: 15 }).valid, false);
  assert.equal(validatePrizes({ double: -1, single: 21 }).valid, false);
  assert.equal(validatePrizes({ double: 1.5, single: 19 }).valid, false);
});
