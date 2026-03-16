const BATTERY_RE = /(?:\u7535\u6c60|battery)\D{0,4}(\d{2,3})/i;
const NONE_REPAIR_RE = /\u65e0\u62c6\u65e0\u4fee|\u65e0\u7ef4\u4fee|\u672a\u62c6\u672a\u4fee|\u65e0\u62c6\u4fee|\u65e0\u62c6\u65e0\u6362/i;
const REPAIRED_RE = /\u6362\u8fc7|\u7ef4\u4fee|\u62c6\u4fee|\u6362\u5c4f|\u6362\u7535\u6c60|\u4fee\u8fc7/i;
const FACE_TO_FACE_RE = /\u9a8c\u673a|\u9762\u4ea4|\u5f53\u9762|\u540c\u57ce/i;

function findCapacity(text) {
  const match = text.match(/(128G|256G|512G|1TB)/i);
  return match ? match[1].toUpperCase() : "unknown";
}

function findBattery(text) {
  const match = text.match(BATTERY_RE);
  return match ? Number(match[1]) : "unknown";
}

function detectRepair(text) {
  if (NONE_REPAIR_RE.test(text)) {
    return "none";
  }

  if (REPAIRED_RE.test(text)) {
    return "repaired";
  }

  return "unknown";
}

function detectVersion(text) {
  if (/\u56fd\u884c/i.test(text)) {
    return "\u56fd\u884c";
  }
  if (/\u7f8e\u7248/i.test(text)) {
    return "\u7f8e\u7248";
  }
  if (/\u6e2f\u7248/i.test(text)) {
    return "\u6e2f\u7248";
  }

  return "unknown";
}

function detectColor(text) {
  if (/\u9ed1\u8272/i.test(text)) {
    return "\u9ed1\u8272";
  }
  if (/\u84dd\u8272/i.test(text)) {
    return "\u84dd\u8272";
  }
  if (/\u7c89\u8272/i.test(text)) {
    return "\u7c89\u8272";
  }
  if (/\u7eff\u8272/i.test(text)) {
    return "\u7eff\u8272";
  }
  if (/\u767d\u8272/i.test(text)) {
    return "\u767d\u8272";
  }

  return "unknown";
}

function detectAccessories(text) {
  if (/\u7bb1\u8bf4\u5168|\u5168\u5957|\u914d\u4ef6\u9f50|\u914d\u4ef6\u5168|\u539f\u76d2|\u76d2\u5b50\u5728|full|box|cable/i.test(text)) {
    return "included";
  }

  return "unknown";
}

function detectFaceToFace(text) {
  return FACE_TO_FACE_RE.test(text);
}

export function normalizePhoneItem(rawItem) {
  const text = `${rawItem.title} ${rawItem.description}`;
  const normalizedFields = {
    brand: rawItem.normalizedFields?.brand ?? (/iphone|\u82f9\u679c/i.test(text) ? "Apple" : "unknown"),
    model: rawItem.normalizedFields?.model ?? (/iphone 15 pro/i.test(text) ? "iPhone 15 Pro" : /iphone 15/i.test(text) ? "iPhone 15" : "unknown"),
    capacity: rawItem.normalizedFields?.capacity ?? findCapacity(text),
    color: rawItem.normalizedFields?.color ?? detectColor(text),
    version: rawItem.normalizedFields?.version ?? detectVersion(text),
    batteryHealth: rawItem.normalizedFields?.batteryHealth ?? findBattery(text),
    repairHistory: rawItem.normalizedFields?.repairHistory ?? detectRepair(text),
    screenCondition: rawItem.normalizedFields?.screenCondition ?? "unknown",
    accessories: rawItem.normalizedFields?.accessories ?? detectAccessories(text),
    faceToFaceCheck: rawItem.normalizedFields?.faceToFaceCheck ?? detectFaceToFace(text)
  };

  return {
    ...rawItem,
    imageCount: rawItem.imageCount ?? 0,
    descriptionLength: rawItem.description?.length ?? 0,
    normalizedFields
  };
}

export function normalizePhoneItems(items) {
  return items.map(normalizePhoneItem);
}
