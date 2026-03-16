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

const FIELD_LABELS = {
  batteryHealth: "\u7535\u6c60\u5065\u5eb7",
  repairHistory: "\u7ef4\u4fee\u60c5\u51b5",
  screenCondition: "\u5c4f\u5e55\u72b6\u6001",
  version: "\u7248\u672c",
  accessories: "\u914d\u4ef6\u60c5\u51b5"
};

const UNCERTAINTY_LABELS = {
  UNCERTAIN_SAMPLE_LOW: "\u53ef\u6bd4\u6837\u672c\u4e0d\u8db3",
  UNCERTAIN_MISSING_FIELDS: "\u5173\u952e\u4fe1\u606f\u7f3a\u5931\u8f83\u591a"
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
    `- watch tasks: ${status.watchCount}`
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

  return assessments.map((assessment, index) => [
    `#${index + 1} ${assessment.title}`,
    `\u4ef7\u683c\uff1a${assessment.price}`,
    `\u4ef7\u683c\u5224\u65ad\uff1a${assessment.priceLevel}`,
    `\u98ce\u9669\uff1a${riskSummary(assessment)}`,
    `\u5efa\u8bae\uff1a${assessment.recommendation}`,
    `\u7406\u7531\uff1a${assessment.reasonSummary}`
  ].join("\n")).join("\n\n");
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
    `\u6700\u8fd1\u8fd0\u884c\uff1a${task.lastRunAt ?? "-"}`
  ].join("\n")).join("\n\n");
}

export function renderWatchRun(task, diff, runAt) {
  return [
    `watch #${task.id} \u8fd0\u884c\u5b8c\u6210`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${runAt}`,
    `\u65b0\u589e\uff1a${diff.newItems.length}`,
    `\u964d\u4ef7\uff1a${diff.priceDrops.length}`,
    `\u6d88\u5931\uff1a${diff.removedItems.length}`,
    `\u91cd\u70b9\u5173\u6ce8\uff1a${diff.highlightItems.length}`
  ].join("\n");
}

export function renderWatchDiff(task, latestRun) {
  return [
    `watch #${task.id} \u6700\u8fd1\u5dee\u5f02`,
    `\u8fd0\u884c\u65f6\u95f4\uff1a${latestRun.runAt}`,
    `\u65b0\u589e\uff1a${latestRun.diff.newItems.length}`,
    `\u964d\u4ef7\uff1a${latestRun.diff.priceDrops.length}`,
    `\u6d88\u5931\uff1a${latestRun.diff.removedItems.length}`,
    `\u91cd\u70b9\u5173\u6ce8\uff1a${latestRun.diff.highlightItems.length}`
  ].join("\n");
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
