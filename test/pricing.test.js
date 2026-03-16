import test from "node:test";
import assert from "node:assert/strict";
import { getAllItems } from "../src/adapters/sample-adapter.js";
import { normalizePhoneItem, normalizePhoneItems } from "../src/normalizers/phone-clean.js";
import { buildPriceBaseline } from "../src/rules/pricing-clean.js";

test("buildPriceBaseline returns weak baseline for small comparable sample", () => {
  const items = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-black-a"));
  const baseline = buildPriceBaseline(target, items);

  assert.equal(baseline.sampleSize, 7);
  assert.equal(baseline.weak, true);
  assert.deepEqual(baseline.priceRange, [4499, 4849]);
});

test("buildPriceBaseline identifies expensive listing as high priced", () => {
  const items = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-high-f"));
  const baseline = buildPriceBaseline(target, items);

  assert.equal(baseline.priceLevel, "\u504f\u9ad8");
});
