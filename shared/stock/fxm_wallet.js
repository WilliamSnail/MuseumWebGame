// 外匯保證金帳戶的存檔欄位、算術、換匯、收付（決定 0179、docs/規劃/經濟/外匯槓桿用外幣規劃.md 第九節）。規則（開倉、強平、掃描）在 fxm.js、fxm_sweep.js。
//  錢包 w.fxm ＝ { bal: { TWD 籌碼, USD 美分, JPY 日圓, EUR 歐分 }, pos: 部位, q: 排隊的單, o: 掛單, seq, at: 掃描到哪一分鐘 { d, i }, notes }。
//  帳戶的錢只在帳戶裡動：籌碼 bal.TWD 算在 bkHeld（錢還是玩家的）；外幣算在 fxaOwned（外幣上限、對帳都看得到）。
//  外幣進出世界記在 house.fxa.led（來源 fxmIn、fxmOut、fxmWin、fxmLoss、fxmFee）；籌碼進出照外資帳戶的來源（fxaIn、fxaOut、fxaFee、stockLevWin、stockLevLoss）。
//  收付一律整數最小單位。賺賠留在報價幣的餘額；賠的幣不夠，自動從別的幣換過來（付帳內換匯價差，照那一刻的中間價）；全部都不夠，缺的記成籌碼借款。
import { NUM } from "../core/config.js";
import { casCount, casPoolWorldOut, casWorldIn, casWorldOut } from "../casino/book.js";
import { fxPair, fxStaleLong } from "./fx.js";
import { FXA_IDS, casFxaRates, fxaLed, fxaScale } from "./fxa_wallet.js";

export const FXM_CURS = ["TWD", "USD", "JPY", "EUR"];
export const casFxmOn = () => !!(NUM.casino.fxm && NUM.casino.fxm.on && NUM.casino.fx && NUM.casino.fx.on);
const mBox = x => !!x && typeof x === "object" && !Array.isArray(x);
export const fxmN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const mDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const fxmScale = id => (id === "TWD" ? 1 : fxaScale(id));
export const fxmHc = () => Math.max(0, Math.min(100, +(NUM.casino.fxm || {}).haircut || 0)) / 100;

export function casFxmFix(w) {
  if (!mBox(w.fxm)) w.fxm = {};
  const F = w.fxm;
  if (!mBox(F.bal)) F.bal = {};
  for (const c of FXM_CURS) F.bal[c] = fxmN(F.bal[c]); // 就地補（呼叫的人手上拿著的 bal 還是同壹個）
  F.pos = (Array.isArray(F.pos) ? F.pos : []).filter(p => mBox(p) && fxPair(p.id) && fxmN(p.qty) > 0 && mDay(p.day)).map(p => Object.assign(p, { no: fxmN(p.no), side: p.side === "short" ? "short" : "long", lev: Math.max(1, fxmN(p.lev)), qty: fxmN(p.qty), entry: fxmN(p.entry), notional: fxmN(p.notional), im: fxmN(p.im), at: fxmN(p.at), nights: fxmN(p.nights), nf: fxmN(p.nf), stop: +p.stop > 0 ? Math.round(+p.stop * 100) / 100 : null, take: +p.take > 0 ? Math.round(+p.take * 100) / 100 : null }));
  F.q = (Array.isArray(F.q) ? F.q : []).filter(x => mBox(x) && (x.k === "open" || x.k === "close" || x.k === "swap") && mDay(x.day));
  F.o = (Array.isArray(F.o) ? F.o : []).filter(x => mBox(x) && fxPair(x.id) && x.px > 0 && mDay(x.exp));
  F.seq = fxmN(F.seq);
  F.at = mBox(F.at) && mDay(F.at.d) && Number.isFinite(+F.at.i) ? { d: F.at.d, i: Math.floor(+F.at.i) } : null;
  F.notes = (Array.isArray(F.notes) ? F.notes : []).filter(x => typeof x === "string").slice(-8);
  return F;
}
export const fxmNote = (F, s) => { F.notes.push(s); F.notes = F.notes.slice(-8); };

