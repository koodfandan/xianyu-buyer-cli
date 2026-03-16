import test from "node:test";
import assert from "node:assert/strict";
import { buildPriceHistorySignal, buildWatchPriorityScore } from "../src/services/watch-history.js";

test("buildPriceHistorySignal highlights recent price drops", () => {
  const item = {
    itemId: "watch-item-1",
    price: 4499
  };
  const runs = [
    {
      runAt: "2026-03-14T08:00:00.000Z",
      snapshot: [{ itemId: "watch-item-1", price: 4699 }]
    },
    {
      runAt: "2026-03-15T08:00:00.000Z",
      snapshot: [{ itemId: "watch-item-1", price: 4599 }]
    }
  ];

  const signal = buildPriceHistorySignal(item, runs);

  assert.equal(signal.level, "price-drop");
  assert.equal(signal.deltaFromPrevious, 100);
  assert.equal(signal.minPrice, 4499);
  assert.equal(signal.observationCount, 3);
  assert.ok(signal.score > 60);
  assert.match(signal.summary, /较上次降 100/);
});

test("buildWatchPriorityScore folds history into watch ranking", () => {
  const baselineAssessment = {
    opportunity: {
      score: 70
    },
    priceHistory: {
      score: 80
    }
  };

  assert.equal(buildWatchPriorityScore(baselineAssessment), 72);
});

