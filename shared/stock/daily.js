// ================================================================
//  台股、美股每天的開高低收（12-15 翊文：「趨勢的那邊再多加壹個壹日、七日 30天」）
//  行情文件（stocksTw/latest、stocksUs/latest）每分鐘的價只留壹兩天，所以換日後把前幾天算成開高低收，另存 stocksDaily/{tw|us}：
//    { data: JSON 字串 { days: { 日子: { id: [開, 高, 低, 收] } }, bars: { 日子: { w: 每根幾分鐘, id: [[第幾根, 開, 高, 低, 收]] } } } }
//    days 留 DAILY_KEEP 天（30 日 K），bars 留 BARS_KEEP 天（7 日的小 K）。
//  價跟畫面上的壹樣（台股籌碼、美股美金），照盤中圖的算法（stDayBase × 每分鐘的相對價）。拆股沒有回頭調。
//  行情文件記 ohlcDay（收到哪壹天），換日後第壹次排程才讀寫 stocksDaily，平常不多讀。
// ================================================================
import { NUM } from "../core/config.js";
import { stDayBase, stFxOf, stTwPx } from "./out.js";
import { TW_IDS, US_IDS } from "./tw.js";

export const DAILY_KEEP = 60;
export const BARS_KEEP = 7;
export const dailyBarMin = mk => (mk === "us" ? 120 : 60);
const dyOk = v => typeof v === "number" && isFinite(v) && v > 0;
const dyBox = o => !!o && typeof o === "object" && !Array.isArray(o);

// 行情文件裡還沒收進 stocksDaily 的日子（有每分鐘的價、比 ohlcDay 新、不是今天）
export function stockDailyMiss(doc) {
  if (!dyBox(doc) || !dyBox(doc.days)) return [];
  return Object.keys(doc.days).filter(d => d !== doc.day && (!doc.ohlcDay || d > doc.ohlcDay) && dyBox(doc.days[d]) && doc.days[d].openIdx != null && dyBox(doc.days[d].ser) && Object.keys(doc.days[d].ser).length).sort();
}
// 壹天的開高低收：{ day: { id: [o, h, l, c] }, bar: { w, id: [[b, o, h, l, c]] } }
export function stockDayOhlc(mk, rec) {
  const ids = mk === "us" ? US_IDS : TW_IDS, w = dailyBarMin(mk), day = {}, bar = { w };
  const fx = stFxOf(rec) || NUM.casino.stock.peg.us, from = +rec.openIdx || 0;
  for (const id of ids) {
    const arr = rec.ser && rec.ser[id], prev = rec.prev && rec.prev[id];
    if (!Array.isArray(arr) || !dyOk(prev)) continue;
    const base = stDayBase(mk, id, prev, fx), rows = new Map();
    let all = null;
    for (let i = from; i < arr.length; i++) {
      if (!dyOk(arr[i])) continue;
      const p = stTwPx(base, arr[i]), b = Math.floor(i / w), r = rows.get(b);
      if (!r) rows.set(b, [b, p, p, p, p]); else { r[2] = Math.max(r[2], p); r[3] = Math.min(r[3], p); r[4] = p; }
      if (!all) all = [p, p, p, p]; else { all[1] = Math.max(all[1], p); all[2] = Math.min(all[2], p); all[3] = p; }
    }
    if (!all) continue;
    day[id] = all; bar[id] = [...rows.values()];
  }
  return { day, bar };
}
// 收進存檔（arc ＝ stocksDaily 解開的物件，可以是 null）。回新的 arc
export function stockDailyAdd(mk, arc, doc) {
  const A = { days: dyBox(arc && arc.days) ? Object.assign({}, arc.days) : {}, bars: dyBox(arc && arc.bars) ? Object.assign({}, arc.bars) : {} };
  for (const d of stockDailyMiss(doc)) {
    const r = stockDayOhlc(mk, doc.days[d]);
    if (Object.keys(r.day).length) { A.days[d] = r.day; A.bars[d] = r.bar; }
  }
  for (const d of Object.keys(A.days).sort().slice(0, -DAILY_KEEP)) delete A.days[d];
  for (const d of Object.keys(A.bars).sort().slice(0, -BARS_KEEP)) delete A.bars[d];
  return A;
}
// 換股數那天以前的價照比例換了才給畫面（不然 K 線看起來像大漲大跌）。sp＝行情文件的 doc.sp { id: { day, r 一股換成幾股 } }
export function stockSplitHist(arc, sp) {
  const A = { days: Object.assign({}, arc && arc.days), bars: Object.assign({}, arc && arc.bars) };
  for (const [id, e] of Object.entries(sp || {})) {
    if (!(e && e.r > 0)) continue;
    const from = e.ex || e.day;
    const px = v => Math.round(v / e.r * 100) / 100;
    for (const d of Object.keys(A.days)) if (d < from && A.days[d][id]) A.days[d] = Object.assign({}, A.days[d], { [id]: A.days[d][id].map(px) });
    for (const d of Object.keys(A.bars)) if (d < from && A.bars[d][id]) A.bars[d] = Object.assign({}, A.bars[d], { [id]: A.bars[d][id].map(b => [b[0]].concat(b.slice(1).map(px))) });
  }
  return A;
}
// 收完之後行情文件記到哪壹天
export function stockDailyMark(doc) { const m = stockDailyMiss(doc); if (m.length) doc.ohlcDay = m[m.length - 1]; return doc; }
// 集團股（12-27）：換日的紀錄和分割比例排在 house.gs.dq（shared/stock/grp.js），照順序收進 stocksDaily/grp。回新的 arc
export function gsDailyAdd(arc, queue) {
  const A = { days: {}, bars: {} };
  for (const k of ["days", "bars"]) if (dyBox(arc && arc[k])) for (const [d, row] of Object.entries(arc[k])) A[k][d] = Object.assign({}, row);
  const px = (v, f) => Math.round(v * f * 100) / 100;
  for (const q of queue || []) {
    if (dyBox(q && q.days)) { A.days[q.day] = Object.assign({}, q.days); A.bars[q.day] = Object.assign({}, q.bars); continue; }
    if (!q || !q.id || !dyOk(q.f)) continue;
    for (const row of Object.values(A.days)) if (row[q.id]) row[q.id] = row[q.id].map(v => px(v, q.f));
    for (const row of Object.values(A.bars)) if (row[q.id]) row[q.id] = row[q.id].map(b => [b[0], ...b.slice(1).map(v => px(v, q.f))]);
  }
  for (const d of Object.keys(A.days).sort().slice(0, -DAILY_KEEP)) delete A.days[d];
  for (const d of Object.keys(A.bars).sort().slice(0, -BARS_KEEP)) delete A.bars[d];
  return A;
}
