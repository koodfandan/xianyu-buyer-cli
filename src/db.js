import fs from "node:fs";
import path from "node:path";
import { AppError } from "./lib/errors.js";
import { ensureRuntime, getRuntimePaths } from "./lib/runtime.js";
import {
  createReviewSummary,
  normalizeReviewEvidence,
  normalizeReviewReasons,
  normalizeReviewResult
} from "./lib/watch-feedback.js";

function getStorePaths() {
  const { runtimeDir } = getRuntimePaths();
  return {
    shortlistPath: path.join(runtimeDir, "shortlist.json"),
    watchTasksPath: path.join(runtimeDir, "watch-tasks.json"),
    watchRunsPath: path.join(runtimeDir, "watch-runs.json"),
    watchFeedbackPath: path.join(runtimeDir, "watch-feedback.json"),
    watchNotificationsPath: path.join(runtimeDir, "watch-notifications.json")
  };
}

function ensureStore() {
  ensureRuntime();
  const paths = getStorePaths();
  const defaults = [
    [paths.shortlistPath, []],
    [paths.watchTasksPath, []],
    [paths.watchRunsPath, []],
    [paths.watchFeedbackPath, []],
    [paths.watchNotificationsPath, []]
  ];

  for (const [filePath, initialValue] of defaults) {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(initialValue, null, 2));
    }
  }

  return paths;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

export function initDb() {
  ensureStore();
}

export function getStatusSummary() {
  const paths = ensureStore();
  const notifications = readJson(paths.watchNotificationsPath);
  return {
    shortlistCount: readJson(paths.shortlistPath).length,
    watchCount: readJson(paths.watchTasksPath).length,
    watchFeedbackCount: readJson(paths.watchFeedbackPath).length,
    watchNotificationCount: notifications.length,
    unreadWatchNotificationCount: notifications.filter((entry) => entry.status !== "read").length
  };
}

function stableSerialize(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function normalizeWatchFilters(filters = {}) {
  const next = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "" || value === false) {
      continue;
    }
    next[key] = value;
  }
  return next;
}

export function addShortlistItem(item) {
  const paths = ensureStore();
  const shortlist = readJson(paths.shortlistPath);
  const exists = shortlist.find((entry) => entry.itemId === item.itemId);
  if (exists) {
    throw new AppError("E_SAVE_ALREADY_EXISTS", `Item already saved: ${item.itemId}`, { exitCode: 1 });
  }

  const now = new Date().toISOString();
  shortlist.unshift({
    itemId: item.itemId,
    title: item.title,
    price: item.price,
    status: "pending",
    note: "",
    savedAt: now,
    updatedAt: now
  });
  writeJson(paths.shortlistPath, shortlist);
  return shortlist.length;
}

export function listShortlist(status) {
  const paths = ensureStore();
  const shortlist = readJson(paths.shortlistPath);
  return status ? shortlist.filter((entry) => entry.status === status) : shortlist;
}

export function updateShortlistNote(itemId, note) {
  const paths = ensureStore();
  const shortlist = readJson(paths.shortlistPath);
  const target = shortlist.find((entry) => entry.itemId === itemId);
  if (!target) {
    throw new AppError("E_SHORTLIST_NOT_FOUND", `Shortlist item not found: ${itemId}`, { exitCode: 1 });
  }

  target.note = note;
  target.updatedAt = new Date().toISOString();
  writeJson(paths.shortlistPath, shortlist);
}

export function removeShortlistItem(itemId) {
  const paths = ensureStore();
  const shortlist = readJson(paths.shortlistPath);
  const next = shortlist.filter((entry) => entry.itemId !== itemId);
  if (next.length === shortlist.length) {
    throw new AppError("E_SHORTLIST_NOT_FOUND", `Shortlist item not found: ${itemId}`, { exitCode: 1 });
  }

  writeJson(paths.shortlistPath, next);
}

export function addWatchTask(task) {
  const paths = ensureStore();
  const tasks = readJson(paths.watchTasksPath);
  const filters = normalizeWatchFilters(task.filters);
  const duplicate = tasks.find((entry) =>
    entry.keyword === task.keyword &&
    (entry.minPrice ?? null) === (task.minPrice ?? null) &&
    (entry.maxPrice ?? null) === (task.maxPrice ?? null) &&
    stableSerialize(normalizeWatchFilters(entry.filters ?? {})) === stableSerialize(filters)
  );
  if (duplicate) {
    throw new AppError("E_WATCH_DUPLICATED", "Similar watch task already exists", { exitCode: 1 });
  }

  const id = tasks.length === 0 ? 1 : Math.max(...tasks.map((entry) => entry.id)) + 1;
  tasks.push({
    id,
    name: task.name,
    keyword: task.keyword,
    minPrice: task.minPrice ?? null,
    maxPrice: task.maxPrice ?? null,
    limitCount: task.limit,
    freshHours: task.freshHours ?? 6,
    alertScore: task.alertScore ?? 60,
    source: task.source ?? "manual",
    wantQuery: task.wantQuery ?? "",
    filters,
    createdAt: new Date().toISOString(),
    lastRunAt: null
  });
  writeJson(paths.watchTasksPath, tasks);
  return id;
}

