// ================================================================
//  館友證的「賭場」頁要的只讀摘要（翊文 11-21：賭場頁籤整合，館友證看得到成就、換到的、本週收藏、財產）
//  純函式：只讀傳進來的錢包，不改它、不碰錢。伺服器 functions/casino/core.js 的 act "pass" 叫它。
//  回傳（欄位固定，畫面只照著畫）：
//   chips            現在的籌碼
//   ach   { have, total, extra, wk, recent[{id,name,d}], title{id,name}|null }
//                    have：拿到幾個基本成就（CAS_ACH）／total：基本成就共幾個；extra：每週收藏和以前 Discord 帶來的其他成就；wk：其中每週收藏集滿的幾個；recent：最近拿到的前 6 個（新的在前）；title：戴著的稱號
//   props { have, copies, hung, hungMax, recent[{id,name,n,d,hung}] }
//                    財產（紀念品）：have 幾種、copies 共幾件、hung 掛在展廳幾件；recent 最近拿到的前 6 種
//   swap  { week, used, rows[{id,chips,perWeek,left}], tot { n, chips, rows[{id,n,chips}] } }（tot：從 11-22 起累計換了幾次、花了多少）
//                    換小獎：這週已經換了幾次（used），每一項還剩幾次
//   packs { left, opened, tickets }          大禮包今天剩幾包、今天開了幾包、券幾張（11-22）
//   meals { total, kinds, rows[{id,name,n}], left{mood,san}|null }  餐車吃過的；left 是今天還能補多少（day 沒給是 null）
//   wkPast[{week,got,done,claimed}]（新的在前）、st（戰績，數字）、bond[{id,name,kind,lv,xp,next}]（認得的旅客和交代人，熟識度高的在前）
//   另外 ach.list／props.list 是完整清單（含每週收藏、舊 Discord 的）；wk.items 是這週每件（11-22）
//   copy  { on 開著「讓人跟單」嗎, follows 跟了幾位 }（跟單，決定 0169）
//   risk  { id, name, tag, desc, planner, score, at } | null（投資人風險屬性問卷的結果，只是好玩；還沒做過是 null，shared/casino/risk.js）
//   wk    { week, got, total, done, claimed } | null
//                    本週收藏：基本收藏品拿到幾件／共幾件；done：集滿了嗎；claimed：領了週章嗎。def 沒給（這週沒有賭場收藏）就是 null
// ================================================================
import { NUM } from "../core/config.js";
import { CAS_ACH, CAS_MENU } from "./text.js";
import { casAchInfo, casExTotFix, casExchangeLeft, casPropInfo } from "./wallet.js";
import { GIVERS } from "../npc/givers.js";
import { NPC_ROSTER } from "../npc/roster.js";
import { npcRelKind, npcRelView } from "../social/npcrel.js";
import { casWkBase } from "./week.js";
import { casRiskView } from "./risk.js";

