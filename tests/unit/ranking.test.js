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

test("ranks every verified bingo by first bingo time regardless of line count", () => {
  const players = [
    { uid: "bbbbbb2", name: "B", card: card(), marked: [0, 1, 2, 3, 4], bingoCount: 1, bingoAt: at(10) },
    { uid: "aaaaaa1", name: "A", card: card(), marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoCount: 2, bingoAt: at(20) },
    { uid: "cccccc3", name: "C", card: card(), marked: [0, 1, 2, 3], bingoCount: 99, bingoAt: at(5) },
  ];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 2 } });
  assert.deepEqual(result.ordered.map(({ uid, rank }) => [uid, rank]), [["bbbbbb2", 1], ["aaaaaa1", 2]]);
  assert.deepEqual(result.winners.map(({ uid, category, rank }) => [uid, category, rank]), [
    ["bbbbbb2", "single", 1],
    ["aaaaaa1", "double", 2],
  ]);
});

test("does not rank a stored bingo unless its cells were tapped and drawn", () => {
  const result = buildRanking({
    drawn: ["t0", "t1", "t2", "t3"],
    players: [{ uid: "aaaaaa1", name: "A", card: card(), marked: [0, 1, 2, 3, 4], bingoCount: 1, bingoAt: at(1) }],
    prizes: { double: 1, single: 1 },
  });
  assert.equal(result.ordered.length, 0);
});

test("detects equal first-bingo times and applies the host tie order", () => {
  const players = ["aaaaaa1", "bbbbbb2"].map((uid) => ({ uid, name: uid, card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(10) }));
  const initial = buildRanking({ drawn, players, prizes: { double: 1, single: 1 } });
  assert.equal(initial.tieGroups.length, 1);
  const reordered = buildRanking({ drawn, players, prizes: { double: 1, single: 1 }, tieOrder: ["bbbbbb2", "aaaaaa1"] });
  assert.equal(reordered.ordered[0].uid, "bbbbbb2");
});

test("requires tie resolution when a later same-time group crosses a category prize boundary", () => {
  const players = [
    { uid: "single1", name: "S1", card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(1) },
    { uid: "single2", name: "S2", card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(2) },
    { uid: "single3", name: "S3", card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(3) },
    ...["double4", "double5"].map((uid) => ({ uid, name: uid, card: card(), marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoAt: at(4) })),
  ];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 1 } });
  assert.equal(result.tieGroups.length, 1);
  assert.deepEqual(new Set(result.tieGroups[0].uids), new Set(["double4", "double5"]));
});

test("keeps announced ranks contiguous when a prize category is full", () => {
  const players = [
    { uid: "single1", name: "S1", card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(1) },
    { uid: "single2", name: "S2", card: card(), marked: [0, 1, 2, 3, 4], bingoAt: at(2) },
    { uid: "double3", name: "D", card: card(), marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoAt: at(3) },
  ];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 1 } });
  assert.deepEqual(result.winners.map(({ uid, rank }) => [uid, rank]), [["single1", 1], ["double3", 2]]);
});

test("announces winners from first place in overall ranking order", () => {
  const queue = announcementQueue([
    { uid: "third", category: "double", rank: 3 },
    { uid: "first", category: "single", rank: 1 },
    { uid: "second", category: "single", rank: 2 },
  ]);
  assert.deepEqual(queue.map(({ uid }) => uid), ["first", "second", "third"]);
});
