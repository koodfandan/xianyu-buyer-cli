import { createJsonCatalogAdapter } from "./json-catalog-adapter.js";

export function createManualImportAdapter(filePath) {
  const adapter = createJsonCatalogAdapter(filePath, "manual");
  return {
    ...adapter,
    check() {
      try {
        const items = adapter.getAllItems();
        return {
          mode: "manual",
          ready: true,
          filePath,
          itemCount: items.length,
          message: `Manual catalog ready: ${items.length} items`
        };
      } catch (error) {
        return {
          mode: "manual",
          ready: false,
          filePath,
          message: error.message
        };
      }
    }
  };
}
