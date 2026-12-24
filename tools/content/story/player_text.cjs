// 玩家看得到的劇情字：已寫的每日檔、還沒上線的劇本必寫句、禁書和固定的看懂。
// 總表（story_board.cjs）和試讀（read_check.cjs）共用這一份，不要各讀各的。
"use strict";
const fs = require("fs"), path = require("path");
const { fixedLines } = require("../day/day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const WHERE = { recap: "前情", board: "公佈欄", adds: "房間", show: "今日特展", books: "書", understand: "讀懂", daily: "任務", market: "市場", casino: "賭場", weeklyWords: "週任務", voteBoard: "投票榜" };
const WEEK_WHERE = { casino: "賭場", anomaly: "異狀", summary: "本週", question: "本週", events: "活動" };
const SKIP = /^(id|clue|need|svg|art|img|boardImg|layer|san|line|type|kind|vote|check|reward|foe|f|after|spine|key|unit|giver|on|see|date|room)$/;

const strings = (v, out) => {
  if (typeof v === "string") { if (/[一-鿿]/.test(v) && !v.includes("<")) out.push(v.replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, "$1")); }
  else if (Array.isArray(v)) v.forEach(x => strings(x, out));
  else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => { if (!SKIP.test(k)) strings(x, out); });
  return out;
};

// 照選過的換字（byChoice）：先是沒選過的人看到的那句，再把每個版本各印一行、寫明代替哪一句（題本要看得出是二選一，不是同時出現）
function rowsOf(G, value, week, day, where) {
  const out = strings(G.choiceFlat(value), []).map(text => ({ week, day, where, text, live: true }));
  for (const s of G.choiceSpots(value)) for (const [k, v] of Object.entries(s.byChoice)) if (k !== "from") strings(v, []).forEach(text => out.push({ week, day, where: `${where}（${s.byChoice.from === G.PET_FROM ? "取過名字" : `以前選「${k}」`}的人看到這句，代替「${G.petFill(s.text).slice(0, 12)}…」那句）`, text: G.petFill(text), live: true }));
  return out;
}

// 每日檔和 week.json：已經寫出來的就算玩家看得到
function dayRows(weeksDir, G) {
  const rows = [];
  for (const w of fs.readdirSync(weeksDir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort()) {
    const wf = path.join(weeksDir, w, "week.json");
    if (fs.existsSync(wf)) {
      const wk = JSON.parse(fs.readFileSync(wf, "utf8"));
      for (const [k, where] of Object.entries(WEEK_WHERE)) rows.push(...rowsOf(G, wk[k], w, 0, where));
    }
    for (let d = 1; d <= 7; d++) {
      const f = path.join(weeksDir, w, `d${d}.json`);
      if (!fs.existsSync(f)) continue;
      const day = JSON.parse(fs.readFileSync(f, "utf8"));
      for (const [k, where] of Object.entries(WHERE)) rows.push(...rowsOf(G, day[k], w, d, where));
    }
  }
  return rows;
}
// 劇本裡還沒寫成每日檔的天
function scriptRows(ledger, have) {
  const rows = [], weeks = (ledger.extend && ledger.extend.weeks) || {};
  Object.keys(weeks).sort().forEach(w => {
    const sc = weeks[w].script;
    if (!sc || typeof sc !== "object") return;
    for (let d = 1; d <= 7; d++) {
      if (have.has(`${w}/${d}`)) continue;
      fixedLines(sc["d" + d]).forEach(m => rows.push({ week: w, day: d, where: m.where, text: m.text, live: false }));
    }
  });
  return rows;
}
// 禁書和固定看懂，全部列出、各掛上架週（跟禁書同名的看懂用那本的日期）。live＝今天看得到；「某週以前」交給 before()
function bookRows(G, today) {
  const rows = [], dates = new Map();
  (G.BOOK_SEQUELS || []).forEach(b => {
    const from = /^from:(\d{4}-\d{2}-\d{2})$/.exec(b.need || "");
    const at = from ? { week: G.isoWeek(from[1]), live: from[1] <= today, on: from[1] } : { week: "常設", live: true };
    dates.set(b.id, at);
    strings(b, []).forEach(text => rows.push({ ...at, day: 0, where: "禁書", text }));
  });
  (G.UNDERSTAND_TEXT || []).forEach(u => rows.push({ ...(dates.get(u.id) || { week: "常設", live: true }), day: 0, where: "看懂", text: u.text }));
  return rows;
}
function load(o = {}) {
  const G = o.G || require("../../../test/load_shared.cjs").load();
  const ledger = o.ledger || JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8"));
  const today = o.today || require("../day/day_lib.cjs").writeDay();
  const days = dayRows(o.weeks || path.join(ROOT, "content", "weeks"), G);
  const have = new Set(days.map(r => `${r.week}/${r.day}`));
  return { G, ledger, today, rows: days.concat(bookRows(G, today), scriptRows(ledger, have)) };
}
// 某週以前玩家看得到的全部（給「沒看過帳本的讀者」，和查 new.flips 的出處）
const before = (rows, week) => rows.filter(r => r.week === "常設" || r.week < week);

module.exports = { load, before, strings };
