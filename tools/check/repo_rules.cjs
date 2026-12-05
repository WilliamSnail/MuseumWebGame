// 資料夾的規矩（11-20 架構整理，翊文：「要怎麼避免以後再發生這些問題」）。npm test 會跑，違規就失敗。
//   1. 最上層只放清單裡的東西（以前被誤 commit 過暫存檔 body_tmp.md）。真的要加新的最上層檔案／資料夾，改下面的 TOP 並在 PR 說明為什麼。
//   2. 模擬腳本只放 test/sim/（以前 test/ 平放 32 支，還有壹支是重複的舊版）。
//   3. shared/ 第一層只准放子資料夾（core、npc、stock、world、story、social、game、casino、coop、cellar、discord），不准在第一層放 .js 檔（11-20 第三輪，翊文同意）；新系統開新資料夾，一個系統一個字。
//   4. 檔名不准用數字結尾（logic3.js、content4.js 這種看不出用途）。
//   5. 程式檔（shared/、web/src/ 第一層、functions/）單檔不超過 MAX_LINES 行；已經超過的列在 BIG，只准變小。
//   6. web/src 的 import 不准繞圈（shared/ 的繞圈由 tools/check/check_imports.cjs 擋）。
//   7. 頂層資料夾和 docs 底下幾個要有 README.md（11-29；12-05 加 docs/規則、操作、素材、test/sim）。
//   8～11（12-05）：資料夾名、css、測試檔不用數字結尾；docs 第二層只准六個；有 README 就不另開索引；test 照 shared 的系統名分。content 第一層只放 README.md。
const { spawnSync } = require("../dev/child.cjs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const TOP = [".claude", ".firebaserc", ".github", ".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "assets", "content", "database.rules.json", "docs",
  "firebase.json", "firestore.indexes.json", "firestore.rules", "functions", "package-lock.json", "package.json", "shared", "test", "tools", "version.json",
  "vite.config.js", "web"];
const fs = require("fs");
const MAX_LINES = 1200;
// 11-20 已經超過的：數字是現在的行數，只准變小（變小了就把這裡的數字改小；降到 1,200 以下就刪掉這行）
const BIG = { "web/src/core/ui_core.js": 1248, "web/src/fx/fx_sound.js": 1323 }; // 12-05：ui_bank 拆到 1,200 以下拿掉；ui_core 拆了兩段；fx_sound 是一整個聲音的閉包，AI 聽不到、先不拆
// 11-20 以前就有的數字檔名：之後改名了就從這裡拿掉
const OLD_NUM = []; // 11-29 舊的四支都改名了（docs/規則/改名對照.md）；不要再加
// 這幾個資料夾的第一層只准放這些檔，新檔一律放進子資料夾（11-20 資料夾結構第二輪）
const FIRST_LEVEL = { tools: ["README.md"], test: ["README.md", "load_shared.cjs", "run_all.cjs", "esm_smoke.mjs", "tmp_dir.cjs"], functions: ["README.md", "index.js", "options.js", "package.json", "package-lock.json"], "web/src": [],
  docs: ["README.md", "現況.md", "未來更新.md"], "test/sim": ["README.md"], content: ["README.md"] }; // test/sim 12-05 起照系統分子資料夾 // docs 12-05 加：產生檔「音效與特效總表.md」的舊副本留在第一層沒人發現
