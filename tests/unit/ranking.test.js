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

test("ranks by verified line count then completion draw and ignores stored bingo fields", () => {
  const players = [
    { uid: "bbbbbb2", name: "B", card: card(), marked: [0, 1, 2, 3, 4], bingoCount: 99 },
    { uid: "aaaaaa1", name: "A", card: card(), marked: [0, 1, 2, 3, 4, 5, 10, 15, 20] },
    { uid: "cccccc3", name: "C", card: card(), marked: [0, 1, 2, 3] },
  ];
  const result = buildRanking({ drawn, players, prizes: { double: 1, single: 2 } });
  assert.equal(result.winners[0].uid, "aaaaaa1");
  assert.equal(result.winners[0].category, "double");
  assert.equal(result.winners[1].uid, "bbbbbb2");
  assert.equal(result.ordered.some(({ uid }) => uid === "cccccc3"), false);
});

test("detects ties and applies host tie order", () => {
  const players = ["aaaaaa1", "bbbbbb2"].map((uid) => ({ uid, name: uid, card: card(), marked: [0, 1, 2, 3, 4] }));
  const initial = buildRanking({ drawn, players, prizes: { double: 0, single: 2 } });
  assert.equal(initial.tieGroups.length, 1);
  const reordered = buildRanking({ drawn, players, prizes: { double: 0, single: 2 }, tieOrder: ["bbbbbb2", "aaaaaa1"] });
  assert.equal(reordered.winners[0].uid, "bbbbbb2");
});

test("announces single prizes then double prizes from lower rank", () => {
  const queue = announcementQueue([
    { uid: "d1", category: "double", rank: 1 },
    { uid: "s1", category: "single", rank: 1 },
    { uid: "s2", category: "single", rank: 2 },
  ]);
  assert.deepEqual(queue.map(({ uid }) => uid), ["s2", "s1", "d1"]);
});
