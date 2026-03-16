const REVIEW_RESULT_META = {
  deal: {
    label: "\u5df2\u6210\u4ea4",
    aliases: ["deal", "hit", "\u6210\u4ea4", "\u547d\u4e2d"],
    weight: 1,
    group: "positive"
  },
  pass: {
    label: "\u8054\u7cfb\u540e\u653e\u5f03",
    aliases: ["pass", "\u653e\u5f03", "\u8054\u7cfb\u540e\u653e\u5f03"],
    weight: -0.25,
    group: "negative"
  },
  "seller-risk": {
    label: "\u5356\u5bb6\u4e0d\u9760\u8c31",
    aliases: ["seller-risk", "seller_risk", "\u5356\u5bb6\u4e0d\u9760\u8c31", "\u5356\u5bb6\u98ce\u9669"],
    weight: -1,
    group: "negative"
  },
  misleading: {
    label: "\u4fe1\u606f\u4e0d\u5b9e",
    aliases: ["misleading", "\u4fe1\u606f\u4e0d\u5b9e", "\u63cf\u8ff0\u4e0d\u5b9e"],
    weight: -1,
    group: "negative"
  },
  skip: {
    label: "\u5df2\u8df3\u8fc7",
    aliases: ["skip", "\u8df3\u8fc7"],
    weight: 0,
    group: "neutral"
  }
};

const REVIEW_REASON_META = {
  "price-high": {
    label: "\u4ef7\u683c\u9ad8\u4e86",
    aliases: ["price-high", "price_high", "\u4ef7\u683c\u9ad8\u4e86"],
    weightBias: -0.2
  },
  "seller-slow": {
    label: "\u5356\u5bb6\u56de\u590d\u6162",
    aliases: ["seller-slow", "seller_slow", "\u5356\u5bb6\u56de\u590d\u6162"],
    weightBias: -0.35
  },
  "condition-mismatch": {
    label: "\u673a\u5668\u6210\u8272\u4e0d\u7b26",
    aliases: ["condition-mismatch", "condition_mismatch", "\u673a\u5668\u6210\u8272\u4e0d\u7b26"],
    weightBias: -0.6
  },
  "verification-failed": {
    label: "\u5e8f\u5217\u53f7/\u9a8c\u673a\u4e0d\u8fc7",
    aliases: ["verification-failed", "verification_failed", "\u5e8f\u5217\u53f7/\u9a8c\u673a\u4e0d\u8fc7"],
    weightBias: -0.8
  },
  "description-mismatch": {
    label: "\u63cf\u8ff0\u4e0e\u5b9e\u7269\u4e0d\u4e00\u81f4",
    aliases: ["description-mismatch", "description_mismatch", "\u63cf\u8ff0\u4e0e\u5b9e\u7269\u4e0d\u4e00\u81f4"],
    weightBias: -0.55
  },
  "accessories-missing": {
    label: "\u914d\u4ef6\u7f3a\u5931",
    aliases: ["accessories-missing", "accessories_missing", "\u914d\u4ef6\u7f3a\u5931"],
    weightBias: -0.25
  },
  "price-good": {
    label: "\u4ef7\u683c\u786e\u5b9e\u5408\u9002",
    aliases: ["price-good", "price_good", "\u4ef7\u683c\u786e\u5b9e\u5408\u9002"],
    weightBias: 0.15
  },
  "seller-responsive": {
    label: "\u5356\u5bb6\u56de\u590d\u5feb",
    aliases: ["seller-responsive", "seller_responsive", "\u5356\u5bb6\u56de\u590d\u5feb"],
    weightBias: 0.15
  },
  "condition-good": {
    label: "\u5b9e\u7269\u6210\u8272\u7b26\u5408",
    aliases: ["condition-good", "condition_good", "\u5b9e\u7269\u6210\u8272\u7b26\u5408"],
    weightBias: 0.2
  },
  "verification-passed": {
    label: "\u9a8c\u673a/\u5e8f\u5217\u53f7\u901a\u8fc7",
    aliases: ["verification-passed", "verification_passed", "\u9a8c\u673a/\u5e8f\u5217\u53f7\u901a\u8fc7"],
    weightBias: 0.2
  }
};

const REVIEW_EVIDENCE_META = {
  "serial-number": {
    label: "\u62ff\u5230\u5e8f\u5217\u53f7/IMEI",
    aliases: ["serial-number", "serial_number", "imei", "\u5e8f\u5217\u53f7", "\u62ff\u5230\u5e8f\u5217\u53f7"],
    weightBias: 0.08
  },
  "battery-page": {
    label: "\u62ff\u5230\u7535\u6c60\u9875\u622a\u56fe",
    aliases: ["battery-page", "battery_page", "\u7535\u6c60\u9875", "\u7535\u6c60\u9875\u622a\u56fe"],
    weightBias: 0.06
  },
  "inspection-report": {
    label: "\u62ff\u5230\u9a8c\u673a\u62a5\u544a",
    aliases: ["inspection-report", "inspection_report", "\u9a8c\u673a\u62a5\u544a", "\u62ff\u5230\u9a8c\u673a\u62a5\u544a"],
    weightBias: 0.12
  },
  "live-photos": {
    label: "\u62ff\u5230\u5b9e\u62cd\u56fe",
    aliases: ["live-photos", "live_photos", "\u5b9e\u62cd\u56fe", "\u62ff\u5230\u5b9e\u62cd\u56fe"],
    weightBias: 0.05
  },
  "receipt-proof": {
    label: "\u62ff\u5230\u8d2d\u4e70\u51ed\u8bc1",
    aliases: ["receipt-proof", "receipt_proof", "\u8d2d\u4e70\u51ed\u8bc1", "\u53d1\u7968", "\u8ba2\u5355\u622a\u56fe"],
    weightBias: 0.08
  },
  "face-check": {
    label: "\u5b8c\u6210\u5f53\u9762\u9a8c\u673a",
    aliases: ["face-check", "face_check", "\u5f53\u9762\u9a8c\u673a", "\u5b8c\u6210\u5f53\u9762\u9a8c\u673a"],
    weightBias: 0.1
  }
};

