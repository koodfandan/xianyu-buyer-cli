import {
  formatReviewEvidence,
  formatReviewReason,
  formatReviewResult
} from "../lib/watch-feedback.js";

function riskSummary(assessment) {
  const byLevel = assessment.riskFlags.reduce((result, flag) => {
    result[flag.level] = (result[flag.level] ?? 0) + 1;
    return result;
  }, {});

  return [
    `\u4e25\u91cd ${byLevel.critical ?? 0}`,
    `\u9ad8\u98ce\u9669 ${byLevel.high ?? 0}`,
    `\u4e2d\u98ce\u9669 ${byLevel.medium ?? 0}`
  ].join("\uff0c");
}

function formatTags(tags) {
  return tags.length > 0 ? tags.join(" / ") : "\u65e0";
}

function formatWatchFilters(filters = {}) {
  const labels = {
    capacity: "\u5bb9\u91cf",
    version: "\u7248\u672c",
    color: "\u989c\u8272",
    "repair-history": "\u7ef4\u4fee",
    accessories: "\u914d\u4ef6",
    battery: "\u7535\u6c60",
    "min-battery": "\u7535\u6c60\u4e0b\u9650",
    "face-to-face": "\u5f53\u9762\u9a8c\u673a",
    hours: "\u65f6\u95f4\u7a97\u53e3",
    "price-level": "\u4ef7\u683c\u5224\u65ad",
    recommendation: "\u5efa\u8bae",
    "risk-level": "\u98ce\u9669\u7b49\u7ea7",
    "max-risk-level": "\u98ce\u9669\u4e0a\u9650"
  };

  const parts = Object.entries(filters)
    .map(([key, value]) => {
      if (value === true) {
        return labels[key] ?? key;
      }
      return `${labels[key] ?? key}=${value}`;
    });
  return parts.length > 0 ? parts.join(" / ") : "\u65e0";
}

function formatReasons(reasons) {
  return (reasons?.length ?? 0) > 0
    ? reasons.map((reason) => formatReviewReason(reason)).join(" / ")
    : "\u65e0";
}

function formatEvidence(evidence) {
  return (evidence?.length ?? 0) > 0
    ? evidence.map((item) => formatReviewEvidence(item)).join(" / ")
    : "\u65e0";
}

function formatHardBlocks(hardBlocks) {
  return hardBlocks.length > 0 ? hardBlocks.map((block) => block.label).join(" / ") : "\u65e0";
}

function formatSignedDelta(value) {
  if (value > 0) {
    return `+${value}`;
  }
  if (value < 0) {
    return `${value}`;
  }
  return "0";
}

function formatSubscores(subscores) {
  return [
    `\u5339\u914d ${subscores.fit}`,
    `\u4ef7\u503c ${subscores.value}`,
    `\u8d28\u91cf ${subscores.quality}`,
    `\u5356\u5bb6\u53ef\u4fe1 ${subscores.sellerTrust}`,
    `\u65b0\u9c9c ${subscores.freshness}`,
    `\u6025\u5356 ${subscores.urgency}`
  ].join(" / ");
}

function formatSellerProfile(profile) {
  if (!profile) {
    return "\u65e0";
  }

  return [
    `\u5f53\u524d\u5019\u9009 ${profile.listingCount} \u6761`,
    `\u540c\u673a\u578b ${profile.sameModelCount} \u6761`,
    `\u4fe1\u606f\u62ab\u9732 ${profile.disclosureRate}%`,
    `\u5f53\u9762\u9a8c\u673a ${profile.faceToFaceRate}%`
  ].join(" / ");
}

const FIELD_LABELS = {
  batteryHealth: "\u7535\u6c60\u5065\u5eb7",
  repairHistory: "\u7ef4\u4fee\u60c5\u51b5",
  screenCondition: "\u5c4f\u5e55\u72b6\u6001",
  version: "\u7248\u672c",
  accessories: "\u914d\u4ef6\u60c5\u51b5"
};

const UNCERTAINTY_LABELS = {
  UNCERTAIN_SAMPLE_LOW: "\u53ef\u6bd4\u6837\u672c\u4e0d\u8db3",
  UNCERTAIN_MISSING_FIELDS: "\u5173\u952e\u4fe1\u606f\u7f3a\u5931\u8f83\u591a",
  UNCERTAIN_CONFIDENCE_LOW: "\u7f6e\u4fe1\u5ea6\u8f83\u4f4e"
};

