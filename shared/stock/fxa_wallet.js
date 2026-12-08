// 外資帳戶的存檔欄位和共用小函式（決定 0177、docs/規劃/經濟/外資帳戶規劃.md 第二節）。
//  這裡不放規則：換匯在 fxa.js，美股在 out.js、lev.js。三邊都只能用這裡的函式動外幣，帳才對得起來。
//  錢包 w.fxa ＝ { bal: 可用的外幣, cost: 手上這些外幣是花多少籌碼來的, gain: 換回籌碼的匯兌賺賠, q: 排隊的, o: 換匯掛單, seq, hist, notes, mig: 搬家那天, hold: 鎖住的外幣, holdTwd: 鎖住的籌碼 }
//  外幣一律用最小單位的整數記（美分、日圓、歐分）。hold、holdTwd 每次由單子重算，不要直接改。
//  莊家 house.fxa.led ＝ { USD: { 來源: 最小單位 } … }：外幣進出這個世界才記（換匯、買賣股票、股利、槓桿賺賠、費用）。
//  對帳：每種幣，所有錢包的 bal ＋ hold（美金再加開著的美金槓桿保證金）＝ 那一種幣 led 全部來源的和。
//  q、o 的單：{ k: "swap"|"buy"|"sellBack", no, from, to, amt（付出那邊，最小單位或籌碼）, … }；from 是 "TWD" 的鎖籌碼，欄位 lock。
//  美金付的美股掛單鎖在 w.stk.orders[] 的 lockUsd。自己錢包的美金美股槓桿：w.lev.pos[] 的 cur "USD"、margin（美分）。
import { NUM } from "../core/config.js";
import { CAS_FXA_CURS } from "./fxa_text.js";
import { FX_MON_TWD_IDX, fxGameDay, fxIdx } from "./fx.js";
import { fxqMonday, fxqTwd } from "./fx_queue.js";

