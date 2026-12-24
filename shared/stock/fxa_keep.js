// 外資帳戶的排隊單不能靠挑回來的時間得利（決定 0177）。兩層：
//  1. 有東西在等行情的錢包登記起來（casFxaWaiting），伺服器排程定期碰它（functions/casino/copy.js 的 holdRun，跟留倉單同一份 levHolds）。
//  2. 排程停了很久也一樣結果：每分鐘價被清掉之前另存一天一份（functions/stock/archive.js），下次碰到錢包時讀回來（casFxaNeedDays、casFxWithOld、casStockUsOld）。
//     連另存的都找不到的單子就一直等，不退款、不改用現在的價（fxa.js、fxa_us.js）。
//  開關 casFxaOn() 關著時這支什麼都不做。只看價和單子，不動錢。
import { NUM } from "../core/config.js";
import { fxOpenDay } from "./fx.js";
import { fxqAdd, fxqDayOk, fxqOpenAdd } from "./fx_queue.js";
import { casFxaOn } from "./fxa_wallet.js";
import { casFxmOn } from "./fxm_wallet.js";
import { casMfWaiting } from "../bank/house_fund.js";
import { stPx } from "./out.js";
import { US_IDS } from "./tw.js";

export const FXA_OLD_MAX = 30; // 一次最多往回讀幾天
const fkBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fkList = x => (Array.isArray(x) ? x.filter(fkBox) : []);
// 自己的錢包和帶單、跟單的子帳戶
const fkAll = w => { const C = fkBox(w && w.cp) ? w.cp : {}; return [w, C.lead].concat(Object.values(fkBox(C.f) ? C.f : {})).filter(fkBox); };
const fkTickets = s => fkList(s.fxa && s.fxa.q).concat(fkList(s.fxa && s.fxa.o));
const fkUsOrders = s => fkList(s.stk && s.stk.orders).filter(o => o.cur === "USD");

// 有沒有東西在等行情：排隊的換匯、換匯掛單、美股限價和停損單（子帳戶的也算）
export function casFxaWaiting(w) {
  return casFxaOn() && fkAll(w).some(s => fkTickets(s).length > 0 || fkUsOrders(s).length > 0);
}
// 外匯保證金帳戶（決定 0179）有沒有要看的：部位（停損停利、強平、當沖收盤、過夜費）、排隊的單、掛單
export function casFxmWaiting(w) {
  return casFxmOn() && fkAll(w).some(s => fkBox(s.fxm) && [s.fxm.pos, s.fxm.q, s.fxm.o].some(x => fkList(x).length > 0));
}
// 這個錢包在玩家不上線時要不要定時碰（登記在 levHolds，functions/casino/copy.js 的 holdRun）。新的「要人看」的東西加在這裡
const fkHold = s => !!(s && s.lev && Array.isArray(s.lev.pos) && s.lev.pos.some(p => p && p.hold));
export function casHoldNow(w) {
  return fkAll(w).some(fkHold) || casFxaWaiting(w) || casFxmWaiting(w) || casMfWaiting(w);
}
// 處理這個錢包要哪幾天的每分鐘價（today 以前的）：{ fx: [日子], us: [日子] }
export function casFxaNeedDays(w, today) {
  const fx = new Set(), us = new Set();
  if (!casFxaOn() || !fxqDayOk(today)) return { fx: [], us: [] };
  const range = (set, from, to) => { if (!fxqDayOk(from)) return; for (let d = from, n = 0; d <= to && d < today && n < FXA_OLD_MAX; d = fxqAdd(d, 1), n++) if (fxOpenDay(d)) set.add(d); };
  for (const s of fkAll(w)) {
    for (const e of fkList(s.fxa && s.fxa.q)) {
      if (!fxqDayOk(e.day)) continue;
      range(fx, e.day, fxqOpenAdd(e.day, 3)); // 下單那天，加上之後兩個開盤日（當天最後一分鐘下的單在下一天成交）
      if (e.k === "lev" && e.hold) range(us, e.day, today); // 留倉單成交之後要一天一天走到今天
      else if (e.k === "lev" || (e.k === "buy" && !(e.fixPx > 0))) range(us, e.day, e.day);
    }
    for (const o of fkList(s.fxa && s.fxa.o)) if (fxqDayOk(o.day) && fxqDayOk(o.exp)) range(fx, o.day, fxqOpenAdd(o.exp, 3));
    const M = fkBox(s.fxm) ? s.fxm : {}; // 保證金帳戶：從上次看到的那天走到今天
    for (const p of fkList(M.pos)) range(fx, (M.at && M.at.d) || p.day, today);
    for (const e of fkList(M.q)) if (fxqDayOk(e.day)) range(fx, e.day, fxqOpenAdd(e.day, 3));
    for (const o of fkList(M.o)) if (fxqDayOk(o.day) && fxqDayOk(o.exp)) range(fx, o.day, fxqOpenAdd(o.exp, 3));
    for (const p of fkList(s.lev && s.lev.pos)) {
      if (p.mk !== "us" || !(p.cur === "USD" || p.fxcv)) continue;
      if (p.hold) range(us, p.cd || p.day, today); else range(us, p.day, p.day);
    }
  }
  return { fx: [...fx].sort(), us: [...us].sort() };
}
// 外匯文件換日時被清掉的那幾天：[[日子, 那天的資料]]
export function casFxDropped(old, doc) {
  const a = (old && old.days) || {}, b = (doc && doc.days) || {};
  return Object.keys(a).filter(d => fxqDayOk(d) && !b[d]).map(d => [d, a[d]]);
}
// 美股文件換日時剛收起來的那一天（整天的每分鐘價）：[日子, 那天的資料]；沒有換日、那天沒開盤回 null
export function casUsClosed(old, doc) {
  if (!old || !doc || !fxqDayOk(old.day) || old.day === doc.day) return null;
  const r = doc.days && doc.days[old.day];
  return r && r.openIdx != null && r.ser && Object.keys(r.ser).length ? [old.day, r] : null;
}
// 把另存的舊日子接回外匯文件（回新的物件，不改原本的）。liveFrom：原本文件最舊的那天，比它早又沒接回來的日子就是「資料不在」
export function casFxWithOld(doc, recs) {
  if (!doc || !doc.days || !Object.keys(recs || {}).length) return doc;
  return Object.assign({}, doc, { days: Object.assign({}, recs, doc.days), liveFrom: Object.keys(doc.days).filter(fxqDayOk).sort()[0] });
}
// 美股舊日子的每分鐘價掛在莊家上（不寫出去）：house._usOld = { 日子: { past: { id: [美金價] }, from, halt } }
export function casStockUsOld(house, recs) {
  const C = NUM.casino.stock, out = {};
  if (casFxaOn()) for (const [d, r] of Object.entries(recs || {})) {
    if (!r || r.openIdx == null || !r.ser) continue;
    const prev = r.prev || r.prevReal || {}, past = {};
    for (const id of US_IDS) {
      const base = Math.max(C.floor, stPx(prev[id]));
      if (Array.isArray(r.ser[id]) && prev[id] > 0) past[id] = r.ser[id].slice(r.openIdx).map(x => Math.max(C.floor, stPx(base * x)));
    }
    if (Object.keys(past).length) out[d] = { past, from: r.openIdx, halt: r.halt || {} };
  }
  Object.defineProperty(house, "_usOld", { value: out, enumerable: false, configurable: true, writable: true });
}
