// 經濟自我檢查腳本（tools/check/econ_check.cjs）：目前的 NUM 要全過；帳面摘要標得出異常。node test/tools/econ_check.test.cjs（npm test 也會跑）
const assert = require("assert"), { spawnSync } = require("../../tools/dev/child.cjs"), fs = require("fs"), os = require("os"), path = require("path");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const { ledgerCli, copyRules, fxRules, fxaQuietRules, npcArtRules, npcFiles } = require("../../tools/check/econ_check.cjs"); // 帳面不開子行程（每次開要重載 shared 1.3 秒）：直接呼叫，丟錯的話文字放 stderr
const runL = f => { try { const r = ledgerCli(f); return { status: r.status, stdout: r.stdout, stderr: "" }; } catch (e) { return { status: 1, stdout: "", stderr: String(e && e.message) }; } };
const run = args => args[0] === "--ledger" ? runL(args[1]) : spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "check", "econ_check.cjs")].concat(args), { encoding: "utf8", env: Object.assign({}, process.env, { ECON_CHECK_QUICK: "1" }) });
T("規則面：現在的 NUM 沒有「沒過」的項目（警告可以有）", () => { const r = run([]); assert.strictEqual(r.status, 0, r.stdout.slice(-1500)); assert.ok(/\d+ 項：\d+ 過、\d+ 警告、0 沒過/.test(r.stdout)); });
T("帳面：正常的帳沒有異常；吃緊、館債逾期、對帳差、莊家破產都會紅字", () => {
  const f = path.join(os.tmpdir(), "econ_" + process.pid + ".json"), W = 10000000000;
  const ok = { bankroll: 2e9, budget: 1e9, museum: 0, sea: 0, world: W, day: "2026-11-20", debt: { budget: 0, culture: 9e8, world: 0 }, led: { world: { stockBuy: 1000 } } };
  fs.writeFileSync(f, JSON.stringify(ok)); let r = run(["--ledger", f]); assert.strictEqual(r.status, 0, r.stdout); assert.ok(r.stdout.includes("沒有異常"));
  assert.ok(!r.stdout.includes("規則自我檢查"), "帳面模式不跑規則檢查（11-16 加速）");
  for (const [patch, re] of [[{ world: 100 }, /資金吃緊/], [{ cultureLate: 5 }, /逾期/], [{ bankroll: -1 }, /破產/], [{ bankroll: 1e6, budget: 1e6 }, /不夠還文化部館債/]]) {
    fs.writeFileSync(f, JSON.stringify(Object.assign({}, ok, patch))); r = run(["--ledger", f]); assert.strictEqual(r.status, 1); assert.ok(re.test(r.stdout), r.stdout);
  }
  fs.writeFileSync(f, JSON.stringify({ day: "2026-11-20", gap: 7, snap: { house: { bankroll: 1, budget: 1, museum: 0, sea: 0, world: W, debt: { budget: 0, culture: 0, world: 0 } } } })); r = run(["--ledger", f]); assert.ok(/對帳差不是 0/.test(r.stdout), r.stdout);
  fs.unlinkSync(f);
});
T("帳面：吃 econ-status 的輸出（ECON_HOUSE_JSON／ECON_REPORT_JSON 兩行），對帳差也看", () => {
  const f = path.join(os.tmpdir(), "econ2_" + process.pid + ".txt"), NL = "\n", h = { bankroll: 2e9, budget: 1e9, museum: 0, sea: 0, world: 10000000000, day: "2026-11-20", debt: { budget: 0, culture: 9e8, world: 0 }, led: { world: {} } };
  const mk = gap => ["雜訊", "ECON_HOUSE_JSON " + JSON.stringify(h), "ECON_REPORT_JSON " + JSON.stringify({ day: "2026-11-20", gap, house: h }), ""].join(NL);
  fs.writeFileSync(f, mk(0)); let r = run(["--ledger", f]); assert.strictEqual(r.status, 0, r.stdout); assert.ok(r.stdout.includes("對帳差 0"));
  fs.writeFileSync(f, mk(12)); r = run(["--ledger", f]); assert.strictEqual(r.status, 1); assert.ok(/對帳差不是 0/.test(r.stdout)); fs.unlinkSync(f);
});
T("帳面：econ-status 的 base64 分行輸出（行前有時間、中間夾別的字）接得回來；少壹行會說被截斷", () => {
  const f = path.join(os.tmpdir(), "econ3_" + process.pid + ".txt"), NL = "\n", h = { bankroll: 2e9, budget: 1e9, museum: 0, sea: 0, world: 10000000000, day: "2026-11-20", debt: { budget: 0, culture: 9e8, world: 0 }, led: { world: { stockBuy: 1 } }, pad: "x".repeat(900) };
  const enc = (kind, o) => { const b = Buffer.from(JSON.stringify(o)).toString("base64"), n = Math.ceil(b.length / 160), L = []; for (let i = 0; i < n; i++) L.push("2026-11-14T10:00:0" + (i % 10) + "Z ECON_B64 " + kind + " " + (i + 1) + "/" + n + " " + b.slice(i * 160, (i + 1) * 160)); return L; };
  fs.writeFileSync(f, ["Run stuff", ...enc("H", h), "中間的別的字", ...enc("R", { day: "2026-11-20", gap: 0, house: h }), ""].join(NL));
  let r = run(["--ledger", f]); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(r.stdout.includes("對帳差 0"));
  const lines = fs.readFileSync(f, "utf8").split(NL); fs.writeFileSync(f, lines.filter(l => !l.includes("ECON_B64 H 2/")).join(NL));
  r = run(["--ledger", f]); assert.notStrictEqual(r.status, 0); assert.ok(/少了幾行/.test(r.stdout + r.stderr), r.stdout + r.stderr); fs.unlinkSync(f);
});
T("帳面：econ-status 的 hex 輸出（行前有時間、結尾有「.」）接得回來；少一行、被遮成 ***、檢查碼對不上都會明講；已知的過渡期假差額不紅字", () => {
  const { econCrc } = require("../../tools/fb/fb_task.cjs"), f = path.join(os.tmpdir(), "econ4_" + process.pid + ".txt"), NL = "\n", W = 10000000000;
  const h = { bankroll: 2e9, budget: 1e9, museum: 0, sea: 0, world: W + 764291250, day: "2026-11-20", debt: { budget: 0, culture: 9e8, world: 0 }, led: { world: { stockBuy: 1 } }, pad: "x".repeat(700) };
  const enc = (kind, o) => { const b = Buffer.from(JSON.stringify(o)).toString("hex"), n = Math.ceil(b.length / 120), L = []; for (let i = 0; i < n; i++) L.push("2026-11-14T10:00:0" + (i % 10) + "Z ECON_HEX " + kind + " " + (i + 1) + "/" + n + " " + b.length + " " + econCrc(b) + " " + b.slice(i * 120, (i + 1) * 120) + " ."); return L; };
  const mk = gap => ["Run", ...enc("H", h), "別的字", ...enc("R", { day: "2026-11-14", gap, house: h }), ""].join(NL);
  fs.writeFileSync(f, mk(-764291250)); let r = run(["--ledger", f]); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(r.stdout.includes("已知的過渡期假差額"), r.stdout);
  fs.writeFileSync(f, mk(-5)); r = run(["--ledger", f]); assert.strictEqual(r.status, 1); assert.ok(/對帳差不是 0/.test(r.stdout));
  const good = mk(0).split(NL);
  fs.writeFileSync(f, good.filter(l => !l.includes("ECON_HEX H 2/")).join(NL)); r = run(["--ledger", f]); assert.ok(/少了幾行/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  fs.writeFileSync(f, good.map(l => (l.includes("ECON_HEX H 1/") ? l.replace(/ [0-9a-f]{20}/, " ***") : l)).join(NL)); r = run(["--ledger", f]); assert.ok(/\*\*\*|遮/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  fs.writeFileSync(f, good.map(l => (l.includes("ECON_HEX H 1/") ? l.replace(/ [0-9a-f]{120} \./, " " + "0".repeat(120) + " .") : l)).join(NL)); r = run(["--ledger", f]); assert.ok(/檢查碼對不上/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  fs.unlinkSync(f);
});
T("旅客花的錢（翊文 12-24）：兩週一幅珍藏過；一週一幅黃字不擋；每天一幅紅字；合計上限太高，最多的一天要紅", () => {
  const G = require("../load_shared.cjs").load({ __realMoney: true }), npcs = npcFiles(), add = n => new Date(Date.parse("2027-03-01") + n * 864e5).toISOString().slice(0, 10);
  // 假的四週：每天三幅，尋常、少見輪流；every 天有一幅珍藏
  const mk = every => { const o = {}; for (let d = -10; d < 28; d++) for (let k = 0; k < 3; k++) o[`t/${d}_${k}`] = Object.assign({ date: add(d), title: "測試" }, (d + k) % 2 ? { frame: "gold" } : { frame: "wood" }, k === 0 && d >= 0 && every && d % every === 0 ? { rarity: 2 } : {}); return o; };
  const run = every => npcArtRules(G, mk(every), npcs).map(r => r[1]);
  assert.deepStrictEqual(run(0), [true, true, true]); assert.deepStrictEqual(run(14), [true, true, true]);
  const lv = every => { const r = npcArtRules(G, mk(every), npcs)[0]; return r[1] ? "過" : r[3]; }; // 沒過的時候：warn 只是黃字，fail 才擋
  assert.strictEqual(lv(14), "過"); assert.strictEqual(lv(7), "warn", "一週一幅：先警告，不擋每天的內容"); assert.strictEqual(lv(1), "fail", "每天一幅：要紅");
  assert.ok(/28 幅/.test(npcArtRules(G, mk(1), npcs)[0][2]));
  const lone = mk(1); for (const w of Object.values(lone)) if (w.rarity) w.rarity = 3; assert.ok(/最後 28 天 0 幅/.test(npcArtRules(G, lone, npcs)[0][2]), "孤品旅客買不起，不算");
  assert.ok(!/架上 0（/.test(npcArtRules(G, mk(0), npcs)[0][2]), "架上到期、旅客帶走的也要算進來");
  const v = G.NUM.art.npcBuyDay; G.NUM.art.npcBuyDay = 1.4e7; const top = npcArtRules(G, mk(0), npcs)[1]; assert.ok(top[1] === false && top[3] === undefined, "最多的一天超過 3 倍要紅（沒寫等級就是紅字）");
  G.NUM.art.npcBuyDay = 1.1e7; assert.strictEqual(run(0)[2], false, "太低：拍賣買不起珍藏"); G.NUM.art.npcBuyDay = v;
  assert.deepStrictEqual(npcArtRules(G, {}, npcs).map(r => r[1]), [true, true, true], "沒有登記的畫不會壞");
});
T("跟單的數字：現在的全過；抽成太高、minTrade 比 fracMin 小、不到一天的帳號、跟太多位都擋得下來", () => {
  const ok = { feePct: 10, maxFollow: 3, leadMin: 1000000, followMin: 10000, ageDays: 3, minTrade: 100, driftPct: 1, stopPct: 30, syncMin: 10 };
  const bad = patch => copyRules(Object.assign({}, ok, patch), 100).filter(r => !r[1]).length;
  assert.strictEqual(bad({}), 0);
  for (const patch of [{ feePct: 0 }, { feePct: 30 }, { minTrade: 50 }, { driftPct: 0 }, { followMin: 500 }, { leadMin: 5000 }, { ageDays: 0 }, { maxFollow: 20 }, { stopPct: 100 }, { syncMin: 60 }]) assert.ok(bad(patch) >= 1, JSON.stringify(patch));
});
T("外匯的數字：好的全過；價差太低、倍數太高、強平太緊、掛單太久、本金上限太大都看得出來", () => {
  const K = { spread: { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 }, levels: [[0, 20], [1, 30], [2, 40], [3, 50]], orderDays: 7, forcePct: 30, posLimit: 50000000, holdLev: 10 };
  const L = { maxLev: { fx: 50 }, forcePct: 50, posLimit: 500000000, maxLagMin: 3 };
  const bad = (k, l) => fxRules(Object.assign({}, K, k), Object.assign({}, L, l)).filter(r => !r[1]).length;
  assert.strictEqual(bad(), 0, JSON.stringify(fxRules(K, L).filter(r => !r[1])));
  for (const [k, l] of [[{ spread: Object.assign({}, K.spread, { fx_eurusd: 0.005 }) }], [{}, { maxLev: { fx: 200 } }], [{ holdLev: 20 }, { maxLev: { fx: 150 } }], [{ levels: [[0, 150]] }, { maxLev: { fx: 150 } }], [{ levels: [[0, 50], [1, 20]] }], [{ forcePct: 80 }], [{ orderDays: 30 }], [{}, { maxLagMin: 10 }], [{ posLimit: 500000000 }], [{ forcePct: 20 }]]) assert.ok(bad(k, l) >= 1, JSON.stringify([k, l]));
});
T("外匯 150 倍：當天平倉、信用 4 級以上才給 → 沒有紅字", () => {
  const K = { spread: { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 }, levels: [[0, 20], [3, 50], [4, 75], [10, 150]], holdLev: 10, orderDays: 7, forcePct: 30, posLimit: 50000000 };
  const bad = fxRules(K, { maxLev: { fx: 150 }, forcePct: 50, posLimit: 500000000, maxLagMin: 3 }).filter(r => !r[1] && r[3] !== "warn");
  assert.strictEqual(bad.length, 0, JSON.stringify(bad));
});
T("沒有新報價照最後的匯率換（決定 0188）：價差太小、做太久、沒等過暫停那幾分鐘都會紅；關著不查", () => {
  const A = { spread: { "USD-TWD": 0.03 }, quietSpread: 0.5, quietMaxMin: 300, quietEndIdx: 270, quietBackMin: 60 }, K = { staleMin: 10 };
  const bad = (a, k) => fxaQuietRules(Object.assign({}, A, a), Object.assign({}, K, k)).filter(r => !r[1]).length;
  assert.strictEqual(bad(), 0, JSON.stringify(fxaQuietRules(A, K)));
  assert.strictEqual(bad({ quietSpread: 0.4 }), 1, "0.4 ＋ 0.03 比量到的最大變動小");
  assert.strictEqual(bad({ quietSpread: 0.02, spread: { "USD-TWD": 0.03 } }), 1);
  assert.strictEqual(bad({ quietMaxMin: 1440 }), 1, "不能照一天前的價換");
  assert.strictEqual(bad({ quietMaxMin: 5 }), 1); assert.strictEqual(bad({}, { staleMin: 1 }), 1);
  assert.strictEqual(bad({ quietEndIdx: 1439 }), 1, "不能整天都做"); assert.strictEqual(bad({ quietEndIdx: undefined }), 1); assert.strictEqual(bad({ quietBackMin: 300 }), 1);
  assert.strictEqual(bad({ quietSpread: 0 }), 0); assert.strictEqual(fxaQuietRules(Object.assign({}, A, { quietSpread: 0 }), K).length, 1);
});
console.log(`${pass} passed, ${fail} failed（經濟自我檢查）`);
process.exit(fail ? 1 : 0);
