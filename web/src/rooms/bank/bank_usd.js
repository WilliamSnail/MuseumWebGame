// 美股用美金的畫面（決定 0177；docs/規劃/經濟/外資帳戶規劃.md 3.3、3.4、第十一節 11.5）：美金價、用美金付／用籌碼付、
// 賣了換回籌碼、現股和掛單的下單區、槓桿和部位要用的金額換算。伺服器給的那支股票有 cur "USD" 才算（開關關著就沒有）。
// 帶單帳戶（v.lead）裡是籌碼：美股現股壹律用籌碼付、賣了換回籌碼，槓桿保證金是籌碼。
// 不 import ui_bank.js（不准繞圈）：頁籤、確認框、送出、原本的格式化函式由 ui_bank.js 傳進來。
import { rerender } from "../../core/ui_core.js";
import { UI, btn, h } from "../../core/ui_dom.js";
import { CAS_FXA, CAS_FXA_CURS, CAS_FXA_UI } from "../../../../shared/stock/fxa_text.js";
import { casLevSizeOf } from "../../../../shared/stock/lev.js";
import { NUM } from "../../../../shared/core/config.js";
import { UNIT_TABS, orderTicket, shareTicket, ticketBox, unitRow } from "./bank_ticket.js";
import { amountBox, setTradeMode } from "./bank_amount.js";
import { stNm } from "./bank_emo.js";

const SYM = CAS_FXA_CURS.find(c => c.id === "USD").sym;
const FRAC = 10000; // 萬分之壹股（跟 bank_amount.js 壹樣）
const num = (v, dp) => (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const fmt = n => num(Math.floor(Number(n) || 0), 0);
export const usd = v => `${v < 0 ? "−" : ""}${SYM}${num(Math.abs(Number(v) || 0), 2)}`;
export const isUsd = x => !!x && x.cur === "USD";
const approx = n => CAS_FXA_UI.approx.split("{n}").join(fmt(n));
const up2 = v => Math.ceil(v * 100 - 1e-6) / 100, down2 = v => Math.floor(v * 100 + 1e-6) / 100;

// 匯率現在沒有新報價、照最後的匯率換（決定 0188）：這時候的價差（%），不是就 0。伺服器算好放在 S.fxa.quiet
export const quietPct = S => (S && S.fxa && S.fxa.quiet > 0 ? +S.fxa.quiet : 0);
const NORM = +NUM.casino.fxa.spread["USD-TWD"] || 0;
const quietText = q => CAS_FXA.quietHint.split("{pct}").join(q).split("{norm}").join(NORM);
export const quietHint = S => (quietPct(S) ? h("p", { class: "bank-stale" }, quietText(quietPct(S))) : null);
const quietRow = S => (quietPct(S) ? ["匯率", `沒有新報價：照最後的匯率，價差 ${quietPct(S)}%`, "warn"] : null);

// ---------- 價錢和市值 ----------
export const priceText = (s, fp) => (isUsd(s) ? usd(s.price) : fp(s.price));
// 賣股還債列表用：賣壹股大約拿回多少籌碼。美股是美金價，照即時匯率扣手續費、稅、匯差（跟 shared/bank/debt.js 的 casDebtUsPer 壹樣）；其他股就是現價
export const sellPer = (s, S) => (isUsd(s) ? s.price * (1 - (s.fee || 0) - (s.tax || 0)) * (((S.fxa && S.fxa.rate) || 0) * (1 - Math.max(NORM, quietPct(S)) / 100)) : s.price);
// 行情表價格下面的小字：約多少籌碼
export const twdNote = s => (isUsd(s) && s.twd > 0 ? approx(s.twd) : "");
// 美股的某個欄位換成籌碼（持倉合計用；市值伺服器有給）
export const inTwd = (s, key, S) => {
  if (!isUsd(s)) return Number(s[key]) || 0;
  if (key === "value" && s.valueTwd != null) return s.valueTwd;
  return Math.round((Number(s[key]) || 0) * ((S.fxa && S.fxa.rate) || 0));
};

// ---------- 付法、賣了換回籌碼 ----------
const KEY = "bank.usSellBack"; // 記住上次「賣了換回籌碼」的選擇
// 沒選過的人預設換回籌碼（12-08：用籌碼付開的槓桿單，平倉後錢留在美金，館友以為籌碼不見了）；選過「留美金」的照舊
export const sellBack = () => { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } };
const setSellBack = on => { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* 記不住就算了 */ } };
const payNow = (v, S) => (v.lead ? "twd" : UI.usPay || (S.fxa && S.fxa.usdBal > 0 ? "usd" : "twd"));

