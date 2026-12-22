// 整體審查：從開館第一週連著讀到最新的劇本，看整體有沒有越來越深（翊文 12-22）。
//   npm run story:whole                                    出「從頭讀」「大綱」「讀者說明」三份到 .claude/試讀/整體/（有謎底，不進 repo）
//   npm run story:whole -- --record 一般玩家=7 克蘇魯和哲理=7 故事結構=7   分數記進帳本 main.core.whole，讀到哪一週自己算
// 什麼時候要跑：上次讀完以後又定稿四週，或新的一卷動筆前。到期沒跑，read_check --script-record 會擋下一週。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("./player_text.cjs");
const { choiceNote } = require("../day/day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const LEDGER = path.join(ROOT, "content", "story", "帳本.json");
const EVERY = 4;
const KEEP = new Set(["前情", "書", "禁書", "房間", "幕", "公佈欄", "讀懂", "看懂", "今日特展", "選擇"]);
const COMMON = [
  "從第一行讀到最後一行，分段讀完，不可以跳；不改檔",
  "打 0～10，7 分以上才算過；最後一行寫「可以繼續」或「要先改」",
  "每一條都附原句和週次，不靠印象",
];
const READERS = {
  一般玩家: "哪一週最想看下去、哪一週最想停；用五句白話講完整個故事；現在最想知道什麼；哪些東西你已經忘了是什麼",
  克蘇魯和哲理: "每週一句：這週多知道了什麼、翻掉哪一句舊的；哪幾週只是換句話講同一件事；有沒有越來越古老、越來越大；哪些手法一直重複（列週次）；換成別的怪物還通不通",
  故事結構: "哪些線斷了或拖太久；玩家的選擇後面有沒有人記得；哪一週拿掉也不影響；照大綱，後面幾週跟前面哪裡重複或打架",
};

const weeksOf = ledger => (ledger.extend && ledger.extend.weeks) || {};
const runsOf = ledger => (ledger.main && ledger.main.core && ledger.main.core.whole) || [];
const scripted = ledger => Object.keys(weeksOf(ledger)).filter(k => weeksOf(ledger)[k].script).sort();

// 要定稿的那一週，能不能先不跑整體審查。回傳 "" 或原因
function wholeDue(ledger, week) {
  const last = runsOf(ledger).map(r => r.through).sort().pop();
  if (!last) return "還沒有做過整體審查";
  const weeks = weeksOf(ledger), n = scripted(ledger).filter(k => k > last && k < week).length;
  const a = (weeks[last] || {}).vol, b = (weeks[week] || {}).vol;
  if (week > last && a && b && a !== b) return `${week} 是新的一卷，上次整體審查只讀到 ${last}`;
  if (n >= EVERY) return `上次整體審查讀到 ${last}，之後又定稿了 ${n} 週`;
  return "";
}

// 劇本收尾的二選一，印在讀懂那天後面（12-22：以前沒印，故事結構的讀者以為沒有選項）
function choiceRows(ledger) {
  return scripted(ledger || {}).filter(w => weeksOf(ledger)[w].script.choice).map(w => {
    const s = weeksOf(ledger)[w].script, c = s.choice;
    const day = [1, 2, 3, 4, 5, 6, 7].find(d => ((s["d" + d] || {}).must || []).some(m => m && m.where === "讀懂")) || 7;
    return { week: w, day, where: "選擇", text: `${c.ask}［${c.yes.label}］${c.yes.after}［${c.no.label}］${c.no.after}` };
  });
}
// 週中的幕選完發生什麼、隔天照選擇換的字（12-22：沒印，故事結構的讀者以為選了別的還是寫成同一邊）
function pickRows(ledger) {
  return scripted(ledger || {}).flatMap(w => [1, 2, 3, 4, 5, 6, 7].map(d => ({ week: w, day: d, where: "選擇", text: choiceNote(weeksOf(ledger)[w].script["d" + d]) })).filter(r => r.text));
}
function wholeText({ rows, ledger, through }) {
  let out = "# 玩家從開館到現在會讀到的主線（任務、賭場、市場不在內）\n", w = "";
  [...rows, ...choiceRows(ledger), ...pickRows(ledger)].filter(r => r.week !== "常設" && r.week <= through && KEEP.has(r.where))
    .map((r, i) => ({ r, i })).sort((a, b) => (a.r.week < b.r.week ? -1 : a.r.week > b.r.week ? 1 : (a.r.day || 0) - (b.r.day || 0) || a.i - b.i))
    .forEach(({ r }) => { if (r.week !== w) { w = r.week; out += `\n## ${w}\n`; } out += `${r.day ? "d" + r.day + " " : ""}${r.where}：${r.text}\n`; });
  return out;
}
const planText = ledger => "# 每週懂了什麼（作者用，有謎底；還沒寫的週也在）\n" + (((ledger.main || {}).core || {}).arc || { weeks: [] }).weeks
  .map(a => `${a.week}｜看懂：${a["看懂"]}｜多知道：${a["多知道"]}｜翻掉：${a["翻掉的想法"]}`).join("\n") + "\n";
const briefText = () => "# 讀者說明（整份貼進題目）\n\n## 每位都要照的\n" + COMMON.map(x => "- " + x).join("\n") + "\n\n## 各自看什麼\n"
  + Object.entries(READERS).map(([k, v]) => `- ${k}：${v}`).join("\n") + "\n\n一般玩家、克蘇魯和哲理只讀「從頭讀.txt」；故事結構讀完再打開「大綱.txt」。\n";

function record(ledger, pairs, date) {
  const readers = {};
  pairs.forEach(p => { const [n, v] = p.split("="); if (!READERS[n] || !(+v >= 0 && +v <= 10)) throw new Error("寫成 名字=分數，名字：" + Object.keys(READERS).join("、")); readers[n] = +v; });
  const miss = Object.keys(READERS).filter(n => !(n in readers));
  if (miss.length) throw new Error("還少：" + miss.join("、"));
  const run = { date, through: scripted(ledger).pop(), readers };
  ledger.main.core.whole = [...runsOf(ledger), run];
  return run;
}

module.exports = { EVERY, READERS, wholeDue, wholeText, planText, briefText, record };
if (require.main === module) {
  const argv = process.argv.slice(2), { rows, ledger, today } = load();
  if (argv[0] === "--record") {
    const run = record(ledger, argv.slice(1), today);
    fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
    console.log(`記好了：讀到 ${run.through}`);
  } else {
    const dir = path.join(ROOT, ".claude", "試讀", "整體", today); fs.mkdirSync(dir, { recursive: true });
    const files = { "從頭讀.txt": wholeText({ rows, ledger, through: scripted(ledger).pop() }), "大綱.txt": planText(ledger), "讀者說明.txt": briefText() };
    for (const [f, s] of Object.entries(files)) { fs.writeFileSync(path.join(dir, f), s); console.log(`題本：${path.join(dir, f)}（${s.length} 字）`); }
  }
}
