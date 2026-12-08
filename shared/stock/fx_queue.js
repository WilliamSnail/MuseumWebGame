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
export const FXQ_DAY_MIN = 1440; // 一個遊戲日幾分鐘
export const fxqMonday = d => fxqDayOk(d) && new Date(d + "T00:00:00Z").getUTCDay() === 1;
// 某一天第 i 分鐘以前（不含 i）這個報價最後一個新價在第幾分鐘；floor 以前的不算。
//  這一天沒有、floor 又是 0，就往前一天找最後 back 分鐘，回負的（前一天第 j 分鐘 ＝ j − 1440）。都沒有回 -Infinity
export function fxqLastFresh(D, id, x, i, floor, back) {
  const T = D && D.days && D.days[x], a = T && T.ser && T.ser[id];
  if (Array.isArray(a)) { const g = new Set((T.gap && T.gap[id]) || []); for (let j = Math.min(i, a.length) - 1; j >= floor; j--) if (!g.has(j) && a[j] > 0) return j; }
  if (floor > 0) return -Infinity;
  const P = D && D.days && D.days[fxqAdd(x, -1)], b = P && P.ser && P.ser[id];
  if (Array.isArray(b)) { const g = new Set((P.gap && P.gap[id]) || []); for (let j = Math.min(b.length, FXQ_DAY_MIN) - 1; j >= 0 && j >= FXQ_DAY_MIN - back; j--) if (!g.has(j) && b[j] > 0) return j - FXQ_DAY_MIN; }
  return -Infinity;
}
// 某一分鐘（d, k）之後，第一個這幾個報價都是新價的分鐘：{ day, idx, px }；還沒有就 null。
//  mon：有台幣的那一邊週一台北 09:00 前不成交（翊文 12-04）；外幣之間換不管
//  quiet ＝ { min, max, end, back }（可以不給；決定 0188）：沒有新報價的分鐘，離最後一個新價超過 min 分鐘、不超過 max 分鐘，也算數，
//   照那一分鐘記的價（＝最後一個新價）回 { day, idx, px, quiet: true }。週一要 09:00 以後有過新價才算。不給就只認新價。
//   end（可以不給）：只算到那一天的第 end 分鐘；back（不給就是 max）：最後一個新價在前一天的話，最早只能是換日前 back 分鐘
export function fxqNextAll(D, ids, d, k, day, mon, quiet) {
  const Q = quiet && quiet.max > 0 ? quiet : null;
  for (let x = d; x <= day; x = fxqAdd(x, 1)) {
    const T = D && D.days && D.days[x];
    if (!T || !T.ser) continue;
    const n = Math.min(...ids.map(id => (Array.isArray(T.ser[id]) ? T.ser[id].length : 0)));
    let from = x === d ? k + 1 : 0;
    const monday = !!mon && fxqMonday(x);
    if (monday) from = Math.max(from, FX_MON_TWD_IDX);
    const gaps = ids.map(id => new Set((T.gap && T.gap[id]) || [])), start = Math.max(0, from);
    const last = Q ? ids.map(id => fxqLastFresh(D, id, x, start, monday ? FX_MON_TWD_IDX : 0, Q.back >= 0 ? Q.back : Q.max)) : null;
    const end = Q && Q.end >= 0 ? Q.end : Infinity;
    for (let i = start; i < n; i++) {
      const off = ids.map((id, j) => gaps[j].has(i) || !(T.ser[id][i] > 0)), fresh = !off.some(Boolean);
      if (fresh || (Q && i <= end && ids.every((id, j) => !off[j] || (T.ser[id][i] > 0 && i - last[j] > Q.min && i - last[j] <= Q.max)))) {
        const px = {}; for (const id of ids) px[id] = T.ser[id][i];
        return fresh ? { day: x, idx: i, px } : { day: x, idx: i, px, quiet: true };
      }
      if (Q) ids.forEach((id, j) => { if (!off[j]) last[j] = i; });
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