const newest = (ids, map) => ids.slice().sort((a, b) => String(map[b].d || "").localeCompare(String(map[a].d || "")) || (a < b ? -1 : 1));
export function casPassView(w, def, day = null) {
  const ids = Object.keys(w.ach || {}).filter(id => casAchInfo(w, id)), base = ids.filter(id => CAS_ACH.some(a => a.id === id));
  const ach = {
    have: base.length, total: CAS_ACH.length, extra: ids.length - base.length, wk: ids.filter(id => casAchInfo(w, id).wk).length,
    recent: newest(ids, w.ach).slice(0, 6).map(id => ({ id, name: casAchInfo(w, id).name, d: w.ach[id].d || null })),
    title: w.title && casAchInfo(w, w.title) ? { id: w.title, name: casAchInfo(w, w.title).name } : null,
  };
  const pids = Object.keys(w.props || {}).filter(id => casPropInfo(w, id)), hung = Array.isArray(w.hung) ? w.hung : [];
  const props = {
    have: pids.length, copies: pids.reduce((s, id) => s + Math.max(0, +w.props[id].n || 0), 0), hung: hung.filter(id => pids.includes(id)).length, hungMax: NUM.casino.hangMax,
    recent: newest(pids, w.props).slice(0, 6).map(id => ({ id, name: casPropInfo(w, id).name, n: w.props[id].n || 0, d: w.props[id].d || null, hung: hung.includes(id) })),
  };
  const rows = NUM.casino.exchange.map(x => ({ id: x.id, chips: x.chips, perWeek: x.perWeek, left: casExchangeLeft(w, x.id) }));
  const tot = casExTotFix(w.exTot), swap = { week: w.ex && w.ex.week || null, used: rows.reduce((s, r) => s + (r.perWeek - r.left), 0), rows, tot: { n: Object.values(tot).reduce((s, x) => s + x.n, 0), chips: Object.values(tot).reduce((s, x) => s + x.chips, 0), rows: NUM.casino.exchange.map(x => ({ id: x.id, n: (tot[x.id] || { n: 0 }).n, chips: (tot[x.id] || { chips: 0 }).chips })) } };
  let wk = null;
  if (def && w.wk && w.wk.week === def.label) {
    const items = casWkBase(def);
    wk = { week: def.label, got: items.filter(it => w.wk.got && w.wk.got[it.id]).length, total: items.length, done: !!w.wk.done, claimed: !!w.wk.claimed };
  }
  // ---- 11-22 賭場頁補完（美術統籌要的）：都只讀，錢和籌碼以外的東西 ----
  ach.list = newest(ids, w.ach).map(id => { const a = casAchInfo(w, id); return { id, name: a.name, desc: a.desc || "", d: w.ach[id].d || null, kind: base.includes(id) ? "base" : a.npc ? "npc" : a.wk ? "wk" : "old" }; });
  props.list = newest(pids, w.props).map(id => { const p = casPropInfo(w, id); return { id, name: p.name, desc: p.desc || "", n: w.props[id].n || 0, d: w.props[id].d || null, hung: hung.includes(id) }; });
  const packs = { left: Math.max(0, +(w.pk && w.pk.left) || 0), opened: Math.max(0, +(w.pk && w.pk.opened) || 0), tickets: Math.max(0, Math.floor(+w.tickets || 0)) }; // 大禮包今天剩幾包、今天開了幾包、券幾張
  const FC = NUM.casino.foodCap, fd = day && w.food && w.food.day === day ? w.food : { mood: 0, san: 0 };
  const meals = { total: Object.values(w.meals || {}).reduce((s, n) => s + Math.max(0, +n || 0), 0), kinds: Object.keys(w.meals || {}).filter(id => +w.meals[id] > 0).length,
    rows: CAS_MENU.filter(m => +(w.meals || {})[m.id] > 0).map(m => ({ id: m.id, name: m.name, n: +w.meals[m.id] })), left: day ? { mood: Math.max(0, FC.mood - (+fd.mood || 0)), san: Math.max(0, FC.san - (+fd.san || 0)) } : null }; // left：今天吃東西還能補多少心情、理智
  if (wk) wk.items = casWkBase(def).map(it => ({ id: it.id, name: it.name, desc: it.desc, got: !!(w.wk.got && w.wk.got[it.id]) }));
  const wkPast = Object.keys(w.wkLog || {}).sort().reverse().map(k => ({ week: k, got: +w.wkLog[k].got || 0, done: !!w.wkLog[k].done, claimed: !!w.wkLog[k].claimed }));
  const st = {}; for (const k of Object.keys(w.st || {})) if (Number.isFinite(+w.st[k])) st[k] = +w.st[k];
  const nameOf = id => (GIVERS[id] && GIVERS[id].name) || ((NPC_ROSTER.find(n => n && n.id === id) || {}).name) || null;
  const bond = Object.keys(w.npcRel || {}).filter(id => nameOf(id)).map(id => { const v = npcRelView(w, id, null); return { id, name: nameOf(id), kind: npcRelKind(id), lv: v.lv, xp: v.xp, next: v.next }; }).sort((a, b) => b.xp - a.xp || (a.id < b.id ? -1 : 1));
  const cp = w.cp || {}, copy = { on: !!(cp.lead && cp.lead.on), follows: Object.keys(cp.f || {}).length }; // 跟單（決定 0169）：只看開關和跟了幾位，市值要股價、跟的人數在伺服器（畫面另外問 casinoCopy）
  return { chips: w.chips, ach, props, swap, wk, packs, meals, wkPast, st, bond, copy, risk: casRiskView(w) };
}
