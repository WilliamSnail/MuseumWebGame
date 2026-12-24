// 每個人每天的淨值（銀行「投資首頁」的帳戶總值圖和今日變動，翊文 12-20）。只是「多記」，不改任何錢怎麼動。
// w.nh ＝ [[日子, 淨值], …]，舊的在前，壹天壹筆：那天最後壹次碰到錢包時的淨值（每次動作寫錢包前覆蓋今天那筆）。
// 沒進館的日子沒有紀錄，從上線那天開始記，以前的不補。只留最近 CAS_NH_MAX 筆。
export const CAS_NH_MAX = 90;
const nhDay = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const nhRows = (list, day) => (Array.isArray(list) ? list : []).filter(r => Array.isArray(r) && nhDay(r[0]) && Number.isFinite(r[1]) && r[0] < day); // 今天以前的；壞資料丟掉
// 淨值的算法改過（w.nhv ＝ 這條線是哪壹版算的）。chg ＝ { v 現在的版, by 第 2 版的差, jump 第 3 版的差 }
//  第 2 版（決定 0214）：兩種算法差了錢的人（有館方基金、基金裡有別人的錢、開著做高放空），舊的點跟新的比不了，線從今天重新開始
//  第 3 版（決定 0232，館內股照市價）：舊的點留著、不重算，那天跳壹次。w.nhj ＝ [哪天, 差多少]，畫面算今日變動時扣掉
const nhNew = (w, chg) => !!(chg && w && w.nhv !== chg.v);
const nhOld = (w, chg) => (nhNew(w, chg) && !(w.nhv >= 2) && chg.by ? [] : w && w.nh);
const nhJump = (w, day, chg, old) => (nhNew(w, chg) && chg.jump && nhRows(old, day).length + (Array.isArray(old) && old.some(r => r && r[0] === day) ? 1 : 0) > 0 ? [day, Math.floor(chg.jump)] : w && w.nhj);
export function casNetMark(w, net, day, chg) {
  if (!w || !nhDay(day) || !Number.isFinite(net)) return;
  const old = nhOld(w, chg);
  const j = nhJump(w, day, chg, old);
  if (j) w.nhj = j;
  if (chg) w.nhv = chg.v;
  w.nh = nhRows(old, day).concat([[day, Math.floor(net)]]).slice(-CAS_NH_MAX);
}
// 給畫面的：最後壹筆是今天、等於現在的淨值
export function casNetView(w, net, day, chg) {
  const old = nhOld(w, chg), j = nhJump(w, day, chg, old);
  return nhRows(old, day).concat(Number.isFinite(net) ? [[day, Math.floor(net)]] : []).slice(-CAS_NH_MAX).map(([d, n]) => (j && j[0] === d ? { d, n, j: j[1] } : { d, n }));
}