// ---------- 匯率（一單位值多少台幣）和算帳戶價值 ----------
// 現在的（中間價；顯示、能不能開倉、移出用。成交用下一個真的新價）
// stale：那個幣超過 NUM.casino.fx.staleMin 分鐘沒有新報價才算（跟開倉看的 fxmNow 同一個規則）。12-15 以前用「這一分鐘沒有新報價」：
//  晚上美元兌台幣約四分之一的分鐘沒有新報價，開倉、轉出外幣就被擋，跟決定 0184「單一分鐘不擋」不一致
export function fxmRates(house) {
  const r = casFxaRates(house), D = house && house._fx, L = id => fxStaleLong(D, id);
  return { TWD: 1, USD: r.USD, JPY: r.JPY, EUR: r.EUR, stale: { USD: !r.USD || L("fx_usdtwd"), JPY: !r.JPY || L("fx_jpytwd"), EUR: !r.EUR || L("fx_eurusd") || L("fx_usdtwd") } };
}
export const fxmValue = (cur, minor, r) => Math.floor(minor / fxmScale(cur) * (r[cur] || 0) + 1e-6); // 這些值多少台幣（不打折）
// 一筆部位的賺賠（報價幣的最小單位）和約合台幣；做多賺價差、放空賺反過來
export function fxmPnl(p, px) {
  const P = fxPair(p.id), d = p.side === "long" ? px - p.entry : p.entry - px;
  return Math.round(d * p.qty * fxmScale(P.quote) / P.scale);
}
export const fxmQuoteOf = id => fxPair(id).quote;
export function fxmPnlTwd(p, px, r) {
  const q = fxmQuoteOf(p.id), t = fxmPnl(p, px) / fxmScale(q) * (r[q] || 0);
  return q !== "TWD" && t > 0 ? t * fxmHc() : t; // 賺的外幣照擔保品打折（賠的照全額）
}
// 擔保品值多少台幣（打折後）：籌碼 100%，外幣打 haircut
export function fxmCollateral(F, r) {
  let v = F.bal.TWD;
  for (const c of FXA_IDS) v += Math.floor(fxmValue(c, F.bal[c], r) * fxmHc() + 1e-6);
  return v;
}
// 帳戶剩的錢 ＝ 擔保品加全部部位的浮動賺賠。pxOf(id)：每一對現在的遊戲價
export function fxmEquity(F, r, pxOf) {
  let u = 0;
  for (const p of F.pos) { const px = pxOf(p.id); if (px > 0) u += fxmPnlTwd(p, px, r); }
  return { col: fxmCollateral(F, r), unreal: Math.floor(u), eq: fxmCollateral(F, r) + Math.floor(u) };
}
// 排隊中的開倉先留的錢（台幣）、排隊中的換匯付出的幣
export const fxmQueued = F => F.q.filter(x => x.k === "open").reduce((a, x) => a + fxmN(x.res), 0);
export function fxmReserved(F) {
  const o = { TWD: 0, USD: 0, JPY: 0, EUR: 0 };
  for (const x of F.q) if (x.k === "swap" && o[x.from] !== undefined) o[x.from] += fxmN(x.amt);
  return o;
}
// 初始保證金總和（台幣）：開著的加排隊的；一筆一筆相加，多空相反也不抵銷
export const fxmIm = F => F.pos.reduce((a, p) => a + p.im, 0) + fxmQueued(F);

