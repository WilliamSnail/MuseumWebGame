// 美股改用美金的共用小函式（決定 0177）。out.js、lev.js、fxa_mig.js 都用；這支不 import 它們。
//  算錢的匯率只看每分鐘的價 house._fx（casFxApply 掛上去的），早上固定匯率 H.fx 不能拿來算錢（test/stock/fxa_us.test.cjs 擋）。
import { NUM } from "../core/config.js";
import { casPoolWorldOut, casWorldOut } from "../casino/book.js";
import { fxGameDay, fxIdx } from "./fx.js";
import { casFxaFix, casFxaOn, fxaSpend } from "./fxa_wallet.js";
import { mkLen, stockIsUs, usIdx, usOpenMs } from "./tw.js";

// 這支股票用美金計價嗎
export const casFxaUsd = id => casFxaOn() && stockIsUs(id);
// 帶單、跟單的子帳戶（shared/casino/copy.js 的小錢包）：裡面不留美金
export const fxaIsAcct = w => !!w && typeof w.put === "number" && "since" in w;
// 欠錢：不能拿籌碼換美金
export const fxaOwes = (w, day) => !!w && (w.chips < 0 || !!(w.loan && Array.isArray(w.loan.list) && w.loan.list.some(x => x && day > x.due)));
// 美分 → 畫面的字
export const fxaUsdText = c => { const a = Math.abs(Math.round(c)); return (c < 0 ? "-" : "") + "$" + Math.floor(a / 100).toLocaleString("en-US") + "." + String(a % 100).padStart(2, "0"); };
// 玩家打的美金金額（元，最多兩位小數）→ 美分；看不懂回 0
export const fxaUsdArg = v => { const n = Number(String(v == null ? "" : v).replace(/[,，$\s]/g, "")); return Number.isFinite(n) && n > 0 ? Math.floor(n * 100 + 1e-6) : 0; };
// 遊戲日和那天第幾分鐘 → 毫秒（05:00 換日 ＝ UTC+3）
export const fxaMs = (day, idx) => Date.parse(day + "T00:00:00Z") - 3 * 3600000 + idx * 60000;
// 現在手上最新的每分鐘價是哪一刻（沒有每分鐘價回 null）
export const fxaFxNow = house => { const D = house && house._fx; return D && D.day && Number.isFinite(+D.idx) ? fxaMs(D.day, +D.idx) : null; };
// 即時美元/台幣；沒有每分鐘價回 null
export const fxaUsdRate = house => { const v = house && house._fx && house._fx.px ? +house._fx.px.fx_usdtwd : 0; return v > 0 ? v / 1000 : null; };
// 某一刻的美元/台幣：那一分鐘的價，找不到就用即時的
export function fxaUsdRateAt(house, ms) {
  const D = house && house._fx;
  if (D && D.days && Number.isFinite(+ms)) {
    const T = D.days[fxGameDay(ms)], a = T && T.ser && T.ser.fx_usdtwd, v = Array.isArray(a) ? +a[fxIdx(ms)] : 0;
    if (v > 0) return v / 1000;
  }
  return fxaUsdRate(house);
}
// 美分照匯率值多少籌碼（捨去）
export const fxaChips = (minor, rate) => Math.floor(minor * rate / 100 + 1e-7);
// 用籌碼買 cents 美分要鎖多少（加價差、多鎖 buyPadPct%，進位）。spread（%）可以不給：沒有新報價、照最後匯率成交時傳那時候的價差（決定 0188）
export const fxaLockFor = (cents, rate, spread) => Math.ceil(cents * rate / 100 * (1 + Math.max(+spread || 0, +NUM.casino.fxa.spread["USD-TWD"] || 0) / 100) * (1 +(+NUM.casino.fxa.buyPadPct || 0) / 100) - 1e-7);
// 收美金手續費、稅：美金離開，照匯率換成籌碼進博物館資金或政府帳（海外那一池付）。不夠回 false
export function fxaFeeToPool(w, house, minor, src, pool, rate) {
  if (!(minor > 0)) return true;
  if (fxaSpend(w, house, "USD", minor, src) === null) return false;
  casPoolWorldOut(house, pool, src, fxaChips(minor, rate));
  return true;
}
// 換匯成交後沒用完的美金照同一筆的匯率比例換回籌碼。回傳退了多少籌碼
export function fxaUnswap(w, house, q, usdMinor, left) {
  if (!(left > 0) || !(usdMinor > 0)) return 0;
  const back = Math.floor(q.amt * Math.min(left, usdMinor) / usdMinor);
  if (fxaSpend(w, house, "USD", left, "swapIn") === null) return 0;
  return casWorldOut(w, house, "fxaBack", back, NUM.casino.world);
}
// 美股在換匯成交那一分鐘 nx = { day, idx } 的價：{ px, m, rate } ｜ { wait: true }（美股的價還沒抓到那一分鐘）｜ { why }（沒開盤、停盤、資料不在了）
export function fxaUsAt(house, id, nx) {
  const U = house && house.stk && house.stk.us;
  if (!U || !nx || !nx.day) return { why: "none" };
  const m = usIdx(fxaMs(nx.day, nx.idx), nx.day);
  if (m === null || m < 0 || m >= mkLen("us", nx.day)) return { why: "closed" };
  const same = U.day === nx.day, live = same && (U.st === "open" || U.st === "pending");
  const old = !same && !(U.past && U.past[nx.day] && U.past[nx.day][id]) && house._usOld ? house._usOld[nx.day] : null; // 另存的舊日子（fxa_keep.js）
  const ser = same ? U.ser && U.ser[id] : old ? old.past[id] : U.past && U.past[nx.day] && U.past[nx.day][id];
  const from = (same ? U.from : old ? old.from : U.pastFrom && U.pastFrom[nx.day]) || 0;
  if (!Array.isArray(ser) || !ser.length) return live || (!same && nx.day < U.day) ? { wait: true } : { why: "closed" }; // 過去的盤中沒有資料：一直等，不能退款
  const i = m - from;
  if (i < 0) return { why: "closed" };
  if (i >= ser.length) return live ? { wait: true } : { why: "closed" };
  const halt = same ? U.halt && U.halt[id] : old ? old.halt[id] : U.pastHalt && U.pastHalt[nx.day] && U.pastHalt[nx.day][id];
  if (fxaInRanges(halt, m)) return { why: "halt" };
  const rate = nx.px && +nx.px.fx_usdtwd > 0 ? nx.px.fx_usdtwd / 1000 : fxaUsdRateAt(house, fxaMs(nx.day, nx.idx));
  return ser[i] > 0 && rate > 0 ? { px: ser[i], m, rate } : { why: "none" };
}
// 停盤分鐘的記法 "100-120,130-131"（shared/stock/tw.js 寫的）
export const fxaInRanges = (s, m) => typeof s === "string" && s.split(",").some(r => { const [a, b] = r.split("-").map(Number); return m >= a && m <= b; });
// 美股那天盤中第 m 分鐘的毫秒
export const fxaUsMin = (day, m) => usOpenMs(day) + m * 60000;
