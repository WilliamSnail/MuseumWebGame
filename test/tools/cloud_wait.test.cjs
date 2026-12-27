// npm run cloud 等結果（12-27：在 GitHub 排隊太久就印「沒有拿到結果」，其實那次後來跑完也過了）。
const assert = require("assert");
const { waitRun } = require("../../tools/release/gh_lib.cjs");
const C = require("../../tools/check/cloud_check.cjs");
let n = 0;
const t = (name, fn) => { fn(); n++; };
const seq = list => { let i = 0; return () => list[Math.min(i++, list.length - 1)]; };
const q = { status: "queued" }, p = { status: "pending" }, run = { status: "in_progress" }, ok = { status: "completed", conclusion: "success" };
const W = (list, o) => waitRun(1, { fetchState: seq(list), sleep: () => {}, intervalMs: 10000, maxMs: 30000, queueFree: true, ...o });

t("排隊的時間不算進等待上限：排很久、跑得短，照樣等到結果", () => {
  const r = W([q, q, p, q, q, q, run, run, ok]);
  assert.strictEqual(r.ok, true); assert.ok(!r.timedOut);
});
t("跑的時間超過上限才放棄，帶出排了多久、跑了多久", () => {
  const r = W([q, q, run]);
  assert.deepStrictEqual([r.ok, r.timedOut, r.queuedMs, r.waitedMs], [false, true, 20000, 30000]);
});
t("一直排不到也有盡頭", () => {
  const r = W([q], { queueCapMs: 50000 });
  assert.deepStrictEqual([r.timedOut, r.queuedMs], [true, 50000]);
});
t("沒開 queueFree 的照舊（別的固定動作）", () => {
  assert.strictEqual(W([q], { queueFree: false }).timedOut, true);
});
t("整次說在跑、可是沒有一份在跑：也算排隊", () => {
  assert.strictEqual(C.realState(run, ["completed", "completed", "queued"]).status, "queued");
  assert.strictEqual(C.realState(run, ["completed", "waiting"]).status, "queued");
  assert.strictEqual(C.realState(run, ["in_progress", "queued"]).status, "in_progress");
  assert.strictEqual(C.realState(run, ["completed"]).status, "in_progress", "都跑完了、GitHub 還沒改狀態");
  assert.strictEqual(C.realState(ok, []).status, "completed");
});
t("剛跑完紀錄抓不到：多抓幾次", () => {
  const logs = ["", "", "合起來\tstep\tT │量了 3 次"], naps = [];
  const said = C.fetchSummary(1, () => logs.shift(), l => l.split("\t")[2].slice(2), ms => naps.push(ms));
  assert.strictEqual(said, "量了 3 次"); assert.strictEqual(naps.length, 2);
  assert.strictEqual(C.fetchSummary(1, () => "", x => x, () => {}), "");
});
t("放棄等的時候：寫明還沒跑完、給網址和接著看的指令，不說沒有拿到結果", () => {
  const base = { id: "123", url: "https://example/runs/123", ok: false, waitedMs: 7200000, queuedMs: 600000 };
  const late = C.noResult({ ...base, late: true });
  for (const s of ["還沒跑完", base.url, "npm run cloud -- see 123"]) assert.ok(late.includes(s), s);
  assert.ok(!late.includes("沒有拿到結果"));
  assert.ok(C.noResult({ ...base, conclusion: "cancelled" }).includes("被取消"));
  const lost = C.noResult({ ...base, ok: true, conclusion: "success" });
  assert.ok(lost.includes("跑完了") && lost.includes("see 123"));
});
console.log(`${n} passed, 0 failed（cloud 等結果：排隊不算時間、放棄時怎麼說）`);
