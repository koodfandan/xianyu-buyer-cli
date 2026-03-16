#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgv } from "./lib/args.js";
import { AppError, toAppError } from "./lib/errors.js";
import {
  formatReviewEvidence,
  formatReviewReason,
  formatReviewResult,
  listSupportedReviewEvidence,
  listSupportedReviewReasons,
  listSupportedReviewResults,
  normalizeReviewEvidence,
  normalizeReviewReasons,
  normalizeReviewResult as normalizeWatchReviewResult
} from "./lib/watch-feedback.js";
import { ensureRuntime, getRuntimePaths, loadConfig, saveConfig } from "./lib/runtime.js";
import {
  applyBuyerPreset,
  extractPresetOptions,
  getPresetPackageType,
  getBuyerPreset,
  isReservedPresetName,
  listPresetOptionKeys,
  listBuyerPresets,
  normalizeCustomPresetName
} from "./lib/presets-clean.js";
import {
  assertProfileAllowsAction,
  describeProfileRestrictions,
  evaluateCurrentSourceAccess,
  getProfileStateNote,
  listProfileModes,
  normalizeProfileMode,
  resolveProfile
} from "./lib/profile.js";
import {
  addShortlistItem,
  addWatchTask,
  getLatestWatchRun,
  getStatusSummary,
  getWatchNotification,
  getWatchTask,
  initDb,
  listWatchNotifications,
  listWatchFeedback,
  listWatchRuns,
  listShortlist,
  listWatchTasks,
  markWatchNotificationRead,
  removeShortlistItem,
  removeWatchTask,
  saveWatchFeedback,
  saveWatchNotifications,
  saveWatchRun,
  summarizeWatchNotifications,
  summarizeWatchFeedback,
  updateShortlistNote
} from "./db.js";
import { getActiveAdapter } from "./adapters/index.js";
import { normalizePhoneItem, normalizePhoneItems } from "./normalizers/phone-clean.js";
import { assessItem, rankOpportunity } from "./services/assessment-clean.js";
import { compareAssessments } from "./services/compare-clean.js";
import {
  buildAdaptiveFeatureKeys,
  buildFeedbackModel,
  buildFeedbackSignal,
  buildPriceHistorySignal,
  buildWatchPriorityScore
} from "./services/watch-history-clean.js";
import { buildPriceBaseline } from "./rules/pricing-clean.js";
import {
  renderAssess,
  renderCheap,
  renderCompare,
  renderFind,
  renderItem,
  renderLatest,
  renderPick,
  renderPresetValidation,
  renderReportPrice,
  renderSearch,
  renderShortlist,
  renderStatus,
  renderWant,
  renderWatchNotificationDetail,
  renderWatchNotifications,
  renderWatchNotificationSummary,
  renderWatchFeedbackStats,
  renderWatchAlerts,
  renderWatchDiff,
  renderWatchList,
  renderWatchPoll,
  renderWatchRun
} from "./renderers/text-clean.js";
import {
  buildWantBudgetSuggestions,
  buildWantCommandSuggestions,
  buildWantFollowUpQuestions,
  buildWantScenarioCommand,
  buildWantSuggestions,
  filterWantCategory,
  listWantScenarioSeeds,
  parseWantIntent
} from "./lib/want-clean.js";
import {
  clearWantSession,
  requireWantSession,
  saveWantSession
} from "./lib/want-session.js";
import {
  getLatestRawSnapshot,
  listRawSnapshots,
  readRawSnapshotPreview
} from "./adapters/real/snapshot-store.js";
import { parseItemPayloadDetailed, parseSearchPayloadDetailed } from "./adapters/real/parsers.js";

function createPrinter(io = {}) {
  const stdout = io.stdout ?? ((value) => console.log(value));
  return (result, options = {}) => {
    if (options.json) {
      stdout(JSON.stringify(result, null, 2));
      return;
    }

    stdout(result);
  };
}

function requireValue(value, code, message) {
  if (value === undefined || value === null || value === "") {
    throw new AppError(code, message, { exitCode: 2 });
  }

  return value;
}

function coerceConfigValue(value) {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  if (value === "null") {
    return null;
  }
  if (/^-?\d+(?:\.\d+)?$/.test(value)) {
    return Number(value);
  }
  return value;
}

function mergeWantQuery(previousQuery, fragment) {
  const base = String(previousQuery ?? "").trim();
  const extra = String(fragment ?? "").trim();
  if (!extra) {
    return base;
  }
  if (!base) {
    return extra;
  }
  if (base === extra || base.endsWith(extra) || base.includes(` ${extra} `)) {
    return base;
  }
  return `${base} ${extra}`.trim();
}

function usesAsyncAdapter(adapter) {
  return typeof adapter.searchItemsAsync === "function";
}

async function adapterSearch(adapter, input) {
  return usesAsyncAdapter(adapter) ? adapter.searchItemsAsync(input) : adapter.searchItems(input);
}

async function adapterGetItem(adapter, ref) {
  return typeof adapter.getItemByRefAsync === "function" ? adapter.getItemByRefAsync(ref) : adapter.getItemByRef(ref);
}

async function resolveUniverse(adapter, seedItem, fallbackItems = []) {
  if (adapter.sourceLabel !== "real") {
    return normalizePhoneItems(adapter.getAllItems());
  }

  if (fallbackItems.length > 0) {
    return normalizePhoneItems(fallbackItems);
  }

  const keyword = [seedItem.normalizedFields.model, seedItem.normalizedFields.capacity]
    .filter((value) => value && value !== "unknown")
    .join(" ") || seedItem.title;

  try {
    const items = await adapterSearch(adapter, {
      keyword,
      limit: 30,
      sort: "price-asc"
    });
    return normalizePhoneItems(items.length > 0 ? items : [seedItem]);
  } catch {
    return [seedItem];
  }
}

async function buildAssessments(adapter, items, explicitUniverse, options = {}) {
  if (items.length === 0) {
    return [];
  }

  const universe = explicitUniverse ?? await resolveUniverse(adapter, items[0], items);
  return items.map((item) => assessItem(item, universe, options));
}

function exportFile(fileName, content, format, outPath) {
  const config = loadConfig();
  const baseDir = outPath ? path.dirname(path.resolve(outPath)) : config.export.dir;
  fs.mkdirSync(baseDir, { recursive: true });
  const finalPath = outPath ?? path.join(baseDir, `${fileName}.${format}`);
  fs.writeFileSync(finalPath, content);
  return finalPath;
}

function buildPresetExportPayload(entries) {
  return {
    type: getPresetPackageType(),
    version: 1,
    exportedAt: new Date().toISOString(),
    presets: Object.fromEntries(entries.map(([key, preset]) => [key, preset]))
  };
}

function sanitizeImportedPresetRecord(key, preset) {
  const normalizedKey = normalizeCustomPresetName(key);
  if (!normalizedKey || isReservedPresetName(normalizedKey)) {
    return null;
  }
  if (!preset || typeof preset !== "object") {
    return null;
  }

  const options = extractPresetOptions(preset.options ?? {});
  if (Object.keys(options).length === 0) {
    return null;
  }

  return [
    normalizedKey,
    {
      label: typeof preset.label === "string" && preset.label.trim() ? preset.label.trim() : normalizedKey,
      summary: typeof preset.summary === "string" && preset.summary.trim() ? preset.summary.trim() : "\u5bfc\u5165\u7684\u81ea\u5b9a\u4e49\u9884\u8bbe",
      options
    }
  ];
}

function ensureWritablePresetName(nameInput, config, options = {}) {
  const key = normalizeCustomPresetName(nameInput);
  if (!key) {
    throw new AppError("E_PRESET_NAME_INVALID", "Preset name cannot be empty", { exitCode: 2 });
  }
  if (isReservedPresetName(key)) {
    throw new AppError("E_PRESET_NAME_RESERVED", `Preset name is reserved: ${key}`, { exitCode: 2 });
  }
  if (config.presets.custom[key] && options.allowExisting !== true) {
    throw new AppError("E_PRESET_ALREADY_EXISTS", `Custom preset already exists: ${key}`, { exitCode: 2 });
  }
  return key;
}

function buildCustomPresetDefinition(key, existingPreset, basePreset, options) {
  const extractedOptions = extractPresetOptions(options);
  const mergedOptions = {
    ...(basePreset?.options ?? existingPreset?.options ?? {}),
    ...extractedOptions
  };
  for (const field of parsePresetClearKeys(options.clear)) {
    delete mergedOptions[field];
  }

  if (Object.keys(mergedOptions).length === 0) {
    throw new AppError("E_PRESET_OPTIONS_EMPTY", "Preset needs at least one filter option or a valid --from preset", { exitCode: 2 });
  }

  return {
    label: typeof options.label === "string" && options.label.trim()
      ? options.label.trim()
      : existingPreset?.label ?? basePreset?.label ?? key,
    summary: typeof options.summary === "string" && options.summary.trim()
      ? options.summary.trim()
      : existingPreset?.summary ?? basePreset?.summary ?? "\u81ea\u5b9a\u4e49\u9884\u8bbe",
    options: mergedOptions
  };
}

function parsePresetClearKeys(value) {
  if (value === undefined || value === null || value === "") {
    return [];
  }

  const allowed = new Set(listPresetOptionKeys());
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => allowed.has(item));
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id)) {
    throw new AppError("E_WATCH_INVALID_ID", `Invalid watch id: ${value}`, { exitCode: 2 });
  }
  return id;
}

function buildWatchNotifications(task, previousRun, diff, runAt) {
  const previousAlertIds = new Set((previousRun?.diff?.alertItems ?? []).map((item) => item.itemId));
  return (diff.alertItems ?? [])
    .filter((item) => !previousAlertIds.has(item.itemId))
    .map((item) => ({
      watchId: task.id,
      watchName: task.name,
      itemId: item.itemId,
      title: item.title,
      price: item.price,
      runAt,
      reason: "new-alert",
      brief: `${item.recommendation} | ${item.watchPriorityScore}\u5206 | ${item.opportunityLevel}`,
      summary: [
        item.freshnessLabel,
        item.historyLabel,
        item.feedbackLabel
      ].filter(Boolean).join(" / ")
    }));
}

function buildWatchTaskName(keyword, options = {}) {
  const parts = [options.name ?? keyword];
  if (options.capacity) {
    parts.push(String(options.capacity));
  }
  if (options.version) {
    parts.push(String(options.version));
  }
  if (options.color) {
    parts.push(String(options.color));
  }
  return parts.join(" | ");
}

async function runWatchTasks(adapter, tasks) {
  const universe = adapter.sourceLabel === "real" ? [] : normalizePhoneItems(adapter.getAllItems());
  const outputs = [];

  for (const task of tasks) {
    const rawResults = normalizePhoneItems(await adapterSearch(adapter, {
      keyword: task.keyword,
      minPrice: task.minPrice ?? undefined,
      maxPrice: task.maxPrice ?? undefined,
      limit: task.limitCount ?? 30,
      sort: "latest"
    }));
    const fieldFilteredResults = applyBuyerFilters(rawResults, task.filters ?? {});
    const assessedFiltered = applyAssessmentFilters(
      await buildAssessments(adapter, fieldFilteredResults, normalizePhoneItems(fieldFilteredResults), { profile: "watch" }),
      task.filters ?? {}
    );
    const results = assessedFiltered
      .map((assessment) => fieldFilteredResults.find((item) => item.itemId === assessment.itemId))
      .filter(Boolean);
    const previous = getLatestWatchRun(task.id);
    const historyRuns = listWatchRuns(task.id, 5);
    const diffUniverse = universe.length > 0 ? universe : rawResults;
    const diff = await buildWatchDiffAsync(
      adapter,
      task,
      previous?.snapshot ?? [],
      results,
      diffUniverse,
      historyRuns
    );
    const runAt = saveWatchRun(task.id, results, diff);
    const notifications = saveWatchNotifications(buildWatchNotifications(task, previous, diff, runAt));
    outputs.push({ task, diff, runAt, notifications });
  }

  return outputs;
}

function buildProfilePayload(config) {
  const profile = resolveProfile(config);
  return {
    ...profile,
    restrictions: describeProfileRestrictions(config),
    stateNote: getProfileStateNote(config),
    sourceAccess: evaluateCurrentSourceAccess(config)
  };
}

const RECOMMENDATION_WEIGHT = {
  "\u4f18\u5148\u8054\u7cfb": 3,
  "\u7ee7\u7eed\u89c2\u5bdf": 2,
  "\u8c28\u614e\u8d2d\u4e70": 0
};

const FRESHNESS_WEIGHT = {
  "just-listed": 5,
  fresh: 4,
  today: 3,
  recent: 2,
  stale: 1,
  unknown: 0
};

const WATCH_FILTER_OPTION_KEYS = [
  "capacity",
  "version",
  "color",
  "repair-history",
  "accessories",
  "battery",
  "min-battery",
  "face-to-face",
  "hours",
  "price-level",
  "recommendation",
  "risk-level",
  "max-risk-level"
];