export function renderStatus(status, config, paths, profile) {
  return [
    "\u5f53\u524d\u72b6\u6001",
    `- config: ${paths.configPath}`,
    `- runtime: ${paths.runtimeDir}`,
    profile ? `- profile: ${profile.mode} (${profile.label})` : "",
    profile ? `- risk level: ${profile.riskLabel}` : "",
    profile ? `- profile summary: ${profile.summary}` : "",
    profile?.stateNote ? `- profile state: ${profile.stateNote}` : "",
    profile?.restrictions?.length ? `- profile restrictions: ${profile.restrictions.join(" | ")}` : "",
    profile?.sourceAccess?.state ? `- source access: ${profile.sourceAccess.state}` : "",
    profile?.sourceAccess?.message ? `- source note: ${profile.sourceAccess.message}` : "",
    `- source mode: ${config.source.mode}`,
    `- export dir: ${config.export.dir}`,
    "- storage: local json",
    `- shortlist items: ${status.shortlistCount}`,
    `- watch tasks: ${status.watchCount}`,
    `- watch feedback: ${status.watchFeedbackCount ?? 0}`,
    `- watch notifications: ${status.watchNotificationCount ?? 0}`,
    `- unread notifications: ${status.unreadWatchNotificationCount ?? 0}`
  ].filter(Boolean).join("\n");
}

export function renderLatest(keyword, assessments) {
  if (assessments.length === 0) {
    return `\u6ca1\u6709\u627e\u5230\u5173\u952e\u8bcd\u201c${keyword}\u201d\u7684\u6700\u65b0\u5019\u9009\u3002`;
  }

  const summary = {
    priority: assessments.filter((item) => item.recommendation === "\u4f18\u5148\u8054\u7cfb").length,
    observe: assessments.filter((item) => item.recommendation === "\u7ee7\u7eed\u89c2\u5bdf").length,
    cautious: assessments.filter((item) => item.recommendation === "\u8c28\u614e\u8d2d\u4e70").length
  };

  return [
    `\u6700\u65b0\u4f18\u5148\u7ed3\u679c\uff1a\u4f18\u5148\u8054\u7cfb ${summary.priority} \u4e2a\uff0c\u7ee7\u7eed\u89c2\u5bdf ${summary.observe} \u4e2a\uff0c\u8c28\u614e\u8d2d\u4e70 ${summary.cautious} \u4e2a`,
    "\u6392\u5e8f\u903b\u8f91\uff1a\u5148\u770b\u6700\u65b0\u5019\u9009\uff0c\u518d\u6309\u53ef\u4fe1\u5ea6\u548c\u6027\u4ef7\u6bd4\u505a\u4e8c\u6b21\u6392\u5e8f\u3002",
    "",
    assessments.map((assessment, index) => [
      `#${index + 1} ${assessment.title}`,
      `\u4ef7\u683c\uff1a${assessment.price}`,
      `\u53d1\u5e03\u65f6\u95f4\uff1a${assessment.publishTime}`,
      `\u4e0a\u67b6\u65f6\u6548\uff1a${assessment.freshness.label}`,
      `\u4ef7\u683c\u5224\u65ad\uff1a${assessment.priceLevel}`,
      `\u6361\u6f0f\u4fe1\u53f7\uff1a${assessment.opportunity.level} (${assessment.opportunity.score}\u5206)`,
      `\u7f6e\u4fe1\u5ea6\uff1a${assessment.opportunity.confidenceScore}\u5206`,
      `\u5efa\u8bae\uff1a${assessment.recommendation}`,
      `\u7406\u7531\uff1a${assessment.reasonSummary}`
    ].join("\n")).join("\n\n")
  ].join("\n");
}

