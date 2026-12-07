import test from "node:test";
import assert from "node:assert/strict";
import { calculateTimekeeper, formatDuration } from "../../public/js/lib/timekeeper.js";

const schedule = { startedAt: 0, introMin: 3, drawMin: 15, rankingMin: 10, bufferMin: 2 };

test("shows preparation before a start timestamp exists", () => {
  assert.equal(calculateTimekeeper({ schedule: { ...schedule, startedAt: null }, now: 1 }).phase, "準備");
});

test("calculates intro, draw, ranking, warnings, and suggestion without automatic transition", () => {
  const base = 1_000_000;
  const config = { ...schedule, startedAt: base };
  assert.equal(calculateTimekeeper({ schedule: config, now: base + 60_000 }).phase, "導入・入室");
  const drawing = calculateTimekeeper({ schedule: config, now: base + 10 * 60_000, drawnCount: 7 });
  assert.equal(drawing.phase, "抽選");
  assert.equal(drawing.targetDraws, 15);
  const late = calculateTimekeeper({ schedule: config, now: base + 18 * 60_000, drawnCount: 15 });
  assert.equal(late.shouldSuggestRanking, true);
  const ranking = calculateTimekeeper({ schedule: config, status: "ranking", rankingStartedAt: base + 18 * 60_000, now: base + 20 * 60_000 });
  assert.equal(ranking.phase, "ランキング・景品発表");
  assert.equal(ranking.phaseRemainingMs, 8 * 60_000);
});

test("formats durations", () => assert.equal(formatDuration(61_000), "1:01"));
