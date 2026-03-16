import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = process.cwd();
const fixturesDataDir = path.join(repoRoot, "data");
const fixturesSrcDir = path.join(repoRoot, "src");
const sandboxRoot = path.join(repoRoot, ".tmp-test-workspaces");

function setupWorkspace(name) {
  fs.mkdirSync(sandboxRoot, { recursive: true });
  const workspace = fs.mkdtempSync(path.join(sandboxRoot, `${name}-`));
  fs.cpSync(fixturesDataDir, path.join(workspace, "data"), { recursive: true });
  fs.cpSync(fixturesSrcDir, path.join(workspace, "src"), { recursive: true });
  return workspace;
}

async function runCli(workspace, args) {
  const previousCwd = process.cwd();
  const stdout = [];
  const stderr = [];

  try {
    process.chdir(workspace);
    const entryUrl = `${pathToFileURL(path.join(workspace, "src", "cli.js")).href}?test=${Date.now()}-${Math.random()}`;
    const { runCli: runCliModule } = await import(entryUrl);
    await runCliModule(args, {
      stdout: (value) => stdout.push(String(value)),
      stderr: (value) => stderr.push(String(value))
    });
    return {
      stdout: stdout.join("\n").trim(),
      stderr: stderr.join("\n").trim()
    };
  } finally {
    process.chdir(previousCwd);
  }
}

test("real source fixture flow works through CLI commands", async () => {
  const workspace = setupWorkspace("real-flow");

  const switchOutput = await runCli(workspace, ["source", "use", "real"]);
  assert.match(switchOutput.stdout, /\u6570\u636e\u6e90\u6a21\u5f0f\u5df2\u66f4\u65b0\uff1areal/);

  const checkOutput = await runCli(workspace, ["source", "check"]);
  assert.match(checkOutput.stdout, /mode: real/);
  assert.match(checkOutput.stdout, /state: fixture/);
  assert.match(checkOutput.stdout, /ready: true/);
  assert.match(checkOutput.stdout, /fixture mode/i);

  const searchOutput = await runCli(workspace, ["search", "iphone 15"]);
  assert.match(searchOutput.stdout, /real-ip15-1/);
  assert.match(searchOutput.stdout, /real-ip15-2/);

  const itemOutput = await runCli(workspace, ["item", "real-ip15-1"]);
  assert.match(itemOutput.stdout, /iPhone 15 128G/);
  assert.match(itemOutput.stdout, /\u4ef7\u683c\uff1a4520/);
});

test("config set coerces booleans and real source remains conservative", async () => {
  const workspace = setupWorkspace("config-flow");

  await runCli(workspace, ["config", "set", "source.real.useFixtures", "false"]);
  await runCli(workspace, ["config", "set", "source.real.searchEndpoint", "https://example.com/search"]);
  await runCli(workspace, ["config", "set", "source.real.itemEndpointTemplate", "https://example.com/item/{itemId}"]);
  await runCli(workspace, ["source", "use", "real"]);

  const config = JSON.parse(fs.readFileSync(path.join(workspace, ".xianyu-cli", "config.json"), "utf8"));
  assert.equal(config.source.real.useFixtures, false);

  const checkOutput = await runCli(workspace, ["source", "check"]);
  assert.match(checkOutput.stdout, /state: configured/);
  assert.match(checkOutput.stdout, /ready: false/);
  assert.doesNotMatch(checkOutput.stdout, /fixture mode/i);
});

test("profile commands expose current risk mode and safe profile blocks live real fetches", async () => {
  const workspace = setupWorkspace("profile-safe");

  const initialStatus = await runCli(workspace, ["status"]);
  assert.match(initialStatus.stdout, /profile: safe \(安全模式\)/);
  assert.match(initialStatus.stdout, /profile restrictions: 禁止 real 在线抓取/);

  await runCli(workspace, ["config", "set", "source.real.useFixtures", "false"]);
  await runCli(workspace, ["config", "set", "source.real.searchEndpoint", "https://example.com/search"]);
  await runCli(workspace, ["config", "set", "source.real.itemEndpointTemplate", "https://example.com/item/{itemId}"]);
  await runCli(workspace, ["source", "use", "real"]);

  const profileShow = await runCli(workspace, ["profile", "show"]);
  assert.match(profileShow.stdout, /mode: safe/);
  assert.match(profileShow.stdout, /risk level: 低/);

  await assert.rejects(
    () => runCli(workspace, ["search", "iphone 15"]),
    (error) => error?.code === "E_PROFILE_SAFE_BLOCKS_REAL_LIVE"
  );
});

test("live-readonly profile blocks cookie access and real watch runs", async () => {
  const workspace = setupWorkspace("profile-readonly");

  await runCli(workspace, ["profile", "use", "live-readonly"]);
  await runCli(workspace, ["config", "set", "source.real.useFixtures", "false"]);
  await runCli(workspace, ["config", "set", "source.real.searchEndpoint", "https://example.com/search"]);
  await runCli(workspace, ["config", "set", "source.real.itemEndpointTemplate", "https://example.com/item/{itemId}"]);
  await runCli(workspace, ["source", "use", "real"]);

  const noCookieStatus = await runCli(workspace, ["status"]);
  assert.match(noCookieStatus.stdout, /profile: live-readonly \(在线只读\)/);
  assert.match(noCookieStatus.stdout, /profile state: 当前 profile 允许单次只读访问，但会阻止 real watch run。/);

  await runCli(workspace, ["config", "set", "source.real.cookie", "sid=demo"]);

  await assert.rejects(
    () => runCli(workspace, ["search", "iphone 15"]),
    (error) => error?.code === "E_PROFILE_READONLY_BLOCKS_COOKIE"
  );

  await runCli(workspace, ["config", "set", "source.real.cookie", "null"]);

  await assert.rejects(
    () => runCli(workspace, ["watch", "run"]),
    (error) => error?.code === "E_PROFILE_READONLY_BLOCKS_WATCH"
  );
});

