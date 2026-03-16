import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhoneItem } from "../src/normalizers/phone-clean.js";

test("normalizePhoneItem extracts key fields from normal Chinese text", () => {
  const item = normalizePhoneItem({
    itemId: "t1",
    title: "iPhone 15 128G 黑色 国行 无拆无修",
    description: "电池92，支持同城当面验机，箱说全",
    price: 4500,
    publishTime: "2026-03-15T10:00:00.000Z",
    sellerName: "tester",
    imageCount: 5
  });

  assert.equal(item.normalizedFields.brand, "Apple");
  assert.equal(item.normalizedFields.model, "iPhone 15");
  assert.equal(item.normalizedFields.capacity, "128G");
  assert.equal(item.normalizedFields.color, "\u9ed1\u8272");
  assert.equal(item.normalizedFields.version, "\u56fd\u884c");
  assert.equal(item.normalizedFields.batteryHealth, 92);
  assert.equal(item.normalizedFields.repairHistory, "none");
  assert.equal(item.normalizedFields.accessories, "included");
  assert.equal(item.normalizedFields.faceToFaceCheck, true);
});