export function renderWant(result) {
  const lines = [
    "\u9700\u6c42\u7406\u89e3",
    `- \u5f53\u524d\u9700\u6c42\uff1a${result.query}`,
    `- \u7cfb\u7edf\u5224\u65ad\uff1a${result.intent.modeLabel}`,
    `- \u54c1\u7c7b\uff1a${result.intent.categoryLabel}`,
    `- \u5173\u952e\u8bcd\uff1a${result.intent.keywordLabel}`,
    `- \u8bf4\u660e\uff1a${result.intent.modeReason}`
  ];

  if (result.session?.continued) {
    lines.splice(1, 0, `- \u627f\u63a5\u4e0a\u4e00\u8f6e\uff1a${result.session.previousQuery}`);
    lines.splice(2, 0, `- \u672c\u6b21\u8865\u5145\uff1a${result.session.appendedQuery}`);
  } else if (result.session?.resumed) {
    lines.splice(1, 0, `- \u7ee7\u7eed\u6cbf\u7528\uff1a${result.query}`);
  }

  if (result.session?.savedAt) {
    lines.push(`- \u5df2\u4fdd\u5b58 want \u4f1a\u8bdd\uff1a${result.session.savedAt}`);
  }

  if (result.intent.suggestedPresetLabel) {
    lines.push(`- \u5efa\u8bae preset\uff1a${result.intent.suggestedPresetLabel}`);
  }

  if (result.budgetSuggestions?.length > 0) {
    lines.push("");
    lines.push("\u9884\u7b97\u5efa\u8bae");
    for (const item of result.budgetSuggestions) {
      lines.push(`- ${item.label}\uff1a${item.min}-${item.max} | ${item.summary}`);
    }
  }

  if (result.suggestions?.length > 0) {
    lines.push("");
    lines.push("\u8865\u5145\u5efa\u8bae");
    for (const item of result.suggestions) {
      lines.push(`- ${item}`);
    }
  }

  if (result.followUpQuestions?.length > 0) {
    lines.push("");
    lines.push("\u4f60\u53ef\u4ee5\u7ee7\u7eed\u8865\u5145");
    for (const item of result.followUpQuestions) {
      lines.push(`- ${item.question}`);
      for (const option of item.options ?? []) {
        lines.push(`  ${option.label}\uff1a${option.command}`);
      }
    }
  }

  if (result.scenarioPlans?.length > 0) {
    lines.push("");
    lines.push("\u63a8\u8350\u8def\u7ebf");
    for (const item of result.scenarioPlans) {
      lines.push(`- ${item.label}\uff1a${item.summary}`);
      lines.push(`  \u53ef\u770b\u5019\u9009\uff1a${item.count}`);
      if (item.topItem) {
        lines.push(`  \u9996\u6761\uff1a${item.topItem.title} | ${item.topItem.price} | ${item.topItem.recommendation}`);
      } else {
        lines.push("  \u9996\u6761\uff1a\u6682\u65e0\u7b26\u5408\u5019\u9009");
      }
      lines.push(`  \u547d\u4ee4\uff1a${item.command}`);
    }
  }

  if (result.commandSuggestions?.length > 0) {
    lines.push("");
    lines.push("\u53ef\u76f4\u63a5\u7528\u7684\u547d\u4ee4");
    for (const item of result.commandSuggestions) {
      lines.push(`- ${item.label}`);
      lines.push(`  ${item.command}`);
    }
  }

  lines.push("");
  lines.push("\u5019\u9009\u7ed3\u679c");
  if (result.mode === "latest") {
    lines.push(renderLatest(result.intent.keywordLabel, result.items));
  } else if (result.mode === "cheap") {
    lines.push(renderCheap(result.intent.keywordLabel, result.items));
  } else {
    lines.push(renderFind(result.intent.keywordLabel, result.items));
  }

  return lines.join("\n");
}