test("latest command prioritizes trustworthy fresh candidates and status exposes source access", async () => {
  const workspace = setupWorkspace("latest-flow");

  const latestJson = await runCli(workspace, ["latest", "iPhone 15", "--top", "3", "--json"]);
  const latestPayload = JSON.parse(latestJson.stdout);
  assert.equal(latestPayload.keyword, "iPhone 15");
  assert.equal(latestPayload.items.length, 3);
  assert.notEqual(latestPayload.items[0].itemId, "ip15-128-black-risk");

  const latestOutput = await runCli(workspace, ["latest", "iPhone 15", "--top", "3"]);
  assert.match(latestOutput.stdout, /最新优先结果：/);
  assert.match(latestOutput.stdout, /排序逻辑：先看最新候选/);
  assert.match(latestOutput.stdout, /发布时间：/);
  assert.match(latestOutput.stdout, /上架时效：/);

  const statusOutput = await runCli(workspace, ["status"]);
  assert.match(statusOutput.stdout, /source access: allowed/);
  assert.match(statusOutput.stdout, /source note: 当前 source 不涉及 real 在线抓取。/);
});

test("find and cheap commands expose buyer-oriented entry points", async () => {
  const workspace = setupWorkspace("find-cheap-flow");

  const findJson = await runCli(workspace, ["find", "iPhone 15", "--top", "3", "--json"]);
  const findPayload = JSON.parse(findJson.stdout);
  assert.equal(findPayload.keyword, "iPhone 15");
  assert.equal(findPayload.items.length, 3);
  assert.notEqual(findPayload.items[0].itemId, "ip15-128-black-risk");

  const findOutput = await runCli(workspace, ["find", "iPhone 15", "--top", "3"]);
  assert.match(findOutput.stdout, /快速找货：/);
  assert.match(findOutput.stdout, /排序逻辑：先压住明显风险/);
  assert.match(findOutput.stdout, /建议：/);

  const cheapJson = await runCli(workspace, ["cheap", "iPhone 15", "--top", "3", "--json"]);
  const cheapPayload = JSON.parse(cheapJson.stdout);
  assert.equal(cheapPayload.keyword, "iPhone 15");
  assert.equal(cheapPayload.items.length, 3);
  assert.notEqual(cheapPayload.items[0].itemId, "ip15-128-black-risk");

  const cheapOutput = await runCli(workspace, ["cheap", "iPhone 15", "--top", "3"]);
  assert.match(cheapOutput.stdout, /低价优先：/);
  assert.match(cheapOutput.stdout, /优先找相对便宜的货/);
  assert.match(cheapOutput.stdout, /价格判断：/);
});

test("want command turns incomplete buyer intent into budget suggestions and ranked candidates", async () => {
  const workspace = setupWorkspace("want-flow");

  const wantJson = await runCli(workspace, ["want", "我想买一台手机", "--json"]);
  const wantPayload = JSON.parse(wantJson.stdout);
  assert.equal(wantPayload.intent.category, "phone");
  assert.equal(wantPayload.intent.keyword, "");
  assert.equal(wantPayload.mode, "find");
  assert.ok(wantPayload.intent.missing.includes("budget"));
  assert.ok(Array.isArray(wantPayload.budgetSuggestions));
  assert.ok(wantPayload.budgetSuggestions.length >= 1);
  assert.ok(Array.isArray(wantPayload.commandSuggestions));
  assert.ok(wantPayload.commandSuggestions.some((item) => item.command.includes("want")));
  assert.ok(Array.isArray(wantPayload.followUpQuestions));
  assert.ok(wantPayload.followUpQuestions.length >= 3);
  assert.ok(wantPayload.followUpQuestions.some((item) => item.question.includes("预算")));
  assert.ok(Array.isArray(wantPayload.scenarioPlans));
  assert.equal(wantPayload.scenarioPlans.length, 3);
  assert.ok(wantPayload.scenarioPlans.some((item) => item.label.includes("自用稳妥")));
  assert.ok(wantPayload.scenarioPlans.some((item) => item.command.includes("want") || item.command.includes("find")));
  assert.ok(wantPayload.items.length >= 1);

  const wantOutput = await runCli(workspace, ["want", "我想买一台手机"]);
  assert.match(wantOutput.stdout, /需求理解/);
  assert.match(wantOutput.stdout, /预算建议/);
  assert.match(wantOutput.stdout, /补充建议/);
  assert.match(wantOutput.stdout, /你可以继续补充/);
  assert.match(wantOutput.stdout, /推荐路线/);
  assert.match(wantOutput.stdout, /候选结果/);
});

test("want session can continue, replay last query, and clear state", async () => {
  const workspace = setupWorkspace("want-session");

  await runCli(workspace, ["want", "我想买一台手机"]);

  const continued = await runCli(workspace, ["want", "continue", "预算 4500 128G 国行", "--json"]);
  const continuedPayload = JSON.parse(continued.stdout);
  assert.equal(continuedPayload.session.continued, true);
  assert.equal(continuedPayload.session.previousQuery, "我想买一台手机");
  assert.equal(continuedPayload.session.appendedQuery, "预算 4500 128G 国行");
  assert.match(continuedPayload.query, /我想买一台手机/);
  assert.match(continuedPayload.query, /预算 4500 128G 国行/);
  assert.ok(continuedPayload.items.length >= 1);
  assert.ok(continuedPayload.items.every((item) => item.price <= 4500));
  assert.ok(continuedPayload.items.every((item) => item.normalizedFields.capacity === "128G"));
  assert.ok(continuedPayload.items.every((item) => item.normalizedFields.version === "国行"));

  const last = await runCli(workspace, ["want", "last", "--json"]);
  const lastPayload = JSON.parse(last.stdout);
  assert.equal(lastPayload.session.resumed, true);
  assert.equal(lastPayload.query, continuedPayload.query);

  const duplicateContinue = await runCli(workspace, ["want", "continue", "预算 4500 128G 国行", "--json"]);
  const duplicatePayload = JSON.parse(duplicateContinue.stdout);
  assert.equal(duplicatePayload.query, continuedPayload.query);

  const clear = await runCli(workspace, ["want", "clear"]);
  assert.match(clear.stdout, /已清空上一轮 want 需求/);

  await assert.rejects(
    () => runCli(workspace, ["want", "last"]),
    (error) => error?.code === "E_WANT_SESSION_EMPTY"
  );
});

