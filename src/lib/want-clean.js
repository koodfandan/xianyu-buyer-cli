function compactText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function detectCategory(text) {
  if (/iphone|苹果|手机|安卓|小米|华为|荣耀/i.test(text)) {
    return "phone";
  }
  if (/switch|掌机|游戏机/i.test(text)) {
    return "console";
  }
  return "unknown";
}

function detectKeyword(text) {
  if (/iphone\s*15\s*pro|苹果\s*15\s*pro|15\s*pro/i.test(text)) {
    return "iPhone 15 Pro";
  }
  if (/iphone\s*15|苹果\s*15/i.test(text)) {
    return "iPhone 15";
  }
  if (/iphone\s*14\s*pro|苹果\s*14\s*pro|14\s*pro/i.test(text)) {
    return "iPhone 14 Pro";
  }
  if (/switch\s*oled/i.test(text)) {
    return "Switch OLED";
  }
  if (/switch/i.test(text)) {
    return "Switch";
  }
  return "";
}

function detectMode(text) {
  if (/最新|刚发布|刚上架|新上的|新发/i.test(text)) {
    return {
      mode: "latest",
      label: "最新优先",
      reason: "你提到了最新/刚发布，先按新上架优先处理。"
    };
  }
  if (/便宜|捡漏|性价比|划算|预算低|低价/i.test(text)) {
    return {
      mode: "cheap",
      label: "性价比优先",
      reason: "你更在意便宜和性价比，先按低价优先处理。"
    };
  }
  return {
    mode: "find",
    label: "可信优先",
    reason: "默认先帮你找更值得联系、更稳妥的候选。"
  };
}

function detectSuggestedPreset(text) {
  if (/送人|礼物|送女朋友|送男朋友|送对象/i.test(text)) {
    return "gift-ready";
  }
  if (/自用|自己用|日常用|主力机/i.test(text)) {
    return "self-use";
  }
  if (/最新|刚发布|刚上架/i.test(text)) {
    return "just-listed";
  }
  if (/便宜|捡漏|性价比|划算/i.test(text)) {
    return "deal-hunt";
  }
  return "";
}

function detectBudget(text) {
  const rangeMatch = text.match(/预算?\s*(\d{3,5})\s*[-~到]\s*(\d{3,5})/i);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    return {
      "min-price": Math.min(min, max),
      budget: Math.max(min, max)
    };
  }

  const capMatch = text.match(/(\d{3,5})\s*(?:以内|之内|以下|内)/i);
  if (capMatch) {
    return { budget: Number(capMatch[1]) };
  }

  const aroundMatch = text.match(/预算?\s*(\d{3,5})\s*(?:左右|上下)/i);
  if (aroundMatch) {
    const center = Number(aroundMatch[1]);
    return {
      "min-price": Math.max(center - 300, 0),
      budget: center + 300
    };
  }

  const plainMatch = text.match(/预算?\s*(\d{3,5})/i);
  if (plainMatch) {
    return { budget: Number(plainMatch[1]) };
  }

  return {};
}

function detectCapacity(text) {
  const match = text.match(/\b(128G|256G|512G|1TB)\b/i);
  return match ? { capacity: match[1].toUpperCase() } : {};
}

function detectVersion(text) {
  if (/国行/i.test(text)) {
    return { version: "\u56fd\u884c" };
  }
  if (/美版/i.test(text)) {
    return { version: "\u7f8e\u7248" };
  }
  if (/港版/i.test(text)) {
    return { version: "\u6e2f\u7248" };
  }
  return {};
}

function detectColor(text) {
  if (/黑色|黑机|black/i.test(text)) {
    return { color: "\u9ed1\u8272" };
  }
  if (/蓝色|blue/i.test(text)) {
    return { color: "\u84dd\u8272" };
  }
  if (/白色|white/i.test(text)) {
    return { color: "\u767d\u8272" };
  }
  if (/粉色|pink/i.test(text)) {
    return { color: "\u7c89\u8272" };
  }
  if (/绿色|green/i.test(text)) {
    return { color: "\u7eff\u8272" };
  }
  return {};
}

function detectBattery(text) {
  const plusMatch = text.match(/电池\D{0,3}(\d{2,3})\s*(?:\+|以上)/i);
  if (plusMatch) {
    return { battery: `${Number(plusMatch[1])}+` };
  }
  const plainMatch = text.match(/电池\D{0,3}(\d{2,3})/i);
  if (plainMatch) {
    const value = Number(plainMatch[1]);
    return { battery: `${value}+` };
  }
  return {};
}

