// 本週到期清單（12-11 翊文：地圖落後沒人知道，「要怎麼讓以後不發生」）：帳本和設定表裡有日期的計畫，7 天內到期或已經過期、還沒做的
//   node tools/content/day/due.cjs [--date 2026-12-14] [--days 7]；day:plan 開頭也會印
//   管七種：挑好、還沒寫進劇本的珍藏（extend.raresLater）、等著放的地下場景（extend.scenesLater）、下幾週的劇本（extend.weeks.<週>.script）、地圖點（world.mapPlan）、伏筆（foreshadow）、設定回收（content/story/registry.json）、要交的檔（main.deliverables，找 repo 裡有沒有那個檔名）
"use strict";
const fs = require("fs"), path = require("path");
const { writeDay } = require("./day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const list = v => (Array.isArray(v) ? v : []);
const SKIP = new Set([".git", ".claude", "node_modules", "dist", "docs", "content"]);

function dueList({ ledger, spots, registry, date, G, days = 7, hasFile = () => false }) {
  const L = ledger || {}, until = G.addDays(date, days), week = G.isoWeek(until), have = new Set(list(spots).map(s => s && s.id)), out = [];
  const add = (kind, id, what, due, late) => out.push({ kind, id, what, due, late });
  const auto = new Set(list(L.main && L.main.core && L.main.core.events).filter(e => e && e.spot && e.line).map(e => e.spot)); // 大事表排好句子的，map_pack 會自己放
  list(L.world && L.world.mapPlan && L.world.mapPlan.list).forEach(p => { if (p && !auto.has(p.id) && p.date <= until && !have.has(p.id)) add("地圖", p.id, p.name, p.date, p.date <= date); });
  list(L.foreshadow).forEach(f => { if (f && !f.closed && /^\d{4}-W\d{2}$/.test(f.due || "") && f.due <= week) add("伏筆", f.id, f.what, f.due, f.due < G.isoWeek(date)); });
  list(registry && registry.list).forEach(r => { if (r && r.status === "planted" && /^\d{4}-W\d{2}$/.test(r.payoff || "") && r.payoff <= week) add("設定回收", r.id, r.name, r.payoff, r.payoff < G.isoWeek(date)); });
  list(L.main && L.main.deliverables && L.main.deliverables.list).forEach(d => { if (d && d.from <= until && !hasFile(d.find)) add("要交（" + d.who + "）", d.id, d.what, d.from, d.from <= date); });
  list(L.extend && L.extend.scenesLater && L.extend.scenesLater.list).forEach(s => { if (s && s.since <= until) add("地下場景", s.id, "延伸劇情世界搬：npm run scene -- later --put", s.since, s.since <= date); });
  const weeks = (L.extend && L.extend.weeks) || {};
  // 挑好的珍藏：寫劇本要早，提早 14 天多列；那天的劇本已經有這幅就消掉（12-24）
  list(L.extend && L.extend.raresLater && L.extend.raresLater.list).forEach(r => { if (!r || r.date > G.addDays(until, 14)) return; const s = ((weeks[G.isoWeek(r.date)] || {}).script || {})["d" + G.weekDayNo(r.date)]; if (!list(s && s.add).some(x => x && x.text === r.name)) add("珍藏", r.date, "寫進那天的劇本（帳本 extend.raresLater）", r.date, r.date <= date); });
  for (let d = 7; d <= days; d += 7) { const w = G.isoWeek(G.addDays(date, d)); if (w >= "2026-W52" && !(weeks[w] && weeks[w].script)) add("劇本", w, "這週的劇本還沒寫", w, false); } // extend 只排到 W53，之後的週也要提醒
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
function format(rows) {
  if (!rows.length) return "";
  return "【到期清單】（7 天內到期或過期，還沒做）\n" + rows.map(r => `  ${r.late ? "★過期／今天" : "快到期"}　${r.kind}　${r.id}「${String(r.what).slice(0, 80)}」（${r.due}）`).join("\n") +
    (rows.some(r => r.kind === "地圖" && r.late) ? "\n  地圖今天要補：寫進 content/map/館外.json（一句話接這週的劇情），跑 node tools/content/pack/map_pack.cjs；沒放，檢查會擋" : "");
}
function tracked(dir = ROOT, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; if (e.isDirectory()) tracked(path.join(dir, e.name), out); else out.push(e.name); }
  return out;
}
function gather(date, G, days) {
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")); } catch (e) { return null; } };
  const map = read("content/map/館外.json"); let names = null;
  return dueList({ ledger: read("content/story/帳本.json"), spots: map && map.spots, registry: read("content/story/registry.json"), date, G, days,
    hasFile: find => (names || (names = tracked())).some(n => n.includes(find)) });
}
module.exports = { dueList, format, gather };

if (require.main === module) {
  const { load } = require("../../../test/load_shared.cjs"), G = load(), a = process.argv.slice(2), arg = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const date = arg("--date") || writeDay();
  console.log(format(gather(date, G, Number(arg("--days") || 7))) || "沒有到期的項目");
}
