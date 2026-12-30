// ================================================================
//  有名字的旅客用自己的存款買館內股（決定 0249）。純函式；伺服器在 functions/casino/core.js 每次有人進來時叫。
//  狀態放 house.npcStock = { day, done: { 旅客: 1 }, p: { 旅客: { own: { 店: [股數, 平均成本] }, pl 已賺賠 } }, did: { 旅客: [[店, 1 買／-1 賣, 賣的賺賠 1／0／-1, 1＝只賣掉壹部分]] } 今天的 }。
//  推價跟館友市價單同壹套（shared/stock/in.js 的 inImpactQuote）：旅客買會推高、賣會壓低，也受漲跌停限制。
//  錢全是「搬」：買＝存款 → 莊家；賣＝莊家 → 存款。只有存款記在帳上的旅客（nwSeeded）會買。
//  壹位旅客壹天只看壹次，看的那壹刻照祕密排定；那時沒有人進來，就等同壹天下壹次有人進來時照當時的價補做（當天沒人再來就不做了）。
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseWorldIn, casHouseWorldOut } from "../casino/book.js";
import { npcCasStyle } from "../casino/npc.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { IN_STOCKS } from "./in_text.js";
import { nwBal, nwEarn, nwPlayKeep, nwSeeded, nwStake } from "../world/core.js";
import { IN_IDS, casInAdvance, casInHouseFix, casInIdx, casInMktOn, inImpactApply, inImpactQuote } from "./in.js";

const nhBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const nhN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
// 賺賠的字：差不多打平的不算賺也不算賠（剛買會因為手續價差顯得賠）
const nhSign = g => { const flat = NUM.casino.stockIn.npcHold.flat; return g > flat ? 1 : g < -flat ? -1 : 0; };
const nhNote = (s, id, store, side, sign, part) => (s.did[id] || (s.did[id] = [])).push([store, side, sign, part]);

export function casNpcHoldFix(house) {
  const s = nhBox(house.npcStock) ? house.npcStock : (house.npcStock = {});
  if (!nhBox(s.done)) s.done = {};
  if (!nhBox(s.p)) s.p = {};
  if (!nhBox(s.did)) s.did = {};
  if (typeof s.day !== "string") s.day = "";
  for (const id of Object.keys(s.p)) { // 壞掉的記錄清掉（只清記帳，不動錢）
    const r = s.p[id];
    if (!nhBox(r) || !nhBox(r.own)) { delete s.p[id]; continue; }
    for (const store of Object.keys(r.own)) { const x = r.own[store]; if (!Array.isArray(x) || !(nhN(x[0]) > 0) || !(+x[1] > 0) || !Number.isFinite(+x[1])) delete r.own[store]; }
    if (!Number.isFinite(+r.pl)) r.pl = 0;
  }
  for (const id of Object.keys(s.did)) if (!Array.isArray(s.did[id]) || !s.did[id].every(Array.isArray)) delete s.did[id];
  return s;
}

// 賣某壹檔：壹個價最多吃得下幾股就賣幾股，剩的下次再賣（成本照舊）。回傳賣掉的 { q, amt }；賣不掉回 null
function nhSell(house, H, s, id, store, t) {
  const rec = s.p[id], [have, cost] = rec.own[store];
  let q = have, Q = null, px = cost; // 店下市了：照成本退
  if (IN_IDS.includes(store)) {
    Q = inImpactQuote(H, store, t, -q);
    if (!Q.ok) { q = Math.min(have, Q.maxN); Q = q >= 1 ? inImpactQuote(H, store, t, -q) : null; }
    if (!Q || !Q.ok) return null;
    px = Q.px;
  }
  const got = Math.floor(q * px);
  if (!(got > 0) || house.bankroll < got) return null; // 莊家不夠：股票留著，下次再退
  if (Q) inImpactApply(H, store, -q, Q);
  const before = nhN(house.world);
  casHouseWorldIn(house, "npcStock", got);
  nwEarn(house, id, before, nhN(house.world) - before);
  rec.pl = Math.round((+rec.pl || 0) + got - q * cost);
  nhNote(s, id, store, -1, nhSign(got / (q * cost) - 1), q < have ? 1 : 0);
  if (q < have) rec.own[store] = [have - q, cost]; else delete rec.own[store];
  return { q, amt: got };
}

// 照個性挑壹家：大膽、亂來追漲得最多的、小心挑比合理價便宜的、其他隨便
function nhPick(H, style, rnd) {
  const M = H.m, mom = id => { const a = (M.prev.day ? M.prev.ser[id] : []).concat(M.ser[id]); return a.length > 8 ? a[a.length - 1] / a[a.length - 9] - 1 : 0; }; // 開盤頭幾格接昨天的價
  if (style === "wild" || style === "bold") return IN_IDS.slice().sort((a, b) => mom(b) - mom(a))[0];
  if (style === "careful") return IN_IDS.slice().sort((a, b) => M.P[a] / H.open[a] - M.P[b] / H.open[b])[0];
  return IN_IDS[Math.floor(rnd() * IN_IDS.length)];
}