function resolveScanLimit(options, minimum = 30) {
  return Math.max(options.scan ?? 0, options.top ?? 0, minimum);
}

function extractWatchFilters(options = {}) {
  const filters = {};
  for (const key of WATCH_FILTER_OPTION_KEYS) {
    const value = options[key];
    if (value === undefined || value === null || value === "" || value === false) {
      continue;
    }
    filters[key] = value;
  }
  return filters;
}

function normalizeCapacityFilter(value) {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) {
    return "";
  }
  if (/^\d+$/.test(raw)) {
    return `${raw}G`;
  }
  if (/^\d+GB$/.test(raw)) {
    return `${raw.replace("GB", "")}G`;
  }
  return raw;
}

function normalizeVersionFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["国行", "cn", "china"].includes(raw)) {
    return "\u56fd\u884c";
  }
  if (["美版", "us", "usa"].includes(raw)) {
    return "\u7f8e\u7248";
  }
  if (["港版", "hk", "hongkong"].includes(raw)) {
    return "\u6e2f\u7248";
  }
  return String(value).trim();
}

function normalizeColorFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["黑", "黑色", "black"].includes(raw)) {
    return "\u9ed1\u8272";
  }
  if (["白", "白色", "white"].includes(raw)) {
    return "\u767d\u8272";
  }
  if (["蓝", "蓝色", "blue"].includes(raw)) {
    return "\u84dd\u8272";
  }
  if (["粉", "粉色", "pink"].includes(raw)) {
    return "\u7c89\u8272";
  }
  if (["绿", "绿色", "green"].includes(raw)) {
    return "\u7eff\u8272";
  }
  if (["黄", "黄色", "yellow"].includes(raw)) {
    return "\u9ec4\u8272";
  }
  return String(value).trim();
}

function normalizeRepairHistoryFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["none", "no", "无维修", "无拆无修", "未拆未修"].includes(raw)) {
    return "none";
  }
  if (["repaired", "repair", "有维修", "维修过", "拆修"].includes(raw)) {
    return "repaired";
  }
  if (["unknown", "未知"].includes(raw)) {
    return "unknown";
  }
  return raw;
}

function normalizePriceLevelFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["low", "cheap", "under", "偏低"].includes(raw)) {
    return "\u504f\u4f4e";
  }
  if (["normal", "ok", "合理", "正常"].includes(raw)) {
    return "\u5408\u7406";
  }
  if (["high", "expensive", "偏高"].includes(raw)) {
    return "\u504f\u9ad8";
  }
  if (["unknown", "uncertain", "暂无法可靠判断", "无法判断"].includes(raw)) {
    return "\u6682\u65e0\u6cd5\u53ef\u9760\u5224\u65ad";
  }
  return String(value).trim();
}

function normalizeRecommendationFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["contact", "priority", "优先联系"].includes(raw)) {
    return "\u4f18\u5148\u8054\u7cfb";
  }
  if (["observe", "watch", "继续观察"].includes(raw)) {
    return "\u7ee7\u7eed\u89c2\u5bdf";
  }
  if (["cautious", "avoid", "谨慎购买"].includes(raw)) {
    return "\u8c28\u614e\u8d2d\u4e70";
  }
  return String(value).trim();
}

function normalizeRiskLevelFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["critical", "严重", "严重风险"].includes(raw)) {
    return "critical";
  }
  if (["high", "高", "高风险"].includes(raw)) {
    return "high";
  }
  if (["medium", "中", "中风险"].includes(raw)) {
    return "medium";
  }
  if (["none", "clean", "无", "无明显风险"].includes(raw)) {
    return "none";
  }
  return raw;
}

function parseBatteryFilter(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const raw = String(value).trim();
  if (!raw) {
    return null;
  }

  if (/^\d+$/.test(raw)) {
    const number = Number(raw);
    return { min: number, max: number };
  }

  const plusMatch = raw.match(/^(\d+)\+$/);
  if (plusMatch) {
    return { min: Number(plusMatch[1]), max: null };
  }

  const rangeMatch = raw.match(/^(\d+)\s*-\s*(\d+)$/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    return { min: Math.min(min, max), max: Math.max(min, max) };
  }

  return null;
}

function normalizeAccessoriesFilter(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    return "";
  }
  if (["full", "complete", "全套", "箱说全", "配件全", "配件齐"].includes(raw)) {
    return "full";
  }
  if (["included", "any", "有配件", "配件在", "有盒有线"].includes(raw)) {
    return "included";
  }
  if (["box", "盒", "原盒", "盒子"].includes(raw)) {
    return "box";
  }
  if (["cable", "线", "充电线", "数据线"].includes(raw)) {
    return "cable";
  }
  if (["unknown", "未知"].includes(raw)) {
    return "unknown";
  }
  return raw;
}

function matchesAccessoriesFilter(accessories, expected) {
  if (!expected) {
    return true;
  }

  switch (expected) {
    case "full":
      return accessories === "full";
    case "included":
      return ["full", "included", "box", "cable"].includes(accessories);
    case "box":
      return ["full", "box"].includes(accessories);
    case "cable":
      return ["full", "cable"].includes(accessories);
    default:
      return accessories === expected;
  }
}

function resolveNow(options) {
  if (!options.now) {
    return Date.now();
  }

  const explicit = Date.parse(String(options.now));
  return Number.isNaN(explicit) ? Date.now() : explicit;
}

function applyBuyerFilters(items, options = {}) {
  const capacity = normalizeCapacityFilter(options.capacity);
  const version = normalizeVersionFilter(options.version);
  const color = normalizeColorFilter(options.color);
  const repairHistory = normalizeRepairHistoryFilter(options["repair-history"]);
  const accessories = normalizeAccessoriesFilter(options.accessories);
  const batteryRange = parseBatteryFilter(options.battery);
  const minBattery = typeof options["min-battery"] === "number" ? options["min-battery"] : null;
  const requireFaceToFace = options["face-to-face"] === true;
  const hours = typeof options.hours === "number" ? options.hours : null;
  const now = resolveNow(options);

  return items.filter((item) => {
    if (capacity && item.normalizedFields.capacity !== capacity) {
      return false;
    }

    if (version && item.normalizedFields.version !== version) {
      return false;
    }

    if (color && item.normalizedFields.color !== color) {
      return false;
    }

    if (repairHistory && item.normalizedFields.repairHistory !== repairHistory) {
      return false;
    }

    if (accessories && !matchesAccessoriesFilter(item.normalizedFields.accessories, accessories)) {
      return false;
    }

    if (minBattery !== null || batteryRange) {
      if (typeof item.normalizedFields.batteryHealth !== "number") {
        return false;
      }
      if (minBattery !== null && item.normalizedFields.batteryHealth < minBattery) {
        return false;
      }
      if (batteryRange?.min !== null && batteryRange?.min !== undefined && item.normalizedFields.batteryHealth < batteryRange.min) {
        return false;
      }
      if (batteryRange?.max !== null && batteryRange?.max !== undefined && item.normalizedFields.batteryHealth > batteryRange.max) {
        return false;
      }
    }

    if (requireFaceToFace && item.normalizedFields.faceToFaceCheck !== true) {
      return false;
    }

    if (hours !== null) {
      const publishTime = Date.parse(item.publishTime);
      if (Number.isNaN(publishTime)) {
        return false;
      }
      if (publishTime < now - hours * 60 * 60 * 1000) {
        return false;
      }
    }

    return true;
  });
}

function applyAssessmentFilters(assessments, options = {}) {
  const priceLevel = normalizePriceLevelFilter(options["price-level"]);
  const recommendation = normalizeRecommendationFilter(options.recommendation);
  const riskLevel = normalizeRiskLevelFilter(options["risk-level"]);
  const maxRiskLevel = normalizeRiskLevelFilter(options["max-risk-level"]);
  const riskPriority = {
    none: 0,
    medium: 1,
    high: 2,
    critical: 3
  };

  return assessments.filter((assessment) => {
    if (priceLevel && assessment.priceLevel !== priceLevel) {
      return false;
    }

    if (recommendation && assessment.recommendation !== recommendation) {
      return false;
    }

    if (riskLevel) {
      if (riskLevel === "none") {
        if (assessment.riskFlags.length > 0) {
          return false;
        }
      } else if (!assessment.riskFlags.some((flag) => flag.level === riskLevel)) {
        return false;
      }
    }

    if (maxRiskLevel) {
      const highestRisk = assessment.riskFlags.reduce((highest, flag) => {
        const currentPriority = riskPriority[flag.level] ?? 0;
        return currentPriority > highest ? currentPriority : highest;
      }, 0);
      if (highestRisk > (riskPriority[maxRiskLevel] ?? Number.MAX_SAFE_INTEGER)) {
        return false;
      }
    }

    return true;
  });
}

function recommendationWeight(assessment) {
  return RECOMMENDATION_WEIGHT[assessment.recommendation] ?? 0;
}

function freshnessWeight(assessment) {
  return FRESHNESS_WEIGHT[assessment.freshness.level] ?? 0;
}

function compareNumbersDesc(left, right, selector) {
  return (selector(right) ?? 0) - (selector(left) ?? 0);
}

function compareNumbersAsc(left, right, selector) {
  return (selector(left) ?? 0) - (selector(right) ?? 0);
}

function compareTimesDesc(left, right, selector) {
  return (Date.parse(selector(right)) || 0) - (Date.parse(selector(left)) || 0);
}

function sortLatestAssessments(assessments) {
  return [...assessments].sort((left, right) => {
    const recommendationDelta = compareNumbersDesc(left, right, recommendationWeight);
    if (recommendationDelta !== 0) {
      return recommendationDelta;
    }

    const freshnessDelta = compareNumbersDesc(left, right, freshnessWeight);
    if (freshnessDelta !== 0) {
      return freshnessDelta;
    }

    const timeDelta = compareTimesDesc(left, right, (item) => item.publishTime);
    if (timeDelta !== 0) {
      return timeDelta;
    }

    return compareNumbersDesc(left, right, rankOpportunity);
  });
}

function sortFindAssessments(assessments) {
  return [...assessments].sort((left, right) => {
    const recommendationDelta = compareNumbersDesc(left, right, recommendationWeight);
    if (recommendationDelta !== 0) {
      return recommendationDelta;
    }

    const confidenceDelta = compareNumbersDesc(left, right, (item) => item.opportunity.confidenceScore);
    if (confidenceDelta !== 0) {
      return confidenceDelta;
    }

    const sellerDelta = compareNumbersDesc(left, right, (item) => item.opportunity.subscores.sellerTrust);
    if (sellerDelta !== 0) {
      return sellerDelta;
    }

    const valueDelta = compareNumbersDesc(left, right, (item) => item.opportunity.subscores.value);
    if (valueDelta !== 0) {
      return valueDelta;
    }

    return compareNumbersDesc(left, right, rankOpportunity);
  });
}

function sortCheapAssessments(assessments) {
  return [...assessments].sort((left, right) => {
    const recommendationDelta = compareNumbersDesc(left, right, recommendationWeight);
    if (recommendationDelta !== 0) {
      return recommendationDelta;
    }

    const valueDelta = compareNumbersDesc(left, right, (item) => item.opportunity.subscores.value);
    if (valueDelta !== 0) {
      return valueDelta;
    }

    const confidenceDelta = compareNumbersDesc(left, right, (item) => item.opportunity.confidenceScore);
    if (confidenceDelta !== 0) {
      return confidenceDelta;
    }

    const priceDelta = compareNumbersAsc(left, right, (item) => item.price);
    if (priceDelta !== 0) {
      return priceDelta;
    }

    return compareNumbersDesc(left, right, rankOpportunity);
  });
}

function resolveValidationMode(value) {
  const mode = String(value ?? "find").trim().toLowerCase();
  return ["find", "cheap", "latest"].includes(mode) ? mode : null;
}

