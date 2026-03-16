import {
  normalizeReviewResult,
  reviewResultGroup,
  reviewResultWeight
} from "../lib/watch-feedback.js";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function roundPercent(value) {
  return Math.round(value * 10) / 10;
}

function buildRecentPrices(observations, currentPrice) {
  return [...observations.map((entry) => entry.price), currentPrice].slice(-4);
}

function countTrailingDrops(prices) {
  let count = 0;
  for (let index = prices.length - 1; index > 0; index -= 1) {
    if (prices[index] < prices[index - 1]) {
      count += 1;
      continue;
    }
    break;
  }
  return count;
}

function uniq(values) {
  return [...new Set(values)];
}

function buildHistorySummary({
  observationCount,
  previousPrice,
  deltaFromPrevious,
  deltaPercent,
  minPrice,
  maxPrice,
  atHistoricalLow,
  consecutiveDrops
}) {
  if (previousPrice === null) {
    return "\u9996\u6b21\u8fdb\u5165\u76d1\u63a7\uff0c\u6682\u65e0\u5386\u53f2\u4ef7\u683c\u3002";
  }

  const parts = [`\u8fd1 ${observationCount} \u6b21\u89c2\u5bdf`];
  if (deltaFromPrevious > 0) {
    parts.push(`\u8f83\u4e0a\u6b21\u964d ${deltaFromPrevious} (${deltaPercent}%)`);
  } else if (deltaFromPrevious < 0) {
    parts.push(`\u8f83\u4e0a\u6b21\u6da8 ${Math.abs(deltaFromPrevious)} (${Math.abs(deltaPercent)}%)`);
  } else {
    parts.push("\u8f83\u4e0a\u6b21\u6301\u5e73");
  }

  parts.push(`\u533a\u95f4 ${minPrice} - ${maxPrice}`);
  if (atHistoricalLow) {
    parts.push("\u5f53\u524d\u5904\u4e8e\u5386\u53f2\u4f4e\u4f4d");
  }
  if (consecutiveDrops >= 2) {
    parts.push(`\u8fde\u7eed ${consecutiveDrops} \u6b21\u964d\u4ef7`);
  }

  return `${parts.join("\uff0c")}\u3002`;
}

export function buildPriceHistorySignal(item, runs = []) {
  const observations = runs
    .map((run) => {
      const matched = (run.snapshot ?? []).find((entry) => entry.itemId === item.itemId);
      if (!matched) {
        return null;
      }

      return {
        runAt: run.runAt,
        price: matched.price
      };
    })
    .filter(Boolean)
    .sort((left, right) => new Date(left.runAt) - new Date(right.runAt));

  const previousPrice = observations.length > 0 ? observations[observations.length - 1].price : null;
  const allPrices = [...observations.map((entry) => entry.price), item.price];
  const observationCount = allPrices.length;
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const avgPreviousPrice = observations.length > 0
    ? average(observations.map((entry) => entry.price))
    : item.price;
  const deltaFromPrevious = previousPrice === null ? 0 : previousPrice - item.price;
  const deltaPercent = previousPrice === null || previousPrice === 0
    ? 0
    : roundPercent((deltaFromPrevious / previousPrice) * 100);
  const recentPrices = buildRecentPrices(observations, item.price);
  const consecutiveDrops = countTrailingDrops([...observations.map((entry) => entry.price), item.price]);
  const atHistoricalLow = item.price <= minPrice;

  let score = 50;
  let level = "no-history";
  let label = "\u5386\u53f2\u4e0d\u8db3";

  if (previousPrice === null) {
    score = 58;
    level = "first-seen";
    label = "\u9996\u6b21\u8fdb\u5165\u76d1\u63a7";
  } else if (deltaFromPrevious > 0) {
    score += clamp(deltaPercent * 2.4, 6, 24);
    level = "price-drop";
    label = `\u8f83\u4e0a\u6b21\u964d\u4ef7 ${deltaFromPrevious}`;
  } else if (deltaFromPrevious < 0) {
    score -= clamp(Math.abs(deltaPercent) * 2.1, 6, 22);
    level = "rebound";
    label = `\u8f83\u4e0a\u6b21\u6da8\u4ef7 ${Math.abs(deltaFromPrevious)}`;
  } else if (atHistoricalLow) {
    score += 8;
    level = "stable-low";
    label = "\u7ef4\u6301\u5386\u53f2\u4f4e\u4f4d";
  } else {
    level = "stable";
    label = "\u4ef7\u683c\u57fa\u672c\u7a33\u5b9a";
  }

  if (atHistoricalLow && previousPrice !== null) {
    score += 8;
  }
  if (consecutiveDrops >= 2) {
    score += 6;
  }
  if (observations.length >= 3 && item.price > avgPreviousPrice * 1.04) {
    score -= 8;
  }

  return {
    score: Math.round(clamp(score, 20, 95)),
    level,
    label,
    summary: buildHistorySummary({
      observationCount,
      previousPrice,
      deltaFromPrevious,
      deltaPercent,
      minPrice,
      maxPrice,
      atHistoricalLow,
      consecutiveDrops
    }),
    observationCount,
    previousPrice,
    minPrice,
    maxPrice,
    avgPreviousPrice: Math.round(avgPreviousPrice),
    deltaFromPrevious,
    deltaPercent,
    consecutiveDrops,
    atHistoricalLow,
    recentPrices
  };
}

