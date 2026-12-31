// 路線圖等著的行：有沒有寫哪天看、到期了沒有人看、一行是不是太長（翊文 12-24：「我們的流程應該有做完的把那一欄移到完成的地方的檔案吧? 怎麼會沒有整理」「好，照這樣補」）
//   那天查：98 行裡 58 行是 ⏳，只有 2 行的日期寫在欄位裡，到了沒有人叫；做到一半的行把做好的和還差的寫在一起，最長 403 字
//   ⏳ 要寫「｜日期 01-04｜」（那天要看；明年的也只寫月日，自己認最近的那個）或「｜等 誰做什麼｜」（沒有日期的）。〈等翊文決定〉那段整段就是在等翊文，不用寫
//   做到一半的只寫還差什麼；做好的經過在維護日誌
// 誰在用：tools/check/doc_shape.cjs（npm test 擋沒寫的、太長的）、tools/dev/team.cjs（npm run team、npm run wt、ship 印到期的。只提醒，日子到了不會讓測試變紅）
// 用法：node tools/dev/road_due.cjs           現在到期的
//       node tools/dev/road_due.cjs 2027-01-04  那天會到期的
"use strict";
const RR = require("./road_read.cjs"), ROAD = RR.ROAD;
const MAX = 220, DAY = 86400000;
const DATE = /｜\s*(?:日期|到期)\s*(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?=\D|$)/, WAIT = /｜\s*等\s*[^｜\s][^｜]{1,}/;
const cut = (s, n) => { const a = [...s]; return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; };
// 只寫月日的：離今天最近的那一個（12 月寫 01-04 是明年；1 月看到 12-28 是已經過了）
function dateOf(line, today) {
  const m = DATE.exec(line); if (!m) return null;
  const md = "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0"); if (m[1]) return m[1] + md;
  const t = Date.parse(today), y = Number(today.slice(0, 4));
  return [y - 1, y, y + 1].map(x => x + md).sort((a, b) => Math.abs(Date.parse(a) - t) - Math.abs(Date.parse(b) - t))[0];
}
// 每一行工作：縮排的小項沒寫「誰」就跟上面那一大項
// 可以給一份字，也可以給 road_read 讀到的整批檔（各組那份沒寫「誰」的，算那一組的）
function rows(input, file = ROAD, group = "") {
  if (Array.isArray(input)) return input.flatMap(f => rows(f.text, f.file, f.group));
  const out = []; let sec = "", parent = "";
  String(input).split(/\r?\n/).forEach((l, i) => {
    if (/^#/.test(l)) { sec = l; parent = ""; return; }
    const m = /^(\s*)- (⬜|🔶|⏳|✅)\s*(.*)$/u.exec(l); if (!m) return;
    const own = (/｜\s*誰\s*([^｜]+)/.exec(l) || [])[1] || ""; if (!m[1]) parent = own;
    const bold = /\*\*(.+?)\*\*/.exec(m[3]);
    out.push({ file, n: i + 1, mark: m[2], sec, line: l, who: (own || parent || group).trim(), title: (bold ? bold[1] : m[3].split("｜")[0]).split("`").join(""), len: [...l.trim()].length });
  });
  return out;
}
const decided = r => /等翊文決定/.test(r.sec);
function issues(text, file = ROAD) {
  const bad = [];
  for (const r of rows(text, file)) {
    if (r.mark === "⏳" && !decided(r) && !DATE.test(r.line) && !WAIT.test(r.line)) bad.push(`${r.file}:${r.n}：在等的要寫等什麼，加「｜日期 月-日｜」（那天要看）或「｜等 誰做什麼｜」：${cut(r.title, 30)}`);
    if (r.len > MAX) bad.push(`${r.file}:${r.n}：這行 ${r.len} 字，要在 ${MAX} 以內。只寫還差什麼；做好的刪掉，細節用「→ 檔案」指過去：${cut(r.title, 30)}`);
  }
  return bad;
}
const due = (text, today) => rows(text).map(r => Object.assign(r, { date: dateOf(r.line, today) })).filter(r => r.date && r.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
// 總 session 看全部；別人先看自己的，其他的只說幾行
function dueText(text, today, me = "") {
  const all = due(text, today); if (!all.length) return "";
  const mine = !me || /總 session/.test(me) ? all : all.filter(r => r.who.includes(me)), rest = all.length - mine.length;
  if (!mine.length) return "";
  return [`⏰ 路線圖有 ${mine.length} 行到期該看了${rest ? `（別組還有 ${rest} 行）` : ""}：看完就刪掉那行，還要再等就改日期`, ...mine.map(r => `  ${r.date.slice(5)}｜${cut(r.title, 34)}｜${r.who || "沒寫誰"}`)].join("\n");
}
const today = (now = Date.now()) => new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
const nowText = me => { try { return dueText(RR.read(), today(), me); } catch (e) { return ""; } }; // 讀不到不擋
module.exports = { MAX, rows, issues, dateOf, due, dueText, nowText };
if (require.main === module) console.log(dueText(RR.read(), process.argv[2] || today()) || "沒有到期的");