// ---------- 換匯 ----------
export function fxmSpread(a, b) { const S = NUM.casino.fxa.spread || {}; return +(S[a + "-" + b] != null ? S[a + "-" + b] : S[b + "-" + a]) || 0; }
// 把帳戶裡 amt（from 的最小單位）換成 to，照匯率 r 的中間價、收價差。錢流照外資帳戶：台幣換外幣，籌碼進海外（fxaIn）；外幣換台幣，海外付（fxaOut）；價差進博物館資金。回傳拿到的量
export function fxmConv(w, house, from, to, amt, r) {
  const B = casFxmFix(w).bal, sp = fxmSpread(from, to), keep = 1 - sp / 100;
  amt = fxmN(amt);
  if (from === to || !(amt > 0) || amt > B[from] || !(r[from] > 0) || !(r[to] > 0)) return 0;
  const major = amt / fxmScale(from);
  if (to === "TWD") {
    const gross = Math.floor(major * r[from] + 1e-6), net = Math.floor(major * r[from] * keep + 1e-6), fee = gross - net;
    B[from] -= amt; fxaLed(house, from, "fxmOut", -amt);
    const g = casWorldOut(w, house, "fxaOut", gross, NUM.casino.world);
    w.chips -= g; B.TWD += g - fee; house.budget = (+house.budget || 0) + fee; // 錢包只是路過
    return g - fee;
  }
  if (from === "TWD") {
    const fee = Math.ceil(amt * sp / 100 - 1e-6), got = Math.floor((amt - fee) / r[to] * fxmScale(to) + 1e-6);
    B.TWD -= amt; w.chips += amt; w.chips -= fee; house.budget = (+house.budget || 0) + fee;
    casWorldIn(w, house, "fxaIn", amt - fee);
    B[to] += got; fxaLed(house, to, "fxmIn", got);
    return got;
  }
  const got = Math.floor(major * r[from] / r[to] * keep * fxmScale(to) + 1e-6);
  B[from] -= amt; fxaLed(house, from, "fxmOut", -amt); B[to] += got; fxaLed(house, to, "fxmIn", got);
  return got;
}
// 讓 cur 的餘額夠 need：不夠就把別的幣換過來（先台幣，再外幣由大到小）。回傳換完之後 cur 的餘額
export function fxmCover(w, house, cur, need, r) {
  const B = casFxmFix(w).bal;
  let miss = fxmN(need) - B[cur];
  if (miss <= 0 || !(r[cur] > 0)) return B[cur];
  const order = FXM_CURS.filter(c => c !== cur && r[c] > 0).sort((a, b) => (a === "TWD" ? -1 : b === "TWD" ? 1 : fxmValue(b, B[b], r) - fxmValue(a, B[a], r)));
  for (const s of order) {
    if (miss <= 0) break;
    if (!(B[s] > 0)) continue;
    const missTwd = miss / fxmScale(cur) * r[cur], want = Math.ceil(missTwd / r[s] / (1 - fxmSpread(s, cur) / 100) * fxmScale(s)) + 1;
    const got = fxmConv(w, house, s, cur, Math.min(B[s], want), r);
    miss -= got;
  }
  return B[cur];
}

// ---------- 收付 ----------
// 付費用（價差、過夜費）：從 cur 扣（不夠先換），進博物館資金。回傳實際付了多少（可能比 n 少）
export function fxmPay(w, house, cur, n, r) {
  const B = casFxmFix(w).bal;
  n = fxmN(n);
  if (!(n > 0)) return 0;
  fxmCover(w, house, cur, n, r);
  const pay = Math.min(n, B[cur]);
  B[cur] -= pay;
  if (cur === "TWD") house.budget = (+house.budget || 0) + pay;
  else { fxaLed(house, cur, "fxmFee", -pay); casPoolWorldOut(house, "budget", "fxaFee", fxmValue(cur, pay, r)); }
  casCount(house, "levFee", cur === "TWD" ? pay : fxmValue(cur, pay, r));
  return pay;
}
// 賠：從 cur 扣（不夠先換），付給外面世界。回傳實際賠了多少（可能比 n 少，缺的呼叫的人記借款）
export function fxmLose(w, house, cur, n, r) {
  const B = casFxmFix(w).bal;
  n = fxmN(n);
  if (!(n > 0)) return 0;
  fxmCover(w, house, cur, n, r);
  const pay = Math.min(n, B[cur]);
  B[cur] -= pay;
  if (cur === "TWD") { w.chips += pay; casWorldIn(w, house, "stockLevLoss", pay); } else fxaLed(house, cur, "fxmLoss", -pay);
  return pay;
}
// 賺：外面世界付給 cur 的餘額。回傳實際進帳
export function fxmWin(w, house, cur, n) {
  const B = casFxmFix(w).bal;
  n = fxmN(n);
  if (!(n > 0)) return 0;
  if (cur === "TWD") { const g = casWorldOut(w, house, "stockLevWin", n, NUM.casino.world); w.chips -= g; B.TWD += g; return g; }
  B[cur] += n; fxaLed(house, cur, "fxmWin", n);
  return n;
}
