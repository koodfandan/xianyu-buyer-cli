import test from "node:test";
import assert from "node:assert/strict";
import { getAllItems } from "../src/adapters/sample-adapter.js";
import { normalizePhoneItem, normalizePhoneItems } from "../src/normalizers/phone-clean.js";
import { assessItem } from "../src/services/assessment-clean.js";

test("assessItem marks sparse risky listing as cautious", () => {
  const universe = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-black-risk"));
  const assessment = assessItem(target, universe);

  assert.equal(assessment.recommendation, "\u8c28\u614e\u8d2d\u4e70");
  assert.ok(assessment.riskFlags.some((flag) => flag.code === "RISK_PRICE_TOO_LOW"));
  assert.ok(assessment.riskFlags.some((flag) => flag.code === "RISK_BATTERY_UNKNOWN"));
  assert.ok(assessment.opportunity.confidenceScore < 55);
  assert.ok(assessment.opportunity.hardBlocks.length > 0);
});

test("assessItem keeps clean listing in observe state when baseline is weak", () => {
  const universe = normalizePhoneItems(getAllItems());
  const target = normalizePhoneItem(getAllItems().find((item) => item.itemId === "ip15-128-black-a"));
  const assessment = assessItem(target, universe);

  assert.equal(assessment.recommendation, "\u7ee7\u7eed\u89c2\u5bdf");
  assert.ok(assessment.uncertaintyFlags.includes("UNCERTAIN_SAMPLE_LOW"));
  assert.equal(assessment.riskFlags.length, 0);
});

test("assessItem captures urgency and freshness for promising new listings", () => {
  const now = new Date();
  const publishTime = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const target = normalizePhoneItem({
    itemId: "urgent-fresh-phone",
    url: "https://example.com/urgent-fresh-phone",
    title: "iPhone 15 128G \u56fd\u884c \u4f4e\u4ef7\u6025\u51fa",
    price: 4520,
    description: "\u6362\u673a\u6025\u51fa\uff0c\u4eca\u5929\u51fa\uff0c\u652f\u6301\u5f53\u9762\u9a8c\u673a\uff0c\u7535\u6c60 95\uff0c\u65e0\u62c6\u65e0\u4fee\u3002",
    publishTime,
    sellerName: "\u6025\u51fa\u5356\u5bb6",
    imageCount: 8,
    normalizedFields: {
      brand: "Apple",
      model: "iPhone 15",
      capacity: "128G",
      color: "\u9ed1\u8272",
      version: "\u56fd\u884c",
      batteryHealth: 95,
      repairHistory: "none",
      screenCondition: "\u826f\u597d",
      accessories: "included",
      faceToFaceCheck: true
    }
  });
  const universe = [
    target,
    normalizePhoneItem({ ...target, itemId: "peer-1", price: 4499 }),
    normalizePhoneItem({ ...target, itemId: "peer-2", price: 4550 }),
    normalizePhoneItem({ ...target, itemId: "peer-3", price: 4599 }),
    normalizePhoneItem({ ...target, itemId: "peer-4", price: 4620 }),
    normalizePhoneItem({ ...target, itemId: "peer-5", price: 4650 }),
    normalizePhoneItem({ ...target, itemId: "peer-6", price: 4680 }),
    normalizePhoneItem({ ...target, itemId: "peer-7", price: 4700 }),
    normalizePhoneItem({ ...target, itemId: "peer-8", price: 4720 }),
    normalizePhoneItem({ ...target, itemId: "peer-9", price: 4750 }),
    normalizePhoneItem({ ...target, itemId: "peer-10", price: 4780 }),
    normalizePhoneItem({ ...target, itemId: "peer-11", price: 4810 }),
    normalizePhoneItem({ ...target, itemId: "peer-12", price: 4840 }),
    normalizePhoneItem({ ...target, itemId: "peer-13", price: 4870 }),
    normalizePhoneItem({ ...target, itemId: "peer-14", price: 4900 })
  ];
  const assessment = assessItem(target, universe);

  assert.equal(assessment.freshness.level, "just-listed");
  assert.equal(assessment.urgency.level, "strong");
  assert.equal(assessment.opportunity.level, "\u9ad8\u4f18\u5148\u7ea7\u6361\u6f0f");
  assert.ok(assessment.opportunity.tags.includes("\u65b0\u4e0a\u67b6"));
  assert.ok(assessment.opportunity.tags.includes("\u7591\u4f3c\u6025\u5356"));
});

