const URGENCY_RULES = [
  {
    pattern: /\u4f4e\u4ef7\u6025\u51fa|\u4fbf\u5b9c\u6025\u51fa|\u6025\u7528\u94b1|\u6025\u7f3a\u94b1/i,
    label: "\u4f4e\u4ef7\u6025\u51fa",
    score: 12
  },
  {
    pattern: /\u6025\u51fa|\u6025\u5356|\u6025\u8f6c|\u6025\u8d70|\u7740\u6025\u51fa/i,
    label: "\u7591\u4f3c\u6025\u5356",
    score: 9
  },
  {
    pattern: /\u5f53\u5929\u51fa|\u4eca\u5929\u51fa|\u4eca\u665a\u51fa|\u5c3d\u5feb\u51fa/i,
    label: "\u6025\u4e8e\u6210\u4ea4",
    score: 7
  },
  {
    pattern: /\u6362\u673a\u6025\u51fa|\u6bd5\u4e1a\u6025\u51fa|\u79bb\u5f00\u672c\u5730|\u51fa\u95f2\u7f6e/i,
    label: "\u51fa\u624b\u52a8\u673a\u660e\u786e",
    score: 5
  },
  {
    pattern: /\u53ef\u5c0f\u5200|\u53ef\u8c08|\u723d\u5feb|\u597d\u8bf4\u8bdd/i,
    label: "\u8bae\u4ef7\u7a7a\u95f4",
    score: 3
  }
];