// 買：先選用什麼付。帶單帳戶只有籌碼，不用選
// wait：這張單要等新報價才換匯（限價單），不用提醒「照最後的匯率換」
function payPick(seg, v, S, note, wait) {
  if (v.lead) return h("div", { class: "bank-fxa-pay" }, h("p", { class: "bank-fx-note" }, "基金帳戶用籌碼付，大約壹到兩分鐘換匯後成交。"), wait ? null : quietHint(S));
  const pay = payNow(v, S);
  return h("div", { class: "bank-fxa-pay" },
    h("p", { class: "bk-label" }, "用什麼付"),
    unitRow(seg([["usd", [h("b", null, CAS_FXA_UI.payUsd), h("small", null, usd(S.fxa.usdBal))]], ["twd", [h("b", null, CAS_FXA_UI.payTwd), h("small", null, `${fmt(v.cash)} 籌碼`)]]], pay, k => { UI.usPay = k; rerender(); }, "unit")),
    h("p", { class: "bank-fx-note" }, note || (pay === "usd" ? "馬上成交。" : "先排隊換匯，下壹分鐘的新匯率換好就買，大約壹到兩分鐘。多的退回，不夠就少買。")),
    pay === "twd" && !wait ? quietHint(S) : null);
}
// 賣、平倉：拿到的美金要換回籌碼還是留著。跟「用什麼付」同壹種兩顆並排的按鈕（12-08 翊文：選項要明顯；原本是壹個小勾選）
// S 可以不給（給了、又是自己按的賣出，沒有新報價時會多壹行提醒）；label 是上面那行小字
export function sellBackRow(seg, S, label) {
  const on = sellBack(), U = CAS_FXA_UI;
  return h("div", { class: "bank-fxa-pay" },
    h("p", { class: "bk-label" }, label || U.backSell),
    unitRow(seg([["back", [h("b", null, U.backOn), h("small", null, U.backOnSub)]], ["keep", [h("b", null, U.backOff), h("small", null, U.backOffSub)]]], on ? "back" : "keep", k => { setSellBack(k === "back"); rerender(); }, "unit")),
    h("p", { class: "bank-fx-note" }, on ? U.backOnNote : U.backOffNote),
    on ? quietHint(S) : null);
}
const backRow = (seg, v, S) => (v.lead ? h("p", { class: "bank-fx-note" }, "基金帳戶：賣到的錢自動換回籌碼。") : sellBackRow(seg, S));
const backNow = v => !!v.lead || sellBack();
// 用哪種錢算：付美金，或付籌碼（照現在匯率估）。k ＝ 壹美元換成那種錢是多少
function wallet(v, S) {
  const rate = (S.fxa && S.fxa.rate) || 0;
  return payNow(v, S) === "twd" ? { pay: "twd", rate, cash: v.cash, m: fmt, k: rate, up: Math.ceil }
    : { pay: "usd", rate, cash: S.fxa.usdBal, m: usd, k: 1, up: up2 };
}

