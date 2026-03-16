import test from "node:test";
import assert from "node:assert/strict";
import { buildWantBudgetSuggestions, buildWantCommandSuggestions, parseWantIntent } from "../src/lib/want-clean.js";

test("parseWantIntent extracts phone intent and missing budget guidance", () => {
  const intent = parseWantIntent("我想买一台自用的 iPhone 15 手机");

  assert.equal(intent.category, "phone");
  assert.equal(intent.keyword, "iPhone 15");
  assert.equal(intent.mode, "find");
  assert.equal(intent.suggestedPreset, "self-use");
  assert.ok(intent.missing.includes("budget"));
  assert.ok(intent.missing.includes("capacity"));
});

test("want helper builds budget and command suggestions for incomplete requests", () => {
  const suggestions = buildWantBudgetSuggestions([
    { price: 4399, recommendation: "继续观察" },
    { price: 4599, recommendation: "继续观察" },
    { price: 4699, recommendation: "优先联系" }
  ]);
  const intent = parseWantIntent("想买一台手机");
  const commands = buildWantCommandSuggestions(intent, suggestions);

  assert.ok(suggestions.length >= 2);
  assert.ok(commands.length >= 2);
  assert.ok(commands.some((item) => item.command.includes("want")));
});
