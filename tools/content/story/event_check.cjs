// 劇情大事表：讓週表、劇本、每天的字講同一件事，下一週接得上上一週（12-22 劇情審查：週表停在舊版、換順序以後因果斷掉）
//   npm run story:events     照日期印出大事（改週表、寫新劇本、討論骨架前先看這個，不要照交接檔寫）
// 表在帳本 main.core.events：[{ id, what, week: "2027-W06", day: "d1", needs: [id], words: ["畫面上的原句"] }]
// 週表 main.core.arc.weeks 那一列用 does: [id] 寫「這週發生哪幾件」。
"use strict";
const fs = require("fs"), path = require("path");
const { readDays } = require("../day/registry_check.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");

// 這週起，有劇本的週一定要有大事，而且要靠上一週的某一件（更早的已經定稿，不補）
const CHAIN_FROM = "2027-W06";
const WEEK = /^\d{4}-W\d{2}$/;
const squash = s => String(s).replace(/\[\[([^|\]]+)\|[^\]]*\]\]/g, "$1").replace(/\s+/g, "");

// 週表的「W53（…）」→ 2026-W53；「W06（除夕後）」→ 2027-W06
const arcWeek = label => {
  const m = /^(\d{4}-)?W(\d{2})/.exec(String(label || ""));
  return m ? `${m[1] ? m[1].slice(0, 4) : Number(m[2]) >= 46 ? "2026" : "2027"}-W${m[2]}` : "";
};
// ISO 週的上一週（2027-W01 的上一週是 2026-W53）
function prevWeek(w) {
  const monday = (y, n) => { const jan4 = Date.UTC(y, 0, 4); return jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5 + (n - 1) * 7 * 864e5; };
  const [y, n] = [Number(w.slice(0, 4)), Number(w.slice(6))];
  const t = monday(y, n) - 7 * 864e5 + 3 * 864e5, year = new Date(t).getUTCFullYear();
  return `${year}-W${String(Math.floor((t - monday(year, 1)) / (7 * 864e5)) + 1).padStart(2, "0")}`;
}
const at = e => `${e.week} ${e.day || "d1"}`;
const arcRows = L => Object.values((L.main && L.main.core && L.main.core.arc && L.main.core.arc.weeks) || {});

// days：{ "2027-W01 d1": "那天玩家看到的全部字" }（registry_check.readDays）
function eventErrors(L, days) {
  const errors = [], E = (w, m) => errors.push(`${w}：${m}`);
  const list = (L.main && L.main.core && L.main.core.events) || [];
  if (!Array.isArray(list)) return ["main.core.events：要是陣列"];
  const byId = new Map();
  list.forEach((e, i) => {
    const w = `main.core.events[${(e && e.id) || i}]`;
    if (!e || !e.id || !e.what) return E(w, "要有 id 和 what");
    if (byId.has(e.id)) return E(w, "id 重複：同一件事只發生一次。兩件不同的事（例如兩頂帽子）用不同的 id");
    if (!WEEK.test(e.week || "") || !/^d[1-7]$/.test(e.day || "d1")) return E(w, "week 要像 2027-W06，day 要是 d1～d7");
    byId.set(e.id, e);
  });
  const good = [...byId.values()];
  for (const e of good) {
    const w = `main.core.events[${e.id}]`;
    for (const n of e.needs || []) {
      if (!byId.has(n)) E(w, `needs 的「${n}」不在大事表`);
      else if (at(byId.get(n)) > at(e)) E(w, `需要「${byId.get(n).what}」（${at(byId.get(n))}），可是這件排在它前面（${at(e)}）`);
    }
    // 原句：不能比排定的那天早出現；那天有字了，至少要有一句
    const words = (e.words || []).map(squash).filter(Boolean);
    if (!words.length) continue;
    const early = Object.keys(days).sort().find(k => k < at(e) && words.some(x => squash(days[k]).includes(x)));
    if (early) E(w, `「${e.what}」排在 ${at(e)}，可是 ${early} 就寫出來了`);
    else if (days[at(e)] && !words.some(x => squash(days[at(e)]).includes(x))) E(w, `${at(e)} 的字裡沒有 words 任何一句：劇本改了，大事表沒跟著改`);
  }
  // 週表寫的週和大事表要一樣
  const claimed = new Map();
  for (const row of arcRows(L)) for (const id of row.does || []) {
    const wk = arcWeek(row.week), e = byId.get(id);
    if (!e) E(`arc ${row.week}`, `does 的「${id}」不在大事表`);
    else if (e.week !== wk) E(`arc ${row.week}`, `週表說「${e.what}」在 ${wk}，大事表是 ${e.week}`);
    else claimed.set(id, wk);
  }
  // 接龍：有劇本的週，要有大事靠著上一週的大事
  const weeks = (L.extend && L.extend.weeks) || {};
  for (const wk of Object.keys(weeks).filter(k => k >= CHAIN_FROM && weeks[k].script).sort()) {
    const mine = good.filter(e => e.week === wk);
    if (!mine.length) { E(wk, "寫了劇本，大事表沒有這週的事（main.core.events）"); continue; }
    mine.filter(e => !claimed.has(e.id)).forEach(e => E(wk, `週表沒寫「${e.what}」（arc 那一列的 does 加 ${e.id}）`));
    const before = prevWeek(wk);
    if (!mine.some(e => (e.needs || []).some(n => byId.has(n) && byId.get(n).week === before))) E(wk, `沒有一件事是靠 ${before} 的事才發生的：兩週對調也不會壞。在大事的 needs 寫上週哪一件引出它；寫不出來就改劇情`);
  }
  return errors;
}

const load = root => JSON.parse(fs.readFileSync(path.join(root, "content", "story", "帳本.json"), "utf8"));
const checkAll = (root = ROOT) => { const L = load(root); return eventErrors(L, readDays(path.join(root, "content", "weeks"), L)); };

function timeline(L) {
  const list = [...((L.main.core.events) || [])].sort((a, b) => at(a).localeCompare(at(b)));
  const name = id => (list.find(e => e.id === id) || { what: id }).what;
  return list.map(e => `${at(e)}　${e.what}${(e.needs || []).length ? `　← 因為：${e.needs.map(name).join("、")}` : ""}`);
}

module.exports = { CHAIN_FROM, arcWeek, prevWeek, eventErrors, checkAll, timeline };
if (require.main === module) {
  const L = load(ROOT), lines = timeline(L), errors = checkAll();
  console.log(lines.length ? lines.join("\n") : "大事表是空的（帳本 main.core.events）。");
  errors.forEach(x => console.log("✗ " + x));
  process.exit(errors.length ? 1 : 0);
}
