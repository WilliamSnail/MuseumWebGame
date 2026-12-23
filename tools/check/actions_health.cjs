// 自動流程（GitHub Actions）壞了沒人發現：每天看一次過去 24 小時 main 上有沒有失敗的，有就寫進 GitHub issue「自動流程失敗通報」（翊文會收到 GitHub 通知）。
// 11-20 架構整理：舊的每日股票排程連續失敗好幾天才被發現。不發 Discord（Discord 是給玩家的）。
//   node tools/check/actions_health.cjs          印出過去 24 小時失敗的（本機看用，要有 gh）
//   node tools/check/actions_health.cjs --issue  有失敗就開 issue 或在開著的那則下面留言（.github/workflows/actions-health.yml 用）
// 只看 main 上的（手動按的固定動作也在 main 上）和排程的。分支上的不算：PR 的 CI 沒過、手動送去量畫面（npm run cloud）量到問題，都是開發中的正常情況。
//   12-24：以前手動的全算，一天報「瀏覽器檢查失敗 86 次」，全是送去量畫面、量到問題的，真的壞掉會被蓋過去。
// 12-24 加一項：整套測試當成明天、七天後再跑一次（npm test -- --date 1），那天會自己變紅的先說。結果存成檔，用 --later 檔名 交給這支。
// 12-05 加兩項：repo 設定（合併後自動刪分支、只准一般的 merge）被改掉；超過 7 天、沒開 PR、也沒併的遠端分支。
const { spawnSync } = require("../dev/child.cjs");
const TITLE = "自動流程失敗通報";
const gh = args => { const r = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }); if (r.status !== 0) throw new Error("gh " + args.join(" ") + "：" + (r.stderr || (r.error && r.error.message))); return r.stdout; };
function failures(runs, now = Date.now()) {
  return runs.filter(r => r.conclusion === "failure" && now - Date.parse(r.createdAt) <= 24 * 3600e3 && (r.headBranch === "main" || r.event === "schedule"));
}
function text(bad) {
  const by = {};
  for (const r of bad) (by[r.workflowName] = by[r.workflowName] || []).push(r);
  return Object.entries(by).map(([name, rs]) => `- **${name}**：失敗 ${rs.length} 次，最近一次 ${rs[0].createdAt.replace("T", () => " ").slice(0, 16)}（UTC） ${rs[0].url}`).join("\n");
}
// 開 issue 或在開著的那則下面留言（schedule_health.cjs 也用）
function report(body) {
  const open = JSON.parse(gh(["issue", "list", "--state", "open", "--search", `${TITLE} in:title`, "--json", "number,title"])).find(i => i.title === TITLE);
  if (open) gh(["issue", "comment", String(open.number), "--body", body]);
  else gh(["issue", "create", "--title", TITLE, "--body", body]);
}
// ---------- 12-05（翊文：「防止分支堆積」）：repo 設定、舊分支 ----------
// repo 設定（GitHub 的設定不在 repo 裡，被改掉不會有人發現）：合併後自動刪分支要開著；只准一般的 merge（squash、rebase 合併的分支 git 認不出已併，會堆積）。
// 看不到的欄位（權限不夠）不算錯，只記一句。純函式
const REPO_WANT = { delete_branch_on_merge: true, allow_merge_commit: true, allow_squash_merge: false, allow_rebase_merge: false };
function settingsProblems(repo) {
  const bad = [];
  for (const [k, want] of Object.entries(REPO_WANT)) if (repo && typeof repo[k] === "boolean" && repo[k] !== want) bad.push(`repo 設定 \`${k}\` 是 ${repo[k]}，應該是 ${want}`);
  return bad;
}
// 舊分支：比 main 多 commit（還沒併）、最後一個 commit 超過 7 天、沒有開著的 PR、也不是已合併 PR 的 head（squash 合併）。純函式
// branches：[{ name, sha, aheadBy, lastMs }]
function staleBranches(branches, { openHeads = new Set(), mergedHeads = new Set(), now = Date.now(), days = 7 } = {}) {
  return branches.filter(b => b.name !== "main" && b.aheadBy > 0 && now - b.lastMs > days * 86400e3 && !openHeads.has(b.name) && !mergedHeads.has(b.sha)).map(b => b.name);
}
const api = path => JSON.parse(gh(["api", path]));
const apiAll = (path, pick = ".[]") => gh(["api", "--paginate", path, "--jq", pick]).split("\n").filter(Boolean).map(l => JSON.parse(l));
function collect() {
  const repoName = JSON.parse(gh(["repo", "view", "--json", "nameWithOwner"])).nameWithOwner;
  const out = { settings: [], stale: [], notes: [] };
  try { out.settings = settingsProblems(api(`repos/${repoName}`)); } catch (e) { out.notes.push("看不到 repo 設定：" + e.message.slice(0, 120)); }
  try {
    const open = new Set(apiAll(`repos/${repoName}/pulls?state=open&per_page=100`).map(p => p.head.ref));
    const merged = new Set(apiAll(`repos/${repoName}/pulls?state=closed&per_page=100`, ".[]|select(.merged_at)|{sha:.head.sha}").map(p => p.sha)); // 只拿 sha：一千多個 PR 整包拿會超過上限，12-24 才發現這一項早就沒在看
    const list = [];
    for (const b of apiAll(`repos/${repoName}/branches?per_page=100`)) {
      if (b.name === "main" || open.has(b.name) || merged.has(b.commit.sha)) continue;
      const c = api(`repos/${repoName}/compare/main...${encodeURIComponent(b.name)}`);
      const last = (c.commits || []).slice(-1)[0];
      list.push({ name: b.name, sha: b.commit.sha, aheadBy: c.ahead_by, lastMs: last ? Date.parse(last.commit.committer.date) : 0 });
    }
    out.stale = staleBranches(list, { openHeads: open, mergedHeads: merged });
  } catch (e) { out.notes.push("看不到分支：" + e.message.slice(0, 120)); }
  return out;
}
// 「當成以後那天」的測試結果裡，紅的那幾行（前面加是哪一天）。純函式
function laterRed(log) {
  let day = ""; const out = [];
  for (const l of String(log).split("\n")) { const m = /^當成 (\S+)/.exec(l); if (m) day = m[1]; else if (l.startsWith("✗ ")) out.push(`${day}：${l.slice(2, 160)}`); }
  return out;
}
function body(bad, extra) {
  const parts = [];
  if ((extra.later || []).length) parts.push(`到了那天會自己變紅的測試（現在是綠的；到時候所有人的 PR 都過不了，先修）：\n\n${extra.later.map(s => "- " + s).join("\n")}`);
  if (bad.length) parts.push(`過去 24 小時失敗的自動流程：\n\n${text(bad)}`);
  if (extra.settings.length) parts.push(`repo 設定被改掉了（docs/操作/GitHub流程和金鑰.md「repo 設定」）：\n\n${extra.settings.map(s => "- " + s).join("\n")}`);
  if (extra.stale.length) parts.push(`超過 7 天、沒有開著的 PR、也沒併的遠端分支（${extra.stale.length} 支；還要的就開 PR，不要的刪掉）：\n\n${extra.stale.map(s => "- `" + s + "`").join("\n")}`);
  if ((extra.notes || []).length) parts.push(`有一項沒檢查成：\n\n${extra.notes.map(s => "- " + s).join("\n")}`); // 看不到就說，不然會以為沒事
  return parts.length ? parts.join("\n\n") + "\n\n（tools/check/actions_health.cjs 每天自動整理；修好之後把這則 issue 關掉）" : "";
}
if (require.main === module) {
  const runs = JSON.parse(gh(["run", "list", "--limit", "600", "--json", "workflowName,conclusion,createdAt,headBranch,event,url"]));
  const bad = failures(runs), extra = collect(), li = process.argv.indexOf("--later");
  if (li >= 0) extra.later = laterRed(require("fs").readFileSync(process.argv[li + 1], "utf8"));
  extra.notes.forEach(n => console.log("（" + n + "）"));
  const b = body(bad, extra);
  if (!b) { console.log("過去 24 小時沒有失敗的自動流程；repo 設定照舊；沒有堆著的舊分支" + (li >= 0 ? "；明天、七天後的測試是綠的" : "")); process.exit(0); }
  console.log(b);
  if (process.argv.includes("--issue")) {
    report(b);
  }
}
module.exports = { failures, text, report, settingsProblems, staleBranches, laterRed, body, REPO_WANT };
