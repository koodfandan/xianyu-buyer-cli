import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAdaptiveFeatureKeys,
  buildFeedbackModel,
  buildFeedbackSignal,
  buildPriceHistorySignal,
  buildWatchPriorityScore
} from "../src/services/watch-history-clean.js";

test("clean watch history signal summarizes price drops in buyer language", () => {
  const item = {
    itemId: "watch-clean-1",
    price: 4499
  };
  const runs = [
    {
      runAt: "2026-03-14T08:00:00.000Z",
      snapshot: [{ itemId: "watch-clean-1", price: 4699 }]
    },
    {
      runAt: "2026-03-15T08:00:00.000Z",
      snapshot: [{ itemId: "watch-clean-1", price: 4599 }]
    }
  ];

  const signal = buildPriceHistorySignal(item, runs);

  assert.equal(signal.level, "price-drop");
  assert.equal(signal.deltaFromPrevious, 100);
  assert.equal(signal.minPrice, 4499);
  assert.match(signal.summary, /\u8f83\u4e0a\u6b21\u964d 100/);
});

test("clean watch priority score includes feedback signal", () => {
  const assessment = {
    opportunity: { score: 70 },
    priceHistory: { score: 80 },
    feedbackSignal: { score: 50 }
  };

  assert.equal(buildWatchPriorityScore(assessment), 70);
});

test("feedback model and signal reward historically successful patterns", () => {
  const historyRuns = [
    {
      runAt: "2026-03-15T08:00:00.000Z",
      diff: {
        alertItems: [
          {
            itemId: "reviewed-hit",
            feedbackFeatures: [
              "tag:\u4ef7\u683c\u6709\u4f18\u52bf",
              "history:price-drop",
              "seller:strong"
            ]
          }
        ]
      }
    }
  ];
  const feedbackEntries = [
    {
      watchId: 1,
      itemId: "reviewed-hit",
      result: "deal",
      reasons: ["price-good", "condition-good"],
      runAt: "2026-03-15T08:00:00.000Z"
    }
  ];
  const model = buildFeedbackModel(historyRuns, feedbackEntries);
  const assessment = {
    opportunity: {
      level: "\u503c\u5f97\u8ddf\u8fdb",
      tags: ["\u4ef7\u683c\u6709\u4f18\u52bf"],
      subscores: {
        sellerTrust: 82,
        value: 75
      }
    },
    freshness: { level: "today" },
    urgency: { level: "none" },
    priceHistory: { level: "price-drop" }
  };

  const feedbackFeatures = buildAdaptiveFeatureKeys(assessment);
  const signal = buildFeedbackSignal({ ...assessment, feedbackFeatures }, model);

  assert.equal(model.positiveSignals[0].label, "\u4ef7\u683c\u6709\u4f18\u52bf");
  assert.equal(signal.level, "positive");
  assert.ok(signal.score > 50);
  assert.match(signal.label, /\u66f4\u5e38\u547d\u4e2d/);
});

test("feedback reasons can strengthen negative learning weight", () => {
  const historyRuns = [
    {
      runAt: "2026-03-15T08:00:00.000Z",
      diff: {
        alertItems: [
          {
            itemId: "reviewed-miss",
            feedbackFeatures: ["seller:weak", "tag:\u7591\u4f3c\u6025\u5356"]
          }
        ]
      }
    }
  ];
  const feedbackEntries = [
    {
      watchId: 1,
      itemId: "reviewed-miss",
      result: "seller-risk",
      reasons: ["seller-slow", "verification-failed"],
      runAt: "2026-03-15T08:00:00.000Z"
    }
  ];

  const model = buildFeedbackModel(historyRuns, feedbackEntries);
  const sellerWeak = model.negativeSignals.find((item) => item.key === "seller:weak");

  assert.ok(sellerWeak);
  assert.ok(sellerWeak.adjustment < 0);
  assert.ok(Math.abs(sellerWeak.adjustment) >= 3);
});

test("review evidence makes learned feedback more trustworthy", () => {
  const historyRuns = [
    {
      runAt: "2026-03-15T08:00:00.000Z",
      diff: {
        alertItems: [
          {
            itemId: "reviewed-risk",
            feedbackFeatures: ["seller:weak"]
          }
        ]
      }
    }
  ];

  const withoutEvidence = buildFeedbackModel(historyRuns, [
    {
      watchId: 1,
      itemId: "reviewed-risk",
      result: "seller-risk",
      reasons: ["seller-slow"],
      runAt: "2026-03-15T08:00:00.000Z"
    }
  ]);
  const withEvidence = buildFeedbackModel(historyRuns, [
    {
      watchId: 1,
      itemId: "reviewed-risk",
      result: "seller-risk",
      reasons: ["seller-slow"],
      evidence: ["serial-number", "inspection-report"],
      runAt: "2026-03-15T08:00:00.000Z"
    }
  ]);

  const withoutEvidenceSignal = withoutEvidence.negativeSignals.find((item) => item.key === "seller:weak");
  const withEvidenceSignal = withEvidence.negativeSignals.find((item) => item.key === "seller:weak");

  assert.ok(withoutEvidenceSignal);
  assert.ok(withEvidenceSignal);
  assert.ok(withEvidenceSignal.adjustment < withoutEvidenceSignal.adjustment);
});
