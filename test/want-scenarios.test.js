import test from "node:test";
import assert from "node:assert/strict";
import { buildWantScenarioCommand, listWantScenarioSeeds, parseWantIntent } from "../src/lib/want-clean.js";

test("want scenario seeds cover trust, value, and freshness routes", () => {
  const intent = parseWantIntent("我想买一台手机");
  const seeds = listWantScenarioSeeds(intent);

  assert.equal(seeds.length, 3);
  assert.ok(seeds.some((item) => item.presetKey === "safe-buy"));
  assert.ok(seeds.some((item) => item.presetKey === "good-value"));
  assert.ok(seeds.some((item) => item.presetKey === "fresh-watch"));
});

test("want scenario command falls back to want flow for vague requests", () => {
  const intent = parseWantIntent("我想买一台手机");
  const command = buildWantScenarioCommand({ presetKey: "safe-buy" }, intent);

  assert.match(command, /want/);
  assert.match(command, /自用/);
});
