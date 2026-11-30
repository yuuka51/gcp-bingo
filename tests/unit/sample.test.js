import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseTopics } from "../../public/js/lib/topics.js";

test("sample topic JSON contains 30 valid entries", () => {
  const source = fs.readFileSync(new URL("../../public/samples/topics.sample.json", import.meta.url), "utf8");
  const topics = parseTopics(source);
  assert.equal(topics.length, 30);
  assert.equal(new Set(topics.map(({ iconKey }) => iconKey)).size, 30);
});