function buildValidationVerdict(rawCount, filteredCount, assessedCount) {
  if (rawCount === 0) {
    return {
      key: "no-results",
      label: "\u65e0\u641c\u7d22\u6837\u672c",
      summary: "\u5f53\u524d\u5173\u952e\u8bcd\u4e0b\u6ca1\u6709\u627e\u5230\u539f\u59cb\u5019\u9009\uff0c\u5e94\u5148\u8c03\u6574\u5173\u952e\u8bcd\u6216\u4ef7\u683c\u8303\u56f4\u3002"
    };
  }

  if (filteredCount === 0) {
    return {
      key: "too-strict-fields",
      label: "\u5b57\u6bb5\u7b5b\u9009\u8fc7\u4e25",
      summary: "\u539f\u59cb\u641c\u7d22\u6709\u7ed3\u679c\uff0c\u4f46\u5bb9\u91cf/\u7248\u672c/\u7535\u6c60/\u914d\u4ef6\u7b49\u7ea6\u675f\u628a\u5019\u9009\u5168\u90e8\u7b5b\u6389\u4e86\u3002"
    };
  }

  if (assessedCount === 0) {
    return {
      key: "too-strict-assessment",
      label: "\u7ed3\u8bba\u7b5b\u9009\u8fc7\u4e25",
      summary: "\u5b57\u6bb5\u6761\u4ef6\u8fd8\u6709\u5019\u9009\uff0c\u4f46 recommendation/price-level/risk \u7ea6\u675f\u628a\u5019\u9009\u5168\u90e8\u7b5b\u6389\u4e86\u3002"
    };
  }

  if (assessedCount <= 2) {
    return {
      key: "narrow",
      label: "\u504f\u7a84",
      summary: "\u5019\u9009\u975e\u5e38\u5c11\uff0c\u9002\u5408\u660e\u786e\u77e5\u9053\u81ea\u5df1\u8981\u4ec0\u4e48\u65f6\u4f7f\u7528\u3002"
    };
  }

  if (assessedCount <= 8) {
    return {
      key: "balanced",
      label: "\u53ef\u7528",
      summary: "\u5f53\u524d preset \u5bf9\u8be5\u5173\u952e\u8bcd\u7684\u7ea6\u675f\u6bd4\u8f83\u5408\u9002\uff0c\u53ef\u4ee5\u76f4\u63a5\u7528\u4e8e\u627e\u8d27\u3002"
    };
  }

  return {
    key: "broad",
    label: "\u504f\u5bbd",
    summary: "\u5019\u9009\u4ecd\u7136\u8f83\u591a\uff0c\u5982\u679c\u60f3\u7ee7\u7eed\u6536\u7a84\uff0c\u53ef\u4ee5\u518d\u52a0 color/version/battery \u7ea6\u675f\u3002"
  };
}

function summarizeRecommendations(assessments) {
  return {
    priority: assessments.filter((item) => item.recommendation === "\u4f18\u5148\u8054\u7cfb").length,
    observe: assessments.filter((item) => item.recommendation === "\u7ee7\u7eed\u89c2\u5bdf").length,
    cautious: assessments.filter((item) => item.recommendation === "\u8c28\u614e\u8d2d\u4e70").length
  };
}

function rankValidationAssessments(mode, assessments) {
  if (mode === "latest") {
    return sortLatestAssessments(assessments);
  }
  if (mode === "cheap") {
    return sortCheapAssessments(assessments);
  }
  return sortFindAssessments(assessments);
}

async function runValidationPipeline(adapter, rawResults, mode, options) {
  const filteredResults = applyBuyerFilters(rawResults, options);
  const assessedItems = await buildAssessments(adapter, filteredResults, normalizePhoneItems(filteredResults));
  const assessedFiltered = applyAssessmentFilters(assessedItems, options);
  const rankedItems = rankValidationAssessments(mode, assessedFiltered);
  const shownItems = rankedItems.slice(0, options.top ?? 5);

  return {
    filteredResults,
    assessedItems,
    assessedFiltered,
    rankedItems,
    shownItems,
    recommendationSummary: summarizeRecommendations(assessedFiltered)
  };
}

async function buildWantScenarioPlans(adapter, items, intent, extraOptions, config) {
  const seeds = listWantScenarioSeeds(intent);
  const plans = [];

  for (const seed of seeds) {
    const preset = getBuyerPreset(seed.presetKey, config);
    if (!preset) {
      continue;
    }

    const scenarioOptions = {
      ...preset.options,
      ...intent.optionHints,
      ...extraOptions
    };
    const pipeline = await runValidationPipeline(adapter, items, seed.mode, scenarioOptions);
    const topItem = pipeline.shownItems[0];

    plans.push({
      key: seed.presetKey,
      label: seed.label,
      summary: preset.summary,
      mode: seed.mode,
      count: pipeline.assessedFiltered.length,
      topItem: topItem ? {
        itemId: topItem.itemId,
        title: topItem.title,
        price: topItem.price,
        recommendation: topItem.recommendation
      } : null,
      command: buildWantScenarioCommand(seed, intent)
    });
  }

  return plans;
}

async function buildWantResult(adapter, query, effectiveOptions, config, sessionMeta = {}) {
  const intent = parseWantIntent(query);
  const searchKeyword = intent.keyword || "";
  const rawResults = (await adapterSearch(adapter, {
    keyword: searchKeyword,
    minPrice: effectiveOptions["min-price"] ?? intent.optionHints["min-price"],
    maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget ?? intent.optionHints.budget,
    limit: resolveScanLimit(effectiveOptions, 40),
    sort: intent.mode === "latest" ? "latest" : "price-asc"
  })).map(normalizePhoneItem);
  const categoryResults = filterWantCategory(rawResults, intent);
  const wantOptions = {
    ...intent.optionHints,
    ...effectiveOptions
  };
  const filteredResults = applyBuyerFilters(categoryResults, wantOptions);
  const assessments = rankValidationAssessments(
    intent.mode,
    applyAssessmentFilters(
      await buildAssessments(adapter, filteredResults, normalizePhoneItems(filteredResults)),
      wantOptions
    )
  ).slice(0, wantOptions.top ?? 8);
  const budgetSuggestions = wantOptions.budget
    ? []
    : buildWantBudgetSuggestions(assessments.length > 0 ? assessments : await buildAssessments(adapter, categoryResults, normalizePhoneItems(categoryResults)));
  const scenarioPlans = await buildWantScenarioPlans(adapter, categoryResults, intent, effectiveOptions, config);
  const presetLabels = {
    "self-use": "self-use (\u7a33\u59a5\u81ea\u7528)",
    "deal-hunt": "deal-hunt (\u6027\u4ef7\u6bd4)",
    "just-listed": "just-listed (\u65b0\u4e0a\u67b6)",
    "gift-ready": "gift-ready (\u9001\u4eba\u76f4\u63a5\u7528)"
  };
  const commandSuggestions = buildWantCommandSuggestions(intent, budgetSuggestions);
  if (intent.keyword) {
    commandSuggestions.push({
      label: "\u6682\u65f6\u6ca1\u6709\u5408\u9002\u7684\u5c31\u5148\u8ba2\u9605",
      command: `npm.cmd run start -- want subscribe "${query}"`
    });
  }

  return {
    query,
    mode: intent.mode,
    intent: {
      ...intent,
      suggestedPresetLabel: intent.suggestedPreset ? presetLabels[intent.suggestedPreset] ?? intent.suggestedPreset : ""
    },
    session: sessionMeta,
    budgetSuggestions,
    suggestions: buildWantSuggestions(intent, budgetSuggestions),
    followUpQuestions: buildWantFollowUpQuestions(intent, budgetSuggestions),
    scenarioPlans,
    commandSuggestions,
    items: assessments
  };
}

function buildValidationSuggestions(options, verdict) {
  const suggestions = [];

  function pushSuggestion(text) {
    if (!suggestions.includes(text)) {
      suggestions.push(text);
    }
  }

  if (verdict.key === "no-results") {
    pushSuggestion("\u5148\u653e\u5bbd\u5173\u952e\u8bcd\u6216\u4ef7\u683c\u8303\u56f4\uff0c\u5426\u5219 preset \u518d\u8c03\u4e5f\u6ca1\u6709\u539f\u59cb\u5019\u9009\u53ef\u7b5b\u3002");
    return suggestions;
  }

  if (verdict.key === "too-strict-fields" || verdict.key === "narrow") {
    if (options.color) {
      pushSuggestion("\u53ef\u4ee5\u5148\u53d6\u6389 color \u9650\u5236\uff0c\u989c\u8272\u901a\u5e38\u662f\u6700\u5bb9\u6613\u628a\u5019\u9009\u538b\u7a84\u7684\u6761\u4ef6\u4e4b\u4e00\u3002");
    }
    if (options.version) {
      pushSuggestion("\u53ef\u4ee5\u653e\u5bbd version \u9650\u5236\uff0c\u6bd4\u5982\u5148\u4e0d\u6307\u5b9a\u56fd\u884c/\u6e2f\u7248\u3002");
    }
    if (options.capacity) {
      pushSuggestion("\u53ef\u4ee5\u653e\u5bbd capacity \u9650\u5236\uff0c\u5148\u63a5\u53d7 128G \u4e0e 256G \u4e00\u8d77\u770b\u3002");
    }
    if (options["face-to-face"] === true) {
      pushSuggestion("\u53ef\u4ee5\u6682\u65f6\u53d6\u6d88 face-to-face \u8981\u6c42\uff0c\u5148\u770b\u6574\u4f53\u8d27\u6e90\u91cf\u518d\u51b3\u5b9a\u8981\u4e0d\u8981\u7ee7\u7eed\u6536\u7a84\u3002");
    }
    if (options["repair-history"] === "none") {
      pushSuggestion("\u53ef\u4ee5\u628a repair-history \u4ece none \u653e\u5bbd\u5230\u5148\u4e0d\u9650\u5236\uff0c\u518d\u5728 assess \u9636\u6bb5\u5355\u72ec\u590d\u6838\u3002");
    }
    if (options.accessories === "full") {
      pushSuggestion("\u53ef\u4ee5\u628a accessories \u4ece full \u653e\u5bbd\u5230 included\uff0c\u4fdd\u7559\u6709\u76d2\u6216\u6709\u7ebf\u7684\u5019\u9009\u3002");
    } else if (options.accessories) {
      pushSuggestion("\u53ef\u4ee5\u6682\u65f6\u53d6\u6d88 accessories \u9650\u5236\uff0c\u8ba9\u5019\u9009\u5148\u8fdb\u6765\u518d\u505a\u4eba\u5de5\u5224\u65ad\u3002");
    }

    const batteryRange = parseBatteryFilter(options.battery);
    if (batteryRange?.min !== null && batteryRange?.min !== undefined) {
      pushSuggestion("\u53ef\u4ee5\u964d\u4f4e battery \u95e8\u69db\uff0c\u6bd4\u5982\u4ece\u5f53\u524d\u8303\u56f4\u653e\u5bbd 2 \u5230 3 \u4e2a\u767e\u5206\u70b9\u3002");
    } else if (typeof options["min-battery"] === "number") {
      pushSuggestion("\u53ef\u4ee5\u964d\u4f4e min-battery\uff0c\u5148\u89c2\u5bdf 88+ \u6216 89+ \u7684\u5019\u9009\u662f\u5426\u660e\u663e\u53d8\u591a\u3002");
    }

    if (typeof options.hours === "number") {
      pushSuggestion(`\u53ef\u4ee5\u628a hours \u4ece ${options.hours} \u653e\u5bbd\u5230 ${Math.max(options.hours * 2, options.hours + 12)}\uff0c\u65b0\u53d1\u7a97\u53e3\u592a\u77ed\u65f6\u5f88\u5bb9\u6613\u51e0\u4e4e\u6ca1\u6709\u8d27\u3002`);
    }
  }

  if (verdict.key === "too-strict-assessment" || verdict.key === "narrow") {
    if (options.recommendation) {
      pushSuggestion("\u53ef\u4ee5\u5148\u53bb\u6389 recommendation \u9650\u5236\uff0c\u6216\u4ece\u201c\u4f18\u5148\u8054\u7cfb\u201d\u653e\u5bbd\u5230\u201c\u7ee7\u7eed\u89c2\u5bdf\u201d\u3002");
    }
    if (options["price-level"]) {
      pushSuggestion("\u53ef\u4ee5\u5148\u53bb\u6389 price-level \u9650\u5236\uff0c\u6216\u4ece\u201c\u504f\u4f4e\u201d\u653e\u5bbd\u5230\u201c\u5408\u7406\u201d\u3002");
    }
    if (options["risk-level"]) {
      pushSuggestion("\u53ef\u4ee5\u5148\u53bb\u6389 risk-level \u6307\u5b9a\u7b5b\u9009\uff0c\u907f\u514d\u53ea\u5269\u4e0b\u5355\u4e00\u98ce\u9669\u578b\u5019\u9009\u3002");
    }
    if (options["max-risk-level"] === "medium") {
      pushSuggestion("\u53ef\u4ee5\u628a max-risk-level \u4ece medium \u653e\u5bbd\u5230 high\uff0c\u5148\u770b\u5019\u9009\u662f\u5426\u660e\u663e\u53d8\u591a\u3002");
    } else if (options["max-risk-level"] === "high") {
      pushSuggestion("\u53ef\u4ee5\u6682\u65f6\u53bb\u6389 max-risk-level \u9650\u5236\uff0c\u6539\u6210\u7528 assess \u5355\u72ec\u590d\u6838\u98ce\u9669\u3002");
    }
  }

  if (verdict.key === "balanced") {
    pushSuggestion("\u5f53\u524d preset \u5bf9\u8be5\u5173\u952e\u8bcd\u5df2\u7ecf\u6bd4\u8f83\u5408\u9002\uff0c\u6682\u65f6\u4e0d\u5efa\u8bae\u4e3b\u52a8\u653e\u5bbd\u3002");
  }

  if (verdict.key === "broad") {
    pushSuggestion("\u5f53\u524d preset \u4e0d\u662f\u8fc7\u4e25\uff0c\u5982\u679c\u60f3\u63d0\u9ad8\u547d\u4e2d\u7387\uff0c\u53ef\u4ee5\u53cd\u800c\u518d\u52a0 color/version/battery \u7ea6\u675f\u3002");
  }

  return suggestions.slice(0, 4);
}