function detectRepair(text) {
  if (/无拆无修|无维修|未拆未修/i.test(text)) {
    return { "repair-history": "none" };
  }
  return {};
}

function detectAccessories(text) {
  if (/全套|箱说全|配件全|原盒原充/i.test(text)) {
    return { accessories: "full" };
  }
  if (/有盒|有线|带配件|配件在/i.test(text)) {
    return { accessories: "included" };
  }
  return {};
}

function detectFaceToFace(text) {
  return /面交|当面验机|同城验机|支持验机/i.test(text)
    ? { "face-to-face": true }
    : {};
}

export function parseWantIntent(input) {
  const query = compactText(input);
  const category = detectCategory(query);
  const keyword = detectKeyword(query);
  const modeInfo = detectMode(query);
  const optionHints = {
    ...detectBudget(query),
    ...detectCapacity(query),
    ...detectVersion(query),
    ...detectColor(query),
    ...detectBattery(query),
    ...detectRepair(query),
    ...detectAccessories(query),
    ...detectFaceToFace(query)
  };

  return {
    query,
    category,
    categoryLabel: category === "phone" ? "\u624b\u673a" : category === "console" ? "\u6e38\u620f\u673a" : "\u672a\u660e\u786e\u54c1\u7c7b",
    keyword,
    keywordLabel: keyword || (category === "phone" ? "\u624b\u673a" : category === "console" ? "Switch" : "\u672a\u660e\u786e\u5173\u952e\u8bcd"),
    mode: modeInfo.mode,
    modeLabel: modeInfo.label,
    modeReason: modeInfo.reason,
    suggestedPreset: detectSuggestedPreset(query),
    optionHints,
    missing: [
      optionHints.budget ? null : "budget",
      keyword ? null : category === "phone" ? "model" : null,
      optionHints.capacity ? null : category === "phone" ? "capacity" : null,
      optionHints.version ? null : category === "phone" ? "version" : null,
      optionHints.battery || optionHints["min-battery"] ? null : category === "phone" ? "battery" : null
    ].filter(Boolean)
  };
}

export function filterWantCategory(items, intent) {
  if (intent.category === "phone") {
    return items.filter((item) => /iphone|apple|手机/i.test(`${item.title} ${item.description}`) || item.normalizedFields?.brand === "Apple");
  }
  if (intent.category === "console") {
    return items.filter((item) => /switch|掌机|游戏机/i.test(`${item.title} ${item.description}`));
  }
  return items;
}

function percentileIndex(length, ratio) {
  if (length <= 1) {
    return 0;
  }
  return Math.max(0, Math.min(length - 1, Math.round((length - 1) * ratio)));
}

export function buildWantBudgetSuggestions(assessments) {
  if (!Array.isArray(assessments) || assessments.length === 0) {
    return [];
  }

  const pool = assessments.filter((item) => item.recommendation !== "\u8c28\u614e\u8d2d\u4e70");
  const prices = (pool.length > 0 ? pool : assessments)
    .map((item) => item.price)
    .filter((value) => typeof value === "number")
    .sort((left, right) => left - right);

  if (prices.length === 0) {
    return [];
  }

  const low = prices[0];
  const median = prices[percentileIndex(prices.length, 0.5)];
  const upper = prices[percentileIndex(prices.length, 0.75)];

  const suggestions = [
    {
      label: "\u6027\u4ef7\u6bd4\u7ebf",
      min: low,
      max: Math.max(low, Math.min(median, low + 300)),
      summary: "\u66f4\u770b\u91cd\u4ef7\u683c\uff0c\u4f46\u4ecd\u4f1a\u6709\u4e00\u90e8\u5206\u9700\u7ee7\u7eed\u89c2\u5bdf\u3002"
    },
    {
      label: "\u4e3b\u6d41\u9884\u7b97",
      min: Math.max(low, median - 150),
      max: median + 150,
      summary: "\u66f4\u9002\u5408\u591a\u6570\u4eba\u7684\u5e73\u8861\u9009\u62e9\u3002"
    },
    {
      label: "\u7701\u5fc3\u9884\u7b97",
      min: Math.max(median, upper - 150),
      max: upper + 150,
      summary: "\u66f4\u5bb9\u6613\u7b5b\u5230\u4fe1\u606f\u5b8c\u6574\u3001\u6210\u8272\u66f4\u7a33\u7684\u5019\u9009\u3002"
    }
  ];

  return suggestions.filter((item, index, list) => index === 0 || `${item.min}-${item.max}` !== `${list[index - 1].min}-${list[index - 1].max}`);
}