test("preset commands expose reusable buyer filters and presets affect ranking results", async () => {
  const workspace = setupWorkspace("preset-flow");

  const presetList = await runCli(workspace, ["preset", "list"]);
  assert.match(presetList.stdout, /safe-buy/);
  assert.match(presetList.stdout, /good-value/);
  assert.match(presetList.stdout, /fresh-watch/);
  assert.match(presetList.stdout, /gift-ready/);
  assert.match(presetList.stdout, /self-use/);
  assert.match(presetList.stdout, /deal-hunt/);
  assert.match(presetList.stdout, /just-listed/);

  const presetShow = await runCli(workspace, ["preset", "show", "safe-buy", "--json"]);
  const presetPayload = JSON.parse(presetShow.stdout);
  assert.equal(presetPayload.key, "safe-buy");
  assert.equal(presetPayload.options["face-to-face"], true);
  assert.equal(presetPayload.options["repair-history"], "none");
  assert.ok(presetPayload.aliases.includes("self-use"));

  const presetAliasShow = await runCli(workspace, ["preset", "show", "deal-hunt", "--json"]);
  const presetAliasPayload = JSON.parse(presetAliasShow.stdout);
  assert.equal(presetAliasPayload.key, "good-value");
  assert.equal(presetAliasPayload.matchedAs, "deal-hunt");

  const presetFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--preset",
    "safe-buy",
    "--top",
    "5",
    "--json"
  ]);
  const presetFindPayload = JSON.parse(presetFind.stdout);
  assert.ok(presetFindPayload.items.length >= 1);
  assert.ok(presetFindPayload.items.every((item) => item.normalizedFields.faceToFaceCheck === true));
  assert.ok(presetFindPayload.items.every((item) => item.normalizedFields.repairHistory === "none"));
  assert.ok(presetFindPayload.items.every((item) => item.normalizedFields.batteryHealth >= 90));
  assert.ok(presetFindPayload.items.every((item) => ["full", "included", "box", "cable"].includes(item.normalizedFields.accessories)));
  assert.ok(presetFindPayload.items.every((item) => item.riskFlags.every((flag) => flag.level !== "high" && flag.level !== "critical")));

  const presetOverride = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--preset",
    "safe-buy",
    "--color",
    "蓝色",
    "--top",
    "5",
    "--json"
  ]);
  const presetOverridePayload = JSON.parse(presetOverride.stdout);
  assert.equal(presetOverridePayload.items.length, 1);
  assert.equal(presetOverridePayload.items[0].normalizedFields.color, "蓝色");

  const aliasFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--preset",
    "self-use",
    "--top",
    "5",
    "--json"
  ]);
  const aliasFindPayload = JSON.parse(aliasFind.stdout);
  assert.ok(aliasFindPayload.items.length >= 1);
  assert.ok(aliasFindPayload.items.every((item) => item.normalizedFields.faceToFaceCheck === true));

  const giftReadyFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--preset",
    "gift-ready",
    "--top",
    "5",
    "--json"
  ]);
  const giftReadyPayload = JSON.parse(giftReadyFind.stdout);
  assert.ok(giftReadyPayload.items.length >= 1);
  assert.ok(giftReadyPayload.items.every((item) => item.normalizedFields.batteryHealth >= 93));
  assert.ok(giftReadyPayload.items.every((item) => item.normalizedFields.accessories === "full"));

  const customSave = await runCli(workspace, [
    "preset",
    "save",
    "black-self-use",
    "--from",
    "self-use",
    "--label",
    "黑色自用",
    "--summary",
    "只看黑色国行自用机",
    "--color",
    "黑色",
    "--capacity",
    "128G"
  ]);
  assert.match(customSave.stdout, /已保存自定义 preset：black-self-use/);

  const customShow = await runCli(workspace, ["preset", "show", "black-self-use", "--json"]);
  const customPresetPayload = JSON.parse(customShow.stdout);
  assert.equal(customPresetPayload.key, "black-self-use");
  assert.equal(customPresetPayload.source, "custom");
  assert.equal(customPresetPayload.label, "黑色自用");
  assert.equal(customPresetPayload.options.color, "黑色");
  assert.equal(customPresetPayload.options.capacity, "128G");
  assert.equal(customPresetPayload.options["repair-history"], "none");

  const customFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--preset",
    "black-self-use",
    "--top",
    "5",
    "--json"
  ]);
  const customFindPayload = JSON.parse(customFind.stdout);
  assert.ok(customFindPayload.items.length >= 1);
  assert.ok(customFindPayload.items.every((item) => item.normalizedFields.color === "黑色"));
  assert.ok(customFindPayload.items.every((item) => item.normalizedFields.capacity === "128G"));
  assert.ok(customFindPayload.items.every((item) => item.normalizedFields.faceToFaceCheck === true));

  const customList = await runCli(workspace, ["preset", "list"]);
  assert.match(customList.stdout, /black-self-use/);

  const duplicatedPreset = await runCli(workspace, [
    "preset",
    "duplicate",
    "gift-ready",
    "blue-gift",
    "--label",
    "蓝色送人",
    "--color",
    "蓝色"
  ]);
  assert.match(duplicatedPreset.stdout, /已复制 preset：gift-ready -> blue-gift/);

  const duplicatedShow = await runCli(workspace, ["preset", "show", "blue-gift", "--json"]);
  const duplicatedPayload = JSON.parse(duplicatedShow.stdout);
  assert.equal(duplicatedPayload.source, "custom");
  assert.equal(duplicatedPayload.label, "蓝色送人");
  assert.equal(duplicatedPayload.options.color, "蓝色");
  assert.equal(duplicatedPayload.options.accessories, "full");

  const updatedPreset = await runCli(workspace, [
    "preset",
    "update",
    "black-self-use",
    "--summary",
    "更新后的黑色自用模板",
    "--battery",
    "91+",
    "--accessories",
    "full"
  ]);
  assert.match(updatedPreset.stdout, /已更新自定义 preset：black-self-use/);

  const updatedShow = await runCli(workspace, ["preset", "show", "black-self-use", "--json"]);
  const updatedPayload = JSON.parse(updatedShow.stdout);
  assert.equal(updatedPayload.summary, "更新后的黑色自用模板");
  assert.equal(updatedPayload.options.battery, "91+");
  assert.equal(updatedPayload.options.accessories, "full");

  const clearedPreset = await runCli(workspace, [
    "preset",
    "update",
    "black-self-use",
    "--clear",
    "color,capacity"
  ]);
  assert.match(clearedPreset.stdout, /已更新自定义 preset：black-self-use/);

  const clearedShow = await runCli(workspace, ["preset", "show", "black-self-use", "--json"]);
  const clearedPayload = JSON.parse(clearedShow.stdout);
  assert.equal(clearedPayload.options.color, undefined);
  assert.equal(clearedPayload.options.capacity, undefined);

  const customExport = await runCli(workspace, ["preset", "export", "black-self-use", "--json"]);
  const customExportPayload = JSON.parse(customExport.stdout);
  assert.equal(customExportPayload.type, "xianyu-buyer-presets");
  assert.ok(customExportPayload.filePath.endsWith(".json"));
  assert.ok(customExportPayload.presets["black-self-use"]);

  const exportAll = await runCli(workspace, ["preset", "export", "all", "--json"]);
  const exportAllPayload = JSON.parse(exportAll.stdout);
  assert.ok(exportAllPayload.presets["black-self-use"]);

  const customRemove = await runCli(workspace, ["preset", "remove", "black-self-use"]);
  assert.match(customRemove.stdout, /已删除自定义 preset：black-self-use/);

  const duplicateRemove = await runCli(workspace, ["preset", "remove", "blue-gift"]);
  assert.match(duplicateRemove.stdout, /已删除自定义 preset：blue-gift/);

  await assert.rejects(
    () => runCli(workspace, ["preset", "show", "black-self-use"]),
    (error) => error?.code === "E_PRESET_NOT_FOUND"
  );

  const importBack = await runCli(workspace, ["preset", "import", exportAllPayload.filePath, "--json"]);
  const importBackPayload = JSON.parse(importBack.stdout);
  assert.equal(importBackPayload.imported, 2);

  const importedShow = await runCli(workspace, ["preset", "show", "black-self-use", "--json"]);
  const importedShowPayload = JSON.parse(importedShow.stdout);
  assert.equal(importedShowPayload.source, "custom");
  assert.equal(importedShowPayload.options.color, undefined);

  const importedDuplicateShow = await runCli(workspace, ["preset", "show", "blue-gift", "--json"]);
  const importedDuplicatePayload = JSON.parse(importedDuplicateShow.stdout);
  assert.equal(importedDuplicatePayload.source, "custom");
  assert.equal(importedDuplicatePayload.options.color, "蓝色");

  const validatePreset = await runCli(workspace, [
    "preset",
    "validate",
    "self-use",
    "iPhone 15",
    "--json"
  ]);
  const validatePayload = JSON.parse(validatePreset.stdout);
  assert.equal(validatePayload.preset.key, "safe-buy");
  assert.equal(validatePayload.keyword, "iPhone 15");
  assert.equal(validatePayload.mode, "find");
  assert.ok(validatePayload.counts.raw >= validatePayload.counts.filtered);
  assert.ok(validatePayload.counts.filtered >= validatePayload.counts.assessed);
  assert.ok(["narrow", "balanced", "broad", "too-strict-fields", "too-strict-assessment", "no-results"].includes(validatePayload.verdict.key));
  assert.ok(Array.isArray(validatePayload.suggestions));
  assert.ok(validatePayload.suggestions.length >= 1);

  const lintPreset = await runCli(workspace, [
    "preset",
    "lint",
    "just-listed",
    "iPhone 15",
    "--mode",
    "latest",
    "--json"
  ]);
  const lintPayload = JSON.parse(lintPreset.stdout);
  assert.equal(lintPayload.preset.key, "fresh-watch");
  assert.equal(lintPayload.mode, "latest");
  assert.ok(lintPayload.counts.raw >= lintPayload.counts.filtered);

  const strictValidate = await runCli(workspace, [
    "preset",
    "validate",
    "gift-ready",
    "iPhone 15",
    "--color",
    "蓝色",
    "--json"
  ]);
  const strictValidatePayload = JSON.parse(strictValidate.stdout);
  assert.ok(strictValidatePayload.suggestions.some((text) => text.includes("color") || text.includes("颜色")));
  assert.ok(strictValidatePayload.commandSuggestions.some((item) => item.command.includes("preset duplicate gift-ready gift-ready-relaxed")));
  assert.ok(strictValidatePayload.commandSuggestions.some((item) => item.command.includes("--clear color") || item.command.includes("--accessories included")));
  assert.ok(Array.isArray(strictValidatePayload.relaxationPlans));
  assert.ok(strictValidatePayload.relaxationPlans.length >= 2);
  assert.match(strictValidatePayload.relaxationPlans[0].label, /方案 A/);
  assert.match(strictValidatePayload.relaxationPlans[1].label, /方案 B/);
  assert.ok(strictValidatePayload.relaxationPlans[0].counts.filtered >= strictValidatePayload.counts.filtered);
  assert.ok(strictValidatePayload.relaxationPlans[1].counts.filtered >= strictValidatePayload.relaxationPlans[0].counts.filtered);
  assert.ok(strictValidatePayload.relaxationPlans.every((item) => item.command.includes("preset duplicate gift-ready")));
  assert.ok(strictValidatePayload.relaxationPlans.every((item) => typeof item.summary === "string" && item.summary.length > 0));

  const strictValidateText = await runCli(workspace, [
    "preset",
    "validate",
    "gift-ready",
    "iPhone 15",
    "--color",
    "蓝色"
  ]);
  assert.match(strictValidateText.stdout, /放宽方案对比/);
  assert.match(strictValidateText.stdout, /方案 A/);
  assert.match(strictValidateText.stdout, /方案 B/);
});

