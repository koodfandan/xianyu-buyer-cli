import { AppError } from "../lib/errors.js";
import { loadItemFixture, loadSearchFixture } from "./real/fixture-loader.js";
import { fetchTextDetailed } from "./real/http-client.js";
import {
  parseItemPayloadDetailed,
  parseSearchPayloadDetailed,
  summarizeRealSource
} from "./real/parsers.js";
import { loadRealSourceState, saveRawSnapshot, saveRealSourceState } from "./real/snapshot-store.js";

function normalizeRef(ref) {
  if (/^https?:\/\//.test(ref)) {
    const parts = ref.split("/").filter(Boolean);
    return parts[parts.length - 1];
  }

  return ref;
}

function buildSearchUrl(keyword, config) {
  const base = config.searchEndpoint;
  if (!base) {
    throw new AppError("E_SOURCE_REAL_ENDPOINT_MISSING", "source.real.searchEndpoint is not configured.", {
      exitCode: 1,
      hint: "Set `source.real.searchEndpoint` or enable `source.real.useFixtures`."
    });
  }

  const url = new URL(base);
  url.searchParams.set("q", keyword);
  return url.toString();
}

function buildItemUrl(ref, config) {
  if (!config.itemEndpointTemplate) {
    throw new AppError("E_SOURCE_REAL_ENDPOINT_MISSING", "source.real.itemEndpointTemplate is not configured.", {
      exitCode: 1,
      hint: "Set `source.real.itemEndpointTemplate` or enable `source.real.useFixtures`."
    });
  }

  return config.itemEndpointTemplate.replace("{itemId}", encodeURIComponent(normalizeRef(ref)));
}

