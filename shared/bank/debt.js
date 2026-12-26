// ================================================================
//  賣股還債（決定 0093 第 2 件，翊文 11-15：「三件都做」）
//  欠了錢（借款還沒還、或錢包是負的）的館友，可以把股票賣掉直接還債：不受「壹人壹天賣出上限」，賣的錢先補錢包的負數、再照到期順序還借款（要壹次還清壹筆）。
//    欠款 ＝ 錢包的負數（到期被扣掉的借款）＋ 現在還得了的借款（還沒到「借了幾分鐘後才能還」的不算）的本金加利息。
//    股數最多賣到「賣得的錢（扣手續費後）剛好夠還欠款」，不會賣過頭；手續費、館外股的資本利得稅照舊；館外股海外付、館內股莊家付，還給莊家的借款回到莊家（所以莊家不會被搬空）。
//    不算進壹人壹天的賣出額度（sold）和館內股的全館淨賣出（net）：賣的錢大半馬上還給莊家。
//  純函式。館外股、館內股都能賣。
// ================================================================
import { fxStaleText } from "../stock/fx.js";
import { NUM } from "../core/config.js";
import { casFill, casNum } from "../casino/core.js";
import { casLoanFrom, casRepay, casRepayPart } from "./loan.js";
import { casStockBackHook, casStockFeePct, casStockFix, casStockHouseFix, casStockSell } from "../stock/out.js";
import { CAS_FXA } from "../stock/fxa_text.js";
import { casFxaUsd, fxaFxNow, fxaUsdRate } from "../stock/fxa_us.js";
import { casFxaQueue } from "../stock/fxa.js";
import { fxaQuietNow } from "../stock/fxa_wallet.js";
import { IN_IDS, casInFix, casInPrice, casInSell } from "../stock/in.js";
import { OUT_STOCKS } from "../stock/text.js";
import { US_IDS } from "../stock/tw.js";

export const CAS_DEBT = {
  none: "你現在沒有欠款，不用賣股票還債。",
  bad: "要賣哪一支、幾股？",
  noStock: "你沒有這支股票。",
  halt: "這支股票現在停盤，等開盤再賣。",
  tooMany: "你只欠 {owed}，賣 {n} 股賣得太多了：最多賣 {max} 股。",
  partial: "還有 {left} 沒還完（賣的錢不夠）：先還了利息和本金的一部分，剩下的照原本的日子還。",
  done: "賣股還債：賣了 {n} 股，拿到 {net}，還了欠款 {paid}，還剩欠款 {left}。",
  waiting: "上壹筆賣股還債的美金還在換回籌碼，等它成交再賣。",
  backDone: "賣股還債：美金換回 {net} 籌碼，還了欠款 {paid}，還剩欠款 {left}。",
};
const dN = v => (Number.isFinite(+v) ? Math.floor(+v) : 0);
// 現在還得了的借款（照到期順序）
const repayable = (w, t) => ((w && w.loan && Array.isArray(w.loan.list)) ? w.loan.list : []).filter(x => { const f = casLoanFrom(x); return !(f && Number.isFinite(t) && t < f); }).slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id - b.id));
// 欠款：{ neg 錢包的負數, loans [{ id, owe, due }]（還得了的，照到期順序）, total }
export function casDebtOwed(w, t) {
  const neg = Math.max(0, -dN(w && w.chips)), loans = repayable(w, t).map(x => ({ id: x.id, owe: dN(x.owe), due: x.due }));
  return { neg, loans, total: neg + loans.reduce((s, x) => s + x.owe, 0) };
}
// 畫面要的：有欠款才有「賣股還債」
export function casDebtView(w, t) { const d = casDebtOwed(w, t); return { owed: d.total, neg: d.neg, loans: d.loans.length, can: d.total > 0 }; }

