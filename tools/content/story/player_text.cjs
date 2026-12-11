// 玩家看得到的劇情字：已寫的每日檔、還沒上線的劇本必寫句、禁書和固定的看懂。
// 總表（story_board.cjs）和試讀（read_check.cjs）共用這一份，不要各讀各的。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const WHERE = { recap: "前情", board: "公佈欄", adds: "房間", show: "今日特展", books: "書", understand: "讀懂", daily: "任務", market: "市場" };
const SKIP = /^(id|clue|need|svg|art|img|boardImg|layer|san|line|type|kind|vote|check|reward|foe|f|after|spine|key|unit|giver|on|see|date|room)$/;

const strings = (v, out) => {
  if (typeof v === "string") { if (/[一-鿿]/.test(v) && !v.includes("<")) out.push(v.replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, "$1")); }
  else if (Array.isArray(v)) v.forEach(x => strings(x, out));
  else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => { if (!SKIP.test(k)) strings(x, out); });
  return out;
};

// 每日檔：已經寫出來的就算玩家看得到
function dayRows(weeksDir) {
  const rows = [];
  for (const w of fs.readdirSync(weeksDir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort()) {
    for (let d = 1; d <= 7; d++) {
      const f = path.join(weeksDir, w, `d${d}.json`);
      if (!fs.existsSync(f)) continue;
      const day = JSON.parse(fs.readFileSync(f, "utf8"));
      for (const [k, where] of Object.entries(WHERE)) strings(day[k], []).forEach(text => rows.push({ week: w, day: d, where, text, live: true }));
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
      ((sc["d" + d] || {}).must || []).forEach(m => rows.push({ week: w, day: d, where: m.where, text: m.text, live: false }));
    }
  });
  return rows;
}
// 已經上架的禁書和固定看懂。G＝test/load_shared.cjs 載出來的 shared
function bookRows(G, today) {
  const rows = [];
  (G.BOOK_SEQUELS || []).forEach(b => {
    const from = /^from:(\d{4}-\d{2}-\d{2})$/.exec(b.need || "");
    if (from && from[1] > today) return;
    const week = from ? G.isoWeek(from[1]) : "常設";
    strings(b, []).forEach(text => rows.push({ week, day: 0, where: "禁書", text, live: true }));
  });
  (G.UNDERSTAND_TEXT || []).forEach(u => rows.push({ week: "常設", day: 0, where: "看懂", text: u.text, live: true }));
  return rows;
}
function load(o = {}) {
  const G = o.G || require("../../../test/load_shared.cjs").load();
  const ledger = o.ledger || JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8"));
  const today = o.today || G.taipeiDay(Date.now());
  const days = dayRows(o.weeks || path.join(ROOT, "content", "weeks"));
  const have = new Set(days.map(r => `${r.week}/${r.day}`));
  return { G, ledger, today, rows: days.concat(bookRows(G, today), scriptRows(ledger, have)) };
}
// 某週以前玩家看得到的全部（給「沒看過帳本的讀者」，和查 new.flips 的出處）
const before = (rows, week) => rows.filter(r => r.week === "常設" || r.week < week);

module.exports = { load, before, strings };
