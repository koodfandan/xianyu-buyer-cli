import test from "node:test";
import assert from "node:assert/strict";
import { getAllItems } from "../src/adapters/sample-adapter.js";
import { normalizePhoneItem, normalizePhoneItems } from "../src/normalizers/phone-clean.js";
import { assessItem } from "../src/services/assessment-clean.js";
import { compareAssessments } from "../src/services/compare-clean.js";
import { renderAssess, renderCheap, renderCompare, renderFind, renderLatest, renderPick } from "../src/renderers/text-clean.js";

test("renderPick returns ranked human-readable output", () => {
  const universe = normalizePhoneItems(getAllItems());
  const candidates = ["ip15-128-black-a", "ip15-128-black-risk"]
    .map((id) => normalizePhoneItem(getAllItems().find((item) => item.itemId === id)))
    .map((item) => assessItem(item, universe));

  const output = renderPick("iPhone 15", candidates);
  assert.match(output, /#1/);
  assert.match(output, /\u603b\u89c8\uff1a/);
  assert.match(output, /\u6361\u6f0f\u4fe1\u53f7\uff1a/);
  assert.match(output, /\u7f6e\u4fe1\u5ea6\uff1a/);
  assert.match(output, /\u5356\u5bb6\u753b\u50cf\uff1a/);
  assert.match(output, /\u5b50\u5206\uff1a/);
  assert.match(output, /\u4e0a\u67b6\u65f6\u6548\uff1a/);
  assert.match(output, /\u98ce\u9669\uff1a\u4e25\u91cd/);
  assert.match(output, /\u5efa\u8bae\uff1a/);
  assert.match(output, /\u7406\u7531\uff1a/);
});

test("renderLatest returns buyer-friendly latest-first output", () => {
  const universe = normalizePhoneItems(getAllItems());
  const candidates = ["ip15-128-black-a", "ip15-128-black-risk", "ip15-128-blue-b"]
    .map((id) => normalizePhoneItem(getAllItems().find((item) => item.itemId === id)))
    .map((item) => assessItem(item, universe));

  const output = renderLatest("iPhone 15", candidates);
  assert.match(output, /最新优先结果：/);
  assert.match(output, /排序逻辑：先看最新候选/);
  assert.match(output, /发布时间：/);
  assert.match(output, /上架时效：/);
  assert.match(output, /建议：/);
});

test("renderFind emphasizes trust and value", () => {
  const universe = normalizePhoneItems(getAllItems());
  const candidates = ["ip15-128-black-a", "ip15-128-black-risk", "ip15-128-blue-b"]
    .map((id) => normalizePhoneItem(getAllItems().find((item) => item.itemId === id)))
    .map((item) => assessItem(item, universe));

  const output = renderFind("iPhone 15", candidates);
  assert.match(output, /快速找货：/);
  assert.match(output, /排序逻辑：先压住明显风险/);
  assert.match(output, /卖家画像：/);
  assert.match(output, /置信度：/);
});

test("renderCheap emphasizes lower price without ignoring risk", () => {
  const universe = normalizePhoneItems(getAllItems());
  const candidates = ["ip15-128-black-a", "ip15-128-black-risk", "ip15-128-blue-b"]
    .map((id) => normalizePhoneItem(getAllItems().find((item) => item.itemId === id)))
    .map((item) => assessItem(item, universe));

  const output = renderCheap("iPhone 15", candidates);
  assert.match(output, /低价优先：/);
  assert.match(output, /优先找相对便宜的货/);
  assert.match(output, /硬过滤：/);
  assert.match(output, /风险：严重/);
});

test("renderAssess prints decision sections", () => {
  const universe = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-black-a"));
  const assessment = assessItem(target, universe);
  const output = renderAssess(assessment);

  assert.match(output, /\u4ef7\u683c\u5224\u65ad/);
  assert.match(output, /\u6361\u6f0f\u4fe1\u53f7/);
  assert.match(output, /\u57fa\u7840\u5206\uff1a/);
  assert.match(output, /\u5356\u5bb6\u753b\u50cf\uff1a/);
  assert.match(output, /\u786c\u8fc7\u6ee4\uff1a/);
  assert.match(output, /\u98ce\u9669\u4fe1\u53f7/);
  assert.match(output, /\u5efa\u8bae\u8ffd\u95ee/);
});

test("renderAssess shows buyer-friendly labels for missing info and uncertainty", () => {
  const universe = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-black-risk"));
  const assessment = assessItem(target, universe);
  const output = renderAssess(assessment);

  assert.match(output, /\u7535\u6c60\u5065\u5eb7/);
  assert.match(output, /\u7ef4\u4fee\u60c5\u51b5/);
  assert.match(output, /\u53ef\u6bd4\u6837\u672c\u4e0d\u8db3/);
  assert.match(output, /\u5173\u952e\u4fe1\u606f\u7f3a\u5931\u8f83\u591a/);
});

test("renderCompare shows ranking and differences", () => {
  const universe = normalizePhoneItems(getAllItems());
  const assessments = ["ip15-128-black-a", "ip15-128-black-risk", "ip15-128-blue-b"]
    .map((id) => normalizePhoneItem(getAllItems().find((item) => item.itemId === id)))
    .map((item) => assessItem(item, universe));
  const result = compareAssessments(assessments);
  const output = renderCompare(result);

  assert.match(output, /\u9996\u9009\uff1a/);
  assert.match(output, /\u5173\u952e\u5dee\u5f02/);
  assert.match(output, /\u63a8\u8350\u987a\u5e8f/);
  assert.match(output, /\u9996\u9009\u539f\u56e0\uff1a/);
  assert.match(output, /\u66f4\u597d|\u66f4\u7a33\u5b9a|\u539f\u56e0/);
  assert.match(output, /\u7ef4\u4fee\u60c5\u51b5\uff1a/);
  assert.match(output, /\u7535\u6c60\u5065\u5eb7\uff1a/);
  assert.match(output, /\u672a\u77e5/);
});
