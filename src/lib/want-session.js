import fs from "node:fs";
import { AppError } from "./errors.js";
import { ensureRuntime, getRuntimePaths } from "./runtime.js";

function getSessionPath() {
  return getRuntimePaths().wantSessionPath;
}

export function loadWantSession() {
  ensureRuntime();
  const sessionPath = getSessionPath();
  if (!fs.existsSync(sessionPath)) {
    return null;
  }

  try {
    const payload = JSON.parse(fs.readFileSync(sessionPath, "utf8"));
    return payload && typeof payload.query === "string" && payload.query.trim()
      ? payload
      : null;
  } catch {
    return null;
  }
}

export function requireWantSession() {
  const session = loadWantSession();
  if (!session) {
    throw new AppError("E_WANT_SESSION_EMPTY", "还没有可继续的 want 需求，请先运行一次 `want \"...\"`。", {
      exitCode: 1
    });
  }
  return session;
}

export function saveWantSession(query, metadata = {}) {
  ensureRuntime();
  const sessionPath = getSessionPath();
  const payload = {
    query,
    updatedAt: new Date().toISOString(),
    ...metadata
  };
  fs.writeFileSync(sessionPath, JSON.stringify(payload, null, 2));
  return payload;
}

export function clearWantSession() {
  ensureRuntime();
  const sessionPath = getSessionPath();
  if (fs.existsSync(sessionPath)) {
    try {
      fs.unlinkSync(sessionPath);
    } catch {
      fs.writeFileSync(sessionPath, JSON.stringify({ query: "" }, null, 2));
    }
    return true;
  }
  return false;
}