// ---------- 現股 ----------
// 照美金金額買賣（用美金付、或賣出）
function usdAmount(o) {
  const { cur, buy, fee } = o, units = Math.round(((cur.free != null ? cur.free : +cur.mine || 0) + (+cur.frac || 0)) * FRAC);
  const worth = down2(cur.price * units / FRAC), nText = u => (u / FRAC).toLocaleString("en-US", { maximumFractionDigits: 4 });
  if (!buy && units > 0 && worth < 0.01) {
    const go = btn(o.halt ? "現在不能賣" : "清掉零頭", () => o.confirmTrade(`清掉 ${stNm(cur)} 的零頭`, [["零頭", `${nText(units)} 股`], ["拿回", usd(0), "total"]], "確認清掉", () => o.send("max")), "bk-go side-sell");
    go.disabled = !!o.halt;
    return h("div", { class: "bk-ticket" }, h("p", { class: "bank-meta" }, `你這支只剩 ${nText(units)} 股，值不到 ${usd(0.01)}，可以直接清掉。`), go);
  }
  const cap = o.halt ? 0 : buy ? down2(o.cash) : Math.min(worth, o.left);
  const min = up2(NUM.casino.stock.fracMin / (o.rate || 1));
  const calc = A => {
    const u = buy ? Math.floor(A / (cur.price * (1 + fee)) * FRAC + 1e-6) : Math.min(units, Math.ceil(A / cur.price * FRAC - 1e-6));
    const gross = down2(cur.price * u / FRAC);
    return { u, net: down2(gross - up2(gross * fee)) };
  };
  const ask = (A, all) => {
    const x = calc(A);
    if (!(x.u > 0)) return;
    o.confirmTrade(`${buy ? "買進" : "賣出"} ${stNm(cur)}（按金額）`, [[buy ? "金額（含手續費）" : "賣出金額", usd(A)], [buy ? "約買到" : "約賣掉", `${nText(x.u)} 股`], ["股價", usd(cur.price)],
      buy ? null : ["賣到的美金", o.backText], buy ? null : ["拿回（約）", usd(x.net), "total"]], buy ? "確認買進" : "確認賣出", () => o.send(all ? "max" : A));
  };
  return ticketBox({
    side: buy ? "buy" : "sell", state: o.state, unit: "美元", dec: 2, max: Math.max(0, cap), step: 100, start: "",
    chips: [100, 1000, 10000].map(n => [`${SYM}${fmt(n)}`, n]).concat([buy ? ["全部美金", down2(o.cash)] : ["全賣", worth, true]]),
    why: A => (!A || o.halt ? "" : buy && A > o.cash ? CAS_FXA.poorFx.split("{cur}").join("美金").split("{n}").join(usd(o.cash)) : buy && A < min ? `照金額買最少 ${usd(min)}。` : !(calc(A).u > 0) ? "金額太小，連萬分之壹股都買不到。" : !buy && A > worth ? `你這支能賣的只值約 ${usd(worth)}。` : !buy && A > o.left ? `今天還能賣約 ${usd(o.left)}。` : ""),
    rows: A => { const x = A && !o.halt ? calc(A) : null; return [["股價", usd(cur.price)], [buy ? "約買到" : "約賣掉", x ? `${nText(x.u)} 股` : "—", "total"], x && !buy ? ["拿回（約）", usd(x.net)] : null, buy ? ["帳戶裡的美金", usd(o.cash), "note"] : ["能賣的約值", usd(worth), "note"]]; },
    goText: A => (o.halt ? (buy ? "現在不能買" : "現在不能賣") : A ? `${buy ? "買進" : "賣出"} ${usd(A)}` : "先填金額"),
    onGo: (A, all) => !o.halt && ask(A, !buy && all && A === worth),
  });
}

