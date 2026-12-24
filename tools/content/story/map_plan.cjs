// 館外地圖的計畫表：哪個地方哪天會變、提示寫了沒、那兩天地下演什麼；加一件、改到別天、寫提示也在這裡做（翊文 12-24：「要看排程以及規劃，能不能順利以及方便更新這些」）
//   npm run map:plan                              印全部地方（含還沒演的句子，不要貼到公開的地方）
//   npm run map:plan -- --add 檔.json             加館外的事（一件或一串；寫 date 就好，不用算第幾週）。大事表、週表的 does 一起寫
//   npm run map:plan -- --move o-xxx 2027-03-04   改到別天。大事表、週表一起改
//   npm run map:plan -- --task 檔.json            寫「去地圖上找哪裡變了」的提示：{ "o-xxx": { "says": …, "done": … } }，沒寫 giver 就是郵差
//   先算一次檢查（跟 npm run story:events 同一套），多出新的錯就不寫，印出為什麼。--dry 只看不寫
//  寫進帳本就好：到了那天，day:new 會自己把句子放上地圖、放好任務，排程不用改。
const fs = require("fs"), path = require("path");
const C = require("./event_check.cjs"), { cellarOf } = require("../day/day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), LEDGER = path.join(ROOT, "content", "story", "帳本.json"), WEEKS = path.join(ROOT, "content", "weeks");
const DAY = 864e5, utc = d => Date.parse(d + "T00:00:00Z"), ymd = t => new Date(t).toISOString().slice(0, 10), WD = "一二三四五六日";
const nth = date => ((new Date(utc(date)).getUTCDay() + 6) % 7) + 1; // 週一＝1
// 日期 → { week: "2027-W09", day: "d4" }
function whenOf(date) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date || "") || Number.isNaN(utc(date))) throw new Error(`日期要像 2027-03-04：${date}`);
  const n = nth(date), thu = utc(date) + (4 - n) * DAY, y = new Date(thu).getUTCFullYear();
  return { week: `${y}-W${String(1 + Math.floor((thu - Date.UTC(y, 0, 1)) / DAY / 7)).padStart(2, "0")}`, day: "d" + n };
}
const events = L => L.main.core.events, arcRow = (L, week) => Object.values((L.main.core.arc && L.main.core.arc.weeks) || {}).find(r => C.arcWeek(r.week) === week);
const claim = (L, e) => { const r = arcRow(L, e.week); if (r && !(r.does = r.does || []).includes(e.id)) r.does.push(e.id); return !!r; };
const unclaim = (L, e) => { const r = arcRow(L, e.week); if (r && r.does) r.does = r.does.filter(x => x !== e.id); };

// 改一次：回傳 { L: 改好的, did: [做了什麼], bad: [為什麼不行] }；不動傳進來的 L
function change(L0, op, { written = () => false, check = L => C.eventErrors(L, {}) } = {}) {
  const L = JSON.parse(JSON.stringify(L0)), did = [], bad = [], find = id => events(L).find(e => e.id === id);
  const closed = (e, w) => { if (written(e.week, e.day || "d1")) bad.push(`${w}：${C.dateOf(e)} 的內容已經寫好上線了，改不了`); };
  if (op.add) for (const x of [].concat(op.add)) {
    const { date, ...rest } = x || {}, e = Object.assign({ id: rest.id, what: rest.what }, date ? whenOf(date) : {}, rest);
    if (!e.spot || !e.line) { bad.push(`${e.id || "（沒有 id）"}：要有 spot（哪個地方）和 line（地圖換成哪一句）`); continue; }
    closed(e, e.id); events(L).push(e);
    did.push(`加了 ${e.id}：${C.dateOf(e)}${claim(L, e) ? "，週表也補上了" : "（週表沒有這一週的列）"}`);
  }
  if (op.move) { const e = find(op.move.id); if (!e) bad.push(`大事表沒有「${op.move.id}」`); else {
    const from = C.dateOf(e); closed(e, e.id); unclaim(L, e); Object.assign(e, whenOf(op.move.date)); closed(e, e.id); claim(L, e); did.push(`${e.id}：${from} → ${C.dateOf(e)}`); } }
  if (op.task) for (const [id, t] of Object.entries(op.task)) { const e = find(id); if (!e) { bad.push(`大事表沒有「${id}」`); continue; }
    closed(e, id); e.task = Object.assign({ giver: "postman" }, t); did.push(`${id}：提示寫好了（${C.dateOf(e)}）`); }
  events(L).sort((a, b) => `${a.week} ${a.day || "d1"}`.localeCompare(`${b.week} ${b.day || "d1"}`));
  const old = new Set(check(L0)); return { L, did, bad: bad.concat(check(L).filter(m => !old.has(m))) };
}

