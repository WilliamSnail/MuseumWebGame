// 劇情大事表：讓週表、劇本、每天的字講同一件事，下一週接得上上一週（12-22 劇情審查：週表停在舊版、換順序以後因果斷掉）
//   npm run story:events -- --outside   只印館外那條線；-- --text 印館外全文（給讀者看，含謎底，不要貼到公開的地方）
//   npm run story:events     照日期印出大事（改週表、寫新劇本、討論骨架前先看這個，不要照交接檔寫）
// 表在帳本 main.core.events：[{ id, what, week: "2027-W06", day: "d1", needs: [id], words: ["畫面上的原句"] }]
// 週表 main.core.arc.weeks 那一列用 does: [id] 寫「這週發生哪幾件」。
// 館外的事也在同一張表，多寫 spot（地圖點，world.mapPlan 的 id）、where（放哪，多半是「市場」）、title、see（原樣放的字）、line（地圖上那個點換成的一句，36 字內）、understood（有才寫）：自己一條線，每週至少一件，而且要寫因為館裡哪一件、因為館外上一件（翊文 12-22：「館外的事情也要自己追蹤的骨架」）
"use strict";
const fs = require("fs"), path = require("path");
const { readDays } = require("../day/registry_check.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");

// 這週起，有劇本的週一定要有大事，而且要靠上一週的某一件（更早的已經定稿，不補）
const CHAIN_FROM = "2027-W06";
// 這週起館外每週至少一件
const OUT_FROM = "2027-W01";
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
// 那件事是幾月幾日
const dateOf = e => { const jan4 = Date.UTC(Number(e.week.slice(0, 4)), 0, 4); return new Date(jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5 + ((Number(e.week.slice(6)) - 1) * 7 + Number((e.day || "d1").slice(1)) - 1) * 864e5).toISOString().slice(0, 10); };
const at = e => `${e.week} ${e.day || "d1"}`;
const arcRows = L => Object.values((L.main && L.main.core && L.main.core.arc && L.main.core.arc.weeks) || {});

// 館外的大事寫到那天，地圖上那個點也要換成新的一句（翊文 12-22：「地圖的揭露和其他怎麼連結也重新規劃一下」）
function mapLineErrors(L, days, spots) {
  return ((L.main && L.main.core && L.main.core.events) || []).filter(e => e && e.spot && e.line && e.week >= OUT_FROM && days[at(e)]).flatMap(e => {
    const s = (spots || []).find(x => x && x.id === e.spot), day = dateOf(e);
    return s && [s, ...(s.more || [])].some(m => m.from === day && m.line === e.line) ? [] : [`main.core.events[${e.id}]：${day} 已經寫了，content/map/館外.json 的 ${e.spot} 還沒換成「${e.line}」：跑 node tools/content/pack/map_pack.cjs，它會自己換`];
  });
}