// o = { side, mode, halt, haltWhy, seg, confirmTrade, act, fee（手續費率）}
export function usdSpot(v, S, cur, o) {
  const { side, mode, halt, seg } = o, buy = side === "buy", W = wallet(v, S), free = cur.free != null ? cur.free : cur.mine, rate = (S.fxa && S.fxa.rate) || 0;
  const twdPay = buy && W.pay === "twd", K = W.k * (twdPay ? 1 + quietPct(S) / 100 : 1); // 用籌碼付、匯率沒有新報價：價差比較大，估的時候算進去
  const unit = W.up(cur.price * K * (1 + o.fee)); // 買壹股要付的（用付的那種錢）
  const sellL = S.sellLeft != null && rate > 0 ? down2(S.sellLeft / rate) : Infinity; // 今天還能賣多少（伺服器給籌碼）
  const maxBuy = halt || !(unit > 0) ? 0 : Math.max(0, Math.floor(W.cash / unit + 1e-9));
  const maxSell = halt ? 0 : Math.max(0, Math.min(free, Math.floor(sellL / cur.price)));
  const sumOf = n => {
    if (buy) { const gross = W.up(cur.price * K * n), fee = W.up(gross * o.fee); return { fee, tax: 0, total: W.up(gross + fee) }; }
    const gross = down2(cur.price * n), fee = up2(gross * o.fee);
    return { fee, tax: 0, total: down2(gross - fee) };
  };
  const money = buy ? W.m : usd, backText = backNow(v) ? CAS_FXA_UI.sellBack : "留在外資帳戶";
  const send = data => o.act("stock", Object.assign({ id: cur.id }, data, buy ? { pay: W.pay } : { back: backNow(v) }));
  const ask = (n, sendN) => {
    const x = sumOf(n);
    o.confirmTrade(`${buy ? "買進" : "賣出"} ${stNm(cur)}`, [["股數", `${fmt(n)} 股`], ["股價", usd(cur.price)], x.fee > 0 ? ["手續費（約）", money(x.fee)] : null,
      buy ? ["用什麼付", W.pay === "usd" ? CAS_FXA_UI.payUsd : CAS_FXA_UI.payTwd] : ["賣到的美金", backText],
      buy && W.pay === "twd" ? ["成交", "下壹分鐘換匯後", "warn"] : null,
      twdPay || (!buy && !v.lead && backNow(v)) ? quietRow(S) : null,
      [buy ? "合計要付（約）" : "拿回（約）", money(x.total), "total"]], buy ? "確認買進" : "確認賣出", () => send({ op: side, n: sendN != null ? sendN : n }));
  };
  const st = (UI.bankTicket || (UI.bankTicket = {})), key = `${cur.tk || ""}${cur.id}|${side}|${mode}|${buy ? W.pay : "usd"}`, state = st[key] || (st[key] = {});
  const box = mode !== "amt" ? shareTicket({ side, max: buy ? maxBuy : maxSell, priceText: usd(cur.price), money, sumOf, ask, state })
    : buy && W.pay === "twd" ? amountBox({ side, cur: Object.assign({}, cur, { price: Math.round(cur.price * rate * (1 + quietPct(S) / 100) * 100) / 100 }), halt, cash: v.cash, feeRate: o.fee, confirmTrade: o.confirmTrade, state, bankDo: (a, d) => o.act(a, Object.assign({}, d, { pay: "twd" })) })
      : usdAmount({ cur, buy, fee: o.fee, halt, cash: W.cash, left: sellL, rate, state, backText, confirmTrade: o.confirmTrade, send: A => send({ op: buy ? "buyAmt" : "sellAmt", amt: A }) });
  const why = halt ? o.haltWhy : mode !== "amt" && buy && maxBuy < 1 ? (W.pay === "usd" ? `美金不夠：壹股要 ${usd(unit)}。可以改用籌碼付，或先到外匯的現貨換美金。` : `籌碼不夠：壹股約 ${fmt(unit)}。`) : mode !== "amt" && !buy && maxSell < 1 ? (free ? "今天賣出的額度用完了，明天再賣。" : "你沒有可以賣的股數。") : "";
  return [
    seg([["buy", "買進"], ["sell", "賣出", !(free || cur.frac)]], side, k => { UI.bankSide = k; rerender(); }, "side"),
    buy ? payPick(seg, v, S) : backRow(seg, v, S),
    unitRow(seg(UNIT_TABS, mode, k => { setTradeMode(k); rerender(); }, "unit")),
    box,
    why ? h("p", { class: "bank-why" }, why) : null,
    h("p", { class: "bank-meta sm" }, buy ? `買 1 股要 ${W.m(unit)}${W.pay === "twd" ? " 籌碼（照現在匯率估）" : ""}。` : twdNote(cur) ? `壹股${twdNote(cur)}。` : "")];
}

