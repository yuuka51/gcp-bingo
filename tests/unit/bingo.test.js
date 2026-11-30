import test from "node:test";
import assert from "node:assert/strict";
import { createCard, countBingos, FREE } from "../../public/js/lib/bingo.js";

test("creates a unique 25-cell card with FREE in the center", () => {
  let value = 0;
  const card = createCard(Array.from({ length: 30 }, (_, index) => `t${index}`), () => (value = (value + 0.37) % 1));
  assert.equal(card.length, 25);
  assert.equal(card[12], FREE);
  assert.equal(new Set(card.filter((item) => item !== FREE)).size, 24);
});

test("counts only marked and drawn lines and never requires marking FREE", () => {
  const card = Array.from({ length: 25 }, (_, index) => `t${index}`);
  card[12] = FREE;
  assert.equal(countBingos(card, [0, 1, 2, 3, 4], ["t0", "t1", "t2", "t3", "t4"]), 1);
  assert.equal(countBingos(card, [0, 1, 2, 3, 4], ["t0", "t1", "t2", "t3"]), 0);
  assert.equal(countBingos(card, [0, 6, 18, 24], ["t0", "t6", "t18", "t24"]), 1);
});

test("rejects a topic set smaller than 24", () => {
  assert.throws(() => createCard(["a"]), /24件/);
});
