function riskSummary(assessment) {
  const byLevel = assessment.riskFlags.reduce((result, flag) => {
    result[flag.level] = (result[flag.level] ?? 0) + 1;
    return result;
  }, {});

  return [`critical ${byLevel.critical ?? 0}`, `high ${byLevel.high ?? 0}`, `medium ${byLevel.medium ?? 0}`].join(", ");
}

export function renderStatus(status, config, paths) {
  return [
    "当前状态",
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
    return `没有找到关键词“${keyword}”的商品。`;
  }

  return items.map((item, index) => [
    `#${index + 1} ${item.itemId}`,
    `标题: ${item.title}`,
    `价格: ${item.price}`,
    `发布时间: ${item.publishTime}`,
    `卖家: ${item.sellerName}`,
    `图片数: ${item.imageCount}`
  ].join("\n")).join("\n\n");
}

export function renderItem(item) {
  return [
    item.title,
    `价格: ${item.price}`,
    `发布时间: ${item.publishTime}`,
    `卖家: ${item.sellerName}`,
    `图片数: ${item.imageCount}`,
    `标准化: ${item.normalizedFields.brand} / ${item.normalizedFields.model} / ${item.normalizedFields.capacity}`,
    `描述: ${item.description}`
  ].join("\n");
}

export function renderPick(keyword, assessments) {
  if (assessments.length === 0) {
    return `没有找到关键词“${keyword}”的候选商品。`;
  }

  return assessments.map((assessment, index) => [
    `#${index + 1} ${assessment.title}`,
    `价格: ${assessment.price}`,
    `价格判断: ${assessment.priceLevel}`,
    `风险: ${riskSummary(assessment)}`,
    `建议: ${assessment.recommendation}`,
    `原因: ${assessment.reasonSummary}`
  ].join("\n")).join("\n\n");
}

export function renderAssess(assessment) {
  const riskLines = assessment.riskFlags.length
    ? assessment.riskFlags.map((flag) => `- [${flag.level}] ${flag.title}: ${flag.reason}`).join("\n")
    : "- 未命中明显风险规则";
  const missingLines = assessment.missingFields.length
    ? assessment.missingFields.map((field) => `- ${field}`).join("\n")
    : "- 无明显缺失";
  const questionLines = assessment.questionChecklist.map((item) => `- ${item}`).join("\n");

  return [
    `结论: ${assessment.recommendation}`,
    "",
    "价格判断",
    `- 当前价格: ${assessment.price}`,
    `- 参考区间: ${assessment.referencePriceRange[0]} - ${assessment.referencePriceRange[1]}`,
    `- 样本数: ${assessment.sampleSize}`,
    `- 判断: ${assessment.priceLevel}`,
    "",
    "风险信号",
    riskLines,
    "",
    "缺失信息",
    missingLines,
    "",
    "建议追问",
    questionLines,
    "",
    `说明: ${assessment.reasonSummary}`,
    assessment.uncertaintyFlags.length ? `不确定性: ${assessment.uncertaintyFlags.join(", ")}` : ""
  ].filter(Boolean).join("\n");
}

export function renderCompare(result) {
  const lines = [
    `首选: ${result.firstChoice?.itemId ?? "无"}`,
    `备选: ${result.backupChoice?.itemId ?? "无"}`,
    ""
  ];

  if (result.differenceHighlights.length > 0) {
    lines.push("关键差异");
    for (const difference of result.differenceHighlights) {
      lines.push(`- ${difference}`);
    }
    lines.push("");
  }

  lines.push("推荐顺序");
  for (const row of result.ranking) {
    lines.push(`- #${row.rank} ${row.itemId} (${row.recommendation})`);
  }

  return lines.join("\n");
}

export function renderShortlist(items) {
  if (items.length === 0) {
    return "Shortlist is empty.";
  }

  return items.map((item) => [
    item.itemId,
    `标题: ${item.title}`,
    `价格: ${item.price}`,
    `状态: ${item.status}`,
    `备注: ${item.note || "-"}`,
    `保存时间: ${item.savedAt}`
  ].join("\n")).join("\n\n");
}

export function renderWatchList(tasks) {
  if (tasks.length === 0) {
    return "Watch list is empty.";
  }

  return tasks.map((task) => [
    `#${task.id} ${task.name}`,
    `关键词: ${task.keyword}`,
    `价格区间: ${task.minPrice ?? "-"} ~ ${task.maxPrice ?? "-"}`,
    `最近运行: ${task.lastRunAt ?? "-"}`
  ].join("\n")).join("\n\n");
}

export function renderWatchRun(task, diff, runAt) {
  return [
    `watch #${task.id} 运行完成`,
    `运行时间: ${runAt}`,
    `新增: ${diff.newItems.length}`,
    `降价: ${diff.priceDrops.length}`,
    `消失: ${diff.removedItems.length}`,
    `重点关注: ${diff.highlightItems.length}`
  ].join("\n");
}

export function renderWatchDiff(task, latestRun) {
  return [
    `watch #${task.id} 最近差异`,
    `运行时间: ${latestRun.runAt}`,
    `新增: ${latestRun.diff.newItems.length}`,
    `降价: ${latestRun.diff.priceDrops.length}`,
    `消失: ${latestRun.diff.removedItems.length}`,
    `重点关注: ${latestRun.diff.highlightItems.length}`
  ].join("\n");
}

export function renderReportPrice(keyword, report) {
  return [
    `价格摘要: ${keyword}`,
    `样本数: ${report.sampleSize}`,
    `中位数: ${report.median}`,
    `参考区间: ${report.priceRange[0]} - ${report.priceRange[1]}`,
    `最低价: ${report.min}`,
    `最高价: ${report.max}`
  ].join("\n");
}
