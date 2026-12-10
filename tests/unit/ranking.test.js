import test from "node:test";
import assert from "node:assert/strict";
import { FREE } from "../../public/js/lib/bingo.js";
import { announcementQueue, buildRanking } from "../../public/js/lib/ranking.js";

function card() {
  const value = Array.from({ length: 25 }, (_, index) => `t${index}`);
  value[12] = FREE;
  return value;
}

const drawn = Array.from({ length: 25 }, (_, index) => `t${index}`);
const at = (seconds) => ({ seconds, nanoseconds: 0 });
const ONE_LINE = [0, 1, 2, 3, 4];
const TWO_LINES = [0, 1, 2, 3, 4, 5, 10, 15, 20];

const single = (uid, bingoSeconds) => ({ uid, name: uid, card: card(), marked: ONE_LINE, bingoCount: 1, bingoAt: at(bingoSeconds) });
const double = (uid, bingoSeconds, doubleSeconds) => ({ uid, name: uid, card: card(), marked: TWO_LINES, bingoCount: 2, bingoAt: at(bingoSeconds), doubleAt: at(doubleSeconds) });
const pick = (entries) => entries.map(({ uid, rank }) => [uid, rank]);

test("ranks the two prize categories separately", () => {
  const players = [single("s1", 10), double("d1", 20, 30), single("s2", 15), single("bad", 5)];
  players[3].marked = [0, 1, 2, 3];
  players[3].bingoCount = 99;
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 2 } });
  assert.deepEqual(pick(result.doubleWinners), [["d1", 1]]);
  assert.deepEqual(pick(result.singleWinners), [["s1", 1], ["s2", 2]]);
  assert.ok(result.winners.every(({ category }) => ["double", "single"].includes(category)));
});

test("orders double winners by the time their second line was completed", () => {
  const players = [double("early-first", 10, 50), double("late-first", 20, 30)];
  const result = buildRanking({ drawn, players, prizes: { double: 2, single: 1 } });
  assert.deepEqual(pick(result.doubleWinners), [["late-first", 1], ["early-first", 2]]);
});

test("falls back to the first bingo time when doubleAt is missing", () => {
  const legacy = double("legacy", 5, 0);
  delete legacy.doubleAt;
  const result = buildRanking({ drawn, players: [double("new", 1, 10), legacy], prizes: { double: 2, single: 1 } });
  assert.deepEqual(pick(result.doubleWinners), [["legacy", 1], ["new", 2]]);
});

test("moves double winners beyond the double prize count into the single category", () => {
  const players = [double("d1", 30, 40), double("d2", 5, 50), single("s1", 10)];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 2 } });
  assert.deepEqual(pick(result.doubleWinners), [["d1", 1]]);
  assert.deepEqual(pick(result.singleWinners), [["d2", 1], ["s1", 2]]);
});

test("does not rank a stored bingo unless its cells were tapped and drawn", () => {
  const result = buildRanking({
    drawn: ["t0", "t1", "t2", "t3"],
    players: [single("aaaaaa1", 1)],
    prizes: { double: 1, single: 1 },
  });
  assert.equal(result.ordered.length, 0);
  assert.equal(result.winners.length, 0);
});

test("detects equal times per category and applies the host tie order", () => {
  const players = [single("aaaaaa1", 10), single("bbbbbb2", 10)];
  const initial = buildRanking({ drawn, players, prizes: { double: 1, single: 1 } });
  assert.deepEqual(initial.tieGroups.map(({ category, uids }) => [category, uids]), [["single", ["aaaaaa1", "bbbbbb2"]]]);
  const reordered = buildRanking({ drawn, players, prizes: { double: 1, single: 1 }, tieOrder: ["bbbbbb2", "aaaaaa1"] });
  assert.equal(reordered.singleWinners[0].uid, "bbbbbb2");
});

test("changes the single tie key when the double tie order changes its members", () => {
  // d1/d2 はダブル枠(1)を争い、負けた方が s1 と同じ 5秒でビンゴ賞の組になる
  const players = [double("d1", 5, 9), double("d2", 5, 9), single("s1", 5)];
  const prizes = { double: 1, single: 2 };
  const first = buildRanking({ drawn, players, prizes, tieOrder: ["d1", "d2", "s1"] });
  const swapped = buildRanking({ drawn, players, prizes, tieOrder: ["d2", "d1", "s1"] });
  const singleKey = (result) => result.tieGroups.find(({ category }) => category === "single").key;
  assert.notEqual(singleKey(first), singleKey(swapped));
});

test("only asks for tie resolution when the group reaches a prize slot", () => {
  const players = [single("s1", 1), single("s2", 2), single("s3", 3), single("s4", 3), double("d1", 1, 9), double("d2", 4, 9)];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 2 } });
  // ダブル枠(1)にかかる d1/d2 は解消が必要。ビンゴ賞の3秒の組(s3/s4)は枠外なので不要
  assert.deepEqual(result.tieGroups.map(({ category, uids }) => [category, new Set(uids)]), [["double", new Set(["d1", "d2"])]]);
});

test("announces the bingo prize from the lowest rank, then the double prize from the lowest rank", () => {
  const queue = announcementQueue([
    { uid: "d1", category: "double", rank: 1 },
    { uid: "s1", category: "single", rank: 1 },
    { uid: "d2", category: "double", rank: 2 },
    { uid: "s2", category: "single", rank: 2 },
    { uid: "s3", category: "single", rank: 3 },
  ]);
  assert.deepEqual(queue.map(({ uid }) => uid), ["s3", "s2", "s1", "d2", "d1"]);
});