export function renderPresetValidation(result) {
  const lines = [
    `\u9884\u8bbe\u6821\u9a8c\uff1a${result.preset.key} (${result.preset.label})`,
    `- keyword: ${result.keyword}`,
    `- mode: ${result.mode}`,
    `- verdict: ${result.verdict.label}`,
    `- summary: ${result.verdict.summary}`,
    `- raw candidates: ${result.counts.raw}`,
    `- after field filters: ${result.counts.filtered}`,
    `- after assessment filters: ${result.counts.assessed}`,
    `- shown: ${result.counts.shown}`,
    `- recommendation: \u4f18\u5148\u8054\u7cfb ${result.recommendationSummary.priority} | \u7ee7\u7eed\u89c2\u5bdf ${result.recommendationSummary.observe} | \u8c28\u614e\u8d2d\u4e70 ${result.recommendationSummary.cautious}`
  ];

  if (result.suggestions?.length > 0) {
    lines.push("");
    lines.push("\u8c03\u6574\u5efa\u8bae");
    for (const suggestion of result.suggestions) {
      lines.push(`- ${suggestion}`);
    }
  }

  if (result.commandSuggestions?.length > 0) {
    lines.push("");
    lines.push("\u5efa\u8bae\u547d\u4ee4");
    for (const item of result.commandSuggestions) {
      lines.push(`- ${item.reason}`);
      lines.push(`  ${item.command}`);
    }
  }

  if (result.relaxationPlans?.length > 0) {
    lines.push("");
    lines.push("\u653e\u5bbd\u65b9\u6848\u5bf9\u6bd4");
    for (const plan of result.relaxationPlans) {
      lines.push(`- ${plan.label}\uff1a${plan.title}`);
      lines.push(`  \u9884\u8ba1\uff1a${plan.summary}`);
      lines.push(
        `  \u53d8\u5316\uff1a\u5b57\u6bb5 ${result.counts.filtered} -> ${plan.counts.filtered} | \u8bc4\u4f30 ${result.counts.assessed} -> ${plan.counts.assessed} | \u5c55\u793a ${result.counts.shown} -> ${plan.counts.shown}`
      );
      lines.push(
        `  \u7ed3\u8bba\uff1a\u4f18\u5148\u8054\u7cfb ${formatSignedDelta(plan.gain.recommendation.priority)} | \u7ee7\u7eed\u89c2\u5bdf ${formatSignedDelta(plan.gain.recommendation.observe)} | \u8c28\u614e\u8d2d\u4e70 ${formatSignedDelta(plan.gain.recommendation.cautious)}`
      );
      lines.push(`  \u547d\u4ee4\uff1a${plan.command}`);
    }
  }

  if (result.items.length === 0) {
    lines.push("");
    lines.push("\u6682\u65e0\u5019\u9009\u6837\u672c\u53ef\u4f9b\u9884\u89c8\u3002");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("\u9884\u89c8\u6837\u672c");
  for (const item of result.items) {
    lines.push(`- ${item.itemId} | ${item.price} | ${item.recommendation} | ${item.priceLevel} | ${item.title}`);
  }

  return lines.join("\n");
}

function renderAssessmentCollection(keyword, assessments, options = {}) {
  if (assessments.length === 0) {
    return `\u6ca1\u6709\u627e\u5230\u5173\u952e\u8bcd\u201c${keyword}\u201d\u7684\u5019\u9009\u5546\u54c1\u3002`;
  }

  const summary = {
    priority: assessments.filter((item) => item.recommendation === "\u4f18\u5148\u8054\u7cfb").length,
    observe: assessments.filter((item) => item.recommendation === "\u7ee7\u7eed\u89c2\u5bdf").length,
    cautious: assessments.filter((item) => item.recommendation === "\u8c28\u614e\u8d2d\u4e70").length
  };

  return [
    `${options.heading}\uff1a\u5efa\u8bae\u4f18\u5148\u8054\u7cfb ${summary.priority} \u4e2a\uff0c\u7ee7\u7eed\u89c2\u5bdf ${summary.observe} \u4e2a\uff0c\u8c28\u614e\u8d2d\u4e70 ${summary.cautious} \u4e2a`,
    options.strategy ? `\u6392\u5e8f\u903b\u8f91\uff1a${options.strategy}` : "",
    "",
    assessments.map((assessment, index) => [
      `#${index + 1} ${assessment.title}`,
      `\u4ef7\u683c\uff1a${assessment.price}`,
      `\u4ef7\u683c\u5224\u65ad\uff1a${assessment.priceLevel}`,
      `\u6361\u6f0f\u4fe1\u53f7\uff1a${assessment.opportunity.level} (${assessment.opportunity.score}\u5206)`,
      `\u7f6e\u4fe1\u5ea6\uff1a${assessment.opportunity.confidenceScore}\u5206`,
      `\u4e0a\u67b6\u65f6\u6548\uff1a${assessment.freshness.label}`,
      `\u6025\u5356\u4fe1\u53f7\uff1a${assessment.urgency.label}`,
      `\u5356\u5bb6\u753b\u50cf\uff1a${formatSellerProfile(assessment.opportunity.sellerProfile)}`,
      `\u6807\u7b7e\uff1a${formatTags(assessment.opportunity.tags)}`,
      `\u5b50\u5206\uff1a${formatSubscores(assessment.opportunity.subscores)}`,
      `\u786c\u8fc7\u6ee4\uff1a${formatHardBlocks(assessment.opportunity.hardBlocks)}`,
      `\u98ce\u9669\uff1a${riskSummary(assessment)}`,
      `\u5efa\u8bae\uff1a${assessment.recommendation}`,
      `\u7406\u7531\uff1a${assessment.reasonSummary}`
    ].join("\n")).join("\n\n")
  ].filter(Boolean).join("\n");
}

export function renderSearch(keyword, items) {
  if (items.length === 0) {
    return `\u6ca1\u6709\u627e\u5230\u5173\u952e\u8bcd\u201c${keyword}\u201d\u7684\u5546\u54c1\u3002`;
  }

  return items.map((item, index) => [
    `#${index + 1} ${item.itemId}`,
    `\u6807\u9898\uff1a${item.title}`,
    `\u4ef7\u683c\uff1a${item.price}`,
    `\u53d1\u5e03\u65f6\u95f4\uff1a${item.publishTime}`,
    `\u5356\u5bb6\uff1a${item.sellerName}`,
    `\u56fe\u7247\u6570\uff1a${item.imageCount}`
  ].join("\n")).join("\n\n");
}

export function renderItem(item) {
  return [
    item.title,
    `\u4ef7\u683c\uff1a${item.price}`,
    `\u53d1\u5e03\u65f6\u95f4\uff1a${item.publishTime}`,
    `\u5356\u5bb6\uff1a${item.sellerName}`,
    `\u56fe\u7247\u6570\uff1a${item.imageCount}`,
    `\u6807\u51c6\u5316\uff1a${item.normalizedFields.brand} / ${item.normalizedFields.model} / ${item.normalizedFields.capacity}`,
    `\u63cf\u8ff0\uff1a${item.description}`
  ].join("\n");
}

export function renderPick(keyword, assessments) {
  return renderAssessmentCollection(keyword, assessments, {
    heading: "\u603b\u89c8",
    strategy: "\u7efc\u5408\u7f6e\u4fe1\u5ea6\u3001\u6027\u4ef7\u6bd4\u3001\u5356\u5bb6\u900f\u660e\u5ea6\u548c\u98ce\u9669\u505a\u6392\u5e8f\u3002"
  });
}

export function renderFind(keyword, assessments) {
  return renderAssessmentCollection(keyword, assessments, {
    heading: "\u5feb\u901f\u627e\u8d27",
    strategy: "\u5148\u538b\u4f4f\u660e\u663e\u98ce\u9669\uff0c\u518d\u6309\u53ef\u4fe1\u5ea6\u3001\u6027\u4ef7\u6bd4\u548c\u5356\u5bb6\u900f\u660e\u5ea6\u6392\u5e8f\u3002"
  });
}

export function renderCheap(keyword, assessments) {
  return renderAssessmentCollection(keyword, assessments, {
    heading: "\u4f4e\u4ef7\u4f18\u5148",
    strategy: "\u4f18\u5148\u627e\u76f8\u5bf9\u4fbf\u5b9c\u7684\u8d27\uff0c\u4f46\u4ecd\u4f1a\u538b\u4f4f\u4f4e\u7f6e\u4fe1\u5ea6\u548c\u660e\u663e\u98ce\u9669\u5019\u9009\u3002"
  });
}

export function renderAssess(assessment) {
  const riskLines = assessment.riskFlags.length
    ? assessment.riskFlags.map((flag) => `- [${flag.level}] ${flag.title}: ${flag.reason}`).join("\n")
    : "- \u672a\u547d\u4e2d\u660e\u663e\u98ce\u9669\u89c4\u5219";
  const missingLines = assessment.missingFields.length
    ? assessment.missingFields.map((field) => `- ${FIELD_LABELS[field] ?? field}`).join("\n")
    : "- \u65e0\u660e\u663e\u7f3a\u5931";
  const questionLines = assessment.questionChecklist.map((item) => `- ${item}`).join("\n");
  const uncertaintyLine = assessment.uncertaintyFlags.length
    ? `\u4e0d\u786e\u5b9a\u6027\uff1a${assessment.uncertaintyFlags.map((flag) => UNCERTAINTY_LABELS[flag] ?? flag).join("\uff0c")}`
    : "";

  return [
    `\u7ed3\u8bba\uff1a${assessment.recommendation}`,
    "",
    "\u4ef7\u683c\u5224\u65ad",
    `- \u5f53\u524d\u4ef7\u683c\uff1a${assessment.price}`,
    `- \u53c2\u8003\u533a\u95f4\uff1a${assessment.referencePriceRange[0]} - ${assessment.referencePriceRange[1]}`,
    `- \u6837\u672c\u6570\uff1a${assessment.sampleSize}`,
    `- \u5224\u65ad\uff1a${assessment.priceLevel}`,
    "",
    "\u6361\u6f0f\u4fe1\u53f7",
    `- \u7b49\u7ea7\uff1a${assessment.opportunity.level}`,
    `- \u5206\u6570\uff1a${assessment.opportunity.score}`,
    `- \u57fa\u7840\u5206\uff1a${assessment.opportunity.baseScore}`,
    `- \u7f6e\u4fe1\u5ea6\uff1a${assessment.opportunity.confidenceScore}`,
    `- \u4e0a\u67b6\u65f6\u6548\uff1a${assessment.freshness.label}`,
    `- \u6025\u5356\u4fe1\u53f7\uff1a${assessment.urgency.label}`,
    `- \u5356\u5bb6\u753b\u50cf\uff1a${formatSellerProfile(assessment.opportunity.sellerProfile)}`,
    `- \u6807\u7b7e\uff1a${formatTags(assessment.opportunity.tags)}`,
    `- \u5b50\u5206\uff1a${formatSubscores(assessment.opportunity.subscores)}`,
    `- \u786c\u8fc7\u6ee4\uff1a${formatHardBlocks(assessment.opportunity.hardBlocks)}`,
    `- \u8bf4\u660e\uff1a${assessment.opportunity.summary}`,
    "",
    "\u98ce\u9669\u4fe1\u53f7",
    riskLines,
    "",
    "\u7f3a\u5931\u4fe1\u606f",
    missingLines,
    "",
    "\u5efa\u8bae\u8ffd\u95ee",
    questionLines,
    "",
    `\u8bf4\u660e\uff1a${assessment.reasonSummary}`,
    uncertaintyLine
  ].filter(Boolean).join("\n");
}

export function renderCompare(result) {
  const lines = [
    `\u9996\u9009\uff1a${result.firstChoice?.itemId ?? "\u65e0"}`,
    `\u5907\u9009\uff1a${result.backupChoice?.itemId ?? "\u65e0"}`,
    result.firstChoiceSummary ? `\u9996\u9009\u539f\u56e0\uff1a${result.firstChoiceSummary}` : "",
    ""
  ];

  if (result.differenceHighlights.length > 0) {
    lines.push("\u5173\u952e\u5dee\u5f02");
    for (const difference of result.differenceHighlights) {
      lines.push(`- ${difference}`);
    }
    lines.push("");
  }

  lines.push("\u63a8\u8350\u987a\u5e8f");
  for (const row of result.ranking) {
    lines.push(`- #${row.rank} ${row.itemId} (${row.recommendation})`);
  }

  return lines.join("\n");
}

export function renderShortlist(items) {
  if (items.length === 0) {
    return "\u6682\u65e0\u6536\u85cf\u5019\u9009\u3002";
  }

  return items.map((item) => [
    item.itemId,
    `\u6807\u9898\uff1a${item.title}`,
    `\u4ef7\u683c\uff1a${item.price}`,
    `\u72b6\u6001\uff1a${item.status}`,
    `\u5907\u6ce8\uff1a${item.note || "-"}`,
    `\u4fdd\u5b58\u65f6\u95f4\uff1a${item.savedAt}`
  ].join("\n")).join("\n\n");
}

export function renderWatchList(tasks) {
  if (tasks.length === 0) {
    return "\u6682\u65e0\u76d1\u63a7\u4efb\u52a1\u3002";
  }

  return tasks.map((task) => [
    `#${task.id} ${task.name}`,
    `\u5173\u952e\u8bcd\uff1a${task.keyword}`,
    `\u4ef7\u683c\u533a\u95f4\uff1a${task.minPrice ?? "-"} ~ ${task.maxPrice ?? "-"}`,
    `\u65b0\u53d1\u7a97\u53e3\uff1a${task.freshHours ?? 6}h`,
    `\u544a\u8b66\u9608\u503c\uff1a${task.alertScore ?? 60}`,
    `\u7b5b\u9009\u6761\u4ef6\uff1a${formatWatchFilters(task.filters ?? {})}`,
    task.wantQuery ? `want \u9700\u6c42\uff1a${task.wantQuery}` : "",
    `\u6700\u8fd1\u8fd0\u884c\uff1a${task.lastRunAt ?? "-"}`
  ].filter(Boolean).join("\n")).join("\n\n");
}

export function renderWatchRun(task, diff, runAt, notifications = []) {
  const lines = [
    `watch #${task.id} \u8fd0\u884c\u5b8c\u6210`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${runAt}`,
    `\u65b0\u589e\uff1a${diff.newItems.length}`,
    `\u964d\u4ef7\uff1a${diff.priceDrops.length}`,
    `\u6d88\u5931\uff1a${diff.removedItems.length}`,
    `\u91cd\u70b9\u5173\u6ce8\uff1a${diff.highlightItems.length}`,
    `\u65b0\u63d0\u9192\uff1a${notifications.length}`
  ];

  if ((diff.alertItems ?? []).length > 0) {
    lines.push("");
    lines.push("\u9ad8\u4f18\u5148\u7ea7\u5019\u9009");
    for (const item of diff.alertItems.slice(0, 3)) {
      lines.push(`- ${item.itemId} | ${item.price} | \u76d1\u63a7\u4f18\u5148\u7ea7 ${item.watchPriorityScore} | ${item.historyLabel} | ${item.feedbackLabel} | ${formatTags(item.tags)}`);
    }
  }

  if (notifications.length > 0) {
    lines.push("");
    lines.push("\u672c\u8f6e\u65b0\u63d0\u9192");
    for (const item of notifications.slice(0, 3)) {
      lines.push(`- #${item.id} ${item.itemId} | ${item.price ?? "-"} | ${item.summary || "\u9996\u6b21\u547d\u4e2d"}`);
    }
  }

  return lines.join("\n");
}

