import { buildPriceBaseline } from "../rules/pricing.js";
import { buildMissingFields, detectRiskFlags } from "../rules/risk.js";

const RECOMMENDATION_PRIORITY = {
  优先联系: 3,
  继续观察: 2,
  谨慎购买: 1
};

const PRICE_PRIORITY = {
  偏低: 3,
  合理: 2,
  偏高: 1,
  暂无法可靠判断: 0
};

function countByLevel(riskFlags, level) {
  return riskFlags.filter((flag) => flag.level === level).length;
}

function buildUncertaintyFlags(baseline, missingFields) {
  const flags = [];
  if (baseline.sampleSize < 10) {
    flags.push("UNCERTAIN_SAMPLE_LOW");
  }
  if (missingFields.length >= 3) {
    flags.push("UNCERTAIN_MISSING_FIELDS");
  }
  return flags;
}

function determineRecommendation(baseline, riskFlags, missingFields) {
  const critical = countByLevel(riskFlags, "critical");
  const high = countByLevel(riskFlags, "high");
  if (critical > 0 || high >= 3) {
    return "谨慎购买";
  }
  if (!baseline.weak && baseline.priceLevel !== "偏高" && high <= 1 && missingFields.length <= 2) {
    return "优先联系";
  }
  return "继续观察";
}

function buildReasonSummary(recommendation, baseline, riskFlags, missingFields) {
  const leadRisk = riskFlags[0];
  if (recommendation === "优先联系") {
    return `价格${baseline.priceLevel}，核心信息较完整，当前值得优先联系。`;
  }
  if (recommendation === "谨慎购买") {
    return leadRisk ? `${leadRisk.title}，当前风险偏高，建议谨慎购买。` : "当前信息不足且价格不占优，建议谨慎购买。";
  }
  if (baseline.weak) {
    return "可比样本偏少，建议继续观察或扩大搜索范围。";
  }
  if (missingFields.length > 0) {
    return `仍缺少 ${missingFields.length} 项关键信息，建议先补充确认。`;
  }
  return "当前没有明显致命风险，但还不适合直接下判断。";
}

function buildQuestionChecklist(riskFlags) {
  const questions = new Set();
  for (const flag of riskFlags) {
    switch (flag.code) {
      case "RISK_BATTERY_UNKNOWN":
        questions.add("电池健康多少？有没有换过电池？");
        break;
      case "RISK_REPAIR_UNKNOWN":
      case "RISK_REPAIRED":
        questions.add("有没有拆修或换件？具体修过哪里？");
        break;
      case "RISK_SCREEN_CONDITION_UNKNOWN":
        questions.add("屏幕有没有划痕、亮点、压痕或触控异常？");
        break;
      case "RISK_VERSION_UNKNOWN":
        questions.add("是国行还是其他版本？有没有网络或功能限制？");
        break;
      case "RISK_TOO_FEW_IMAGES":
        questions.add("能补几张亮屏图、边框图和后盖图吗？");
        break;
      case "RISK_NO_FACE_TO_FACE_CHECK":
        questions.add("支持当面验机吗？");
        break;
      default:
        break;
    }
  }
  if (questions.size === 0) {
    questions.add("电池健康多少？");
    questions.add("有没有维修史？");
  }
  return [...questions];
}

export function assessItem(targetItem, universeItems) {
  const baseline = buildPriceBaseline(targetItem, universeItems);
  const missingFields = buildMissingFields(targetItem);
  const riskFlags = detectRiskFlags(targetItem, baseline);
  const uncertaintyFlags = buildUncertaintyFlags(baseline, missingFields);
  const recommendation = determineRecommendation(baseline, riskFlags, missingFields);
  const reasonSummary = buildReasonSummary(recommendation, baseline, riskFlags, missingFields);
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
    priceLevel: baseline.weak ? "暂无法可靠判断" : baseline.priceLevel,
    sampleSize: baseline.sampleSize,
    referencePriceRange: baseline.priceRange,
    riskFlags,
    missingFields,
    questionChecklist,
    recommendation,
    reasonSummary,
    uncertaintyFlags
  };
}

export function rankAssessment(assessment) {
  const critical = countByLevel(assessment.riskFlags, "critical");
  const high = countByLevel(assessment.riskFlags, "high");
  const medium = countByLevel(assessment.riskFlags, "medium");
  const recommendationScore = RECOMMENDATION_PRIORITY[assessment.recommendation] ?? 0;
  const priceScore = PRICE_PRIORITY[assessment.priceLevel] ?? 0;
  return recommendationScore * 100 + priceScore * 10 - critical * 30 - high * 10 - medium;
}
