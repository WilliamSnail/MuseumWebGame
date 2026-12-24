// ================================================================
//  旅客買架上的畫（決定 0229 第八題）：架上放滿 shelfDays 天沒人買的尋常、少見畫，旅客照架上價帶走，全館一天最多 npcShelfPerDay 幅。
//  錢：旅客的錢包先出，不夠的由他的集團補 → 莊家（npcArtBuy，跟拍賣同一條）。只搬，不生錢。
//  自動煞車：已知世界吃緊不買；他的集團不是「一般」（減薪、緊縮、裁員）不買；他的集團今年買畫超過現在的錢的 npcUnitYearPct% 不買。
//  記在名冊（casinoArtBook）；莊家只記今天做過了沒、今年各集團花多少（house.artNpc）。
//  純函式：只改傳進來的 house、book。
// ================================================================
import { NUM } from "../core/config.js";
import { hashStr, mulberry32 } from "../core/logic_base.js";
import { casArtShelfPrice, casArtTaken } from "./art.js";
import { casArtBookAdd } from "./art_book.js";
import { casCount, casHouseWorldOut, casWorldLow } from "./book.js";
import { nwBal, nwSpend, nwUnitOf, whFix, wuDebit, wuHave } from "../world/core.js";

const anBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const anN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const anDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function casArtNpcState(house, day) {
  const s = anBox(house.artNpc) ? house.artNpc : (house.artNpc = {});
  if (s.year !== day.slice(0, 4)) { s.year = day.slice(0, 4); s.units = {}; }
  if (!anBox(s.units)) s.units = {};
  return s;
}
// 旅客單筆最多出多少：收藏家放大，其他照自己的上限
export const casArtNpcMax = n => (n && n.budget ? (n.budget.tier === "collector" ? NUM.art.npcCollectorMax : Math.min(anN(n.budget.max), anN(n.budget.perDay))) : 0);
const anHeld = (book, id) => Object.values(book.works).filter(w => anBox(w) && w.npcId === id).length;
// 到期、還沒人買的架上畫（拍賣限定的不算）。剛過期 npcLateDays 天內的才帶（沒人進館那幾天不會一次掃光舊畫）
export function casArtNpcDue(works, house, book, day) {
  const C = NUM.art;
  return (Array.isArray(works) ? works : []).filter(x => {
    if (!x || x.auction || typeof x.date !== "string") return false;
    const age = anDiff(x.date, day);
    return age >= C.shelfDays && age < C.shelfDays + C.npcLateDays && !casArtTaken(house, book, x.id);
  }).sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
}
// 今天的份。works：展出過的畫；list：旅客名單；回傳 [{ id, npc, price, fromWallet }]。同一天第二次叫什麼都不做
export function casArtNpcBuy(house, book, works, day, list, secret) {
  const C = NUM.art, W = NUM.casino.world, out = [];
  const s = casArtNpcState(house, day);
  if (!C.npcShelfPerDay || s.day === day || !Array.isArray(list)) return out;
  s.day = day;
  if (casWorldLow(house, W)) return out;
  const H = whFix(house), cand = list.filter(n => n && n.kind !== "trace" && n.route && +n.route.auction > 0 && casArtNpcMax(n) > 0);
  const rnd = mulberry32(hashStr(`${secret || ""}|${day}|artshelf`)), used = new Set();
  for (const x of casArtNpcDue(works, house, book, day)) {
    if (out.length >= C.npcShelfPerDay) break;
    const price = casArtShelfPrice(x, x.id, day, house);
    const can = cand.filter(n => {
      if (used.has(n.id) || casArtNpcMax(n) < price || anHeld(book, n.id) >= C.npcHoldMax) return false;
      const uid = nwUnitOf(house, n), st = H && H.st[uid], wal = Math.min(price, nwBal(house, n.id)), rest = price - wal;
      if (st && st.s !== "normal") return false;
      const have = wuHave(house, uid), spent = anN(s.units[uid]);
      return have >= rest && spent + price <= Math.floor((have + spent) * C.npcUnitYearPct / 100);
    });
    if (!can.length) continue;
    let t = rnd() * can.reduce((a, n) => a + +n.route.auction, 0);
    const n = can.find(c => (t -= +c.route.auction) < 0) || can[can.length - 1], uid = nwUnitOf(house, n);
    let wal = 0; // 錢包出一部分（先把那部分從已知世界拿出來，再記是誰出的）
    const want = Math.min(price, nwBal(house, n.id));
    if (want > 0) wal = nwSpend(house, n.id, casHouseWorldOut(house, "npcArtBuy", want, W));
    const rest = casHouseWorldOut(house, "npcArtBuy", price - want, W);
    if (rest > 0) wuDebit(house, uid, rest);
    used.add(n.id); s.units[uid] = anN(s.units[uid]) + price; casCount(house, "artAuction");
    casArtBookAdd(book, x.id, { day, how: "npc", name: n.name, npcId: n.id, amt: price });
    out.push({ id: x.id, npc: n.id, price, fromWallet: wal });
  }
  return out;
}
