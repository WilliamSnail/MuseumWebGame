// 本週計畫：一週只看這一份（12-11 翊文：「照這樣重整」；以前故事、主幹、線索、館藏日分在帳本四處，沒寫誰蓋過誰）
//   npm run story:week -- --week 2026-W52     day:plan 和 ledger -- today 也會印
//   順序：故事和看懂照 main.core.arc；收線、去處、理智檢定照 extend.weeks；週三館藏照 main.core.relics；trunk 只剩初代方向
"use strict";
const fs = require("fs"), path = require("path");
const { outsideOf } = require("./event_check.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const list = v => (Array.isArray(v) ? v : []);

// 藍圖用「W52」這種短寫，只蓋 2026-W51～2027-W10
function shortKey(week) {
  if (week < "2026-W51" || week > "2027-W10") return "";
  return week.slice(5);
}

function weekPlan(ledger, week) {
  const L = ledger || {}, core = (L.main && L.main.core) || {}, k = shortKey(week);
  if (!k) return "";
  const find = rows => list(rows).find(r => String(r.week).replace(/^\d{4}-/, "").startsWith(k)); // 藍圖有的寫 W02、有的寫 2027-W01
  const story = find(core.arc && core.arc.weeks), out = find(core.arc && core.arc["外面"]);
  const relic = list(core.relics && core.relics.line).find(r => r.week === week), draft = find(core.relics && core.relics["第壹批"]);
  const step = list(core.trunk && core.trunk.weeks).find(r => r.week === week);
  const x = L.extend && L.extend.weeks && L.extend.weeks[week];
  if (!story && !x && !list(core.relics && core.relics.line).some(r => r.week === week)) return "";
  const lines = [`【本週計畫 ${week}】故事照這裡；收線、去處、理智檢定照下面的 extend；兩邊的畫面一起放`];
  if (story) {
    const scripted = !!(L.extend && L.extend.weeks && L.extend.weeks[week] && L.extend.weeks[week].script); // 有劇本就照劇本，草稿的看懂和規矩不印（決定 0203）
    lines.push(`  看得到：${story["看得到"]}`, `  玩家懂了：${story["懂了"]}`);
    if (!scripted) lines.push(`  看懂（草稿）：${story["看懂"]}`);
    if (!scripted && core.arc["規矩"]) lines.push(`  規矩：${core.arc["規矩"]}`);
  }
  const outs = outsideOf(L, week);
  if (outs.length) outs.forEach(e => lines.push(`  館外 ${e.day}：${e.see || e.what}`));
  else if (out) lines.push(`  城裡：${out["事"]}（地圖：${out["地圖"]}）`);
  if (relic) lines.push(`  週三館藏：〈${relic.title}〉｜${relic.step}（${relic["走到哪"]}）｜掛在：${relic["掛在哪"]}｜物證：${relic["物證"]}｜文化部：${relic["文化部"]}`);
  if (draft) lines.push(`  館藏樣稿：${list(draft["樣稿"]).join(" ／ ")}`);
  if (step) lines.push(`  初代方向：${step["初代方向"]}`);
  if (!story) lines.push("  （藍圖沒有這一週：照 extend）");
  if (x && !x.script) lines.push("  ★ 這週的劇本還沒寫（寫法看 docs/規劃/劇情/README.md「寫劇本的流程」）");
  return lines.join("\n");
}
module.exports = { weekPlan, shortKey };

if (require.main === module) {
  const a = process.argv.slice(2), i = a.indexOf("--week");
  if (i < 0) { console.error("用法：npm run story:week -- --week 2026-W52"); process.exit(1); }
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8"));
  console.log(weekPlan(ledger, a[i + 1]) || "這一週沒有本週計畫");
}
