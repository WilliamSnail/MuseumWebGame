// 規劃的狀態：每份規劃開頭一行寫做到哪，索引的「狀態」那欄自動填，做完沒回頭改會被擋（12-23，翊文：「會一直過期的文件要怎麼處理，索引需不需要雙向連結」）
//   以前：規劃做完了，開頭還寫「還沒寫程式」，資料夾的索引又抄一次「開工中」；十二月對一次就查出三十幾份。
//   現在：狀態只寫在規劃自己的開頭 15 行，一行：狀態：還沒做｜做到一半｜已上線｜停掉｜參考（一句說明，寫決定編號）
//     還沒做、做到一半：檔名一定要出現在 docs/未來更新.md。事情做完、那行刪掉，這裡就會擋，叫你回來改狀態。這就是兩邊互相連著，不用人記。
//     已上線、停掉：算歷史，doc_paths 不再查裡面的檔名。停掉的搬到 docs/規劃/舊的/。參考：原則、素材、範本，一直會查的。
//   各資料夾 README 的表（| 檔 | 是什麼 | 狀態 |）第三欄由這支填，不要手寫；「是什麼」那欄不要寫做到哪。
// 用法：node tools/content/plan_index.cjs          重填索引
//       node tools/content/plan_index.cjs --check  只檢查（npm test 跑）
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), DIR = "docs/規劃";
const STATES = ["還沒做", "做到一半", "已上線", "停掉", "參考"], OPEN = ["還沒做", "做到一半"], LINE = new RegExp(`^>?\\s*狀態：(${STATES.join("|")})(?:（(.+)）)?\\s*$`);
const SKIP = /README\.md$|^docs\/規劃\/舊的\/|舊內容原文索引\//, HEAD = "| 檔 | 是什麼 | 狀態 |";
function statusOf(text) { for (const l of String(text).split(/\r?\n/).slice(0, 15)) { const m = LINE.exec(l); if (m) return { state: m[1], note: m[2] || "" }; } return null; }
const PROGRESS = /開工中|草案|草稿|等翊文|只有規劃|還沒|已上線|做好了|做完/;
// plans：{ 檔: 內容 }、todo：未來更新.md → 問題清單
function check(plans, todo, indexes = {}) {
  const bad = [];
  for (const [f, t] of Object.entries(plans)) {
    const s = statusOf(t), b = path.posix.basename(f); if (!s) { bad.push(`${f}：開頭 15 行內要有一行「狀態：${STATES.join("｜")}（一句說明）」`); continue; }
    if (OPEN.includes(s.state) && !todo.includes(b)) bad.push(`${f}：寫「${s.state}」，可是 docs/未來更新.md 沒有提到它。做完了就把狀態改成「已上線（決定編號）」；真的還要做，就在未來更新加一行、寫上檔名`);
  }
  for (const [f, t] of Object.entries(indexes)) { if (fill(f, t, plans) !== t) bad.push(`${f}：狀態那欄不是最新的，跑 node tools/content/plan_index.cjs`); for (const l of t.split("\n")) { const c = l.split("|"); if (/^\| `[^`]+\.md` \|/.test(l) && c.length > 3 && PROGRESS.test(c[2])) bad.push(`${f}：「是什麼」那欄不要寫做到哪（${PROGRESS.exec(c[2])[0]}），狀態欄會自動填：${c[1].trim()}`); } }
  return bad;
}
function fill(file, text, plans) {
  const dir = path.posix.dirname(file); let on = false;
  return text.split("\n").map(l => {
    if (/^\| 檔 \| 是什麼 \|/.test(l)) { on = true; return HEAD; } if (on && /^\|[-| ]+\|$/.test(l)) return "|---|---|---|"; if (!/^\|/.test(l)) { on = false; return l; } if (!on) return l;
    const c = l.split("|"), names = [...c[1].matchAll(/`([^`]+\.md)`/g)].map(m => plans[`${dir}/${m[1]}`]).filter(Boolean).map(statusOf).filter(Boolean), s = names.length === 1 ? names[0].state + (names[0].note ? `：${names[0].note.replace(/\|/g, "、")}` : "") : "";
    return `|${c[1]}|${c[2]}| ${s}${s ? " " : ""}|`;
  }).join("\n");
}
function load() {
  const read = f => fs.readFileSync(path.join(ROOT, f), "utf8").split("\r\n").join("\n"), all = []; const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.md$/.test(p)) all.push(p); }); walk(DIR);
  const pick = fn => Object.fromEntries(all.filter(fn).map(f => [f, read(f)]));
  return { plans: pick(f => !SKIP.test(f)), indexes: pick(f => /README\.md$/.test(f) && !/舊的\//.test(f) && read(f).split("\n").some(l => /^\| 檔 \| 是什麼 \|/.test(l))), todo: require("../dev/road_read.cjs").text(ROOT) };
}
// 把每個索引的「狀態」那欄照規劃本身填好（regen.cjs 也叫這個）；回傳改到的檔
function write(L = load()) {
  const out = [];
  for (const [f, t] of Object.entries(L.indexes)) { const n = fill(f, t, L.plans); if (n !== t) { fs.writeFileSync(path.join(ROOT, f), n); L.indexes[f] = n; out.push(f); } }
  return out;
}
// 合併撞到索引：兩邊每一段都是同樣幾列、只有「狀態」那欄不一樣，就先拿一邊（之後 write 重填）；其他的回 null，要人解
function mergeRows(text) {
  let ok = true; const key = s => s.trim().split("\n").map(l => /^\|/.test(l) ? l.split("|").slice(1, 3).join("|") : null);
  const out = text.replace(/^<<<<<<< [^\n]*\n([\s\S]*?)^=======\n([\s\S]*?)^>>>>>>> [^\n]*\n/gm, (m, a, b) => { const x = key(a), y = key(b); if (x.includes(null) || y.includes(null) || x.join("\n") !== y.join("\n")) ok = false; return a; });
  return ok ? out : null;
}
module.exports = { STATES, statusOf, check, fill, load, write, mergeRows, LINE };
if (require.main === module) {
  const L = load();
  if (!process.argv.includes("--check")) write(L).forEach(f => console.log("更新 " + f));
  const bad = check(L.plans, L.todo, L.indexes); bad.forEach(b => console.log("✗ " + b)); const n = {}; Object.values(L.plans).forEach(t => { const s = statusOf(t); if (s) n[s.state] = (n[s.state] || 0) + 1; });
  console.log(bad.length ? `規劃的狀態：${bad.length} 處要改` : `規劃的狀態：都對（${STATES.filter(s => n[s]).map(s => `${s} ${n[s]}`).join("、")}）`); process.exit(bad.length ? 1 : 0);
}