export function renderWatchPoll(outputs, notifications) {
  const lines = [
    "\u81ea\u52a8\u5de1\u68c0\u7ed3\u679c",
    `- \u5df2\u8fd0\u884c watch\uff1a${outputs.length}`,
    `- \u65b0\u63d0\u9192\uff1a${notifications.length}`
  ];

  if (notifications.length === 0) {
    lines.push("");
    lines.push("\u672c\u8f6e\u6ca1\u6709\u65b0\u63d0\u9192\u3002");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("\u672c\u8f6e\u65b0\u63d0\u9192");
  for (const item of notifications) {
    lines.push(`- #${item.id} watch #${item.watchId} | ${item.itemId} | ${item.price ?? "-"} | ${item.summary || "\u9996\u6b21\u547d\u4e2d"}`);
    lines.push(`  \u67e5\u770b\uff1anpm.cmd run start -- notify show ${item.id}`);
  }

  return lines.join("\n");
}

export function renderWatchDiff(task, latestRun) {
  const lines = [
    `watch #${task.id} \u6700\u8fd1\u5dee\u5f02`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${latestRun.runAt}`,
    `\u65b0\u589e\uff1a${latestRun.diff.newItems.length}`,
    `\u964d\u4ef7\uff1a${latestRun.diff.priceDrops.length}`,
    `\u6d88\u5931\uff1a${latestRun.diff.removedItems.length}`,
    `\u91cd\u70b9\u5173\u6ce8\uff1a${latestRun.diff.highlightItems.length}`
  ];

  if ((latestRun.diff.alertItems ?? []).length > 0) {
    lines.push("");
    lines.push("\u9ad8\u4f18\u5148\u7ea7\u5019\u9009");
    for (const item of latestRun.diff.alertItems.slice(0, 3)) {
      lines.push(`- ${item.itemId} | ${item.price} | \u76d1\u63a7\u4f18\u5148\u7ea7 ${item.watchPriorityScore} | ${item.historyLabel} | ${item.feedbackLabel} | ${formatTags(item.tags)}`);
    }
  }

  return lines.join("\n");
}

export function renderWatchAlerts(task, latestRun, feedbackByItem = new Map()) {
  const alertItems = latestRun.diff.alertItems ?? [];
  if (alertItems.length === 0) {
    return [
      `watch #${task.id} \u544a\u8b66\u5217\u8868`,
      `\u8fd0\u884c\u65f6\u95f4\uff1a${latestRun.runAt}`,
      "\u672c\u8f6e\u6ca1\u6709\u7b26\u5408\u6761\u4ef6\u7684\u6361\u6f0f\u5019\u9009\u3002"
    ].join("\n");
  }

  return [
    `watch #${task.id} \u544a\u8b66\u5217\u8868`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${latestRun.runAt}`,
    ...alertItems.map((item, index) => {
      const feedback = feedbackByItem.get(item.itemId);
      return `#${index + 1} ${item.itemId}\n\u4ef7\u683c\uff1a${item.price}\n\u76d1\u63a7\u4f18\u5148\u7ea7\uff1a${item.watchPriorityScore}\n\u7b49\u7ea7\uff1a${item.opportunityLevel} (${item.opportunityScore}\u5206)\n\u4e0a\u67b6\u65f6\u6548\uff1a${item.freshnessLabel}\n\u6025\u5356\u4fe1\u53f7\uff1a${item.urgencyLabel}\n\u5386\u53f2\u4ef7\u683c\uff1a${item.historySummary}\n\u5b66\u4e60\u4fe1\u53f7\uff1a${item.feedbackLabel}\n\u5b66\u4e60\u8bf4\u660e\uff1a${item.feedbackSummary}\n\u590d\u76d8\uff1a${feedback ? formatReviewResult(feedback.result) : "\u672a\u590d\u76d8"}${feedback?.reasons?.length ? `\n\u539f\u56e0\u6807\u7b7e\uff1a${formatReasons(feedback.reasons)}` : ""}${feedback?.evidence?.length ? `\n\u6838\u9a8c\u6750\u6599\uff1a${formatEvidence(feedback.evidence)}` : ""}${feedback?.note ? `\n\u5907\u6ce8\uff1a${feedback.note}` : ""}\n\u6807\u7b7e\uff1a${formatTags(item.tags)}`;
    })
  ].join("\n\n");
}

