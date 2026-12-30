// 基金經理人看得到誰買了、買了多少（翊文 12-25）。只給經理人自己看，別人拿不到（functions/casino/copy.js 的 op "holders" 只認登入的 uid）。
//  只算已經成交的：排隊中的申購、贖回、做高放空都不看（經理人不能搶在前面下單）。
//  不回 uid、不回錢包其他東西。kind 之後放旅客（決定 0250）。
import { casCopyEquity, casCopyFix, casCopyLvPx, casCopyNav } from "./copy.js";
import { casFundFix } from "./fund.js";
import { casFundLvFix, casFundLvValue } from "./fund_lev.js";

const EPS = 1e-3;
// 手上有成交單位的基金（經理人的 uid 清單）：寫在 copyLinks 的 held
export const casFundHeld = w => Object.entries(casFundFix(w)).filter(([, u]) => u.units > EPS).map(([uid]) => uid);
// 「N 人持有」：只算已經成交、手上有單位的（還有舊的跟單帳戶）。links：copyLinks 的文件。還沒有 held 的舊文件先不算基金，排程下一次掃到就補上
export function casLeadCounts(links) {
  const n = {};
  for (const x of links) for (const uid of new Set(Object.keys(x.leads || {}).concat(x.held || []))) n[uid] = (n[uid] || 0) + 1;
  return n;
}
// lw：經理人的錢包；uid：經理人；list：[{ nick, w 持有人的錢包, kind }]；npcNames：{ 旅客 id: 名字 }（旅客的單位記在帶單帳戶 L.npc，決定 0250）
export function casFundHolders(lw, uid, list, house, npcNames = {}) {
  const L = casCopyFix(lw).lead;
  if (!L) return { rows: [], lv: [], other: 0, own: 0, total: 0 };
  const nav = casCopyNav(L, house), total = casCopyEquity(L, house), lvPx = casCopyLvPx(L, house), rows = [], bets = [];
  let units = 0, sum = 0;
  for (const x of list || []) {
    const u = casFundFix(x.w)[uid], lv = casFundLvFix(x.w)[uid];
    const n = u && u.units > EPS ? u.units : 0, who = { nick: String(x.nick || ""), kind: x.kind || "member" };
    // 做高、放空不是基金的單位（對手是外面世界，保證金不在基金裡），另外一塊：現在值 ＝ 保證金加浮動賺賠
    for (const p of lv ? lv.pos : []) bets.push(Object.assign({ side: p.side, lev: p.lev, value: casFundLvValue(p, lvPx) }, who));
    if (!n) continue;
    const value = Math.floor(n * nav);
    units += n; sum += value;
    rows.push(Object.assign({ value, share: L.units > 0 ? n / L.units : 0, since: u.since }, who));
  }
  for (const [id, x] of Object.entries(L.npc || {})) {
    if (!(x.units > EPS)) continue;
    const value = Math.floor(x.units * nav);
    units += x.units; sum += value;
    rows.push({ value, share: L.units > 0 ? x.units / L.units : 0, since: x.since || null, nick: npcNames[id] || "旅客", kind: "npc" });
  }
  rows.sort((a, b) => b.value - a.value); bets.sort((a, b) => b.value - a.value);
  const rest = (L.ext || 0) - units, other = rest > EPS ? Math.floor(rest * nav) : 0; // 名單上找不到的單位（link 還沒寫到）：另外一行，不算進你自己
  return { rows, lv: bets, other, own: Math.max(0, total - sum - other), total }; // 捨去的零頭算在自己那行，合計剛好等於基金的值
}
