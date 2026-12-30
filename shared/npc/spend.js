// ================================================================
//  NPC 來館：什麼時候在哪、付門票、在店裡花錢、在展廳留評價（11-14，docs/規劃/NPC/館內NPC規劃.md；翊文：「NPC 和參觀者可以在伺服器上有隨機時間正在參觀…大廳加一個現在展廳有多少人」）
//  純函式。每天（台灣 05:00 換日）每位 NPC 的行程（shared/npc/trip.js：今天去哪幾處）再各抽「幾點到、待多久」：
//    整天都可能有人（05:00 到隔天 05:00，分鐘 0～1440，從 05:00 起算；翊文 11-14：「深夜也要有人」。館內股的營業時間另外是 05:00～23:30，跟這個無關），壹位 NPC 的幾站排成壹串不重疊（先後順序、中間空壹下都是亂數）；店待 shopStay（30～120）分鐘、展廳 hallStay（60～180）分鐘。
//    種子含伺服器祕密：玩家算不出誰幾點在哪。「現在誰在哪」只看時間算得出來，不用排程、不用存（npcPresence）。
//  錢和評價在「到了」的那壹刻才發生（惰性結算 casNpcLive：任何壹個碰到莊家文件的交易，把已經到時間、還沒結算的幾站結掉；house.npcLive.done 記哪些做過了，冪等）：
//    壹位 NPC 當天第壹站付壹張門票 ticket（不分紅給玩家：ticketBudgetPct% 博物館資金、其餘修繕基金）；
//    去的每家店花 perDay × shopPct%（餐車、牌桌 → 莊家；委託櫃台、地下收藏庫、手作坊 → 博物館資金）；
//    到展廳時留壹則評價（house.reviews，最多 20 則；壹位 NPC 壹天最多 reviewDay 則）。
//  都是已知世界的錢（casPoolWorldOut／casHouseWorldOut）；每位 NPC 壹天最多花 perDay × dayPct%（連門票），全館壹天最多 dayCap ×（1 ＋ extPct% × 景氣），
//    順序是「到的先後」；已知世界吃緊不花。record：house.npcLive（今天的進度）、house.npcs（最近壹個完整的壹天，日報寫）。
//  館內股的「昨天不同的人」還是用整天的行程（casInNpcFor），跟「現在誰在場」無關；所以畫面不顯示各家店現在幾個 NPC（會洩漏明天的跳空）。
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseWorldOut, casPoolWorldOut, casWorldLow } from "../casino/book.js";
import { mulberry32, secretRng, secretSeed } from "../core/logic_base.js";
import { casFxMul, casFxPolicy } from "../casino/gdp.js";
import { npcStoryLine, npcLikesNow } from "./core.js";
import { npcEarlyToday, npcNightSet, npcTakesTurn, npcTrips, npcUncounted } from "./trip.js";
import { CAS_MENU } from "../casino/text.js";
import { WU_HH, WU_WAL, wtLed, whCrowdMood, nwBal, nwBudgetMult, nwDayCap, nwFamilyTicket, nwPayday, nwUsePocket, nwVisitAmt, nwSeeded, nwArcWeek, nwSanDay, nwSpend, nwUnitOf, wuDebit, wuHave } from "../world/core.js";
import { nwSan } from "../world/base.js";

const nsN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
// 稅（決定 0111）：營業稅、娛樂稅都內含，進政府帳。kind "biz"｜"ent"
const nsTax = (amt, kind) => Math.floor(amt * NUM.casino.tax[kind + "Pct"] / 100);
// 金流圖（決定 0128）：NPC、散客花的錢是從哪個單位出的（家計、NPC 錢包、集團），只記帳（house.led.units，kind ＝ 來源代號），不動錢。npcBj 還有賭場 NPC 的注（casino/npc.js），沒有全記，所以不記
const nsLed = (house, src, from, to, n) => { if (n > 0 && src !== "npcBj") wtLed(house, src, from, to, n); };
const SHOP = { food: ["house", "npcFood"], bj: ["house", "npcBj"], job: ["budget", "npcJob"], cellar: ["budget", "npcCellar"], craft: ["budget", "npcCraft"] };
// 館外來客在餐車「點」菜單上的品項（11-15，翊文：「NPC 自己也可以買餐車裡面的東西嗎」）：照常識挑（啤酒、烤雞肉、壽司最常，分享餐、葡萄酒少），價錢照 CAS_MENU；
// 花的總額 ≤ 預算（所以還是夾在原本的上限裡）；不加心情、不進館友的點餐紀錄，只記賣出幾份。種子含祕密。回傳 { cost, items: { id: 份數 } }
const ORDER_W = { tea: 4, chicken: 4, sushi: 3, feast: 2, juice: 1 };
export function npcOrder(rnd, budget) {
  const menu = CAS_MENU.filter(m => ORDER_W[m.id]), items = {}; let left = Math.floor(budget) || 0, cost = 0;
  for (let i = 0; i < 12; i++) {
    const ok = menu.filter(m => m.price <= left); if (!ok.length) break;
    let r = rnd() * ok.reduce((a, m) => a + ORDER_W[m.id], 0), pick = ok[ok.length - 1]; for (const m of ok) { r -= ORDER_W[m.id]; if (r < 0) { pick = m; break; } }
    const q = Math.max(1, Math.min(Math.floor(left / pick.price), 1 + Math.floor(rnd() * 3)));
    items[pick.id] = (items[pick.id] || 0) + q; left -= q * pick.price; cost += q * pick.price;
  }
  return { cost, items };
}
export const NPC_DAY_MIN = 1440; // 05:00 到隔天 05:00（遊戲的壹天）
const DAY_MIN = NPC_DAY_MIN;
export const npcDayStartMs = day => Date.parse(day + "T05:00:00+08:00");

