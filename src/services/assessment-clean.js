import { buildPriceBaseline } from "../rules/pricing-clean.js";
import { buildMissingFields, detectRiskFlags } from "../rules/risk-clean.js";
import {
  buildFreshnessSignal,
  buildOpportunitySignal,
  buildUrgencySignal
} from "./opportunity-clean.js";

function countByLevel(riskFlags, level) {
  return riskFlags.filter((flag) => flag.level === level).length;
}

function buildUncertaintyFlags(baseline, missingFields, opportunity) {
  const flags = [];
  if (baseline.sampleSize < 10) {
    flags.push("UNCERTAIN_SAMPLE_LOW");
  }
  if (missingFields.length >= 3) {
    flags.push("UNCERTAIN_MISSING_FIELDS");
  }
  if (opportunity.confidenceScore < 55) {
    flags.push("UNCERTAIN_CONFIDENCE_LOW");
  }
  return flags;
}

function determineRecommendation({ baseline, riskFlags, missingFields, opportunity, priceLevel }) {
  const critical = countByLevel(riskFlags, "critical");
  const high = countByLevel(riskFlags, "high");

  if (critical > 0 || high >= 3) {
    return "\u8c28\u614e\u8d2d\u4e70";
  }

  if (opportunity.hardBlocks.length > 0 && opportunity.score < 62) {
    return "\u8c28\u614e\u8d2d\u4e70";
  }

  if (
    !baseline.weak &&
    priceLevel !== "\u504f\u9ad8" &&
    high <= 1 &&
    missingFields.length <= 2 &&
    opportunity.score >= 75 &&
    opportunity.confidenceScore >= 65 &&
    opportunity.hardBlocks.length === 0
  ) {
    return "\u4f18\u5148\u8054\u7cfb";
  }

  return "\u7ee7\u7eed\u89c2\u5bdf";
}

function buildReasonSummary(recommendation, baseline, riskFlags, missingFields, opportunity) {
  const leadRisk = riskFlags[0];
  const leadBlock = opportunity.hardBlocks[0];

  if (recommendation === "\u4f18\u5148\u8054\u7cfb") {
    return `\u7efc\u5408\u5206 ${opportunity.score}\uff0c\u4ef7\u503c\u5206 ${opportunity.subscores.value}\uff0c\u8d28\u91cf\u5206 ${opportunity.subscores.quality}\uff0c\u7f6e\u4fe1\u5ea6 ${opportunity.confidenceScore}\u3002`;
  }

  if (recommendation === "\u8c28\u614e\u8d2d\u4e70") {
    if (leadBlock) {
      return `${leadBlock.label}\uff0c\u5f53\u524d\u66f4\u9002\u5408\u5148\u590d\u6838\u800c\u4e0d\u662f\u76f4\u63a5\u8ddf\u8fdb\u3002`;
    }
    if (leadRisk) {
      return `${leadRisk.title}\uff0c\u5f53\u524d\u98ce\u9669\u504f\u9ad8\uff0c\u5efa\u8bae\u8c28\u614e\u8d2d\u4e70\u3002`;
    }
  }

  if (baseline.weak) {
    return "\u53ef\u6bd4\u6837\u672c\u504f\u5c11\uff0c\u6392\u5e8f\u53ef\u4ee5\u53c2\u8003\uff0c\u4f46\u8fd8\u9700\u7ee7\u7eed\u8865\u5145\u5546\u54c1\u8bc1\u636e\u3002";
  }

  if (missingFields.length > 0 && opportunity.confidenceScore < 70) {
    return `\u7f6e\u4fe1\u5ea6 ${opportunity.confidenceScore}\uff0c\u4ecd\u6709 ${missingFields.length} \u9879\u5173\u952e\u4fe1\u606f\u9700\u8981\u8865\u9f50\u3002`;
  }

  return opportunity.summary;
}

