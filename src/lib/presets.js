const BUYER_PRESETS = {
  "safe-buy": {
    label: "稳妥购入",
    summary: "优先保留更透明、支持当面验机、风险不过高的候选。",
    options: {
      "repair-history": "none",
      "face-to-face": true,
      battery: "90+",
      accessories: "included",
      "max-risk-level": "medium"
    }
  },
  "good-value": {
    label: "性价比优先",
    summary: "优先保留电池和配件相对健康，同时不过度放大明显风险的候选。",
    options: {
      battery: "90+",
      accessories: "included",
      "repair-history": "none",
      "max-risk-level": "high"
    }
  },
  "fresh-watch": {
    label: "新上架优先",
    summary: "优先最近上架的候选，再限制到不过于激进的风险范围。",
    options: {
      hours: 24,
      "max-risk-level": "high"
    }
  }
};

export function listBuyerPresets() {
  return Object.entries(BUYER_PRESETS).map(([key, preset]) => ({
    key,
    ...preset
  }));
}

export function getBuyerPreset(name) {
  const key = String(name ?? "").trim().toLowerCase();
  return BUYER_PRESETS[key] ? { key, ...BUYER_PRESETS[key] } : null;
}

export function applyBuyerPreset(options = {}) {
  const preset = getBuyerPreset(options.preset);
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