// 有名字的 NPC 第壹站幾點到的比重：pmFrom 起下午比較多。館內股的預期人數（stock/in.js）也用這一份
export const npcHourWeights = day => (day >= NUM.npc.pmFrom ? NUM.casino.npcSpend.npcWeightsPm : NUM.casino.npcSpend.npcWeights);
// 今天每位 NPC 的每壹站：[{ key, id, name, place, start, end }]（分鐘，從 05:00 起算）。只由「日期、祕密、名單、全館進度」決定
export function npcVisitsToday(day, secret, list, counters) {
  const trip = npcTrips(day, secret, list, counters), night = npcNightSet(day, secret, list), early = npcEarlyToday(day, list), out = [];
  for (const id of Object.keys(trip.visits)) {
    const n = list.find(x => x && x.id === id);
    if (!n || n.kind === "trace") continue;
    const rnd = mulberry32(secretSeed(`${secret}|${day}|${id}|when`, day)), places = trip.visits[id].map(p => ({ p, r: rnd() })).sort((a, b) => a.r - b.r).map(x => x.p);
    const SP = NUM.casino.npcSpend, stay = places.map(p => { const r = p === "hall" ? SP.hallStay : SP.shopStay; return Math.round((r[0] + Math.floor(rnd() * (r[1] - r[0] + 1))) * (n.stay && n.stay.mul > 0 ? n.stay.mul : 1)); }), gaps = places.map(() => Math.floor(rnd() * 31));
    const total = stay.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
    // 第壹站幾點到：照 npcHourWeights 每小時的比重（下午比較多、深夜少但有；翊文 11-14「深夜也要有人」），不是 24 小時平均撒（那樣白天會變少）
    const W = npcHourWeights(day); let h = 0, wr = rnd() * W.reduce((a, b) => a + b, 0); for (; h < W.length - 1; h++) { wr -= W[h]; if (wr < 0) break; }
    let cur = total < DAY_MIN ? Math.min(DAY_MIN - total, h * 60 + Math.floor(rnd() * 60)) : 0;
    if (n.stay && n.stay.daily === true) { // 天天來的常客：幾點到寫在旅客檔的 stay.from（鐘點，沒寫＝9～12）；stay.early ＝ 大約幾天有一天改早一點來（12-31 起，from 在 18 點以後的不用這個，改成每天輪壹位）
      const S = n.stay, luck = !!S.early && rnd() * S.early.oneIn < 1, turns = day >= NUM.npc.pmFrom && npcTakesTurn(n); // turns：晚上才到的常客改成每天輪壹位下午來，不再各抽各的
      const f = turns ? (n.id === early ? NUM.npc.earlyHours : S.from) : luck ? S.early.from : S.from || [9, 12];
      cur = Math.max(0, Math.min(DAY_MIN - total, (f[0] - 5) * 60 + Math.floor(rnd() * ((f[1] - f[0]) * 60 + 1)))); // 遊戲日 05:00 起算
    }
    if (night.has(n.id)) { // 晚上的賭場：晚班時段裡到、結束前離開，散開不擠同壹刻
      const [a, b] = NUM.npc.nightHours.map(h => (h - 5) * 60), [lo, hi] = NUM.npc.nightStay, len = lo + Math.floor(rnd() * (hi - lo + 1)), at = a + Math.floor(rnd() * (b - a - len + 1));
      out.push({ key: id + "|bj", id, name: n.name, place: "bj", start: at, end: at + len }); continue;
    }
    const from = out.length;
    places.forEach((p, i) => { cur += gaps[i]; out.push({ key: id + "|" + p, id, name: n.name, place: p, start: cur, end: Math.min(DAY_MIN, cur + stay[i]) }); cur += stay[i]; });
    // stay.until（"23:50"，翊文 12-25「希望他們通常都可以待到 11:50」）：到了以後一路都在館裡（兩站中間不離開），最後一站至少待到這個時間。只改幾點離開，到的時間、花的錢不變
    if (n.stay && n.stay.until) { const [uh, um] = n.stay.until.split(":").map(Number), mine = out.slice(from); mine.forEach((v, i) => { v.end = i < mine.length - 1 ? mine[i + 1].start : Math.max(v.end, Math.min(DAY_MIN, (uh - 5) * 60 + um)); }); }
  }
  return out.sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1));
}
// 不具名的散客（翊文 11-14）：「三位學生」「壹對情侶」「帶小孩的家庭」「旅行團」…，每天的組數、類型、幾點到、待多久都由種子決定；只在展廳。
export const CROWD_KINDS = [{ label: "三位學生", n: [3, 3] }, { label: "壹對情侶", n: [2, 2] }, { label: "帶小孩的家庭", n: [3, 4] }, { label: "旅行團", n: [8, 15] }, { label: "兩位朋友", n: [2, 2] }, { label: "獨自看展的人", n: [1, 1] }, { label: "退休的長輩們", n: [4, 6] }];
// 散客類型的權重（決定 0092 第 3 件）：mood ＝昨天的展廳氣氛（沒有 ＝ 平常，每種 1）。回傳 CROWD_KINDS 同樣長度的陣列
export function crowdKindWeights(mood) {
  const C = NUM.casino.worldDoc.crowd, m = Number.isFinite(+mood) && mood !== null ? +mood : null, t = m === null ? null : m >= C.high ? C.mult.high : m <= C.low ? C.mult.low : null;
  return CROWD_KINDS.map(k => (t && t[k.label] > 0 ? t[k.label] : 1));
}
// 散客的時刻表：這天起用一塊塊抽的亂數；之前的日子照舊（已經排好、看得到的名單不變）
export const CROWD_RNG_FROM = "2026-12-29";
export function crowdVisitsToday(day, secret, mood = null) {
  const C = NUM.casino.npcSpend.crowd, out = [];
  if (!C || !(C.groupsDay > 0)) return out;
  const KW = crowdKindWeights(mood), KT = KW.reduce((a, b) => a + b, 0), wd = new Date(day + "T00:00:00Z").getUTCDay(), rnd = day >= CROWD_RNG_FROM ? secretRng(`${secret}|${day}|crowd`) : mulberry32(secretSeed(`${secret}|${day}|crowd`, day));
  const MK = NUM.casino.worldDoc.market, mf = MK && MK.on && Number.isFinite(+mood) && mood !== null ? Math.max(0.6, Math.min(1.4, 1 + MK.moodK / 100 * (+mood - 50) / 50)) : 1; // 決定 0121：展廳氣氛好、散客組數多（±moodK%）
  const g = Math.max(0, Math.round(C.groupsDay * (wd === 0 || wd === 6 ? C.weekendMult : 1) * (0.8 + 0.4 * rnd()) * mf)), W = C.weights, tot = W.reduce((a, b) => a + b, 0);
  for (let i = 0; i < g; i++) {
    let r = rnd() * tot, h = 0; for (; h < W.length - 1; h++) { r -= W[h]; if (r < 0) break; }
    const ku = rnd(); let kc = 0, ki = 0; for (; ki < CROWD_KINDS.length - 1; ki++) { kc += KW[ki] / KT; if (ku < kc) break; } // 同壹個亂數、換成加權的抽法（權重全是 1 時跟以前壹樣）
    const k = CROWD_KINDS[ki], n = k.n[0] + Math.floor(rnd() * (k.n[1] - k.n[0] + 1)), stay = C.stay[0] + Math.floor(rnd() * (C.stay[1] - C.stay[0] + 1));
    const start = Math.max(0, Math.min(DAY_MIN - stay, h * 60 + Math.floor(rnd() * 60)));
    out.push({ key: "crowd|" + i, label: k.label, n, start, end: start + stay });
  }
  return out.sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1));
}
// 展廳到訪時刻表（給瀏覽器照表播放、伺服器驗證領分紅）：[{ key, kind: "npc"|"crowd", at 到的毫秒, until 走的毫秒, npc?, who（有名字的）｜label（散客）, n 幾位 }]，
// 只給 at 在 [fromMs, toMs] 之間的。有名字的 NPC 壹位 n＝1；散客壹組 n＝組員人數（照人數算：旅行團 12 位＝12 次到訪）
export function hallFeed(day, secret, list, counters, fromMs, toMs, mood = null) {
  const base = npcDayStartMs(day), out = [];
  for (const v of npcVisitsToday(day, secret, list, counters)) if (v.place === "hall") out.push({ key: v.key, kind: "npc", at: base + v.start * 60000, until: base + v.end * 60000, npc: v.id, who: v.name, n: 1 });
  for (const g of crowdVisitsToday(day, secret, mood)) out.push({ key: g.key, kind: "crowd", at: base + g.start * 60000, until: base + g.end * 60000, label: g.label, n: g.n });
  return out.filter(e => e.at >= fromMs && e.at <= toMs).sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
}
// 分紅池（house.hallPot { day, keys: { key: { n, left } } }）：到訪的那壹刻開，領分紅的人從裡面拿（shared/casino/ticket.js）
function hallPotOpen(house, day, key, n, amt) {
  if (!house.hallPot || typeof house.hallPot !== "object" || house.hallPot.day !== day) house.hallPot = { day, keys: {} };
  if (amt > 0 && !house.hallPot.keys[key]) house.hallPot.keys[key] = { n, left: amt };
}
// 逛店的散客（翊文 11-14）：每家店各自抽，跟展廳那幾組分開（不顯示在展廳）。每家店每天 Poisson(perStore ÷ 這家店平均壹組幾位) 組；壹組的類型照這家店的個性（CROWD_PREF）
const CROWD_PREF = { food: [4, 4, 5, 5, 4, 1, 3], craft: [3, 2, 3, 0, 2, 2, 0], bj: [1, 0, 0, 3, 3, 0, 0], job: [1, 0, 0, 0, 0, 3, 2], cellar: [0, 2, 0, 2, 0, 3, 4] }; // 順序同 CROWD_KINDS：三位學生、壹對情侶、帶小孩的家庭、旅行團、兩位朋友、獨自、退休長輩
function crowdPois(r, lam) { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L && k < 60); return k - 1; }
export function crowdShopToday(day, secret) {
  const C = NUM.casino.npcSpend.crowd, S = C && C.shop, out = [];
  if (!S || !(S.perStore > 0)) return out;
  for (const store of Object.keys(CROWD_PREF)) {
    const W = CROWD_PREF[store], tot = W.reduce((a, b) => a + b, 0), avg = W.reduce((a, w, i) => a + w * (CROWD_KINDS[i].n[0] + CROWD_KINDS[i].n[1]) / 2, 0) / tot;
    const rnd = day >= CROWD_RNG_FROM ? secretRng(`${secret}|${day}|${store}|cshop`) : mulberry32(secretSeed(`${secret}|${day}|${store}|cshop`, day)), g = crowdPois(rnd, S.perStore / avg);
    for (let i = 0; i < g; i++) {
      let r = rnd() * tot, k = 0; for (; k < W.length - 1; k++) { r -= W[k]; if (r < 0) break; }
      const kd = CROWD_KINDS[k], n = kd.n[0] + Math.floor(rnd() * (kd.n[1] - kd.n[0] + 1)), stay = S.stay[0] + Math.floor(rnd() * (S.stay[1] - S.stay[0] + 1));
      let h = 0, rr = rnd() * C.weights.reduce((a, b) => a + b, 0); for (; h < C.weights.length - 1; h++) { rr -= C.weights[h]; if (rr < 0) break; }
      const start = Math.max(0, Math.min(DAY_MIN - stay, h * 60 + Math.floor(rnd() * 60)));
      out.push({ key: `cshop|${store}|${i}`, store, label: kd.label, n, start, end: start + stay });
    }
  }
  return out.sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1));
}
// 房間 id（大廳的 LOBBY2_ROOMS，web/src/rooms/ui_lobby.js）：NPC 行程的 place 對到哪個房間（決定 0094）；餐車、牌桌都在賭場
export const NPC_ROOM = { hall: "hall", food: "casino", bj: "casino", job: "commission", cellar: "cellar", craft: "workshop", bank: "bank", auction: "gallery" };
// 這壹天逛店的散客在各家店各有幾位（館內股「昨天不同的人」用，整天的總數；現在在場幾位不給）
export function crowdShopCounts(day, secret) { const o = { food: 0, bj: 0, job: 0, cellar: 0, craft: 0 }; for (const g of crowdShopToday(day, secret)) o[g.store] += g.n; return o; }
// 看展的散客順路逛別間（決定 0095）：每組有 wander.p 的機率在待展廳的中間壹段去別的房間逛，種子含祕密、同壹時刻大家看到壹樣。只影響「現在各房間幾位」（now.rooms），不花錢、不算館內股、不動門票和分紅
export function crowdWander(day, secret, g) {
  const C = NUM.casino.npcSpend.crowd, Wd = C && C.wander; if (!Wd || !(Wd.p > 0)) return null;
  const rnd = mulberry32(secretSeed(`${secret}|${day}|${g.key}|wander`, day)); if (rnd() >= Wd.p) return null;
  const stay = g.end - g.start, a = g.start + Math.floor(stay * (Wd.from[0] + rnd() * (Wd.from[1] - Wd.from[0]))), b = Math.min(g.end, a + Math.max(1, Math.floor(stay * (Wd.len[0] + rnd() * (Wd.len[1] - Wd.len[0]))))), ids = Object.keys(Wd.rooms), tot = ids.reduce((s, k) => s + Wd.rooms[k], 0);
  let r = rnd() * tot, room = ids[ids.length - 1]; for (const k of ids) { r -= Wd.rooms[k]; if (r < 0) { room = k; break; } }
  return { room, a, b };
}
// 現在（nowMs）誰在哪。只給「展廳」的人數和名字（各家店現在有幾個 NPC 不給：那就是今天的人數，會洩漏明天的跳空）。day 是遊戲日
// away：現在被館友邀去賭場的 NPC id（Set，shared/casino/npc.js 的 npcCasAway）：他們不算在展廳、也不算在館裡別的地方，另外列在 casino
export function npcPresence(day, nowMs, secret, list, counters, away, mood = null) {
  const aw = away && typeof away.has === "function" ? away : new Set(), m = (nowMs - npcDayStartMs(day)) / 60000, v0 = npcVisitsToday(day, secret, list, counters).filter(x => x.start <= m && m < x.end), v = v0.filter(x => !aw.has(x.id));
  const hall = v.filter(x => x.place === "hall");
  const cg0 = crowdVisitsToday(day, secret, mood).filter(x => x.start <= m && m < x.end), wd = new Map(cg0.map(x => [x.key, crowdWander(day, secret, x)])), away2 = x => { const w = wd.get(x.key); return w && w.a <= m && m < w.b ? w : null; };
  const cg = cg0.filter(x => !away2(x)), cn = cg.reduce((a, x) => a + x.n, 0); // 順路去別間逛的不算在展廳
  const cas = Array.from(aw).map(id => { const n = list.find(x => x && x.id === id); return n ? n.name : ""; }).filter(Boolean);
  // 各房間現在有幾位（決定 0094：翊文選「全部照實際人數」；館內股的跳空另外跟著人數即時反映，見 casInRampMake）
  const shops = { food: 0, bj: 0, job: 0, cellar: 0, craft: 0 }, rooms = {}, put = (room, kind, n) => { if (n <= 0) return; const r = rooms[room] || (rooms[room] = { n: 0, npc: 0, crowd: 0, ids: [], names: [], groups: [] }); r.n += n; r[kind] += n; return r; }; // ids／names：現在在這間的有名字的旅客（同順序）；groups：這間現在的散客組（順路逛來的 wander: true）；點旅客卡用 ids（決定 0098）
  for (const x of v) { const room = NPC_ROOM[x.place]; if (!room) continue; const rr0 = put(room, "npc", 1); rr0.ids.push(x.id); rr0.names.push(x.name); if (x.place in shops) shops[x.place]++; }
  { const rh = put("hall", "crowd", cn); if (rh) for (const x of cg) rh.groups.push({ label: x.label, n: x.n }); }
  for (const x of cg0) { const w = away2(x); if (!w) continue; put(w.room, "crowd", x.n); rooms[w.room].groups.push({ label: x.label, n: x.n, wander: true }); rooms[w.room].wander = (rooms[w.room].wander || 0) + x.n; }
  for (const g of crowdShopToday(day, secret)) if (g.start <= m && m < g.end) { const rs = put(NPC_ROOM[g.store], "crowd", g.n); if (rs) rs.groups.push({ label: g.label, n: g.n }); shops[g.store] += g.n; }
  return { hall: hall.length, names: hall.map(x => x.name), ids: hall.map(x => x.id), around: new Set(v.map(x => x.id)).size, crowd: { n: cn, groups: cg.map(x => ({ label: x.label, n: x.n })) }, diner: v.filter(x => x.place === "food").map(x => x.id), /* 現在在餐車的旅客（餐車裡他說一句） */ casino: { n: cas.length, names: cas, ids: Array.from(aw) }, rooms, shops };
}
// 各店「到店的人」（人數，不是在場）：館內股盤中價格跟著它走（casInRampMake）。{ store: [{ at 從 05:00 起第幾分鐘, n }] }，照時間排；NPC 每站 1 位、逛店的散客壹組 n 位
export function npcShopArrive(day, secret, list, counters) {
  const out = { food: [], bj: [], job: [], cellar: [], craft: [] };
  const out2 = npcUncounted(list); // 常客、照次數來的、晚班不算進逛店人數（館內股用的就是這個）
  for (const v of npcVisitsToday(day, secret, list, counters)) if (out[v.place] && !out2.has(v.id)) out[v.place].push({ at: v.start, n: 1 });
  for (const g of crowdShopToday(day, secret)) if (out[g.store]) out[g.store].push({ at: g.start, n: g.n });
  for (const k of Object.keys(out)) out[k].sort((x, y) => x.at - y.at);
  return out;
}

