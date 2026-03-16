import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getActiveAdapter } from "../src/adapters/index.js";

test("sample adapter reports ready state", () => {
  const adapter = getActiveAdapter({
    source: {
      mode: "sample",
      file: ""
    }
  });

  const status = adapter.check();
  assert.equal(status.ready, true);
  assert.equal(status.mode, "sample");
  assert.ok(status.itemCount > 0);
});

test("manual adapter reports not ready when file is missing", () => {
  const adapter = getActiveAdapter({
    source: {
      mode: "manual",
      file: path.join(process.cwd(), "data", "missing-manual-items.json")
    }
  });

  const status = adapter.check();
  assert.equal(status.ready, false);
  assert.equal(status.mode, "manual");
});

test("manual adapter reads imported catalog when file exists", () => {
  const tempPath = path.join(process.cwd(), ".xianyu-cli", "manual-test-items.json");
  fs.mkdirSync(path.dirname(tempPath), { recursive: true });
  fs.writeFileSync(tempPath, JSON.stringify([
    {
      itemId: "manual-1",
      url: "https://example.com/manual-1",
      title: "iPhone 15 128G 黑色",
      price: 4500,
      description: "手工导入样本",
      publishTime: "2026-03-15T10:00:00.000Z",
      sellerName: "manual",
      imageCount: 5
    }
  ], null, 2));

  const adapter = getActiveAdapter({
    source: {
      mode: "manual",
      file: tempPath
    }
  });

  const status = adapter.check();
  assert.equal(status.ready, true);
  assert.equal(status.itemCount, 1);
});

test("real adapter reports configured requirements when network mode is not ready", () => {
  const adapter = getActiveAdapter({
    source: {
      mode: "real",
      file: "",
      real: {
        useFixtures: false,
        fixtureDir: path.join(process.cwd(), "data", "real-fixtures"),
        searchEndpoint: "",
        itemEndpointTemplate: "",
        userAgent: "test",
        cookie: "",
        timeoutMs: 1000
      }
    }
  });

  const status = adapter.check();
  assert.equal(status.ready, false);
  assert.equal(status.mode, "real");
  assert.equal(status.state, "missing_config");
  assert.match(status.message, /requires/i);
});

test("real adapter reports configured but unverified state", () => {
  const adapter = getActiveAdapter({
    source: {
      mode: "real",
      file: "",
      real: {
        useFixtures: false,
        fixtureDir: path.join(process.cwd(), "data", "real-fixtures"),
        searchEndpoint: "https://example.com/search",
        itemEndpointTemplate: "https://example.com/item/{itemId}",
        userAgent: "test",
        cookie: "",
        timeoutMs: 1000
      }
    }
  });

  const status = adapter.check();
  assert.equal(status.ready, false);
  assert.equal(status.state, "configured");
  assert.match(status.message, /configured/i);
});

test("real adapter fixture mode is ready", async () => {
  const adapter = getActiveAdapter({
    source: {
      mode: "real",
      file: "",
      real: {
        useFixtures: true,
        fixtureDir: path.join(process.cwd(), "data", "real-fixtures"),
        searchEndpoint: "",
        itemEndpointTemplate: "",
        userAgent: "test",
        cookie: "",
        timeoutMs: 1000
      }
    }
  });

  const status = await adapter.check();
  assert.equal(status.ready, true);
  assert.equal(status.state, "fixture");
  const items = await adapter.searchItemsAsync({ keyword: "iphone 15", limit: 10 });
  assert.equal(items.length, 2);
  const item = await adapter.getItemByRefAsync("real-ip15-1");
  assert.equal(item.itemId, "real-ip15-1");
});

test("real adapter marks verified and saves raw snapshots after successful live fetch", async () => {
  const tempRoot = fs.mkdtempSync(path.join(path.join(process.cwd(), ".xianyu-cli"), "real-live-test-"));
  const snapshotDir = path.join(tempRoot, "snapshots");
  const statePath = path.join(tempRoot, "state.json");
  fs.mkdirSync(tempRoot, { recursive: true });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({
        items: [
          {
            itemId: "live-1",
            title: "iPhone 15 128G 国行",
            price: 4499,
            description: "支持当面验机",
            publishTime: "2026-03-16T05:00:00.000Z",
            sellerName: "live seller",
            imageCount: 6
          }
        ]
      });
    }
  });

  try {
    const adapter = getActiveAdapter({
      source: {
        mode: "real",
        file: "",
        real: {
          useFixtures: false,
          fixtureDir: path.join(process.cwd(), "data", "real-fixtures"),
          searchEndpoint: "https://example.com/search",
          itemEndpointTemplate: "https://example.com/item/{itemId}",
          userAgent: "test",
          cookie: "",
          timeoutMs: 1000,
          captureRaw: true,
          snapshotDir,
          statePath
        }
      }
    });

    const before = adapter.check();
    assert.equal(before.state, "configured");
    assert.equal(before.ready, false);

    const items = await adapter.searchItemsAsync({ keyword: "iphone 15", limit: 10 });
    assert.equal(items.length, 1);
    assert.equal(items[0].itemId, "live-1");

    const after = adapter.check();
    assert.equal(after.state, "verified");
    assert.equal(after.ready, true);
    assert.equal(after.verified, true);
    assert.ok(after.lastVerifiedAt);
    assert.equal(after.lastFetchUrl, "https://example.com/search?q=iphone+15");
    assert.equal(after.lastHttpStatus, 200);
    assert.equal(after.lastParseMethod, "json");
    assert.equal(after.lastParsedCount, 1);
    assert.ok(after.lastSnapshotPath);
    assert.equal(after.snapshotDir, snapshotDir);
    assert.ok(fs.existsSync(after.lastSnapshotPath));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
