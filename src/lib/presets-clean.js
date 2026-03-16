const BUYER_PRESETS = {
  "safe-buy": {
    label: "\u7a33\u59a5\u8d2d\u5165",
    summary: "\u4f18\u5148\u4fdd\u7559\u66f4\u900f\u660e\u3001\u652f\u6301\u5f53\u9762\u9a8c\u673a\u3001\u98ce\u9669\u4e0d\u8fc7\u9ad8\u7684\u5019\u9009\u3002",
    options: {
      "repair-history": "none",
      "face-to-face": true,
      battery: "90+",
      accessories: "included",
      "max-risk-level": "medium"
    }
  },
  "good-value": {
    label: "\u6027\u4ef7\u6bd4\u4f18\u5148",
    summary: "\u4f18\u5148\u4fdd\u7559\u7535\u6c60\u548c\u914d\u4ef6\u76f8\u5bf9\u5065\u5eb7\uff0c\u540c\u65f6\u4e0d\u8fc7\u5ea6\u653e\u5927\u660e\u663e\u98ce\u9669\u7684\u5019\u9009\u3002",
    options: {
      battery: "90+",
      accessories: "included",
      "repair-history": "none",
      "max-risk-level": "high"
    }
  },
  "fresh-watch": {
    label: "\u65b0\u4e0a\u67b6\u4f18\u5148",
    summary: "\u4f18\u5148\u6700\u8fd1\u4e0a\u67b6\u7684\u5019\u9009\uff0c\u518d\u9650\u5236\u5230\u4e0d\u8fc7\u4e8e\u6fc0\u8fdb\u7684\u98ce\u9669\u8303\u56f4\u3002",
    options: {
      hours: 24,
      "max-risk-level": "high"
    }
  },
  "gift-ready": {
    label: "\u9001\u4eba\u76f4\u63a5\u7528",
    summary: "\u66f4\u9002\u5408\u9001\u4eba\u6216\u76f4\u63a5\u4e0a\u624b\uff0c\u8981\u6c42\u7535\u6c60\u548c\u914d\u4ef6\u66f4\u5b8c\u6574\u3002",
    options: {
      "repair-history": "none",
      "face-to-face": true,
      battery: "93+",
      accessories: "full",
      "max-risk-level": "medium"
    }
  }
};

const PRESET_ALIASES = {
  "self-use": "safe-buy",
  "deal-hunt": "good-value",
  "just-listed": "fresh-watch"
};

const PRESET_OPTION_KEYS = [
  "capacity",
  "version",
  "color",
  "repair-history",
  "battery",
  "min-battery",
  "accessories",
  "price-level",
  "recommendation",
  "risk-level",
  "max-risk-level",
  "face-to-face",
  "hours"
];

const PRESET_PACKAGE_TYPE = "xianyu-buyer-presets";

function listAliasesForPreset(key) {
  return Object.entries(PRESET_ALIASES)
    .filter(([, target]) => target === key)
    .map(([alias]) => alias);
}

function getCustomPresets(config = {}) {
  return config?.presets?.custom ?? {};
}

function buildPresetEntry(key, preset, source = "builtin", matchedAs = key) {
  return {
    key,
    matchedAs,
    source,
    aliases: source === "builtin" ? listAliasesForPreset(key) : [],
    ...preset
  };
}

export function normalizeCustomPresetName(name) {
  return String(name ?? "").trim().toLowerCase();
}

export function isReservedPresetName(name) {
  const key = normalizeCustomPresetName(name);
  return Object.hasOwn(BUYER_PRESETS, key) || Object.hasOwn(PRESET_ALIASES, key);
}

export function extractPresetOptions(options = {}) {
  return Object.fromEntries(
    PRESET_OPTION_KEYS
      .filter((key) => options[key] !== undefined)
      .map((key) => [key, options[key]])
  );
}

export function sanitizePresetOptions(options = {}) {
  return extractPresetOptions(options);
}

export function getPresetPackageType() {
  return PRESET_PACKAGE_TYPE;
}

export function listPresetOptionKeys() {
  return [...PRESET_OPTION_KEYS];
}

export function listBuyerPresets(config = {}) {
  const builtin = Object.entries(BUYER_PRESETS).map(([key, preset]) => buildPresetEntry(key, preset, "builtin"));
  const custom = Object.entries(getCustomPresets(config)).map(([key, preset]) => buildPresetEntry(key, preset, "custom"));
  return [...builtin, ...custom];
}

export function getBuyerPreset(name, config = {}) {
  const input = String(name ?? "").trim().toLowerCase();
  const builtinKey = BUYER_PRESETS[input] ? input : PRESET_ALIASES[input];
  if (builtinKey) {
    return buildPresetEntry(builtinKey, BUYER_PRESETS[builtinKey], "builtin", input);
  }

  const custom = getCustomPresets(config);
  if (custom[input]) {
    return buildPresetEntry(input, custom[input], "custom", input);
  }

  return null;
}

export function applyBuyerPreset(options = {}, config = {}) {
  const preset = getBuyerPreset(options.preset, config);
  if (!preset) {
    return { preset: null, options };
  }

  return {
    preset,
    options: {
      ...preset.options,
      ...options
    }
  };
}
