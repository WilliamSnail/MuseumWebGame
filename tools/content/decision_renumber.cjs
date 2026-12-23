// 決定的號碼跟 main 撞了就自動換下一號（12-22：好幾個 session 同時寫決定，GitHub 上才發現撞號，白跑一次）
//   node tools/content/decision_renumber.cjs         ship 併完 main 會自己跑；換了什麼會印出來
// 只動這個分支新加、還沒進 main 的那幾篇；這個分支改過的檔裡提到舊號碼的也一起改（檔名、「決定 0214」、[0214]）。main 上已經有的不碰
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), DIR = "docs/決定", NO = /^(\d{4})-.+\.md$/;
// 純函式：names 現在有的檔、mine 這個分支新加的 → [{ from, to }]
function plan(names, mine) {
  const used = new Map(); names.filter(n => NO.test(n) && !mine.includes(n)).forEach(n => used.set(+n.slice(0, 4), n)); let next = Math.max(0, ...names.map(n => +(NO.exec(n) || [])[1] || 0)); const out = [];
  mine.filter(n => NO.test(n)).sort().forEach(n => { const k = +n.slice(0, 4); if (!used.has(k)) { used.set(k, n); return; } next++; out.push({ from: n, to: String(next).padStart(4, "0") + n.slice(4) }); used.set(next, n); }); return out;
}
// 內容裡的舊號碼換新的：檔名整個換；「決定 0214」「# 0214 」只在提到這一篇的檔裡換
function swap(text, m) { const a = m.from.slice(0, 4), b = m.to.slice(0, 4); return text.split(m.from).join(m.to).split(encodeURIComponent(m.from.slice(4, -3))).join(encodeURIComponent(m.to.slice(4, -3))).split("決定 " + a).join("決定 " + b).split("# " + a + " ").join("# " + b + " "); }
function run(o = {}) {
  const root = o.root || ROOT, git = o.git || (a => require("../dev/child.cjs").execFileSync("git", ["-c", "core.quotepath=off"].concat(a), { cwd: root, encoding: "utf8" })), base = o.base || "origin/main", dir = path.join(root, DIR);
  const added = git(["diff", "--name-only", "--diff-filter=A", base + "...HEAD"]).split("\n").map(x => x.trim()).filter(Boolean), mine = added.filter(f => f.startsWith(DIR + "/")).map(f => path.posix.basename(f)).filter(n => fs.existsSync(path.join(dir, n))), moves = plan(fs.readdirSync(dir), mine);
  if (!moves.length) return []; const touched = git(["diff", "--name-only", "--diff-filter=AM", base + "...HEAD"]).split("\n").map(x => x.trim()).filter(f => /\.(md|js|cjs|json)$/.test(f));
  for (const m of moves) { for (const f of touched) { const p = path.join(root, f); if (!fs.existsSync(p)) continue; const own = added.includes(f), s = fs.readFileSync(p, "utf8"), t = own ? swap(s, m) : s.split(m.from).join(m.to); if (t !== s) fs.writeFileSync(p, t); } fs.renameSync(path.join(dir, m.from), path.join(dir, m.to)); }
  { // 舊說法的清單也記著決定編號（12-23）：這個分支新加的那幾條跟著換
    const p = path.join(root, "tools/check/old_words.json"); if (fs.existsSync(p)) { let was = []; try { was = JSON.parse(git(["show", base + ":tools/check/old_words.json"])); } catch (e) { /* main 還沒有這份 */ } fs.writeFileSync(p, JSON.stringify(renumberWords(JSON.parse(fs.readFileSync(p, "utf8")), was, moves), null, 2) + "\n"); }
  }
  return moves;
}
function renumberWords(now, was, moves) { const old = new Set(was.map(w => w.word + w.decision)); return now.map(w => { const m = !old.has(w.word + w.decision) && moves.find(x => x.from.startsWith(w.decision + "-")); return m ? { ...w, decision: m.to.slice(0, 4) } : w; }); }
module.exports = { plan, swap, run, renumberWords };
if (require.main === module) { const m = run(); console.log(m.length ? "決定換號：" + m.map(x => x.from.slice(0, 4) + " → " + x.to).join("、") : "決定的號碼沒有撞"); }
