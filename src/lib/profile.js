import { AppError } from "./errors.js";

const PROFILE_META = {
  safe: {
    label: "安全模式",
    riskLabel: "低",
    summary: "只允许 sample/manual/fixture，本地分析优先。"
  },
  "live-readonly": {
    label: "在线只读",
    riskLabel: "中",
    summary: "允许单次在线读取，不允许登录态 cookie，也不允许 real watch 轮询。"
  },
  "session-experimental": {
    label: "会话实验",
    riskLabel: "高",
    summary: "允许实验性实时抓取和登录态读取，只建议小号低频使用。"
  }
};

export function listProfileModes() {
  return Object.entries(PROFILE_META).map(([key, meta]) => ({
    key,
    label: meta.label,
    riskLabel: meta.riskLabel,
    summary: meta.summary
  }));
}

export function normalizeProfileMode(mode) {
  const value = String(mode ?? "").trim().toLowerCase();
  return Object.hasOwn(PROFILE_META, value) ? value : null;
}

export function resolveProfile(config) {
  const mode = normalizeProfileMode(config?.profile?.mode) ?? "safe";
  return {
    mode,
    ...PROFILE_META[mode]
  };
}

export function isLiveRealMode(config) {
  return config?.source?.mode === "real" && config?.source?.real?.useFixtures !== true;
}

export function describeProfileRestrictions(config) {
  const profile = resolveProfile(config);
  const restrictions = [];

  if (profile.mode === "safe") {
    restrictions.push("禁止 real 在线抓取");
  }

  if (profile.mode === "live-readonly") {
    restrictions.push("禁止登录态 cookie");
    restrictions.push("禁止 real watch run");
  }

  if (profile.mode === "session-experimental") {
    restrictions.push("建议仅用小号");
    restrictions.push("建议手动触发、低频运行");
  }

  return restrictions;
}

export function getProfileStateNote(config) {
  if (!isLiveRealMode(config)) {
    return "当前数据源不涉及 real 在线抓取。";
  }

  const profile = resolveProfile(config);
  const hasCookie = Boolean(String(config?.source?.real?.cookie ?? "").trim());
  if (profile.mode === "safe") {
    return "当前 profile 会阻止 real 在线抓取。";
  }
  if (profile.mode === "live-readonly" && hasCookie) {
    return "当前 profile 会阻止带 cookie 的 real 在线访问。";
  }
  if (profile.mode === "live-readonly") {
    return "当前 profile 允许单次只读访问，但会阻止 real watch run。";
  }
  return "当前 profile 允许实验性实时访问，请控制频率并避免主号使用。";
}

export function evaluateCurrentSourceAccess(config) {
  const sourceMode = config?.source?.mode ?? "sample";
  if (sourceMode !== "real") {
    return {
      allowed: true,
      state: "allowed",
      message: "当前 source 不涉及 real 在线抓取。"
    };
  }

  if (config?.source?.real?.useFixtures === true) {
    return {
      allowed: true,
      state: "fixture",
      message: "当前 source 为 real fixture，仅用于离线回放。"
    };
  }

  const profile = resolveProfile(config);
  const hasCookie = Boolean(String(config?.source?.real?.cookie ?? "").trim());

  if (profile.mode === "safe") {
    return {
      allowed: false,
      state: "blocked",
      message: "安全模式会阻止 real 在线抓取。"
    };
  }

  if (profile.mode === "live-readonly" && hasCookie) {
    return {
      allowed: false,
      state: "blocked",
      message: "在线只读模式会阻止带 cookie 的 real 访问。"
    };
  }

  if (profile.mode === "live-readonly") {
    return {
      allowed: true,
      state: "limited",
      message: "在线只读模式允许单次在线读取，但仍禁止 real watch run。"
    };
  }

  return {
    allowed: true,
    state: "experimental",
    message: "当前 source 可用，但属于实验性实时访问。"
  };
}

export function assertProfileAllowsAction(config, action) {
  if (!isLiveRealMode(config)) {
    return;
  }

  const profile = resolveProfile(config);
  const hasCookie = Boolean(String(config?.source?.real?.cookie ?? "").trim());

  if (profile.mode === "safe") {
    throw new AppError(
      "E_PROFILE_SAFE_BLOCKS_REAL_LIVE",
      "安全模式不允许 real 在线抓取。请改用 sample/manual/fixture，或切到 `profile use live-readonly`。",
      { exitCode: 1 }
    );
  }

  if (profile.mode === "live-readonly") {
    if (hasCookie) {
      throw new AppError(
        "E_PROFILE_READONLY_BLOCKS_COOKIE",
        "在线只读模式不允许带 cookie 访问 real 数据源。请清空 cookie，或切到 `profile use session-experimental`。",
        { exitCode: 1 }
      );
    }

    if (action === "watch-run") {
      throw new AppError(
        "E_PROFILE_READONLY_BLOCKS_WATCH",
        "在线只读模式不允许 real watch run。请手动执行 search/item，或切到 `profile use session-experimental`。",
        { exitCode: 1 }
      );
    }
  }
}
