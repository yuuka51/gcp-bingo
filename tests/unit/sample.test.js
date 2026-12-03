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

const readJson = (name) => JSON.parse(fs.readFileSync(new URL(`../../public/samples/${name}`, import.meta.url), "utf8"));

test("topic pool has 40 to 60 valid entries with unique ids and icon keys", () => {
  const pool = readJson("topics.pool.json");
  assert.ok(pool.length >= 40 && pool.length <= 60, `pool size ${pool.length}`);
  assert.equal(new Set(pool.map(({ id }) => id)).size, pool.length);
  assert.equal(new Set(pool.map(({ iconKey }) => iconKey)).size, pool.length);
  assert.doesNotThrow(() => parseTopics(JSON.stringify(pool.slice(0, 30))));
});

test("topic pool contains every sample topic", () => {
  const poolIds = new Set(readJson("topics.pool.json").map(({ id }) => id));
  for (const { id } of readJson("topics.sample.json")) assert.ok(poolIds.has(id), `${id} is missing from the pool`);
});

test("every pool iconKey is listed in docs/icons.md", () => {
  const docs = fs.readFileSync(new URL("../../docs/icons.md", import.meta.url), "utf8");
  for (const { iconKey } of readJson("topics.pool.json")) {
    assert.ok(docs.includes(`| ${iconKey} | \`${iconKey}.svg\` |`), `${iconKey} is missing from docs/icons.md`);
  }
});
