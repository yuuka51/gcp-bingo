import test from "node:test";
import assert from "node:assert/strict";
import { inspectTopics, parseTopics, TopicValidationError } from "../../public/js/lib/topics.js";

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