function buildQuestionChecklist(riskFlags) {
  const questions = new Set();
  for (const flag of riskFlags) {
    switch (flag.code) {
      case "RISK_BATTERY_UNKNOWN":
        questions.add("\u7535\u6c60\u5065\u5eb7\u591a\u5c11\uff1f\u6709\u6ca1\u6709\u6362\u8fc7\u7535\u6c60\uff1f");
        break;
      case "RISK_REPAIR_UNKNOWN":
      case "RISK_REPAIRED":
        questions.add("\u6709\u6ca1\u6709\u62c6\u4fee\u6216\u6362\u4ef6\uff1f\u5177\u4f53\u4fee\u8fc7\u54ea\u91cc\uff1f");
        break;
      case "RISK_SCREEN_CONDITION_UNKNOWN":
        questions.add("\u5c4f\u5e55\u6709\u6ca1\u6709\u5212\u75d5\u3001\u4eae\u70b9\u3001\u538b\u75d5\u6216\u89e6\u63a7\u5f02\u5e38\uff1f");
        break;
      case "RISK_VERSION_UNKNOWN":
        questions.add("\u662f\u56fd\u884c\u8fd8\u662f\u5176\u4ed6\u7248\u672c\uff1f\u6709\u6ca1\u6709\u7f51\u7edc\u6216\u529f\u80fd\u9650\u5236\uff1f");
        break;
      case "RISK_TOO_FEW_IMAGES":
        questions.add("\u80fd\u8865\u51e0\u5f20\u4eae\u5c4f\u56fe\u3001\u8fb9\u6846\u56fe\u548c\u540e\u76d6\u56fe\u5417\uff1f");
        break;
      case "RISK_NO_FACE_TO_FACE_CHECK":
        questions.add("\u652f\u6301\u5f53\u9762\u9a8c\u673a\u5417\uff1f");
        break;
      default:
        break;
    }
  }
  if (questions.size === 0) {
    questions.add("\u7535\u6c60\u5065\u5eb7\u591a\u5c11\uff1f");
    questions.add("\u6709\u6ca1\u6709\u7ef4\u4fee\u53f2\uff1f");
  }
  return [...questions];
}

export function assessItem(targetItem, universeItems, options = {}) {
  const baseline = buildPriceBaseline(targetItem, universeItems);
  const missingFields = buildMissingFields(targetItem);
  const riskFlags = detectRiskFlags(targetItem, baseline);
  const priceLevel = baseline.weak ? "\u6682\u65e0\u6cd5\u53ef\u9760\u5224\u65ad" : baseline.priceLevel;
  const freshness = buildFreshnessSignal(targetItem);
  const urgency = buildUrgencySignal(targetItem);
  const opportunity = buildOpportunitySignal({
    item: targetItem,
    universe: universeItems,
    baseline,
    riskFlags,
    missingFields,
    freshness,
    urgency,
    profile: options.profile ?? "pick"
  });
  const uncertaintyFlags = buildUncertaintyFlags(baseline, missingFields, opportunity);
  const recommendation = determineRecommendation({
    baseline,
    riskFlags,
    missingFields,
    opportunity,
    priceLevel
  });
  const reasonSummary = buildReasonSummary(recommendation, baseline, riskFlags, missingFields, opportunity);
  const questionChecklist = buildQuestionChecklist(riskFlags);

  return {
    itemId: targetItem.itemId,
    title: targetItem.title,
    price: targetItem.price,
    publishTime: targetItem.publishTime,
    sellerName: targetItem.sellerName,
    normalizedFields: targetItem.normalizedFields,
    imageCount: targetItem.imageCount,
    descriptionLength: targetItem.descriptionLength,
    priceLevel,
    sampleSize: baseline.sampleSize,
    referencePriceRange: baseline.priceRange,
    riskFlags,
    missingFields,
    questionChecklist,
    recommendation,
    reasonSummary,
    uncertaintyFlags,
    freshness,
    urgency,
    opportunity
  };
}

export function rankAssessment(assessment) {
  return assessment.opportunity.score * 100 + assessment.opportunity.confidenceScore - assessment.opportunity.hardPenalty;
}

export function rankOpportunity(assessment) {
  return rankAssessment(assessment);
}
