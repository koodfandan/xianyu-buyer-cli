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

function formatFeedbackResult(result) {
  switch (result) {
    case "hit":
      return "\u5df2\u547d\u4e2d";
    case "miss":
      return "\u8bef\u62a5";
    case "skip":
      return "\u5df2\u8df3\u8fc7";
    default:
      return "\u672a\u590d\u76d8";
  }
}

function formatHardBlocks(hardBlocks) {
  return hardBlocks.length > 0 ? hardBlocks.map((block) => block.label).join(" / ") : "\u65e0";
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

export function renderStatus(status, config, paths) {
  return [
    "\u5f53\u524d\u72b6\u6001",
    `- config: ${paths.configPath}`,
    `- runtime: ${paths.runtimeDir}`,
    `- source mode: ${config.source.mode}`,
    `- export dir: ${config.export.dir}`,
    "- storage: local json",
    `- shortlist items: ${status.shortlistCount}`,
    `- watch tasks: ${status.watchCount}`,
    `- watch feedback: ${status.watchFeedbackCount ?? 0}`
  ].join("\n");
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
  if (assessments.length === 0) {
    return `\u6ca1\u6709\u627e\u5230\u5173\u952e\u8bcd\u201c${keyword}\u201d\u7684\u5019\u9009\u5546\u54c1\u3002`;
  }

  const summary = {
    priority: assessments.filter((item) => item.recommendation === "\u4f18\u5148\u8054\u7cfb").length,
    observe: assessments.filter((item) => item.recommendation === "\u7ee7\u7eed\u89c2\u5bdf").length,
    cautious: assessments.filter((item) => item.recommendation === "\u8c28\u614e\u8d2d\u4e70").length
  };

  return [
    `\u603b\u89c8\uff1a\u5efa\u8bae\u4f18\u5148\u8054\u7cfb ${summary.priority} \u4e2a\uff0c\u7ee7\u7eed\u89c2\u5bdf ${summary.observe} \u4e2a\uff0c\u8c28\u614e\u8d2d\u4e70 ${summary.cautious} \u4e2a`,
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
  ].join("\n");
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
    `\u6700\u8fd1\u8fd0\u884c\uff1a${task.lastRunAt ?? "-"}`
  ].join("\n")).join("\n\n");
}

export function renderWatchRun(task, diff, runAt) {
  const lines = [
    `watch #${task.id} \u8fd0\u884c\u5b8c\u6210`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${runAt}`,
    `\u65b0\u589e\uff1a${diff.newItems.length}`,
    `\u964d\u4ef7\uff1a${diff.priceDrops.length}`,
    `\u6d88\u5931\uff1a${diff.removedItems.length}`,
    `\u91cd\u70b9\u5173\u6ce8\uff1a${diff.highlightItems.length}`
  ];

  if ((diff.alertItems ?? []).length > 0) {
    lines.push("");
    lines.push("\u9ad8\u4f18\u5148\u7ea7\u5019\u9009");
    for (const item of diff.alertItems.slice(0, 3)) {
      lines.push(`- ${item.itemId} | ${item.price} | 监控优先级 ${item.watchPriorityScore} | ${item.historyLabel} | ${item.feedbackLabel} | ${formatTags(item.tags)}`);
    }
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
      lines.push(`- ${item.itemId} | ${item.price} | 监控优先级 ${item.watchPriorityScore} | ${item.historyLabel} | ${item.feedbackLabel} | ${formatTags(item.tags)}`);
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
      return `#${index + 1} ${item.itemId}\n\u4ef7\u683c\uff1a${item.price}\n\u76d1\u63a7\u4f18\u5148\u7ea7\uff1a${item.watchPriorityScore}\n\u7b49\u7ea7\uff1a${item.opportunityLevel} (${item.opportunityScore}\u5206)\n\u4e0a\u67b6\u65f6\u6548\uff1a${item.freshnessLabel}\n\u6025\u5356\u4fe1\u53f7\uff1a${item.urgencyLabel}\n\u5386\u53f2\u4ef7\u683c\uff1a${item.historySummary}\n\u5b66\u4e60\u4fe1\u53f7\uff1a${item.feedbackLabel}\n\u5b66\u4e60\u8bf4\u660e\uff1a${item.feedbackSummary}\n\u590d\u76d8\uff1a${feedback ? formatFeedbackResult(feedback.result) : "\u672a\u590d\u76d8"}${feedback?.note ? `\n\u5907\u6ce8\uff1a${feedback.note}` : ""}\n\u6807\u7b7e\uff1a${formatTags(item.tags)}`;
    })
  ].join("\n\n");
}

export function renderWatchFeedbackStats(task, summary, entries, model) {
  const lines = [
    `watch #${task.id} \u590d\u76d8\u7edf\u8ba1`,
    `\u5df2\u590d\u76d8\uff1a${summary.total}`,
    `\u547d\u4e2d\uff1a${summary.hit}`,
    `\u8bef\u62a5\uff1a${summary.miss}`,
    `\u8df3\u8fc7\uff1a${summary.skip}`,
    `\u547d\u4e2d\u7387\uff1a${summary.hitRate === null ? "-" : `${summary.hitRate}%`}`
  ];

  lines.push(
    `\u6b63\u5411\u4fe1\u53f7\uff1a${(model?.positiveSignals?.length ?? 0) > 0 ? model.positiveSignals.map((item) => item.label).join(" / ") : "\u6682\u65e0\u660e\u663e\u96c6\u4e2d\u547d\u4e2d\u6a21\u5f0f"}`
  );
  lines.push(
    `\u566a\u58f0\u4fe1\u53f7\uff1a${(model?.negativeSignals?.length ?? 0) > 0 ? model.negativeSignals.map((item) => item.label).join(" / ") : "\u6682\u65e0\u660e\u663e\u96c6\u4e2d\u8bef\u62a5\u6a21\u5f0f"}`
  );

  if (entries.length === 0) {
    lines.push("");
    lines.push("\u6682\u65e0\u590d\u76d8\u8bb0\u5f55\u3002");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("\u6700\u8fd1\u590d\u76d8");
  for (const entry of entries.slice(0, 10)) {
    lines.push(`- ${entry.itemId} | ${formatFeedbackResult(entry.result)} | ${entry.price ?? "-"} | ${entry.reviewedAt}${entry.note ? ` | ${entry.note}` : ""}`);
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
