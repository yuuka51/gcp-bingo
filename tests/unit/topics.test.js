import test from "node:test";
import assert from "node:assert/strict";
import { inspectTopics, parseTopics, pickTopics, TopicValidationError } from "../../public/js/lib/topics.js";

const topics = (count = 24) => Array.from({ length: count }, (_, index) => ({
  id: `topic-${index}`,
  name: `Topic ${index}`,
  desc: "Description",
  iconKey: `icon-${index}`,
}));

test("accepts 24 through 100 valid topics", () => {
  assert.equal(parseTopics(JSON.stringify(topics(24))).length, 24);
  assert.equal(parseTopics(JSON.stringify(topics(100))).length, 100);
});

test("reports malformed JSON and missing fields with positions", () => {
  assert.match(inspectTopics("[").errors[0], /JSON/);
  const result = inspectTopics([{ id: "only-id" }]);
  assert.ok(result.errors.some((error) => error.includes("1件目") && error.includes("name")));
});

test("rejects count, duplicates, field lengths, and UTF-8 size", () => {
  assert.throws(() => parseTopics(topics(23)), TopicValidationError);
  const duplicate = topics();
  duplicate[1].id = duplicate[0].id;
  assert.ok(inspectTopics(duplicate).errors.some((error) => error.includes("重複")));
  const longName = topics();
  longName[0].name = "x".repeat(81);
  assert.ok(inspectTopics(longName).errors.some((error) => error.includes("80文字")));
  const oversized = topics();
  oversized[0].extra = "あ".repeat(90_000);
  assert.ok(inspectTopics(oversized).errors.some((error) => error.includes("256 KiB")));
});

test("pickTopics returns the requested number of distinct topics from the pool", () => {
  const pool = topics(42);
  const picked = pickTopics(pool, 30);
  assert.equal(picked.length, 30);
  assert.equal(new Set(picked.map(({ id }) => id)).size, 30);
  assert.ok(picked.every((topic) => pool.includes(topic)));
});

test("pickTopics picks 30 topics by default", () => {
  assert.equal(pickTopics(topics(42)).length, 30);
});

test("pickTopics rejects a pool smaller than the requested count", () => {
  assert.throws(() => pickTopics(topics(29), 30), /30件以上/);
  assert.throws(() => pickTopics(null, 30), /30件以上/);
});

test("pickTopics gives the same result for the same random sequence and does not mutate the pool", () => {
  const pool = topics(42);
  const snapshot = pool.map(({ id }) => id);
  const sequence = () => { let seed = 7; return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; };
  const first = pickTopics(pool, 30, sequence());
  const second = pickTopics(pool, 30, sequence());
  assert.deepEqual(first.map(({ id }) => id), second.map(({ id }) => id));
  assert.deepEqual(pool.map(({ id }) => id), snapshot);
});

test("pickTopics can return different selections when the random source differs", () => {
  const pool = topics(60);
  const ascending = pickTopics(pool, 30, () => 0).map(({ id }) => id);
  const descending = pickTopics(pool, 30, () => 0.999).map(({ id }) => id);
  assert.notDeepEqual(ascending, descending);
});

test("a picked selection passes the same validation as manual registration", () => {
  assert.doesNotThrow(() => parseTopics(pickTopics(topics(42), 30)));
});