test("buyer ranking commands support structured battery, accessories, recommendation, risk, and latest-hour filters", async () => {
  const workspace = setupWorkspace("buyer-filters");

  const filteredFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--capacity",
    "128G",
    "--version",
    "国行",
    "--color",
    "black",
    "--repair-history",
    "none",
    "--min-battery",
    "90",
    "--top",
    "5",
    "--json"
  ]);
  const findPayload = JSON.parse(filteredFind.stdout);
  assert.equal(findPayload.items.length, 2);
  assert.ok(findPayload.items.every((item) => item.normalizedFields.capacity === "128G"));
  assert.ok(findPayload.items.every((item) => item.normalizedFields.version === "国行"));
  assert.ok(findPayload.items.every((item) => item.normalizedFields.color === "黑色"));
  assert.ok(findPayload.items.every((item) => item.normalizedFields.repairHistory === "none"));
  assert.ok(findPayload.items.every((item) => item.normalizedFields.batteryHealth >= 90));
  assert.doesNotMatch(findPayload.items.map((item) => item.itemId).join(","), /ip15-128-black-risk/);

  const filteredCheap = await runCli(workspace, [
    "cheap",
    "iPhone 15",
    "--capacity",
    "128",
    "--version",
    "cn",
    "--color",
    "蓝色",
    "--repair-history",
    "无维修",
    "--min-battery",
    "92",
    "--face-to-face",
    "--top",
    "5",
    "--json"
  ]);
  const cheapPayload = JSON.parse(filteredCheap.stdout);
  assert.equal(cheapPayload.items.length, 1);
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.capacity === "128G"));
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.version === "国行"));
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.color === "蓝色"));
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.repairHistory === "none"));
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.batteryHealth >= 92));
  assert.ok(cheapPayload.items.every((item) => item.normalizedFields.faceToFaceCheck === true));

  const strictFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--capacity",
    "128G",
    "--battery",
    "91",
    "--accessories",
    "box",
    "--top",
    "5",
    "--json"
  ]);
  const strictFindPayload = JSON.parse(strictFind.stdout);
  assert.equal(strictFindPayload.items.length, 1);
  assert.equal(strictFindPayload.items[0].itemId, "ip15-128-black-a");
  assert.equal(strictFindPayload.items[0].normalizedFields.batteryHealth, 91);
  assert.equal(strictFindPayload.items[0].normalizedFields.accessories, "box");

  const rangeCheap = await runCli(workspace, [
    "cheap",
    "iPhone 15",
    "--battery",
    "90-92",
    "--accessories",
    "full",
    "--face-to-face",
    "--top",
    "5",
    "--json"
  ]);
  const rangeCheapPayload = JSON.parse(rangeCheap.stdout);
  assert.ok(rangeCheapPayload.items.length >= 1);
  assert.ok(rangeCheapPayload.items.every((item) => item.normalizedFields.batteryHealth >= 90 && item.normalizedFields.batteryHealth <= 92));
  assert.ok(rangeCheapPayload.items.every((item) => item.normalizedFields.accessories === "full"));

  const includedFind = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--battery",
    "93+",
    "--accessories",
    "included",
    "--top",
    "5",
    "--json"
  ]);
  const includedFindPayload = JSON.parse(includedFind.stdout);
  assert.ok(includedFindPayload.items.length >= 1);
  assert.ok(includedFindPayload.items.every((item) => item.normalizedFields.batteryHealth >= 93));
  assert.ok(includedFindPayload.items.every((item) => ["full", "included", "box", "cable"].includes(item.normalizedFields.accessories)));

  const filteredByAssessment = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--price-level",
    "暂无法可靠判断",
    "--recommendation",
    "继续观察",
    "--top",
    "5",
    "--json"
  ]);
  const filteredByAssessmentPayload = JSON.parse(filteredByAssessment.stdout);
  assert.ok(filteredByAssessmentPayload.items.length >= 1);
  assert.ok(filteredByAssessmentPayload.items.every((item) => item.priceLevel === "暂无法可靠判断"));
  assert.ok(filteredByAssessmentPayload.items.every((item) => item.recommendation === "继续观察"));

  const filteredLatestByRecommendation = await runCli(workspace, [
    "latest",
    "iPhone 15",
    "--recommendation",
    "谨慎购买",
    "--top",
    "5",
    "--json"
  ]);
  const filteredLatestByRecommendationPayload = JSON.parse(filteredLatestByRecommendation.stdout);
  assert.ok(filteredLatestByRecommendationPayload.items.length >= 1);
  assert.ok(filteredLatestByRecommendationPayload.items.every((item) => item.recommendation === "谨慎购买"));

  const riskyOnly = await runCli(workspace, [
    "cheap",
    "iPhone 15",
    "--risk-level",
    "high",
    "--top",
    "5",
    "--json"
  ]);
  const riskyOnlyPayload = JSON.parse(riskyOnly.stdout);
  assert.ok(riskyOnlyPayload.items.length >= 1);
  assert.ok(riskyOnlyPayload.items.every((item) => item.riskFlags.some((flag) => flag.level === "high")));

  const saferOnly = await runCli(workspace, [
    "find",
    "iPhone 15",
    "--max-risk-level",
    "medium",
    "--top",
    "5",
    "--json"
  ]);
  const saferOnlyPayload = JSON.parse(saferOnly.stdout);
  assert.ok(saferOnlyPayload.items.length >= 1);
  assert.ok(saferOnlyPayload.items.every((item) => item.riskFlags.every((flag) => flag.level !== "high" && flag.level !== "critical")));

  const filteredLatest = await runCli(workspace, [
    "latest",
    "iPhone 15",
    "--hours",
    "2",
    "--now",
    "2026-03-15T13:00:00.000Z",
    "--top",
    "5",
    "--json"
  ]);
  const latestPayload = JSON.parse(filteredLatest.stdout);
  assert.equal(latestPayload.items.length, 1);
  assert.equal(latestPayload.items[0].itemId, "ip15-128-black-risk");
});

