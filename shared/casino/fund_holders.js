// 基金經理人看得到誰買了、買了多少（翊文 12-25）。只給經理人自己看，別人拿不到（functions/casino/copy.js 的 op "holders" 只認登入的 uid）。
//  只算已經成交的：排隊中的申購、贖回、做高放空都不看（經理人不能搶在前面下單）。
//  不回 uid、不回錢包其他東西。kind 之後放旅客（決定 0250）。
import { casCopyEquity, casCopyFix, casCopyNav } from "./copy.js";
import { casFundFix } from "./fund.js";
import { casFundLvFix } from "./fund_lev.js";

const EPS = 1e-3;
// lw：經理人的錢包；uid：經理人；list：[{ nick, w 持有人的錢包, kind }]
export function casFundHolders(lw, uid, list, house) {
  const L = casCopyFix(lw).lead;
  if (!L) return { rows: [], lv: [], other: 0, own: 0, total: 0 };
  const nav = casCopyNav(L, house), total = casCopyEquity(L, house), rows = [], bets = [];
  let units = 0, sum = 0;
  for (const x of list || []) {
    const u = casFundFix(x.w)[uid], lv = casFundLvFix(x.w)[uid];
    const n = u && u.units > EPS ? u.units : 0, who = { nick: String(x.nick || ""), kind: x.kind || "member" };
    // 做高、放空不是基金的單位（對手是外面世界，保證金不在基金裡），另外一塊：現在值 ＝ 保證金加浮動賺賠
    for (const p of lv ? lv.pos : []) bets.push(Object.assign({ side: p.side, lev: p.lev, value: Math.max(0, p.margin + Math.round((p.side === "long" ? nav - p.entry : p.entry - nav) * p.units)) }, who));
    if (!n) continue;
    const value = Math.floor(n * nav);
    units += n; sum += value;
    rows.push(Object.assign({ value, share: L.units > 0 ? n / L.units : 0, since: u.since }, who));
  }
  rows.sort((a, b) => b.value - a.value); bets.sort((a, b) => b.value - a.value);
  const rest = (L.ext || 0) - units, other = rest > EPS ? Math.floor(rest * nav) : 0; // 名單上找不到的單位（link 還沒寫到）：另外一行，不算進你自己
  return { rows, lv: bets, other, own: Math.max(0, total - sum - other), total }; // 捨去的零頭算在自己那行，合計剛好等於基金的值
}