export function buildWantSuggestions(intent, budgetSuggestions) {
  const suggestions = [];

  if (intent.missing.includes("budget")) {
    if (budgetSuggestions[0]) {
      suggestions.push(`你还没说预算。可以先按“${budgetSuggestions[0].label} ${budgetSuggestions[0].min}-${budgetSuggestions[0].max}”这一档开始看。`);
    } else {
      suggestions.push("\u4f60\u8fd8\u6ca1\u8bf4\u9884\u7b97\uff0c\u6700\u597d\u5148\u5b9a\u4e00\u4e2a\u5927\u81f4\u4ef7\u683c\u8303\u56f4\u3002");
    }
  }
  if (intent.missing.includes("model")) {
    suggestions.push("\u4f60\u8fd8\u6ca1\u8bf4\u5177\u4f53\u673a\u578b\uff0c\u6bd4\u5982 iPhone 15 / iPhone 15 Pro\uff0c\u8fd9\u4f1a\u76f4\u63a5\u5f71\u54cd\u51c6\u786e\u5ea6\u3002");
  }
  if (intent.missing.includes("capacity")) {
    suggestions.push("\u5bb9\u91cf\u6ca1\u5b9a\uff0c\u53ef\u4ee5\u8865\u4e00\u4e2a 128G \u6216 256G\uff0c\u9019\u5bf9\u4ef7\u683c\u548c\u7ed3\u679c\u5dee\u5f02\u5f88\u5927\u3002");
  }
  if (intent.missing.includes("version")) {
    suggestions.push("\u7248\u672c\u6ca1\u5b9a\uff0c\u5982\u679c\u4f60\u53ea\u60f3\u8981\u56fd\u884c\uff0c\u53ef\u4ee5\u76f4\u63a5\u8bf4\u3002");
  }
  if (intent.missing.includes("battery")) {
    suggestions.push("\u7535\u6c60\u95e8\u69db\u6ca1\u5b9a\uff0c\u81ea\u7528\u901a\u5e38\u53ef\u4ee5\u4ece 90+ \u5f00\u59cb\u3002");
  }

  if (intent.mode === "latest") {
    suggestions.push("\u4f60\u5f53\u524d\u66f4\u50cf\u662f\u60f3\u8e72\u65b0\u4e0a\u67b6\uff0c\u5982\u679c\u62c5\u5fc3\u566a\u97f3\u8fc7\u591a\uff0c\u53ef\u4ee5\u518d\u52a0\u9884\u7b97\u6216\u98ce\u9669\u4e0a\u9650\u3002");
  } else if (intent.mode === "cheap") {
    suggestions.push("\u4f60\u5f53\u524d\u66f4\u50cf\u662f\u5728\u627e\u4fbf\u5b9c\u8d27\uff0c\u5efa\u8bae\u540c\u65f6\u8865\u4e00\u4e2a\u7535\u6c60\u6216\u7ef4\u4fee\u9650\u5236\uff0c\u907f\u514d\u4fbf\u5b9c\u8d27\u5168\u6324\u8fdb\u6765\u3002");
  }

  return suggestions.slice(0, 5);
}

