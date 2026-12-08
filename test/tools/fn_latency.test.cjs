// 函式的叫用次數、執行時間、冷啟動（tools/fb/fn_latency.cjs、fb_task 的 fn-latency）：node test/tools/fn_latency.test.cjs（npm test 也會跑）
// 用假的 Cloud Logging 紀錄驗算：中位數、p90、哪個請求算冷、冷多花多少、分頁讀完。
const assert = require("assert");
const L = require("../../tools/fb/fn_latency.cjs");
const T0 = require("../../tools/fb/fb_task.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const since = Date.parse("2026-12-01T00:00:00Z");
const at = min => new Date(since + min * 60e3).toISOString();
const req = (svc, inst, min, ms) => ({ timestamp: at(min), httpRequest: { latency: (ms / 1000) + "s" }, labels: { instanceId: inst }, resource: { labels: { service_name: svc } } });
const start = inst => ({ labels: { instanceId: inst }, textPayload: "Starting new instance. Reason: AUTOSCALING" });

T("中位數、p90、秒字串", () => {
  assert.strictEqual(L.pct([5, 1, 3, 2, 4], 50), 3);
  assert.strictEqual(L.pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
  assert.strictEqual(L.pct([], 50), null);
  assert.strictEqual(L.secs("0.25s"), 250);
  assert.strictEqual(L.secs(undefined), null);
});

T("冷啟動：系統紀錄看得到開新容器的，第一個請求算冷；區間一開始就在的舊容器不算；一小時後才出現的新容器也算冷", () => {
  const reqs = [
    req("copytick", "old", 1, 100), req("copytick", "old", 2, 120), req("copytick", "old", 3, 110), // 舊容器：熱
    req("copytick", "a", 90, 2100), req("copytick", "a", 91, 100),                                 // a：系統紀錄有 → 第一個冷
    req("copytick", "b", 200, 1900),                                                                // b：沒系統紀錄，但一小時後才出現 → 冷
    req("hallact", "c", 30, 3000), req("hallact", "c", 31, 300),                                   // c：系統紀錄有 → 冷；熱的不夠 3 則 → 不算多花
  ];
  const rows = L.latencyStats(reqs, [start("a"), start("c")], since);
  const c = rows.find(r => r.svc === "copytick"), h = rows.find(r => r.svc === "hallact");
  assert.strictEqual(rows[0].svc, "copytick", "照叫用次數排");
  assert.deepStrictEqual([c.n, c.cold, c.insts], [6, 2, 3]);
  assert.strictEqual(c.coldP50, 1900);
  assert.strictEqual(c.extra, 1900 - 100, "冷的中位數 − 熱的中位數（熱：100、100、110、120，偶數個取下中位數 → 100）");
  assert.deepStrictEqual([h.n, h.cold, h.extra], [2, 1, null]);
  const t = L.table(rows, 7).join("\n");
  assert.ok(t.includes("| copytick | 6 |") && t.includes("合計：2 支、8 次叫用、3 次冷啟動"));
});

T("fb_task：fn-latency 名字欄空著是 7 天、可以填 1～30，亂填擋下來", () => {
  assert.deepStrictEqual(T0.parseTask({ action: "fn-latency" }), { action: "fn-latency", days: 7 });
  assert.deepStrictEqual(T0.parseTask({ action: "fn-latency", name: "14" }), { action: "fn-latency", days: 14 });
  assert.throws(() => T0.parseTask({ action: "fn-latency", name: "31" }));
  assert.throws(() => T0.parseTask({ action: "fn-latency", name: "小明" }));
  const yml = require("fs").readFileSync(require("path").join(__dirname, "..", "..", ".github", "workflows", "firebase-task.yml"), "utf8");
  assert.ok(/options: \[[^\]]*fn-latency/.test(yml), "固定動作的選單要有 fn-latency");
});

(async () => {
  // 分頁：假的 fetch 回兩頁，看有沒有帶 pageToken、讀完兩頁
  const bodies = [];
  const pages = [{ entries: [req("x", "i", 1, 10)], nextPageToken: "p2" }, { entries: [req("x", "i", 2, 20)] }];
  const fetchImpl = async (url, o) => { bodies.push(JSON.parse(o.body)); const j = pages[bodies.length - 1]; return { ok: true, json: async () => j }; };
  const r = await L.readAll("tok", "proj", "f", { fetchImpl, wait: 0 });
  T("分頁讀完：第二頁帶 pageToken", () => {
    assert.strictEqual(r.entries.length, 2); assert.strictEqual(r.truncated, false);
    assert.strictEqual(bodies[1].pageToken, "p2"); assert.strictEqual(bodies[0].pageToken, undefined);
  });
  const r2 = await L.readAll("tok", "proj", "f", { fetchImpl: async () => ({ ok: true, json: async () => ({ entries: [], nextPageToken: "more" }) }), wait: 0, maxPages: 3 });
  T("頁數上限：讀到上限就停、標記沒讀完", () => assert.strictEqual(r2.truncated, true));
  console.log(`${pass} passed, ${fail} failed（函式的冷啟動）`);
  process.exit(fail ? 1 : 0);
})();