test("watch workflow persists and reports latest diff", async () => {
  const workspace = setupWorkspace("watch-flow");

  const addOutput = await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4500", "--fresh-hours", "24", "--alert-score", "45"]);
  assert.match(addOutput.stdout, /\u5df2\u521b\u5efa watch #1/);

  const listOutput = await runCli(workspace, ["watch", "list"]);
  assert.match(listOutput.stdout, /\u65b0\u53d1\u7a97\u53e3\uff1a24h/);
  assert.match(listOutput.stdout, /\u544a\u8b66\u9608\u503c\uff1a45/);

  const runOutput = await runCli(workspace, ["watch", "run", "--id", "1"]);
  assert.match(runOutput.stdout, /watch #1/);
  assert.match(runOutput.stdout, /\u8fd0\u884c\u5b8c\u6210/);
  assert.match(runOutput.stdout, /\u9ad8\u4f18\u5148\u7ea7\u5019\u9009/);
  assert.match(runOutput.stdout, /\u76d1\u63a7\u4f18\u5148\u7ea7/);
  assert.match(runOutput.stdout, /\u9996\u6b21\u8fdb\u5165\u76d1\u63a7/);

  const diffOutput = await runCli(workspace, ["watch", "diff", "1"]);
  assert.match(diffOutput.stdout, /\u6700\u8fd1\u5dee\u5f02/);
  assert.match(diffOutput.stdout, /\u8fd0\u884c\u65f6\u95f4\uff1a/);
  assert.match(diffOutput.stdout, /\u9ad8\u4f18\u5148\u7ea7\u5019\u9009/);
  assert.match(diffOutput.stdout, /\u76d1\u63a7\u4f18\u5148\u7ea7/);

  const alertOutput = await runCli(workspace, ["watch", "alert", "1"]);
  assert.match(alertOutput.stdout, /\u544a\u8b66\u5217\u8868/);
  assert.match(alertOutput.stdout, /\u76d1\u63a7\u4f18\u5148\u7ea7\uff1a/);
  assert.match(alertOutput.stdout, /\u7b49\u7ea7\uff1a/);
  assert.match(alertOutput.stdout, /\u4e0a\u67b6\u65f6\u6548\uff1a/);
  assert.match(alertOutput.stdout, /\u5386\u53f2\u4ef7\u683c\uff1a/);
  assert.match(alertOutput.stdout, /\u5b66\u4e60\u4fe1\u53f7\uff1a/);
});

test("watch poll returns only newly created notifications", async () => {
  const workspace = setupWorkspace("watch-poll-flow");
  const sourceFile = path.join(workspace, "data", "manual-items.json");
  const importFile = path.join(workspace, "data", "watch-poll-import.json");
  const catalogV1 = [];
  const catalogV2 = [
    {
      itemId: "poll-1",
      url: "https://example.com/poll-1",
      title: "iPhone 15 128G 国行 黑色",
      price: 4399,
      description: "支持当面验机，电池92，无拆无修，图片齐。",
      publishTime: "2026-03-16T06:00:00.000Z",
      sellerName: "轮询卖家",
      imageCount: 8,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "黑色",
        version: "国行",
        batteryHealth: 92,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "full",
        faceToFaceCheck: true
      }
    }
  ];

  fs.writeFileSync(importFile, JSON.stringify(catalogV1, null, 2));
  await runCli(workspace, ["import", "catalog", importFile]);
  await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4500", "--capacity", "128G", "--version", "国行", "--battery", "90+"]);

  const emptyPoll = await runCli(workspace, ["watch", "poll", "--id", "1"]);
  assert.match(emptyPoll.stdout, /自动巡检结果/);
  assert.match(emptyPoll.stdout, /新提醒：0/);

  fs.writeFileSync(sourceFile, JSON.stringify(catalogV2, null, 2));

  const filledPoll = await runCli(workspace, ["watch", "poll", "--id", "1"]);
  assert.match(filledPoll.stdout, /新提醒：1/);
  assert.match(filledPoll.stdout, /poll-1/);

  const secondPoll = await runCli(workspace, ["watch", "poll", "--id", "1"]);
  assert.match(secondPoll.stdout, /新提醒：0/);
});

test("want subscribe creates a filtered watch and emits a first-hit notification when matching stock appears", async () => {
  const workspace = setupWorkspace("want-subscribe-flow");
  const sourceFile = path.join(workspace, "data", "manual-items.json");
  const importFile = path.join(workspace, "data", "want-subscribe-import.json");
  const catalogV1 = [
    {
      itemId: "sub-1",
      url: "https://example.com/sub-1",
      title: "iPhone 15 128G 国行 黑色",
      price: 4699,
      description: "支持当面验机，电池89，无拆无修，图片齐。",
      publishTime: "2026-03-16T03:00:00.000Z",
      sellerName: "订阅卖家",
      imageCount: 7,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "黑色",
        version: "国行",
        batteryHealth: 89,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "included",
        faceToFaceCheck: true
      }
    }
  ];
  const catalogV2 = [
    {
      ...catalogV1[0],
      price: 4499,
      description: "支持当面验机，电池91，无拆无修，图片齐。",
      publishTime: "2026-03-16T04:30:00.000Z",
      normalizedFields: {
        ...catalogV1[0].normalizedFields,
        batteryHealth: 91
      }
    }
  ];

  fs.writeFileSync(importFile, JSON.stringify(catalogV1, null, 2));
  await runCli(workspace, ["import", "catalog", importFile]);

  const subscribeOutput = await runCli(workspace, [
    "want",
    "subscribe",
    "iPhone 15",
    "--budget",
    "4500",
    "--capacity",
    "128G",
    "--version",
    "国行",
    "--battery",
    "90+"
  ]);
  assert.match(subscribeOutput.stdout, /已创建订阅 watch #1/);
  assert.match(subscribeOutput.stdout, /当前符合候选：0/);

  const watchListJson = await runCli(workspace, ["watch", "list", "--json"]);
  const watchTasks = JSON.parse(watchListJson.stdout);
  assert.equal(watchTasks.length, 1);
  assert.equal(watchTasks[0].source, "want");
  assert.equal(watchTasks[0].filters.capacity, "128G");
  assert.equal(watchTasks[0].filters.version, "国行");
  assert.equal(watchTasks[0].filters.battery, "90+");

  await runCli(workspace, ["watch", "run", "--id", "1"]);
  const firstStatus = await runCli(workspace, ["status"]);
  assert.match(firstStatus.stdout, /unread notifications: 0/);

  fs.writeFileSync(sourceFile, JSON.stringify(catalogV2, null, 2));
  const secondRun = await runCli(workspace, ["watch", "run", "--id", "1"]);
  assert.match(secondRun.stdout, /新提醒：1/);

  const notifyOutput = await runCli(workspace, ["notify", "list", "--unread"]);
  assert.match(notifyOutput.stdout, /提醒列表/);
  assert.match(notifyOutput.stdout, /sub-1/);
  assert.match(notifyOutput.stdout, /结论：/);
  assert.match(notifyOutput.stdout, /首次进入告警列表|首次进入监控|今天新发/);

  const secondStatus = await runCli(workspace, ["status"]);
  assert.match(secondStatus.stdout, /unread notifications: 1/);
});

test("notify read marks a reminder as handled", async () => {
  const workspace = setupWorkspace("notify-read-flow");
  const sourceFile = path.join(workspace, "data", "manual-items.json");
  const importFile = path.join(workspace, "data", "notify-read-import.json");
  const catalogV1 = [];
  const catalogV2 = [
    {
      itemId: "notify-1",
      url: "https://example.com/notify-1",
      title: "iPhone 15 128G 国行 黑色",
      price: 4399,
      description: "支持当面验机，电池92，无拆无修，图片齐。",
      publishTime: "2026-03-16T05:00:00.000Z",
      sellerName: "提醒卖家",
      imageCount: 8,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "黑色",
        version: "国行",
        batteryHealth: 92,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "full",
        faceToFaceCheck: true
      }
    }
  ];

  fs.writeFileSync(importFile, JSON.stringify(catalogV1, null, 2));
  await runCli(workspace, ["import", "catalog", importFile]);
  await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4500", "--capacity", "128G", "--version", "国行", "--battery", "90+"]);
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  fs.writeFileSync(sourceFile, JSON.stringify(catalogV2, null, 2));
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  const notificationsJson = await runCli(workspace, ["notify", "list", "--json"]);
  const notifications = JSON.parse(notificationsJson.stdout);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].status, "unread");
  assert.match(notifications[0].brief, /优先联系|继续观察|谨慎购买/);

  const detailOutput = await runCli(workspace, ["notify", "show", String(notifications[0].id)]);
  assert.match(detailOutput.stdout, /提醒 #1/);
  assert.match(detailOutput.stdout, /一眼结论：/);
  assert.match(detailOutput.stdout, /为什么值得看：/);
  assert.match(detailOutput.stdout, /主要风险：/);
  assert.match(detailOutput.stdout, /下一步命令/);
  assert.match(detailOutput.stdout, /assess notify-1/);
  assert.match(detailOutput.stdout, /save notify-1/);

  const readOutput = await runCli(workspace, ["notify", "read", String(notifications[0].id)]);
  assert.match(readOutput.stdout, /已标记提醒 #1 为已读/);

  const unreadOutput = await runCli(workspace, ["notify", "list", "--unread"]);
  assert.match(unreadOutput.stdout, /当前没有未处理的提醒/);

  const statusOutput = await runCli(workspace, ["status"]);
  assert.match(statusOutput.stdout, /unread notifications: 0/);
});

