import { createManualImportAdapter } from "./manual-import-adapter.js";
import { createRealAdapter } from "./real-adapter.js";
import { getAllItems as getSampleItems, getItemByRef as getSampleItemByRef, searchItems as searchSampleItems } from "./sample-adapter.js";

function createSampleAdapterFacade() {
  return {
    sourceLabel: "sample",
    getAllItems: getSampleItems,
    searchItems: searchSampleItems,
    getItemByRef: getSampleItemByRef,
    check() {
      return {
        mode: "sample",
        ready: true,
        itemCount: getSampleItems().length,
        message: "Sample catalog ready"
      };
    }
  };
}

export function getActiveAdapter(config) {
  const mode = config?.source?.mode ?? "sample";
  if (mode === "manual") {
    return createManualImportAdapter(config.source.file);
  }
  if (mode === "real") {
    return createRealAdapter(config);
  }

  return createSampleAdapterFacade();
}