test("seller trust rewards transparent sellers with consistent disclosure", () => {
  const publishTime = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const transparentTarget = normalizePhoneItem({
    itemId: "seller-good-target",
    url: "https://example.com/seller-good-target",
    title: "iPhone 15 128G 国行 黑色",
    price: 4580,
    description: "支持当面验机，电池95，无拆无修，屏幕良好，配件在。",
    publishTime,
    sellerName: "透明卖家",
    imageCount: 8,
    sourceType: "sample",
    normalizedFields: {
      brand: "Apple",
      model: "iPhone 15",
      capacity: "128G",
      color: "黑色",
      version: "国行",
      batteryHealth: 95,
      repairHistory: "none",
      screenCondition: "良好",
      accessories: "included",
      faceToFaceCheck: true
    }
  });
  const opaqueTarget = normalizePhoneItem({
    itemId: "seller-bad-target",
    url: "https://example.com/seller-bad-target",
    title: "iPhone 15 128G 低价急出",
    price: 4560,
    description: "急出，便宜走。",
    publishTime,
    sellerName: "急出小店",
    imageCount: 2,
    sourceType: "sample",
    normalizedFields: {
      brand: "Apple",
      model: "iPhone 15",
      capacity: "128G",
      color: "黑色",
      version: "unknown",
      batteryHealth: "unknown",
      repairHistory: "unknown",
      screenCondition: "unknown",
      accessories: "unknown",
      faceToFaceCheck: false
    }
  });
  const universe = [
    transparentTarget,
    normalizePhoneItem({
      ...transparentTarget,
      itemId: "seller-good-peer-1",
      price: 4620,
      color: "蓝色"
    }),
    normalizePhoneItem({
      ...transparentTarget,
      itemId: "seller-good-peer-2",
      price: 4650,
      imageCount: 7
    }),
    opaqueTarget,
    normalizePhoneItem({
      ...opaqueTarget,
      itemId: "seller-bad-peer-1",
      price: 4520,
      description: "急走",
      imageCount: 1
    }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-1", sellerName: "其他卖家1", price: 4630 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-2", sellerName: "其他卖家2", price: 4680 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-3", sellerName: "其他卖家3", price: 4700 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-4", sellerName: "其他卖家4", price: 4720 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-5", sellerName: "其他卖家5", price: 4750 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-6", sellerName: "其他卖家6", price: 4780 }),
    normalizePhoneItem({ ...transparentTarget, itemId: "market-peer-7", sellerName: "其他卖家7", price: 4810 })
  ];

  const transparentAssessment = assessItem(transparentTarget, universe);
  const opaqueAssessment = assessItem(opaqueTarget, universe);

  assert.ok(
    transparentAssessment.opportunity.subscores.sellerTrust >
      opaqueAssessment.opportunity.subscores.sellerTrust
  );
  assert.equal(transparentAssessment.opportunity.sellerProfile.listingCount, 3);
  assert.equal(transparentAssessment.opportunity.sellerProfile.sameModelCount, 3);
  assert.ok(
    transparentAssessment.opportunity.sellerProfile.disclosureRate >
      opaqueAssessment.opportunity.sellerProfile.disclosureRate
  );
});

test("watch profile reacts more strongly to freshness than pick profile", () => {
  const freshTime = new Date(Date.now() - 20 * 60 * 1000).toISOString();
  const staleTime = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
  const target = normalizePhoneItem({
    itemId: "fresh-watch-phone",
    url: "https://example.com/fresh-watch-phone",
    title: "iPhone 15 128G 国行",
    price: 4550,
    description: "支持当面验机，电池 94，无拆无修，图片齐。",
    publishTime: freshTime,
    sellerName: "fresh seller",
    imageCount: 7,
    sourceType: "sample",
    normalizedFields: {
      brand: "Apple",
      model: "iPhone 15",
      capacity: "128G",
      color: "黑色",
      version: "国行",
      batteryHealth: 94,
      repairHistory: "none",
      screenCondition: "良好",
      accessories: "included",
      faceToFaceCheck: true
    }
  });
  const universe = [
    target,
    normalizePhoneItem({ ...target, itemId: "fresh-peer-1", price: 4620 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-2", price: 4680 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-3", price: 4720 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-4", price: 4760 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-5", price: 4810 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-6", price: 4850 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-7", price: 4890 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-8", price: 4920 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-9", price: 4960 }),
    normalizePhoneItem({ ...target, itemId: "fresh-peer-10", price: 4990 })
  ];

  const staleTarget = normalizePhoneItem({
    ...target,
    itemId: "stale-watch-phone",
    publishTime: staleTime
  });

  const pickFresh = assessItem(target, universe, { profile: "pick" });
  const pickStale = assessItem(staleTarget, universe, { profile: "pick" });
  const watchFresh = assessItem(target, universe, { profile: "watch" });
  const watchStale = assessItem(staleTarget, universe, { profile: "watch" });

  const pickGap = pickFresh.opportunity.score - pickStale.opportunity.score;
  const watchGap = watchFresh.opportunity.score - watchStale.opportunity.score;

  assert.equal(watchFresh.opportunity.profile, "watch");
  assert.ok(watchGap >= pickGap);
});
