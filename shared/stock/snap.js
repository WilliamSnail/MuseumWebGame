// ================================================================
//  股票的持股紀錄和除權息事件的小函式（從 out.js 分出來，out.js 太長）
// ================================================================
import { NUM } from "../core/config.js";
export const stBox = v => !!v && typeof v === "object" && !Array.isArray(v);
export const stN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
export const stDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

// 持股紀錄：dv.log 是歷史（只存變動，存檔小）；dv.start 是舊欄位，照舊每天寫整份、留 oldDays 天。
//  舊程式（部署中、退版）只讀寫 dv.start，看到的跟以前壹樣。兩邊對不上時（舊程式寫過）：dv.start 有的那天以它為準，
//  它沒有的那天用 dv.log（舊程式砍掉的歷史還在）
export function stSnapLoad(dv) {
  const full = Object.assign(stSnapOpen(stBox(dv.log) ? dv.log : {}, true), stSnapOpen(stBox(dv.start) ? dv.start : {}, false));
  return Object.fromEntries(Object.keys(full).filter(stDay).sort().map(d => [d, full[d]]));
}
export function stSnapSave(dv, full) {
  const ds = Object.keys(full).sort(), last = ds[ds.length - 1];
  if (!last) { dv.start = {}; delete dv.log; return; }
  dv.log = stSnapPack(full);
  dv.start = Object.fromEntries(ds.slice(-NUM.casino.stock.div.oldDays).map(d => [d, Object.assign({}, full[d])]));
}
// 只存變動：最早那天整份，之後只記跟前壹筆不壹樣的，0＝沒了
// 配股晚到：除權日之後記的紀錄加上配到的股數。加之前，除權日到下一筆紀錄之間沒有紀錄的話，先在除權日補一筆「配股前」的
//  （中間沒動過，跟下一筆一樣）：這之前的除息晚到時，才不會照配股後的股數發
export function stSnapBonus(full, e, bonus) {
  const d = Object.keys(full).sort().find(x => x >= e.ex);
  if (d && d > e.ex) full[e.ex] = Object.assign({}, full[d]);
  for (const x of Object.keys(full)) if (x > e.ex) full[x][e.id] = stN(full[x][e.id]) + bonus;
}
// 換股價那條路（合股、超大分割）：換股數之前先記下舊股數（除權日那壹筆），之後已經記的舊單位紀錄照比例換。
//  不記的話，除權日以前的除息晚到時會照換完的股數發。own ＝ 換之前的持股，sh ＝ 其中除權日就有的
export function stSnapSplit(full, own, id, at, sh, r) {
  const d = Object.keys(full).sort().find(x => x >= at);
  if (!d) full[at] = Object.assign({}, own, { [id]: sh });
  else if (d > at) full[at] = Object.assign({}, full[d]);
  for (const x of Object.keys(full)) if (x > at) { const n = stN(full[x][id]), a = Math.min(n, sh); full[x][id] = Math.floor(a * r + 1e-9) + n - a; }
}
export function stSnapOpen(snap, packed) {
  const out = {}; let cur = {};
  for (const d of Object.keys(snap).sort()) {
    cur = Object.assign({}, packed ? cur : null, snap[d]);
    for (const k of Object.keys(cur)) { const n = stN(cur[k]); if (n > 0) cur[k] = n; else delete cur[k]; }
    out[d] = cur;
  }
  return out;
}
export function stSnapPack(full) {
  const out = {}; let prev = null;
  for (const d of Object.keys(full).sort()) {
    const o = full[d], x = {};
    for (const k of Object.keys(o)) if (o[k] > 0 && (!prev || o[k] !== prev[k])) x[k] = o[k];
    if (prev) for (const k of Object.keys(prev)) if (prev[k] > 0 && !(o[k] > 0)) x[k] = 0;
    out[d] = x; prev = o;
  }
  return out;
}
// 兩個帳戶併成壹個（基金搬家，要在持股相加之前叫）：每天的持股相加。某邊沒有那天的紀錄，用它下壹筆（中間沒動過），沒有就用現在的
export function stSnapMerge(A, B) {
  const a = stSnapLoad(A.dv), b = stSnapLoad(B.dv), out = {};
  const at = (s, own, d) => { const k = Object.keys(s).sort().find(x => x >= d); return k ? s[k] : own; };
  for (const d of Object.keys(Object.assign({}, a, b))) {
    const o = Object.assign({}, at(a, A.own, d)), p = at(b, B.own, d);
    for (const id of Object.keys(p)) if (p[id] > 0) o[id] = stN(o[id]) + p[id];
    out[d] = o;
  }
  stSnapSave(A.dv, out);
}
// 伺服器抓到的事件記「第壹次看到的時間」seen（看得出資料晚幾天到）。old：上次存的；以前就有、沒記到的留空
export function stDivSeen(old, ev, at) {
  const key = e => e.kind + "|" + e.id + "|" + e.ex, was = old && new Map(old.map(e => [key(e), e]));
  return ev.map(e => { const o = was && was.get(key(e)), seen = o ? o.seen : at; return seen ? Object.assign({}, e, { seen }) : e; });
}