test("notify list supports top limit", async () => {
  const workspace = setupWorkspace("notify-top-flow");
  const sourceFile = path.join(workspace, "data", "manual-items.json");
  const importFile = path.join(workspace, "data", "notify-top-import.json");
  const catalogV1 = [];
  const catalogV2 = [
    {
      itemId: "notify-top-1",
      url: "https://example.com/notify-top-1",
      title: "iPhone 15 128G 国行 黑色",
      price: 4399,
      description: "支持当面验机，电池92，无拆无修，图片齐。",
      publishTime: "2026-03-16T05:00:00.000Z",
      sellerName: "提醒卖家1",
      imageCount: 8,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "黑色",
        version: "国行",
        batteryHealth: 92,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "full",
        faceToFaceCheck: true
      }
    },
    {
      itemId: "notify-top-2",
      url: "https://example.com/notify-top-2",
      title: "iPhone 15 128G 国行 蓝色",
      price: 4499,
      description: "支持当面验机，电池91，无拆无修，图片齐。",
      publishTime: "2026-03-16T05:30:00.000Z",
      sellerName: "提醒卖家2",
      imageCount: 8,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "蓝色",
        version: "国行",
        batteryHealth: 91,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "included",
        faceToFaceCheck: true
      }
    }
  ];

  fs.writeFileSync(importFile, JSON.stringify(catalogV1, null, 2));
  await runCli(workspace, ["import", "catalog", importFile]);
  await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4600", "--capacity", "128G", "--version", "国行", "--battery", "90+"]);
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  fs.writeFileSync(sourceFile, JSON.stringify(catalogV2, null, 2));
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  const topOneJson = await runCli(workspace, ["notify", "list", "--json", "--top", "1"]);
  const topOne = JSON.parse(topOneJson.stdout);
  assert.equal(topOne.length, 1);
  assert.equal(topOne[0].itemId, "notify-top-1");

  const summaryOutput = await runCli(workspace, ["notify", "summary", "--unread"]);
  assert.match(summaryOutput.stdout, /提醒简报/);
  assert.match(summaryOutput.stdout, /按 watch 汇总/);
  assert.match(summaryOutput.stdout, /按结论汇总/);
  assert.match(summaryOutput.stdout, /#1/);
});