export const RANKING_PROFILES = {
  pick: {
    fit: 24,
    value: 22,
    quality: 24,
    sellerTrust: 16,
    freshness: 8,
    urgency: 6
  },
  watch: {
    fit: 18,
    value: 20,
    quality: 22,
    sellerTrust: 15,
    freshness: 18,
    urgency: 7
  }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function uniq(values) {
  return [...new Set(values)];
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function countByLevel(riskFlags, level) {
  return riskFlags.filter((flag) => flag.level === level).length;
}

function parsePublishTime(publishTime) {
  const timestamp = Date.parse(publishTime);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function dominantValue(items, selector) {
  const counts = new Map();
  for (const item of items) {
    const value = selector(item);
    if (!value || value === "unknown") {
      continue;
    }
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  let winner = "";
  let winnerCount = -1;
  for (const [value, count] of counts.entries()) {
    if (count > winnerCount) {
      winner = value;
      winnerCount = count;
    }
  }

  return winner;
}

function baselineConfidenceScore(sampleSize) {
  if (sampleSize >= 20) {
    return 100;
  }
  if (sampleSize >= 12) {
    return 85;
  }
  if (sampleSize >= 8) {
    return 70;
  }
  if (sampleSize >= 5) {
    return 55;
  }
  if (sampleSize > 0) {
    return 40;
  }
  return 25;
}

function sourceConfidenceScore(sourceType) {
  switch (sourceType) {
    case "sample":
      return 92;
    case "manual":
      return 88;
    case "real-fixture":
      return 84;
    case "real":
      return 78;
    default:
      return 70;
  }
}

function evidenceConfidenceScore(item) {
  let score = 35;
  if (item.imageCount >= 8) {
    score += 25;
  } else if (item.imageCount >= 6) {
    score += 18;
  } else if (item.imageCount >= 4) {
    score += 10;
  } else {
    score -= 10;
  }

  if (item.descriptionLength >= 60) {
    score += 22;
  } else if (item.descriptionLength >= 30) {
    score += 14;
  } else if (item.descriptionLength >= 20) {
    score += 8;
  } else {
    score -= 10;
  }

  if (item.normalizedFields.faceToFaceCheck) {
    score += 10;
  }

  return clamp(score, 10, 100);
}

function fieldCoverageScore(missingFields) {
  return clamp(100 - missingFields.length * 18, 10, 100);
}

const SELLER_DISCLOSURE_FIELDS = [
  "batteryHealth",
  "repairHistory",
  "screenCondition",
  "version",
  "accessories"
];

function isKnownValue(value) {
  return value !== undefined && value !== null && value !== "" && value !== "unknown";
}

function sellerKey(item) {
  if (!item.sellerName) {
    return "";
  }

  const name = String(item.sellerName).trim().toLowerCase();
  if (!name || name === "unknown seller") {
    return "";
  }

  return name;
}

function disclosureRateForItem(item) {
  const knownFields = SELLER_DISCLOSURE_FIELDS.filter((field) => isKnownValue(item.normalizedFields[field]));
  return Math.round((knownFields.length / SELLER_DISCLOSURE_FIELDS.length) * 100);
}

function disclosureCountForItem(item) {
  return SELLER_DISCLOSURE_FIELDS.filter((field) => isKnownValue(item.normalizedFields[field])).length;
}

function buildSellerProfile(item, universe, missingFields) {
  const sellerId = sellerKey(item);
  const sellerItems = sellerId
    ? universe.filter((candidate) => sellerKey(candidate) === sellerId)
    : [item];
  const scopedItems = sellerItems.length > 0 ? sellerItems : [item];
  const sameModelItems = scopedItems.filter(
    (candidate) => candidate.normalizedFields.model === item.normalizedFields.model
  );
  const disclosureRates = scopedItems.map((candidate) => disclosureRateForItem(candidate));
  const faceToFaceRate = Math.round(
    average(scopedItems.map((candidate) => (candidate.normalizedFields.faceToFaceCheck ? 100 : 0)))
  );
  const avgImageCount = Math.round(average(scopedItems.map((candidate) => candidate.imageCount ?? 0)));
  const avgDescriptionLength = Math.round(
    average(scopedItems.map((candidate) => candidate.descriptionLength ?? 0))
  );
  const itemDisclosureRate = Math.round(
    (disclosureCountForItem(item) / SELLER_DISCLOSURE_FIELDS.length) * 100
  );

  return {
    sellerId,
    knownSeller: Boolean(sellerId),
    listingCount: scopedItems.length,
    sameModelCount: sameModelItems.length,
    disclosureRate: Math.round(average(disclosureRates)),
    itemDisclosureRate,
    faceToFaceRate,
    avgImageCount,
    avgDescriptionLength,
    missingFieldCount: missingFields.length
  };
}

function buildSellerEvidenceScore(profile) {
  let score = 35;

  if (profile.avgImageCount >= 8) {
    score += 24;
  } else if (profile.avgImageCount >= 6) {
    score += 17;
  } else if (profile.avgImageCount >= 4) {
    score += 10;
  } else {
    score -= 8;
  }

  if (profile.avgDescriptionLength >= 60) {
    score += 22;
  } else if (profile.avgDescriptionLength >= 35) {
    score += 15;
  } else if (profile.avgDescriptionLength >= 20) {
    score += 8;
  } else {
    score -= 8;
  }

  if (profile.sameModelCount >= 2) {
    score += 8;
  }

  return Math.round(clamp(score, 10, 100));
}

function buildSellerDisclosureScore(profile) {
  let score = 30 + profile.disclosureRate * 0.5 + profile.itemDisclosureRate * 0.2;

  if (profile.knownSeller) {
    score += 8;
  }
  if (profile.sameModelCount >= 2) {
    score += 6;
  }

  return Math.round(clamp(score, 10, 100));
}

function batteryQualityScore(value) {
  if (typeof value !== "number") {
    return 38;
  }
  if (value >= 95) {
    return 96;
  }
  if (value >= 90) {
    return 88;
  }
  if (value >= 85) {
    return 72;
  }
  return 55;
}

function repairQualityScore(value) {
  if (value === "none") {
    return 92;
  }
  if (value === "repaired") {
    return 45;
  }
  return 38;
}

function screenQualityScore(value) {
  if (!value || value === "unknown") {
    return 42;
  }
  if (/\u826f\u597d|\u5f88\u597d|\u6b63\u5e38/i.test(value)) {
    return 86;
  }
  if (/\u8f7b\u5fae|\u5c0f\u5212\u75d5|\u78e8\u635f/i.test(value)) {
    return 68;
  }
  return 58;
}

function accessoriesQualityScore(value) {
  if (!value || value === "unknown") {
    return 48;
  }
  if (value === "full" || value === "included") {
    return 88;
  }
  if (value === "box" || value === "cable") {
    return 74;
  }
  return 60;
}

function buildHardBlocks({ riskFlags, missingFields, priceLevel, confidenceScore }) {
  const critical = countByLevel(riskFlags, "critical");
  const high = countByLevel(riskFlags, "high");
  const blocks = [];

  if (critical > 0) {
    blocks.push({
      code: "BLOCK_CRITICAL_RISK",
      label: "\u5b58\u5728\u4e25\u91cd\u98ce\u9669",
      penalty: 28
    });
  }

  if (priceLevel === "\u504f\u4f4e" && missingFields.length >= 3) {
    blocks.push({
      code: "BLOCK_LOW_PRICE_LOW_DISCLOSURE",
      label: "\u4f4e\u4ef7\u4f46\u5173\u952e\u4fe1\u606f\u7f3a\u5931\u8fc7\u591a",
      penalty: 18
    });
  }

  if (high >= 3) {
    blocks.push({
      code: "BLOCK_TOO_MANY_HIGH_RISKS",
      label: "\u9ad8\u98ce\u9669\u4fe1\u53f7\u8fc7\u591a",
      penalty: 18
    });
  }

  if (priceLevel === "\u504f\u4f4e" && confidenceScore < 45) {
    blocks.push({
      code: "BLOCK_LOW_CONFIDENCE_LOW_PRICE",
      label: "\u4f4e\u4ef7\u4f46\u7f6e\u4fe1\u5ea6\u8fc7\u4f4e",
      penalty: 16
    });
  }

  return blocks;
}

export function buildFreshnessSignal(item, now = Date.now()) {
  const publishedAt = parsePublishTime(item.publishTime);
  if (publishedAt === null) {
    return {
      level: "unknown",
      label: "\u53d1\u5e03\u65f6\u95f4\u672a\u77e5",
      score: 0,
      hoursSincePublish: null,
      isNewArrival: false
    };
  }

  const hoursSincePublish = Math.max(0, (now - publishedAt) / (1000 * 60 * 60));
  if (hoursSincePublish <= 1) {
    return {
      level: "just-listed",
      label: "\u521a\u521a\u53d1\u5e03",
      score: 95,
      hoursSincePublish,
      isNewArrival: true
    };
  }
  if (hoursSincePublish <= 6) {
    return {
      level: "fresh",
      label: "\u4eca\u5929\u65b0\u53d1",
      score: 82,
      hoursSincePublish,
      isNewArrival: true
    };
  }
  if (hoursSincePublish <= 24) {
    return {
      level: "today",
      label: "24\u5c0f\u65f6\u5185",
      score: 68,
      hoursSincePublish,
      isNewArrival: true
    };
  }
  if (hoursSincePublish <= 72) {
    return {
      level: "recent",
      label: "\u8fd13\u5929",
      score: 48,
      hoursSincePublish,
      isNewArrival: false
    };
  }

  return {
    level: "stale",
    label: "\u53d1\u5e03\u65f6\u95f4\u8f83\u4e45",
    score: 30,
    hoursSincePublish,
    isNewArrival: false
  };
}

export function buildUrgencySignal(item) {
  const text = `${item.title ?? ""} ${item.description ?? ""} ${item.sellerName ?? ""}`;
  const matchedLabels = [];
  let rawScore = 0;

  for (const rule of URGENCY_RULES) {
    if (!rule.pattern.test(text)) {
      continue;
    }

    matchedLabels.push(rule.label);
    rawScore += rule.score;
  }

  const labels = uniq(matchedLabels);
  if (rawScore >= 15) {
    return {
      level: "strong",
      label: "\u6025\u5356\u4fe1\u53f7\u5f3a",
      rawScore,
      score: 68,
      matchedLabels: labels
    };
  }
  if (rawScore >= 6) {
    return {
      level: "possible",
      label: "\u7591\u4f3c\u6025\u5356",
      rawScore,
      score: 52,
      matchedLabels: labels
    };
  }

  return {
    level: "none",
    label: "\u672a\u89c1\u660e\u663e\u6025\u5356\u4fe1\u53f7",
    rawScore,
    score: 35,
    matchedLabels: labels
  };
}

export function buildConfidenceScore(item, baseline, missingFields) {
  const score = average([
    fieldCoverageScore(missingFields),
    baselineConfidenceScore(baseline.sampleSize),
    evidenceConfidenceScore(item),
    sourceConfidenceScore(item.sourceType)
  ]);

  return Math.round(clamp(score, 0, 100));
}

function buildFitScore(item, universe) {
  let score = 40;
  if (item.normalizedFields.brand !== "unknown") {
    score += 15;
  }
  if (item.normalizedFields.model !== "unknown") {
    score += 20;
  }
  if (item.normalizedFields.capacity !== "unknown") {
    score += 10;
  }
  if (item.normalizedFields.version !== "unknown") {
    score += 5;
  }

  const dominantModel = dominantValue(universe, (candidate) => candidate.normalizedFields.model);
  const dominantCapacity = dominantValue(
    universe.filter((candidate) => candidate.normalizedFields.model === item.normalizedFields.model),
    (candidate) => candidate.normalizedFields.capacity
  );

  if (dominantModel && item.normalizedFields.model === dominantModel) {
    score += 7;
  } else if (dominantModel) {
    score -= 12;
  }

  if (dominantCapacity && item.normalizedFields.capacity === dominantCapacity) {
    score += 5;
  } else if (dominantCapacity) {
    score -= 6;
  }

  return Math.round(clamp(score, 0, 100));
}

function buildValueScore(item, baseline, riskFlags) {
  if (baseline.sampleSize === 0) {
    return 50;
  }

  if (baseline.weak) {
    if (baseline.priceLevel === "\u504f\u4f4e") {
      return 68;
    }
    if (baseline.priceLevel === "\u504f\u9ad8") {
      return 40;
    }
    return 56;
  }

  const median = Math.max(baseline.median, 1);
  const relativeDelta = (median - item.price) / median;
  let score = 55 + relativeDelta * 220;

  if (item.price < baseline.extremeLower) {
    score -= 18;
  }
  if (countByLevel(riskFlags, "critical") > 0) {
    score -= 10;
  }

  return Math.round(clamp(score, 0, 100));
}

function buildQualityScore(item) {
  const componentScores = [
    batteryQualityScore(item.normalizedFields.batteryHealth),
    repairQualityScore(item.normalizedFields.repairHistory),
    screenQualityScore(item.normalizedFields.screenCondition),
    accessoriesQualityScore(item.normalizedFields.accessories)
  ];

  let score = average(componentScores);

  if (item.imageCount >= 6) {
    score += 8;
  } else if (item.imageCount >= 4) {
    score += 4;
  } else {
    score -= 8;
  }

  if (item.descriptionLength >= 40) {
    score += 8;
  } else if (item.descriptionLength >= 20) {
    score += 4;
  } else {
    score -= 8;
  }

  return Math.round(clamp(score, 0, 100));
}

function buildSellerTrustScore(item, universe, missingFields, urgency) {
  const sellerProfile = buildSellerProfile(item, universe, missingFields);
  const sellerDisclosureScore = buildSellerDisclosureScore(sellerProfile);
  const sellerEvidenceScore = buildSellerEvidenceScore(sellerProfile);
  const sellerIdentityScore = sellerProfile.knownSeller ? 82 : 35;
  const itemTransparencyScore = Math.round(clamp(100 - missingFields.length * 16, 10, 100));

  let score = average([
    sellerDisclosureScore,
    sellerEvidenceScore,
    sellerProfile.faceToFaceRate,
    sellerIdentityScore,
    itemTransparencyScore
  ]);

  if (urgency.level === "strong" && sellerProfile.disclosureRate < 65) {
    score -= 12;
  } else if (urgency.level !== "none" && sellerProfile.disclosureRate < 65) {
    score -= 6;
  }

  if (sellerProfile.sameModelCount >= 2 && sellerProfile.disclosureRate >= 75) {
    score += 5;
  }

  return {
    score: Math.round(clamp(score, 0, 100)),
    sellerProfile: {
      ...sellerProfile,
      disclosureScore: sellerDisclosureScore,
      evidenceScore: sellerEvidenceScore
    }
  };
}

function buildOpportunityTags({
  item,
  priceLevel,
  freshness,
  urgency,
  qualityScore,
  confidenceScore,
  hardBlocks,
  sellerTrustScore,
  sellerProfile
}) {
  const tags = [];
  if (priceLevel === "\u504f\u4f4e") {
    tags.push("\u4ef7\u683c\u6709\u4f18\u52bf");
  }
  if (freshness.isNewArrival) {
    tags.push("\u65b0\u4e0a\u67b6");
  }
  if (urgency.level !== "none") {
    tags.push("\u7591\u4f3c\u6025\u5356");
  }
  if (qualityScore >= 78) {
    tags.push("\u6210\u8272/\u4fe1\u606f\u8d28\u91cf\u8f83\u597d");
  }
  if (confidenceScore >= 75) {
    tags.push("\u7f6e\u4fe1\u5ea6\u8f83\u9ad8");
  }
  if (item.normalizedFields.faceToFaceCheck) {
    tags.push("\u652f\u6301\u5f53\u9762\u9a8c\u673a");
  }
  if (sellerTrustScore >= 78) {
    tags.push("\u5356\u5bb6\u4fe1\u606f\u8f83\u900f\u660e");
  }
  if (sellerProfile.sameModelCount >= 2 && sellerProfile.disclosureRate >= 75) {
    tags.push("\u540c\u5356\u5bb6\u540c\u673a\u578b\u4fe1\u606f\u8f83\u4e00\u81f4");
  }
  if (hardBlocks.length > 0) {
    tags.push("\u98ce\u9669\u9700\u6838\u5bf9");
  }
  return tags;
}

function buildOpportunityLevel(finalScore, confidenceScore, hardBlocks, priceLevel) {
  const hasCriticalBlock = hardBlocks.some((block) => block.code === "BLOCK_CRITICAL_RISK");
  if (priceLevel === "\u504f\u4f4e" && hasCriticalBlock) {
    return "\u9ad8\u98ce\u9669\u4f4e\u4ef7";
  }
  if (finalScore >= 78 && confidenceScore >= 65 && hardBlocks.length === 0) {
    return "\u9ad8\u4f18\u5148\u7ea7\u6361\u6f0f";
  }
  if (finalScore >= 62) {
    return "\u503c\u5f97\u8ddf\u8fdb";
  }
  if (finalScore >= 48) {
    return "\u7ee7\u7eed\u89c2\u5bdf";
  }
  return "\u8c28\u614e\u89c2\u671b";
}

function buildOpportunitySummary(level, hardBlocks, confidenceScore) {
  if (level === "\u9ad8\u98ce\u9669\u4f4e\u4ef7") {
    return "\u4ef7\u683c\u786e\u5b9e\u4f4e\uff0c\u4f46\u8fd9\u66f4\u50cf\u201c\u9700\u8981\u5148\u9a8c\u771f\u4f2a\u201d\u800c\u4e0d\u662f\u201c\u53ef\u4ee5\u76f4\u63a5\u51b2\u201d\u3002";
  }
  if (level === "\u9ad8\u4f18\u5148\u7ea7\u6361\u6f0f") {
    return "\u4ef7\u503c\u3001\u8d28\u91cf\u548c\u65f6\u6548\u4fe1\u53f7\u540c\u65f6\u8f83\u5f3a\uff0c\u53ef\u4ee5\u4f18\u5148\u8054\u7cfb\u5356\u5bb6\u3002";
  }
  if (level === "\u503c\u5f97\u8ddf\u8fdb") {
    return confidenceScore >= 70
      ? "\u6761\u4ef6\u603b\u4f53\u4e0d\u9519\uff0c\u5efa\u8bae\u5c3d\u5feb\u8865\u9f50\u5173\u952e\u786e\u8ba4\u540e\u8ddf\u8fdb\u3002"
      : "\u6709\u4ef7\u503c\uff0c\u4f46\u4ecd\u9700\u5148\u63d0\u5347\u5bf9\u5546\u54c1\u7684\u786e\u5b9a\u6027\u3002";
  }
  if (hardBlocks.length > 0) {
    return `\u5f53\u524d\u6709 ${hardBlocks.length} \u4e2a\u786c\u8fc7\u6ee4\u62e6\u622a\u4fe1\u53f7\uff0c\u53ea\u9002\u5408\u7ee7\u7eed\u89c2\u5bdf\u6216\u624b\u52a8\u590d\u6838\u3002`;
  }
  return "\u53ef\u4ee5\u5148\u6536\u5165\u5019\u9009\uff0c\u4f46\u8fd8\u4e0d\u8db3\u4ee5\u89c6\u4e3a\u9ad8\u786e\u5b9a\u6027\u6361\u6f0f\u3002";
}

export function buildOpportunitySignal({
  item,
  universe,
  baseline,
  riskFlags,
  missingFields,
  freshness,
  urgency,
  profile = "pick"
}) {
  const selectedProfile = RANKING_PROFILES[profile] ?? RANKING_PROFILES.pick;
  const fitScore = buildFitScore(item, universe);
  const valueScore = buildValueScore(item, baseline, riskFlags);
  const qualityScore = buildQualityScore(item);
  const sellerTrust = buildSellerTrustScore(item, universe, missingFields, urgency);
  const sellerTrustScore = sellerTrust.score;
  const sellerProfile = sellerTrust.sellerProfile;
  const freshnessScore = freshness.score;
  const urgencyScore = urgency.score;
  const confidenceScore = buildConfidenceScore(item, baseline, missingFields);
  const priceLevel = baseline.weak ? "\u6682\u65e0\u6cd5\u53ef\u9760\u5224\u65ad" : baseline.priceLevel;
  const hardBlocks = buildHardBlocks({
    riskFlags,
    missingFields,
    priceLevel,
    confidenceScore
  });

  const baseScore = (
    fitScore * selectedProfile.fit +
    valueScore * selectedProfile.value +
    qualityScore * selectedProfile.quality +
    sellerTrustScore * selectedProfile.sellerTrust +
    freshnessScore * selectedProfile.freshness +
    urgencyScore * selectedProfile.urgency
  ) / 100;

  const confidenceMultiplier = 0.65 + 0.35 * (confidenceScore / 100);
  const hardPenalty = Math.min(hardBlocks.reduce((sum, block) => sum + block.penalty, 0), 50);
  const finalScore = Math.round(clamp(baseScore * confidenceMultiplier - hardPenalty, 0, 100));
  const level = buildOpportunityLevel(finalScore, confidenceScore, hardBlocks, priceLevel);

  return {
    profile,
    score: finalScore,
    baseScore: Math.round(baseScore),
    confidenceScore,
    hardPenalty,
    hardBlocks,
    subscores: {
      fit: fitScore,
      value: valueScore,
    quality: qualityScore,
    sellerTrust: sellerTrustScore,
    freshness: freshnessScore,
    urgency: urgencyScore
  },
    sellerProfile,
    level,
    tags: buildOpportunityTags({
      item,
      priceLevel,
      freshness,
      urgency,
      qualityScore,
      confidenceScore,
      hardBlocks,
      sellerTrustScore,
      sellerProfile
    }),
    summary: buildOpportunitySummary(level, hardBlocks, confidenceScore)
  };
}
