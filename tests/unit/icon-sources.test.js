import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const readJson = (path) => JSON.parse(fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const sources = readJson("scripts/icon-sources.json");

test("icon-sources.json entries are well-formed", () => {
  for (const [key, entry] of Object.entries(sources)) {
    assert.match(key, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `invalid iconKey ${key}`);
    assert.notEqual(key, "placeholder");
    assert.ok(["core", "category", "legacy"].includes(entry.zip), `${key}: unknown zip ${entry.zip}`);
    assert.equal(typeof entry.name, "string");
    assert.ok(entry.name.length > 0, `${key}: name is empty`);
  }
});

test("every topic iconKey has an official icon source", () => {
  for (const file of ["public/samples/topics.pool.json", "public/samples/topics.sample.json"]) {
    for (const { iconKey } of readJson(file)) {
      assert.ok(Object.hasOwn(sources, iconKey), `${file}: ${iconKey} is missing from scripts/icon-sources.json`);
    }
  }
});