export function listWatchTasks() {
  const paths = ensureStore();
  return readJson(paths.watchTasksPath);
}

export function getWatchTask(id) {
  const task = listWatchTasks().find((entry) => entry.id === id);
  if (!task) {
    throw new AppError("E_WATCH_NOT_FOUND", `Watch task not found: ${id}`, { exitCode: 1 });
  }

  return task;
}

export function saveWatchRun(watchId, snapshot, diff) {
  const paths = ensureStore();
  const runs = readJson(paths.watchRunsPath);
  const tasks = readJson(paths.watchTasksPath);
  const now = new Date().toISOString();

  runs.push({
    id: runs.length === 0 ? 1 : Math.max(...runs.map((entry) => entry.id)) + 1,
    watchId,
    snapshot,
    diff,
    runAt: now
  });

  const task = tasks.find((entry) => entry.id === watchId);
  if (task) {
    task.lastRunAt = now;
  }

  writeJson(paths.watchRunsPath, runs);
  writeJson(paths.watchTasksPath, tasks);
  return now;
}

export function getLatestWatchRun(watchId) {
  const paths = ensureStore();
  const runs = readJson(paths.watchRunsPath)
    .filter((entry) => entry.watchId === watchId)
    .sort((left, right) => right.id - left.id);
  return runs[0] ?? null;
}

export function listWatchRuns(watchId, limit) {
  const paths = ensureStore();
  const runs = readJson(paths.watchRunsPath)
    .filter((entry) => entry.watchId === watchId)
    .sort((left, right) => right.id - left.id);

  if (typeof limit === "number") {
    return runs.slice(0, limit);
  }

  return runs;
}

export function saveWatchFeedback(feedback) {
  const paths = ensureStore();
  const entries = readJson(paths.watchFeedbackPath);
  const existing = entries.find((entry) => entry.watchId === feedback.watchId && entry.itemId === feedback.itemId);
  const reviewedAt = new Date().toISOString();

  if (existing) {
    existing.result = feedback.result;
    existing.note = feedback.note ?? "";
    existing.reasons = normalizeReviewReasons(feedback.reasons);
    existing.evidence = normalizeReviewEvidence(feedback.evidence);
    existing.title = feedback.title ?? existing.title ?? feedback.itemId;
    existing.price = feedback.price ?? existing.price ?? null;
    existing.runAt = feedback.runAt ?? existing.runAt ?? null;
    existing.reviewedAt = reviewedAt;
    writeJson(paths.watchFeedbackPath, entries);
    return existing;
  }

  const next = {
    id: entries.length === 0 ? 1 : Math.max(...entries.map((entry) => entry.id)) + 1,
    watchId: feedback.watchId,
    itemId: feedback.itemId,
    result: feedback.result,
    note: feedback.note ?? "",
    reasons: normalizeReviewReasons(feedback.reasons),
    evidence: normalizeReviewEvidence(feedback.evidence),
    title: feedback.title ?? feedback.itemId,
    price: feedback.price ?? null,
    runAt: feedback.runAt ?? null,
    reviewedAt
  };
  entries.push(next);
  writeJson(paths.watchFeedbackPath, entries);
  return next;
}

export function listWatchFeedback(watchId) {
  const paths = ensureStore();
  return readJson(paths.watchFeedbackPath)
    .filter((entry) => entry.watchId === watchId)
    .map((entry) => ({
      ...entry,
      result: normalizeReviewResult(entry.result) ?? entry.result,
      reasons: normalizeReviewReasons(entry.reasons),
      evidence: normalizeReviewEvidence(entry.evidence)
    }))
    .sort((left, right) => new Date(right.reviewedAt) - new Date(left.reviewedAt));
}

export function summarizeWatchFeedback(watchId) {
  const entries = listWatchFeedback(watchId);
  return createReviewSummary(entries);
}

