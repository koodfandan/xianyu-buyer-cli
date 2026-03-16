import { createJsonCatalogAdapter } from "./json-catalog-adapter.js";
import { getProjectPaths } from "../lib/runtime.js";

const { sampleItemsPath: samplePath } = getProjectPaths();
const sampleAdapter = createJsonCatalogAdapter(samplePath, "sample");

export function getAllItems() {
  return sampleAdapter.getAllItems();
}

export function searchItems(input) {
  return sampleAdapter.searchItems(input);
}

export function getItemByRef(ref) {
  return sampleAdapter.getItemByRef(ref);
}