export function buildWantCommandSuggestions(intent, budgetSuggestions) {
  const commands = [];
  const queryLabel = intent.keyword || (intent.category === "phone" ? "\u624b\u673a" : intent.category === "console" ? "Switch" : intent.query);
  const canUseDirectKeyword = Boolean(intent.keyword);

  function pushCommand(label, command) {
    if (!commands.some((item) => item.command === command)) {
      commands.push({ label, command });
    }
  }

  if (budgetSuggestions[0]) {
    pushCommand(
      "\u5148\u6309\u4e3b\u6d41\u9884\u7b97\u770b\u4e00\u7248",
      `npm.cmd run start -- want "${intent.query} \u9884\u7b97 ${budgetSuggestions[Math.min(1, budgetSuggestions.length - 1)].max}"`
    );
  }

  if (intent.mode === "latest") {
    pushCommand(
      "\u76f4\u63a5\u770b\u6700\u65b0\u5019\u9009",
      canUseDirectKeyword
        ? `npm.cmd run start -- latest "${queryLabel}" --preset just-listed`
        : `npm.cmd run start -- want "${intent.query} \u6700\u65b0 \u521a\u53d1\u5e03"`
    );
  } else if (intent.mode === "cheap") {
    pushCommand(
      "\u76f4\u63a5\u770b\u6027\u4ef7\u6bd4\u6392\u5e8f",
      canUseDirectKeyword
        ? `npm.cmd run start -- cheap "${queryLabel}" --preset deal-hunt`
        : `npm.cmd run start -- want "${intent.query} \u6027\u4ef7\u6bd4 \u9ad8\u4e00\u70b9"`
    );
  } else {
    pushCommand(
      "\u76f4\u63a5\u770b\u66f4\u7a33\u59a5\u7684\u5019\u9009",
      canUseDirectKeyword
        ? `npm.cmd run start -- find "${queryLabel}" --preset self-use`
        : `npm.cmd run start -- want "${intent.query} \u81ea\u7528 \u7a33\u59a5\u4e00\u70b9"`
    );
  }

  if (intent.category === "phone" && !intent.optionHints.battery && !intent.optionHints["min-battery"]) {
    pushCommand(
      "\u8865\u4e0a\u7535\u6c60\u95e8\u69db",
      canUseDirectKeyword
        ? `npm.cmd run start -- find "${queryLabel}" --preset self-use --battery 90+`
        : `npm.cmd run start -- want "${intent.query} \u7535\u6c60 90 \u4ee5\u4e0a"`
    );
  }

  return commands.slice(0, 3);
}

export function buildWantFollowUpQuestions(intent, budgetSuggestions) {
  const questions = [];
  const query = intent.query;

  function pushQuestion(question, options) {
    questions.push({
      question,
      options: options.slice(0, 3)
    });
  }

  if (intent.missing.includes("budget") && budgetSuggestions.length > 0) {
    pushQuestion(
      "\u4f60\u7684\u9884\u7b97\u5927\u6982\u5728\u54ea\u4e00\u6863\uff1f",
      budgetSuggestions.map((item) => ({
        label: `${item.label} ${item.min}-${item.max}`,
        command: `npm.cmd run start -- want "${query} \u9884\u7b97 ${item.max}"`
      }))
    );
  }

  if (intent.category === "phone" && !intent.keyword) {
    pushQuestion(
      "\u4f60\u66f4\u60f3\u770b\u54ea\u4e00\u4ee3\uff1f",
      [
        {
          label: "iPhone 15",
          command: `npm.cmd run start -- want "${query} iPhone 15"`
        },
        {
          label: "iPhone 15 Pro",
          command: `npm.cmd run start -- want "${query} iPhone 15 Pro"`
        },
        {
          label: "iPhone 14 Pro",
          command: `npm.cmd run start -- want "${query} iPhone 14 Pro"`
        }
      ]
    );
  }

  if (!intent.suggestedPreset) {
    pushQuestion(
      "\u4f60\u66f4\u504f\u81ea\u7528\u8fd8\u662f\u9001\u4eba\uff1f",
      [
        {
          label: "\u81ea\u7528\u7a33\u59a5",
          command: `npm.cmd run start -- want "${query} \u81ea\u7528 \u7a33\u59a5\u4e00\u70b9"`
        },
        {
          label: "\u9001\u4eba\u76f4\u63a5\u7528",
          command: `npm.cmd run start -- want "${query} \u9001\u4eba"`
        },
        {
          label: "\u6027\u4ef7\u6bd4\u4f18\u5148",
          command: `npm.cmd run start -- want "${query} \u6027\u4ef7\u6bd4 \u9ad8\u4e00\u70b9"`
        }
      ]
    );
  }

  if (intent.mode === "find") {
    pushQuestion(
      "\u4f60\u66f4\u5728\u610f\u4fbf\u5b9c\u3001\u7701\u5fc3\uff0c\u8fd8\u662f\u6700\u65b0\u4e0a\u67b6\uff1f",
      [
        {
          label: "\u4fbf\u5b9c\u4e00\u70b9",
          command: `npm.cmd run start -- want "${query} \u4fbf\u5b9c \u4e00\u70b9"`
        },
        {
          label: "\u7701\u5fc3\u4e00\u70b9",
          command: `npm.cmd run start -- want "${query} \u7a33\u59a5 \u4e00\u70b9"`
        },
        {
          label: "\u6700\u65b0\u4e0a\u67b6",
          command: `npm.cmd run start -- want "${query} \u6700\u65b0 \u521a\u53d1\u5e03"`
        }
      ]
    );
  }

  if (intent.category === "phone" && intent.missing.includes("capacity")) {
    pushQuestion(
      "\u5bb9\u91cf\u60f3\u770b 128G \u8fd8\u662f 256G\uff1f",
      [
        {
          label: "128G",
          command: `npm.cmd run start -- want "${query} 128G"`
        },
        {
          label: "256G",
          command: `npm.cmd run start -- want "${query} 256G"`
        }
      ]
    );
  }

  if (intent.category === "phone" && intent.missing.includes("battery")) {
    pushQuestion(
      "\u7535\u6c60\u4f60\u60f3\u5361\u5f97\u591a\u4e25\uff1f",
      [
        {
          label: "90+",
          command: `npm.cmd run start -- want "${query} \u7535\u6c60 90 \u4ee5\u4e0a"`
        },
        {
          label: "93+",
          command: `npm.cmd run start -- want "${query} \u7535\u6c60 93 \u4ee5\u4e0a"`
        },
        {
          label: "\u5148\u4e0d\u9650\u5236",
          command: `npm.cmd run start -- want "${query}"`
        }
      ]
    );
  }

  return questions.slice(0, 5);
}