test("watch alerts reflect price history after a second run price drop", async () => {
  const workspace = setupWorkspace("watch-history");
  const sourceFile = path.join(workspace, "data", "manual-items.json");
  const importFile = path.join(workspace, "data", "watch-history-import.json");
  const catalogV1 = [
    {
      itemId: "hist-1",
      url: "https://example.com/hist-1",
      title: "iPhone 15 128G 国行 黑色",
      price: 4699,
      description: "支持当面验机，电池95，无拆无修，图片齐。",
      publishTime: "2026-03-16T02:00:00.000Z",
      sellerName: "历史卖家",
      imageCount: 8,
      sourceType: "manual",
      normalizedFields: {
        brand: "Apple",
        model: "iPhone 15",
        capacity: "128G",
        color: "黑色",
        version: "国行",
        batteryHealth: 95,
        repairHistory: "none",
        screenCondition: "良好",
        accessories: "included",
        faceToFaceCheck: true
      }
    }
  ];
  const catalogV2 = [
    {
      ...catalogV1[0],
      price: 4499
    }
  ];

  fs.writeFileSync(importFile, JSON.stringify(catalogV1, null, 2));
  await runCli(workspace, ["import", "catalog", importFile]);
  await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4800", "--fresh-hours", "48", "--alert-score", "40"]);
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  fs.writeFileSync(sourceFile, JSON.stringify(catalogV2, null, 2));
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  const alertOutput = await runCli(workspace, ["watch", "alert", "1"]);
  assert.match(alertOutput.stdout, /\u8f83\u4e0a\u6b21\u964d 200/);
  assert.match(alertOutput.stdout, /\u5f53\u524d\u5904\u4e8e\u5386\u53f2\u4f4e\u4f4d/);
  assert.match(alertOutput.stdout, /\u76d1\u63a7\u4f18\u5148\u7ea7\uff1a/);
  assert.match(alertOutput.stdout, /\u5b66\u4e60\u4fe1\u53f7\uff1a/);
});