// 美股賣 1 股現在換回多少籌碼（手續費、證交稅、換匯價差扣完）；沒有即時匯率回 null。賣股還債和還款專員的計畫用同一個
export function casDebtUsPer(house, id, px) {
  const rate = fxaUsdRate(house);
  if (!rate) return null;
  const spread = Math.max(+NUM.casino.fxa.spread["USD-TWD"] || 0, fxaQuietNow(house && house._fx, "USD", "TWD")); // 匯率沒有新報價時照最後的匯率換、價差比較大（決定 0188）
  return px * (1 - casStockFeePct(id) / 100 - NUM.casino.stock.taxUs / 100) * (rate * (1 - spread / 100));
}
// 上一筆賣股還債的美金還在換
export const casDebtWaiting = w => !!(w && w.fxa && Array.isArray(w.fxa.q) && w.fxa.q.some(q => q && q.debt));
// 賣 shares 股（"max" ＝賣到剛好夠還）還債。id 是館外或館內的股票
export function casSellForDebt(w, house, id, shares, day, t) {
  const D = casDebtOwed(w, t);
  if (D.total <= 0) return { ok: false, reason: CAS_DEBT.none };
  const isIn = IN_IDS.includes(id), isOut = OUT_STOCKS.some(s => s.id === id);
  if (!isIn && !isOut) return { ok: false, reason: CAS_DEBT.bad };
  const have0 = isIn ? dN(casInFix(w).own[id]) : dN(casStockFix(w).own[id]);
  if (have0 <= 0) return { ok: false, reason: CAS_DEBT.noStock };
  let px;
  if (isIn) { const pr = casInPrice(house, id, day, t); if (pr.halted) return { ok: false, reason: CAS_DEBT.halt }; px = pr.px; }
  else px = casStockHouseFix(house).px[id];
  const usd = casFxaUsd(id), usPer = usd ? casDebtUsPer(house, id, px) : null; // 美股改用美金：賣掉的美金自動換回籌碼，換到才還（決定 0177）
  if (usd && usPer === null) return { ok: false, reason: fxStaleText(day, CAS_FXA.stale, "換匯") };
  if (usd && casDebtWaiting(w)) return { ok: false, reason: CAS_DEBT.waiting };
  if (usd) { // 換回籌碼現在排得進去嗎（匯率停住、休市就排不進去）：排不進去就不要先把股票賣掉，不然美金留著、債沒還。拿一個丟掉用的空錢包試排
    const p = casFxaQueue({ chips: 0, fxa: { bal: { USD: 1 } } }, house, { kind: "sellBack", from: "USD", to: "TWD", amt: 1 }, day, t == null ? fxaFxNow(house) : t);
    if (!p.ok) return { ok: false, reason: p.reason };
  }
  const feePct = casStockFeePct(id) / 100, taxRate = (isIn || !US_IDS.includes(id) ? NUM.casino.stock.taxPct : NUM.casino.stock.taxUs) / 100, perShare = usd ? usPer : px * (1 - feePct - taxRate); // 賣 1 股拿到的錢（扣手續費、證交稅）
  const need = Math.max(1, Math.ceil(D.total / perShare)); // 剛好夠還要賣幾股
  const n = shares === "max" ? Math.min(need, have0) : Math.floor(Number(String(shares == null ? "" : shares).replace(/[,，\s]/g, "")));
  if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: CAS_DEBT.bad };
  if (n > have0) return { ok: false, reason: CAS_DEBT.bad };
  if (shares !== "max" && n > need && D.total > 0 && n * perShare > D.total * 1.5 + 1) return { ok: false, reason: casFill(CAS_DEBT.tooMany, { owed: casNum(D.total), n: casNum(n), max: casNum(need) }) }; // 賣太多太離譜才擋（差一點點無所謂）
  const r = isIn ? casInSell(w, house, id, n, day, t, undefined, undefined, { free: true }) : casStockSell(w, house, id, n, day, t, usd ? { free: true, back: true, debt: true } : { free: true });
  if (!r.ok) return r;
  if (usd) return { ok: true, queued: !!r.queued, cur: "USD", n: r.n, px: r.px, gross: r.gross, fee: r.fee, tax: r.tax || 0, net: r.net, repaid: 0, paidLoans: [], left: D.total, chips: w.chips, lines: r.lines };
  const P = debtRepay(w, house, D, r.net, day, t), left = casDebtOwed(w, t).total;
  return { ok: true, n: r.n, px: r.px, gross: r.gross, fee: r.fee, tax: r.tax || 0, net: r.net, repaid: P.repaid, paidLoans: P.paid, left, chips: w.chips, lines: r.lines.concat([casFill(CAS_DEBT.done, { n: casNum(r.n), net: casNum(r.net), paid: casNum(D.total - left), left: casNum(left) })]) };
}
// 賣股拿到的 net 籌碼已經進錢包（負的先補）；D ＝ 進帳之前的欠款。
function debtRepay(w, house, D, net, day, t) {
  // 還得了的借款照到期順序壹筆壹筆還清
  const paid = []; let repaid = 0;
  for (const x of D.loans) { if (dN(w.chips) < x.owe) break; const rr = casRepay(w, x.id, day, false, t, house); if (!rr.ok) break; paid.push(x.id); repaid += x.owe; }
  // 還有借款還不起整筆：剩下賣股的錢（補完負數、還完前面的整筆之後）照「先還利息、再還本金」部分還下一筆（決定 0114）
  const rest = Math.min(dN(w.chips), Math.max(0, dN(net) - D.neg - repaid));
  if (rest > 0) { const nx = D.loans.find(x => !paid.includes(x.id)); if (nx) { const pr = casRepayPart(w, nx.id, rest, day, false, t, house, { free: true }); if (pr.ok) repaid += pr.paid != null ? pr.paid : 0; } }
  return { paid, repaid };
}
// 美股賣股還債：美金換回籌碼那一刻才還（got 籌碼已經進錢包）
casStockBackHook.debt = (w, house, q, got, day, t) => {
  const now = casDebtOwed(w, t), neg = Math.max(0, got - dN(w.chips)), loans = now.loans, total = neg + loans.reduce((s, x) => s + x.owe, 0);
  if (total <= 0) return [];
  debtRepay(w, house, { neg, loans, total }, got, day, t);
  const left = casDebtOwed(w, t).total;
  return [casFill(CAS_DEBT.backDone, { net: casNum(got), paid: casNum(Math.max(0, total - left)), left: casNum(left) })];
};
