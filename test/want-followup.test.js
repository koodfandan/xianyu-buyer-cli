import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWantBudgetSuggestions,
  buildWantFollowUpQuestions,
  parseWantIntent
} from "../src/lib/want-clean.js";

test("want follow-up questions guide incomplete buyer requests", () => {
  const suggestions = buildWantBudgetSuggestions([
    { price: 4399, recommendation: "继续观察" },
    { price: 4599, recommendation: "继续观察" },
    { price: 4699, recommendation: "优先联系" }
  ]);
  const intent = parseWantIntent("我想买一台手机");
  const questions = buildWantFollowUpQuestions(intent, suggestions);

  assert.ok(questions.length >= 3);
  assert.ok(questions.some((item) => item.question.includes("预算")));
  assert.ok(questions.some((item) => item.question.includes("哪一代")));
  assert.ok(questions.some((item) => item.question.includes("容量")));
  assert.ok(questions.every((item) => Array.isArray(item.options) && item.options.length >= 1));
});
