import fs from "node:fs";
import { AppError } from "../lib/errors.js";

function loadItems(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new AppError("E_SOURCE_FILE_NOT_FOUND", `Source file not found: ${filePath}`, {
      exitCode: 1,
      hint: "Use `xianyu config set source.file <path>` to point to a valid JSON catalog."
    });
  }

  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function normalizeRef(ref) {
  if (/^https?:\/\//.test(ref)) {
    const parts = ref.split("/").filter(Boolean);
    return parts[parts.length - 1];
  }

  return ref;
}

function keywordMatches(item, keyword) {
  const haystack = `${item.title} ${item.description}`.toLowerCase();
  return keyword
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => haystack.includes(part));
}

function applySort(items, sort) {
  const next = [...items];
  switch (sort) {
    case "latest":
      next.sort((left, right) => new Date(right.publishTime) - new Date(left.publishTime));
      break;
    case "price-asc":
      next.sort((left, right) => left.price - right.price);
      break;
    case "price-desc":
      next.sort((left, right) => right.price - left.price);
      break;
    default:
      next.sort((left, right) => new Date(right.publishTime) - new Date(left.publishTime));
      break;
  }

  return next;
}

export function createJsonCatalogAdapter(filePath, sourceLabel = "json") {
  return {
    sourceLabel,
    getAllItems() {
      return loadItems(filePath);
    },
    searchItems(input) {
      const items = loadItems(filePath);
      const filtered = items.filter((item) => {
        if (!keywordMatches(item, input.keyword)) {
          return false;
        }

        if (typeof input.minPrice === "number" && item.price < input.minPrice) {
          return false;
        }

        if (typeof input.maxPrice === "number" && item.price > input.maxPrice) {
          return false;
        }

        return true;
      });

      return applySort(filtered, input.sort).slice(0, input.limit ?? 20);
    },
    getItemByRef(ref) {
      const itemId = normalizeRef(ref);
      const item = loadItems(filePath).find((candidate) => candidate.itemId === itemId);

      if (!item) {
        throw new AppError("E_ITEM_NOT_FOUND", `Item not found: ${ref}`, {
          exitCode: 1,
          hint: `Inspect source catalog: ${filePath}`
        });
      }

      return item;
    }
  };
}