export function saveWatchNotifications(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return [];
  }

  const paths = ensureStore();
  const notifications = readJson(paths.watchNotificationsPath);
  const created = [];

  for (const entry of entries) {
    const duplicate = notifications.find((item) =>
      item.watchId === entry.watchId &&
      item.itemId === entry.itemId
    );
    if (duplicate) {
      continue;
    }

    const next = {
      id: notifications.length === 0 ? 1 : Math.max(...notifications.map((item) => item.id)) + 1,
      watchId: entry.watchId,
      watchName: entry.watchName ?? `watch #${entry.watchId}`,
      itemId: entry.itemId,
      title: entry.title ?? entry.itemId,
      price: entry.price ?? null,
      status: "unread",
      reason: entry.reason ?? "new-alert",
      brief: entry.brief ?? "",
      summary: entry.summary ?? "",
      runAt: entry.runAt ?? null,
      createdAt: new Date().toISOString()
    };
    notifications.unshift(next);
    created.push(next);
  }

  if (created.length > 0) {
    writeJson(paths.watchNotificationsPath, notifications);
  }

  return created;
}

export function listWatchNotifications(filters = {}) {
  const paths = ensureStore();
  const entries = readJson(paths.watchNotificationsPath)
    .filter((entry) => {
      if (filters.watchId !== undefined && entry.watchId !== filters.watchId) {
        return false;
      }
      if (filters.unread === true && entry.status === "read") {
        return false;
      }
      return true;
    })
    .sort((left, right) => {
      if (left.status !== right.status) {
        return left.status === "unread" ? -1 : 1;
      }
      const leftPrice = typeof left.price === "number" ? left.price : Number.MAX_SAFE_INTEGER;
      const rightPrice = typeof right.price === "number" ? right.price : Number.MAX_SAFE_INTEGER;
      if (leftPrice !== rightPrice) {
        return leftPrice - rightPrice;
      }
      return new Date(right.createdAt) - new Date(left.createdAt);
    });

  if (typeof filters.top === "number") {
    return entries.slice(0, filters.top);
  }

  return entries;
}

export function getWatchNotification(id) {
  const paths = ensureStore();
  const notification = readJson(paths.watchNotificationsPath).find((entry) => entry.id === id);
  if (!notification) {
    throw new AppError("E_NOTIFICATION_NOT_FOUND", `Notification not found: ${id}`, { exitCode: 1 });
  }
  return notification;
}

export function summarizeWatchNotifications(filters = {}) {
  const notifications = listWatchNotifications(filters);
  const byWatch = new Map();
  const byConclusion = new Map();

  for (const item of notifications) {
    const watchEntry = byWatch.get(item.watchId) ?? {
      watchId: item.watchId,
      watchName: item.watchName,
      count: 0,
      lowestPrice: null
    };
    watchEntry.count += 1;
    watchEntry.lowestPrice = watchEntry.lowestPrice === null
      ? item.price ?? null
      : Math.min(watchEntry.lowestPrice, item.price ?? watchEntry.lowestPrice);
    byWatch.set(item.watchId, watchEntry);

    const conclusion = String(item.brief ?? "").split("|")[0].trim() || "未分类";
    byConclusion.set(conclusion, (byConclusion.get(conclusion) ?? 0) + 1);
  }

  return {
    total: notifications.length,
    byWatch: [...byWatch.values()].sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }
      return (left.lowestPrice ?? Number.MAX_SAFE_INTEGER) - (right.lowestPrice ?? Number.MAX_SAFE_INTEGER);
    }),
    byConclusion: [...byConclusion.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((left, right) => right.count - left.count)
  };
}

export function markWatchNotificationRead(id) {
  const paths = ensureStore();
  const notifications = readJson(paths.watchNotificationsPath);
  const target = notifications.find((entry) => entry.id === id);
  if (!target) {
    throw new AppError("E_NOTIFICATION_NOT_FOUND", `Notification not found: ${id}`, { exitCode: 1 });
  }

  target.status = "read";
  target.readAt = new Date().toISOString();
  writeJson(paths.watchNotificationsPath, notifications);
  return target;
}

export function removeWatchTask(id) {
  const paths = ensureStore();
  const tasks = readJson(paths.watchTasksPath);
  const nextTasks = tasks.filter((entry) => entry.id !== id);
  if (nextTasks.length === tasks.length) {
    throw new AppError("E_WATCH_NOT_FOUND", `Watch task not found: ${id}`, { exitCode: 1 });
  }

  const runs = readJson(paths.watchRunsPath).filter((entry) => entry.watchId !== id);
  const feedback = readJson(paths.watchFeedbackPath).filter((entry) => entry.watchId !== id);
  const notifications = readJson(paths.watchNotificationsPath).filter((entry) => entry.watchId !== id);
  writeJson(paths.watchTasksPath, nextTasks);
  writeJson(paths.watchRunsPath, runs);
  writeJson(paths.watchFeedbackPath, feedback);
  writeJson(paths.watchNotificationsPath, notifications);
}