// 壹位旅客看壹次盤：先看手上的要不要賣，再看要不要買
function nhOne(house, H, s, n, t, rnd, out) {
  const C = NUM.casino.stockIn, K = C.mkt, R = C.npcHold, style = npcCasStyle(n), rec = s.p[n.id];
  if (rec) for (const store of Object.keys(rec.own)) {
    const cost = rec.own[store][1], gain = IN_IDS.includes(store) ? H.m.P[store] / cost - 1 : 0;
    if (!IN_IDS.includes(store) || gain >= R.take[style] || gain <= R.cut[style] || rnd() < R.idle) {
      const x = nhSell(house, H, s, n.id, store, t);
      if (x) out.push({ npc: n.id, store, q: -x.q, amt: x.amt });
    }
  }
  if (rnd() >= R.buy[style]) return;
  const spare = nwBal(house, n.id) - Math.max(R.floor, nwPlayKeep(n));
  if (spare <= 0) return;
  const store = nhPick(H, style, rnd), held = s.p[n.id] ? s.p[n.id].own : {};
  if (!held[store] && Object.keys(held).length >= R.maxStores[style]) return;
  const had0 = held[store] ? held[store][0] : 0, money = Math.min(R.dayCap, Math.floor(spare * R.dayPct));
  let q = Math.min(Math.floor(money / (H.m.P[store] * (1 + K.half))), R.maxQty - had0);
  let Q = q >= 1 ? inImpactQuote(H, store, t, q) : null;
  if (Q && !Q.ok) { q = Math.min(q, Q.maxN); Q = q >= 1 ? inImpactQuote(H, store, t, q) : null; }
  if (!Q || !Q.ok) return;
  const amt = Math.ceil(q * Q.px);
  if (amt > spare || amt > nhN(house.world)) return;
  const paid = nwStake(house, n.id, amt, x => casHouseWorldOut(house, "npcStock", x, NUM.casino.world));
  if (paid !== amt) { // 扣不到整筆：原封退回，這位今天不買
    if (paid > 0) { const before = nhN(house.world); casHouseWorldIn(house, "npcStock", paid); nwEarn(house, n.id, before, nhN(house.world) - before); }
    out.push({ npc: n.id, err: `旅客買股扣到的錢不對：要 ${amt}、扣到 ${paid}` });
    return;
  }
  inImpactApply(H, store, q, Q);
  const r = s.p[n.id] || (s.p[n.id] = { own: {}, pl: 0 }), [had, c0] = r.own[store] || [0, 0];
  r.own[store] = [had + q, Math.round((had * c0 + amt) / (had + q) * 100) / 100];
  nhNote(s, n.id, store, 1, 0, 0);
  out.push({ npc: n.id, store, q, amt });
}

// 輪到的旅客各看壹次盤。回傳 [{ npc, store, q（買＋賣−）, amt }]；某位旅客出錯就跳過他，回傳裡多壹筆 { npc, err }
export function casNpcHoldStep(house, list, day, t, secret = "") {
  const out = [];
  if (!casInMktOn()) return out;
  const C = NUM.casino.stockIn, H = casInHouseFix(house), idx = casInIdx(t);
  if (idx === null || H.day !== day) return out;
  casInAdvance(house, day, t, secret); // 先把價推到現在：換日後第壹個進來的人，序列還是空的
  if (!H.m || H.m.day !== day) return out;
  const s = casNpcHoldFix(house);
  if (s.day !== day) { s.day = day; s.done = {}; s.did = {}; }
  const skip = (id, e) => out.push({ npc: id, err: String((e && e.message) || e) });
  const listed = new Set(list.map(n => n && n.id)); // 從名單拿掉的旅客：手上的照現在的價賣掉，錢回自己的存款
  for (const id of Object.keys(s.p)) if (!listed.has(id)) try {
    for (const store of Object.keys(s.p[id].own)) { const x = nhSell(house, H, s, id, store, t); if (x) out.push({ npc: id, store, q: -x.q, amt: x.amt }); }
  } catch (e) { skip(id, e); }
  for (const n of list) {
    if (!n || !n.budget || n.kind === "trace" || s.done[n.id] || !nwSeeded(house, n.id)) continue;
    const rnd = mulberry32(secretSeed(`${secret}|${day}|${n.id}|hold`, day));
    if (idx < Math.floor(rnd() * C.ticks)) continue;
    s.done[n.id] = 1;
    try { nhOne(house, H, s, n, t, rnd, out); } catch (e) { skip(n.id, e); }
  }
  return out;
}

// 旅客卡「今天做了什麼」的句子（只寫店名和賺賠）
export function casNpcHoldDid(house, id, day) {
  const s = house && house.npcStock, l = s && s.day === day && s.did && s.did[id];
  return (Array.isArray(l) ? l : []).map(([store, side, sign, part]) => { const x = IN_STOCKS.find(y => y.id === store); return x ? (side > 0 ? `今天買了${x.name}` : `今天${part ? "賣了壹些" : "賣掉了"}${x.name}，${sign > 0 ? "賺了" : sign < 0 ? "賠了" : "打平"}`) : null; }).filter(Boolean);
}

// 旅客卡要的：手上有哪幾家、這壹家現在是賺是賠（只給字，不給股數和錢，決定 0096）。只讀，不改莊家
export function casNpcHoldCard(house, id) {
  const rec = house && house.npcStock && house.npcStock.p && house.npcStock.p[id], P = house && house.sin && house.sin.m && house.sin.m.P;
  if (!rec || !rec.own || !P) return [];
  return IN_STOCKS.filter(x => rec.own[x.id]).map(x => { const cost = rec.own[x.id][1], px = +P[x.id] || cost; return { name: x.name, gain: nhSign(px / cost - 1) }; });
}
