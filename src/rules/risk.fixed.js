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
    flags.push(createRisk("RISK_PRICE_TOO_LOW", "critical", "价格极低", "当前价格显著低于可比样本区间。", "优先核对机器来源、维修史和关键功能。"));
  }
  if (item.descriptionLength < 20) {
    flags.push(createRisk("RISK_DESCRIPTION_TOO_SHORT", "high", "描述过短", "描述无法覆盖关键购买信息。", "联系前至少确认电池、维修和屏幕情况。"));
  }
  if (item.imageCount < 3) {
    flags.push(createRisk("RISK_TOO_FEW_IMAGES", "high", "图片过少", "当前商品图片数量不足，难以判断真实成色。", "要求补更多屏幕、边框、后盖细节图。"));
  }
  if (fields.batteryHealth === "unknown") {
    flags.push(createRisk("RISK_BATTERY_UNKNOWN", "high", "电池健康未披露", "标题和描述中没有明确电池健康信息。", "联系前先确认电池健康和是否换过电池。"));
  }
  if (fields.repairHistory === "unknown") {
    flags.push(createRisk("RISK_REPAIR_UNKNOWN", "high", "维修史未披露", "无法确认是否拆修、换屏或换电池。", "追问是否拆修过，以及是否换过屏幕或电池。"));
  }
  if (fields.screenCondition === "unknown") {
    flags.push(createRisk("RISK_SCREEN_CONDITION_UNKNOWN", "high", "屏幕状态未披露", "描述中未说明划痕、亮点、压痕等屏幕信息。", "要求提供亮屏图和屏幕细节图。"));
  }
  if (fields.version === "unknown") {
    flags.push(createRisk("RISK_VERSION_UNKNOWN", "medium", "版本信息未披露", "未说明国行或其他版本。", "确认版本和是否有限制。"));
  }
  if (fields.accessories === "unknown") {
    flags.push(createRisk("RISK_ACCESSORY_UNKNOWN", "medium", "配件情况未披露", "未说明盒子、线材或配件是否齐全。", "确认原盒、线材和其他附件是否在。"));
  }
  if (!fields.faceToFaceCheck) {
    flags.push(createRisk("RISK_NO_FACE_TO_FACE_CHECK", "high", "未说明支持当面验机", "无法确认是否能现场核验设备状态。", "优先选择支持当面验机的候选。"));
  }
  if (fields.repairHistory === "repaired") {
    flags.push(createRisk("RISK_REPAIRED", "medium", "存在维修记录", "该设备披露过维修或换件信息。", "确认维修部位、是否官方维修以及是否影响功能。"));
  }

  return flags;
}