export function createRealAdapter(config) {
  const realConfig = config?.source?.real ?? {};
  const stateConfig = {
    snapshotDir: realConfig.snapshotDir,
    statePath: realConfig.statePath
  };

  async function fetchSearchPayload(keyword) {
    if (realConfig.useFixtures) {
      return {
        url: "",
        status: 200,
        text: loadSearchFixture(keyword, realConfig.fixtureDir)
      };
    }

    const url = buildSearchUrl(keyword, realConfig);
    return fetchTextDetailed(url, realConfig);
  }

  async function fetchItemPayload(ref) {
    if (realConfig.useFixtures) {
      return {
        url: "",
        status: 200,
        text: loadItemFixture(ref, realConfig.fixtureDir)
      };
    }

    const url = buildItemUrl(ref, realConfig);
    return fetchTextDetailed(url, realConfig);
  }

  function markSuccess(mode, snapshotPath, meta = {}) {
    saveRealSourceState({
      verified: true,
      lastVerifiedAt: new Date().toISOString(),
      lastFetchAt: new Date().toISOString(),
      lastFetchUrl: meta.fetchUrl ?? "",
      lastHttpStatus: meta.httpStatus ?? null,
      lastErrorAt: null,
      lastErrorMessage: "",
      lastSnapshotPath: snapshotPath ?? "",
      lastMode: mode,
      lastParseMethod: meta.parseMethod ?? "",
      lastParsedCount: meta.parsedCount ?? 0
    }, stateConfig);
  }

  function markFailure(message) {
    saveRealSourceState({
      verified: false,
      lastErrorAt: new Date().toISOString(),
      lastErrorMessage: message,
      lastMode: "live"
    }, stateConfig);
  }

  return {
    sourceLabel: "real",
    async searchItemsAsync(input) {
      try {
        const response = await fetchSearchPayload(input.keyword);
        const parseResult = parseSearchPayloadDetailed(response.text, realConfig.useFixtures ? "real-fixture" : "real");
        const snapshotPath = !realConfig.useFixtures && realConfig.captureRaw !== false
          ? saveRawSnapshot("search", input.keyword, response.text, {
            mode: "live",
            fetchUrl: response.url,
            httpStatus: response.status,
            parseMethod: parseResult.method,
            parsedCount: parseResult.items.length
          }, stateConfig)
          : "";
        const items = parseResult.items;
        if (!realConfig.useFixtures) {
          markSuccess("live-search", snapshotPath, {
            fetchUrl: response.url,
            httpStatus: response.status,
            parseMethod: parseResult.method,
            parsedCount: items.length
          });
        }
        return items
          .filter((item) => {
            if (typeof input.minPrice === "number" && item.price < input.minPrice) {
              return false;
            }
            if (typeof input.maxPrice === "number" && item.price > input.maxPrice) {
              return false;
            }
            return true;
          })
          .slice(0, input.limit ?? 20);
      } catch (error) {
        if (!realConfig.useFixtures) {
          markFailure(error.message);
        }
        throw error;
      }
    },
    async getItemByRefAsync(ref) {
      try {
        const response = await fetchItemPayload(ref);
        const parseResult = parseItemPayloadDetailed(response.text, normalizeRef(ref), realConfig.useFixtures ? "real-fixture" : "real");
        const snapshotPath = !realConfig.useFixtures && realConfig.captureRaw !== false
          ? saveRawSnapshot("item", normalizeRef(ref), response.text, {
            mode: "live",
            fetchUrl: response.url,
            httpStatus: response.status,
            parseMethod: parseResult.method,
            parsedCount: parseResult.item ? 1 : 0
          }, stateConfig)
          : "";
        const item = parseResult.item;
        if (!realConfig.useFixtures) {
          markSuccess("live-item", snapshotPath, {
            fetchUrl: response.url,
            httpStatus: response.status,
            parseMethod: parseResult.method,
            parsedCount: item ? 1 : 0
          });
        }
        return item;
      } catch (error) {
        if (!realConfig.useFixtures) {
          markFailure(error.message);
        }
        throw error;
      }
    },
    getAllItems() {
      throw new AppError("E_SOURCE_REAL_LIST_UNSUPPORTED", "Real adapter cannot enumerate the whole catalog directly.", {
        exitCode: 1,
        hint: "Use search in real mode, or switch to sample/manual for offline analysis."
      });
    },
    searchItems() {
      throw new AppError("E_SOURCE_REAL_ASYNC_ONLY", "Real adapter requires async access. Use the async adapter methods.", {
        exitCode: 1
      });
    },
    getItemByRef() {
      throw new AppError("E_SOURCE_REAL_ASYNC_ONLY", "Real adapter requires async access. Use the async adapter methods.", {
        exitCode: 1
      });
    },
    check() {
      const summary = summarizeRealSource(realConfig);
      const state = loadRealSourceState(stateConfig);
      if (realConfig.useFixtures) {
        return {
          mode: "real",
          state: "fixture",
          ready: true,
          message: "Real adapter is running in offline fixture mode. Results are not live Xianyu data.",
          verified: false,
          ...summary
        };
      }

      const configured = Boolean(realConfig.searchEndpoint && realConfig.itemEndpointTemplate);
      const verified = configured && Boolean(state.verified && state.lastVerifiedAt);
      return {
        mode: "real",
        state: !configured ? "missing_config" : verified ? "verified" : "configured",
        ready: verified,
        verified,
        message: !configured
          ? "Real adapter requires searchEndpoint and itemEndpointTemplate."
          : verified
            ? "Real adapter has fetched and parsed a live payload successfully."
            : "Real adapter endpoints are configured, but live fetching is not verified until a payload is fetched and parsed successfully.",
        lastVerifiedAt: state.lastVerifiedAt,
        lastFetchUrl: state.lastFetchUrl,
        lastHttpStatus: state.lastHttpStatus,
        lastErrorAt: state.lastErrorAt,
        lastErrorMessage: state.lastErrorMessage,
        lastSnapshotPath: state.lastSnapshotPath,
        lastParseMethod: state.lastParseMethod,
        lastParsedCount: state.lastParsedCount,
        snapshotDir: stateConfig.snapshotDir,
        statePath: stateConfig.statePath,
        hasSnapshotHistory: Boolean(state.lastSnapshotPath),
        ...summary,
        hints: configured
          ? (verified
            ? ["Keep snapshot history for parser regression tests.", "Re-run source check after endpoint changes."]
            : ["Run a single search and inspect the parsed payload.", "Keep fixture snapshots for parser regression tests."])
          : ["Set source.real.searchEndpoint", "Set source.real.itemEndpointTemplate", "Optionally set cookie and userAgent"]
      };
    }
  };
}
