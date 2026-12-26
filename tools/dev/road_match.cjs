// 路線圖那一行，跟一篇日誌的題目（或一句「這次要做什麼」）是不是同一件事（翊文 12-24：「審查完也要看流程有什麼需要補的…避免以後再出錯」）
//   那天查到兩行早就做完、沒人刪，其中一行又被派出去重做一次。日誌沒引翊文的話時，log_proof 的第六條認不出來，所以改看字像不像
//   做法：兩邊都拆成連續兩個中文字，看短的那邊有幾成在另一邊。12-22～12-24 的 308 個 PR 試過：九成以上沒刪的，兩行都是真的忘了；六到九成有對有錯，只提醒
// 誰在用：tools/check/log_proof.cjs（九成以上又沒動那行：擋；那行的「誰」就是寫日誌的 session，七成就擋）、tools/content/new_doc.cjs（寫完日誌印六成以上的）、tools/dev/new_worktree.cjs（開工時印像的那幾行和做過的日誌）
// 用法：node tools/dev/road_match.cjs "模擬接上排隊"
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), ROAD = "docs/未來更新.md";
const SURE = 0.9, OWN = 0.7, MAYBE = 0.6, FEW = 3, LONG = 6; // FEW：不到三組字的題目太短，比不準；LONG：等著的行題目常常只寫東西的名字，要長一點才比
function pairs(s) {
  const out = new Set();
  for (const w of String(s).split(/[^\u4e00-\u9fff]+/)) for (let i = 0; i + 1 < w.length; i++) out.add(w.slice(i, i + 2));
  return out;
}
const share = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return a.size ? n / a.size : 0; };
function score(a, b) { const A = pairs(a), B = pairs(b); return A.size < FEW || B.size < FEW ? 0 : Math.max(share(A, B), share(B, A)); }
// 一行的題目：粗體那段；沒有粗體就是第一個「｜」前面。引用的話不算
const headOf = l => ((/\*\*(.+?)\*\*/.exec(l) || [])[1] || l.split("｜")[0]).replace(/「[^」]*」/g, "");
const titleOf = file => path.posix.basename(file, ".md").split("_").slice(2).join("_"); // 12-24_翊文_題目.md
const openRows = text => text.split(/\r?\n/).filter(l => /^\s*- (⬜|🔶)/u.test(l));
function alike(title, roadmap, min = MAYBE) {
  return openRows(roadmap).map(l => ({ line: l, head: headOf(l), score: score(title, headOf(l)) })).filter(r => r.score >= min).sort((a, b) => b.score - a.score);
}
function doneLogs(say, files, min = MAYBE) {
  return files.map(f => ({ file: f, score: score(say, titleOf(f)) })).filter(r => r.score >= min).sort((a, b) => b.score - a.score || (a.file < b.file ? 1 : -1));
}
const readRoad = (root = ROOT) => fs.readFileSync(path.join(root, ROAD), "utf8");
// 最近幾篇日誌（檔名排最後的）
function lastLogs(n = 400, root = ROOT) {
  const base = path.join(root, "docs", "維護日誌"), y = fs.readdirSync(base).filter(d => /^\d{4}$/.test(d)).sort().pop();
  return fs.readdirSync(path.join(base, y)).filter(f => f.endsWith(".md")).sort().slice(-n).map(f => `docs/維護日誌/${y}/${f}`);
}
const short = s => s.trim().slice(0, 60);
// 開工時：像的路線圖行、做過的日誌各列幾個
function startText(say, root = ROOT) {
  const rows = alike(say, readRoad(root)).slice(0, 3), logs = doneLogs(say, lastLogs(400, root)).slice(0, 3);
  return [rows.length ? "路線圖已經有很像的（同一件事就接那一行，不要多寫一行）：\n" + rows.map(r => "  " + short(r.line)).join("\n") : "", logs.length ? "可能已經做過，先打開看：\n" + logs.map(r => "  " + r.file).join("\n") : ""].filter(Boolean).join("\n");
}
module.exports = { SURE, OWN, MAYBE, LONG, pairs, score, headOf, titleOf, alike, doneLogs, startText, readRoad };
if (require.main === module) {
  const q = process.argv.slice(2).join(" "); if (!q) { console.error('用法：node tools/dev/road_match.cjs "這次要做什麼"'); process.exit(1); }
  console.log(startText(q) || "路線圖和最近的日誌都沒有像的");
}