// 大事的 task（每日任務「去地圖上找哪裡變了」，day_lib 的 mapJobOf 放進那天）：提示不能把地名說出來
function mapTaskErrors(t, spot) {
  if (!t || typeof t !== "object" || Array.isArray(t)) return ["要是 { giver, says, done }"];
  const out = Object.keys(t).filter(k => !["giver", "says", "done"].includes(k)).map(k => `多了「${k}」：只寫 giver、says、done，其他的 day:new 會補`);
  if (!t.giver) out.push("要寫 giver（通常是 postman）");
  for (const k of ["says", "done"]) if (typeof t[k] !== "string" || !t[k].trim() || [...t[k]].length > 40) out.push(`${k} 要寫，40 字以內`);
  const [main, ...more] = String((spot && spot.name) || "").split(/[（）]/).map(x => x.trim()), names = [main].concat(more.filter(x => [...x].length > 1)).filter(x => x && x !== "館"), hit = names.find(x => String(t.says || "").includes(x));
  if (hit) out.push(`says 說出了地名「${hit}」：提示要讓人自己找`);
  return out;
}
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
  // 館外：自己一條線，也要接著館裡
  const plan = new Map(((L.world && L.world.mapPlan && L.world.mapPlan.list) || []).map(p => [p.id, p])), outside = good.filter(e => e.spot).sort((a, b) => at(a).localeCompare(at(b)));
  outside.forEach((e, i) => {
    const w = `main.core.events[${e.id}]`, needs = (e.needs || []).map(n => byId.get(n)).filter(Boolean), p = plan.get(e.spot);
    if (!p) E(w, `spot「${e.spot}」不在 world.mapPlan`);
    else if (p.date > dateOf(e)) E(w, `發生在「${p.name}」，可是地圖 ${p.date} 才有這個點`);
    if (e.where === "市場" && (!/^島上：/.test(e.title || "") || [...e.title].length > 14 || [...(e.see || "")].length > 120 || Number((e.day || "d1").slice(1)) > 5)) E(w, "放市場的：title 用「島上：」開頭、14 字內，see 120 字內，而且排在週一到週五（週末沒有市場）");
    if (e.line && [...e.line].length > 36) E(w, `line ${[...e.line].length} 字，地圖一句最多 36 字`);
    if (e.task !== undefined) mapTaskErrors(e.task, p).concat(e.line ? [] : ["那天地圖沒有換句子（要有 line），找不到東西"]).forEach(m => E(w, `task ${m}`));
    if (e.week < OUT_FROM) return;
    if (!needs.some(n => !n.spot)) E(w, `館外「${e.what}」沒有接到館裡的任何一件（needs 加館裡的大事）`);
    if (i && !needs.some(n => n.spot)) E(w, `館外「${e.what}」沒有接到館外的上一件（needs 加館外的大事）`);
  });
  { const by = {}; outside.filter(e => e.task).forEach(e => { by[e.week] = (by[e.week] || 0) + 1; }); Object.entries(by).filter(([, n]) => n > 2).forEach(([wk, n]) => E(wk, `去地圖上找哪裡變了的任務有 ${n} 個：同一種任務一週最多 2 個`)); }
  const outWeeks = new Set(outside.map(e => e.week));
  if (outside.length) [...new Set(good.map(e => e.week))].filter(w => w >= OUT_FROM && !outWeeks.has(w)).sort().forEach(w => E(w, "這週館外沒有事（大事表加一件有 spot 的）"));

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
    if (!mine.some(e => !e.spot && (e.needs || []).some(n => byId.has(n) && !byId.get(n).spot && byId.get(n).week === before))) E(wk, `沒有一件事是靠 ${before} 的事才發生的：兩週對調也不會壞。在大事的 needs 寫上週哪一件引出它；寫不出來就改劇情`);
  }
  return errors;
}

const load = root => JSON.parse(fs.readFileSync(path.join(root, "content", "story", "帳本.json"), "utf8"));
const checkAll = (root = ROOT) => {
  const L = load(root), days = readDays(path.join(root, "content", "weeks"), L);
  const written = Object.fromEntries(Object.entries(days).filter(([k]) => fs.existsSync(path.join(root, "content", "weeks", ...k.split(" ")) + ".json"))); // 只有劇本、還沒上線的不算
  return [...eventErrors(L, days), ...mapLineErrors(L, written, JSON.parse(fs.readFileSync(path.join(root, "content", "map", "館外.json"), "utf8")).spots)];
};

// 某一週（或某一天）的館外：給週計畫和「今天寫這張」用
const outsideOf = (L, week, day) => ((((L || {}).main || {}).core || {}).events || []).filter(e => e && e.spot && e.week === week && (!day || (e.day || "d1") === day));

// 館外全文：給讀者和審查看，不用另外抄一份稿子
const outsideText = L => (L.main.core.events || []).filter(e => e.spot && e.see).sort((a, b) => at(a).localeCompare(at(b))).map(e => `━━ ${dateOf(e)}　${e.title || ""}\n${e.see}${e.understood ? `\n看懂：「${e.understood}」` : ""}`).join("\n\n");

function timeline(L, onlyOut) {
  const list = [...((L.main.core.events) || [])].sort((a, b) => at(a).localeCompare(at(b)));
  const name = id => (list.find(e => e.id === id) || { what: id }).what;
  return list.filter(e => !onlyOut || e.spot).map(e => `${at(e)}　${e.spot ? "〔館外〕" : ""}${e.what}${(e.needs || []).length ? `　← 因為：${e.needs.map(name).join("、")}` : ""}`);
}

module.exports = { CHAIN_FROM, OUT_FROM, dateOf, outsideOf, arcWeek, prevWeek, eventErrors, mapTaskErrors, mapLineErrors, checkAll, timeline, outsideText };
if (require.main === module) {
  if (process.argv.includes("--text")) { console.log(outsideText(load(ROOT))); process.exit(0); }
  const L = load(ROOT), lines = timeline(L, process.argv.includes("--outside")), errors = checkAll();
  console.log(lines.length ? lines.join("\n") : "大事表是空的（帳本 main.core.events）。");
  errors.forEach(x => console.log("✗ " + x));
  process.exit(errors.length ? 1 : 0);
}
