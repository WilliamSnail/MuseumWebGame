// 同壹週的每日檔裡，同壹句話不要重複太多天（翊文 11-29：W48 讀者說「小帳旁邊那壹行」「多留壹格空白」天天出現，到第四次就變儀式）
// 做法：每天的文字只留中文字，切成 N 個字的片段；同壹片段出現在 MAX_DAYS 天以上就報。
// 2026-11-30 以後開始的週報錯（npm test 擋）；以前的週只印警告。固定格式的開頭（每天都要有的欄位）寫進 FRAMES。
// 帳本劇本那天的必寫句（extend.weeks.<週>.script.dN.must）不算：要原樣放、改不了（12-27，跟 tic_check 壹樣）。
// 用法：node tools/content/day/repeat_check.cjs
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const N = 7, MAX_DAYS = 3, FROM = "2026-11-30";
// 每天固定的開頭，不算重複（加的時候寫原因）
const FRAMES = [
  "守夜的警衛在值班紀錄上寫", // W46 的固定欄位：每天壹則值班紀錄
];
const han = s => String(s).replace(/[^一-鿿]/g, "");
function dayGrams(obj, fixed = []) {
  const out = new Set(), cut = [...FRAMES, ...fixed].map(han).filter(Boolean);
  const walk = o => {
    if (typeof o === "string") {
      if (o.includes("<")) return; // svg、html 不看
      let t = han(o);
      cut.forEach(f => { t = t.split(f).join("|"); });
      t.split("|").forEach(part => { for (let i = 0; i + N <= part.length; i++) out.add(part.slice(i, i + N)); });
    } else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(obj);
  return out;
}
// 連在壹起的片段併成壹句，訊息比較好讀
function joinGrams(grams) {
  const left = new Set(grams), out = [];
  for (const g of grams) {
    if (!left.has(g)) continue;
    if (grams.some(x => left.has(x) && x !== g && x.slice(1) === g.slice(0, -1))) continue; // 不是開頭
    let s = g, cur = g; left.delete(g);
    for (;;) { const nx = grams.find(x => left.has(x) && x.slice(0, -1) === cur.slice(1)); if (!nx) break; s += nx.slice(-1); cur = nx; left.delete(nx); }
    out.push(s);
  }
  return out;
}
// days：{ d1: 物件, …, d7: 物件 }；fixed：{ d1: [必寫句], … }。回傳重複太多天的句子 [{ text, days }]
function repeatsInWeek(days, fixed = {}) {
  const count = new Map();
  Object.keys(days).forEach(d => dayGrams(days[d], fixed[d]).forEach(g => count.set(g, (count.get(g) || 0) + 1)));
  const bad = [...count].filter(([, n]) => n > MAX_DAYS);
  const most = new Map(bad);
  return joinGrams(bad.map(([g]) => g)).map(text => ({ text, days: Math.max(...[...most].filter(([g]) => text.includes(g)).map(([, n]) => n)) }));
}
// 帳本劇本每天的必寫句：{ 週: { dN: [句子] } }
function scriptMust(ledgerFile = path.join(ROOT, "content", "story", "帳本.json")) {
  let weeks = {};
  try { weeks = (JSON.parse(fs.readFileSync(ledgerFile, "utf8")).extend || {}).weeks || {}; } catch (e) { return {}; }
  const out = {};
  for (const [w, x] of Object.entries(weeks)) {
    const sc = (x && x.script) || {};
    out[w] = {};
    for (const [d, v] of Object.entries(sc)) if (/^d\d$/.test(d) && v && Array.isArray(v.must)) out[w][d] = v.must.map(m => m && m.text).filter(Boolean);
  }
  return out;
}
function checkAll(dir = path.join(ROOT, "content", "weeks"), must = scriptMust()) {
  const errors = [], warnings = [];
  for (const w of fs.readdirSync(dir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort()) {
    const wd = path.join(dir, w), days = {};
    for (let d = 1; d <= 7; d++) { const f = path.join(wd, `d${d}.json`); if (fs.existsSync(f)) days["d" + d] = JSON.parse(fs.readFileSync(f, "utf8")); }
    let start = "";
    try { start = JSON.parse(fs.readFileSync(path.join(wd, "week.json"), "utf8")).start || ""; } catch (e) { /* 沒有 week.json：當新的週 */ }
    repeatsInWeek(days, must[w] || {}).forEach(r => (start && start < FROM ? warnings : errors).push(`${w}：「${r.text}」出現在 ${r.days} 天（壹週最多 ${MAX_DAYS} 天，換別的說法）`));
  }
  return { errors, warnings };
}
module.exports = { N, MAX_DAYS, FROM, FRAMES, dayGrams, joinGrams, repeatsInWeek, scriptMust, checkAll };
if (require.main === module) {
  const { errors, warnings } = checkAll();
  warnings.forEach(x => console.log("警告 " + x));
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `同壹句重複太多天：${errors.length} 處沒過` : `同壹句重複：都過了（${warnings.length} 個舊週的警告）`);
  process.exit(errors.length ? 1 : 0);
}
