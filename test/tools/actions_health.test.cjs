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
// ---------- 後來成功過的不報、一天沒有新的就關（翊文 12-24「好可以」，決定 0233） ----------
const ONE = "name: 部署\non:\n  push:\n  schedule:\n    - cron: \"1 2 * * *\"\n  workflow_dispatch:\n", MANY = "name: 固定動作\non:\n  schedule:\n    - cron: \"1 2 * * *\"\n  workflow_dispatch:\n    inputs:\n      action:\n", WEEK = MANY.replace("固定動作", () => "榜單").replace("  workflow_dispatch", () => "    - cron: \"3 4 * * 0\"\n  workflow_dispatch");
T("瀏覽器檢查是手動送去量畫面：在 main 上量到問題也不算自動流程壞了", () => {
  const now = Date.parse("2026-12-24T12:00:00Z"), r = n => ({ conclusion: "failure", createdAt: "2026-12-24T10:00:00Z", headBranch: "main", event: "workflow_dispatch", workflowName: n });
  assert.deepStrictEqual(H.failures([r("瀏覽器檢查"), r("固定動作")], now).map(x => x.workflowName), ["固定動作"]);
});
T("哪種成功才算好了：只做一件事的，哪次成功都算；有選項的只認同一種觸發，手動按的、排了兩種時間的分不出來就不算", () => {
  assert.strictEqual(H.okBy(ONE, "push"), "*"); assert.strictEqual(H.okBy(ONE, "schedule"), "*");
  assert.strictEqual(H.okBy(MANY, "schedule"), "schedule"); assert.strictEqual(H.okBy(MANY, "workflow_run"), "workflow_run"); assert.strictEqual(H.okBy(MANY, "workflow_dispatch"), "");
  assert.strictEqual(H.okBy(WEEK, "schedule"), ""); assert.strictEqual(H.okBy("", "push"), "", "找不到流程檔：照樣報");
});
T("後來成功過的不報：成功要比失敗晚；每晚對帳壞了，不會被別的固定動作的成功蓋掉", () => {
  const at = h => "2026-12-24T" + h + ":00:00Z", bad = (workflowName, event, h) => ({ workflowName, event, createdAt: at(h), url: "u" }), src = { 部署: ONE, 固定動作: MANY }, asked = [];
  const ok = (name, by) => { asked.push(name + "/" + by); return { "部署/*": at("08"), "固定動作/schedule": at("01"), "固定動作/workflow_run": at("09") }[name + "/" + by] || ""; };
  const l = [bad("部署", "push", "07"), bad("部署", "push", "09"), bad("固定動作", "schedule", "03"), bad("固定動作", "workflow_run", "03"), bad("固定動作", "workflow_dispatch", "03"), bad("沒看過的", "push", "03")];
  const r = H.stillBad(l, n => src[n] || "", ok);
  assert.deepStrictEqual(r.map(x => x.workflowName + "/" + x.event + "/" + x.createdAt.slice(11, 13)), ["部署/push/09", "固定動作/schedule/03", "固定動作/workflow_dispatch/03", "沒看過的/push/03"]);
  assert.deepStrictEqual([...new Set(asked)].length, asked.length, "同一種只問一次");
  assert.strictEqual(H.stillBad([l[0]], () => ONE, () => { throw new Error("斷線"); }).length, 1, "問不到：照樣報");
});
T("真的流程檔：部署只做一件事；固定動作、每週排行榜一支做好幾件", () => {
  const S = H.flows(), by = (n, e) => H.okBy(S[n].src, e);
  assert.strictEqual(by("Deploy", "push"), "*"); assert.strictEqual(by("Discord 預約公告", "schedule"), "*"); assert.strictEqual(by("Firebase 固定動作", "schedule"), "schedule"); assert.strictEqual(by("每週排行榜", "schedule"), ""); assert.ok(S["瀏覽器檢查"], "failures 裡寫的名字要對得上流程檔");
});
// 假的 gh：issue 的樣子放在 st，記下叫了什麼
const fakeGh = (st, onComment) => { const log = []; const run = a => { log.push(a.slice(0, 2).join(" ")); if (a[1] === "list") return JSON.stringify(st.open ? [{ number: 5, title: H.TITLE, author: st.author || { is_bot: true } }] : []); if (a[1] === "view") return JSON.stringify({ createdAt: st.createdAt, comments: st.comments }); if (a[1] === "comment") { st.comments = st.comments.concat({ createdAt: "2026-12-24T12:00:00Z", body: a[a.indexOf("--body") + 1] }); if (onComment) onComment(st); } if (a[1] === "close") st.open = false; return ""; }; return { run, log }; };
const NOW24 = Date.parse("2026-12-24T12:00:00Z"), quietIssue = (o = {}) => Object.assign({ open: true, createdAt: "2026-12-20T00:00:00Z", comments: [{ createdAt: "2026-12-23T11:00:00Z", body: "舊的" }] }, o);
T("一天沒有新的：先留一句再關；24 小時內有人留過（排程沒跑、伺服器錯誤）就不關", () => {
  const st = quietIssue(), g = fakeGh(st); assert.match(H.closeQuiet(g.run, NOW24), /關掉了/);
  assert.deepStrictEqual(g.log, ["issue list", "issue view", "issue comment", "issue view", "issue close"]); assert.ok(st.comments[1].body.includes("24 小時沒有新的失敗") && !st.open);
  for (const s of [quietIssue({ comments: [{ createdAt: "2026-12-23T13:00:00Z", body: "**伺服器錯誤**" }] }), quietIssue({ createdAt: "2026-12-24T01:00:00Z", comments: [] })]) { const h = fakeGh(s); assert.match(H.closeQuiet(h.run, NOW24), /先不關/); assert.ok(s.open && !h.log.includes("issue comment") && !h.log.includes("issue close")); }
  const none = fakeGh({ open: false }); assert.strictEqual(H.closeQuiet(none.run, NOW24), ""); assert.deepStrictEqual(none.log, ["issue list"]);
});
T("要關的那一刻剛好有新的通報進來：不關；不是自動開的那張也不關", () => {
  const st = quietIssue(), g = fakeGh(st, s => { s.comments = s.comments.concat({ createdAt: "2026-12-24T12:00:01Z", body: "**伺服器錯誤**" }); }); assert.match(H.closeQuiet(g.run, NOW24), /先不關/); assert.ok(st.open && !g.log.includes("issue close"));
  const man = quietIssue({ author: { is_bot: false } }), h = fakeGh(man); assert.match(H.closeQuiet(h.run, NOW24), /先不關/); assert.ok(man.open && !h.log.includes("issue comment"));
});
T("通報的字都改了：修好不用自己關", () => {
  const src = f => require("fs").readFileSync(require("path").join(__dirname, "..", "..", f), "utf8");
  for (const f of ["tools/check/actions_health.cjs", "tools/check/schedule_health.cjs", "tools/fb/fn_watch.cjs"]) assert.ok(!/修好(之後|就)?(把這則 issue )?關掉/.test(src(f)), f);
  assert.ok(H.body([], { settings: ["x"], stale: [] }).includes(H.SELF_CLOSE)); assert.ok(require("../../tools/fb/fn_watch.cjs").issueBody([], 1, { since: 0, until: 1 }, "", false).includes(H.SELF_CLOSE));
});
T("測試變慢：中位數比基準多很多才報，一次慢、次數不夠、只多一點都不報", () => {
  const log = o => Object.entries(o).map(([k, v]) => "job\tstep\t2026-12-27T00:00:00Z TIME " + v + " " + k).join("\n");
  const base = { "a.cjs": 40, "b.cjs": 40, "c.cjs": 5 };
  const logs = [log({ "a.cjs": 80, "b.cjs": 200, "c.cjs": 9, "new.cjs": 50, "once.cjs": 99 }), log({ "a.cjs": 82, "b.cjs": 41, "c.cjs": 9, "new.cjs": 60 }), log({ "a.cjs": 90, "b.cjs": 42, "c.cjs": 9, "new.cjs": 55 })];
  const out = H.slowTests(logs, base);
  assert.deepStrictEqual(out, ["`a.cjs`：現在 82 秒，原本 40 秒", "`new.cjs`：現在 55 秒（沒有基準）"]);
  assert.ok(H.body([], { settings: [], stale: [], slow: out }).includes("times.json"));
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ["t" + i + ".cjs", 20]));
  const run = x => log(Object.fromEntries(Object.entries(many).map(([k, v]) => [k, v * x(k)])));
  assert.deepStrictEqual(H.slowTests([2, 2, 2].map(n => run(() => n)), many), [], "整台機器慢兩倍不算");
  assert.strictEqual(H.slowTests([2, 2, 2].map(n => run(k => (k === "t3.cjs" ? n * 2 : n))), many).length, 1, "只有壹項多慢壹倍要報");
});
console.log(`${pass} passed, ${fail} failed（自動流程健康檢查）`);
process.exit(fail ? 1 : 0);
