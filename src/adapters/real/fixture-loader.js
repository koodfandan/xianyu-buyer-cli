import fs from "node:fs";
import path from "node:path";
import { AppError } from "../../lib/errors.js";

function safeName(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
}

export function loadSearchFixture(keyword, fixtureDir) {
  const fileName = `search-${safeName(keyword)}.json`;
  const filePath = path.join(fixtureDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new AppError("E_SOURCE_REAL_FIXTURE_MISSING", `Search fixture not found: ${filePath}`, {
      exitCode: 1,
      hint: "Add a search fixture under data/real-fixtures or disable source.real.useFixtures."
    });
  }

  return fs.readFileSync(filePath, "utf8");
}

export function loadItemFixture(ref, fixtureDir) {
  const fileName = `item-${safeName(ref)}.json`;
  const filePath = path.join(fixtureDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new AppError("E_SOURCE_REAL_FIXTURE_MISSING", `Item fixture not found: ${filePath}`, {
      exitCode: 1,
      hint: "Add an item fixture under data/real-fixtures or disable source.real.useFixtures."
    });
  }

  return fs.readFileSync(filePath, "utf8");
}