export function renderWatchNotifications(notifications) {
  if (notifications.length === 0) {
    return "\u5f53\u524d\u6ca1\u6709\u672a\u5904\u7406\u7684\u63d0\u9192\u3002";
  }

  return [
    "\u63d0\u9192\u5217\u8868",
    ...notifications.map((item) => [
      `#${item.id} [${item.status === "read" ? "\u5df2\u8bfb" : "\u672a\u8bfb"}] watch #${item.watchId} ${item.watchName}`,
      `\u5546\u54c1\uff1a${item.itemId}`,
      `\u7ed3\u8bba\uff1a${item.brief || "-"}`,
      `\u6807\u9898\uff1a${item.title}`,
      `\u4ef7\u683c\uff1a${item.price ?? "-"}`,
      `\u89e6\u53d1\uff1a${item.summary || "\u9996\u6b21\u8fdb\u5165\u544a\u8b66\u5217\u8868"}`,
      `\u65f6\u95f4\uff1a${item.createdAt}`
    ].join("\n"))
  ].join("\n\n");
}

export function renderWatchNotificationDetail(notification, assessment = null) {
  const lines = [
    `\u63d0\u9192 #${notification.id}`,
    `- \u72b6\u6001\uff1a${notification.status === "read" ? "\u5df2\u8bfb" : "\u672a\u8bfb"}`,
    `- watch\uff1a#${notification.watchId} ${notification.watchName}`,
    `- \u5546\u54c1\uff1a${notification.itemId}`,
    `- \u6807\u9898\uff1a${notification.title}`,
    `- \u4ef7\u683c\uff1a${notification.price ?? "-"}`,
    `- \u7ed3\u8bba\uff1a${notification.brief || "-"}`,
    `- \u89e6\u53d1\uff1a${notification.summary || "\u9996\u6b21\u8fdb\u5165\u544a\u8b66\u5217\u8868"}`,
    `- \u521b\u5efa\u65f6\u95f4\uff1a${notification.createdAt}`
  ];

  if (assessment) {
    const leadRisk = assessment.riskFlags?.[0];
    lines.push(`- \u4e00\u773c\u7ed3\u8bba\uff1a${assessment.recommendation}`);
    lines.push(`- \u4e3a\u4ec0\u4e48\u503c\u5f97\u770b\uff1a${assessment.reasonSummary}`);
    lines.push(`- \u4e3b\u8981\u98ce\u9669\uff1a${leadRisk ? leadRisk.title : "\u6682\u672a\u89c1\u660e\u663e\u9ad8\u98ce\u9669"}`);
  }

  lines.push("");
  lines.push("\u4e0b\u4e00\u6b65\u547d\u4ee4");
  lines.push(`- assess\uff1anpm.cmd run start -- assess ${notification.itemId}`);
  lines.push(`- save\uff1anpm.cmd run start -- save ${notification.itemId}`);
  lines.push(`- \u6807\u8bb0\u5df2\u8bfb\uff1anpm.cmd run start -- notify read ${notification.id}`);
  return lines.join("\n");
}

