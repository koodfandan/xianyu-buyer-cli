function createRisk(code, level, title, reason, action) {
  return { code, level, title, reason, action };
}

export function buildMissingFields(item) {
  const missing = [];
  const fields = item.normalizedFields;

  if (fields.batteryHealth === "unknown") {
    missing.push("batteryHealth");
  }
  if (fields.repairHistory === "unknown") {
    missing.push("repairHistory");
  }
  if (fields.screenCondition === "unknown") {
    missing.push("screenCondition");
  }
  if (fields.version === "unknown") {
    missing.push("version");
  }
  if (fields.accessories === "unknown") {
    missing.push("accessories");
  }

  return missing;
}

export function detectRiskFlags(item, baseline) {
  const flags = [];
  const fields = item.normalizedFields;

  if (baseline.sampleSize > 0 && item.price < baseline.extremeLower) {
    flags.push(createRisk("RISK_PRICE_TOO_LOW", "critical", "\u4ef7\u683c\u6781\u4f4e", "\u5f53\u524d\u4ef7\u683c\u663e\u8457\u4f4e\u4e8e\u53ef\u6bd4\u6837\u672c\u533a\u95f4\u3002", "\u4f18\u5148\u6838\u5bf9\u673a\u5668\u6765\u6e90\u3001\u7ef4\u4fee\u53f2\u548c\u5173\u952e\u529f\u80fd\u3002"));
  }
  if (item.descriptionLength < 20) {
    flags.push(createRisk("RISK_DESCRIPTION_TOO_SHORT", "high", "\u63cf\u8ff0\u8fc7\u77ed", "\u63cf\u8ff0\u65e0\u6cd5\u8986\u76d6\u5173\u952e\u8d2d\u4e70\u4fe1\u606f\u3002", "\u8054\u7cfb\u524d\u81f3\u5c11\u786e\u8ba4\u7535\u6c60\u3001\u7ef4\u4fee\u548c\u5c4f\u5e55\u60c5\u51b5\u3002"));
  }
  if (item.imageCount < 3) {
    flags.push(createRisk("RISK_TOO_FEW_IMAGES", "high", "\u56fe\u7247\u8fc7\u5c11", "\u5f53\u524d\u5546\u54c1\u56fe\u7247\u6570\u91cf\u4e0d\u8db3\uff0c\u96be\u4ee5\u5224\u65ad\u771f\u5b9e\u6210\u8272\u3002", "\u8981\u6c42\u8865\u66f4\u591a\u5c4f\u5e55\u3001\u8fb9\u6846\u3001\u540e\u76d6\u7ec6\u8282\u56fe\u3002"));
  }
  if (fields.batteryHealth === "unknown") {
    flags.push(createRisk("RISK_BATTERY_UNKNOWN", "high", "\u7535\u6c60\u5065\u5eb7\u672a\u62ab\u9732", "\u6807\u9898\u548c\u63cf\u8ff0\u4e2d\u6ca1\u6709\u660e\u786e\u7535\u6c60\u5065\u5eb7\u4fe1\u606f\u3002", "\u8054\u7cfb\u524d\u5148\u786e\u8ba4\u7535\u6c60\u5065\u5eb7\u548c\u662f\u5426\u6362\u8fc7\u7535\u6c60\u3002"));
  }
  if (fields.repairHistory === "unknown") {
    flags.push(createRisk("RISK_REPAIR_UNKNOWN", "high", "\u7ef4\u4fee\u53f2\u672a\u62ab\u9732", "\u65e0\u6cd5\u786e\u8ba4\u662f\u5426\u62c6\u4fee\u3001\u6362\u5c4f\u6216\u6362\u7535\u6c60\u3002", "\u8ffd\u95ee\u662f\u5426\u62c6\u4fee\u8fc7\uff0c\u4ee5\u53ca\u662f\u5426\u6362\u8fc7\u5c4f\u5e55\u6216\u7535\u6c60\u3002"));
  }
  if (fields.screenCondition === "unknown") {
    flags.push(createRisk("RISK_SCREEN_CONDITION_UNKNOWN", "high", "\u5c4f\u5e55\u72b6\u6001\u672a\u62ab\u9732", "\u63cf\u8ff0\u4e2d\u672a\u8bf4\u660e\u5212\u75d5\u3001\u4eae\u70b9\u3001\u538b\u75d5\u7b49\u5c4f\u5e55\u4fe1\u606f\u3002", "\u8981\u6c42\u63d0\u4f9b\u4eae\u5c4f\u56fe\u548c\u5c4f\u5e55\u7ec6\u8282\u56fe\u3002"));
  }
  if (fields.version === "unknown") {
    flags.push(createRisk("RISK_VERSION_UNKNOWN", "medium", "\u7248\u672c\u4fe1\u606f\u672a\u62ab\u9732", "\u672a\u8bf4\u660e\u56fd\u884c\u6216\u5176\u4ed6\u7248\u672c\u3002", "\u786e\u8ba4\u7248\u672c\u548c\u662f\u5426\u6709\u9650\u5236\u3002"));
  }
  if (fields.accessories === "unknown") {
    flags.push(createRisk("RISK_ACCESSORY_UNKNOWN", "medium", "\u914d\u4ef6\u60c5\u51b5\u672a\u62ab\u9732", "\u672a\u8bf4\u660e\u76d2\u5b50\u3001\u7ebf\u6750\u6216\u914d\u4ef6\u662f\u5426\u9f50\u5168\u3002", "\u786e\u8ba4\u539f\u76d2\u3001\u7ebf\u6750\u548c\u5176\u4ed6\u9644\u4ef6\u662f\u5426\u5728\u3002"));
  }
  if (!fields.faceToFaceCheck) {
    flags.push(createRisk("RISK_NO_FACE_TO_FACE_CHECK", "high", "\u672a\u8bf4\u660e\u652f\u6301\u5f53\u9762\u9a8c\u673a", "\u65e0\u6cd5\u786e\u8ba4\u662f\u5426\u80fd\u73b0\u573a\u6838\u9a8c\u8bbe\u5907\u72b6\u6001\u3002", "\u4f18\u5148\u9009\u62e9\u652f\u6301\u5f53\u9762\u9a8c\u673a\u7684\u5019\u9009\u3002"));
  }
  if (fields.repairHistory === "repaired") {
    flags.push(createRisk("RISK_REPAIRED", "medium", "\u5b58\u5728\u7ef4\u4fee\u8bb0\u5f55", "\u8be5\u8bbe\u5907\u62ab\u9732\u8fc7\u7ef4\u4fee\u6216\u6362\u4ef6\u4fe1\u606f\u3002", "\u786e\u8ba4\u7ef4\u4fee\u90e8\u4f4d\u3001\u662f\u5426\u5b98\u65b9\u7ef4\u4fee\u4ee5\u53ca\u662f\u5426\u5f71\u54cd\u529f\u80fd\u3002"));
  }

  return flags;
}