function featureLabel(featureKey) {
  if (featureKey.startsWith("tag:")) {
    return featureKey.slice(4);
  }

  if (featureKey.startsWith("freshness:")) {
    const level = featureKey.slice("freshness:".length);
    const labels = {
      "just-listed": "\u521a\u521a\u53d1\u5e03",
      fresh: "\u4eca\u5929\u65b0\u53d1",
      today: "24\u5c0f\u65f6\u5185",
      recent: "\u8fd13\u5929",
      stale: "\u53d1\u5e03\u65f6\u95f4\u8f83\u4e45",
      unknown: "\u53d1\u5e03\u65f6\u95f4\u672a\u77e5"
    };
    return labels[level] ?? level;
  }

  if (featureKey.startsWith("urgency:")) {
    const level = featureKey.slice("urgency:".length);
    const labels = {
      strong: "\u6025\u5356\u4fe1\u53f7\u5f3a",
      possible: "\u7591\u4f3c\u6025\u5356",
      none: "\u672a\u89c1\u660e\u663e\u6025\u5356"
    };
    return labels[level] ?? level;
  }

  if (featureKey.startsWith("history:")) {
    const level = featureKey.slice("history:".length);
    const labels = {
      "first-seen": "\u9996\u6b21\u8fdb\u5165\u76d1\u63a7",
      "price-drop": "\u8fd1\u671f\u964d\u4ef7",
      rebound: "\u4ef7\u683c\u56de\u5f39",
      "stable-low": "\u7ef4\u6301\u5386\u53f2\u4f4e\u4f4d",
      stable: "\u4ef7\u683c\u57fa\u672c\u7a33\u5b9a",
      "no-history": "\u5386\u53f2\u4e0d\u8db3"
    };
    return labels[level] ?? level;
  }

  if (featureKey.startsWith("opportunity:")) {
    return featureKey.slice("opportunity:".length);
  }

  if (featureKey === "seller:strong") {
    return "\u5356\u5bb6\u900f\u660e\u5ea6\u9ad8";
  }
  if (featureKey === "seller:weak") {
    return "\u5356\u5bb6\u900f\u660e\u5ea6\u4f4e";
  }
  if (featureKey === "value:strong") {
    return "\u4ef7\u683c\u4f18\u52bf\u8f83\u5f3a";
  }
  if (featureKey === "value:weak") {
    return "\u4ef7\u683c\u4f18\u52bf\u8f83\u5f31";
  }

  return featureKey;
}

function featureAdjustment(stats) {
  const effective = stats.positive + stats.negative;
  if (effective === 0) {
    return 0;
  }

  const reliability = Math.min(1, effective / 3);
  const averageWeight = stats.weightSum / effective;
  const evidenceRate = stats.evidenceBacked / effective;
  const evidenceFactor = 0.9 + evidenceRate * 0.2;
  return clamp(averageWeight * 12 * reliability * evidenceFactor, -10, 10);
}

function evidenceSupportLabel(evidenceRate) {
  if (evidenceRate >= 0.7) {
    return "\u6838\u9a8c\u652f\u6491\u5f3a";
  }
  if (evidenceRate >= 0.4) {
    return "\u90e8\u5206\u6838\u9a8c\u652f\u6491";
  }
  if (evidenceRate > 0) {
    return "\u6838\u9a8c\u652f\u6491\u5f31";
  }
  return "\u6682\u65e0\u6838\u9a8c\u652f\u6491";
}