// ---------- 掛單 ----------
// o = { form, limit（現在不能掛的原因）, seg, confirmTrade, act, fee, kinds（種類名）, until, note }
export function usdOrder(v, S, cur, o) {
  const f = o.form, k = f.okind, buy = k === "buy", W = wallet(v, S), free = cur.free != null ? cur.free : cur.mine;
  const per = px => px * W.k * (1 + o.fee) * (W.pay === "twd" ? 1.01 : 1); // 用籌碼付多鎖 1%
  const lockOf = (px, n) => W.up(per(px) * n);
  const why = (px, n) => o.limit || (!px || !n ? "" : k === "sell" && px <= cur.price ? `賣的價要比現價（${usd(cur.price)}）高，現在就想賣請用「現股」。` : k !== "sell" && px >= cur.price ? `${buy ? "買" : "停損"}的價要比現價（${usd(cur.price)}）低，現在就想買請用「現股」。`
    : buy ? (lockOf(px, n) > W.cash ? (W.pay === "usd" ? "美金不夠鎖。" : "籌碼不夠鎖。") : "") : n > free ? "你沒有那麼多股可以鎖。" : "");
  const lockText = (px, n) => (buy ? W.m(lockOf(px, n)) + (W.pay === "twd" ? " 籌碼" : "") : `${fmt(n)} 股`);
  return [
    o.seg([["buy", "限價買"], ["sell", "限價賣", !free], ["stop", "停損賣", !free]], k, x => { f.okind = x; f.opx = ""; rerender(); }, "kind bk-kinds bk-order"),
    buy ? payPick(o.seg, v, S, W.pay === "usd" ? "掛的時候先鎖住美金。" : "掛的時候先鎖住籌碼（多鎖 1%），成交時換匯，多的退回、不夠就少買。", true) : backRow(o.seg, v),
    orderTicket({ kind: k, state: f, price: cur.price, why, maxN: px => (buy ? (px > 0 ? Math.max(0, Math.floor(W.cash / per(px))) : 0) : free),
      rows: (px, n) => [["現價", usd(cur.price)], [buy ? "會先鎖住（約）" : "會先鎖住", px && n ? lockText(px, n) : "—", "total"], ["有效", o.until, "note"]],
      onGo: (px, n) => o.confirmTrade(`掛單：${o.kinds[k]} ${stNm(cur)}`, [["價格", usd(px)], ["股數", `${fmt(n)} 股`], ["先鎖住", lockText(px, n), "total"], ["有效", o.until]], "確認掛單",
        () => o.act("stock", Object.assign({ op: "order", id: cur.id, kind: k, px, n }, buy ? { pay: W.pay } : { back: backNow(v) }))) }),
    h("p", { class: "bank-meta sm" }, o.note)];
}
// 掛著的單：美股寫美金。鎖住什麼：用籌碼付的鎖籌碼，用美金付的鎖美金
export const orderPx = (o, v, fp) => (isUsd(o) ? usd(v) : fp(v));
export const orderLock = (o, other) => (isUsd(o) && o.kind === "buy" ? (o.pay === "twd" ? `鎖 ${fmt(o.lock)} 籌碼` : o.lockUsd ? `鎖美金 ${usd(o.lockUsd)}` : `鎖美金約 ${usd(o.px * o.n)}`) : isUsd(o) && o.back ? `${other}・賣了換回籌碼` : other);

