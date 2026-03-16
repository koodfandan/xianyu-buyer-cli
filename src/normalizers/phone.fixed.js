const BATTERY_RE = /(?:电池|battery)\D{0,4}(\d{2,3})/i;
const NONE_REPAIR_RE = /无拆无修|无维修|未拆未修|无拆修|无拆无换/i;
const REPAIRED_RE = /换过|维修|拆修|换屏|换电池|修过/i;
const FACE_TO_FACE_RE = /验机|面交|当面|同城/i;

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
  if (/国行/i.test(text)) {
    return "国行";
  }
  if (/美版/i.test(text)) {
    return "美版";
  }
  if (/港版/i.test(text)) {
    return "港版";
  }

  return "unknown";
}

function detectColor(text) {
  if (/黑色/i.test(text)) {
    return "黑色";
  }
  if (/蓝色/i.test(text)) {
    return "蓝色";
  }
  if (/粉色/i.test(text)) {
    return "粉色";
  }
  if (/绿色/i.test(text)) {
    return "绿色";
  }
  if (/白色/i.test(text)) {
    return "白色";
  }

  return "unknown";
}

function detectAccessories(text) {
  if (/箱说全|全套|配件齐|配件全|原盒|盒子在|full|box|cable/i.test(text)) {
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
    brand: rawItem.normalizedFields?.brand ?? (/iphone|苹果/i.test(text) ? "Apple" : "unknown"),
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
