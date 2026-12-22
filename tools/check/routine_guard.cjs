// 每日排程的 PR 只能動今天：舊的天、別週、定稿的劇本改到就擋（翊文 12-22：「每日排程會不會把原本的東西改成完全不一樣」→「加」）
// 怎麼認：這個 PR 新增了 content/weeks/<週>/dN.json，或分支名字有「週劇情-<週>」。別的 PR 不管（人要改舊的天，另開一個 PR）。
//   node tools/check/routine_guard.cjs --base origin/main     CI 用（分支名字從 GITHUB_HEAD_REF 拿）；npm run day:check -- --strict 也會跑
"use strict";
const fs = require("fs"), path = require("path");
const { execFileSync } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", ".."), LEDGER = "content/story/帳本.json";
const DAY = /^content\/weeks\/(\d{4}-W\d\d)\/(d[1-7])\.json$/, WEEK = /^content\/weeks\/(\d{4}-W\d\d)\/week\.json$/;

// 分支名字 → 那天（週一的分支沒有 dN）
function branchDay(name) { const m = /週劇情-(\d{4}-W\d\d)(?:-(d[1-7]))?/.exec(name || ""); return m ? `${m[1]}/${m[2] || "d1"}` : ""; }

// files：[{ st: "A"／"M"／"D"…, path }]；before、after：帳本改之前、之後
function guardIssues({ files, before, after, branch }) {
  const own = new Set(files.filter(f => f.st === "A" && DAY.test(f.path)).map(f => { const m = DAY.exec(f.path); return `${m[1]}/${m[2]}`; }));
  if (branchDay(branch)) own.add(branchDay(branch));
  if (!own.size) return [];
  const weeks = new Set([...own].map(x => x.slice(0, 8))), E = [], today = [...own].join("、");
  for (const f of files) {
    if (f.st === "A") continue;
    const d = DAY.exec(f.path), w = WEEK.exec(f.path);
    if (d && !own.has(`${d[1]}/${d[2]}`)) E.push(`${f.path}：這天已經上線了，排程只能寫今天（${today}）`);
    if (w && !weeks.has(w[1])) E.push(`${f.path}：不是這週的週包`);
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), get = (L, ...k) => k.reduce((o, x) => (o || {})[x], L) || {};
  const X = get(before, "extend", "weeks"), Y = get(after, "extend", "weeks");
  for (const k of new Set([...Object.keys(X), ...Object.keys(Y)])) if (!same((X[k] || {}).script, (Y[k] || {}).script)) E.push(`帳本 extend.weeks.${k}.script：定稿的劇本不能由排程改`);
  for (const k of new Set([...Object.keys(X), ...Object.keys(Y)])) if (!same((X[k] || {}).cellar, (Y[k] || {}).cellar)) E.push(`帳本 extend.weeks.${k}.cellar：審過的地下場景不能由排程改`);
  const P = get(before, "weeks"), Q = get(after, "weeks");
  for (const k of Object.keys(P)) if (!weeks.has(k) && !same(P[k], Q[k])) E.push(`帳本 weeks.${k}：不是這週的紀錄`);
  return E;
}

const git = (...a) => String(execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));
// head 給了就比那個版本；沒給就比現在的資料夾（連還沒 commit 的）
function gather(base, head) {
  const from = git("merge-base", base, head || "HEAD").trim();
  const files = git("diff", "--no-renames", "--name-status", from, ...(head ? [head] : [])).split("\n").filter(Boolean).map(l => l.split("\t")).map(([st, p]) => ({ st: st[0], path: p }));
  if (!head) git("ls-files", "-o", "--exclude-standard", "content/weeks").split("\n").filter(Boolean).forEach(p => files.push({ st: "A", path: p }));
  return { files, before: JSON.parse(git("show", `${from}:${LEDGER}`)), after: JSON.parse(head ? git("show", `${head}:${LEDGER}`) : fs.readFileSync(path.join(ROOT, LEDGER), "utf8")) };
}
function main(argv) {
  const at = k => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const branch = process.env.GITHUB_HEAD_REF || git("rev-parse", "--abbrev-ref", "HEAD").trim();
  const E = guardIssues({ ...gather(at("--base") || "origin/main", at("--head")), branch: at("--branch") || branch });
  E.forEach(e => console.log("✗ " + e));
  console.log(E.length ? `排程改到不該改的：${E.length} 處。還原那幾處；真的要改舊的東西，開 Issue 或另開一個 PR` : "排程只動了今天的東西");
  return E.length ? 1 : 0;
}
module.exports = { guardIssues, branchDay, gather };
if (require.main === module) process.exit(main(process.argv.slice(2)));
