// 每個人每天的淨值（銀行「投資首頁」的帳戶總值圖和今日變動，翊文 12-20）。只是「多記」，不改任何錢怎麼動。
// w.nh ＝ [[日子, 淨值], …]，舊的在前，壹天壹筆：那天最後壹次碰到錢包時的淨值（每次動作寫錢包前覆蓋今天那筆）。
// 沒進館的日子沒有紀錄，從上線那天開始記，以前的不補。只留最近 CAS_NH_MAX 筆。
export const CAS_NH_MAX = 90;
const nhDay = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const nhRows = (list, day) => (Array.isArray(list) ? list : []).filter(r => Array.isArray(r) && nhDay(r[0]) && Number.isFinite(r[1]) && r[0] < day); // 今天以前的；壞資料丟掉
// 淨值的算法改過（決定 0214，w.nhv ＝ 這條線是哪壹版算的）：兩種算法差了錢的人（有館方基金、基金裡有別人的錢、開著做高放空），舊的點跟新的比不了，線從今天重新開始；其他人的線照舊
const nhOld = (w, chg) => (chg && w && w.nhv !== chg.v && chg.by ? [] : w && w.nh);
export function casNetMark(w, net, day, chg) {
  if (!w || !nhDay(day) || !Number.isFinite(net)) return;
  const old = nhOld(w, chg);
  if (chg) w.nhv = chg.v;
  w.nh = nhRows(old, day).concat([[day, Math.floor(net)]]).slice(-CAS_NH_MAX);
}
// 給畫面的：最後壹筆是今天、等於現在的淨值
export const casNetView = (w, net, day, chg) => nhRows(nhOld(w, chg), day).concat(Number.isFinite(net) ? [[day, Math.floor(net)]] : []).slice(-CAS_NH_MAX).map(([d, n]) => ({ d, n }));
