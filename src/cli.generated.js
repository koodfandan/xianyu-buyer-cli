#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { parseArgv } from "./lib/args.js";
import { AppError, toAppError } from "./lib/errors.js";
import { ensureRuntime, getRuntimePaths, loadConfig, saveConfig } from "./lib/runtime.js";
import {
  addShortlistItem,
  addWatchTask,
  getLatestWatchRun,
  getStatusSummary,
  getWatchTask,
  initDb,
  listShortlist,
  listWatchTasks,
  removeShortlistItem,
  removeWatchTask,
  saveWatchRun,
  updateShortlistNote
} from "./db.js";
import { getActiveAdapter } from "./adapters/index.js";
import { normalizePhoneItem, normalizePhoneItems } from "./normalizers/phone.js";
import { assessItem, rankAssessment } from "./services/assessment.js";
import { compareAssessments } from "./services/compare.js";
import { buildPriceBaseline } from "./rules/pricing.js";
import {
  renderAssess,
  renderCompare,
  renderItem,
  renderPick,
  renderReportPrice,
  renderSearch,
  renderShortlist,
  renderStatus,
  renderWatchDiff,
  renderWatchList,
  renderWatchRun
} from "./renderers/text.js";

function print(result, options = {}) {
  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(result);
}

function requireValue(value, code, message) {
  if (value === undefined || value === null || value === "") {
    throw new AppError(code, message, { exitCode: 2 });
  }

  return value;
}

function usesAsyncAdapter(adapter) {
  return typeof adapter.searchItemsAsync === "function";
}

async function adapterSearch(adapter, input) {
  return usesAsyncAdapter(adapter) ? adapter.searchItemsAsync(input) : adapter.searchItems(input);
}

async function adapterGetItem(adapter, ref) {
  return typeof adapter.getItemByRefAsync === "function" ? adapter.getItemByRefAsync(ref) : adapter.getItemByRef(ref);
}

async function resolveUniverse(adapter, seedItem, fallbackItems = []) {
  if (adapter.sourceLabel !== "real") {
    return normalizePhoneItems(adapter.getAllItems());
  }

  if (fallbackItems.length > 0) {
    return normalizePhoneItems(fallbackItems);
  }

  const keyword = [seedItem.normalizedFields.model, seedItem.normalizedFields.capacity]
    .filter((value) => value && value !== "unknown")
    .join(" ") || seedItem.title;

  try {
    const items = await adapterSearch(adapter, {
      keyword,
      limit: 30,
      sort: "price-asc"
    });
    return normalizePhoneItems(items.length > 0 ? items : [seedItem]);
  } catch {
    return [seedItem];
  }
}

async function buildAssessments(adapter, items, explicitUniverse) {
  if (items.length === 0) {
    return [];
  }

  const universe = explicitUniverse ?? await resolveUniverse(adapter, items[0], items);
  return items.map((item) => assessItem(item, universe));
}

function exportFile(fileName, content, format, outPath) {
  const config = loadConfig();
  const baseDir = outPath ? path.dirname(path.resolve(outPath)) : config.export.dir;
  fs.mkdirSync(baseDir, { recursive: true });
  const finalPath = outPath ?? path.join(baseDir, `${fileName}.${format}`);
  fs.writeFileSync(finalPath, content);
  return finalPath;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id)) {
    throw new AppError("E_WATCH_INVALID_ID", `Invalid watch id: ${value}`, { exitCode: 2 });
  }
  return id;
}

async function buildWatchDiffAsync(adapter, previousSnapshot, currentSnapshot, universe) {
  const previousMap = new Map(previousSnapshot.map((item) => [item.itemId, item]));
  const currentMap = new Map(currentSnapshot.map((item) => [item.itemId, item]));
  const newItems = currentSnapshot.filter((item) => !previousMap.has(item.itemId));
  const removedItems = previousSnapshot.filter((item) => !currentMap.has(item.itemId));
  const priceDrops = currentSnapshot.filter((item) => {
    const previous = previousMap.get(item.itemId);
    return previous && item.price < previous.price;
  });
  const fullItems = currentSnapshot.map((item) => {
    const full = universe.find((candidate) => candidate.itemId === item.itemId);
    return normalizePhoneItem(full ?? item);
  });
  const highlightItems = (await buildAssessments(adapter, fullItems, normalizePhoneItems(fullItems)))
    .filter((assessment) => rankAssessment(assessment) >= 300)
    .map((assessment) => assessment.itemId);

  return { newItems, removedItems, priceDrops, highlightItems };
}

