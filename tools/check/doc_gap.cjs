// 改了程式，還有哪幾份文件寫著它、這個 PR 卻沒看（12-25，翊文：「流程有什麼問題讓改了之後沒改開發文件也解決一下」）
// 那天逐點對，找到九十幾處過期。日誌都有寫「文件改了：某某」，可是檢查只看有沒有寫到一份，別份沒人看；而且只翻規則和操作，決定、規劃從來沒翻過
// 找兩種：
//   一、設定（shared/core/config.js 的 NUM）的數字改了：寫到那個名字的句子，或同一句有欄位名和舊數字的。**擋**：那一份要嘛這個 PR 改到，要嘛日誌寫到它的名字（「文件不用改：查了 某某.md，原因」）
//   二、改到的匯出名字（函式、常數）：寫到它的句子。只提醒：回頭試 12-25 的 PR，十句有九句只是講它在哪支檔。太多份在提的（超過 FEW 份）不列
// 維護日誌、舊的規劃、設計建議、已經上線或停掉的規劃不找
// 誰在用：tools/check/log_proof.cjs（第八條）、每月 1 號對文件（docs/操作/新人演練.md〈順便對一次文件〉，用 --since）
// 用法：node tools/check/doc_gap.cjs                   這個分支跟 origin/main 比，現在還沒交代的
//       node tools/check/doc_gap.cjs --since 2026-12-01  那天以後合併的 PR，一支一支列出數字改了沒交代的（對文件時從這裡開始）；--all 連名字的也列
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), CONFIG = "shared/core/config.js";
const FEW = 4, CODE = /^(shared|web\/src|functions|tools)\/.+\.(js|cjs|mjs)$/, LOG = /^docs\/維護日誌\/\d{4}\/.+\.md$/;
const live = f => /^(AGENTS|README)\.md$|^docs\/(規則|操作|決定)\/|^docs\/[^/]+\.md$|^docs\/進度\/|^content\/.*README\.md$|^content\/schedule\/[^/]+\.md$|^tools\/.*\.md$|^docs\/規劃\/(?!舊的\/)(?!.*\/建議\/)/.test(f) && !/未來更新\.md$|決定\/README\.md$|檔案表\.md$|改名對照\.md$|介面檢查紀錄\.md$/.test(f);
const { same } = require("./doc_nums.cjs"), { DONE, headOf } = require("./doc_paths.cjs"), { who } = require("../dev/who_links.cjs");