function relaxBatteryOption(value) {
  const batteryRange = parseBatteryFilter(value);
  if (!batteryRange) {
    return null;
  }

  const nextMin = Math.max((batteryRange.min ?? 90) - 2, 80);
  if (batteryRange.max !== null && batteryRange.max !== undefined) {
    return `${nextMin}-${batteryRange.max}`;
  }
  return `${nextMin}+`;
}

function buildPresetCommand(base, { clear = [], set = {} } = {}) {
  const parts = [base];
  if (clear.length > 0) {
    parts.push(`--clear ${clear.join(",")}`);
  }
  for (const [key, value] of Object.entries(set)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    if (value === true) {
      parts.push(`--${key}`);
      continue;
    }
    parts.push(`--${key} ${String(value)}`);
  }
  return parts.join(" ");
}

function buildValidationAdjustments(options, verdict) {
  const adjustments = [];
  const seen = new Set();

  function pushAdjustment(reason, config) {
    const signature = JSON.stringify({
      clear: [...(config.clear ?? [])].sort(),
      set: Object.entries(config.set ?? {}).sort(([left], [right]) => left.localeCompare(right))
    });
    if (seen.has(signature)) {
      return;
    }
    seen.add(signature);
    adjustments.push({
      reason,
      clear: [...(config.clear ?? [])],
      set: { ...(config.set ?? {}) }
    });
  }

  if (verdict.key === "too-strict-fields" || verdict.key === "narrow") {
    if (options.color) {
      pushAdjustment("\u5148\u53bb\u6389\u989c\u8272\u9650\u5236", { clear: ["color"] });
    }
    if (options.accessories === "full") {
      pushAdjustment("\u628a full \u653e\u5bbd\u5230 included", { set: { accessories: "included" } });
    } else if (options.accessories) {
      pushAdjustment("\u53bb\u6389 accessories \u9650\u5236", { clear: ["accessories"] });
    }
    if (options.battery) {
      const relaxedBattery = relaxBatteryOption(options.battery);
      if (relaxedBattery) {
        pushAdjustment("\u964d\u4f4e battery \u95e8\u69db", { set: { battery: relaxedBattery } });
      }
    } else if (typeof options["min-battery"] === "number") {
      pushAdjustment("\u964d\u4f4e min-battery \u95e8\u69db", {
        set: { "min-battery": Math.max(options["min-battery"] - 2, 80) }
      });
    }
    if (options["face-to-face"] === true) {
      pushAdjustment("\u53bb\u6389 face-to-face \u9650\u5236", { clear: ["face-to-face"] });
    }
    if (options["repair-history"] === "none") {
      pushAdjustment("\u53bb\u6389 repair-history \u9650\u5236", { clear: ["repair-history"] });
    }
    if (typeof options.hours === "number") {
      pushAdjustment("\u653e\u5bbd\u65b0\u53d1\u65f6\u95f4\u7a97\u53e3", {
        set: { hours: Math.max(options.hours * 2, options.hours + 12) }
      });
    }
    if (options.version) {
      pushAdjustment("\u53bb\u6389 version \u9650\u5236", { clear: ["version"] });
    }
    if (options.capacity) {
      pushAdjustment("\u53bb\u6389 capacity \u9650\u5236", { clear: ["capacity"] });
    }
  }

  if (verdict.key === "too-strict-assessment" || verdict.key === "narrow") {
    if (options.recommendation) {
      pushAdjustment("\u53bb\u6389 recommendation \u9650\u5236", { clear: ["recommendation"] });
    }
    if (options["price-level"]) {
      pushAdjustment("\u53bb\u6389 price-level \u9650\u5236", { clear: ["price-level"] });
    }
    if (options["risk-level"]) {
      pushAdjustment("\u53bb\u6389 risk-level \u9650\u5236", { clear: ["risk-level"] });
    }
    if (options["max-risk-level"] === "medium") {
      pushAdjustment("\u628a max-risk-level \u4ece medium \u653e\u5bbd\u5230 high", {
        set: { "max-risk-level": "high" }
      });
    } else if (options["max-risk-level"] === "high") {
      pushAdjustment("\u53bb\u6389 max-risk-level \u9650\u5236", { clear: ["max-risk-level"] });
    }
  }

  return adjustments;
}

function buildValidationCommandSuggestions(preset, options, verdict) {
  const sourceName = preset.matchedAs || preset.key;
  const baseName = sourceName || preset.key;
  const commandBase = preset.source === "custom"
    ? `npm.cmd run start -- preset update ${preset.key}`
    : `npm.cmd run start -- preset duplicate ${sourceName} ${baseName}-relaxed`;

  return buildValidationAdjustments(options, verdict)
    .slice(0, 3)
    .map((item) => ({
      reason: item.reason,
      command: buildPresetCommand(commandBase, item)
    }));
}

function applyValidationAdjustmentPlan(baseOptions, adjustments) {
  const nextOptions = { ...baseOptions };
  const clearKeys = new Set();

  for (const adjustment of adjustments) {
    for (const key of adjustment.clear ?? []) {
      clearKeys.add(key);
    }
    for (const [key, value] of Object.entries(adjustment.set ?? {})) {
      nextOptions[key] = value;
      clearKeys.delete(key);
    }
  }

  for (const key of clearKeys) {
    delete nextOptions[key];
  }

  return nextOptions;
}

function buildPlanScore(plan) {
  return (
    (plan.gain.assessed * 1000) +
    (plan.gain.filtered * 100) +
    (plan.gain.recommendation.priority * 25) +
    (plan.gain.recommendation.observe * 10) -
    (plan.gain.recommendation.cautious * 5) -
    (plan.adjustments.length * 2)
  );
}

function buildRelaxationPlanSummary(plan) {
  const parts = [];
  if (plan.gain.filtered > 0) {
    parts.push(`\u5b57\u6bb5\u5019\u9009 +${plan.gain.filtered}`);
  }
  if (plan.gain.assessed > 0) {
    parts.push(`\u53ef\u8bc4\u4f30 +${plan.gain.assessed}`);
  }
  if (plan.gain.recommendation.priority > 0) {
    parts.push(`\u4f18\u5148\u8054\u7cfb +${plan.gain.recommendation.priority}`);
  }
  if (plan.gain.recommendation.observe > 0) {
    parts.push(`\u7ee7\u7eed\u89c2\u5bdf +${plan.gain.recommendation.observe}`);
  }
  if (plan.gain.recommendation.cautious > 0) {
    parts.push(`\u8c28\u614e\u8d2d\u4e70 +${plan.gain.recommendation.cautious}`);
  }
  if (parts.length === 0) {
    return "\u8986\u76d6\u9762\u53d8\u5316\u4e0d\u5927\uff0c\u4f46\u53ef\u4ee5\u8ba9 preset \u518d\u5bbd\u4e00\u6863\u3002";
  }
  return parts.join("\uff0c");
}

function buildRelaxationPlanCommand(preset, adjustments, index) {
  const sourceName = preset.matchedAs || preset.key;
  const baseName = sourceName || preset.key;
  const suffix = index === 0 ? "plan-a" : "plan-b";
  const commandBase = `npm.cmd run start -- preset duplicate ${sourceName} ${baseName}-${suffix}`;
  return buildPresetCommand(commandBase, {
    clear: adjustments.flatMap((item) => item.clear ?? []),
    set: Object.assign({}, ...adjustments.map((item) => item.set ?? {}))
  });
}

async function buildValidationRelaxationPlans(preset, options, verdict, mode, rawResults, baseline, adapter) {
  if (verdict.key === "no-results" || verdict.key === "balanced" || verdict.key === "broad") {
    return [];
  }

  const adjustments = buildValidationAdjustments(options, verdict).slice(0, 6);
  if (adjustments.length === 0) {
    return [];
  }

  async function evaluatePlan(planAdjustments) {
    const nextOptions = applyValidationAdjustmentPlan(options, planAdjustments);
    const pipeline = await runValidationPipeline(adapter, rawResults, mode, nextOptions);
    const recommendationSummary = pipeline.recommendationSummary;
    const counts = {
      raw: rawResults.length,
      filtered: pipeline.filteredResults.length,
      assessed: pipeline.assessedFiltered.length,
      shown: pipeline.shownItems.length
    };
    const gain = {
      filtered: counts.filtered - baseline.counts.filtered,
      assessed: counts.assessed - baseline.counts.assessed,
      shown: counts.shown - baseline.counts.shown,
      recommendation: {
        priority: recommendationSummary.priority - baseline.recommendationSummary.priority,
        observe: recommendationSummary.observe - baseline.recommendationSummary.observe,
        cautious: recommendationSummary.cautious - baseline.recommendationSummary.cautious
      }
    };

    return {
      adjustments: planAdjustments,
      title: planAdjustments.map((item) => item.reason).join("\uff0c"),
      counts,
      gain,
      recommendationSummary,
      items: pipeline.shownItems.slice(0, 3).map((item) => ({
        itemId: item.itemId,
        title: item.title,
        price: item.price,
        recommendation: item.recommendation,
        priceLevel: item.priceLevel
      }))
    };
  }

  const singlePlans = [];
  for (const adjustment of adjustments) {
    const plan = await evaluatePlan([adjustment]);
    if (plan.gain.filtered > 0 || plan.gain.assessed > 0 || plan.gain.shown > 0) {
      singlePlans.push(plan);
    }
  }
  singlePlans.sort((left, right) => buildPlanScore(right) - buildPlanScore(left));

  const comboPlans = [];
  const comboSeed = singlePlans.slice(0, 3).map((item) => item.adjustments[0]);
  for (let index = 0; index < comboSeed.length; index += 1) {
    for (let inner = index + 1; inner < comboSeed.length; inner += 1) {
      const plan = await evaluatePlan([comboSeed[index], comboSeed[inner]]);
      if (plan.gain.filtered > 0 || plan.gain.assessed > 0 || plan.gain.shown > 0) {
        comboPlans.push(plan);
      }
    }
  }
  comboPlans.sort((left, right) => buildPlanScore(right) - buildPlanScore(left));

  const selectedPlans = [];
  if (singlePlans[0]) {
    selectedPlans.push(singlePlans[0]);
  }

  const bestCombo = comboPlans.find((plan) => plan.adjustments.length > 1);
  if (bestCombo) {
    selectedPlans.push(bestCombo);
  } else if (singlePlans[1]) {
    selectedPlans.push(singlePlans[1]);
  }

  return selectedPlans
    .slice(0, 2)
    .map((plan, index) => ({
      label: `\u65b9\u6848 ${String.fromCharCode(65 + index)}`,
      title: plan.title,
      summary: buildRelaxationPlanSummary(plan),
      command: buildRelaxationPlanCommand(preset, plan.adjustments, index),
      counts: plan.counts,
      gain: plan.gain,
      recommendationSummary: plan.recommendationSummary,
      items: plan.items
    }));
}

const REVIEW_RESULT_HELP = listSupportedReviewResults()
  .map((item) => `${item.key}/${item.label}`)
  .join(", ");

const REVIEW_REASON_HELP = listSupportedReviewReasons()
  .map((item) => `${item.key}/${item.label}`)
  .join(", ");

const REVIEW_EVIDENCE_HELP = listSupportedReviewEvidence()
  .map((item) => `${item.key}/${item.label}`)
  .join(", ");

function resolveRealStateConfig(config) {
  return {
    snapshotDir: config.source.real.snapshotDir,
    statePath: config.source.real.statePath
  };
}

function parseRealPayload(kind, text, ref = "preview") {
  if (kind === "item") {
    const result = parseItemPayloadDetailed(text, ref, "real-preview");
    return {
      kind,
      method: result.method,
      count: result.item ? 1 : 0,
      items: result.item ? [result.item] : []
    };
  }

  const result = parseSearchPayloadDetailed(text, "real-preview");
  return {
    kind: "search",
    method: result.method,
    count: result.items.length,
    items: result.items
  };
}