async function main() {
  const argv = process.argv.slice(2);
  const { positionals, options } = parseArgv(argv);
  const [command, subcommand, ...rest] = positionals;
  const config = loadConfig();
  const adapter = getActiveAdapter(config);

  if (!command || options.help) {
    print([
      "xianyu <command>",
      "",
      "Commands:",
      "  init",
      "  status",
      "  source show",
      "  source check",
      "  source use <sample|manual|real>",
      "  config set <key> <value>",
      "  import catalog <path>",
      "  search <keyword>",
      "  item <itemId|url>",
      "  pick <keyword>",
      "  assess <itemId|url>",
      "  compare <itemId|url> <itemId|url> [...]",
      "  save <itemId|url>",
      "  shortlist list",
      "  shortlist note <itemId> <note>",
      "  shortlist remove <itemId>",
      "  watch add <keyword>",
      "  watch list",
      "  watch run [--id <watchId>]",
      "  watch diff <watchId>",
      "  watch remove <watchId>",
      "  report price <keyword>",
      "  export search --keyword <keyword>",
      "  export assess <itemId|url>",
      "  export checklist <itemId|url>"
    ].join("\n"));
    return;
  }

  switch (command) {
    case "init": {
      ensureRuntime();
      initDb();
      print("Initialized runtime at .xianyu-cli");
      return;
    }
    case "status": {
      const status = getStatusSummary();
      const paths = getRuntimePaths();
      print(options.json ? { ...status, paths, config, source: adapter.sourceLabel } : renderStatus(status, config, paths), options);
      return;
    }
    case "source": {
      switch (subcommand) {
        case "show": {
          const payload = {
            mode: config.source.mode,
            source: adapter.sourceLabel,
            file: config.source.file
          };
          print(options.json ? payload : [
            "Source",
            `- mode: ${payload.mode}`,
            `- adapter: ${payload.source}`,
            `- file: ${payload.file}`
          ].join("\n"), options);
          return;
        }
        case "check": {
          const result = typeof adapter.check === "function"
            ? await adapter.check()
            : { mode: adapter.sourceLabel, ready: true, message: "No adapter check hook." };
          print(options.json ? result : [
            "Source check",
            `- mode: ${result.mode}`,
            `- ready: ${result.ready}`,
            `- message: ${result.message}`,
            result.filePath ? `- file: ${result.filePath}` : "",
            typeof result.itemCount === "number" ? `- item count: ${result.itemCount}` : "",
            typeof result.useFixtures === "boolean" ? `- use fixtures: ${result.useFixtures}` : "",
            result.fixtureDir ? `- fixture dir: ${result.fixtureDir}` : "",
            Array.isArray(result.hints) ? `- hints: ${result.hints.join(" | ")}` : ""
          ].filter(Boolean).join("\n"), options);
          return;
        }
        case "use": {
          const mode = requireValue(rest[0], "E_SOURCE_MODE_REQUIRED", "Source mode is required");
          if (!["sample", "manual", "real"].includes(mode)) {
            throw new AppError("E_SOURCE_MODE_INVALID", `Unsupported source mode: ${mode}`, { exitCode: 2 });
          }
          config.source.mode = mode;
          saveConfig(config);
          print(`Source mode updated: ${mode}`);
          return;
        }
        default:
          throw new AppError("E_SOURCE_SUBCOMMAND", "Unsupported source command", { exitCode: 2 });
      }
    }
    case "config": {
      if (subcommand !== "set") {
        throw new AppError("E_CONFIG_SUBCOMMAND", "Only `config set <key> <value>` is supported", { exitCode: 2 });
      }

      const [key, value] = rest;
      requireValue(key, "E_CONFIG_KEY_REQUIRED", "Config key is required");
      requireValue(value, "E_CONFIG_VALUE_REQUIRED", "Config value is required");
      const segments = key.split(".");
      let current = config;
      while (segments.length > 1) {
        const segment = segments.shift();
        current[segment] = current[segment] ?? {};
        current = current[segment];
      }
      current[segments[0]] = value;
      saveConfig(config);
      print(`Config updated: ${key}=${value}`);
      return;
    }
    case "import": {
      if (subcommand !== "catalog") {
        throw new AppError("E_IMPORT_SUBCOMMAND", "Only `import catalog <path>` is supported", { exitCode: 2 });
      }

      const sourcePath = requireValue(rest[0], "E_IMPORT_PATH_REQUIRED", "Catalog path is required");
      const resolvedSource = path.resolve(sourcePath);
      if (!fs.existsSync(resolvedSource)) {
        throw new AppError("E_IMPORT_PATH_MISSING", `Catalog file not found: ${resolvedSource}`, { exitCode: 1 });
      }

      const raw = JSON.parse(fs.readFileSync(resolvedSource, "utf8"));
      if (!Array.isArray(raw)) {
        throw new AppError("E_IMPORT_FORMAT_INVALID", "Catalog file must be a JSON array", { exitCode: 1 });
      }

      const targetPath = config.source.file;
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(resolvedSource, targetPath);

      if (options.activate !== false) {
        config.source.mode = "manual";
        saveConfig(config);
      }

      print(`Imported ${raw.length} items into ${targetPath}${options.activate === false ? "" : " and activated manual mode"}`);
      return;
    }
    case "search": {
      const keyword = requireValue(subcommand, "E_SEARCH_KEYWORD_EMPTY", "Keyword is required");
      const results = (await adapterSearch(adapter, {
        keyword,
        minPrice: options["min-price"],
        maxPrice: options["max-price"],
        limit: options.limit,
        sort: options.sort
      })).map(normalizePhoneItem);
      print(options.json ? { keyword, items: results } : renderSearch(keyword, results), options);
      return;
    }
    case "item": {
      const ref = requireValue(subcommand, "E_ITEM_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      print(options.json ? item : renderItem(item), options);
      return;
    }
    case "pick": {
      const keyword = requireValue(subcommand, "E_PICK_KEYWORD_REQUIRED", "Keyword is required");
      const results = (await adapterSearch(adapter, {
        keyword,
        minPrice: options["min-price"],
        maxPrice: options["max-price"] ?? options.budget,
        limit: Math.max(options.top ?? 10, 10),
        sort: options.sort === "cheap" ? "price-asc" : options.sort === "latest" ? "latest" : "price-asc"
      })).map(normalizePhoneItem);
      const assessments = (await buildAssessments(adapter, results, normalizePhoneItems(results)))
        .sort((left, right) => rankAssessment(right) - rankAssessment(left))
        .slice(0, options.top ?? 10);
      print(options.json ? { keyword, items: assessments } : renderPick(keyword, assessments), options);
      return;
    }
    case "assess": {
      const ref = requireValue(subcommand, "E_ASSESS_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      const universe = await resolveUniverse(adapter, item);
      const assessment = assessItem(item, universe);
      print(options.json ? assessment : renderAssess(assessment), options);
      return;
    }
    case "compare": {
      const refs = [subcommand, ...rest].filter(Boolean);
      if (refs.length < 2) {
        throw new AppError("E_COMPARE_TOO_FEW_ITEMS", "Compare requires at least two items", { exitCode: 2 });
      }
      if (refs.length > 5) {
        throw new AppError("E_COMPARE_TOO_MANY_ITEMS", "Compare supports at most five items", { exitCode: 2 });
      }

      const items = [];
      for (const ref of refs) {
        items.push(normalizePhoneItem(await adapterGetItem(adapter, ref)));
      }
      const universe = await resolveUniverse(adapter, items[0], items);
      const assessments = items.map((item) => assessItem(item, universe));
      const result = compareAssessments(assessments);
      print(options.json ? result : renderCompare(result), options);
      return;
    }
    case "save": {
      const ref = requireValue(subcommand, "E_SAVE_REF_REQUIRED", "Item id or URL is required");
      const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
      const count = addShortlistItem(item);
      print(`Saved ${item.itemId}. Shortlist count: ${count}`);
      return;
    }
    case "shortlist": {
      switch (subcommand) {
        case "list": {
          const items = listShortlist(options.status);
          print(options.json ? items : renderShortlist(items), options);
          return;
        }
        case "note": {
          const [itemId, ...noteParts] = rest;
          requireValue(itemId, "E_SHORTLIST_ITEM_REQUIRED", "Shortlist item id is required");
          const note = noteParts.join(" ").trim();
          requireValue(note, "E_SHORTLIST_NOTE_EMPTY", "Shortlist note is required");
          updateShortlistNote(itemId, note);
          print(`Updated shortlist note for ${itemId}.`);
          return;
        }
        case "remove": {
          const itemId = requireValue(rest[0], "E_SHORTLIST_ITEM_REQUIRED", "Shortlist item id is required");
          removeShortlistItem(itemId);
          print(`Removed shortlist item ${itemId}.`);
          return;
        }
        default:
          throw new AppError("E_SHORTLIST_SUBCOMMAND", "Unsupported shortlist command", { exitCode: 2 });
      }
    }
    case "watch": {
      switch (subcommand) {
        case "add": {
          const keyword = requireValue(rest[0], "E_WATCH_KEYWORD_REQUIRED", "Keyword is required");
          const id = addWatchTask({
            name: options.name ?? keyword,
            keyword,
            minPrice: options["min-price"],
            maxPrice: options["max-price"],
            limit: options.limit ?? 30
          });
          print(`Created watch #${id} for "${keyword}".`);
          return;
        }
        case "list": {
          const tasks = listWatchTasks();
          print(options.json ? tasks : renderWatchList(tasks), options);
          return;
        }
        case "run": {
          const universe = adapter.sourceLabel === "real" ? [] : normalizePhoneItems(adapter.getAllItems());
          const tasks = options.id ? [getWatchTask(parseId(options.id))] : listWatchTasks();
          if (tasks.length === 0) {
            print("No watch tasks available.");
            return;
          }

          const outputs = [];
          for (const task of tasks) {
            const results = (await adapterSearch(adapter, {
              keyword: task.keyword,
              minPrice: task.minPrice ?? undefined,
              maxPrice: task.maxPrice ?? undefined,
              limit: task.limitCount ?? 30,
              sort: "latest"
            })).map((item) => ({ itemId: item.itemId, title: item.title, price: item.price }));
            const previous = getLatestWatchRun(task.id);
            const diffUniverse = universe.length > 0 ? universe : normalizePhoneItems(results);
            const diff = await buildWatchDiffAsync(adapter, previous?.snapshot ?? [], results, diffUniverse);
            const runAt = saveWatchRun(task.id, results, diff);
            outputs.push(options.json ? { task, diff, runAt } : renderWatchRun(task, diff, runAt));
          }

          print(options.json ? outputs : outputs.join("\n\n"), options);
          return;
        }
        case "diff": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          const task = getWatchTask(watchId);
          const latestRun = getLatestWatchRun(watchId);
          if (!latestRun) {
            throw new AppError("E_WATCH_NO_RUNS", `Watch #${watchId} has no runs yet`, { exitCode: 1 });
          }
          print(options.json ? { task, ...latestRun } : renderWatchDiff(task, latestRun), options);
          return;
        }
        case "remove": {
          const watchId = parseId(requireValue(rest[0], "E_WATCH_ID_REQUIRED", "Watch id is required"));
          removeWatchTask(watchId);
          print(`Removed watch #${watchId}.`);
          return;
        }
        default:
          throw new AppError("E_WATCH_SUBCOMMAND", "Unsupported watch command", { exitCode: 2 });
      }
    }
    case "report": {
      if (subcommand !== "price") {
        throw new AppError("E_REPORT_SUBCOMMAND", "Only `report price <keyword>` is supported", { exitCode: 2 });
      }
      const keyword = requireValue(rest[0], "E_REPORT_KEYWORD_REQUIRED", "Keyword is required");
      const items = normalizePhoneItems(await adapterSearch(adapter, { keyword, limit: 100, sort: "price-asc" }));
      const first = items[0];
      if (!first) {
        throw new AppError("E_REPORT_NO_ITEMS", `No items found for ${keyword}`, { exitCode: 1 });
      }
      const baseline = buildPriceBaseline(first, items);
      const report = {
        sampleSize: items.length,
        median: baseline.median,
        priceRange: baseline.priceRange,
        min: Math.min(...items.map((item) => item.price)),
        max: Math.max(...items.map((item) => item.price))
      };
      print(options.json ? { keyword, ...report } : renderReportPrice(keyword, report), options);
      return;
    }
    case "export": {
      switch (subcommand) {
        case "search": {
          const keyword = requireValue(options.keyword, "E_EXPORT_KEYWORD_REQUIRED", "Use --keyword to export search");
          const format = options.format ?? "json";
          const items = normalizePhoneItems(await adapterSearch(adapter, { keyword, limit: options.limit ?? 20, sort: options.sort }));
          const content = format === "json" ? JSON.stringify({ keyword, items }, null, 2) : items.map((item) => `${item.itemId},${item.title},${item.price}`).join("\n");
          const finalPath = exportFile(`search-${keyword.replace(/\s+/g, "-")}`, content, format, options.out);
          print(`Exported search results to ${finalPath}`);
          return;
        }
        case "assess": {
          const ref = requireValue(rest[0], "E_EXPORT_REF_REQUIRED", "Item id or URL is required");
          const format = options.format ?? "json";
          const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
          const universe = await resolveUniverse(adapter, item);
          const assessment = assessItem(item, universe);
          const content = format === "json" ? JSON.stringify(assessment, null, 2) : renderAssess(assessment);
          const finalPath = exportFile(`assess-${assessment.itemId}`, content, format, options.out);
          print(`Exported assessment to ${finalPath}`);
          return;
        }
        case "checklist": {
          const ref = requireValue(rest[0], "E_EXPORT_REF_REQUIRED", "Item id or URL is required");
          const type = options.type ?? "ask";
          const format = options.format ?? "md";
          const item = normalizePhoneItem(await adapterGetItem(adapter, ref));
          const universe = await resolveUniverse(adapter, item);
          const assessment = assessItem(item, universe);
          const checklist = type === "inspect"
            ? [
                "- Verify model and storage",
                "- Check battery health",
                "- Test display and touch",
                "- Test camera, speaker, and microphone",
                "- Test Face ID or fingerprint",
                "- Check for repair marks and frame damage"
              ]
            : assessment.questionChecklist.map((itemText) => `- ${itemText}`);
          const content = format === "json" ? JSON.stringify({ itemId: assessment.itemId, type, checklist }, null, 2) : checklist.join("\n");
          const finalPath = exportFile(`checklist-${assessment.itemId}-${type}`, content, format, options.out);
          print(`Exported checklist to ${finalPath}`);
          return;
        }
        default:
          throw new AppError("E_EXPORT_SUBCOMMAND", "Unsupported export command", { exitCode: 2 });
      }
    }
    default:
      throw new AppError("E_COMMAND_UNKNOWN", `Unknown command: ${command}`, { exitCode: 2 });
  }
}

main().catch((error) => {
  const appError = toAppError(error);
  const { json } = parseArgv(process.argv.slice(2)).options;
  if (json) {
    console.error(JSON.stringify({
      error: {
        code: appError.code,
        message: appError.message,
        hint: appError.hint
      }
    }, null, 2));
  } else {
    console.error(`${appError.code}: ${appError.message}`);
    if (appError.hint) {
      console.error(`hint: ${appError.hint}`);
    }
  }
  process.exit(appError.exitCode);
});
