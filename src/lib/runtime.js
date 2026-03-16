import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, "..", "..");
const dataDir = path.join(projectRoot, "data");
const runtimeDir = path.join(projectRoot, ".xianyu-cli");
const exportsDir = path.join(runtimeDir, "exports");
const configPath = path.join(runtimeDir, "config.json");
const realSnapshotsDir = path.join(runtimeDir, "real-snapshots");
const realSourceStatePath = path.join(runtimeDir, "real-source-state.json");
const wantSessionPath = path.join(runtimeDir, "want-session.json");

const defaultConfig = {
  profile: {
    mode: "safe"
  },
  output: {
    format: "text"
  },
  source: {
    mode: "sample",
    file: path.join(dataDir, "manual-items.json"),
    real: {
      useFixtures: true,
      fixtureDir: path.join(dataDir, "real-fixtures"),
      searchEndpoint: "",
      itemEndpointTemplate: "",
      userAgent: "xianyu-cli-mvp/0.1",
      cookie: "",
      timeoutMs: 8000,
      captureRaw: true
    }
  },
  export: {
    dir: exportsDir
  },
  presets: {
    custom: {}
  },
  defaults: {
    limit: 20,
    usePhonePreset: true
  },
  watch: {
    concurrent: 2
  }
};

export function getProjectPaths() {
  return {
    projectRoot,
    dataDir,
    sampleItemsPath: path.join(dataDir, "sample-items.json"),
    manualItemsPath: path.join(dataDir, "manual-items.json"),
    realFixtureDir: path.join(dataDir, "real-fixtures")
  };
}

export function getRuntimePaths() {
  return {
    runtimeDir,
    exportsDir,
    configPath,
    realSnapshotsDir,
    realSourceStatePath,
    wantSessionPath
  };
}

export function ensureRuntime() {
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  fs.mkdirSync(realSnapshotsDir, { recursive: true });
}

export function loadConfig() {
  ensureRuntime();
  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
    return structuredClone(defaultConfig);
  }

  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  return {
    ...structuredClone(defaultConfig),
    ...raw,
    profile: { ...defaultConfig.profile, ...(raw.profile ?? {}) },
    output: { ...defaultConfig.output, ...(raw.output ?? {}) },
    source: {
      ...defaultConfig.source,
      ...(raw.source ?? {}),
      real: {
        ...defaultConfig.source.real,
        ...(raw.source?.real ?? {})
      }
    },
    export: { ...defaultConfig.export, ...(raw.export ?? {}) },
    presets: {
      ...defaultConfig.presets,
      ...(raw.presets ?? {}),
      custom: {
        ...defaultConfig.presets.custom,
        ...(raw.presets?.custom ?? {})
      }
    },
    defaults: { ...defaultConfig.defaults, ...(raw.defaults ?? {}) },
    watch: { ...defaultConfig.watch, ...(raw.watch ?? {}) }
  };
}

export function saveConfig(config) {
  ensureRuntime();
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}
