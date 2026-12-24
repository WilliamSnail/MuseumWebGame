// 自動流程健康檢查（tools/check/actions_health.cjs）：node test/tools/actions_health.test.cjs（npm test 也會跑）
// 12-05 加的兩項：repo 設定被改掉、堆著的舊遠端分支（翊文：「防止分支堆積」）。只測純函式，不連 GitHub。
const assert = require("assert");
const H = require("../../tools/check/actions_health.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("失敗的流程：只算 24 小時內、main 上或排程的；分支上手動送去量畫面的不算", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");
  const runs = [
    { conclusion: "failure", createdAt: "2026-12-05T10:00:00Z", headBranch: "main", event: "push", workflowName: "a", url: "u1" },
    { conclusion: "failure", createdAt: "2026-12-05T10:00:00Z", headBranch: "claude/x", event: "pull_request", workflowName: "b", url: "u2" },
    { conclusion: "failure", createdAt: "2026-12-03T10:00:00Z", headBranch: "main", event: "push", workflowName: "c", url: "u3" },
    { conclusion: "failure", createdAt: "2026-12-05T11:00:00Z", headBranch: "claude/x", event: "workflow_dispatch", workflowName: "量畫面", url: "u4" },
    { conclusion: "failure", createdAt: "2026-12-05T11:00:00Z", headBranch: "main", event: "workflow_dispatch", workflowName: "固定動作", url: "u5" },
    { conclusion: "failure", createdAt: "2026-12-05T11:00:00Z", headBranch: "x", event: "schedule", workflowName: "排程", url: "u6" },
  ];
  assert.deepStrictEqual(H.failures(runs, now).map(r => r.workflowName), ["a", "固定動作", "排程"]);
});
T("失敗的只問這 24 小時的，不是拿最近幾百次自己挑（12-24：壹天超過壹千次，拿 600 次只看得到 6 小時）", () => {
  const a = H.runArgs(Date.parse("2026-12-24T02:00:00Z"));
  assert.strictEqual(a[a.indexOf("--created") + 1], ">=2026-12-23T02:00:00Z"); assert.strictEqual(a[a.indexOf("--status") + 1], "failure");
});
T("定時的流程太久沒跑：每天的超過 30 小時、每週的超過 7 天又 6 小時才報；沒定時跑過的不報", () => {
  const now = Date.parse("2026-12-24T12:00:00Z"), h = n => now - n * 3600e3;
  assert.deepStrictEqual([H.cronDays("10 12 * * *"), H.cronDays("15 21 * * 0"), H.cronDays("7-59/15 0-3 * * *")], [1, 7, 1]);
  const out = H.lateCrons([{ name: "每天甲", days: 1, last: h(42) }, { name: "每天乙", days: 1, last: h(29) }, { name: "每週丙", days: 7, last: h(100) }, { name: "每週丁", days: 7, last: h(180) }, { name: "新的", days: 1, last: 0 }], now);
  assert.deepStrictEqual(out.map(x => x.split("：")[0]), ["每天甲", "每週丁"]);
  assert.ok(H.body([], { settings: [], stale: [], notes: [], late: out }).includes("42 小時前")); assert.strictEqual(H.body([], { settings: [], stale: [], notes: [], late: [] }), "");
});
T("repo 設定：要的樣子沒問題；squash 打開、自動刪分支關掉都報；看不到的欄位不報", () => {
  assert.deepStrictEqual(H.settingsProblems({ ...H.REPO_WANT }), []);
  const bad = H.settingsProblems({ ...H.REPO_WANT, allow_squash_merge: true, delete_branch_on_merge: false });
  assert.strictEqual(bad.length, 2); assert.ok(bad.some(b => b.includes("allow_squash_merge")) && bad.some(b => b.includes("delete_branch_on_merge")));
  assert.deepStrictEqual(H.settingsProblems({ name: "x" }), [], "權限不夠看不到欄位：不算錯");
});
T("舊分支：沒併、超過 7 天、沒開 PR、不是已合併 PR 的 head 才算", () => {
  const now = Date.parse("2026-12-05T12:00:00Z"), old = now - 10 * 86400e3, fresh = now - 2 * 86400e3;
  const bs = [
    { name: "main", sha: "m", aheadBy: 0, lastMs: old },
    { name: "claude/old", sha: "o", aheadBy: 3, lastMs: old },
    { name: "claude/fresh", sha: "f", aheadBy: 1, lastMs: fresh },
    { name: "claude/has-pr", sha: "p", aheadBy: 1, lastMs: old },
    { name: "claude/squashed", sha: "s", aheadBy: 2, lastMs: old },
    { name: "claude/merged", sha: "g", aheadBy: 0, lastMs: old },
  ];
  assert.deepStrictEqual(H.staleBranches(bs, { openHeads: new Set(["claude/has-pr"]), mergedHeads: new Set(["s"]), now }), ["claude/old"]);
});
T("當成以後那天跑的測試：紅的寫出是哪天、哪一條；都綠就不寫（12-24）", () => {
  const { laterRed, body } = require("../../tools/check/actions_health.cjs");
  const l = laterRed("當成 2026-12-25 06:00（台灣）來跑\n✓ 甲：好\n當成 2026-12-31 06:00（台灣）來跑\n✗ 乙：1 failed\n    ✗ 裡面的細節\n1 項沒過");
  assert.deepStrictEqual(l, ["2026-12-31：乙：1 failed"]);
  assert.ok(body([], { settings: [], stale: [], later: l }).includes("2026-12-31：乙"));
  assert.strictEqual(body([], { settings: [], stale: [], later: [] }), "");
});
T("issue 內容：沒事回空字串；有事三段各自出現", () => {
  assert.strictEqual(H.body([], { settings: [], stale: [] }), "");
  assert.ok(H.body([], { settings: [], stale: [], notes: ["看不到分支：x"] }).includes("沒檢查成"), "檢查不成也要說");
  const b = H.body([], { settings: ["repo 設定 `allow_squash_merge` 是 true，應該是 false"], stale: ["claude/old"] });
  assert.ok(b.includes("repo 設定被改掉了") && b.includes("`claude/old`") && !b.includes("失敗的自動流程"));
});
console.log(`${pass} passed, ${fail} failed（自動流程健康檢查）`);
process.exit(fail ? 1 : 0);