export const FXA_IDS = ["USD", "JPY", "EUR"];
export const casFxaOn = () => !!(NUM.casino.fxa && NUM.casino.fxa.on);
const fxaBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fxaN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const fxaZero = () => ({ USD: 0, JPY: 0, EUR: 0 });
export const fxaDef = id => CAS_FXA_CURS.find(c => c.id === id) || null;
export const fxaScale = id => 10 ** ((fxaDef(id) || { dp: 0 }).dp);
export const fxaMinor = (id, major) => (Number.isFinite(+major) ? Math.max(0, Math.floor(+major * fxaScale(id) + 1e-6)) : 0);
export const fxaMajor = (id, minor) => minor / fxaScale(id);
// 開著的美金美股槓桿保證金（美分）
export const fxaMargin = w => ((w && w.lev && Array.isArray(w.lev.pos) ? w.lev.pos : []).filter(p => p && p.cur === "USD").reduce((a, p) => a + fxaN(p.margin), 0));
function fxaHolds(w, F) {
  const hold = fxaZero(); let twd = 0;
  for (const x of F.q.concat(F.o)) { if (x.from === "TWD") twd += fxaN(x.lock); else if (FXA_IDS.includes(x.from)) hold[x.from] += fxaN(x.amt); }
  for (const o of (w.stk && Array.isArray(w.stk.orders) ? w.stk.orders : [])) if (o) hold.USD += fxaN(o.lockUsd);
  F.hold = hold; F.holdTwd = twd;
  return F;
}
export function casFxaFix(w) {
  if (!fxaBox(w.fxa)) w.fxa = {};
  const F = w.fxa;
  for (const k of ["bal", "cost"]) { const o = fxaBox(F[k]) ? F[k] : {}; F[k] = {}; for (const id of FXA_IDS) F[k][id] = fxaN(o[id]); }
  F.gain = Number.isFinite(+F.gain) ? Math.round(+F.gain) : 0;
  F.q = (Array.isArray(F.q) ? F.q : []).filter(fxaBox);
  F.o = (Array.isArray(F.o) ? F.o : []).filter(fxaBox);
  F.seq = fxaN(F.seq);
  F.hist = (Array.isArray(F.hist) ? F.hist : []).filter(fxaBox).slice(-20);
  F.notes = (Array.isArray(F.notes) ? F.notes : []).filter(x => typeof x === "string").slice(-8);
  F.mig = typeof F.mig === "string" ? F.mig : "";
  return fxaHolds(w, F);
}
// 手上總共有多少（可用＋鎖住＋美金保證金）
// 外匯保證金帳戶（決定 0179，w.fxm.bal）裡的外幣也算手上有的（對帳、外幣上限都要算進去）
export const fxmBalOf = (w, id) => { const B = w && w.fxm && w.fxm.bal; return B && Number.isFinite(+B[id]) ? Math.max(0, Math.floor(+B[id])) : 0; };
export function fxaOwned(w, id) { const F = casFxaFix(w); return F.bal[id] + F.hold[id] + fxmBalOf(w, id) + (id === "USD" ? fxaMargin(w) : 0); }
export function casFxaHouseFix(house) {
  if (!fxaBox(house.fxa)) house.fxa = {};
  if (!fxaBox(house.fxa.led)) house.fxa.led = {};
  for (const id of FXA_IDS) if (!fxaBox(house.fxa.led[id])) house.fxa.led[id] = {};
  return house.fxa;
}
export function fxaLed(house, id, src, delta) { const L = casFxaHouseFix(house).led[id]; L[src] = (+L[src] || 0) + Math.round(delta); }
// 外幣進到可用餘額（從世界外面來）。costChips 這筆值多少籌碼（換匯是付的籌碼，其他照中間價）
export function fxaGet(w, house, id, minor, src, costChips) {
  const n = fxaN(minor), F = casFxaFix(w);
  F.bal[id] += n; F.cost[id] += fxaN(costChips); fxaLed(house, id, src, n);
  return n;
}
// 外幣從可用餘額出去（離開世界）。回傳這些外幣的籌碼成本（照比例）；不夠回 null、什麼都不動
export function fxaSpend(w, house, id, minor, src) {
  const n = fxaN(minor), F = casFxaFix(w);
  if (n > F.bal[id]) return null;
  const owned = fxaOwned(w, id), cost = owned > 0 ? Math.floor(F.cost[id] * n / owned) : 0;
  F.bal[id] -= n; F.cost[id] -= cost; fxaLed(house, id, src, -n);
  return cost;
}
// 現在一個單位值多少台幣（中間價，只給顯示、上限、換算帳面用；成交用下一個價）。{ TWD, USD, JPY, EUR, stale: { USD… }, idx }
export function casFxaRates(house) {
  const D = house && house._fx, px = (D && D.px) || {}, r = fxqTwd(px, false), st = (D && D.stale) || {};
  const peg = (house && house.stk && +house.stk.fx) || +((NUM.casino.stock.peg || {}).us) || 0; // 還沒有每分鐘價時，美金先用早上的匯率顯示
  return { TWD: 1, USD: r.USD || peg, JPY: r.JPY, EUR: r.EUR, stale: { USD: !r.USD || !!st.fx_usdtwd, JPY: !r.JPY || !!st.fx_jpytwd, EUR: !r.EUR || !!(st.fx_eurusd || st.fx_usdtwd) }, idx: D ? D.idx : -1 };
}
// 沒有新報價時照最後的匯率成交（決定 0188）：只有台幣和美金之間。回 { min, max, spread } 或 null（quietSpread 設 0 ＝ 關掉，回到只認新報價）
//  min：超過幾分鐘沒有新報價才開始（跟暫停下單同一個數字）；max：離最後一個新報價超過這麼久就不做（長假、休市不照舊價換）；spread：這時候的價差（%）
//  end：只做到遊戲日的第幾分鐘；back：最後一個新報價最早可以在換日前幾分鐘。兩個合起來 ＝ 只在清晨來源沒報價的那一段做，白天抓價壞掉照舊暫停
export function fxaQuietCfg(from, to) {
  const c = NUM.casino.fxa, s = +c.quietSpread || 0, max = +c.quietMaxMin || 0;
  if (!(s > 0) || !(max > 0) || !((from === "TWD" && to === "USD") || (from === "USD" && to === "TWD"))) return null;
  return { min: +NUM.casino.fx.staleMin || 0, max, spread: Math.max(s, +(c.spread || {})["USD-TWD"] || 0), end: c.quietEndIdx >= 0 ? +c.quietEndIdx : 1439, back: c.quietBackMin >= 0 ? +c.quietBackMin : max };
}
// D（house._fx）現在是不是在做的那一段時間裡：這一分鐘不超過 end、最後一個新報價不早於換日前 back 分鐘
function fxaQuietWindow(D, q) {
  const ft = +(D.ft || {}).fx_usdtwd, start = Date.parse(D.day + "T00:00:00Z") - 3 * 3600000; // 遊戲日 05:00 ＝ UTC 前一天 21:00
  return +D.idx <= q.end && ft > 0 && ft >= start - q.back * 60000;
}
// 現在是不是那種時候：回這時候的價差（%），不是就回 0。D ＝ house._fx。週一要台北 09:00 以後有過新報價才算（跟成交同一個規則）
export function fxaQuietNow(D, from, to) {
  const q = fxaQuietCfg(from, to), id = "fx_usdtwd";
  if (!q || !D || !(D.px && D.px[id] > 0) || !(D.stale && D.stale[id]) || !(D.lag && D.lag[id] > q.min && D.lag[id] <= q.max) || !fxaQuietWindow(D, q)) return 0;
  if (fxqMonday(D.day)) { const ft = +(D.ft || {})[id]; if (!(ft > 0 && fxGameDay(ft) === D.day && fxIdx(ft) >= FX_MON_TWD_IDX)) return 0; }
  return q.spread;
}
// 這幾分鐘沒有新報價、但還沒到照最後匯率成交的時候：回到時候會收的價差（%，下單後提醒用）；不是就回 0
export function fxaQuietSoon(D, from, to) {
  const q = fxaQuietCfg(from, to), id = "fx_usdtwd";
  return q && D && D.stale && D.stale[id] && D.lag && D.lag[id] > 0 && D.lag[id] <= q.min && fxaQuietWindow(D, q) ? q.spread : 0;
}
export const casFxaTwd = (house, id, minor) => Math.floor(fxaMajor(id, minor) * (casFxaRates(house)[id] || 0));
// 外資帳戶裡的東西一共約合多少籌碼（淨值用；開關關著、沒有帳戶就是 0）。鎖住的籌碼另外算（bkHeld）
export function casFxaWorth(w, house) {
  if (!fxaBox(w && w.fxa)) return 0;
  return FXA_IDS.reduce((a, id) => a + casFxaTwd(house, id, fxaOwned(w, id)), 0);
}