function buildAliasMap(meta) {
  const aliasMap = new Map();
  for (const [key, item] of Object.entries(meta)) {
    for (const alias of item.aliases) {
      aliasMap.set(alias.toLowerCase(), key);
    }
  }
  return aliasMap;
}

function normalizeTokenList(input) {
  return Array.isArray(input)
    ? input
    : String(input ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

function normalizeByAliasMap(input, aliasMap) {
  const normalized = [];
  for (const value of normalizeTokenList(input)) {
    const key = aliasMap.get(String(value).toLowerCase());
    if (key && !normalized.includes(key)) {
      normalized.push(key);
    }
  }
  return normalized;
}

const RESULT_ALIAS_MAP = buildAliasMap(REVIEW_RESULT_META);
const REASON_ALIAS_MAP = buildAliasMap(REVIEW_REASON_META);
const EVIDENCE_ALIAS_MAP = buildAliasMap(REVIEW_EVIDENCE_META);

export function normalizeReviewResult(result) {
  const value = String(result ?? "").trim().toLowerCase();
  return RESULT_ALIAS_MAP.get(value) ?? null;
}

export function formatReviewResult(result) {
  return REVIEW_RESULT_META[result]?.label ?? "\u672a\u590d\u76d8";
}

export function normalizeReviewReasons(input) {
  return normalizeByAliasMap(input, REASON_ALIAS_MAP);
}

export function normalizeReviewEvidence(input) {
  return normalizeByAliasMap(input, EVIDENCE_ALIAS_MAP);
}

export function formatReviewReason(reason) {
  return REVIEW_REASON_META[reason]?.label ?? reason;
}

export function formatReviewEvidence(evidence) {
  return REVIEW_EVIDENCE_META[evidence]?.label ?? evidence;
}

export function reviewReasonWeightBias(reason) {
  return REVIEW_REASON_META[reason]?.weightBias ?? 0;
}

export function reviewEvidenceWeightBias(evidence) {
  return REVIEW_EVIDENCE_META[evidence]?.weightBias ?? 0;
}

export function reviewResultWeight(result, reasons = [], evidence = []) {
  const base = REVIEW_RESULT_META[result]?.weight ?? 0;
  if (base === 0) {
    return 0;
  }

  const reasonBias = normalizeReviewReasons(reasons)
    .reduce((sum, reason) => sum + reviewReasonWeightBias(reason), 0);
  const directionalWeight = base + reasonBias;
  const evidenceBias = normalizeReviewEvidence(evidence)
    .reduce((sum, item) => sum + reviewEvidenceWeightBias(item), 0);
  return directionalWeight + Math.sign(directionalWeight) * evidenceBias;
}

export function reviewResultGroup(result) {
  return REVIEW_RESULT_META[result]?.group ?? "neutral";
}

export function listSupportedReviewResults() {
  return Object.entries(REVIEW_RESULT_META).map(([key, meta]) => ({
    key,
    label: meta.label
  }));
}

export function listSupportedReviewReasons() {
  return Object.entries(REVIEW_REASON_META).map(([key, meta]) => ({
    key,
    label: meta.label
  }));
}

export function listSupportedReviewEvidence() {
  return Object.entries(REVIEW_EVIDENCE_META).map(([key, meta]) => ({
    key,
    label: meta.label
  }));
}

export function createReviewSummary(entries) {
  const summary = {
    total: entries.length,
    deal: 0,
    pass: 0,
    sellerRisk: 0,
    misleading: 0,
    skip: 0
  };

  for (const entry of entries) {
    switch (entry.result) {
      case "deal":
        summary.deal += 1;
        break;
      case "pass":
        summary.pass += 1;
        break;
      case "seller-risk":
        summary.sellerRisk += 1;
        break;
      case "misleading":
        summary.misleading += 1;
        break;
      case "skip":
        summary.skip += 1;
        break;
      default:
        break;
    }
  }

  const effective = summary.total - summary.skip;
  const topReasons = summarizeReviewReasons(entries).slice(0, 5);
  const topEvidence = summarizeReviewEvidence(entries).slice(0, 5);
  return {
    ...summary,
    effective,
    successRate: effective > 0 ? Math.round((summary.deal / effective) * 1000) / 10 : null,
    topReasons,
    topEvidence
  };
}

export function summarizeReviewReasons(entries) {
  const counts = new Map();

  for (const entry of entries) {
    for (const reason of normalizeReviewReasons(entry.reasons)) {
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([key, count]) => ({
      key,
      label: formatReviewReason(key),
      count
    }))
    .sort((left, right) => right.count - left.count);
}

export function summarizeReviewEvidence(entries) {
  const counts = new Map();

  for (const entry of entries) {
    for (const evidence of normalizeReviewEvidence(entry.evidence)) {
      counts.set(evidence, (counts.get(evidence) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([key, count]) => ({
      key,
      label: formatReviewEvidence(key),
      count
    }))
    .sort((left, right) => right.count - left.count);
}
