// 美股改用美金的搬家（決定 0177、docs/規劃/經濟/外資帳戶規劃.md 第六節）。開關開著才跑；莊家一次、每個錢包一次。
//  匯率用搬家那一刻美股價正在用的早上固定匯率；這是 H.fx 唯一可以算數的地方。籌碼一毛不動、股數不變。
//  這支不 import out.js、lev.js（它們 import 這支）。
import { NUM } from "../core/config.js";
import { casFill } from "../casino/core.js";
import { casFxaFix, casFxaOn } from "./fxa_wallet.js";
import { fxaIsAcct } from "./fxa_us.js";
import { CAS_FXA_US } from "./fxa_us_text.js";
import { OUT_STOCKS } from "./text.js";
import { US_IDS, stockIsUs } from "./tw.js";

const mgBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const mgOk = v => Number.isFinite(+v) && v >= 15 && v <= 60;
const mgPx = (v, fx) => Math.max(0.01, Math.round(v / fx * 100) / 100);
const mgEach = (m, fx) => { if (mgBox(m)) for (const id of US_IDS) if (m[id] > 0) m[id] = mgPx(m[id], fx); };
const mgSeries = (m, fx) => { if (mgBox(m)) for (const id of US_IDS) if (Array.isArray(m[id])) m[id] = m[id].map(v => (v > 0 ? mgPx(v, fx) : v)); };

// 保險（決定 0177）：搬過家的莊家一律照開著算。開關被關掉（例如退版）的話，美金價會被當成籌碼。要在任何看開關的事之前叫
export function casFxaLatch(house) {
  const M = house && house.stk && house.stk.fxaMig;
  if (!casFxaOn() && NUM.casino.fxa && M && M.fx > 0) NUM.casino.fxa.on = true;
}
// 莊家搬家：house.stk.fxaMig ＝ { fx 搬家匯率, day, todo 歷史價還沒照那天匯率修正的日子 }
export function casFxaMigHouse(house) {
  if (!casFxaOn() || !house || !mgBox(house.stk)) return null;
  const H = house.stk;
  if (mgBox(H.fxaMig) && H.fxaMig.fx > 0) return H.fxaMig;
  const fx = mgOk(H.fx) ? +H.fx : +NUM.casino.stock.peg.us;
  mgEach(H.px, fx); mgEach(H.prev, fx);
  const days = mgBox(H.hist) ? Object.keys(H.hist) : [];
  for (const d of days) mgEach(H.hist[d], fx);
  const U = H.us;
  if (mgBox(U)) {
    mgSeries(U.ser, fx);
    for (const d of Object.keys(U.past || {})) mgSeries(U.past[d], fx);
    for (const d of Object.keys(U.pastBase || {})) mgEach(U.pastBase[d], fx);
  }
  const I = house.inv; // 館方投資：池子的成本留籌碼，只換歷史價
  if (mgBox(I)) { mgSeries(I.hx, fx); mgEach(I.px, fx); mgEach(I.lastPx, fx); }
  // 世界單位健康值、各市場景氣拿「第一次看到的價」「上次的價」當基準（shared/world/core.js）：基準跟著換成美金，不捨入，比率才接得上
  for (const m of [house.wh && house.wh.base, house.mk && house.mk.p]) if (mgBox(m)) for (const id of US_IDS) if (m[id] > 0) m[id] = m[id] / fx;
  H.fxaMig = { fx, day: H.day || "", todo: days };
  return H.fxaMig;
}
// 歷史價改照那一天自己的匯率（美股每天的資料 doc.days[d].fx）；拿不到的就留著用搬家匯率算的
export function casFxaMigHist(house, doc) {
  const H = house && house.stk, M = H && H.fxaMig;
  if (!M || !Array.isArray(M.todo) || !M.todo.length || !doc) return;
  M.todo = M.todo.filter(d => {
    const r = doc.day === d ? doc : doc.days && doc.days[d], fx = r && (mgOk(r.fx) ? r.fx : mgOk(r.fxLast) ? r.fxLast : null);
    if (!H.hist[d]) return false;
    if (!fx) return true;
    if (fx !== M.fx) for (const id of US_IDS) if (H.hist[d][id] > 0) H.hist[d][id] = mgPx(H.hist[d][id] * M.fx, fx);
    return false;
  });
}
// 錢包搬家。呼叫之前莊家要先補過欄位（casStockHouseFix 會順便搬莊家）。回傳這次有沒有搬
export function casFxaMigWallet(w, house, day) {
  if (!casFxaOn() || !w) return false;
  const M = casFxaMigHouse(house);
  if (!M) return false;
  const F = casFxaFix(w);
  if (F.mig) return false;
  const fx = M.fx, acct = fxaIsAcct(w), S = mgBox(w.stk) ? w.stk : null, L = mgBox(w.lev) ? w.lev : null, notes = [];
  F.mig = day || M.day || "-";
  let had = false;
  if (S) {
    const orders = Array.isArray(S.orders) ? S.orders : [], drop = orders.filter(o => o && stockIsUs(o.id) && o.cur !== "USD");
    for (const o of drop) {
      const hold = Math.max(0, Math.floor(+o.hold || 0));
      if (hold > 0) { w.chips += hold; S.hold = Math.max(0, (+S.hold || 0) - hold); }
      const d = OUT_STOCKS.find(s => s.id === o.id);
      notes.push(casFill(CAS_FXA_US.migOrder, { name: d ? d.name : o.id }));
    }
    if (drop.length) S.orders = orders.filter(o => !drop.includes(o));
    for (const id of US_IDS) {
      const held = (S.cost && S.cost[id] > 0) || (S.frac && S.frac[id] > 0); // 有持股的（只用來決定要不要說一聲）
      if (held) had = true;
      if (!acct && S.cost && S.cost[id] > 0) S.cost[id] = Math.max(1, Math.round(S.cost[id] / fx * 100)); // 自己的成本改記美分；子帳戶照舊記籌碼
    }
    mgEach(S.seen, fx);
  }
  if (L && Array.isArray(L.pos)) for (const p of L.pos) {
    if (!p || !stockIsUs(p.id) || p.cur === "USD" || p.legacy || p.fxcv) continue;
    p.legacy = true; p.cv = fx; had = true;
    for (const k of ["entry", "px", "stop", "take"]) if (p[k] > 0) p[k] = mgPx(p[k], fx);
  }
  if (S && (had || notes.length)) S.notes = (Array.isArray(S.notes) ? S.notes : []).concat(acct ? notes : [CAS_FXA_US.migStart].concat(notes)).slice(-8);
  casFxaFix(w);
  return true;
}
