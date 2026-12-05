// 外匯排隊、掛單共用的算術：外匯槓桿（fx_trade.js）和外資帳戶（fxa.js）都用。只看價，不碰錢包。
import { FX_MON_TWD_IDX, fxNextReal, fxOpenDay } from "./fx.js";

export const fxqDayOk = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const fxqAdd = (d, n) => { const [y, m, dd] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
// 從 d 那天算起第 n 個開盤日（d 本身開盤就算第 1 個；翊文 12-04：掛單天數只算開盤日，週末不算）
export const fxqOpenAdd = (d, n) => { let x = d, k = fxOpenDay(d) ? 1 : 0; while (k < n) { x = fxqAdd(x, 1); if (fxOpenDay(x)) k += 1; } return x; };
// 某一分鐘之後第一個真的新價，跨日也找（換日前最後一分鐘碰到的，用下一個開盤日的第一個價）
export function fxqNext(D, id, d, k, day) {
  for (let x = d; x <= day; x = fxqAdd(x, 1)) { const r = fxNextReal(D, id, x, x === d ? k : -1); if (r) return Object.assign({ day: x }, r); }
  return null;
}
// ---------- 外資帳戶的現貨換匯（決定 0177） ----------
// 這一組要哪幾個報價。外幣之間換：三個報價要在同一分鐘都是新價
export function fxqLegs(from, to) {
  if (from !== "TWD" && to !== "TWD") return ["fx_usdtwd", "fx_usdjpy", "fx_eurusd"];
  const c = from === "TWD" ? to : from;
  return c === "USD" ? ["fx_usdtwd"] : c === "JPY" ? ["fx_jpytwd"] : ["fx_eurusd", "fx_usdtwd"];
}
// 某一分鐘（d, i）這幾個報價是不是都在、都是真的抓到的；是就回 { id: 遊戲價 }
export function fxqAt(D, ids, d, i) {
  const T = D && D.days && D.days[d];
  if (!T || !T.ser) return null;
  const px = {};
  for (const id of ids) {
    const a = T.ser[id];
    if (!Array.isArray(a) || !(a[i] > 0) || ((T.gap && T.gap[id]) || []).includes(i)) return null;
    px[id] = a[i];
  }
  return px;
}
// 某一分鐘（d, k）之後，第一個這幾個報價都是新價的分鐘：{ day, idx, px }；還沒有就 null。
//  mon：有台幣的那一邊週一台北 09:00 前不成交（翊文 12-04）；外幣之間換不管
export function fxqNextAll(D, ids, d, k, day, mon) {
  for (let x = d; x <= day; x = fxqAdd(x, 1)) {
    const T = D && D.days && D.days[x];
    if (!T || !T.ser) continue;
    const n = Math.min(...ids.map(id => (Array.isArray(T.ser[id]) ? T.ser[id].length : 0)));
    let from = x === d ? k + 1 : 0;
    if (mon && new Date(x + "T00:00:00Z").getUTCDay() === 1) from = Math.max(from, FX_MON_TWD_IDX);
    const gaps = ids.map(id => new Set((T.gap && T.gap[id]) || []));
    for (let i = Math.max(0, from); i < n; i++) {
      if (ids.some((id, j) => gaps[j].has(i) || !(T.ser[id][i] > 0))) continue;
      const px = {}; for (const id of ids) px[id] = T.ser[id][i];
      return { day: x, idx: i, px };
    }
  }
  return null;
}
// 從遊戲價算「一個單位值多少台幣」。cross：外幣之間換時，日圓照同一分鐘的美元/台幣 ÷ 美元/日圓算（繞一圈剛好抵消）
export function fxqTwd(px, cross) {
  const usd = px.fx_usdtwd > 0 ? px.fx_usdtwd / 1000 : 0;
  const jpy = cross ? (usd && px.fx_usdjpy > 0 ? usd / (px.fx_usdjpy / 100) : 0) : px.fx_jpytwd > 0 ? px.fx_jpytwd / 100000 : usd && px.fx_usdjpy > 0 ? usd / (px.fx_usdjpy / 100) : 0;
  const eur = usd && px.fx_eurusd > 0 ? px.fx_eurusd / 10000 * usd : 0;
  return { TWD: 1, USD: usd, JPY: jpy, EUR: eur };
}