// ---------- 槓桿 ----------
// 開倉用哪種錢算保證金。cur.price 照舊拿來畫價格；size 用那種錢算股數、部位、保證金
export function levMoney(v, S, cur, f, seg, base) {
  const chips = [100000, 500000, 1000000, 5000000].map(n => [`${n / 10000} 萬`, n]);
  const bySize = px => (m, lev) => { const z = casLevSizeOf(m, lev, px); return { qty: z.qty, pos: z.notional, mg: z.margin }; };
  const chipMoney = { key: "margin", cash: v.cash, m: base.fmt, p: base.fp, up: Math.ceil, unit: "籌碼", step: 100000, min: 100000, room: r => r, chips, row: null, send: null, short: "錢不夠付保證金。", size: bySize(cur.price) };
  if (!isUsd(cur) || !S.fxa) return chipMoney;
  const rate = S.fxa.rate || 1, inChips = Object.assign({}, chipMoney, { p: usd, size: bySize(Math.round(cur.price * rate * 100) / 100) });
  if (v.lead) return Object.assign(inChips, { row: h("p", { class: "bank-fx-note" }, CAS_FXA_UI.levCopy) });
  if (payNow(v, S) === "twd") return Object.assign(inChips, { row: payPick(seg, v, S, "先排隊換匯，換好才開倉，大約壹到兩分鐘。賺賠進美金。"), send: { pay: "twd" } });
  const bal = Math.floor(S.fxa.usdBal), min = Math.ceil(100000 / rate);
  if (f.marginUsd == null) f.marginUsd = 1000;
  return { key: "marginUsd", cash: bal, m: usd, p: usd, up: up2, unit: "美元", step: 100, min, room: r => (Number.isFinite(r) ? Math.floor(r / rate) : r),
    chips: [1000, 5000, 20000, 100000].map(n => [`${SYM}${fmt(n)}`, n]), row: payPick(seg, v, S, CAS_FXA_UI.levUsd), send: { pay: "usd" },
    short: CAS_FXA.poorFx.split("{cur}").join("美金").split("{n}").join(usd(S.fxa.usdBal)),
    size: (m, lev) => { const qty = Math.max(0, Math.floor(m * lev / cur.price + 1e-9)), pos = up2(qty * cur.price); return { qty, pos, mg: up2(pos / lev) }; } };
}
// 部位卡：美金的部位全寫美金；籌碼算的美股單（改制前開的、帶單帳戶的）保證金和賺賠是籌碼、價格是美金
export function posMoney(p, st, base) {
  if (isUsd(p)) return { m: usd, p: usd, close: { back: sellBack() }, note: null };
  const price = p.legacy || isUsd(st) ? usd : base.fp;
  return { m: base.fmt, p: price, close: null, note: p.legacy ? h("p", { class: "bank-hold-info" }, CAS_FXA_UI.levOld) : null };
}
// 平倉確認框：回傳 [標題, 幾行, 按鈕的字]，直接攤開給 confirmTrade（12-08 玩家：「按平倉以為會再確認，結果壹按就賣了」；外匯的平倉、股票的買賣本來就有確認框，只有這顆沒有）。
//   P 是 posMoney 的結果（金額、價格怎麼寫）；price 是現價。美金部位多壹行：拿回的美金換回籌碼還是留著。
export function closeAsk(p, P, price) {
  const U = CAS_FXA_UI, long = p.side === "long", roi = p.margin > 0 ? p.pnl / p.margin * 100 : 0, sg = p.pnl > 0 ? "+" : p.pnl < 0 ? "−" : "";
  return [U.closeTitle, [[U.closeStock, stNm({ id: p.sid, name: p.name })], [U.closePos, `${long ? "做多" : "放空"} ${p.lev}×・${(Number(p.n) || 0).toLocaleString("en-US")} 股`], [U.closePx, `${P.p(p.entry)} → ${P.p(price)}`],
    [U.closePnl, `${sg}${P.m(Math.abs(p.pnl))}（${sg}${Math.abs(roi).toFixed(1)}%）`, p.pnl < 0 ? "warn" : null], [U.closeAt, U.closeAtV], [U.closeGet, U.closeGetV],
    isUsd(p) ? [U.closeBack, sellBack() ? U.closeBackOn : U.closeBackOff, sellBack() ? null : "warn"] : null], U.closeOk];
}
// 有美金部位時，平倉要不要換回籌碼
export const posBackRow = (seg, ps, S) => (ps.some(isUsd) ? sellBackRow(seg, S, CAS_FXA_UI.backClose) : null);
