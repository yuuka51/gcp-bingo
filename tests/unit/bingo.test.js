import test from "node:test";
import assert from "node:assert/strict";
import { applyMark, createCard, countBingos, FREE } from "../../public/js/lib/bingo.js";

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

const rowCard = () => {
  const card = Array.from({ length: 25 }, (_, index) => `t${index}`);
  card[12] = FREE;
  return card;
};
const drawnAll = Array.from({ length: 25 }, (_, index) => `t${index}`);

test("tapping an already opened cell changes nothing and does not add to bingoCount", () => {
  const player = { card: rowCard(), marked: [0, 1, 2, 3, 4], bingoCount: 1 };
  const result = applyMark(player, 4, drawnAll);
  assert.equal(result.changed, false);
  assert.equal(result.bingoCount, 1);
  assert.equal(result.firstBingo, false);
});

test("repeating the tap that completes a line counts that line once", () => {
  let player = { card: rowCard(), marked: [0, 1, 2, 3], bingoCount: 0 };
  const first = applyMark(player, 4, drawnAll);
  assert.deepEqual([first.changed, first.bingoCount, first.firstBingo], [true, 1, true]);
  player = { ...player, marked: first.marked, bingoCount: first.bingoCount };
  const again = applyMark(player, 4, drawnAll);
  assert.deepEqual([again.changed, again.bingoCount, again.firstBingo], [false, 1, false]);
});

test("only the first completed line is reported as the first bingo", () => {
  const player = { card: rowCard(), marked: [0, 1, 2, 3, 4, 5, 6, 7, 8], bingoCount: 1 };
  const result = applyMark(player, 9, drawnAll);
  assert.deepEqual([result.changed, result.bingoCount, result.firstBingo], [true, 2, false]);
});

test("tapping the FREE cell changes nothing", () => {
  const result = applyMark({ card: rowCard(), marked: [], bingoCount: 0 }, 12, drawnAll);
  assert.equal(result.changed, false);
  assert.deepEqual(result.marked, []);
});

test("an opened cell whose topic is not drawn yet does not complete a line", () => {
  const drawn = drawnAll.filter((id) => id !== "t4");
  const result = applyMark({ card: rowCard(), marked: [0, 1, 2, 3], bingoCount: 0 }, 4, drawn);
  assert.deepEqual([result.changed, result.bingoCount, result.firstBingo], [true, 0, false]);
});