function findReviewedAlert(historyRuns, feedbackEntry) {
  for (const run of historyRuns) {
    if (feedbackEntry.runAt && run.runAt !== feedbackEntry.runAt) {
      continue;
    }

    const alert = (run.diff?.alertItems ?? []).find((item) => item.itemId === feedbackEntry.itemId);
    if (alert) {
      return alert;
    }
  }

  for (const run of historyRuns) {
    const alert = (run.diff?.alertItems ?? []).find((item) => item.itemId === feedbackEntry.itemId);
    if (alert) {
      return alert;
    }
  }

  return null;
}

export function buildAdaptiveFeatureKeys(assessment) {
  const features = [];

  for (const tag of assessment.opportunity?.tags ?? []) {
    features.push(`tag:${tag}`);
  }

  if (assessment.freshness?.level) {
    features.push(`freshness:${assessment.freshness.level}`);
  }
  if (assessment.urgency?.level) {
    features.push(`urgency:${assessment.urgency.level}`);
  }
  if (assessment.opportunity?.level) {
    features.push(`opportunity:${assessment.opportunity.level}`);
  }
  if (assessment.priceHistory?.level) {
    features.push(`history:${assessment.priceHistory.level}`);
  }

  const sellerTrust = assessment.opportunity?.subscores?.sellerTrust;
  if (typeof sellerTrust === "number") {
    if (sellerTrust >= 78) {
      features.push("seller:strong");
    } else if (sellerTrust <= 50) {
      features.push("seller:weak");
    }
  }

  const valueScore = assessment.opportunity?.subscores?.value;
  if (typeof valueScore === "number") {
    if (valueScore >= 70) {
      features.push("value:strong");
    } else if (valueScore <= 45) {
      features.push("value:weak");
    }
  }

  return uniq(features);
}

export function buildFeedbackModel(historyRuns = [], feedbackEntries = []) {
  const featureStats = new Map();

  for (const entry of feedbackEntries) {
    const normalizedResult = normalizeReviewResult(entry.result) ?? entry.result;
    const reviewedAlert = findReviewedAlert(historyRuns, entry);
    const features = reviewedAlert?.feedbackFeatures ?? [];

    for (const feature of features) {
      const bucket = featureStats.get(feature) ?? {
        positive: 0,
        negative: 0,
        neutral: 0,
        evidenceBacked: 0,
        weightSum: 0,
        counts: {}
      };
      const group = reviewResultGroup(normalizedResult);
      if (group === "positive") {
        bucket.positive += 1;
      } else if (group === "negative") {
        bucket.negative += 1;
      } else {
        bucket.neutral += 1;
      }
      if ((entry.evidence?.length ?? 0) > 0) {
        bucket.evidenceBacked += 1;
      }
      bucket.weightSum += reviewResultWeight(normalizedResult, entry.reasons, entry.evidence);
      bucket.counts[normalizedResult] = (bucket.counts[normalizedResult] ?? 0) + 1;
      featureStats.set(feature, bucket);
    }
  }

  const scoredFeatures = [...featureStats.entries()]
    .map(([key, stats]) => ({
      key,
      label: featureLabel(key),
      positive: stats.positive,
      negative: stats.negative,
      neutral: stats.neutral,
      effective: stats.positive + stats.negative,
      evidenceBacked: stats.evidenceBacked,
      evidenceRate: stats.positive + stats.negative > 0
        ? Math.round((stats.evidenceBacked / (stats.positive + stats.negative)) * 100)
        : 0,
      evidenceLabel: evidenceSupportLabel(
        stats.positive + stats.negative > 0
          ? stats.evidenceBacked / (stats.positive + stats.negative)
          : 0
      ),
      counts: stats.counts,
      adjustment: Math.round(featureAdjustment(stats) * 10) / 10
    }))
    .sort((left, right) => Math.abs(right.adjustment) - Math.abs(left.adjustment));

  return {
    featureStats,
    scoredFeatures,
    positiveSignals: scoredFeatures.filter((item) => item.adjustment > 1.5).slice(0, 3),
    negativeSignals: scoredFeatures.filter((item) => item.adjustment < -1.5).slice(0, 3),
    evidenceBackedSignals: scoredFeatures.filter((item) => item.evidenceRate >= 50 && Math.abs(item.adjustment) > 1.5).slice(0, 3),
    weakEvidenceSignals: scoredFeatures.filter((item) => item.evidenceRate < 50 && Math.abs(item.adjustment) > 1.5).slice(0, 3)
  };
}