export function listWantScenarioSeeds(intent) {
  const base = intent.mode === "latest"
    ? [
        { presetKey: "fresh-watch", mode: "latest", label: "\u65b0\u4e0a\u67b6\u8def\u7ebf" },
        { presetKey: "safe-buy", mode: "find", label: "\u81ea\u7528\u7a33\u59a5\u8def\u7ebf" },
        { presetKey: "good-value", mode: "cheap", label: "\u6027\u4ef7\u6bd4\u8def\u7ebf" }
      ]
    : intent.mode === "cheap"
      ? [
          { presetKey: "good-value", mode: "cheap", label: "\u6027\u4ef7\u6bd4\u8def\u7ebf" },
          { presetKey: "safe-buy", mode: "find", label: "\u81ea\u7528\u7a33\u59a5\u8def\u7ebf" },
          { presetKey: "fresh-watch", mode: "latest", label: "\u65b0\u4e0a\u67b6\u8def\u7ebf" }
        ]
      : [
          { presetKey: "safe-buy", mode: "find", label: "\u81ea\u7528\u7a33\u59a5\u8def\u7ebf" },
          { presetKey: "good-value", mode: "cheap", label: "\u6027\u4ef7\u6bd4\u8def\u7ebf" },
          { presetKey: "fresh-watch", mode: "latest", label: "\u65b0\u4e0a\u67b6\u8def\u7ebf" }
        ];

  if (intent.suggestedPreset === "gift-ready") {
    return [
      { presetKey: "gift-ready", mode: "find", label: "\u9001\u4eba\u76f4\u63a5\u7528" },
      ...base
    ].slice(0, 3);
  }

  return base.slice(0, 3);
}

export function buildWantScenarioCommand(seed, intent) {
  const canUseDirectKeyword = Boolean(intent.keyword);
  const queryLabel = intent.keyword || (intent.category === "phone" ? "\u624b\u673a" : intent.query);

  if (seed.presetKey === "safe-buy") {
    return canUseDirectKeyword
      ? `npm.cmd run start -- find "${queryLabel}" --preset self-use`
      : `npm.cmd run start -- want "${intent.query} \u81ea\u7528 \u7a33\u59a5\u4e00\u70b9"`;
  }
  if (seed.presetKey === "good-value") {
    return canUseDirectKeyword
      ? `npm.cmd run start -- cheap "${queryLabel}" --preset deal-hunt`
      : `npm.cmd run start -- want "${intent.query} \u6027\u4ef7\u6bd4 \u9ad8\u4e00\u70b9"`;
  }
  if (seed.presetKey === "fresh-watch") {
    return canUseDirectKeyword
      ? `npm.cmd run start -- latest "${queryLabel}" --preset just-listed`
      : `npm.cmd run start -- want "${intent.query} \u6700\u65b0 \u521a\u53d1\u5e03"`;
  }
  if (seed.presetKey === "gift-ready") {
    return canUseDirectKeyword
      ? `npm.cmd run start -- find "${queryLabel}" --preset gift-ready`
      : `npm.cmd run start -- want "${intent.query} \u9001\u4eba"`;
  }
  return `npm.cmd run start -- want "${intent.query}"`;
}