// 兩份設定差在哪：[{ path: "NUM.a.b", was }]。新加的不算（沒有文件寫舊的）
function numDiff(a, b, at = "NUM", out = []) {
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) { for (const k of Object.keys(a)) numDiff(a[k], b[k], at + "." + k, out); return out; }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path: at, was: a });
  return out;
}
const word = w => new RegExp("(^|[^\\w$])" + w.replace(/\$/g, "\\$") + "([^\\w$]|$)");
const nums = l => [...l.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(萬|億|%)?/g)];
// 設定裡每個欄位名出現幾次：到處都有的（dayCap、spend）要連上一層的名字也在同一句才算
function leaves(o, out = {}) { if (o && typeof o === "object" && !Array.isArray(o)) for (const k of Object.keys(o)) { out[k] = (out[k] || 0) + 1; leaves(o[k], out); } return out; }
// docs：{ 檔: 內容 }；changed、names：改到的設定和名字；count：leaves(NUM)。回傳 Map(檔 → [{ at, text, why, hard }])，hard ＝ 數字改了那種
function mentions({ docs, changed = [], names = [], count = {} }) {
  const out = new Map(), add = (f, i, l, why, hard = false) => { const at = `${f}:${i + 1}`, r = out.get(f) || []; if (!r.some(x => x.at === at)) { r.push({ at, text: l.trim().slice(0, 90), why, hard }); out.set(f, r); } };
  const files = Object.entries(docs).filter(([f, t]) => live(f) && !(/^docs\/規劃\//.test(f) && DONE.test(headOf(t))));
  for (const { path: p, was } of changed) {
    const seg = p.split("."), leaf = seg.pop(), hit = word(leaf), full = p.slice(4), up = (count[leaf] || 0) > 1 ? word(seg.pop()) : null;
    for (const [f, t] of files) {
      if (!t.includes(leaf)) continue; const L = t.split(/\r?\n/), head = L.find(l => /^(- |> )狀態：/.test(l)) || "";
      if (/^docs\/決定\//.test(f) && (head.includes(leaf) || /看 `NUM`/.test(head))) continue; // 狀態行已經寫了那個名字，或說看 NUM
      L.forEach((l, i) => { if (!hit.test(l.replace(/npm run/g, ""))) return; if (l.includes(full)) add(f, i, l, p, true); else if ((!up || up.test(l)) && typeof was === "number" && Math.abs(was) > 1 && nums(l).some(m => same(m[1], m[2], was))) add(f, i, l, `${p}（以前 ${was}）`, true); });
    }
  }
  for (const n of names) {
    const rows = who(n, Object.fromEntries(files)).flatMap(g => g.rows).map(r => ({ f: r.at.replace(/:\d+$/, ""), i: +/\d+$/.exec(r.at)[0] - 1, text: r.text }));
    if (new Set(rows.map(r => r.f)).size <= FEW) rows.forEach(r => add(r.f, r.i, r.text, n));
  }
  return out;
}
// 還沒交代的：這個 PR 沒改到，日誌也沒寫到名字
function gaps(found, touched, logText) {
  const said = f => { const b = path.posix.basename(f, ".md"), n = /^\d{4}(?=-)/.exec(b); return logText.includes(b === "README" ? f : b) || (n && /^docs\/決定\//.test(f) && new RegExp(`(^|\\D)${n[0]}(\\D|$)`).test(logText)); };
  return [...found].filter(([f]) => !touched.includes(f) && !said(f));
}
const lines = (list, each = 2, max = 12) => { const out = []; for (const [, rows] of list) { rows.slice(0, each).forEach(r => out.push(`${r.at}　[${r.why}]　${r.text}`)); if (rows.length > each) out.push(`  （這份還有 ${rows.length - each} 處）`); } return out.length > max ? [...out.slice(0, max), `還有 ${out.length - max} 行，看 node tools/check/doc_gap.cjs`] : out; };

// ---------- 讀 git ----------
const git = a => String(require("../dev/child.cjs").execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));
let seq = 0;
async function numAt(rev, dir) { const f = path.join(dir, `c${seq++}.mjs`); fs.writeFileSync(f, git(["show", `${rev}:${CONFIG}`])); return (await import(require("url").pathToFileURL(f).href)).NUM; }
// a..b 之間改到的設定和匯出名字
async function changesOf(a, b, dir) {
  const { touchedNames } = require("./log_proof.cjs"), { isContentFile } = require("../release/changed_files.cjs");
  const touched = git(["diff", "--name-only", `${a}...${b}`]).split("\n").filter(Boolean), code = touched.filter(f => CODE.test(f) && !isContentFile(f)); if (!code.length) return { touched, changed: [], names: [], count: {} };
  const names = new Set();
  for (const part of git(["diff", "-U0", `${a}...${b}`, "--", ...code]).split(/^diff --git /m).slice(1)) {
    const f = (/^\+\+\+ b\/(.+)$/m.exec(part) || /^--- a\/(.+)$/m.exec(part) || [])[1], p = f && path.join(ROOT, f.trim()), gone = part.split("\n").filter(l => /^-(?!--)/.test(l)); if (!p || !gone.length || !fs.existsSync(p)) continue;
    touchedNames(fs.readFileSync(p, "utf8"), gone).forEach(n => names.add(n));
  }
  names.delete("NUM"); const from = git(["merge-base", a, b]).trim(), old = code.includes(CONFIG) ? await numAt(from, dir) : null;
  return { touched, names: [...names], changed: old ? numDiff(old, await numAt(b, dir)) : [], count: leaves(old) };
}
const tmp = () => fs.mkdtempSync(path.join(require("os").tmpdir(), "doc_gap_"));
async function check(a, b, logText, docs = require("../dev/who_links.cjs").load(), dir = tmp()) { const c = await changesOf(a, b, dir); return gaps(mentions({ docs, ...c }), c.touched, logText); }
const hard = list => list.map(([f, rows]) => [f, rows.filter(r => r.hard)]).filter(([, rows]) => rows.length);
async function main(argv) {
  const docs = require("../dev/who_links.cjs").load(), i = argv.indexOf("--since"), dir = tmp(), read = (rev, list) => list.filter(f => LOG.test(f)).map(f => { try { return git(["show", `${rev}:${f}`]); } catch { return ""; } }).join("\n");
  if (i < 0) { const g = await check("origin/main", "HEAD", read("HEAD", git(["diff", "--name-only", "origin/main...HEAD"]).split("\n")), docs, dir); console.log(g.length ? lines(g, 9, 99).join("\n") : "沒有漏掉的"); return; }
  let n = 0, all = 0;
  for (const row of git(["log", "--merges", "--first-parent", `--since=${argv[i + 1]} 00:00`, "--format=%H %s", "origin/main"]).split("\n").filter(Boolean)) {
    const m = row.slice(0, 40), pr = (/#(\d+)/.exec(row) || [])[1]; if (!pr) continue; n++;
    let g = await check(m + "^1", m + "^2", read(m, git(["diff", "--name-only", `${m}^1...${m}^2`]).split("\n")), docs, dir); if (!argv.includes("--all")) g = hard(g); if (!g.length) continue; all++;
    console.log(`PR ${pr} ${row.split("/").pop()}（${g.length} 份）`); lines(g).forEach(l => console.log("  " + l));
  }
  console.log(`${n} 支 PR，${all} 支有沒交代的`);
}
module.exports = { numDiff, leaves, mentions, gaps, hard, lines, check, live, FEW };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