test("watch review records feedback and stats summarize alert quality", async () => {
  const workspace = setupWorkspace("watch-feedback");

  await runCli(workspace, ["watch", "add", "iPhone 15", "--max-price", "4500", "--fresh-hours", "24", "--alert-score", "45"]);
  await runCli(workspace, ["watch", "run", "--id", "1"]);

  const reviewHitOutput = await runCli(workspace, [
    "watch",
    "review",
    "1",
    "ip15-128-black-a",
    "--result",
    "deal",
    "--reasons",
    "price-good,seller-responsive",
    "--evidence",
    "serial-number,inspection-report",
    "--note",
    "当晚联系并成交"
  ]);
  assert.match(reviewHitOutput.stdout, /\u5df2\u8bb0\u5f55 watch #1 \u7684\u590d\u76d8/);
  assert.match(reviewHitOutput.stdout, /ip15-128-black-a -> \u5df2\u6210\u4ea4/);
  assert.match(reviewHitOutput.stdout, /\u539f\u56e0\uff1a\u4ef7\u683c\u786e\u5b9e\u5408\u9002/);
  assert.match(reviewHitOutput.stdout, /\u6838\u9a8c\uff1a\u62ff\u5230\u5e8f\u5217\u53f7\/IMEI/);

  const reviewMissOutput = await runCli(workspace, [
    "watch",
    "review",
    "1",
    "ip15-128-black-risk",
    "--result",
    "seller-risk",
    "--reasons",
    "seller-slow,verification-failed",
    "--evidence",
    "battery-page",
    "--note",
    "描述太少"
  ]);
  assert.match(reviewMissOutput.stdout, /ip15-128-black-risk -> \u5356\u5bb6\u4e0d\u9760\u8c31/);

  const alertOutput = await runCli(workspace, ["watch", "alert", "1"]);
  assert.match(alertOutput.stdout, /\u5b66\u4e60\u8bf4\u660e\uff1a/);
  assert.match(alertOutput.stdout, /\u590d\u76d8\uff1a\u5df2\u6210\u4ea4|\u590d\u76d8\uff1a\u5356\u5bb6\u4e0d\u9760\u8c31/);
  assert.match(alertOutput.stdout, /\u539f\u56e0\u6807\u7b7e\uff1a/);
  assert.match(alertOutput.stdout, /\u6838\u9a8c\u6750\u6599\uff1a/);
  assert.match(alertOutput.stdout, /\u5907\u6ce8\uff1a/);

  const statsOutput = await runCli(workspace, ["watch", "stats", "1"]);
  assert.match(statsOutput.stdout, /\u590d\u76d8\u7edf\u8ba1/);
  assert.match(statsOutput.stdout, /\u6210\u4ea4\uff1a1/);
  assert.match(statsOutput.stdout, /\u5356\u5bb6\u4e0d\u9760\u8c31\uff1a1/);
  assert.match(statsOutput.stdout, /\u6210\u4ea4\u7387\uff1a50%/);
  assert.match(statsOutput.stdout, /\u6b63\u5411\u4fe1\u53f7\uff1a/);
  assert.match(statsOutput.stdout, /\u566a\u58f0\u4fe1\u53f7\uff1a/);
  assert.match(statsOutput.stdout, /\u9ad8\u9891\u539f\u56e0\uff1a/);
  assert.match(statsOutput.stdout, /\u9ad8\u9891\u6838\u9a8c\uff1a/);
  assert.match(statsOutput.stdout, /\u4ef7\u683c\u786e\u5b9e\u5408\u9002/);
  assert.match(statsOutput.stdout, /\u5e8f\u5217\u53f7\/\u9a8c\u673a\u4e0d\u8fc7/);
  assert.match(statsOutput.stdout, /\u62ff\u5230\u5e8f\u5217\u53f7\/IMEI/);
  assert.match(statsOutput.stdout, /ip15-128-black-a/);
  assert.match(statsOutput.stdout, /ip15-128-black-risk/);
});

test("manual import command activates manual source and serves imported items", async () => {
  const workspace = setupWorkspace("manual-flow");
  const importFile = path.join(workspace, "data", "manual-items.example.json");

  const importOutput = await runCli(workspace, ["import", "catalog", importFile]);
  assert.match(importOutput.stdout, /\u5df2\u5bfc\u5165 1 \u6761\u5546\u54c1/);
  assert.match(importOutput.stdout, /\u5e76\u5df2\u5207\u6362\u5230 manual \u6a21\u5f0f/);

  const sourceOutput = await runCli(workspace, ["source", "show"]);
  assert.match(sourceOutput.stdout, /mode: manual/);

  const searchOutput = await runCli(workspace, ["search", "iPhone 15"]);
  assert.match(searchOutput.stdout, /your-item-id/);
});

test("source snapshot commands expose latest real payload captures", async () => {
  const workspace = setupWorkspace("snapshot-flow");
  const runtimeDir = path.join(workspace, ".xianyu-cli");
  const snapshotDir = path.join(runtimeDir, "real-snapshots");
  fs.mkdirSync(snapshotDir, { recursive: true });
  const snapshotPath = path.join(snapshotDir, "search-iphone-15-test.txt");
  fs.writeFileSync(snapshotPath, JSON.stringify({ items: [{ itemId: "live-1", title: "iPhone 15" }] }, null, 2));
  fs.writeFileSync(path.join(snapshotDir, "manifest.json"), JSON.stringify([
    {
      kind: "search",
      ref: "iphone 15",
      filePath: snapshotPath,
      savedAt: "2026-03-16T06:00:00.000Z",
      mode: "live"
    }
  ], null, 2));

  const snapshotsOutput = await runCli(workspace, ["source", "snapshots"]);
  assert.match(snapshotsOutput.stdout, /\u6700\u8fd1\u5feb\u7167/);
  assert.match(snapshotsOutput.stdout, /search \| iphone 15/);
  assert.match(snapshotsOutput.stdout, /status: - \| method: - \| count: -/);

  const latestOutput = await runCli(workspace, ["source", "latest"]);
  assert.match(latestOutput.stdout, /\u6700\u65b0\u5feb\u7167/);
  assert.match(latestOutput.stdout, /search/);
  assert.match(latestOutput.stdout, /"live-1"/);

  const parseLatestOutput = await runCli(workspace, ["source", "parse", "latest"]);
  assert.match(parseLatestOutput.stdout, /\u89e3\u6790\u7ed3\u679c/);
  assert.match(parseLatestOutput.stdout, /method: json/);
  assert.match(parseLatestOutput.stdout, /live-1/);

  const parseFileOutput = await runCli(workspace, ["source", "parse", "file", snapshotPath]);
  assert.match(parseFileOutput.stdout, /\u89e3\u6790\u6837\u672c/);
  assert.match(parseFileOutput.stdout, /iPhone 15/);
});
