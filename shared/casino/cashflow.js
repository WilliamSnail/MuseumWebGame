// 每個人的收支紀錄（翊文 12-11：金流帳本）。只是「多記」，不改任何錢怎麼動。
// 做法：記下上次看到的籌碼 w.cfc，每做完壹段結算或壹個動作就比壹次，差多少記壹筆、寫是哪壹類。
// 別的地方改的錢包（牌桌、館友送的、拍賣）下次碰到錢包時記成 other，所以總數對得起來。從上線那天開始記，以前的不補。
// 壹筆 { t 毫秒, d 遊戲的日子, k 類別, i 進, o 出, n 併了幾次 }；同壹類 30 分鐘內併成壹筆。只留 7 天、最多 CAS_CF_MAX 筆。
export const CAS_CF_MAX = 120;
export const CAS_CF_DAYS = 7;
export const CAS_CF_MERGE_MS = 30 * 60 * 1000;
const cfOld = (d, day) => Date.parse(day) - Date.parse(d) >= CAS_CF_DAYS * 864e5;
export function casCfMark(w, k, day, t) {
  if (w.cfc == null) return;
  const diff = w.chips - w.cfc;
  if (!diff) return;
  w.cfc = w.chips;
  let r = w.cf[w.cf.length - 1];
  if (!r || r.k !== k || r.d !== day || t - r.t > CAS_CF_MERGE_MS) { r = { t, d: day, k, i: 0, o: 0, n: 0 }; w.cf.push(r); }
  if (diff > 0) r.i += diff; else r.o -= diff;
  r.n++; r.t = t;
  while (w.cf.length > CAS_CF_MAX || (w.cf.length && cfOld(w.cf[0].d, day))) w.cf.shift();
}
// 交易剛讀到錢包時呼叫：第壹次只記起點；之後把「不在這裡發生的」差額記成 other
export function casCfStart(w, day, t) {
  if (w.cfc == null || !Array.isArray(w.cf)) { w.cfc = w.chips; w.cf = []; w.cfs = day; return; }
  casCfMark(w, "other", day, t);
}
// 給畫面的：新的在前；since＝開始記的那天
export const casCfView = (w, day) => ({ since: w.cfs || day, list: (w.cf || []).filter(r => !cfOld(r.d, day)).reverse() });
