import test from "node:test";
import assert from "node:assert/strict";
import { validateName } from "../../public/js/lib/names.js";
import { validatePrizes } from "../../public/js/lib/prizes.js";

test("normalizes and validates participant names", () => {
  assert.deepEqual(validateName("  Alice  "), { name: "Alice", error: null });
  assert.ok(validateName("   ").error);
  assert.ok(validateName("x".repeat(21)).error);
});

test("treats SQL-like and HTML-like names as plain text input", () => {
  assert.deepEqual(validateName("' OR 1=1; --"), { name: "' OR 1=1; --", error: null });
  assert.deepEqual(validateName("<img src=x>"), { name: "<img src=x>", error: null });
});

test("requires at least one integer prize in each category", () => {
  assert.equal(validatePrizes({ double: 1, single: 1 }).valid, true);
  assert.equal(validatePrizes({ double: 0, single: 1 }).valid, false);
  assert.equal(validatePrizes({ double: 1, single: 0 }).valid, false);
  assert.equal(validatePrizes({ double: -1, single: 2 }).valid, false);
  assert.equal(validatePrizes({ double: 1.5, single: 1 }).valid, false);
});
