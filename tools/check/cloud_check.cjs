// 瀏覽器檢查搬到 GitHub 上，很多台同時跑（12-23 翊文：「整個流程的效率真的可以有考慮」）。
// 為什麼：這台電腦同時只能開三個測試瀏覽器，每個 session 都在排隊。GitHub 對公開的 repo 免費，用 Windows 的機器，字型跟大家的電腦一樣。
//   npm run cloud -- reach [--screens bank:股票,lobby] [--sizes p375,d1366]     點擊檢查（ui_reach.cjs），不寫就全部
//   npm run cloud -- ui [--screens 畫面] [--sizes phone,desktop]                  版面檢查（ui_check.cjs）
//   npm run cloud -- bank [--screens 一直更新,股票賣]                                    銀行每一顆鈕的比對（patch_same.cjs）＋一直更新的檢查（bank_live.cjs）
// 會先把這個分支推上去（要先 commit），按 .github/workflows/browser-check.yml，等它跑完，印合起來的結果。要登入的、多人的不能在這裡跑（沒有模擬器）。
// 流程裡用的：plan 分工、run 跑一份（先把網頁開熱）、sum 合起來。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(ROOT, "cloud_out"), WF = "browser-check.yml", MAX = 12; // 免費帳號全部的流程加起來同時 20 台：留 8 台給別人的 PR 檢查和部署
const KINDS = ["reach", "ui", "bank"], SAFE = /^[\p{L}\p{N}:+_,.\-]*$/u;
const uniq = a => [...new Set(a)];
// 分工：重的先放，每次給手上最輕的那台。不照順序切：慢的常常排在一起（銀行十個頁籤）
function deal(list, n, w = () => 1) {
  const k = Math.max(1, Math.min(n, list.length)), out = Array.from({ length: k }, () => ({ sum: 0, l: [] }));
  list.map((x, i) => ({ x, i, w: w(x) })).sort((a, b) => b.w - a.w || a.i - b.i).forEach(o => { const t = out.reduce((m, c) => (c.sum < m.sum ? c : m)); t.sum += o.w; t.l.push(o.x); });
  return out.map(o => o.l);
}
// 地下的入口是立體的，雲端的機器沒有顯示卡，畫得慢；crate 還多量三種按開的樣子
const heavy = id => (id === "crate" ? 5 : /^crate:/.test(id) ? 2 : 1);
function plan(kind, screens = "", sizes = "", max = MAX) {
  if (!KINDS.includes(kind)) throw new Error(`要寫 ${KINDS.join("、")} 其中一個`);
  for (const s of [screens, sizes]) if (!SAFE.test(s)) throw new Error(`畫面和大小只能寫名字，用逗號隔開：${s}`);
  const want = screens ? screens.split(",") : null, z = sizes ? ["--sizes", sizes] : kind === "ui" ? ["--sizes", Object.keys(require("./ui_check.cjs").SIZES).join(",")] : [];
  if (kind === "bank") {
    const C = require("./bank_cases.cjs"), rest = C.TABS.filter(t => t !== "stock");
    const l = [...C.STATES.stock.map(([n]) => ({ name: `股票${n || "平常"}`, cmd: ["tools/check/patch_same.cjs", "--tabs", "stock", "--states", n || "平常"] })), ...deal(rest, 4).map(t => ({ name: t.join("、"), cmd: ["tools/check/patch_same.cjs", "--tabs", t.join(",")] })), { name: "一直更新", cmd: ["tools/check/bank_live.cjs"] }].filter(j => !want || want.includes(j.name));
    if (!l.length) throw new Error("沒有這一份：寫「一直更新」「股票平常」這種份的名字"); return l;
  }
  const all = uniq(kind === "reach" ? require("./ui_reach.cjs").SCREENS.map(s => s.id) : require("./ui_check.cjs").SCREENS.filter(s => !s.needLogin).map(s => s.id));
  const file = kind === "reach" ? "tools/check/ui_reach.cjs" : "tools/check/ui_check.cjs";
  return deal(want || all, max, heavy).map((l, i) => ({ name: `${i + 1}（${l.length} 個畫面）`, cmd: [file, "--screens", l.join(","), ...z, ...(kind === "reach" ? ["--jobs", "3", "--json", `cloud_out/${i}.json`, "--shots", `cloud_out/shots_${i}`] : [])] }));
}
async function run(job) {
  const U = require("./ui_check.cjs"), { spawnSync } = require("../dev/child.cjs"), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await U.startServer(await U.freePort());
  try {
    // 先開一次把程式都轉好：第一次開要好幾秒，不然第一個畫面還沒畫好就量了
    const B = await U.openBrowser(true); let ok = false;
    try { await B.send("Page.navigate", { url: `${srv.url}/?warm=1#lobby` }); for (let i = 0; i < 120 && !ok; i++) { await new Promise(r => setTimeout(r, 500)); ok = await B.evaluate("!!document.querySelector('#room .screen')").catch(() => false); } } finally { B.close(); }
    if (!ok) throw new Error("網頁一分鐘還開不起來");
    console.log(`網頁開熱了（${sec()} 秒）`);
    const r = spawnSync(process.execPath, [...job.cmd, "--url", srv.url], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27 }), text = (r.stdout || "") + (r.stderr || "");
    console.log(text); fs.writeFileSync(path.join(OUT, `${job.name.replace(/[^\p{L}\p{N}]+/gu, "_")}.txt`), `# ${job.name}｜結束碼 ${r.status}｜${sec()} 秒\n${text}`);
    return r.status;
  } finally { srv.proc.kill(); }
}
// 合起來：少一份也算沒過（那一份機器壞了，不能當成沒問題）
function sum(kind, dir, want) {
  const files = fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))), txt = files.filter(f => f.endsWith(".txt")).map(f => fs.readFileSync(f, "utf8")), out = [];
  const bad = txt.filter(t => !/｜結束碼 0｜/.test(t.split("\n")[0]));
  if (txt.length !== want) out.push(`✗ 分成 ${want} 份，只回來 ${txt.length} 份`);
  const rows = kind === "reach" ? files.filter(f => f.endsWith(".json")).flatMap(f => JSON.parse(fs.readFileSync(f, "utf8"))) : [];
  const broken = rows.length ? rows.filter(r => r.error || r.hscroll > 1).concat(require("./ui_reach.cjs").judgeRows(rows).fresh) : []; // 舊問題（ui_reach_known.json）不算
  for (const t of kind === "reach" ? bad : txt) { const L = t.split("\n"); out.push(L[0], ...L.slice(1).filter(l => /^(✗|⚠|跳過|  +\S|\d+ |全部|都過|沒有發現|Error)/.test(l))); }
  if (kind === "reach" && !rows.length) out.push("✗ 一次都沒有量到");
  return { ok: txt.length === want && !bad.length && !broken.length && (kind !== "reach" || rows.length > 0), lines: out, rows };
}
function local(argv) {
  const kind = argv[0], val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] || "" : ""; }, { spawnSync } = require("../dev/child.cjs"), git = a => { const r = spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }); if (r.status) throw new Error((r.stderr || "").trim()); return r.stdout.trim(); };
  const n = plan(kind, val("--screens"), val("--sizes")).length, br = git(["branch", "--show-current"]);
  if (!br || br === "main") throw new Error("要在自己的分支上跑");
  if (git(["status", "--porcelain", "--untracked-files=no"])) throw new Error("還有沒 commit 的改動：GitHub 上跑的是推上去的那份");
  git(["push", "-q", "origin", `HEAD:refs/heads/${br}`]);
  const { dispatch, runLog } = require("../release/gh_lib.cjs"), { logBody } = require("../release/wf_run.cjs");
  console.log(`分成 ${n} 份在 GitHub 上跑…`);
  const r = dispatch(WF, { kind, screens: val("--screens"), sizes: val("--sizes") }, { ref: br, onId: (id, url) => console.log(url) });
  console.log(runLog(r.id).split("\n").filter(l => l.startsWith("合起來\t")).map(logBody).filter(l => l.startsWith("│")).map(l => l.slice(1)).join("\n"));
  return r.ok ? 0 : 1;
}
async function main() {
  const [a, ...rest] = process.argv.slice(2), E = process.env;
  if (a === "plan") { const j = plan(E.KIND, E.SCREENS, E.SIZES); console.log(`jobs=${JSON.stringify(j)}\nn=${j.length}`); return 0; }
  if (a === "run") return run(JSON.parse(E.JOB));
  if (a === "sum") {
    const r = sum(E.KIND, OUT, +E.N), log = console.log, L = [...r.lines]; console.log = (...x) => L.push(...x.join(" ").split("\n")); if (r.rows.length) require("./ui_reach.cjs").print(r.rows); console.log = log;
    L.push(r.ok ? "✓ 都過了" : "✗ 有沒過的"); L.forEach(l => console.log("│" + l)); if (E.GITHUB_STEP_SUMMARY) fs.appendFileSync(E.GITHUB_STEP_SUMMARY, "```\n" + L.join("\n") + "\n```\n"); return r.ok ? 0 : 1;
  }
  return local([a, ...rest]);
}
module.exports = { plan, deal, sum, SAFE, limit: MAX };
if (require.main === module) main().then(c => process.exit(c || 0), e => { console.error("✗ " + e.message); process.exit(1); });
