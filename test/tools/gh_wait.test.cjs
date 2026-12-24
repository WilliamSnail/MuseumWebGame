// ship／gh_lib 等 CI、等部署（11-16）：不用 gh run watch（會中途斷掉、非零結束，PR 其實已合併、部署成功卻被判失敗），
// 改成輪詢 run 的 status／conclusion；網路短暫錯誤重試。用假的查狀態函式測。
const assert = require("assert");
const { runVerdict, waitRun } = require("../../tools/release/gh_lib.cjs");
let n = 0;
const t = (name, fn) => { fn(); n++; };
// 假的查狀態：照順序回傳（Error 就丟錯）
const seq = list => { let i = 0; return () => { const x = list[Math.min(i++, list.length - 1)]; if (x instanceof Error) throw x; return x; }; };
const naps = []; const nap = ms => naps.push(ms);
const W = (list, o = {}) => { naps.length = 0; return waitRun(1234, { fetchState: seq(list), sleep: nap, intervalMs: 10000, ...o }); };

t("runVerdict：沒跑完 wait、成功／略過 ok、其他 fail", () => {
  assert.strictEqual(runVerdict({ status: "in_progress", conclusion: null }), "wait");
  assert.strictEqual(runVerdict({ status: "queued" }), "wait");
  assert.strictEqual(runVerdict(null), "wait");
  assert.strictEqual(runVerdict({ status: "completed", conclusion: "success" }), "ok");
  assert.strictEqual(runVerdict({ status: "completed", conclusion: "skipped" }), "ok");
  assert.strictEqual(runVerdict({ status: "completed", conclusion: "failure" }), "fail");
  assert.strictEqual(runVerdict({ status: "completed", conclusion: "cancelled" }), "fail");
});
t("跑到成功：中間 queued／in_progress 都等，每次間隔 10 秒", () => {
  const r = W([{ status: "queued" }, { status: "in_progress" }, { status: "completed", conclusion: "success" }]);
  assert.strictEqual(r.ok, true); assert.deepStrictEqual(naps, [10000, 10000]); assert.ok(r.url.endsWith("/actions/runs/1234"));
});
t("失敗就是失敗，帶出 conclusion", () => {
  const r = W([{ status: "completed", conclusion: "failure" }]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.conclusion, "failure"); assert.strictEqual(r.timedOut, false);
});
t("網路短暫錯誤會重試，不當成失敗（PR 627 的情形）", () => {
  const r = W([{ status: "in_progress" }, new Error("connection reset"), new Error("EOF"), { status: "completed", conclusion: "success" }]);
  assert.strictEqual(r.ok, true);
});
t("錯誤中間夾一次成功，連續錯誤數重算", () => {
  const e = new Error("x");
  const r = W([e, e, { status: "in_progress" }, e, e, { status: "completed", conclusion: "success" }], { maxErrors: 3 });
  assert.strictEqual(r.ok, true);
});
t("壹直排隊超過上限就回 stuck（11-17 固定動作排隊卡壹小時）；開始跑了就重算", () => {
  const q = { status: "queued" };
  const r = W([q, q, q, q], { queueMaxMs: 25000 });
  assert.strictEqual(r.stuck, true); assert.strictEqual(r.ok, false);
  const r2 = W([q, q, { status: "in_progress" }, q, { status: "completed", conclusion: "success" }], { queueMaxMs: 25000 });
  assert.strictEqual(r2.ok, true); assert.ok(!r2.stuck);
  const r3 = W([q, q, q, q, { status: "completed", conclusion: "success" }]);
  assert.strictEqual(r3.ok, true, "沒給上限就照舊等");
});
t("連續錯誤到上限才丟錯", () => {
  assert.throws(() => W([new Error("dns")], { maxErrors: 4 }), /連續失敗 4 次/);
  assert.strictEqual(naps.length, 3);
});
t("超過總時間回 timedOut，不是失敗也不是成功", () => {
  const r = W([{ status: "in_progress" }], { maxMs: 30000 });
  assert.strictEqual(r.timedOut, true); assert.strictEqual(r.ok, false); assert.strictEqual(naps.length, 3);
});
// 部署：runs 是 { 編號: 結果 }，list 是 GitHub 上看得到的部署（新的在前），has 是哪些 commit 包含我的
const D = (runs, list, has, o = {}) => {
  const asked = [], moves = []; naps.length = 0;
  const { waitDeploy } = require("../../tools/release/gh_lib.cjs");
  const r = waitDeploy("mine", "10", { waitRun: id => { asked.push(id); return { ok: runs[id] === "success", conclusion: runs[id], url: "u" + id }; }, list: () => list, has: (sha, head) => sha === "mine" && has.includes(head), sleep: nap, onMove: (a, b) => moves.push([a.id, b.id]), ...o });
  return { r, asked, moves };
};
t("部署被後一次取消：改等包含我這個 commit 的下一次；那次也被取消就再往後（12-24）", () => {
  const { r, asked, moves } = D({ 10: "cancelled", 11: "cancelled", 12: "success" }, [{ id: 12, sha: "c" }, { id: 11, sha: "b" }, { id: 10, sha: "mine" }, { id: 9, sha: "old" }], ["b", "c", "mine"]);
  assert.deepStrictEqual([r.ok, r.id, r.sha, r.moved], [true, 12, "c", 2]); assert.deepStrictEqual(asked, [10, 11, 12]); assert.deepStrictEqual(moves, [[10, 11], [11, 12]]); assert.strictEqual(naps.length, 0);
});
t("沒被取消就照舊：成功、失敗都不去找別次", () => {
  const no = () => { throw new Error("不該查"); };
  for (const c of ["success", "failure"]) { const { r, asked } = D({ 10: c }, [], [], { list: no }); assert.deepStrictEqual([r.ok, r.moved, asked.length], [c === "success", 0, 1]); }
});
t("後一次壞了就是沒成功，不可以報成功", () => {
  const { r } = D({ 10: "cancelled", 11: "failure" }, [{ id: 11, sha: "b" }], ["b"]);
  assert.deepStrictEqual([r.ok, r.conclusion, r.id], [false, "failure", 11]);
});
t("被取消、後面沒有包含我的部署：照舊報沒成功（不拿比我舊的、不包含我的來充數）", () => {
  const { r, asked } = D({ 10: "cancelled" }, [{ id: 11, sha: "other" }, { id: 9, sha: "b" }], ["b"]);
  assert.deepStrictEqual([r.ok, r.conclusion, r.moved], [false, "cancelled", 0]); assert.deepStrictEqual(asked, [10]); assert.strictEqual(naps.length, 5);
});
t("找後一次的時候斷線會再試；一直斷就說查不到，不當成功", () => {
  let k = 0; const ok = D({ 10: "cancelled", 11: "success" }, [], ["b"], { list: () => { if (k++ < 2) throw new Error("reset"); return [{ id: 11, sha: "b" }]; } });
  assert.deepStrictEqual([ok.r.ok, ok.r.id, naps.length], [true, 11, 2]);
  const bad = D({ 10: "cancelled" }, [], [], { list: () => { throw new Error("dns"); } }); assert.deepStrictEqual([bad.r.ok, bad.r.error], [false, "dns"]);
});
t("按下去只認 GitHub 回的編號：別人同時按的不會拿錯；沒有編號就停，不去猜最新壹次（12-23）", () => {
  const G = require("../../tools/release/gh_lib.cjs"), sent = [], asked = [];
  const r = G.dispatch("a.yml", { kind: "ui", n: 3 }, { ref: "b", post: b => { sent.push(b); return JSON.stringify({ workflow_run_id: 777 }); }, waitRun: id => { asked.push(id); return { ok: true }; } });
  assert.deepStrictEqual(sent, [{ ref: "b", inputs: { kind: "ui", n: "3" }, return_run_details: true }]); assert.deepStrictEqual([asked, r.id, r.ok], [["777"], "777", true]);
  let max = 0; const late = G.dispatch("a.yml", {}, { maxMs: 45 * 60000, post: () => JSON.stringify({ workflow_run_id: 778 }), waitRun: (id, o) => { max = o.maxMs; return { ok: false, timedOut: true }; } }); assert.deepStrictEqual([late.ok, late.late, max], [false, true, 45 * 60000], "等太久要說是還在跑，不能安靜結束");
  for (const bad of ["", "{}", "{\"workflow_run_id\":null}", "<html>"]) assert.throws(() => G.pressed(bad), /沒有回這壹次的編號/);
});
console.log(`${n} passed, 0 failed（等 run 跑完：輪詢、重試、逾時）`);