function npcLiveFix(house, day) {
  const L = house.npcLive;
  if (!L || typeof L !== "object" || L.day !== day) house.npcLive = { day, done: {}, by: {}, ticket: 0, shop: 0, people: 0, byNpc: {}, sources: {}, menu: {}, orders: [], shopBy: {}, byUnit: {} };
  const x = house.npcLive; if (!x.done || typeof x.done !== "object") x.done = {}; if (!x.byNpc || typeof x.byNpc !== "object") x.byNpc = {}; if (!x.by || typeof x.by !== "object") x.by = {};
  if (!x.menu || typeof x.menu !== "object") x.menu = {}; if (!x.byUnit || typeof x.byUnit !== "object") x.byUnit = {}; if (!Array.isArray(x.orders)) x.orders = []; if (!x.shopBy || typeof x.shopBy !== "object") x.shopBy = {};
  return x;
}
// 完整歷史（11-14，翊文：「圖書館留個位置放所有他們的歷史留言」）：npcReviews/{日期} 每天壹份 { day, items: [...] }，照時間排，以 id 去重（冪等）。
// 取走這次新寫的評價（伺服器把它們合進 npcReviews；取走之後不會存進莊家文件）
export function casNpcTakeReviews(house) { const a = Array.isArray(house.reviewsOut) ? house.reviewsOut : []; delete house.reviewsOut; return a; }
const rvItem = r => ({ id: String(r.id || r.npc + "|" + r.at).slice(0, 80), at: nsN(r.at), day: String(r.day || ""), npc: String(r.npc || "").slice(0, 40), who: String(r.who || "").slice(0, 20), text: String(r.text || "").slice(0, 80), stars: Math.max(1, Math.min(5, nsN(r.stars) || 3)) });
// 把新的評價合進這壹天的文件內容（old 可以是 null）。回傳 { day, items }（items 照 at 排、id 不重複）
export function casReviewsMerge(old, add, day) {
  const seen = new Set(), items = [];
  for (const r of [].concat(old && Array.isArray(old.items) ? old.items : [], Array.isArray(add) ? add : [])) { if (!r || typeof r !== "object") continue; const x = rvItem(r); if (!x.who || !x.text || seen.has(x.id)) continue; seen.add(x.id); items.push(x); }
  items.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  return { day, items };
}
// 給「旅客留言簿」：從壹天的 items 挑（who 可以是名字或 id）、新的在前、最多 limit 則（預設 50，最多 50）。回傳 { items, total }
export function casReviewsPick(items, who, limit) {
  const list = (Array.isArray(items) ? items : []).filter(r => !who || r.who === who || r.npc === who).slice().sort((a, b) => b.at - a.at), lim = Math.max(1, Math.min(50, nsN(limit) || 50));
  return { items: list.slice(0, lim).map(r => ({ id: r.id, who: r.who, npc: r.npc, text: r.text, stars: r.stars, at: r.at, day: r.day })), total: list.length };
}
export function casReviewsFix(house) {
  if (!Array.isArray(house.reviews)) house.reviews = [];
  house.reviews = house.reviews.filter(r => r && typeof r === "object" && typeof r.who === "string" && typeof r.text === "string").slice(-20).map(r => ({ id: String(r.id || "").slice(0, 80), day: String(r.day || ""), at: nsN(r.at), npc: String(r.npc || ""), who: r.who.slice(0, 20), text: r.text.slice(0, 80), stars: Math.max(1, Math.min(5, nsN(r.stars) || 3)) }));
  return house.reviews;
}