// 印出來的表
function table(L, today) {
  const spots = L.world.mapPlan.list, evs = events(L).filter(e => e.spot && e.line), out = [], short = d => `${d.slice(5)} 週${WD[nth(d) - 1]}`;
  const under = date => [0, 1, 2].map(i => ymd(utc(date) + i * DAY)).map(d => { const w = whenOf(d), c = cellarOf(L, w.week, +w.day[1]); return c ? `${short(d)}〈${c.scene.title}〉` : ""; }).filter(Boolean).join("、");
  out.push(`館外地圖（今天 ${today}）：${spots.length} 個地方，排了 ${evs.length} 次變化，寫了提示的 ${evs.filter(e => e.task).length} 次`);
  for (const s of spots) { const mine = evs.filter(e => e.spot === s.id); if (!mine.length) continue;
    out.push(`\n${s.name}（${s.id}）`); mine.forEach(e => { const d = C.dateOf(e), u = under(d); out.push(`  ${short(d)}　${e.id}　${e.task ? "提示有了" : "還沒寫提示"}　${e.line}${u ? `　地下 ${u}` : ""}`); }); }
  const never = spots.filter(s => !evs.some(e => e.spot === s.id)), soon = evs.filter(e => { const d = C.dateOf(e); return !e.task && d >= today && utc(d) - utc(today) <= 7 * DAY; });
  if (never.length) out.push(`\n一次都不會變的 ${never.length} 個：${never.map(s => `${s.name}（${s.id}）`).join("、")}`);
  if (soon.length) out.push(`\n七天內要用、還沒寫提示的：${soon.map(e => `${C.dateOf(e)} ${e.id}`).join("、")}（不寫也不會壞，只是那天沒有這個任務）`);
  return out.join("\n");
}

module.exports = { whenOf, change, table };
if (require.main === module) {
  const a = process.argv.slice(2), after = k => { const i = a.indexOf(k); return i < 0 ? null : a.slice(i + 1); }, file = k => { const x = after(k); if (!x) return undefined; if (!x[0]) throw new Error(`${k} 後面要接檔名`); return JSON.parse(fs.readFileSync(x[0], "utf8")); };
  try {
    const L = JSON.parse(fs.readFileSync(LEDGER, "utf8")), mv = after("--move"), op = { add: file("--add"), task: file("--task"), move: mv ? { id: mv[0], date: mv[1] } : undefined };
    if (!op.add && !op.task && !op.move) { console.log(table(L, ymd(Date.now() + 3 * 36e5))); process.exit(0); } // 台灣 05:00 換日
    const r = change(L, op, { written: (w, d) => fs.existsSync(path.join(WEEKS, w, d + ".json")) });
    if (r.bad.length) { console.log("沒有寫，先改這些：\n  " + r.bad.join("\n  ")); process.exit(1); }
    console.log(r.did.join("\n"));
    if (a.includes("--dry")) console.log("（--dry：沒有寫）"); else { fs.writeFileSync(LEDGER, JSON.stringify(r.L, null, 2)); console.log("寫進帳本了。到了那天 day:new 會自己放上地圖和任務。"); }
  } catch (e) { console.log("✗ " + e.message); process.exit(1); }
}