// 7. 這些資料夾要有 README（11-29：新人第壹天找不到入口；壹份短的索引就好）
const NEED_README = ["assets", "content", "docs", "docs/決定", "docs/規劃", "docs/規則", "docs/操作", "docs/素材", "functions", "shared", "test", "test/sim", "tools", "web"];
const DOCS_DIRS = ["規劃", "規則", "操作", "素材", "決定", "維護日誌"]; // 9. docs 第二層只准這六個（12-05）
const TEST_EXTRA = ["tools", "web", "sim", "content"]; // 11. test/ 除了 shared 的系統名，還可以有這幾個
const CODE = /^(shared\/.*|web\/src\/(?!css\/|assets\/).*|functions\/(?!shared\/|node_modules\/).*)\.(js|cjs|mjs)$/;
function check(files, readText = f => fs.readFileSync(path.join(ROOT, f), "utf8")) {
  const bad = [];
  const top = new Set(files.map(f => f.split("/")[0]));
  for (const t of top) if (!TOP.includes(t)) bad.push(`最上層多了「${t}」：不在 tools/check/repo_rules.cjs 的 TOP 清單（暫存檔不要 commit；真的要加就改清單）`);
  for (const f of files) { const m = f.match(/^(test\/sim|tools|test|functions|web\/src|docs|content)\/([^/]+)$/); if (m && !FIRST_LEVEL[m[1]].includes(m[2])) bad.push(`${f}：${m[1]}/ 第一層不放新檔，放進子資料夾（見 AGENTS.md 第 4 節）`); }
  for (const f of files) if (/^web\/src\/css\//.test(f) && !/^web\/src\/css\/(core|rooms|panels|fx)\/[^/]+(\/[^/]+)?$/.test(f)) bad.push(`${f}：css 照畫面檔的分法放 web/src/css/core、rooms（bank、casino）、panels、fx（12-05）`);
  // functions/ 部署時只上傳自己這個資料夾：import 指到外面（例如 ../../shared/）本機測試會過、上線容器卻起不來（12-05 PR 1202 部署失敗）
  for (const f of files) {
    if (!/^functions\/(?!shared\/|node_modules\/).*\.(js|mjs)$/.test(f)) continue;
    for (const m of readText(f).matchAll(/^import\s[^"']*["'](\.{1,2}\/[^"']+)["']/gm)) {
      const to = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
      if (!to.startsWith("functions/")) bad.push(`${f}：import "${m[1]}" 指到 functions/ 外面；部署只上傳 functions/，要用 functions/shared/ 的那份（例如 "../shared/bank/loan.js"）`);
    }
  }
  // 8～11（12-05 資料夾整理 I，翊文：「讓之後新增的東西自動照結構走」；目標結構在 docs/規則/目標結構.md）
  const dirs = new Set(); for (const f of files) { const p = f.split("/"); for (let i = 1; i < p.length; i++) dirs.add(p.slice(0, i).join("/")); }
  // 8. 名字不用數字結尾：資料夾（週、日期、序號的備用週除外；docs 不管）、css、測試檔
  for (const d of dirs) if (/\d$/.test(d.split("/").pop()) && !/^docs\/|^content\/weeks\/(\d{4}-W\d{2}|備用\/常青\d+)$|^content\/notices\/\d{4}-\d{2}$/.test(d)) bad.push(`${d}/：資料夾名不要用數字結尾（cellar2、ui2 這種看不出差別），取個看得出用途的名字`);
  for (const f of files) if (/^(web\/src\/css|test)\/(.*\/)?[^/]*[a-z_]\d(\.test)?\.(css|c?js|mjs)$/i.test(f)) bad.push(`${f}：檔名不要用數字結尾，取個看得出用途的名字`);
  // 9. docs 第二層只准六個資料夾
  for (const d of dirs) { const m = /^docs\/([^/]+)$/.exec(d); if (m && !DOCS_DIRS.includes(m[1])) bad.push(`docs/${m[1]}/：docs 底下只放 ${DOCS_DIRS.join("、")}，放進對的那個（見 docs/規則/目標結構.md）`); }
  // 10. 一個資料夾一個入口：有 README.md 就不要再放「索引.md」當目錄（12-05 素材索引.md 併成 README）
  for (const f of files) if (/(^|\/)[^/]*索引\.md$/.test(f) && files.includes(path.posix.dirname(f) + "/README.md")) bad.push(`${f}：這個資料夾已經有 README.md，目錄寫在 README 裡，不要另開索引`);
  // 11. 測試照原始碼分：test/ 和 test/sim/ 的子資料夾名要是 shared/ 的系統名（test/ 另外可以有 tools、web、sim、content）
  const sys = new Set(files.filter(f => /^shared\/[^/]+\//.test(f)).map(f => f.split("/")[1]));
  for (const d of dirs) {
    const m = /^test\/([^/]+)$/.exec(d), s = /^test\/sim\/([^/]+)$/.exec(d);
    if (m && !sys.has(m[1]) && !TEST_EXTRA.includes(m[1])) bad.push(`${d}/：test 的資料夾照原始碼分，名字要是 shared/ 的系統名或 ${TEST_EXTRA.join("、")}`);
    if (s && !sys.has(s[1])) bad.push(`${d}/：模擬照系統分，資料夾名要是 shared/ 的系統名`);
  }
  for (const f of files) if (/^test\/sim[^/]*\.c?js$/.test(f)) bad.push(`${f}：模擬腳本放 test/sim/`);
  for (const f of files) if (/^shared\/[^/]+\.js$/.test(f)) bad.push(`${f}：shared/ 第一層只放子資料夾，放進系統的資料夾（core、npc、stock、world、story、social、game、casino、coop、cellar、discord），新系統就開新資料夾`);
  for (const f of files) if (/^(shared|web\/src|functions|tools)\/(.*\/)?[^/]*[a-z_]\d\.(js|cjs|mjs)$/i.test(f) && !OLD_NUM.includes(f)) bad.push(`${f}：檔名不要用數字結尾，取個看得出用途的名字`);
  for (const f of files) {
    if (!CODE.test(f) || /^functions\/shared\//.test(f)) continue;
    const n = readText(f).split("\n").length, cap = BIG[f] || MAX_LINES;
    if (n > cap) bad.push(`${f}：${n} 行，超過 ${cap} 行（照分段拆成幾支，見 AGENTS.md 第 4 節）`);
  }
  for (const d of NEED_README) if (!files.includes(d + "/README.md")) bad.push(`${d}/ 少了 README.md：寫壹份短的索引（放什麼、什麼時候看）`);
  bad.push(...webCycles(files, readText));
  return bad;
}
// web/src 的 import 繞圈（A → B → … → A）
function webCycles(files, readText) {
  const web = files.filter(f => /^web\/src\/(?!css\/|assets\/).*\.js$/.test(f)), g = {};
  for (const f of web) g[f] = [...readText(f).matchAll(/from "(\.{1,2}\/[\w/.]+\.js)"/g)].map(m => path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]))).filter(x => x !== f && web.includes(x));
  const out = [], state = {}, stack = [];
  const dfs = f => { state[f] = 1; stack.push(f); for (const d of g[f]) { if (state[d] === 1) out.push("web/src 的 import 繞圈了：" + [...stack.slice(stack.indexOf(d)), d].map(x => x.slice(8)).join(" → ") + "（共用的東西搬到下層的檔，或用 PANELS／ADDONS 登記）"); else if (!state[d]) dfs(d); } stack.pop(); state[f] = 2; };
  for (const f of web) if (!state[f]) dfs(f);
  return out;
}
if (require.main === module) {
  const r = spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" });
  const files = r.stdout.split("\0").filter(Boolean);
  const bad = check(files);
  if (bad.length) { bad.forEach(b => console.log("✗ " + b)); console.log(`${bad.length} 個問題`); process.exit(1); }
  console.log(`資料夾的規矩：${files.length} 個檔都對`);
}
module.exports = { check, FIRST_LEVEL, TOP, MAX_LINES, BIG, NEED_README };