// 把 day 這壹天「已經到的」幾站結掉（nowMs 到的）。nowMs ＝ Infinity ＝ 整天都結，並把這壹天收進 house.npcs。冪等。回傳 house.npcLive
export function casNpcLive(house, day, nowMs, secret, list, counters) {
  const C = NUM.casino.npcSpend, W = NUM.casino.world;
  if (!C || !C.on) return null;
  if (!Array.isArray(list)) list = [];
  const old = house.npcLive;
  if (old && typeof old === "object" && old.day && old.day !== day) { // 另壹天的：把它的剩下的結完收起來（過了很多天沒人來：只收最後壹個，中間的日子 casInRoll 壹天壹天補）
    if (old.day < day) casNpcLive(house, old.day, Infinity, secret, list, counters);
    house.npcLive = null;
  }
  nwPayday(house, day, list); // 存款和週薪（決定 0240）：第一次給存款、每週第一次發薪；週一換工作
  const L = npcLiveFix(house, day), m = nowMs === Infinity ? Infinity : (nowMs - npcDayStartMs(day)) / 60000;
  const low = casWorldLow(house, W), reviews = casReviewsFix(house), tmul = casFxMul(house) * casFxPolicy(house, day, "ticket"); // 門票價隨景氣（±10%）和政策（振興觀光多壹成）
  let room = Math.floor(C.dayCap * Math.max(0, 1 + C.extPct / 100 * (+(house.econ && house.econ.b) || 0))) - nsN(L.ticket) - nsN(L.shop);
  // 散客：到了就付壹張門票（每位 crowd.ticket，已知世界付），不留評價、不花錢、不算館內股人數
  const CR = NUM.casino.npcSpend.crowd;
  if (!L.crowd || typeof L.crowd !== "object") L.crowd = { ticket: 0, people: 0, groups: 0 };
  if (CR && !low) for (const gv of crowdVisitsToday(day, secret, whCrowdMood(house, day))) {
    if (gv.start > m || L.done[gv.key]) continue;
    L.done[gv.key] = 1;
    // 人次照算（故事線的全館累計、日報的人數）；門票到了全館上限就不再收（11-14：散客壹天上千位，上限會碰到）
    if (!house.npcc || typeof house.npcc !== "object") house.npcc = { comm: 0, hall: 0 };
    house.npcc.hall = nsN(house.npcc.hall) + gv.n; L.crowd.people += gv.n; L.crowd.groups++;
    const amt = Math.min(Math.floor(gv.n * CR.ticket * tmul), Math.max(0, CR.dayCap - nsN(L.crowd.ticket))); if (amt <= 0 || wuHave(house, WU_HH) < amt) continue; // 散客的錢從家計出（W4）；家計不夠就不收
    const tax = nsTax(amt, "ent"), net = amt - tax; // 娛樂稅（決定 0111）：內含，政府先拿，剩下的才照比例分博物館資金、修繕基金
    const b = Math.floor(net * C.ticketBudgetPct / 100), gb = casPoolWorldOut(house, "budget", "npcCrowdBudget", b), gm = casPoolWorldOut(house, "museum", "npcCrowdMuseum", net - b), got = gb + gm, tg = casPoolWorldOut(house, "gov", "entTax", tax); nsLed(house, "npcCrowdBudget", WU_HH, "budget", gb); nsLed(house, "npcCrowdMuseum", WU_HH, "museum", gm); nsLed(house, "entTax", WU_HH, "gov", tg);
    hallPotOpen(house, day, gv.key, gv.n, Math.floor(got * NUM.casino.ticket.ownerPct / 100));
    wuDebit(house, WU_HH, got + tg); L.byUnit[WU_HH] = nsN(L.byUnit[WU_HH]) + got + tg; L.sources.entTax = nsN(L.sources.entTax) + tg;
    L.crowd.ticket += got + tg; L.sources.npcCrowdBudget = nsN(L.sources.npcCrowdBudget) + Math.min(got, b); L.sources.npcCrowdMuseum = nsN(L.sources.npcCrowdMuseum) + Math.max(0, got - b);
  }
  // 逛店的散客：到了就花 shop.spend × 人數（已知世界付；餐車牌桌進莊家、其餘進博物館資金），全館壹天 shop.dayCap
  const CS = CR && CR.shop;
  if (CS && !low) for (const sv of crowdShopToday(day, secret)) {
    if (sv.start > m || L.done[sv.key]) continue;
    L.done[sv.key] = 1;
    let amt = Math.min(sv.n * CS.spend, Math.max(0, CS.dayCap - nsN(L.crowd.shop))); if (amt <= 0 || !SHOP[sv.store] || wuHave(house, WU_HH) < amt) continue;
    let ord = null; if (sv.store === "food") { ord = npcOrder(mulberry32(secretSeed(`${secret}|${day}|${sv.key}|order`, day)), amt); amt = ord.cost; if (amt <= 0) continue; } // 餐車：照菜單點，花的是點的那些
    const tax = sv.store === "bj" ? 0 : nsTax(amt, "biz"), net = amt - tax; // 營業稅（決定 0111）：內含，牌桌（賭博）不課
    const got0 = SHOP[sv.store][0] === "house" ? casHouseWorldOut(house, SHOP[sv.store][1], net, W) : casPoolWorldOut(house, SHOP[sv.store][0], SHOP[sv.store][1], net), tg = tax > 0 ? casPoolWorldOut(house, "gov", "bizTax", tax) : 0, got = got0 + tg;
    nsLed(house, SHOP[sv.store][1], WU_HH, SHOP[sv.store][0], got0); nsLed(house, "bizTax", WU_HH, "gov", tg);
    L.sources.bizTax = nsN(L.sources.bizTax) + tg;
    if (ord && got >= amt) for (const k of Object.keys(ord.items)) { const o = L.menu[k] || (L.menu[k] = { npc: 0, crowd: 0 }); o.crowd += ord.items[k]; }
    const sb = L.shopBy[sv.store] || (L.shopBy[sv.store] = { npc: 0, crowd: 0 }); sb.crowd += got;
    wuDebit(house, WU_HH, got); L.byUnit[WU_HH] = nsN(L.byUnit[WU_HH]) + got;
    L.crowd.shop = nsN(L.crowd.shop) + got; L.sources[SHOP[sv.store][1]] = nsN(L.sources[SHOP[sv.store][1]]) + got0;
  }
  for (const v of npcVisitsToday(day, secret, list, counters)) {
    if (v.start > m || L.done[v.key]) continue;
    L.done[v.key] = 1;
    const n = list.find(x => x && x.id === v.id);
    if (!n || !n.budget || !(n.budget.perDay > 0)) continue;
    const first = L.byNpc[v.id] == null, uid = nwUnitOf(house, n), perDay = Math.floor(n.budget.perDay * nwBudgetMult(house, n, uid)); // W5：所屬集團的狀態決定預算倍率（減薪、緊縮、裁員）；理智低時再 ×0.9（決定 0090）
    if (v.place === "cellar" && nwSan(house, v.id) < NUM.casino.worldDoc.san.lowRoute) continue; // 理智太低：不去地下收藏庫（那一站不花錢、不算人次） // 有名字的旅客：花的錢從所屬集團出（W4，決定 0086）；沒有單位的算家計
    const wal = nwSeeded(house, n.id); // 拿過存款的：從存款出；還沒有（舊資料、關掉）：照 W4 從集團出
    let mine = Math.min(room, (wal ? nwDayCap(n) : Math.floor(perDay * C.dayPct / 100)) - nsN(L.byNpc[v.id])), paid = 0;
    const pay = (src, pool, amt, kind) => { // kind："ent"（娛樂稅）｜"biz"（營業稅）｜沒寫＝不課：稅內含，NPC 付的錢不變，政府先拿、收的人少收
      amt = Math.min(amt, mine);
      const fam = wal && kind === "ent" && nwFamilyTicket(house, n.id), own = wal && !fam, from = fam ? WU_HH : uid; // 這週領不夠的，門票家裡付
      if (amt <= 0 || low || (own ? nwBal(house, n.id) < amt : wuHave(house, from) < amt)) return 0; // 存款（或付錢那邊）不夠就當天不花
      const tax = kind ? nsTax(amt, kind) : 0, net = amt - tax;
      const got0 = pool === "house" ? casHouseWorldOut(house, src, net, W) : casPoolWorldOut(house, pool, src, net), tg = tax > 0 ? casPoolWorldOut(house, "gov", kind === "ent" ? "entTax" : "bizTax", tax) : 0, got = got0 + tg;
      if (got > 0) { if (own) { nwSpend(house, n.id, got); nwUsePocket(house, n.id, got); } else wuDebit(house, from, got); L.byUnit[from] = nsN(L.byUnit[from]) + got; const pyr = own ? WU_WAL : from; nsLed(house, src, pyr, pool, got0); nsLed(house, kind === "ent" ? "entTax" : "bizTax", pyr, "gov", tg); }
      mine -= got; paid += got; L.sources[src] = nsN(L.sources[src]) + got0; if (tg > 0) L.sources[kind === "ent" ? "entTax" : "bizTax"] = nsN(L.sources[kind === "ent" ? "entTax" : "bizTax"]) + tg; return got;
    };
    if (first) { const tk = npcTicket(house, day), b = Math.floor(tk * C.ticketBudgetPct / 100); L.ticket += pay("npcTicketBudget", "budget", b, "ent") + pay("npcTicketMuseum", "museum", tk - b, "ent"); }
    if (SHOP[v.place]) {
      // 有錢包：門票先付，剩下的零用才在店裡花，一次最多手上的 visitPct%
      let amt = wal ? nwVisitAmt(house, n) : Math.floor(perDay * C.shopPct / 100), ord = null;
      if (v.place === "food") { ord = npcOrder(mulberry32(secretSeed(`${secret}|${day}|${v.key}|order`, day)), Math.min(amt, mine)); amt = ord.cost; }
      const got = amt > 0 ? pay(SHOP[v.place][1], SHOP[v.place][0], amt, v.place === "bj" ? null : "biz") : 0; L.shop += got;
      if (got > 0) { const sb = L.shopBy[v.place] || (L.shopBy[v.place] = { npc: 0, crowd: 0 }); sb.npc += got; }
      if (ord && got >= amt && amt > 0) { for (const k of Object.keys(ord.items)) { const o = L.menu[k] || (L.menu[k] = { npc: 0, crowd: 0 }); o.npc += ord.items[k]; } if (L.orders.length < 10) { const k0 = Object.keys(ord.items)[0]; L.orders.push({ who: n.name, item: k0, n: ord.items[k0] }); } }
    }
    room -= paid; L.byNpc[v.id] = nsN(L.byNpc[v.id]) + paid; if (first) L.people++;
    if (v.place === "hall") { // 到展廳：全館累計參觀人次（故事線）、開這壹位的分紅池（那壹天他付過票才有）
      if (!house.npcc || typeof house.npcc !== "object") house.npcc = { comm: 0, hall: 0 };
      house.npcc.hall = nsN(house.npcc.hall) + 1; L.hallN = nsN(L.hallN) + 1; // hallN：今天有名字的旅客到展廳幾位（財報「展廳參觀者」，11-17）
      hallPotOpen(house, day, v.key, 1, nsN(L.byNpc[v.id]) > 0 ? Math.floor(Math.floor(C.ticket * tmul) * (100 - NUM.casino.tax.entPct) / 100 * NUM.casino.ticket.ownerPct / 100) : 0);
    }
    if (v.place === "hall" && C.reviewDay > 0 && reviews.filter(r => r.npc === v.id && r.day === day).length < C.reviewDay) { // 到展廳：留壹則評價（故事線現在這壹段的字；還沒有就說他是誰）
      const rr = mulberry32(secretSeed(`${secret}|${day}|${v.id}|${v.key}|review`, day)), line = npcStoryLine(v.id, day, counters, list);
      if (line) reviews.push({ id: v.id + "|" + (npcDayStartMs(day) + v.start * 60000), day, at: npcDayStartMs(day) + v.start * 60000, npc: v.id, who: n.name, text: line.text.slice(0, 80), stars: Math.max(1, Math.min(5, 3 + (npcLikesNow(n, day, counters).includes("hall") ? 1 : 0) + (rr() < 0.4 ? 1 : 0)) - (nwSan(house, v.id) < NUM.casino.worldDoc.san.lowStars ? 1 : 0)) });
      house.reviews = reviews.slice(-C.reviewKeep);
      if (!Array.isArray(house.reviewsOut)) house.reviewsOut = []; // 這次新寫的（伺服器寫進完整歷史 npcReviews/{日期} 後取走；不存在莊家文件裡）
      house.reviewsOut.push(house.reviews[house.reviews.length - 1]);
    }
  }
  if (nowMs === Infinity) nwSanDay(house, day, npcVisitsToday(day, secret, list, counters), list.filter(x => x && x.kind !== "trace" && x.budget && x.budget.perDay > 0)); // 收盤：NPC 的理智照那天的行程更新（決定 0090）
  if (nowMs === Infinity) nwArcWeek(house, day, list.filter(x => x && x.kind !== "trace")); // 每段第 1 週的週一早上：旅客理智的分級結算（決定 0097）
  if (nowMs === Infinity) house.npcs = { day, hallN: nsN(L.hallN), ticket: nsN(L.ticket), shop: nsN(L.shop), total: nsN(L.ticket) + nsN(L.shop), people: nsN(L.people), crowd: { ticket: nsN(L.crowd.ticket), people: nsN(L.crowd.people), groups: nsN(L.crowd.groups), shop: nsN(L.crowd.shop) }, by: Object.assign({}, L.sources), shopBy: JSON.parse(JSON.stringify(L.shopBy || {})), byUnit: Object.assign({}, L.byUnit || {}), menu: JSON.parse(JSON.stringify(L.menu || {})), orders: (L.orders || []).slice(0, 10) };
  return L;
}