export function buildFeedbackSignal(assessment, feedbackModel) {
  const feedbackFeatures = assessment.feedbackFeatures ?? buildAdaptiveFeatureKeys(assessment);
  const matchedFeatures = [];
  let score = 50;

  for (const feature of feedbackFeatures) {
    const stats = feedbackModel.featureStats.get(feature);
    if (!stats) {
      continue;
    }

      const effective = stats.positive + stats.negative;
      if (effective === 0) {
        continue;
      }

      const adjustment = Math.round(featureAdjustment(stats) * 10) / 10;
      score += adjustment;
      matchedFeatures.push({
        key: feature,
        label: featureLabel(feature),
        positive: stats.positive,
        negative: stats.negative,
        effective,
        evidenceBacked: stats.evidenceBacked,
        evidenceRate: Math.round((stats.evidenceBacked / effective) * 100),
        evidenceLabel: evidenceSupportLabel(stats.evidenceBacked / effective),
        adjustment
      });
  }

  matchedFeatures.sort((left, right) => Math.abs(right.adjustment) - Math.abs(left.adjustment));
  score = Math.round(clamp(score, 25, 75));
  const totalEffective = matchedFeatures.reduce((sum, item) => sum + item.effective, 0);
  const totalEvidence = matchedFeatures.reduce((sum, item) => sum + item.evidenceBacked, 0);
  const supportRate = totalEffective > 0 ? totalEvidence / totalEffective : 0;
  const supportLabel = evidenceSupportLabel(supportRate);

  if (matchedFeatures.length === 0) {
    return {
      score: 50,
      level: "neutral",
      label: "\u6682\u65e0\u590d\u76d8\u5b66\u4e60\u4fe1\u53f7",
      summary: "\u8fd8\u6ca1\u6709\u8db3\u591f\u7684\u590d\u76d8\u8bb0\u5f55\u53ef\u7528\u4e8e\u4fee\u6b63\u6392\u5e8f\u3002",
      evidenceSupportRate: 0,
      evidenceSupportLabel: "\u6682\u65e0\u6838\u9a8c\u652f\u6491",
      evidenceSupportSummary: "\u8fd8\u6ca1\u6709\u53ef\u7528\u7684\u6838\u9a8c\u590d\u76d8\u3002",
      matchedFeatures: []
    };
  }

  if (score >= 56) {
    return {
      score,
      level: "positive",
      label: "\u5386\u53f2\u7c7b\u4f3c\u4fe1\u53f7\u66f4\u5e38\u547d\u4e2d",
      summary: `\u6b63\u5411\u4fe1\u53f7\uff1a${matchedFeatures.slice(0, 2).map((item) => item.label).join(" / ")}\u3002`,
      evidenceSupportRate: Math.round(supportRate * 100),
      evidenceSupportLabel: supportLabel,
      evidenceSupportSummary: `\u5b66\u4e60\u4f9d\u636e\uff1a${supportLabel}\u3002`,
      matchedFeatures: matchedFeatures.slice(0, 3)
    };
  }

  if (score <= 44) {
    return {
      score,
      level: "negative",
      label: "\u5386\u53f2\u7c7b\u4f3c\u4fe1\u53f7\u8bef\u62a5\u504f\u591a",
      summary: `\u504f\u8c28\u614e\uff1a${matchedFeatures.slice(0, 2).map((item) => item.label).join(" / ")}\u3002`,
      evidenceSupportRate: Math.round(supportRate * 100),
      evidenceSupportLabel: supportLabel,
      evidenceSupportSummary: `\u5b66\u4e60\u4f9d\u636e\uff1a${supportLabel}\u3002`,
      matchedFeatures: matchedFeatures.slice(0, 3)
    };
  }

  return {
    score,
    level: "mixed",
    label: "\u5386\u53f2\u590d\u76d8\u4fe1\u53f7\u4e2d\u6027",
    summary: `\u4ee5\u4e0b\u4fe1\u53f7\u5f71\u54cd\u4e86\u6392\u5e8f\uff1a${matchedFeatures.slice(0, 2).map((item) => item.label).join(" / ")}\u3002`,
    evidenceSupportRate: Math.round(supportRate * 100),
    evidenceSupportLabel: supportLabel,
    evidenceSupportSummary: `\u5b66\u4e60\u4f9d\u636e\uff1a${supportLabel}\u3002`,
    matchedFeatures: matchedFeatures.slice(0, 3)
  };
}

export function buildWatchPriorityScore(assessment) {
  const historyScore = assessment.priceHistory?.score ?? 50;
  const feedbackScore = assessment.feedbackSignal?.score ?? 50;
  return Math.round(
    assessment.opportunity.score * 0.74 +
    historyScore * 0.16 +
    feedbackScore * 0.1
  );
}
