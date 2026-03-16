import fs from "node:fs";
import path from "node:path";
import { getRuntimePaths } from "../../lib/runtime.js";

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function safeName(value) {
  return String(value)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "unknown";
}

function getDefaultPaths() {
  const { realSnapshotsDir, realSourceStatePath } = getRuntimePaths();
  return {
    snapshotDir: realSnapshotsDir,
    statePath: realSourceStatePath
  };
}

function resolvePaths(config = {}) {
  const defaults = getDefaultPaths();
  return {
    snapshotDir: config.snapshotDir ?? defaults.snapshotDir,
    statePath: config.statePath ?? defaults.statePath
  };
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

function getManifestPath(config = {}) {
  const { snapshotDir } = resolvePaths(config);
  return path.join(snapshotDir, "manifest.json");
}

export function loadRealSourceState(config = {}) {
  const { statePath } = resolvePaths(config);
  return readJson(statePath, {
    verified: false,
    lastVerifiedAt: null,
    lastFetchAt: null,
    lastFetchUrl: "",
    lastHttpStatus: null,
    lastErrorAt: null,
    lastErrorMessage: "",
    lastSnapshotPath: "",
    lastMode: "",
    lastParseMethod: "",
    lastParsedCount: 0
  });
}

export function saveRealSourceState(nextState, config = {}) {
  const { statePath } = resolvePaths(config);
  const current = loadRealSourceState(config);
  writeJson(statePath, {
    ...current,
    ...nextState
  });
}

export function saveRawSnapshot(kind, ref, payload, meta = {}, config = {}) {
  const { snapshotDir } = resolvePaths(config);
  ensureDir(snapshotDir);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `${kind}-${safeName(ref)}-${timestamp}.txt`;
  const filePath = path.join(snapshotDir, fileName);
  fs.writeFileSync(filePath, payload);

  const manifestPath = getManifestPath(config);
  const manifest = readJson(manifestPath, []);
  manifest.unshift({
    kind,
    ref,
    filePath,
    savedAt: new Date().toISOString(),
    ...meta
  });
  writeJson(manifestPath, manifest.slice(0, 50));
  return filePath;
}

export function listRawSnapshots(config = {}, limit = 10) {
  const manifest = readJson(getManifestPath(config), []);
  return manifest.slice(0, limit);
}

export function getLatestRawSnapshot(config = {}) {
  return listRawSnapshots(config, 1)[0] ?? null;
}

export function readRawSnapshotPreview(entryOrPath, config = {}, maxChars = 600) {
  const filePath = typeof entryOrPath === "string" ? entryOrPath : entryOrPath?.filePath;
  if (!filePath || !fs.existsSync(filePath)) {
    return "";
  }

  const text = fs.readFileSync(filePath, "utf8");
  return text.length > maxChars ? `${text.slice(0, maxChars)}...` : text;
}