export function renderWatchNotificationSummary(summary) {
  const lines = [
    "\u63d0\u9192\u7b80\u62a5",
    `- \u603b\u6570\uff1a${summary.total}`
  ];

  if ((summary.byWatch?.length ?? 0) > 0) {
    lines.push("");
    lines.push("\u6309 watch \u6c47\u603b");
    for (const item of summary.byWatch) {
      lines.push(`- #${item.watchId} ${item.watchName}\uff1a${item.count} \u6761${item.lowestPrice !== null ? ` | \u6700\u4f4e\u4ef7 ${item.lowestPrice}` : ""}`);
    }
  }

  if ((summary.byConclusion?.length ?? 0) > 0) {
    lines.push("");
    lines.push("\u6309\u7ed3\u8bba\u6c47\u603b");
    for (const item of summary.byConclusion) {
      lines.push(`- ${item.label}\uff1a${item.count} \u6761`);
    }
  }

  return lines.join("\n");
}

export function renderWatchFeedbackStats(task, summary, entries, model) {
  const lines = [
    `watch #${task.id} \u590d\u76d8\u7edf\u8ba1`,
    `\u5df2\u590d\u76d8\uff1a${summary.total}`,
    `\u6210\u4ea4\uff1a${summary.deal}`,
    `\u8054\u7cfb\u540e\u653e\u5f03\uff1a${summary.pass}`,
    `\u5356\u5bb6\u4e0d\u9760\u8c31\uff1a${summary.sellerRisk}`,
    `\u4fe1\u606f\u4e0d\u5b9e\uff1a${summary.misleading}`,
    `\u8df3\u8fc7\uff1a${summary.skip}`,
    `\u6210\u4ea4\u7387\uff1a${summary.successRate === null ? "-" : `${summary.successRate}%`}`
  ];

  lines.push(
    `\u6b63\u5411\u4fe1\u53f7\uff1a${(model?.positiveSignals?.length ?? 0) > 0 ? model.positiveSignals.map((item) => item.label).join(" / ") : "\u6682\u65e0\u660e\u663e\u96c6\u4e2d\u547d\u4e2d\u6a21\u5f0f"}`
  );
  lines.push(
    `\u566a\u58f0\u4fe1\u53f7\uff1a${(model?.negativeSignals?.length ?? 0) > 0 ? model.negativeSignals.map((item) => item.label).join(" / ") : "\u6682\u65e0\u660e\u663e\u96c6\u4e2d\u8bef\u62a5\u6a21\u5f0f"}`
  );
  lines.push(
    `\u9ad8\u9891\u539f\u56e0\uff1a${(summary.topReasons?.length ?? 0) > 0 ? summary.topReasons.map((item) => `${item.label} x${item.count}`).join(" / ") : "\u6682\u65e0"}`
  );
  lines.push(
    `\u9ad8\u9891\u6838\u9a8c\uff1a${(summary.topEvidence?.length ?? 0) > 0 ? summary.topEvidence.map((item) => `${item.label} x${item.count}`).join(" / ") : "\u6682\u65e0"}`
  );

  if (entries.length === 0) {
    lines.push("");
    lines.push("\u6682\u65e0\u590d\u76d8\u8bb0\u5f55\u3002");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("\u6700\u8fd1\u590d\u76d8");
  for (const entry of entries.slice(0, 10)) {
    lines.push(`- ${entry.itemId} | ${formatReviewResult(entry.result)} | ${entry.price ?? "-"} | ${entry.reviewedAt}${entry.reasons?.length ? ` | \u539f\u56e0\uff1a${formatReasons(entry.reasons)}` : ""}${entry.evidence?.length ? ` | \u6838\u9a8c\uff1a${formatEvidence(entry.evidence)}` : ""}${entry.note ? ` | \u5907\u6ce8\uff1a${entry.note}` : ""}`);
  }

  return lines.join("\n");
}

export function renderReportPrice(keyword, report) {
  return [
    `\u4ef7\u683c\u6458\u8981\uff1a${keyword}`,
    `\u6837\u672c\u6570\uff1a${report.sampleSize}`,
    `\u4e2d\u4f4d\u6570\uff1a${report.median}`,
    `\u53c2\u8003\u533a\u95f4\uff1a${report.priceRange[0]} - ${report.priceRange[1]}`,
    `\u6700\u4f4e\u4ef7\uff1a${report.min}`,
    `\u6700\u9ad8\u4ef7\uff1a${report.max}`
  ].join("\n");
}