function renderParsedPayload(result) {
  const lines = [
    "\u89e3\u6790\u7ed3\u679c",
    `- kind: ${result.kind}`,
    `- method: ${result.method}`,
    `- count: ${result.count}`
  ];

  if (result.items.length === 0) {
    lines.push("");
    lines.push("\u672a\u89e3\u6790\u51fa\u5546\u54c1\u3002");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("\u89e3\u6790\u6837\u672c");
  for (const item of result.items.slice(0, 5)) {
    lines.push(`- ${item.itemId} | ${item.price} | ${item.title}`);
  }

  return lines.join("\n");
}

async function buildWatchDiffAsync(adapter, task, previousSnapshot, currentSnapshot, universe, historyRuns = []) {
  const previousMap = new Map(previousSnapshot.map((item) => [item.itemId, item]));
  const currentMap = new Map(currentSnapshot.map((item) => [item.itemId, item]));
  const newItems = currentSnapshot.filter((item) => !previousMap.has(item.itemId));
  const removedItems = previousSnapshot.filter((item) => !currentMap.has(item.itemId));
  const priceDrops = currentSnapshot.filter((item) => {
    const previous = previousMap.get(item.itemId);
    return previous && item.price < previous.price;
  });
  const fullItems = currentSnapshot.map((item) => {
    const full = universe.find((candidate) => candidate.itemId === item.itemId);
    return normalizePhoneItem(full ?? item);
  });
  const assessments = await buildAssessments(adapter, fullItems, normalizePhoneItems(fullItems), { profile: "watch" });
  const feedbackEntries = listWatchFeedback(task.id);
  const feedbackModel = buildFeedbackModel(historyRuns, feedbackEntries);
  const assessmentsWithHistory = assessments.map((assessment) => {
    const item = fullItems.find((candidate) => candidate.itemId === assessment.itemId);
    const priceHistory = buildPriceHistorySignal(item ?? assessment, historyRuns);
    const adaptiveAssessment = {
      ...assessment,
      priceHistory
    };
    const feedbackFeatures = buildAdaptiveFeatureKeys(adaptiveAssessment);
    const feedbackSignal = buildFeedbackSignal(
      {
        ...adaptiveAssessment,
        feedbackFeatures
      },
      feedbackModel
    );
    return {
      ...assessment,
      priceHistory,
      feedbackFeatures,
      feedbackSignal,
      watchPriorityScore: buildWatchPriorityScore({
        ...assessment,
        priceHistory,
        feedbackSignal
      })
    };
  });
  const newIds = new Set(newItems.map((item) => item.itemId));
  const priceDropIds = new Set(priceDrops.map((item) => item.itemId));
  const freshHours = task.freshHours ?? 6;
  const alertScore = task.alertScore ?? 60;
  const alertItems = assessmentsWithHistory
    .filter((assessment) => {
      if (assessment.recommendation === "\u8c28\u614e\u8d2d\u4e70") {
        return false;
      }

      if (assessment.watchPriorityScore < alertScore) {
        return false;
      }

      const withinFreshWindow = typeof assessment.freshness.hoursSincePublish === "number" &&
        assessment.freshness.hoursSincePublish <= freshHours;
      return newIds.has(assessment.itemId) || priceDropIds.has(assessment.itemId) || withinFreshWindow;
    })
    .sort((left, right) => {
      if (right.watchPriorityScore !== left.watchPriorityScore) {
        return right.watchPriorityScore - left.watchPriorityScore;
      }
      return rankOpportunity(right) - rankOpportunity(left);
    })
    .map((assessment) => ({
      itemId: assessment.itemId,
      title: assessment.title,
      price: assessment.price,
      recommendation: assessment.recommendation,
      watchPriorityScore: assessment.watchPriorityScore,
      opportunityLevel: assessment.opportunity.level,
      opportunityScore: assessment.opportunity.score,
      freshnessLabel: assessment.freshness.label,
      urgencyLabel: assessment.urgency.label,
      historyLabel: assessment.priceHistory.label,
      historySummary: assessment.priceHistory.summary,
      historyScore: assessment.priceHistory.score,
      feedbackLabel: assessment.feedbackSignal.label,
      feedbackSummary: assessment.feedbackSignal.summary,
      feedbackScore: assessment.feedbackSignal.score,
      feedbackFeatures: assessment.feedbackFeatures,
      tags: assessment.opportunity.tags
    }));
  const highlightItems = alertItems.map((item) => item.itemId);

  return { newItems, removedItems, priceDrops, highlightItems, alertItems };
}

export async function runCli(argv = process.argv.slice(2), io = {}) {
  const { positionals, options } = parseArgv(argv);
  const [command, subcommand, ...rest] = positionals;
  const config = loadConfig();
  const presetAwareCommands = new Set(["find", "cheap", "latest", "pick", "want"]);
  const presetState = presetAwareCommands.has(command) ? applyBuyerPreset(options, config) : { preset: null, options };
  const effectiveOptions = presetState.options;
  const adapter = getActiveAdapter(config);
  const print = createPrinter(io);

  if (!command || effectiveOptions.help) {
    print([
      "xianyu <command>",
      "",
      "Commands:",
      "  init",
      "  status",
      "  source show",
      "  source check",
      "  source snapshots",
      "  source latest",
      "  source parse latest",
      "  source parse file <path>",
      "  source use <sample|manual|real>",
      "  preset list",
      "  preset show <name>",
      "  preset save <name> [--from safe-buy]",
      "  preset update <name> [--from safe-buy]",
      "  preset duplicate <source> <target>",
      "  preset validate <name> <keyword> [--mode find|cheap|latest]",
      "  preset lint <name> <keyword> [--mode find|cheap|latest]",
      "  preset export <name|all>",
      "  preset import <path>",
      "  preset remove <name>",
      "  profile show",
      "  profile use <safe|live-readonly|session-experimental>",
      "  config set <key> <value>",
      "  import catalog <path>",
      "  search <keyword>",
      "  item <itemId|url>",
      "  want <natural-language-request>",
      "  want subscribe [natural-language-request]",
      "  want continue <more-details>",
      "  want last",
      "  want clear",
      "  find <keyword> [--preset safe-buy]",
      "  cheap <keyword> [--preset good-value]",
      "  latest <keyword> [--preset fresh-watch]",
      "  pick <keyword> [--preset safe-buy]",
      "  assess <itemId|url>",
      "  compare <itemId|url> <itemId|url> [...]",
      "  save <itemId|url>",
      "  shortlist list",
      "  shortlist note <itemId> <note>",
      "  shortlist remove <itemId>",
      "  watch add <keyword>",
      "  watch list",
      "  watch run [--id <watchId>]",
      "  watch poll [--id <watchId>]",
      "  watch diff <watchId>",
      "  watch alert <watchId>",
      `  watch review <watchId> <itemId> --result <${REVIEW_RESULT_HELP}> [--reasons <${REVIEW_REASON_HELP}>] [--evidence <${REVIEW_EVIDENCE_HELP}>]`,
      "  watch stats <watchId>",
      "  watch remove <watchId>",
      "  notify list [--unread] [--watch <watchId>] [--top <n>]",
      "  notify summary [--unread] [--watch <watchId>]",
      "  notify show <notificationId>",
      "  notify read <notificationId>",
      "  report price <keyword>",
      "  export search --keyword <keyword>",
      "  export assess <itemId|url>",
      "  export checklist <itemId|url>"
    ].join("\n"));
    return;
  }

  switch (command) {
    case "init": {
      ensureRuntime();
      initDb();
      print("\u5df2\u521d\u59cb\u5316 .xianyu-cli \u8fd0\u884c\u76ee\u5f55");
      return;
    }
    case "status": {
      const status = getStatusSummary();
      const paths = getRuntimePaths();
      const profile = buildProfilePayload(config);
      print(effectiveOptions.json ? { ...status, paths, config, source: adapter.sourceLabel, profile } : renderStatus(status, config, paths, profile), effectiveOptions);
      return;
    }
    case "preset": {
      switch (subcommand) {
        case "list": {
          const presets = listBuyerPresets(config);
          print(
            effectiveOptions.json
              ? presets
              : [
                  "\u4e70\u5bb6\u9884\u8bbe",
                  ...presets.map((preset) => `- ${preset.key} (${preset.label})${preset.aliases.length > 0 ? `\n  aliases: ${preset.aliases.join(" | ")}` : ""}\n  ${preset.summary}\n  ${Object.entries(preset.options).map(([key, value]) => `${key}=${String(value)}`).join(" | ")}`)
                ].join("\n\n"),
            effectiveOptions
          );
          return;
        }
        case "show": {
          const preset = getBuyerPreset(requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name is required"), config);
          if (!preset) {
            throw new AppError("E_PRESET_NOT_FOUND", `Unknown preset: ${rest[0]}`, { exitCode: 2 });
          }
          print(
            effectiveOptions.json
              ? preset
              : [
                  `\u9884\u8bbe\uff1a${preset.key} (${preset.label})`,
                  preset.aliases.length > 0 ? `- aliases: ${preset.aliases.join(" | ")}` : "",
                  `- summary: ${preset.summary}`,
                  `- options: ${Object.entries(preset.options).map(([key, value]) => `${key}=${String(value)}`).join(" | ")}`
                ].filter(Boolean).join("\n"),
            effectiveOptions
          );
          return;
        }
        case "save": {
          const nameInput = requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name is required");
          const key = ensureWritablePresetName(nameInput, config);

          const basePreset = effectiveOptions.from ? getBuyerPreset(effectiveOptions.from, config) : null;
          if (effectiveOptions.from && !basePreset) {
            throw new AppError("E_PRESET_BASE_NOT_FOUND", `Base preset not found: ${effectiveOptions.from}`, { exitCode: 2 });
          }

          config.presets.custom[key] = buildCustomPresetDefinition(key, null, basePreset, effectiveOptions);
          saveConfig(config);
          print(`已保存自定义 preset：${key}`);
          return;
        }
        case "update": {
          const key = normalizeCustomPresetName(requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name is required"));
          const existingPreset = config.presets.custom[key];
          if (!existingPreset) {
            throw new AppError("E_PRESET_NOT_FOUND", `Custom preset not found: ${key}`, { exitCode: 2 });
          }

          const basePreset = effectiveOptions.from ? getBuyerPreset(effectiveOptions.from, config) : null;
          if (effectiveOptions.from && !basePreset) {
            throw new AppError("E_PRESET_BASE_NOT_FOUND", `Base preset not found: ${effectiveOptions.from}`, { exitCode: 2 });
          }

          config.presets.custom[key] = buildCustomPresetDefinition(key, existingPreset, basePreset, effectiveOptions);
          saveConfig(config);
          print(`已更新自定义 preset：${key}`);
          return;
        }
        case "duplicate": {
          const sourceName = requireValue(rest[0], "E_PRESET_SOURCE_REQUIRED", "Source preset name is required");
          const targetName = requireValue(rest[1], "E_PRESET_TARGET_REQUIRED", "Target preset name is required");
          const sourcePreset = getBuyerPreset(sourceName, config);
          if (!sourcePreset) {
            throw new AppError("E_PRESET_NOT_FOUND", `Unknown preset: ${sourceName}`, { exitCode: 2 });
          }

          const key = ensureWritablePresetName(targetName, config);
          config.presets.custom[key] = buildCustomPresetDefinition(key, null, sourcePreset, effectiveOptions);
          saveConfig(config);
          print(`已复制 preset：${sourcePreset.key} -> ${key}`);
          return;
        }
        case "validate":
        case "lint": {
          const preset = getBuyerPreset(requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name is required"), config);
          if (!preset) {
            throw new AppError("E_PRESET_NOT_FOUND", `Unknown preset: ${rest[0]}`, { exitCode: 2 });
          }

          const keyword = requireValue(rest[1] ?? effectiveOptions.keyword, "E_PRESET_KEYWORD_REQUIRED", "Keyword is required");
          const mode = resolveValidationMode(effectiveOptions.mode);
          if (!mode) {
            throw new AppError("E_PRESET_VALIDATE_MODE_INVALID", "Mode must be one of: find, cheap, latest", { exitCode: 2 });
          }

          const validationOptions = {
            ...preset.options,
            ...effectiveOptions
          };

          const rawResults = (await adapterSearch(adapter, {
            keyword,
            minPrice: validationOptions["min-price"],
            maxPrice: validationOptions["max-price"] ?? validationOptions.budget,
            limit: resolveScanLimit(validationOptions, 30),
            sort: mode === "latest" ? "latest" : "price-asc"
          })).map(normalizePhoneItem);
          const validationRun = await runValidationPipeline(adapter, rawResults, mode, validationOptions);
          const verdict = buildValidationVerdict(
            rawResults.length,
            validationRun.filteredResults.length,
            validationRun.assessedFiltered.length
          );
          const relaxationPlans = await buildValidationRelaxationPlans(
            preset,
            validationOptions,
            verdict,
            mode,
            rawResults,
            {
              counts: {
                raw: rawResults.length,
                filtered: validationRun.filteredResults.length,
                assessed: validationRun.assessedFiltered.length,
                shown: validationRun.shownItems.length
              },
              recommendationSummary: validationRun.recommendationSummary
            },
            adapter
          );
          const result = {
            preset,
            keyword,
            mode,
            counts: {
              raw: rawResults.length,
              filtered: validationRun.filteredResults.length,
              assessed: validationRun.assessedFiltered.length,
              shown: validationRun.shownItems.length
            },
            verdict,
            suggestions: buildValidationSuggestions(validationOptions, verdict),
            commandSuggestions: buildValidationCommandSuggestions(preset, validationOptions, verdict),
            relaxationPlans,
            recommendationSummary: validationRun.recommendationSummary,
            items: validationRun.shownItems.map((item) => ({
              itemId: item.itemId,
              title: item.title,
              price: item.price,
              recommendation: item.recommendation,
              priceLevel: item.priceLevel
            }))
          };
          print(effectiveOptions.json ? result : renderPresetValidation(result), effectiveOptions);
          return;
        }
        case "export": {
          const name = requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name or `all` is required");
          let entries;
          if (String(name).trim().toLowerCase() === "all") {
            entries = Object.entries(config.presets.custom);
            if (entries.length === 0) {
              throw new AppError("E_PRESET_EXPORT_EMPTY", "No custom presets available to export", { exitCode: 1 });
            }
          } else {
            const preset = getBuyerPreset(name, config);
            if (!preset) {
              throw new AppError("E_PRESET_NOT_FOUND", `Unknown preset: ${name}`, { exitCode: 2 });
            }
            entries = [[preset.key, {
              label: preset.label,
              summary: preset.summary,
              options: preset.options
            }]];
          }

          const payload = buildPresetExportPayload(entries);
          const content = JSON.stringify(payload, null, 2);
          const filePath = exportFile(
            `presets-${String(name).trim().toLowerCase() === "all" ? "all" : normalizeCustomPresetName(name) || "export"}`,
            content,
            "json",
            effectiveOptions.out
          );
          print(effectiveOptions.json ? { filePath, ...payload } : `已导出 preset 到 ${filePath}`, effectiveOptions);
          return;
        }
        case "import": {
          const inputPath = path.resolve(requireValue(rest[0], "E_PRESET_IMPORT_PATH_REQUIRED", "Import file path is required"));
          if (!fs.existsSync(inputPath)) {
            throw new AppError("E_PRESET_IMPORT_FILE_NOT_FOUND", `Preset file not found: ${inputPath}`, { exitCode: 1 });
          }

          const payload = JSON.parse(fs.readFileSync(inputPath, "utf8"));
          if (payload?.type !== getPresetPackageType() || !payload?.presets || typeof payload.presets !== "object") {
            throw new AppError("E_PRESET_IMPORT_INVALID", "Preset package format is invalid", { exitCode: 1 });
          }

          let imported = 0;
          let skipped = 0;
          for (const [rawKey, preset] of Object.entries(payload.presets)) {
            const entry = sanitizeImportedPresetRecord(rawKey, preset);
            if (!entry) {
              skipped += 1;
              continue;
            }

            const [key, normalizedPreset] = entry;
            if (config.presets.custom[key] && effectiveOptions.replace !== true) {
              skipped += 1;
              continue;
            }

            config.presets.custom[key] = normalizedPreset;
            imported += 1;
          }

          saveConfig(config);
          print(
            effectiveOptions.json
              ? { imported, skipped, filePath: inputPath }
              : `已导入 preset：${imported} 个，跳过 ${skipped} 个。`,
            effectiveOptions
          );
          return;
        }
        case "remove": {
          const key = normalizeCustomPresetName(requireValue(rest[0], "E_PRESET_NAME_REQUIRED", "Preset name is required"));
          if (!config.presets.custom[key]) {
            throw new AppError("E_PRESET_NOT_FOUND", `Custom preset not found: ${key}`, { exitCode: 2 });
          }
          delete config.presets.custom[key];
          saveConfig(config);
          print(`已删除自定义 preset：${key}`);
          return;
        }
        default:
          throw new AppError("E_PRESET_SUBCOMMAND", "Unsupported preset command", { exitCode: 2 });
      }
    }
    case "profile": {
      switch (subcommand) {
        case "show": {
          const profile = buildProfilePayload(config);
          print(
            effectiveOptions.json
              ? profile
              : [
                  "\u8fd0\u884c\u6863\u4f4d",
                  `- mode: ${profile.mode}`,
                  `- label: ${profile.label}`,
                  `- risk level: ${profile.riskLabel}`,
                  `- summary: ${profile.summary}`,
                  `- state: ${profile.stateNote}`,
                  `- source access: ${profile.sourceAccess.state}`,
                  `- source note: ${profile.sourceAccess.message}`,
                  `- restrictions: ${profile.restrictions.join(" | ")}`
                ].join("\n"),
            effectiveOptions
          );
          return;
        }
        case "use": {
          const mode = normalizeProfileMode(requireValue(rest[0], "E_PROFILE_MODE_REQUIRED", "Profile mode is required"));
          if (!mode) {
            throw new AppError(
              "E_PROFILE_MODE_INVALID",
              `Unsupported profile mode. Use one of: ${listProfileModes().map((item) => item.key).join(", ")}`,
              { exitCode: 2 }
            );
          }
          config.profile.mode = mode;
          saveConfig(config);
          const profile = buildProfilePayload(config);
          print(`已切换到 ${profile.label}（${profile.mode}），风险等级：${profile.riskLabel}。${profile.summary}`);
          return;
        }
        default:
          throw new AppError("E_PROFILE_SUBCOMMAND", "Unsupported profile command", { exitCode: 2 });
      }
    }
    case "source": {
      switch (subcommand) {
        case "show": {
          const payload = {
            mode: config.source.mode,
            source: adapter.sourceLabel,
            file: config.source.file
          };
          print(effectiveOptions.json ? payload : [
            "\u6570\u636e\u6e90",
            `- mode: ${payload.mode}`,
            `- adapter: ${payload.source}`,
            `- file: ${payload.file}`
          ].join("\n"), effectiveOptions);
          return;
        }
        case "check": {
          const result = typeof adapter.check === "function"
            ? await adapter.check()
            : { mode: adapter.sourceLabel, ready: true, message: "\u6ca1\u6709\u53ef\u7528\u7684\u6570\u636e\u6e90\u68c0\u67e5\u94a9\u5b50\u3002" };
          print(effectiveOptions.json ? result : [
            "\u6570\u636e\u6e90\u68c0\u67e5",
            `- mode: ${result.mode}`,
            result.state ? `- state: ${result.state}` : "",
            `- ready: ${result.ready}`,
            `- message: ${result.message}`,
            result.filePath ? `- file: ${result.filePath}` : "",
            typeof result.itemCount === "number" ? `- item count: ${result.itemCount}` : "",
            typeof result.useFixtures === "boolean" ? `- use fixtures: ${result.useFixtures}` : "",
            result.fixtureDir ? `- fixture dir: ${result.fixtureDir}` : "",
            result.snapshotDir ? `- snapshot dir: ${result.snapshotDir}` : "",
            result.lastVerifiedAt ? `- last verified: ${result.lastVerifiedAt}` : "",
            result.lastFetchUrl ? `- last fetch url: ${result.lastFetchUrl}` : "",
            typeof result.lastHttpStatus === "number" ? `- last http status: ${result.lastHttpStatus}` : "",
            result.lastParseMethod ? `- last parse method: ${result.lastParseMethod}` : "",
            typeof result.lastParsedCount === "number" ? `- last parsed count: ${result.lastParsedCount}` : "",
            result.lastSnapshotPath ? `- last snapshot: ${result.lastSnapshotPath}` : "",
            result.lastErrorMessage ? `- last error: ${result.lastErrorMessage}` : "",
            Array.isArray(result.hints) ? `- hints: ${result.hints.join(" | ")}` : ""
          ].filter(Boolean).join("\n"), effectiveOptions);
          return;
        }
        case "snapshots": {
          const limit = effectiveOptions.limit ?? 10;
          const entries = listRawSnapshots({
            snapshotDir: config.source.real.snapshotDir,
            statePath: config.source.real.statePath
          }, limit);
          print(
            effectiveOptions.json ? entries : (
              entries.length === 0
                ? "\u6682\u65e0 real \u5feb\u7167\u8bb0\u5f55\u3002"
                : [
                    "\u6700\u8fd1\u5feb\u7167",
                    ...entries.map((entry, index) => `#${index + 1} ${entry.kind} | ${entry.ref} | ${entry.savedAt}\n- status: ${entry.httpStatus ?? "-"} | method: ${entry.parseMethod ?? "-"} | count: ${entry.parsedCount ?? "-"}\n- ${entry.filePath}`)
                  ].join("\n\n")
            ),
            effectiveOptions
          );
          return;
        }
        case "latest": {
          const entry = getLatestRawSnapshot({
            snapshotDir: config.source.real.snapshotDir,
            statePath: config.source.real.statePath
          });
          if (!entry) {
            print("\u6682\u65e0 real \u5feb\u7167\u53ef\u67e5\u770b\u3002");
            return;
          }
          const preview = readRawSnapshotPreview(entry, {
            snapshotDir: config.source.real.snapshotDir,
            statePath: config.source.real.statePath
          }, effectiveOptions.chars ?? 600);
          print(
            effectiveOptions.json ? { ...entry, preview } : [
              "\u6700\u65b0\u5feb\u7167",
              `- kind: ${entry.kind}`,
              `- ref: ${entry.ref}`,
              `- saved at: ${entry.savedAt}`,
              entry.fetchUrl ? `- fetch url: ${entry.fetchUrl}` : "",
              typeof entry.httpStatus === "number" ? `- http status: ${entry.httpStatus}` : "",
              entry.parseMethod ? `- parse method: ${entry.parseMethod}` : "",
              typeof entry.parsedCount === "number" ? `- parsed count: ${entry.parsedCount}` : "",
              `- file: ${entry.filePath}`,
              "",
              preview || "\u5feb\u7167\u5185\u5bb9\u4e3a\u7a7a\u3002"
            ].join("\n"),
            effectiveOptions
          );
          return;
        }
        case "parse": {
          if (rest[0] === "latest") {
            const entry = getLatestRawSnapshot(resolveRealStateConfig(config));
            if (!entry) {
              print("\u6682\u65e0 real \u5feb\u7167\u53ef\u89e3\u6790\u3002");
              return;
            }
            const payload = readRawSnapshotPreview(entry.filePath, resolveRealStateConfig(config), Number.MAX_SAFE_INTEGER);
            const kind = effectiveOptions.kind ?? entry.kind ?? "search";
            const result = parseRealPayload(kind, payload, effectiveOptions.ref ?? entry.ref ?? "preview");
            print(effectiveOptions.json ? { entry, ...result } : renderParsedPayload(result), effectiveOptions);
            return;
          }

          if (rest[0] === "file") {
            const filePath = requireValue(rest[1], "E_SOURCE_PARSE_FILE_REQUIRED", "Payload file path is required");
            const resolvedPath = path.resolve(filePath);
            if (!fs.existsSync(resolvedPath)) {
              throw new AppError("E_SOURCE_PARSE_FILE_MISSING", `Payload file not found: ${resolvedPath}`, { exitCode: 1 });
            }
            const payload = fs.readFileSync(resolvedPath, "utf8");
            const kind = effectiveOptions.kind ?? "search";
            const result = parseRealPayload(kind, payload, effectiveOptions.ref ?? path.basename(resolvedPath));
            print(effectiveOptions.json ? { filePath: resolvedPath, ...result } : renderParsedPayload(result), effectiveOptions);
            return;
          }

          throw new AppError("E_SOURCE_PARSE_SUBCOMMAND", "Use `source parse latest` or `source parse file <path>`", { exitCode: 2 });
        }
        case "use": {
          const mode = requireValue(rest[0], "E_SOURCE_MODE_REQUIRED", "Source mode is required");
          if (!["sample", "manual", "real"].includes(mode)) {
            throw new AppError("E_SOURCE_MODE_INVALID", `Unsupported source mode: ${mode}`, { exitCode: 2 });
          }
          config.source.mode = mode;
          saveConfig(config);
          print(`\u6570\u636e\u6e90\u6a21\u5f0f\u5df2\u66f4\u65b0\uff1a${mode}`);
          return;
        }
        default:
          throw new AppError("E_SOURCE_SUBCOMMAND", "Unsupported source command", { exitCode: 2 });
      }
    }
    case "config": {
      if (subcommand !== "set") {
        throw new AppError("E_CONFIG_SUBCOMMAND", "Only `config set <key> <value>` is supported", { exitCode: 2 });
      }

      const [key, value] = rest;
      requireValue(key, "E_CONFIG_KEY_REQUIRED", "Config key is required");
      requireValue(value, "E_CONFIG_VALUE_REQUIRED", "Config value is required");
      const coercedValue = coerceConfigValue(value);
      const segments = key.split(".");
      let current = config;
      while (segments.length > 1) {
        const segment = segments.shift();
        current[segment] = current[segment] ?? {};
        current = current[segment];
      }
      current[segments[0]] = coercedValue;
      saveConfig(config);
      print(`Config updated: ${key}=${String(coercedValue)}`);
      return;
    }
    case "import": {
      if (subcommand !== "catalog") {
        throw new AppError("E_IMPORT_SUBCOMMAND", "Only `import catalog <path>` is supported", { exitCode: 2 });
      }

      const sourcePath = requireValue(rest[0], "E_IMPORT_PATH_REQUIRED", "Catalog path is required");
      const resolvedSource = path.resolve(sourcePath);
      if (!fs.existsSync(resolvedSource)) {
        throw new AppError("E_IMPORT_PATH_MISSING", `Catalog file not found: ${resolvedSource}`, { exitCode: 1 });
      }

      const raw = JSON.parse(fs.readFileSync(resolvedSource, "utf8"));
      if (!Array.isArray(raw)) {
        throw new AppError("E_IMPORT_FORMAT_INVALID", "Catalog file must be a JSON array", { exitCode: 1 });
      }

      const targetPath = config.source.file;
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(resolvedSource, targetPath);

      if (effectiveOptions.activate !== false) {
        config.source.mode = "manual";
        saveConfig(config);
      }

      print(`\u5df2\u5bfc\u5165 ${raw.length} \u6761\u5546\u54c1\u5230 ${targetPath}${effectiveOptions.activate === false ? "" : "\uff0c\u5e76\u5df2\u5207\u6362\u5230 manual \u6a21\u5f0f"}`);
      return;
    }
    case "search": {
      assertProfileAllowsAction(config, "search");
      const keyword = requireValue(subcommand, "E_SEARCH_KEYWORD_EMPTY", "Keyword is required");
      const results = (await adapterSearch(adapter, {
        keyword,
        minPrice: effectiveOptions["min-price"],
        maxPrice: effectiveOptions["max-price"],
        limit: effectiveOptions.limit,
        sort: effectiveOptions.sort
      })).map(normalizePhoneItem);
      print(effectiveOptions.json ? { keyword, items: results } : renderSearch(keyword, results), effectiveOptions);
      return;
    }
    case "item": {
      assertProfileAllowsAction(config, "item");
      const ref = requireValue(subcommand, "E_ITEM_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      print(effectiveOptions.json ? item : renderItem(item), effectiveOptions);
      return;
    }
    case "want": {
      assertProfileAllowsAction(config, "pick");
      if (subcommand === "subscribe") {
        let query = rest.join(" ").trim();
        let sessionMeta = {};
        if (!query) {
          const session = requireWantSession();
          query = session.query;
          sessionMeta = {
            resumed: true,
            updatedAt: session.updatedAt
          };
        }

        const result = await buildWantResult(adapter, query, effectiveOptions, config, sessionMeta);
        if (!result.intent.keyword) {
          throw new AppError(
            "E_WANT_SUBSCRIBE_KEYWORD_REQUIRED",
            "want subscribe 需要更明确的机型，例如：`want subscribe \"iPhone 15 预算 4500 128G 国行\"`。",
            { exitCode: 2 }
          );
        }

        const filters = extractWatchFilters({
          ...result.intent.optionHints,
          ...effectiveOptions
        });
        const watchId = addWatchTask({
          name: buildWatchTaskName(result.intent.keyword, {
            ...filters,
            name: effectiveOptions.name ?? `want: ${result.intent.keyword}`
          }),
          keyword: result.intent.keyword,
          minPrice: effectiveOptions["min-price"] ?? result.intent.optionHints["min-price"],
          maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget ?? result.intent.optionHints.budget,
          limit: effectiveOptions.limit ?? 30,
          freshHours: effectiveOptions["fresh-hours"] ?? 24,
          alertScore: effectiveOptions["alert-score"] ?? 55,
          filters,
          source: "want",
          wantQuery: query
        });
        const persisted = saveWantSession(query, {
          mode: result.mode,
          keyword: result.intent.keyword,
          category: result.intent.category
        });
        const payload = {
          watchId,
          query,
          keyword: result.intent.keyword,
          currentMatches: result.items.length,
          topItem: result.items[0] ? {
            itemId: result.items[0].itemId,
            title: result.items[0].title,
            price: result.items[0].price,
            recommendation: result.items[0].recommendation
          } : null,
          filters,
          session: {
            ...sessionMeta,
            savedAt: persisted.updatedAt
          },
          commands: {
            run: `npm.cmd run start -- watch run --id ${watchId}`,
            alerts: `npm.cmd run start -- notify list --watch ${watchId}`
          }
        };
        print(
          effectiveOptions.json
            ? payload
            : [
                `已创建订阅 watch #${watchId}`,
                `- 查询：${query}`,
                `- 关键词：${result.intent.keyword}`,
                `- 当前符合候选：${result.items.length}`,
                `- 提醒策略：仅对首次进入告警列表的新候选生成本地提醒，不依赖登录态。`,
                result.items[0]
                  ? `- 当前首条：${result.items[0].title} | ${result.items[0].price} | ${result.items[0].recommendation}`
                  : "- 当前状态：现在还没有符合条件的候选，后续 watch run 命中时会进入提醒队列。",
                `- 立即运行：npm.cmd run start -- watch run --id ${watchId}`,
                `- 查看提醒：npm.cmd run start -- notify list --watch ${watchId}`
              ].join("\n"),
          effectiveOptions
        );
        return;
      }

      if (subcommand === "clear") {
        const removed = clearWantSession();
        print(removed ? "已清空上一轮 want 需求。" : "当前没有可清空的 want 需求。");
        return;
      }

      const shouldContinue = subcommand === "continue" || effectiveOptions.continue === true;
      const wantsLast = subcommand === "last";
      let query;
      let sessionMeta = {};

      if (wantsLast) {
        const session = requireWantSession();
        query = session.query;
        sessionMeta = {
          resumed: true,
          updatedAt: session.updatedAt
        };
      } else if (shouldContinue) {
        const session = requireWantSession();
        const fragment = requireValue(
          subcommand === "continue" ? rest.join(" ").trim() : [subcommand, ...rest].filter(Boolean).join(" "),
          "E_WANT_CONTINUE_REQUIRED",
          "Continue mode needs extra details, for example: `want continue \"预算 4500 128G 国行\"`."
        );
        query = mergeWantQuery(session.query, fragment);
        sessionMeta = {
          continued: true,
          previousQuery: session.query,
          appendedQuery: fragment,
          updatedAt: session.updatedAt
        };
      } else {
        query = requireValue([subcommand, ...rest].filter(Boolean).join(" "), "E_WANT_QUERY_REQUIRED", "Natural-language request is required");
      }

      const result = await buildWantResult(adapter, query, effectiveOptions, config, sessionMeta);
      const persisted = saveWantSession(query, {
        mode: result.mode,
        keyword: result.intent.keyword,
        category: result.intent.category
      });
      result.session = {
        ...result.session,
        savedAt: persisted.updatedAt
      };
      print(effectiveOptions.json ? result : renderWant(result), effectiveOptions);
      return;
    }
    case "find": {
      assertProfileAllowsAction(config, "pick");
      const keyword = requireValue(subcommand, "E_FIND_KEYWORD_REQUIRED", "Keyword is required");
      const rawResults = (await adapterSearch(adapter, {
        keyword,
        minPrice: effectiveOptions["min-price"],
        maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget,
        limit: resolveScanLimit(effectiveOptions, 30),
        sort: "price-asc"
      })).map(normalizePhoneItem);
      const results = applyBuyerFilters(rawResults, effectiveOptions);
      const assessments = sortFindAssessments(
        applyAssessmentFilters(
          await buildAssessments(adapter, results, normalizePhoneItems(results)),
          effectiveOptions
        )
      ).slice(0, effectiveOptions.top ?? 10);
      print(effectiveOptions.json ? { keyword, items: assessments } : renderFind(keyword, assessments), effectiveOptions);
      return;
    }
    case "cheap": {
      assertProfileAllowsAction(config, "pick");
      const keyword = requireValue(subcommand, "E_CHEAP_KEYWORD_REQUIRED", "Keyword is required");
      const rawResults = (await adapterSearch(adapter, {
        keyword,
        minPrice: effectiveOptions["min-price"],
        maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget,
        limit: resolveScanLimit(effectiveOptions, 30),
        sort: "price-asc"
      })).map(normalizePhoneItem);
      const results = applyBuyerFilters(rawResults, effectiveOptions);
      const assessments = sortCheapAssessments(
        applyAssessmentFilters(
          await buildAssessments(adapter, results, normalizePhoneItems(results)),
          effectiveOptions
        )
      ).slice(0, effectiveOptions.top ?? 10);
      print(effectiveOptions.json ? { keyword, items: assessments } : renderCheap(keyword, assessments), effectiveOptions);
      return;
    }
    case "latest": {
      assertProfileAllowsAction(config, "latest");
      const keyword = requireValue(subcommand, "E_LATEST_KEYWORD_REQUIRED", "Keyword is required");
      const rawResults = (await adapterSearch(adapter, {
        keyword,
        minPrice: effectiveOptions["min-price"],
        maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget,
        limit: resolveScanLimit(effectiveOptions, 24),
        sort: "latest"
      })).map(normalizePhoneItem);
      const results = applyBuyerFilters(rawResults, effectiveOptions);
      const assessments = sortLatestAssessments(
        applyAssessmentFilters(
          await buildAssessments(adapter, results, normalizePhoneItems(results)),
          effectiveOptions
        )
      )
        .slice(0, effectiveOptions.top ?? 10);
      print(effectiveOptions.json ? { keyword, items: assessments } : renderLatest(keyword, assessments), effectiveOptions);
      return;
    }
    case "pick": {
      assertProfileAllowsAction(config, "pick");
      const keyword = requireValue(subcommand, "E_PICK_KEYWORD_REQUIRED", "Keyword is required");
      const rawResults = (await adapterSearch(adapter, {
        keyword,
        minPrice: effectiveOptions["min-price"],
        maxPrice: effectiveOptions["max-price"] ?? effectiveOptions.budget,
        limit: resolveScanLimit(effectiveOptions, 30),
        sort: effectiveOptions.sort === "cheap" ? "price-asc" : effectiveOptions.sort === "latest" ? "latest" : "price-asc"
      })).map(normalizePhoneItem);
      const results = applyBuyerFilters(rawResults, effectiveOptions);
      const assessments = sortFindAssessments(
        applyAssessmentFilters(
          await buildAssessments(adapter, results, normalizePhoneItems(results)),
          effectiveOptions
        )
      )
        .slice(0, effectiveOptions.top ?? 10);
      print(effectiveOptions.json ? { keyword, items: assessments } : renderPick(keyword, assessments), effectiveOptions);
      return;
    }
    case "assess": {
      assertProfileAllowsAction(config, "assess");
      const ref = requireValue(subcommand, "E_ASSESS_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      const universe = await resolveUniverse(adapter, item);
      const assessment = assessItem(item, universe, { profile: "pick" });
      print(options.json ? assessment : renderAssess(assessment), options);
      return;
    }
    case "compare": {
      assertProfileAllowsAction(config, "compare");
      const refs = [subcommand, ...rest].filter(Boolean);
      if (refs.length < 2) {
        throw new AppError("E_COMPARE_TOO_FEW_ITEMS", "Compare requires at least two items", { exitCode: 2 });
      }
      if (refs.length > 5) {
        throw new AppError("E_COMPARE_TOO_MANY_ITEMS", "Compare supports at most five items", { exitCode: 2 });
      }

      const items = [];
      for (const ref of refs) {
        items.push(normalizePhoneItem(await adapterGetItem(adapter, ref)));
      }
      const universe = await resolveUniverse(adapter, items[0], items);
      const assessments = items.map((item) => assessItem(item, universe, { profile: "pick" }));
      const result = compareAssessments(assessments);
      print(options.json ? result : renderCompare(result), options);
      return;
    }
    case "save": {
      const ref = requireValue(subcommand, "E_SAVE_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      const count = addShortlistItem(item);
      print(`\u5df2\u4fdd\u5b58 ${item.itemId}\uff0c\u5019\u9009\u603b\u6570\uff1a${count}`);
      return;
    }
    case "shortlist": {
      switch (subcommand) {
        case "list": {
          const items = listShortlist(options.status);
          print(options.json ? items : renderShortlist(items), options);
          return;
        }
        case "note": {
          const [itemId, ...noteParts] = rest;
          requireValue(itemId, "E_SHORTLIST_ITEM_REQUIRED", "Shortlist item id is required");
          const note = noteParts.join(" ").trim();
          requireValue(note, "E_SHORTLIST_NOTE_EMPTY", "Shortlist note is required");
          updateShortlistNote(itemId, note);
          print(`\u5df2\u66f4\u65b0 ${itemId} \u7684\u5907\u6ce8\u3002`);
          return;
        }
        case "remove": {
          const itemId = requireValue(rest[0], "E_SHORTLIST_ITEM_REQUIRED", "Shortlist item id is required");
          removeShortlistItem(itemId);
          print(`\u5df2\u79fb\u9664\u5019\u9009\u5546\u54c1 ${itemId}\u3002`);
          return;
        }
        default:
          throw new AppError("E_SHORTLIST_SUBCOMMAND", "Unsupported shortlist command", { exitCode: 2 });
      }
    }
    case "watch": {
      switch (subcommand) {
        case "add": {
          const keyword = requireValue(rest[0], "E_WATCH_KEYWORD_REQUIRED", "Keyword is required");
          const filters = extractWatchFilters(options);
          const id = addWatchTask({
            name: buildWatchTaskName(keyword, { ...filters, name: options.name }),
            keyword,
            minPrice: options["min-price"],
            maxPrice: options["max-price"],
            limit: options.limit ?? 30,
            freshHours: options["fresh-hours"] ?? 6,
            alertScore: options["alert-score"] ?? 60,
            filters,
            source: "manual"
          });
          print(`\u5df2\u521b\u5efa watch #${id}\uff0c\u5173\u952e\u8bcd\uff1a"${keyword}"`);
          return;
        }
        case "list": {
          const tasks = listWatchTasks();
          print(options.json ? tasks : renderWatchList(tasks), options);
          return;
        }
        case "run": {
          assertProfileAllowsAction(config, "watch-run");
          const tasks = options.id ? [getWatchTask(parseId(options.id))] : listWatchTasks();
          if (tasks.length === 0) {
            print("\u6682\u65e0\u53ef\u8fd0\u884c\u7684 watch \u4efb\u52a1\u3002");
            return;
          }
          const outputs = await runWatchTasks(adapter, tasks);
          print(
            options.json
              ? outputs
              : outputs.map((item) => renderWatchRun(item.task, item.diff, item.runAt, item.notifications)).join("\n\n"),
            options
          );
          return;
        }
        case "poll": {
          assertProfileAllowsAction(config, "watch-run");
          const tasks = options.id ? [getWatchTask(parseId(options.id))] : listWatchTasks();
          if (tasks.length === 0) {
            print("\u6682\u65e0\u53ef\u8f6e\u8be2\u7684 watch \u4efb\u52a1\u3002");
            return;
          }
          const outputs = await runWatchTasks(adapter, tasks);
          const notifications = outputs.flatMap((item) => item.notifications.map((entry) => ({
            ...entry,
            task: item.task,
            runAt: item.runAt
          })));
          print(
            options.json
              ? { runs: outputs, notifications }
              : renderWatchPoll(outputs, notifications),
            options
          );
          return;
        }
        case "diff": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          const task = getWatchTask(watchId);
          const latestRun = getLatestWatchRun(watchId);
          if (!latestRun) {
            throw new AppError("E_WATCH_NO_RUNS", `Watch #${watchId} has no runs yet`, { exitCode: 1 });
          }
          print(options.json ? { task, ...latestRun } : renderWatchDiff(task, latestRun), options);
          return;
        }
        case "alert": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          const task = getWatchTask(watchId);
          const latestRun = getLatestWatchRun(watchId);
          if (!latestRun) {
            throw new AppError("E_WATCH_NO_RUNS", `Watch #${watchId} has no runs yet`, { exitCode: 1 });
          }
          const feedbackEntries = listWatchFeedback(watchId);
          const feedbackByItem = new Map(feedbackEntries.map((entry) => [entry.itemId, entry]));
          print(
            options.json
              ? { task, runAt: latestRun.runAt, alertItems: latestRun.diff.alertItems ?? [], feedback: feedbackEntries }
              : renderWatchAlerts(task, latestRun, feedbackByItem),
            options
          );
          return;
        }
        case "review": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          const itemId = requireValue(rest[1], "E_WATCH_ITEM_REQUIRED", "Watch item id is required");
          const resultInput = requireValue(
            options.result,
            "E_WATCH_REVIEW_RESULT_REQUIRED",
            `Use --result ${REVIEW_RESULT_HELP}`
          );
          const result = normalizeWatchReviewResult(resultInput);
          if (!result) {
            throw new AppError(
              "E_WATCH_REVIEW_RESULT_INVALID",
              `Review result must be one of: ${REVIEW_RESULT_HELP}`,
              { exitCode: 2 }
            );
          }
          const note = typeof options.note === "string" ? options.note.trim() : "";
          const reasons = normalizeReviewReasons(options.reasons ?? options.reason);
          const evidence = normalizeReviewEvidence(options.evidence ?? options.proof ?? options.proofs);
          const task = getWatchTask(watchId);
          const runs = listWatchRuns(watchId);
          if (runs.length === 0) {
            throw new AppError("E_WATCH_NO_RUNS", `Watch #${watchId} has no runs yet`, { exitCode: 1 });
          }

          const matchedRun = runs.find((run) => (run.snapshot ?? []).some((entry) => entry.itemId === itemId));
          if (!matchedRun) {
            throw new AppError("E_WATCH_ITEM_NOT_FOUND", `Item ${itemId} was not found in watch #${watchId} history`, { exitCode: 1 });
          }

          const matchedItem = (matchedRun.snapshot ?? []).find((entry) => entry.itemId === itemId);
          const saved = saveWatchFeedback({
            watchId,
            itemId,
            result,
            note,
            reasons,
            evidence,
            title: matchedItem?.title ?? itemId,
            price: matchedItem?.price ?? null,
            runAt: matchedRun.runAt
          });
          const reasonText = saved.reasons?.length
            ? ` | 原因：${saved.reasons.map((item) => formatReviewReason(item)).join(" / ")}`
            : "";
          const evidenceText = saved.evidence?.length
            ? ` | 核验：${saved.evidence.map((item) => formatReviewEvidence(item)).join(" / ")}`
            : "";
          const noteText = saved.note ? ` | 备注：${saved.note}` : "";
          print(`已记录 watch #${task.id} 的复盘：${saved.itemId} -> ${formatReviewResult(saved.result)}${reasonText}${evidenceText}${noteText}`);
          return;
        }
        case "stats": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          const task = getWatchTask(watchId);
          const entries = listWatchFeedback(watchId);
          const summary = summarizeWatchFeedback(watchId);
          const model = buildFeedbackModel(listWatchRuns(watchId), entries);
          print(
            options.json ? { task, summary, entries, model } : renderWatchFeedbackStats(task, summary, entries, model),
            options
          );
          return;
        }
        case "remove": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          removeWatchTask(watchId);
          print(`\u5df2\u79fb\u9664 watch #${watchId}\u3002`);
          return;
        }
        default:
          throw new AppError("E_WATCH_SUBCOMMAND", "Unsupported watch command", { exitCode: 2 });
      }
    }
    case "notify": {
      switch (subcommand) {
        case "summary": {
          const watchId = options.watch !== undefined ? parseId(options.watch) : undefined;
          const summary = summarizeWatchNotifications({
            watchId,
            unread: options.unread === true
          });
          print(
            options.json ? summary : renderWatchNotificationSummary(summary),
            options
          );
          return;
        }
        case "list": {
          const watchId = options.watch !== undefined ? parseId(options.watch) : undefined;
          const notifications = listWatchNotifications({
            watchId,
            unread: options.unread === true,
            top: typeof options.top === "number" ? options.top : undefined
          });
          print(
            options.json
              ? notifications
              : renderWatchNotifications(notifications),
            options
          );
          return;
        }
        case "show": {
          const notificationId = parseId(requireValue(rest[0], "E_NOTIFICATION_ID_REQUIRED", "Notification id is required"));
          const notification = getWatchNotification(notificationId);
          let assessment = null;
          try {
            const item = normalizePhoneItem(await adapterGetItem(adapter, notification.itemId));
            const universe = await resolveUniverse(adapter, item);
            assessment = assessItem(item, universe, { profile: "pick" });
          } catch {
            assessment = null;
          }
          print(
            options.json ? { notification, assessment } : renderWatchNotificationDetail(notification, assessment),
            options
          );
          return;
        }
        case "read": {
          const notificationId = parseId(requireValue(rest[0], "E_NOTIFICATION_ID_REQUIRED", "Notification id is required"));
          const notification = markWatchNotificationRead(notificationId);
          print(`已标记提醒 #${notification.id} 为已读：${notification.itemId}`);
          return;
        }
        default:
          throw new AppError("E_NOTIFY_SUBCOMMAND", "Unsupported notify command", { exitCode: 2 });
      }
    }
    case "report": {
      assertProfileAllowsAction(config, "report");
      if (subcommand !== "price") {
        throw new AppError("E_REPORT_SUBCOMMAND", "Only `report price <keyword>` is supported", { exitCode: 2 });
      }
      const keyword = requireValue(rest[0], "E_REPORT_KEYWORD_REQUIRED", "Keyword is required");
      const items = normalizePhoneItems(await adapterSearch(adapter, { keyword, limit: 100, sort: "price-asc" }));
      const first = items[0];
      if (!first) {
        throw new AppError("E_REPORT_NO_ITEMS", `No items found for ${keyword}`, { exitCode: 1 });
      }
      const baseline = buildPriceBaseline(first, items);
      const report = {
        sampleSize: items.length,
        median: baseline.median,
        priceRange: baseline.priceRange,
        min: Math.min(...items.map((item) => item.price)),
        max: Math.max(...items.map((item) => item.price))
      };
      print(options.json ? { keyword, ...report } : renderReportPrice(keyword, report), options);
      return;
    }
    case "export": {
      switch (subcommand) {
        case "search": {
          assertProfileAllowsAction(config, "export-search");
          const keyword = requireValue(options.keyword, "E_EXPORT_KEYWORD_REQUIRED", "Use --keyword to export search");
          const format = options.format ?? "json";
          const items = normalizePhoneItems(await adapterSearch(adapter, { keyword, limit: options.limit ?? 20, sort: options.sort }));
          const content = format === "json" ? JSON.stringify({ keyword, items }, null, 2) : items.map((item) => `${item.itemId},${item.title},${item.price}`).join("\n");
          const finalPath = exportFile(`search-${keyword.replace(/\s+/g, "-")}`, content, format, options.out);
          print(`\u5df2\u5bfc\u51fa\u641c\u7d22\u7ed3\u679c\u5230 ${finalPath}`);
          return;
        }
        case "assess": {
          assertProfileAllowsAction(config, "export-assess");
          const ref = requireValue(rest[0], "E_EXPORT_REF_REQUIRED", "Item id or URL is required");
          const format = options.format ?? "json";
          const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
          const universe = await resolveUniverse(adapter, item);
          const assessment = assessItem(item, universe, { profile: "pick" });
          const content = format === "json" ? JSON.stringify(assessment, null, 2) : renderAssess(assessment);
          const finalPath = exportFile(`assess-${assessment.itemId}`, content, format, options.out);
          print(`\u5df2\u5bfc\u51fa\u8bc4\u4f30\u7ed3\u679c\u5230 ${finalPath}`);
          return;
        }
        case "checklist": {
          assertProfileAllowsAction(config, "export-checklist");
          const ref = requireValue(rest[0], "E_EXPORT_REF_REQUIRED", "Item id or URL is required");
          const type = options.type ?? "ask";
          const format = options.format ?? "md";
          const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
          const universe = await resolveUniverse(adapter, item);
          const assessment = assessItem(item, universe, { profile: "pick" });
          const checklist = type === "inspect"
            ? [
                "- 核对机型和容量",
                "- 查看电池健康",
                "- 测试屏幕显示与触控",
                "- 测试摄像头、扬声器和麦克风",
                "- 测试面容或指纹",
                "- 检查维修痕迹和边框磕碰"
              ]
            : assessment.questionChecklist.map((itemText) => `- ${itemText}`);
          const content = format === "json" ? JSON.stringify({ itemId: assessment.itemId, type, checklist }, null, 2) : checklist.join("\n");
          const finalPath = exportFile(`checklist-${assessment.itemId}-${type}`, content, format, options.out);
          print(`\u5df2\u5bfc\u51fa\u68c0\u67e5\u6e05\u5355\u5230 ${finalPath}`);
          return;
        }
        default:
          throw new AppError("E_EXPORT_SUBCOMMAND", "Unsupported export command", { exitCode: 2 });
      }
    }
    default:
      throw new AppError("E_COMMAND_UNKNOWN", `Unknown command: ${command}`, { exitCode: 2 });
  }
}

async function main() {
  try {
    await runCli(process.argv.slice(2));
  } catch (error) {
    const appError = toAppError(error);
    const { json } = parseArgv(process.argv.slice(2)).options;
    if (json) {
      console.error(JSON.stringify({
        error: {
          code: appError.code,
          message: appError.message,
          hint: appError.hint
        }
      }, null, 2));
    } else {
      console.error(`${appError.code}: ${appError.message}`);
      if (appError.hint) {
        console.error(`hint: ${appError.hint}`);
      }
    }
    process.exit(appError.exitCode);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

