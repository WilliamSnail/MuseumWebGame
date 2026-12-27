// 舊日子的每分鐘價另存（決定 0177，規則在 shared/stock/fxa_keep.js）：行情文件只留幾天，排隊單的錢包很久沒被碰到時要用。
//  stocksFxDays/{遊戲日}、stocksUsDays/{遊戲日}：{ data: JSON 字串 }（整包字串，不會撞索引項目上限）。只有 Functions 碰得到（firestore.rules 沒開放）。
//  寫：行情排程換日時在同一個交易裡寫（fx.js、us.js），一天各一次。讀：playCore 只在錢包有舊日子的單時才讀，平常不讀。
//  開關關著時不寫也不讀。
import { casFxDropped, casFxWithOld, casFxaNeedDays, casUsClosed } from "../shared/stock/fxa_keep.js";
import { casFxaOn } from "../shared/stock/fxa_wallet.js";
import { gsDailyAdd, stockDailyAdd, stockDailyMark, stockDailyMiss } from "../shared/stock/daily.js";

const set = (tx, db, col, day, rec) => tx.set(db.doc(`${col}/${day}`), { data: JSON.stringify(rec) });
export function keepFxDays(tx, db, old, doc) {
  if (!casFxaOn()) return;
  for (const [d, rec] of casFxDropped(old, doc)) set(tx, db, "stocksFxDays", d, rec);
}
export function keepUsDay(tx, db, old, doc) {
  if (!casFxaOn()) return;
  const x = casUsClosed(old, doc);
  if (x) set(tx, db, "stocksUsDays", x[0], x[1]);
}
// 交易裡（要在任何寫入之前）：這個錢包需要的舊日子。回傳 { fxDoc: 接好舊日子的外匯文件, us: { 日子: 那天的美股資料 } }
export async function oldDays(tx, db, w, today, fxDoc, usDoc) {
  const need = casFxaNeedDays(w, today), fx = {}, us = {};
  const read = async (col, d, out) => { const s = await tx.get(db.doc(`${col}/${d}`)); if (s.exists) out[d] = JSON.parse(s.data().data); };
  const jobs = [];
  if (fxDoc && fxDoc.days) for (const d of need.fx) if (!fxDoc.days[d]) jobs.push(read("stocksFxDays", d, fx));
  for (const d of need.us) {
    const r = usDoc && (usDoc.day === d ? usDoc : usDoc.days && usDoc.days[d]);
    if (r && r.ser && Object.keys(r.ser).length) us[d] = r; else jobs.push(read("stocksUsDays", d, us));
  }
  await Promise.all(jobs);
  return { fxDoc: casFxWithOld(fxDoc, fx), us };
}
// 每天的開高低收（shared/stock/daily.js）：交易裡、任何寫入之前叫。行情文件有還沒收的日子才讀 stocksDaily/{mk}；回傳的函式在寫行情文件之前叫（寫 stocksDaily、記 ohlcDay）
export async function ohlcPrep(tx, db, mk, doc) {
  if (!stockDailyMiss(doc).length) return () => {};
  const ref = db.doc(`stocksDaily/${mk}`), s = await tx.get(ref);
  let arc = null;
  if (s.exists) { try { arc = JSON.parse(s.data().data); } catch (e) { console.error(`stocksDaily/${mk} 解不開，這次不寫`); return () => {}; } }
  return () => { tx.set(ref, { data: JSON.stringify(stockDailyAdd(mk, arc, doc)) }); stockDailyMark(doc); };
}
// 集團股的（12-27）：莊家文件裡排著的昨天紀錄搬到 stocksDaily/grp。交易裡、任何寫入之前叫；回傳的函式在存莊家之前叫
export async function gsOhlcPrep(tx, db, house) {
  const q = house.gs && house.gs.dq;
  if (!q || !q.length) return () => {};
  const ref = db.doc("stocksDaily/grp"), s = await tx.get(ref);
  let arc = null;
  if (s.exists) { try { arc = JSON.parse(s.data().data); } catch (e) { console.error("stocksDaily/grp 解不開，這次不寫"); return () => {}; } }
  return () => { tx.set(ref, { data: JSON.stringify(gsDailyAdd(arc, q)) }); delete house.gs.dq; };
}
// 讀（銀行走勢圖的 7 日、30 日）：沒有就回空的
export async function ohlcRead(db, mk) {
  const s = await db.doc(`stocksDaily/${mk}`).get();
  if (!s.exists) return { days: {}, bars: {} };
  try { const a = JSON.parse(s.data().data); return { days: a.days || {}, bars: a.bars || {} }; } catch (e) { return { days: {}, bars: {} }; }
}
