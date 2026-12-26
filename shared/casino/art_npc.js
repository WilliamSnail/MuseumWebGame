// ================================================================
//  旅客買架上的畫（決定 0229 第八題、0269）：旅客逛到畫廊那一趟，有 npcVisitPct% 會照架上價買一幅還沒人買的尋常、少見畫（今天的也算）。
//    全館一天最多 npcShelfPerDay 幅、同一小時不連買、同一位隔 npcGapDays 天、喜歡的稀有度先挑、同一天的展旅客一共最多 npcPerShow 幅；npcHours（鐘點）以外到的那一趟不算。
//  錢：旅客的存款先出（一個月最多 artMonthPct%），不夠的由他的集團補 → 莊家（npcArtBuy，跟拍賣同一條）。只搬，不生錢。
//  自動煞車：已知世界吃緊不買；他的集團不是「一般」（減薪、緊縮、裁員）不買；他的集團今年買畫超過現在的錢的 npcUnitYearPct% 不買。
//  記在名冊（casinoArtBook）；莊家只記今天做過了沒、今年各集團花多少（house.artNpc）。
//  純函式：只改傳進來的 house、book。
// ================================================================
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { npcDayStartMs, npcVisitsToday } from "../npc/spend.js";
import { casArtHouse, casArtPrice, casArtShelfPrice, casArtTaken } from "./art.js";
import { casArtBookAdd, casArtBookSold } from "./art_book.js";
import { casCount, casHouseWorldIn, casHouseWorldOut, casPoolGain, casPoolWorldOut, casWorldIn, casWorldLow, casWorldRoom } from "./book.js";
import { nwArtMoney, nwArtUsed, nwBal, nwMove, nwPlan, nwSeeded, nwSpend, nwUnitOf, whFix, wuCredit, wuDebit, wuHave } from "../world/core.js";

const anBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const anN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const anDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function casArtNpcState(house, day) {
  const s = anBox(house.artNpc) ? house.artNpc : (house.artNpc = {});
  if (s.year !== day.slice(0, 4)) { s.year = day.slice(0, 4); s.units = {}; }
  if (!anBox(s.units)) s.units = {};
  if (!anBox(s.last)) s.last = {}; // 每位上次在架上買是哪一天
  return s;
}
// 旅客單筆最多出多少：收藏家放大，其他照自己的上限（拍賣喊價也用這個）
export const casArtNpcMax = n => (n && n.budget ? (n.budget.tier === "collector" ? NUM.art.npcCollectorMax : Math.min(anN(n.budget.max), anN(n.budget.perDay))) : 0);
// 拍賣壹天最多能用多少：合計上限扣掉架上那邊最多會花的（幾幅 × 不用拍賣的最貴那壹級）。先留滿，兩邊就不用互相查帳
// econ 那邊的景氣、外資加成照乘，乘完也不能超過
export const casArtNpcShelfMax = () => anN(NUM.art.npcShelfPerDay) * Math.max(0, ...NUM.art.tiers.slice(0, NUM.auction.minTier).map(t => t.base));
export function casArtNpcAucCap(house, foreignPct = 0) {
  const C = NUM.auction, b = +(house && house.econ && house.econ.b) || 0;
  return Math.min(Math.floor(C.npcDay * (1 + foreignPct / 100) * Math.max(0, 1 + C.npcExtPct / 100 * b)), Math.max(0, NUM.art.npcBuyDay - casArtNpcShelfMax()));
}
// 這位旅客今天買畫花了多少（house.art.npcPaid）：by 每個人的、架上和拍賣都算；n 只算拍賣的（架上的額度另外留好了，casArtNpcAucCap）
export function casArtNpcSpend(house, id, price, day, auction) {
  const A = casArtHouse(house), s = anBox(A.npcPaid) && A.npcPaid.day === day ? A.npcPaid : { day, n: 0, by: {} };
  if (auction) s.n = anN(s.n) + price;
  s.by[id] = anN(s.by[id]) + price; A.npcPaid = s;
}
// 他今天買了、賣掉了哪一幅（旅客卡用，只記畫名）：house.art.npcDid = { day, by: { id: { buy, sell } } }
export function casArtNpcDid(house, id, key, title, day) {
  const A = casArtHouse(house), s = anBox(A.npcDid) && A.npcDid.day === day ? A.npcDid : { day, by: {} };
  s.by[id] = Object.assign({}, s.by[id], { [key]: String(title || "").slice(0, 40) }); A.npcDid = s;
}
// 他壹天最多花多少買畫（決定 0230 第 6 條）
export const casArtNpcDayMax = n => Math.max(anN(n && n.budget && n.budget.perDay), casArtNpcMax(n));
const anHeld = (book, id) => (book && anBox(book.works) ? Object.values(book.works).filter(w => anBox(w) && w.npcId === id).length : 0);
// 這位旅客現在能不能花 price 買畫（架上、拍賣共用的煞車）：手上滿了、集團不是「一般」、錢包加集團不夠、集團今年花超過上限，都不行
// hold：他的集團在別場拍賣還領先、還沒付的錢
export function casArtNpcCan(house, book, n, price, day, hold = 0) {
  if (anHeld(book, n.id) >= NUM.art.npcHoldMax) return false;
  const H = whFix(house), uid = nwUnitOf(house, n), st = H && H.st[uid];
  if (st && st.s !== "normal") return false;
  const have = wuHave(house, uid), spent = anN(casArtNpcState(house, day).units[uid]), rest = price - Math.min(price, nwArtMoney(house, n, day));
  return have >= rest + hold && spent + hold + price <= Math.floor((have + spent) * NUM.art.npcUnitYearPct / 100);
}
// 旅客付 price 買畫：錢包先出，不夠的集團補，記進集團今年花的。move(n)：把 n 從已知世界搬給收錢的人，回實際搬了多少。回傳錢包出的部分
export function casArtNpcPay(house, n, price, day, move) {
  const uid = nwUnitOf(house, n), want = Math.min(price, nwArtMoney(house, n, day)), s = casArtNpcState(house, day);
  const wal = want > 0 ? nwSpend(house, n.id, move(want)) : 0; // 存款出壹部分（先把那部分從已知世界拿出來，再記是誰出的）
  nwArtUsed(house, n.id, day, wal);
  const rest = price > want ? move(price - want) : 0;
  if (rest > 0) wuDebit(house, uid, rest);
  s.units[uid] = anN(s.units[uid]) + price;
  return wal;
}
// 架上還沒人買的（拍賣限定的不算）：展出第 1 天起，到過期 npcLateDays 天內（沒人進館那幾天不會一次掃光舊畫）。同一天的展旅客已經買到上限的不算
export function casArtNpcDue(works, house, book, day) {
  const C = NUM.art, all = Array.isArray(works) ? works : [], shows = {};
  for (const x of all) if (x && book && anBox(book.works) && anBox(book.works[x.id]) && (book.works[x.id].h || []).some(h => h.how === "npc")) shows[x.date] = (shows[x.date] || 0) + 1;
  return all.filter(x => {
    if (!x || x.auction || typeof x.date !== "string") return false;
    const age = anDiff(x.date, day);
    return age >= 0 && age < C.shelfDays + C.npcLateDays && anN(shows[x.date]) < C.npcPerShow && !casArtTaken(house, book, x.id);
  }).sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
}
// 今天會考慮買畫的每一趟：買得起畫的旅客逛到畫廊、而且是在 npcHours 裡到的。[{ key, id, at 到那裡幾毫秒 }] 照時間排
export function casArtNpcTrips(day, list, secret, counters) {
  const C = NUM.art, byId = new Map(list.filter(n => n && n.kind !== "trace" && n.route && +n.route.auction > 0 && casArtNpcMax(n) > 0).map(n => [n.id, n]));
  const [from, to] = C.npcHours.map(h => (h - 5) * 60), base = npcDayStartMs(day); // 遊戲日 05:00 起算
  return npcVisitsToday(day, secret, list, counters).filter(v => v.place === "hall" && byId.has(v.id) && v.start >= from && v.start < to)
    .map(v => ({ key: v.key, id: v.id, n: byId.get(v.id), at: base + v.start * 60000 }));
}
// 那一刻他被館友邀去牌桌或地下：人不在畫廊
const anBusy = (house, id, at) => [house.npcCas, house.npcCoop].some(x => { const e = x && anBox(x.at) ? x.at[id] : null; return anBox(e) && anN(e.since) <= at && at < anN(e.until); });
// 把今天到現在還沒算過的那幾趟補算完。works：展出過的畫；list：旅客名單；回傳這次買的 [{ id, npc, price, fromWallet, at }]。
// 同一趟只算一次（house.artNpc.done），同樣的時間叫幾次結果都一樣。opt：{ now 現在（沒給＝整天）, counters 全館進度 }
// lead：{ 旅客 id: 今天收標的場他正領先多少 }（casAucNpcLead）：加起來不超過他一天的上限
export function casArtNpcBuy(house, book, works, day, list, secret, lead = {}, opt = {}) {
  const C = NUM.art, W = NUM.casino.world, out = [];
  const s = casArtNpcState(house, day);
  if (!C.npcShelfPerDay || !Array.isArray(list)) return out;
  if (s.day !== day) { s.day = day; s.done = []; s.n = 0; s.hours = []; s.got = []; } // got：今天買到畫的那幾趟（旅客卡把那一趟寫成畫廊）
  if (!Array.isArray(s.done)) return out; // 改版那一天：舊做法今天已經買過了
  const now = opt.now === undefined ? npcDayStartMs(day) + 86400000 : opt.now;
  s.next = npcDayStartMs(day) + 86400000; // 下一趟幾點：沒到之前伺服器不用重算
  if (!Array.isArray(s.got)) s.got = [];
  for (const v of casArtNpcTrips(day, list, secret, opt.counters)) {
    if (v.at > now) { s.next = v.at; break; }
    if (s.done.includes(v.key)) continue;
    s.done.push(v.key);
    const rnd = mulberry32(secretSeed(`${secret || ""}|${day}|${v.key}|art`, day)), hour = Math.floor((v.at - npcDayStartMs(day)) / 3600000), n = v.n;
    const own = n.budget.shelf; // 自己的架上規矩（杰哥）：只買到第 tier 級，上限不照 max，兩次至少隔 gapDays 天
    if (s.last[n.id] && anDiff(s.last[n.id], day) < (own ? own.gapDays : C.npcGapDays)) continue;
    const paid = house.art && house.art.npcPaid, spent = paid && paid.day === day ? anN(paid.by[n.id]) : 0; // 今天已經付掉的（拍賣收標的、架上的）
    if (anBusy(house, n.id, v.at) || rnd() * 100 >= C.npcVisitPct || s.n >= C.npcShelfPerDay || s.hours.includes(hour) || casWorldLow(house, W)) continue;
    const can = casArtNpcDue(works, house, book, day).map(x => ({ x, price: casArtShelfPrice(x, x.id, day, house) }))
      .filter(c => (own ? anN(c.x.tier) <= own.tier : casArtNpcMax(n) >= c.price && spent + anN(lead[n.id]) + c.price <= casArtNpcDayMax(n)) && casArtNpcCan(house, book, n, c.price, day));
    if (!can.length) continue;
    const liked = can.filter(c => (n.likes || []).includes((C.tiers[anN(c.x.tier)] || {}).name)), pool = liked.length ? liked : can; // 喜歡的稀有度先挑
    const { x, price } = pool[Math.floor(rnd() * pool.length)];
    const wal = casArtNpcPay(house, n, price, day, x2 => casHouseWorldOut(house, "npcArtBuy", x2, W));
    s.n++; s.hours.push(hour); s.got.push(v.key); s.last[n.id] = day; casCount(house, "artAuction"); casArtNpcSpend(house, n.id, price, day, false); casArtNpcDid(house, n.id, "buy", x.title, day);
    if (casArtBookSold(book, x.id)) casCount(house, "artAgain", price); // 館內 GDP 只算第一次賣出
    casArtBookAdd(book, x.id, { day, how: "npc", name: n.name, npcId: n.id, amt: price, pw: wal, at: v.at });
    out.push({ id: x.id, npc: n.id, price, fromWallet: wal, at: v.at });
  }
  return out;
}

