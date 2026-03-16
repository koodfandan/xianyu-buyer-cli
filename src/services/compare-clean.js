import { rankOpportunity } from "./assessment-clean.js";

const FIELD_LABELS = {
  capacity: "\u5bb9\u91cf",
  batteryHealth: "\u7535\u6c60\u5065\u5eb7",
  repairHistory: "\u7ef4\u4fee\u60c5\u51b5",
  screenCondition: "\u5c4f\u5e55\u72b6\u6001",
  version: "\u7248\u672c"
};

const FIELD_PRIORITY = {
  repairHistory: 50,
  batteryHealth: 40,
  screenCondition: 30,
  version: 20,
  capacity: 10
};

function diffField(items, field) {
  const values = new Set(items.map((item) => item.normalizedFields[field] ?? "unknown"));
  return values.size > 1;
}

function formatFieldValue(field, value) {
  if (value === undefined || value === null || value === "unknown") {
    return "\u672a\u77e5";
  }

  if (field === "batteryHealth" && typeof value === "number") {
    return `${value}%`;
  }

  if (field === "repairHistory") {
    if (value === "none") {
      return "\u65e0\u7ef4\u4fee";
    }
    if (value === "repaired") {
      return "\u7ef4\u4fee\u8fc7";
    }
  }

  return String(value);
}

function differenceScore(items, field) {
  const values = items.map((item) => item.normalizedFields[field] ?? "unknown");
  const unknownCount = values.filter((value) => value === "unknown").length;
  const uniqueCount = new Set(values).size;
  return (FIELD_PRIORITY[field] ?? 0) + unknownCount * 3 + uniqueCount;
}

function buildFirstChoiceSummary(firstChoice, backupChoice) {
  if (!firstChoice) {
    return "";
  }

  if (!backupChoice) {
    return `${firstChoice.itemId} ${firstChoice.reasonSummary}`;
  }

  const reasons = [];
  const firstBattery = firstChoice.normalizedFields.batteryHealth;
  const backupBattery = backupChoice.normalizedFields.batteryHealth;
  if (typeof firstBattery === "number" && typeof backupBattery === "number" && firstBattery !== backupBattery) {
    reasons.push(firstBattery > backupBattery ? "\u7535\u6c60\u5065\u5eb7\u66f4\u597d" : "\u7535\u6c60\u5065\u5eb7\u7565\u4f4e\u4f46\u5176\u4ed6\u4fe1\u606f\u66f4\u7a33\u5b9a");
  }

  if (firstChoice.normalizedFields.repairHistory === "none" && backupChoice.normalizedFields.repairHistory !== "none") {
    reasons.push("\u7ef4\u4fee\u4fe1\u606f\u66f4\u6e05\u6670");
  }

  if (firstChoice.normalizedFields.screenCondition !== "unknown" && backupChoice.normalizedFields.screenCondition === "unknown") {
    reasons.push("\u5c4f\u5e55\u72b6\u6001\u66f4\u660e\u786e");
  }

  if (reasons.length === 0) {
    reasons.push(firstChoice.reasonSummary);
  }

  return `${firstChoice.itemId} ${reasons.join("\uff0c")}\u3002`;
}

export function compareAssessments(assessments) {
  const ranked = [...assessments].sort((left, right) => rankOpportunity(right) - rankOpportunity(left));
  const differenceHighlights = [];
  const fields = ["capacity", "batteryHealth", "repairHistory", "screenCondition", "version"]
    .filter((field) => diffField(assessments, field))
    .sort((left, right) => differenceScore(assessments, right) - differenceScore(assessments, left));

  for (const field of fields) {
    differenceHighlights.push(
      `${FIELD_LABELS[field] ?? field}\uff1a${assessments.map((item) => `${item.itemId}=${formatFieldValue(field, item.normalizedFields[field])}`).join(" | ")}`
    );
  }

  return {
    items: assessments,
    ranking: ranked.map((item, index) => ({
      rank: index + 1,
      itemId: item.itemId,
      recommendation: item.recommendation
    })),
    firstChoice: ranked[0],
    backupChoice: ranked[1] ?? null,
    firstChoiceSummary: buildFirstChoiceSummary(ranked[0], ranked[1] ?? null),
    eliminated: ranked.slice(2),
    differenceHighlights
  };
}