// 今天一張門票多少（旅客卡也用）
export const npcTicket = (house, day) => Math.floor(NUM.casino.npcSpend.ticket * casFxMul(house) * casFxPolicy(house, day, "ticket"));
// 舊名字（換日時算「這壹天」整天的）：整天結完、收進 house.npcs，回傳 house.npcs。同壹天再叫只回同壹份
export function casNpcSpend(house, d, secret, list, counters) {
  const C = NUM.casino.npcSpend;
  if (!C || !C.on) return null;
  if (house.npcs && house.npcs.day === d) return house.npcs;
  casNpcLive(house, d, Infinity, secret, list, counters);
  return house.npcs && house.npcs.day === d ? house.npcs : null;
}

// 今天到目前館外來客花了多少（銀行財報「今天到目前」，決定 0098）。L ＝ house.npcLive（已經結到現在）；不是今天的（舊的、沒有）回 null。
// 只給合計：門票（旅客、散客）、店裡消費「不分店」的合計、人數。**不給每家店的花費**：它是隔天館內股跳空的壹部分（H.rev 的 x），分店給了會洩漏（sim_peek_stock 實測，決定 0098）；各店人數本來就公開（房間人數）。
export function casNpcToday(L, day) {
  if (!L || typeof L !== "object" || L.day !== day) return null;
  const C = L.crowd && typeof L.crowd === "object" ? L.crowd : {}, tk = { hall: nsN(L.ticket), crowd: nsN(C.ticket) }, shop = nsN(L.shop) + nsN(C.shop);
  return { day, ticket: tk, shop, total: tk.hall + tk.crowd + shop, people: { npc: nsN(L.people), crowd: nsN(C.people) } };
}
// 昨天館外來客的花費，給銀行財報（h.econ.ext，美術統籌排版）。N ＝ house.npcs（或日報快照裡的 snap.house.npcs）
// 回傳 { day, ticket: { hall 有名字的旅客, crowd 散客 }, shop: { food, bj, craft, cellar, job 每家店的合計 }, shopCrowd: { 同上，散客的那份 }, total, people: { npc, crowd },
//   menu: [{ id, name, npc, crowd }]（餐車賣出幾份）, orders: [{ who, item, name, n }]（有名字的旅客點了什麼，最多 5 筆） }
export function casNpcExt(N) {
  if (!N || typeof N !== "object") return null;
  const C = N.crowd || {}, SB = N.shopBy || {}, shop = {}, shopCrowd = {}, menu = [], nm = id => (CAS_MENU.find(m => m.id === id) || {}).name || id;
  for (const k of ["food", "bj", "craft", "cellar", "job"]) { const b = SB[k] || {}; shop[k] = nsN(b.npc) + nsN(b.crowd); shopCrowd[k] = nsN(b.crowd); }
  for (const m of CAS_MENU) { const o = (N.menu || {})[m.id]; if (o && (nsN(o.npc) + nsN(o.crowd)) > 0) menu.push({ id: m.id, name: m.name, npc: nsN(o.npc), crowd: nsN(o.crowd) }); }
  const ticket = { hall: nsN(N.ticket), crowd: nsN(C.ticket) }, sum = Object.keys(shop).reduce((a, k) => a + shop[k], 0);
  return { day: N.day || null, ticket, shop, shopCrowd, total: ticket.hall + ticket.crowd + sum, people: { npc: nsN(N.people), crowd: nsN(C.people) }, menu, orders: (Array.isArray(N.orders) ? N.orders : []).slice(0, 5).map(o => ({ who: String(o.who || "").slice(0, 20), item: o.item, name: nm(o.item), n: nsN(o.n) })) };
}