// ---------- 旅客拿出來拍（決定 0229 第五題）----------
// 買了滿 npcHoldDays 天才拿出來；全館一天最多 npcListPerDay 幅；他的集團不是「一般」的先拿，再來是拿最久的。
// 底價是拿出來那天的館方現價（不低於現價：賣給旅客再買回來一定虧）。這裡只挑畫、記名冊、搬錢；開拍、收標接在拍賣（auction.js）。
export function casArtNpcOffer(house, book, works, day, list) {
  const C = NUM.art, s = casArtNpcState(house, day), out = [];
  if (!C.npcListPerDay || s.listDay === day || !Array.isArray(list)) return out;
  s.listDay = day;
  const H = whFix(house), byId = {};
  for (const x of Array.isArray(works) ? works : []) if (x && typeof x.date === "string") byId[x.id] = x;
  const cand = [];
  for (const [id, w] of Object.entries(book.works)) {
    if (!anBox(w) || !w.npcId || w.sale || !byId[id] || (w.relist && w.relist > day)) continue;
    const got = w.npcAt || ((w.h || []).filter(h => h.how === "npc" && h.d).pop() || {}).d; // 加欄位以前買的：看最後壹筆經過
    const n = list.find(p => p && p.id === w.npcId);
    if (!got || !n) continue;
    // 存款掉到名單上的 npcLowPct% 以下的早一點拿，很有錢的留久一點（決定 0243）
    const p = nwPlan(n), low = nwSeeded(house, n.id) && nwBal(house, n.id) < p.save * C.npcLowPct / 100;
    if (anDiff(got, day) < (low ? C.npcHoldLowDays : p.rich ? C.npcHoldRichDays : C.npcHoldDays)) continue;
    const st = H && H.st[nwUnitOf(house, n)];
    cand.push({ id, npc: n.id, short: !!(st && st.s !== "normal"), low: low ? 0 : p.rich ? 2 : 1, at: got });
  }
  cand.sort((a, b) => (a.short !== b.short ? (a.short ? -1 : 1) : a.low !== b.low ? a.low - b.low : a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
  for (const c of cand.slice(0, C.npcListPerDay)) {
    const price = casArtPrice(byId[c.id], c.id, day, house);
    book.works[c.id].sale = { day, price };
    out.push({ id: c.id, npc: c.npc, price });
  }
  return out;
}
// 賣旅客畫的錢（back，剛加回已知世界）：照當初出錢的比例分（決定 0243），他自己出的那一份回他的存款，其餘回集團。
// 以前買的沒記 pw，全部回集團。一年上限算淨額
function anPaySeller(house, w, unit, before, back, day) {
  wuCredit(house, before, unit, back);
  const mine = w.paid > 0 && anN(w.pw) > 0 ? Math.floor(back * Math.min(anN(w.pw), w.paid) / w.paid) : 0;
  const own = mine > 0 ? nwMove(house, unit, w.npcId, mine, "npcArtBack") : 0;
  const s = casArtNpcState(house, day);
  s.units[unit] = anN(anN(s.units[unit]) - (back - own));
}
// 別的旅客用 price 拍到旅客的畫（決定 0243）：買的人照買畫那一套付（存款先出、不夠集團補），抽 feePct% 進博物館資金，
// 其餘分給賣的人和他的集團。名冊換人、重新算持有天數和流標次數
export function casArtNpcResold(house, book, buyer, sale, list) {
  const w = anBox(book.works[sale.id]) ? book.works[sale.id] : null, price = anN(sale.price);
  if (!w || !w.npcId || !w.sale || !buyer || w.npcId === buyer.id || price < anN(w.sale.price)) return null;
  if (price > casWorldRoom(house, NUM.casino.world)) return { short: true }; // 已知世界付不出整幅就流標（跟館友那條路壹樣），不算「沒人要」
  const seller = (Array.isArray(list) ? list : []).find(p => p && p.id === w.npcId), unit = nwUnitOf(house, seller), W = NUM.casino.world;
  const fee = Math.floor(price * NUM.auction.feePct / 100);
  let left = price - fee; // 先拿給賣家的那份，剩下的是手續費
  const pw = casArtNpcPay(house, buyer, price, sale.day, m => { const p = Math.min(m, left); left -= p; return casHouseWorldOut(house, "npcArtBuy", p, W) + casPoolWorldOut(house, "budget", "npcArt", m - p); });
  casCount(house, "artFee", fee);
  const before = anN(house.world);
  casHouseWorldIn(house, "npcArtSell", price - fee);
  anPaySeller(house, w, unit, before, anN(house.world) - before, sale.day);
  casArtNpcDid(house, w.npcId, "sell", sale.title, sale.day); casArtNpcDid(house, buyer.id, "buy", sale.title, sale.day);
  casCount(house, "artAuction");
  if (casArtBookSold(book, sale.id)) casCount(house, "artAgain", price); // 館內 GDP 只算第一次賣出
  delete w.sale; delete w.relist; delete w.unsold;
  casArtBookAdd(book, sale.id, { day: sale.day, how: "npc", name: buyer.name || sale.name, npcId: buyer.id, amt: price, pw });
  return { price, fee, pw };
}
// 館友用 price 拍到：錢包 → 抽 feePct% 進博物館資金 → 其餘回到已知世界、記給旅客的集團（今年買畫花的也扣回來）。
// 館方的份數和持有成本在這裡記；呼叫端只要退鎖、查重複和架子上限、把畫寫進 P.art.own（paid＝price）
export function casArtNpcSold(house, book, buyer, sale, list) {
  const w = anBox(book.works[sale.id]) ? book.works[sale.id] : null, price = anN(sale.price);
  if (!w || !w.npcId || !w.sale || price < anN(w.sale.price) || !buyer || !(buyer.chips >= price)) return null;
  const n = (Array.isArray(list) ? list : []).find(p => p && p.id === w.npcId), unit = nwUnitOf(house, n);
  const fee = Math.floor(price * NUM.auction.feePct / 100), before = anN(house.world);
  buyer.chips -= fee; casPoolGain(house, "budget", "artFee", fee); casCount(house, "artFee", fee);
  const back = casWorldIn(buyer, house, "npcArtSell", price - fee);
  anPaySeller(house, w, unit, before, back, sale.day);
  casArtNpcDid(house, w.npcId, "sell", sale.title, sale.day);
  casArtHouse(house); house.art.own[sale.id] = anN(house.art.own[sale.id]) + 1; house.art.paid += price;
  casCount(house, "artAuction");
  delete w.sale; delete w.relist; delete w.unsold; delete w.npcAt;
  casArtBookAdd(book, sale.id, { day: sale.day, how: "auction", uid: sale.uid, name: sale.name, amt: price, fromNpc: true });
  return { price, fee, unit };
}
// 流標：npcRelistDays 天後才能再拿出來。npcReturnAfter > 0 的話，流標那麼多次就捐回館裡（沒有錢進出，名冊留壹筆）
export function casArtNpcUnsold(book, id, day, short) { // short：有人要、只是已知世界付不出：不算次數
  const C = NUM.art, w = anBox(book.works[id]) ? book.works[id] : null;
  if (!w || !w.sale) return false;
  delete w.sale; w.unsold = anN(w.unsold) + (short ? 0 : 1);
  w.relist = new Date(Date.parse(day) + C.npcRelistDays * 864e5).toISOString().slice(0, 10);
  if (C.npcReturnAfter > 0 && w.unsold >= C.npcReturnAfter) { casArtBookAdd(book, id, { day, how: "return", name: w.npc }); delete w.relist; delete w.unsold; }
  return true;
}
