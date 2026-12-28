// ================================================================
//  股票的槓桿、放空、當沖、信用等級（11-14，規劃 docs/規劃/經濟/經濟體系規劃/README.md 2.8b、2.8d、2.8e、2.8f、2.8j）。
//  規則先做、還沒接到伺服器和畫面：這個檔是純函式，「今天」「現在幾點」「價格怎麼拿」都從參數來，不碰資料庫和 DOM。
//  不改 stock/out.js、stock/in.js：價格從 house.stk（台股、美股）和 house.sin（館內五家店）讀，或由呼叫的人給壹個 src（見下）。
//
//  一筆部位（w.lev.pos 的壹項）：
//    { no, id, mk "in"｜"tw"｜"us", side "long"｜"short", lev 倍數, qty 股數, entry 開倉價, notional ＝ qty × entry, margin 保證金,
//      fee 開倉時付的手續費和利息, day 開倉的遊戲日, at 開倉的毫秒, chk 已檢查到第幾個價, px 最後看到的價 }
//  錢怎麼動（守恆，shared/casino/book.js）：
//    開倉：保證金從籌碼搬到 w.lev.hold（錢還是玩家的，記帳算在 bkHeld）；手續費＋利息搬進博物館資金。對手盤沒動。
//    平倉：損益 ＝ 做多 (平倉價 − 開倉價) × 股數；放空 ＝ (開倉價 − 平倉價) × 股數。賠最多賠保證金（不欠莊家、不欠已知世界）。
//      館內股（mk "in"）：對手盤是莊家（casHouseMove "stockLev"）；莊家付的賺、收的賠，壹天的淨賠付算進全館壹天淨賣出上限（規劃 2.8b）。
//      台股（mk "tw"）：對手盤是海外（賺＝casMint "stockLevWin"，賠＝casBurn "stockLevLoss"）；期望值 0，手續費和利息是搬進博物館資金，不是 burn。
//      美股（mk "us"）：跟台股一樣（對手盤是海外）；11-14 翊文決定開放做多、放空，倍數照信用解鎖，部位上限同台股（maxLev.us ＝ 5）。
//      行情落後安全閥（11-14）：台股、美股這檔真實行情落後超過 NUM.casino.stockLev.maxLagMin 分鐘（或這段沒抓到真實價），暫停「新開」槓桿單；已開的部位、平倉、停損停利、強平照常。
//    壞帳（價格跳過強平價、賠超過保證金的那壹段）：沒有人付，只記 house.act.levBadDebt（次數／金額，不是錢）。
//  強制平倉：保證金加浮動損益剩不到原本的 forcePct%（50%），在「第壹個碰到的價」平倉（跳空穿過就用跳空後的價，不是強平價）。
//  當沖：壹律當天結束。市場收盤（台股 13:30、館內 23:30）或日子過了還沒平的，用那天最後壹個價自動平倉（casLevSweep）。
//  信用等級：信用點（w.lev.cr.pts）÷ 5，最高 10 級；只放大本金上限（決定 0157：以前是部位上限）和壹天淨賺上限，不改倍數和手續費。
//
//  價格來源 src（casLevSrc 用莊家的資料做壹個；測試可以自己給）：
//    src.now(id)             → { px 現在的價, idx 現在是第幾個價（跟 path 同壹套編號）, open 現在能交易嗎 }
//    src.path(id, day, from) → day 那天第 from+1 個價起、到「現在」（今天）或「收盤」（以前的日子）的價（陣列，不含未來；不知道就空陣列）
//    src.close(id, day)      → day 那天最後壹個價，不知道給 null
//
//  接線的人看這裡（還沒接）：
//    停損、停利（11-14）：開倉帶 stop、take（價，可不給）；之後 op "levset"（pid 或 no、stop、take）→ casLevSet。掃描時第壹個碰到的價就平倉（跳空穿過用跳空後的價，跟強平壹樣）。
//    開單／平倉 op："open" → casLevOpen(w, house, args, day, t)；"close" → casLevClose(w, house, no, day, t)。
//    每次碰到錢包、換日「之前」（casStockTwSettle／casStockUsSettle／casInRoll 之前）叫 casLevSweep(w, house, day, t)：先強平、再把收盤的自動平倉。
//    畫面：casStockLevView(w, house, day, t)。
// ================================================================
import { NUM } from "../core/config.js";
import { casCreditLevel } from "./credit.js";
import { casTradeLog } from "./trade_log.js";
import { casCount, casHouseCover, casHouseMove, casPoolGain, casWorldIn, casWorldOut } from "../casino/book.js";
import { gsLevBook, gsLevClose, gsLevOk, gsLevSrc, gsLevTrade, gsNameOf } from "./grp.js";
import { casFill, casNum, casPx } from "../casino/core.js";
import { gbCollect, gbLend, gbSplitOn } from "../world/core.js";
import { CAS_STOCK_LEV } from "./lev_text.js";
import { IN_IDS, casInAdvance, casInHouseFix, casInIdx, casInPrice, casInSecret, casInSeriesR } from "./in.js";
import { casFeeText, casStockDivPx, casStockDivTaxPct, casStockFeePct, casStockHeld, casStockHouseFix, casStockIdHalt, stBuyCost, stCents, stPx } from "./out.js";
import { TW_IDS, US_IDS, mkLen, twIdx, usIdx } from "./tw.js";
import { FX_IDS, fxIdx, fxNextReal, fxOpenDay, fxPair, fxStaleLong, fxStaleText } from "./fx.js";
import { IN_STOCKS } from "./in_text.js";
import { OUT_STOCKS } from "./text.js";
import { casFxaFix, casFxaOn, fxaGet, fxaSpend } from "./fxa_wallet.js";
import { CAS_FXA } from "./fxa_text.js";
import { FXA_FILL, casFxaQueue } from "./fxa.js";
import { casFxaUsd, fxaIsAcct, fxaUsdText, fxaUsdArg, fxaMs, fxaFxNow, fxaUsdRate, fxaUsdRateAt, fxaChips, fxaFeeToPool, fxaUnswap, fxaUsAt, fxaUsMin } from "./fxa_us.js";
import { casFxaMigWallet } from "./fxa_mig.js";
import { CAS_FXA_US } from "./fxa_us_text.js";

const lqP = stPx; // 價：小數兩位（決定 0108）；股數、保證金、損益是整數
const lqBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const lqN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const lqDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const lqT = t => t != null && Number.isFinite(+t);
const LQ_XL_MAX = 200, LQ_XL_DAYS = 40; // 平掉的單記幾筆、記幾天（除權息事件抓最近一個月，functions/stock/div.js）
// 留倉單平掉時，股價比前一個交易日最後的價跌超過 LQ_JUMP %：可能是分割消息還沒到。台股一天最多跌 10%，1 拆 1.25 會掉 20%，平常的漲跌碰不到。
//  帶單基金的帳戶這樣平過：申購、贖回、跟單轉基金、經理人撥錢進去，等伺服器抓到那支股票的除權息資料（每小時一次），最久 LQ_WAIT_MS（翊文 12-23「大跳動才等」）
const LQ_JUMP = 15, LQ_WAIT_MS = 65 * 60 * 1000;
export function casLevExWait(S, house, t) {
  if (!S || !lqBox(S.exW) || !lqT(t)) return false;
  const H = casStockHouseFix(house).div, failed = Array.isArray(H.failed) ? H.failed : [];
  return Object.entries(S.exW).some(([id, at]) => +at > 0 && +t < +at + LQ_WAIT_MS && !(+H.at > +at && !failed.includes(id)));
}
const lqAdd = (s, n) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const lqC = () => NUM.casino.stockLev;
// 費用照這支的市場（決定 0136）：手續費 casStockFeePct；利息、借券費、當沖稅看 stockLev.byMk，沒寫（館內股、集團股）用預設
const lqFeePct = id => (FX_IDS.includes(id) ? +((NUM.casino.fx.spread || {})[id] || 0) : casStockFeePct(id)); // 外匯：買賣價差（決定 0171）
const lqMk = id => (TW_IDS.includes(id) ? "tw" : US_IDS.includes(id) ? "us" : null);
const lqRate = (id, k) => { if (FX_IDS.includes(id)) return 0; /* 外匯：沒有利息、借券費、當沖稅（還不能留倉） */ const m = lqMk(id), B = lqC().byMk && m && lqC().byMk[m]; return B && B[k] != null ? B[k] : k === "taxPct" ? 0 : lqC()[k]; };
// 規則那段字裡的費用和限制，全部讀設定（決定 0136；以前寫死 0.5%、0.15%、0.3%、壹天 3 筆、等 15 分鐘，早就跟設定不一樣了）
export function casLevCostText() {
  const C = lqC(), tw = casLevRates(TW_IDS[0]), us = casLevRates(US_IDS[0]), df = casLevRates("in"), grp = casLevRates("grp"), p = v => +(v * 100).toFixed(4) + "%", fee = v => casFeeText(+(v * 100).toFixed(4));
  return `手續費（買賣各收）：台股 ${fee(tw.fee)}、美股 ${fee(us.fee)}、館內股 ${fee(df.fee)}、集團股 ${fee(grp.fee)}。做多另收借的錢每天的利息：台股、美股 ${p(tw.interest)}，館內股和集團股 ${p(df.interest)}；放空另收借券費：台股、美股 ${p(tw.borrow)}，館內股和集團股 ${p(df.borrow)}。` + (tw.tax > 0 ? `台股平倉另收當沖證交稅 ${p(tw.tax)}（進公共機構的稅收）。` : "") + (C.opensDay > 0 ? `壹天最多開 ${C.opensDay} 筆。` : "壹天開幾筆不限。") + (C.coolMin > 0 ? `同壹檔平倉後要等 ${C.coolMin} 分鐘。` : "平倉後馬上可以再開。");
}
export const casLevRates = id => ({ fee: lqFeePct(id) / 100, interest: lqRate(id, "interestPct") / 100, borrow: lqRate(id, "borrowPct") / 100, tax: lqRate(id, "taxPct") / 100 });

// 這支屬於哪個市場："in" 館內五家店、"tw" 台股、"us" 美股，不認得是 null
export function casLevMarket(id) {
  if (IN_IDS.includes(id)) return "in";
  if (gsLevOk(id)) return "grp"; // 世界集團的股票（決定 0124）：莊家當對手盤，槓桿單照現股推價
  if (TW_IDS.includes(id)) return "tw";
  if (US_IDS.includes(id)) return "us";
  if (FX_IDS.includes(id)) return "fx";
  return null;
}
// 價的字：外匯寫真實匯率（遊戲價 ÷ scale），股票照舊（12-04 美術統籌：錯誤訊息寫遊戲價，玩家看的是匯率）
const lqPxW = (id, px) => { const P = fxPair(id); if (!P) return casFxaUsd(id) ? fxaUsdText(stCents(px)) : casPx(px); const d = String(P.scale).length - 1; return (px / P.scale).toFixed(d); };
// 外匯的字（12-04 美術統籌：外匯別叫每股）：每股 → 匯率、手續費 → 價差、收盤了 → 到 05:00 換日了
const lqFxTxt = (id, t) => (fxPair(id) ? t.split("每股 ").join("匯率 ").split("手續費").join("價差").split("收盤了").join("到 05:00 換日了") : t);
const lqName = id => { if (gsLevOk(id)) return gsNameOf(id); if (fxPair(id)) return fxPair(id).name; const d = IN_STOCKS.find(s => s.id === id) || OUT_STOCKS.find(s => s.id === id); return d ? d.name : id; };

// 鎖住的籌碼保證金（美金槓桿的保證金是美分，不算在這裡）
const lqHeld = S => S.pos.reduce((a, p) => a + (p.cur === "USD" ? 0 : p.margin), 0);
// 美股改用美金：錢包第一次碰到時搬家（決定 0177）
const lqMig = (w, house, day) => { if (casFxaOn() && house) { casStockHouseFix(house); casFxaMigWallet(w, house, day); } };
// 要照匯率換算的美股部位（美金槓桿、帳戶裡的美股槓桿）：換成 ms 那一分鐘的匯率（不給就用即時的）
function lqFxAt(house, pos, ms) {
  if (!(pos.cur === "USD" || pos.fxcv)) return;
  const r = ms == null ? fxaUsdRate(house) : fxaUsdRateAt(house, ms);
  if (r > 0) { pos.fx = r; if (pos.fxcv) pos.cv = r; }
}
// ---------- 補欄位 ----------
export function casLevFix(w, day) {
  if (!lqBox(w.lev)) w.lev = { pos: [], seq: 0, hold: 0, opens: { day: null, n: 0 }, last: {}, net: { day: null, n: 0 }, gain: 0, fee: 0, cr: { pts: 0, day: null, ok: null, late: null }, notes: [] };
  const S = w.lev;
  // 就地補（不換物件：呼叫的人手上拿著的 pos 還是同壹個）
  S.pos = (Array.isArray(S.pos) ? S.pos : []).filter(lqBox).map(p => Object.assign(p, {
    no: lqN(p.no), mk: casLevMarket(p.id), side: p.side === "short" ? "short" : "long", lev: Math.max(1, lqN(p.lev)), qty: lqN(p.qty), entry: lqP(p.entry), notional: lqN(p.notional),
    margin: lqN(p.margin), fee: lqN(p.fee), day: lqDay(p.day) ? p.day : null, at: p.at == null ? null : lqN(p.at), chk: p.chk === -1 ? -1 : lqN(p.chk) /* -1＝這天還沒看過任何價（留倉換日）；整理成 0 會漏掉開盤第一個價 */, peg: lqN(p.peg), px: lqP(p.px) || lqP(p.entry), stop: lqP(p.stop) || null, take: lqP(p.take) || null }))
    .filter(p => p.mk && p.qty > 0 && p.entry > 0 && p.margin > 0 && p.day);
  for (const p of S.pos) { if (p.hold) { p.hold = true; p.cd = lqDay(p.cd) ? p.cd : p.day; p.pend = p.pend === "liq" || p.pend === "stop" || p.pend === "take" ? p.pend : null; } else { delete p.hold; delete p.cd; delete p.pend; } } // 留倉的欄位只有留倉單有
  S.seq = lqN(S.seq);
  S.hold = lqHeld(S); // 永遠由部位算出來，不會對不上
  for (const k of ["gainUsd", "feeUsd"]) if (S[k] !== undefined) S[k] = Number.isFinite(+S[k]) ? Math.round(+S[k]) : 0;
  if (!lqBox(S.opens)) S.opens = { day: null, n: 0 };
  S.opens.day = lqDay(S.opens.day) ? S.opens.day : null; S.opens.n = lqN(S.opens.n);
  if (!lqBox(S.last)) S.last = {};
  for (const k of Object.keys(S.last)) { if (casLevMarket(k) && lqN(S.last[k]) > 0) S.last[k] = lqN(S.last[k]); else delete S.last[k]; }
  if (!lqBox(S.net)) S.net = { day: null, n: 0 };
  S.net.day = lqDay(S.net.day) ? S.net.day : null; S.net.n = Number.isFinite(+S.net.n) ? Math.floor(+S.net.n) : 0; // 可以是負的
  if (day && S.netOld !== undefined) { // 別的日子的淨賺帳（lqNetOf）：比今天和所有開著部位都舊的日子不會再結算到，丟掉
    const floor = S.pos.reduce((a, p) => { const d = p.hold ? p.cd : p.day; return d < a ? d : a; }, day), old = lqBox(S.netOld) ? S.netOld : {};
    for (const k of Object.keys(old)) if (!lqDay(k) || k < floor || !Number.isFinite(+old[k])) delete old[k]; else old[k] = Math.floor(+old[k]);
    if (Object.keys(old).length) S.netOld = old; else delete S.netOld;
  }
  S.gain = Number.isFinite(+S.gain) ? Math.floor(+S.gain) : 0;
  S.fee = lqN(S.fee);
  if (!lqBox(S.cr)) S.cr = { pts: 0, day: null, ok: null, late: null };
  S.cr.pts = lqN(S.cr.pts); S.cr.day = lqDay(S.cr.day) ? S.cr.day : null; if (S.cr.got !== undefined && !(lqBox(S.cr.got) && lqDay(S.cr.got.day))) delete S.cr.got;
  S.cr.ok = S.cr.ok == null ? null : lqN(S.cr.ok); S.cr.late = S.cr.late == null ? null : lqN(S.cr.late);
  S.owed = (Array.isArray(S.owed) ? S.owed : []).filter(lqBox).map(e => ({ day: lqDay(e.day) ? e.day : null, amt: lqN(e.amt) })).filter(e => e.day && e.amt > 0).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  S.notes = (Array.isArray(S.notes) ? S.notes : []).filter(x => typeof x === "string").slice(-8);
  if (day) casLevCredit(w, day);
  return S;
}
// 莊家：館內股的槓桿＋放空部位合計（曝險上限看這個）。house.lev ＝ { in: 部位合計 }
export function casLevHouseFix(house) {
  if (!lqBox(house.lev)) house.lev = { in: 0, grp: 0 };
  house.lev.in = lqN(house.lev.in); house.lev.grp = lqN(house.lev.grp); // grp：集團股槓桿部位合計（換日歸 0，部位都是當天的）
  return house.lev;
}

// ---------- 信用等級（規劃 2.8b：用「準時」換，不是用「天天來」換） ----------
// 信用點來源：w.loan.ok（準時還款的次數）增加 → 那天 +dayGain；開壹筆本金夠大的槓桿 → +openGain；w.loan.late（逾期的次數）增加 → 每次 −3。壹天合計最多 dayMax（決定 0157）。
// 定存到期、館債到期這兩種沒有現成的計數，由接線的人在事件發生時叫 casLevCreditAdd(w, day)（同壹天只算壹次）。
// 第壹次碰到時把 ok、late 當作起點，之前的不補算（點數從 0 開始）。
// 決定 0157：壹天合計最多 dayMax 點（S.cr.got 記今天加了幾點）；準時那壹類（cr.day）照舊壹天只算壹次，開槓桿每筆都算
export function lqCrGain(S, day, n) {
  const K = lqC().credit;
  if (!lqDay(day) || !(n > 0)) return 0;
  if (!lqBox(S.cr.got) || S.cr.got.day !== day) S.cr.got = { day, n: 0 };
  const add = Math.max(0, Math.min(n, (K.dayMax > 0 ? K.dayMax : n) - S.cr.got.n));
  S.cr.got.n += add; S.cr.pts += add;
  return add;
}
export function casLevCreditAdd(w, day) {
  const S = casLevFix(w), K = lqC().credit;
  if (!lqDay(day) || S.cr.day === day) return 0;
  S.cr.day = day;
  return lqCrGain(S, day, K.dayGain);
}
export function casLevCredit(w, day) {
  const S = w.lev, K = lqC().credit, L = lqBox(w.loan) ? w.loan : {};
  const ok = lqN(L.ok), late = lqN(L.late);
  if (S.cr.ok == null || S.cr.late == null) { S.cr.ok = ok; S.cr.late = late; return S.cr.pts; }
  if (late > S.cr.late) S.cr.pts = Math.max(0, S.cr.pts - K.lateLoss * (late - S.cr.late));
  if (ok > S.cr.ok && lqDay(day) && S.cr.day !== day) { S.cr.day = day; lqCrGain(S, day, K.dayGain); }
  S.cr.ok = ok; S.cr.late = late;
  return S.cr.pts;
}
export const casLevLevel = w => { casLevFix(w); return casCreditLevel(w); }; // 等級怎麼算寫在 stock/credit.js（賣出上限也用它）
const lqScale = level => (100 + lqC().stepPct * level) / 100;
export const casLevPosLimit = level => Math.floor(lqC().posLimit * lqScale(level));
export const casLevProfitCap = level => Math.floor(lqC().profitCap * lqScale(level));
// 信用等級對應的倍數上限（11-14，翊文：「新手 2 倍，信用升級解鎖」）：NUM.casino.stockLev.levByCredit ＝ [[等級, 倍數], …]，取「等級 ≥ 門檻」裡最大的門檻那列
export const casLevCreditCap = level => { let cap = 1; for (const [lv, m] of (lqC().levByCredit || [[0, 5]])) if (level >= lv) cap = m; return cap; };
// 下一個倍數解鎖：{ level 幾級, lev 幾倍 } 或 null（已經是最高）。股票和外匯是兩張表，頂的等級不一樣（股票 levByCredit、外匯 fx.levels），mk 給 "fx" 才是外匯
export const casLevNextUnlock = (level, mk) => { const fx = mk === "fx", cur = fx ? casLevFxCap(level) : casLevCreditCap(level); const nx = ((fx ? NUM.casino.fx.levels : lqC().levByCredit) || []).filter(([lv, m]) => lv > level && m > cur).sort((a, b) => a[0] - b[0])[0]; return nx ? { level: nx[0], lev: nx[1] } : null; };
// 這個市場、這個信用等級最多幾倍：市場上限（maxLev）和信用等級上限（levByCredit）取小的。不給 level ＝ 只看市場
export const casLevMaxLev = (mk, level) => { const m = Math.max(0, lqN((lqC().maxLev || {})[mk])); if (mk === "fx") return level == null ? m : Math.min(m, casLevFxCap(level)); return level == null ? m : Math.min(m, casLevCreditCap(level)); };
// 外匯的倍數照自己的信用分級（決定 0171：NUM.casino.fx.levels）
export const casLevFxCap = level => { let cap = 1; for (const [lv, m] of (NUM.casino.fx.levels || [[0, 20]])) if (level >= lv) cap = m; return cap; };

// ---------- 一筆部位的算術（全部用整數比較，沒有浮點的邊界問題） ----------
const lqSide = s => (s === "short" || s === "空" ? "short" : s === "long" || s === "多" ? "long" : null);
// 損益 ＝ 價差（用「分」算）× 股數，四捨五入到整數籌碼（決定 0108：賺賠對稱的四捨五入，不偏玩家也不偏已知世界）
export const casLevPnl = (p, px) => Math.round((p.side === "long" ? stCents(px) - stCents(p.entry) : stCents(p.entry) - stCents(px)) * p.qty / 100 * (p.cv > 0 ? p.cv : 1)); // cv：外匯每一點、每一單位值多少籌碼（決定 0171）；股票是 1
// 部位值多少籌碼（股票 ＝ 股數 × 價；外匯再乘 cv）
const lqNot = (px, qty, cv) => (cv > 0 && cv !== 1 ? Math.ceil(px * qty * cv) : stBuyCost(px, qty));
export const casLevEquity = (p, px) => p.margin + casLevPnl(p, px);
// 碰到強制平倉了嗎：保證金加損益 ≤ 原本保證金的 forcePct%
// 強平線：外匯另訂（NUM.casino.fx.forcePct，數值平衡 12-04 建議 30），其他照股票槓桿
const lqForce = p => (p && p.mk === "fx" && NUM.casino.fx.forcePct > 0 ? NUM.casino.fx.forcePct : lqC().forcePct);
export const casLevHit = (p, px) => casLevEquity(p, px) * 100 <= p.margin * lqForce(p);
// 強制平倉價（顯示用）：做多是「碰到就平倉」的最高價，放空是最低價
export function casLevLiqPx(p) {
  const f = lqForce(p) / 100, hit = c => casLevHit(p, c / 100), e = stCents(p.entry), uq = p.qty * (p.cv > 0 ? p.cv : 1); // 用「分」找（價是小數兩位）；外匯的單位要乘 cv
  if (p.side === "long") { let x = Math.floor(e - f * p.margin / uq * 100); while (x + 1 < e && hit(x + 1)) x++; while (x > 0 && !hit(x)) x--; return Math.max(0, x) / 100; }
  let x = Math.ceil(e + f * p.margin / uq * 100); while (x - 1 > e && hit(x - 1)) x--; while (!hit(x)) x++;
  return x / 100;
}
// 維持率（%）：保證金加損益 ÷ 原本的保證金。開倉是 100，到 forcePct（50）強平
export const casLevMaint = (p, px) => Math.round(casLevEquity(p, px) / p.margin * 100);
// 停損、停利（11-14，規劃 2.8j）：p.stop、p.take 是價（沒設是 null）。做多：跌到 stop 以下停損、漲到 take 以上停利；放空相反。
// 碰到的判斷全用整數比較。同壹個價同時碰到強平和停損（跳空穿過兩個），算強平（最壞的那個說法），成交價都一樣是那個價
export function casLevTrig(p, px) {
  if (casLevHit(p, px)) return "liq";
  const L = p.side === "long";
  if (p.stop > 0 && (L ? px <= p.stop : px >= p.stop)) return "stop";
  if (p.take > 0 && (L ? px >= p.take : px <= p.take)) return "take";
  return null;
}
// 盤中檢查：給壹串價（開倉之後依序的價），回傳第壹個碰到強平的 { hit: true, k, px }，沒有就 { hit: false }。跳空穿過就是跳空後的那個價
export function casLevCheck(p, path) {
  for (let k = 0; k < (path || []).length; k++) { const why = casLevTrig(p, path[k]); if (why) return { hit: true, k, px: path[k], why }; }
  return { hit: false };
}

// ---------- 價格來源：用莊家的資料做 src ----------
// 館內五家店：idx ＝ 第幾個 15 分鐘價（0 ＝ 05:00）；台股、美股：idx ＝ 距離開盤那壹刻的分鐘（跟 house.stk.tw／us 的 ser 同壹套）
export function casLevSrc(house, day, t, secret = casInSecret()) {
  casInAdvance(house, day, t, secret); // 館內股的價是推出來的：先推到現在（還沒換日就把昨天走完）
  const SH = casStockHouseFix(house), IH = casInHouseFix(house), C = NUM.casino.stockIn;
  const arrOf = (mk, id, d) => { // 台股、美股 d 那天盤中每分鐘的價：{ arr, from }
    const T = SH[mk];
    if (T && T.day === d && T.ser && Array.isArray(T.ser[id]) && T.ser[id].length) return { arr: T.ser[id], from: lqN(T.from) };
    if (T && T.past && T.past[d] && Array.isArray(T.past[d][id])) return { arr: T.past[d][id], from: lqN(T.pastFrom && T.pastFrom[d]) };
    const old = mk === "us" && house._usOld ? house._usOld[d] : null; // 另存的舊日子（fxa_keep.js）
    if (old && Array.isArray(old.past[id])) return { arr: old.past[id], from: lqN(old.from) };
    return null;
  };
  const inSer = id => casInSeriesR(IH, IH.open[id], IH.day, id, secret);
  const FXD = house && house._fx && house._fx.days ? house._fx : null; // 外匯每分鐘的價（不存進莊家文件：casFxApply 掛上去的，JSON 不會寫出去）
  const fxSer = (id, d) => (FXD && FXD.days[d] && FXD.days[d].ser && Array.isArray(FXD.days[d].ser[id]) ? FXD.days[d].ser[id] : null);
  const GS = gsLevSrc(house, day, t);
  return {
    now(id) {
      const mk = casLevMarket(id);
      if (mk === "grp") return GS.now(id);
      if (mk === "fx") { // 外匯：今天每分鐘的價，最後一格是現在；週末休市；超過 maxLagMin 分鐘沒新價算落後
        const a = fxSer(id, day), last = a && a.length ? a[a.length - 1] : 0, idx = a && a.length ? a.length - 1 : 0, nowIdx = lqT(t) ? fxIdx(t) : idx;
        return { px: last, idx, open: !!(FXD && fxOpenDay(day) && last > 0), cv: FXD && FXD.cv ? +FXD.cv[id] : 0, lag: a ? Math.max(0, nowIdx - idx) : null, stale: fxStaleLong(FXD, id) };
      }
      if (mk === "in") {
        const pr = casInPrice(house, id, day, t, secret), ready = IH.day === day, idx = casInIdx(t);
        return { px: pr.px, idx: idx === null ? (lqT(t) ? C.ticks - 1 : 0) : idx, open: ready && !pr.halted };
      }
      if (mk === "tw" || mk === "us") {
        const T = SH[mk], a = T && T.day === day && T.ser && Array.isArray(T.ser[id]) ? T.ser[id] : null;
        const m = lqT(t) ? (mk === "tw" ? twIdx(t) : usIdx(t, day)) : null;
        const lg = T && T.day === day && T.lag ? T.lag[id] : null;
        return { px: SH.px[id], idx: a && a.length ? lqN(T.from) + a.length - 1 : lqN(m), open: !casStockIdHalt(house, id, day, t), lag: Number.isFinite(+lg) && lg !== null ? +lg : null, stale: !!(T && T.day === day && T.stale && T.stale[id]) };
      }
      return { px: 0, idx: 0, open: false };
    },
    path(id, d, from) {
      const mk = casLevMarket(id);
      if (mk === "grp") return GS.path(id, d, from);
      if (mk === "fx") { const a = fxSer(id, d); return a ? a.slice(Math.max(0, from + 1)) : []; }
      if (mk === "in") {
        const ser = IH.day === d ? inSer(id) : IH.pre && IH.pre.day === d && IH.pre.open[id] > 0 ? casInSeriesR(IH, IH.pre.open[id], d, id, secret) : null; // 前壹天的開盤價莊家還記著（IH.pre）；更早的不知道，不編
        if (!ser) return [];
        const upto = d < day ? ser.length - 1 : (lqT(t) ? (casInIdx(t) === null ? ser.length - 1 : casInIdx(t)) : -1);
        return ser.slice(from + 1, upto + 1);
      }
      if (mk === "tw" || mk === "us") {
        const r = arrOf(mk, id, d);
        return r ? r.arr.slice(Math.max(0, from + 1 - r.from)) : [];
      }
      return [];
    },
    close(id, d) {
      const mk = casLevMarket(id);
      if (mk === "grp") return GS.close(id, d);
      if (mk === "fx") { const a = fxSer(id, d); return a && a.length ? a[a.length - 1] : null; }
      if (mk === "in") {
        if (IH.day === d) return inSer(id)[C.ticks - 1];
        if (IH.pre && IH.pre.day === d && IH.pre.open[id] > 0) return casInSeriesR(IH, IH.pre.open[id], d, id, secret)[C.ticks - 1];
        if (lqDay(d) && IH.day === lqAdd(d, 1) && IH.close[id] > 0) return IH.close[id]; // 已經換日：莊家記著前壹天的收盤
        return null;
      }
      if (mk === "tw" || mk === "us") { const r = arrOf(mk, id, d); return r ? r.arr[r.arr.length - 1] : null; }
      return null;
    },
  };
}

// ---------- 停損、停利的設定檢查 ----------
// 價的輸入：沒給／空字串／0／null ＝ 沒設（null）；不是正整數回 undefined（看不懂）
const lqPxArg = v => { if (v == null || v === "" || v === 0 || v === "0") return null; const n = lqP(Number(String(v).replace(/[,，s]/g, ""))); return n >= 0.01 ? n : undefined; };
// 檢查壹組 stop、take（都可以是 null）。ref ＝ 參考價（開倉時是開倉價，之後改是現價）。回傳 null ＝ 合格，不然原因。
// 規則：做多要「停損 < 參考價 < 停利」，放空相反（停利 < 參考價 < 停損）；停損一定要比強制平倉價更靠近參考價（不然會先被強平，等於沒設，直接拒絕）
function lqStopWhy(pos, ref, stop, take) {
  const T = CAS_STOCK_LEV, L = pos.side === "long";
  if (stop === undefined || take === undefined) return T.stopBad;
  if (stop != null && !(L ? stop < ref : stop > ref)) return casFill(L ? T.stopLong : T.stopShort, { px: lqPxW(pos.id, ref) });
  if (take != null && !(L ? take > ref : take < ref)) return casFill(L ? T.takeLong : T.takeShort, { px: lqPxW(pos.id, ref) });
  if (stop != null) { const liq = casLevLiqPx(pos); if (L ? stop <= liq : stop >= liq) return casFill(T.stopLiq, { liq: lqPxW(pos.id, liq) }); }
  return null;
}
const lqStopText = (stop, take, id) => casFill(CAS_STOCK_LEV.stopSet, { stop: stop ? lqPxW(id, stop) : CAS_STOCK_LEV.unset, take: take ? lqPxW(id, take) : CAS_STOCK_LEV.unset });

// ---------- 開倉 ----------
// 開著的部位放了多少本金（保證金）合計：上限算本金，不算部位大小（決定 0157，翊文 11-26）；外匯和其他分開算（決定 0171）。
//  美金槓桿算開倉那一刻換成台幣的 mtwd；用籌碼付、還在排換匯的也算（w 有給的話）
const lqOpenPos = (S, fx, w) => S.pos.filter(p => (p.mk === "fx") === !!fx).reduce((a, p) => a + (p.cur === "USD" ? lqN(p.mtwd) : p.margin), 0)
  + (!fx && w && lqBox(w.fxa) && Array.isArray(w.fxa.q) ? w.fxa.q.filter(q => q && q.k === "lev").reduce((a, q) => a + lqN(q.mtwd), 0) : 0);
const lqCostOf = (side, notional, margin, id) => {
  const fee = Math.ceil(notional * lqFeePct(id) / 100); // 手續費：算部位
  const carry = side === "long" ? Math.ceil((notional - margin) * lqRate(id, "interestPct") / 100) : Math.ceil(notional * lqRate(id, "borrowPct") / 100); // 做多：借的錢的利息；放空：借券費
  return { fee, carry, total: fee + carry };
};
const lqHouseCap = house => (house.bankroll > 0 ? Math.max(lqC().houseFloor, Math.floor(house.bankroll * lqC().houseExposePct / 100)) : 0);
// 現在能開單嗎（不管哪一檔）：回 null ＝ 可以，不然回原因。逾期欠款、錢包是負的都不行
const lqDebtWhy = (w, day) => ((w.chips < 0 || (lqBox(w.loan) && Array.isArray(w.loan.list) && w.loan.list.some(x => lqDay(day) && day > x.due))) ? CAS_STOCK_LEV.debt : null);

// 行情落後安全閥：台股、美股這檔的真實行情落後超過 maxLagMin 分鐘、或這段沒抓到真實價 → 回原因（暫停新開）；否則 null。館內股沒有外面的行情，不受影響
export const casLevLagWhy = nw => {
  if (!nw || (nw.lag == null && !nw.stale)) return null;
  const max = lqN(lqC().maxLagMin);
  return max > 0 && (nw.stale || nw.lag > max) ? casFill(CAS_STOCK_LEV.lag, { n: max }) : null;
};
// args：{ id, side "long"｜"short", lev, qty, stop, take（停損價、停利價，可以不給）}（也收 dir、margin：給 margin 沒給 qty 時，股數 ＝ 保證金 × 倍數 ÷ 價 無條件捨去）。回傳 { ok, pos, lines } 或 { ok:false, reason }
// 給保證金開倉時的整股算法（畫面的確認單也用這個，11-14 測試：畫面以前寫保證金 10 萬、部位 20 萬，伺服器股數要整股，實際只開 6 股、扣 8.64 萬）：
//   股數 ＝ 保證金 × 倍數 ÷ 價 無條件捨去；部位 ＝ 股數 × 價；保證金 ＝ 部位 ÷ 倍數 進位
export function casLevSizeOf(margin, lev, px, cv) {
  const L = Math.floor(+lev), P = lqP(px), M = Math.floor(+margin), c = cv > 0 ? cv : 1;
  const qty = L >= 1 && P > 0 && M > 0 ? Math.floor(M * L * 100 / (stCents(P) * c)) : 0, notional = lqNot(P, qty, c); // 部位 ＝ 股數 × 價，進位到整數籌碼
  return { qty, notional, margin: L >= 1 ? Math.ceil(notional / L) : 0 };
}
export function casLevOpen(w, house, args, day, t, src) {
  lqMig(w, house, day);
  const C = lqC(), T = CAS_STOCK_LEV, A = args || {}, S = casLevFix(w, day);
  src = src || casLevSrc(house, day, t);
  const id = A.id, mk = casLevMarket(id), side = lqSide(A.side || A.dir);
  if (!mk || !side || !lqDay(day)) return { ok: false, reason: T.bad };
  const marketMax = casLevMaxLev(mk), maxLev = casLevMaxLev(mk, casLevLevel(w));
  if (marketMax <= 0) return { ok: false, reason: T.off };
  const lev = Math.floor(+A.lev);
  if (Number.isFinite(lev) && lev > maxLev && lev <= marketMax) { const nx = casLevNextUnlock(casLevLevel(w), mk); return { ok: false, reason: casFill(T.levCredit, { max: maxLev, level: casLevLevel(w), next: nx ? casFill(T.levNext, { level: nx.level, lev: nx.lev }) : "" }) }; }
  if (!Number.isFinite(lev) || lev < 1 || lev > maxLev) return { ok: false, reason: casFill(T.levBad, { max: maxLev }) };
  const nw = src.now(id);
  if (!nw || !nw.open || !(nw.px > 0)) return { ok: false, reason: T.halt };
  if (mk === "tw" && lqT(t) && twIdx(t) >= NUM.casino.stock.tw.noOpenIdx && twIdx(t) <= NUM.casino.stock.tw.len) return { ok: false, reason: T.closeAuction };
  const lagWhy = mk === "in" || mk === "grp" ? null : casLevLagWhy(nw); if (lagWhy) return { ok: false, reason: lagWhy };
  let px = lqP(nw.px);
  let qty = Math.floor(+A.qty);
  const usd = casFxaUsd(id), acct = usd && fxaIsAcct(w), own = usd && !acct; // 美股改用美金（決定 0177）：自己的是美金槓桿；帳戶裡的保證金是籌碼，cv ＝ 即時匯率
  const cv = mk === "fx" ? +nw.cv : acct ? fxaUsdRate(house) || 0 : 1;
  if (mk === "fx" && !(cv > 0)) return { ok: false, reason: T.halt };
  if (acct && !(cv > 0)) return { ok: false, reason: fxStaleText(day, CAS_FXA.stale, "換匯") };
  if (!own) {
    if (!(qty > 0) && A.margin != null) qty = casLevSizeOf(A.margin, lev, px, cv).qty;
    if (!Number.isFinite(qty) || qty <= 0) return { ok: false, reason: T.qtyBad };
  }
  if (mk === "grp") { const dr = gsLevTrade(house, id, side === "long" ? 1 : -1, qty, day, t, { dry: true }); if (!dr.ok) return { ok: false, reason: dr.reason }; px = lqP(dr.px); } // 集團股：成交價 ＝ 推價的均價加半價差（先試算，過了所有檢查才真的推）
  const hold = !!A.hold; // 留倉（docs/規劃/經濟/槓桿留倉規劃.md）：台股、美股照當沖的倍數；外匯另外壓低
  if (hold && !(lqC().hold && lqC().hold.on && (lqC().hold.mks || []).includes(mk))) return { ok: false, reason: T.holdNo };
  if (hold && mk === "fx" && lev > lqN(NUM.casino.fx.holdLev)) return { ok: false, reason: casFill(T.holdLev, { max: lqN(NUM.casino.fx.holdLev) }) };
  if (hold && casLevGapWhy(w)) return { ok: false, reason: casLevGapWhy(w) }; // 跳空的借款還清之前不能開新的留倉（數值平衡 12-04）
  const why = lqDebtWhy(w, day); if (why) return { ok: false, reason: why };
  const opensToday = S.opens.day === day ? S.opens.n : 0;
  if (C.opensDay > 0 && opensToday >= C.opensDay) return { ok: false, reason: casFill(T.opens, { n: C.opensDay }) }; // opensDay 0＝不限（11-19 翊文取消）
  if (lqT(t) && S.last[id] && +t - S.last[id] < C.coolMin * 60000) return { ok: false, reason: casFill(T.cool, { n: Math.max(1, Math.ceil((C.coolMin * 60000 - (+t - S.last[id])) / 60000)) }) };
  if (own) return lqOpenUsd(w, house, S, A, { id, side, lev, hold, px, chk: lqN(nw.idx) }, day, t);
  const notional = lqNot(px, qty, cv), margin = Math.ceil(notional / lev), level = casLevLevel(w), limit = mk === "fx" ? Math.floor(NUM.casino.fx.posLimit * lqScale(level)) : casLevPosLimit(level), used = lqOpenPos(S, mk === "fx", w);
  if (used + margin > limit) return { ok: false, reason: casFill(T.posLimit, { limit: casNum(limit), level, used: casNum(used), add: casNum(margin) }) };
  const H = mk === "in" || mk === "grp" ? casLevHouseFix(house) : null;
  if (H) {
    if (!(house.bankroll > 0)) return { ok: false, reason: T.houseBroke };
    if (H[mk] + notional > lqHouseCap(house)) return { ok: false, reason: T.exposed };
  }
  const cost = lqCostOf(side, notional, margin, id);
  if (hold && mk === "us") { const x = Math.ceil(notional * (+lqC().hold.usFeePct || 0) / 100); cost.fee += x; cost.total += x; } // 美股留倉多收手續費（數值平衡 12-04：不然美股 1 倍做多開倉、過夜都 0 元）
  if (w.chips < margin + cost.total) return { ok: false, reason: casFill(T.poor, { need: casNum(margin + cost.total), margin: casNum(margin), fee: casNum(cost.total) }) };
  // 停損停利可以用 % 給（stopPct、takePct）：照實際成交價（px）算，不用畫面上的價（11-19 翊文：「虧 3% 就賣」實際要是 3%）
  const pctPx = (pct, up) => { const v = +pct; return Number.isFinite(v) && v > 0 ? Math.round(px * (up ? 1 + v / 100 : 1 - v / 100) * 100) / 100 : null; };
  const stop = A.stopPct != null ? pctPx(A.stopPct, side === "short") : lqPxArg(A.stop), take = A.takePct != null ? pctPx(A.takePct, side !== "short") : lqPxArg(A.take);
  const probe = { id, mk, side, entry: px, qty, margin, cv }, sWhy = lqStopWhy(probe, px, stop, take); // 停損停利有問題就整張單不開
  if (sWhy) return { ok: false, reason: sWhy };
  // 成交
  if (mk === "grp") { const rr = gsLevTrade(house, id, side === "long" ? 1 : -1, qty, day, t); if (!rr.ok) return { ok: false, reason: rr.reason }; gsLevBook(house, id, side === "long" ? qty : -qty); }
  w.chips -= margin + cost.total;
  house.budget += cost.total; casCount(house, "levFee", cost.total); // 手續費和利息搬進博物館資金（不是 burn）
  S.seq += 1;
  const pos = { no: S.seq, id, mk, side, lev, qty, entry: px, notional, margin, fee: cost.total, day, at: lqT(t) ? +t : null, chk: lqN(nw.idx), peg: lqN(casStockHouseFix(house).peg.seq), px, stop, take };
  if (mk === "fx") pos.cv = cv;
  if (acct) { pos.cv = cv; pos.fx = cv; pos.fxcv = true; }
  if (hold) { pos.hold = true; pos.cd = day; pos.pd = day; pos.xs = []; } // xs：套過的除權息事件（晚到的要補，見 lqDivAdj）
  S.pos.push(pos); S.hold += margin; S.fee += cost.total;
  S.opens = { day, n: opensToday + 1 };
  if (H) H[mk] += notional;
  casCount(house, "levOpen");
  casTradeLog(w, { d: day, t: +t || 0, id, m: mk === "in" ? "i" : mk === "grp" ? "g" : "o", a: "lo", n: qty, p: px, f: cost.total, y: side === "long" ? "l" : "s", v: lev, mk });
  if (margin >= lqC().credit.openMin) lqCrGain(S, day, lqC().credit.openGain); // 開槓桿也累積信用（決定 0157）
  return { ok: true, pos, cost, lines: [casFill(mk === "fx" ? T.openOkFx : T.openOk, { name: lqName(id), side: side === "long" ? T.long : T.short, lev, qty: casNum(qty), px: lqPxW(id, px), margin: casNum(margin), fee: casNum(cost.total), liq: lqPxW(id, casLevLiqPx(pos)) }) + (stop || take ? " " + lqStopText(stop, take, id) : "")] };
}

// 這個錢包有沒有還沒還清的跳空借款：有回擋下來的理由，沒有回 null（外匯、帶單帳戶、跟單也問這個）
export const casLevGapWhy = w => (lqBox(w && w.loan) && Array.isArray(w.loan.list) && w.loan.list.some(x => x && x.gap) ? CAS_STOCK_LEV.gapDebt : null);

// ---------- 壹天淨賺的帳 ----------
// S.net ＝ 最後結算到的那天 { day, n }；其他天收在 S.netOld { 日子: n }。換日子只換拿哪壹本，不歸零（12-05：留倉單停利落在不同天、
//  交錯結算時，只記壹本的寫法每換壹次就歸零，信用 10 級能拿到上限的 24 倍）
export function lqNetOf(S, d) {
  if (S.net.day === d) return S.net;
  const old = lqBox(S.netOld) ? S.netOld : {};
  if (S.net.day && S.net.n) old[S.net.day] = S.net.n;
  S.net = { day: d, n: Math.floor(+old[d]) || 0 };
  delete old[d];
  if (Object.keys(old).length) S.netOld = old; else delete S.netOld;
  return S.net;
}
const lqNetPeek = (S, d) => (S.net.day === d ? S.net.n : Math.floor(+(lqBox(S.netOld) && S.netOld[d])) || 0);

// ---------- 結算壹筆（平倉、強平、收盤自動平倉共用） ----------
// why："close"｜"liq"｜"stop"｜"take"｜"flat"。回傳 { px, pnl 實際算的損益（含賠到保證金為止、賺有上限）, back 拿回的籌碼, fee 平倉手續費, bad 壞帳, clipped 超過上限沒給的 }
// 留倉跳空賠超過保證金的部分：莊家（或佩佩銀行準備金，決定 0130）先借給玩家、玩家馬上付給外面世界那池，變成壹筆照借款規則的借款
export function lqGapLoan(w, house, S, pos, n, day, t) {
  if (!lqBox(w.loan)) w.loan = { list: [], seq: 0 };
  if (!Array.isArray(w.loan.list)) w.loan.list = [];
  const LC = NUM.casino.loan, GB = gbSplitOn(house), x = { id: (w.loan.seq = lqN(w.loan.seq) + 1), amt: n, owe: Math.ceil(n * (100 + LC.interestPct) / 100), day, due: lqAdd(day, LC.days), at: lqT(t) ? +t : null, gap: 1 };
  if (GB) x.g = 1;
  x.tag = [w.tagK || "", day, pos.id, pos.no, x.id, lqT(t) ? +t : 0, n].join("|"); // 除權息晚到要找得回這筆（跟單小錢包結束會併到本人名下、換編號，所以不能只認 id）
  w.loan.list.push(x);
  w.chips += n;
  if (GB) gbLend(house, n); else { casHouseMove(house, "loan", -n); house.loansOut = lqN(house.loansOut) + n; }
  casWorldIn(w, house, "stockLevLoss", n);
  casCount(house, "levGapLoan", n);
  S.notes.push(casFill(CAS_STOCK_LEV.gapLoan, { name: lqName(pos.id), n: casNum(n), due: x.due.slice(5).split("-").join("/"), owe: casNum(x.owe) }));
  return x.tag;
}
// 把借款的本金減掉最多 most（手續費照剩下的本金算）。分期的借款讀錢包時照期表加總（casLoanFix），所以要一期一期扣。回傳減了多少本金
function lqLoanCut(w, tag, most) {
  const x = tag && lqBox(w.loan) && Array.isArray(w.loan.list) ? w.loan.list.find(y => y.tag === tag) : null, off = x ? Math.min(x.amt, Math.max(0, Math.floor(most))) : 0;
  if (!off) return 0;
  const cut = (s, p) => { const left = s.amt - p; s.owe = left ? left + Math.ceil(Math.max(0, s.owe - s.amt) * left / s.amt) : 0; s.amt = left; };
  if (off >= x.amt) x.owe = x.amt = 0;
  else if (Array.isArray(x.plan) && x.plan.length) {
    const parts = x.plan.map(s => Math.floor(off * s.amt / x.amt)); // 每期照本金比例扣（只扣第一期的話，後面幾期的分期手續費還是照原本的本金算）
    let rest = off - parts.reduce((a, p) => a + p, 0);
    x.plan.forEach((s, i) => { const more = Math.min(rest, s.amt - parts[i]); parts[i] += more; rest -= more; if (parts[i] > 0) cut(s, parts[i]); });
    x.plan = x.plan.filter(s => s.owe > 0);
    x.owe = x.plan.reduce((a, s) => a + s.owe, 0); x.amt = x.plan.reduce((a, s) => a + s.amt, 0); if (x.plan.length) x.due = x.plan[0].due;
  } else cut(x, off);
  if (!x.owe) w.loan.list = w.loan.list.filter(y => y !== x);
  return off;
}
// 小錢包的借款記完就搬到本人名下（copy.js 的 cyMoveLoans），補付的錢卻在小錢包：小錢包這邊找不到的先記在 S.off，搬借款的時候一起抵
export function casLevLoanOffPend(owner, sub, house) {
  const S = sub && sub.lev, list = S && Array.isArray(S.off) ? S.off : [];
  for (const e of list) {
    if (!e) continue;
    const x = lqBox(owner.loan) && Array.isArray(owner.loan.list) ? owner.loan.list.find(y => y.tag === e.tag) : null;
    const left = x ? x.amt : 0, g = x && x.g, off = lqLoanCut(owner, e.tag, Math.min(e.n, Math.max(0, sub.chips)));
    if (off) {
      sub.chips -= off;
      if (g && gbSplitOn(house)) gbCollect(house, off, off); else { casHouseMove(house, "loanBack", off); house.loansOut = Math.max(0, lqN(house.loansOut) - off); }
    }
    // 本人在資料到之前自己還掉的那一段：錢還給本人（不然留在基金裡被持有人分走）。已經付掉的利息不退
    const back = Math.max(0, Math.min(e.n - off, lqN(e.max) - left, sub.chips));
    sub.chips -= back; owner.chips += back;
  }
  if (S) delete S.off;
}
// 消息沒到就平掉、記了跳空借款的單，晚到的補付先抵那筆借款的本金，手續費照剩下的本金算。已經還掉的不追。回傳抵掉多少籌碼
function lqLoanOff(w, house, tag, most) {
  const x = tag && lqBox(w.loan) && Array.isArray(w.loan.list) ? w.loan.list.find(y => y.tag === tag) : null, off = lqLoanCut(w, tag, most); // x 可能整筆抵光、從清單拿掉，先拿著
  if (!off) return 0;
  w.chips -= off;
  if (x.g && gbSplitOn(house)) gbCollect(house, off, off); else { casHouseMove(house, "loanBack", off); house.loansOut = Math.max(0, lqN(house.loansOut) - off); }
  return off;
}
function lqSettle(w, house, S, pos, px, t, why, opts) {
  if (pos.cur === "USD") return lqSettleUsd(w, house, S, pos, px, t, why, opts);
  const T = CAS_STOCK_LEV, C = lqC(), grp = pos.mk === "grp", hp = grp || pos.mk === "in", src = grp ? "gLev" : "stockLev";
  const gsDay = grp && house.gs ? house.gs.day : null;
  if (grp && pos.day === gsDay) { const cpx = gsLevClose(house, pos.id, pos.side === "long" ? pos.qty : -pos.qty, pos.day, gsDay, t); if (why === "close" && cpx > 0) px = lqP(cpx); } // 集團股：今天的部位平倉、強平也推價（強平照第一個碰到的價結算，手動平倉照推價的成交價）；莊家庫存還原
  const raw = casLevPnl(pos, px);
  let eff = Math.max(raw, -pos.margin); // 賠最多賠保證金
  const bad = raw < -pos.margin ? -pos.margin - raw : 0;
  let clipped = 0, owe = 0, capped = false, bank0 = 0;
  const IH = pos.mk === "in" ? casInHouseFix(house) : null;
  const hn = IH && !(IH.net.day > pos.day) ? (IH.net.day === pos.day ? IH.net.n : 0) : null; // 莊家今天的淨賠付；null ＝ 已經是更晚的日子，不算
  const pday = pos.hold && lqDay(pos.cd) ? pos.cd : pos.day; // 留倉：算在平倉那天
  if (eff > 0) {
    // 壹天淨賺上限（跟信用有關）
    const cap = casLevProfitCap(casLevLevel(w)); // 先問等級（casLevFix 會整理帳），再拿那天的帳
    let room = Math.max(0, cap - lqNetOf(S, pday).n);
    // 館內股：莊家壹天淨賠付上限（規劃 2.8a 第 7 條，跟股票的賣出共用壹個數）。H.net 已經是更晚的日子（換日後才結算）就不算
    capped = eff > room; bank0 = Math.max(0, Math.floor(house.bankroll)); clipped = Math.max(0, eff - room); eff = Math.min(eff, room); // 自己的壹天淨賺上限：多的不給
    if (grp) { // 集團股：莊家不夠付先跟博物館資金借（決定 0122 同壹個函式），還不夠就少給（沒有隔天補發）
      const bank = Math.max(0, Math.floor(house.bankroll)); if (eff > bank) { const cv = casHouseCover(house, NUM.casino.gstock.cover.pct, NUM.casino.gstock.cover.max); cv.take(eff - bank); }
      const bank2 = Math.max(0, Math.floor(house.bankroll)); if (eff > bank2) { clipped += eff - bank2; eff = bank2; }
    }
    if (hn !== null) { // 莊家壹天淨賠付上限：多的不是不給，記成欠條，之後的日子有空間再補發（11-14，翊文：隔天補發）
      const hroom = house.bankroll > 0 ? Math.max(0, Math.floor(house.bankroll * NUM.casino.stock.netSellPct / 100) + NUM.casino.stock.netSellFlat - hn) : 0;
      owe = Math.max(0, eff - hroom); eff = Math.min(eff, hroom); clipped += owe;
      if (owe > 0) { const e = S.owed.find(x => x.day === pos.day); if (e) e.amt += owe; else S.owed.push({ day: pos.day, amt: owe }); S.owed.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)); }
    }
  }
  const before = lqNetOf(S, pday).n;
  lqNetOf(S, pday).n += eff;
  if (hn !== null) IH.net = { day: pos.day, n: hn + eff };
  // 錢：先把保證金放回籌碼，再跟對手盤算損益，最後扣平倉手續費
  w.chips += pos.margin;
  if (eff > 0) { if (hp) { casHouseMove(house, src, -eff); w.chips += eff; } else casWorldOut(w, house, "stockLevWin", eff, NUM.casino.world); }
  else if (eff < 0) { if (hp) { casHouseMove(house, src, -eff); w.chips += eff; } else casWorldIn(w, house, "stockLevLoss", -eff); }
  const equity = pos.margin + eff, feeDue = Math.ceil(lqNot(px, pos.qty, pos.cv) * (lqFeePct(pos.id) + (pos.hold && pos.mk === "us" ? +lqC().hold.usFeePct || 0 : 0)) / 100), fee = Math.min(feeDue, Math.max(0, equity));
  w.chips -= fee; house.budget += fee; casCount(house, "levFee", fee);
  // 當沖證交稅（決定 0136，台股 0.15%：平倉的部位金額 × 稅率，無條件進位、最少 1；美股、館內股、集團股沒有）：從剩下的保證金扣，扣不到就少收，進公共機構的稅收
  // 留倉單照壹般證交稅 0.3%（決定 0172）
  const taxRate = pos.hold && pos.mk === "tw" ? +lqC().hold.twTaxPct || 0 : lqRate(pos.id, "taxPct"), taxDue = taxRate > 0 ? Math.max(1, Math.ceil(lqNot(px, pos.qty, pos.cv) * taxRate / 100)) : 0, tax = Math.min(taxDue, Math.max(0, equity - fee));
  if (tax > 0) { w.chips -= tax; casPoolGain(house, "gov", "stockTax", tax); casCount(house, "levTax", tax); }
  const back = equity - fee - tax;
  let loanId = null;
  if (bad > 0 && pos.hold && !hp) loanId = lqGapLoan(w, house, S, pos, bad, pday, t); // 留倉跳空賠超過保證金：記成借款（翊文 12-04「照借款規則」）
  else if (bad > 0) casCount(house, "levBadDebt", bad);
  if (IH) { const H = casLevHouseFix(house); H.in = Math.max(0, H.in - pos.notional); }
  if (grp && pos.day === gsDay) { const H = casLevHouseFix(house); H.grp = Math.max(0, H.grp - pos.notional); }
  S.pos = S.pos.filter(p => p !== pos);
  S.hold = lqHeld(S);
  S.gain += eff - fee - tax - pos.fee; S.fee += fee;
  if (lqT(t)) S.last[pos.id] = +t;
  casCount(house, "levClose");
  const sideW = pos.side === "long" ? T.long : T.short;
  lqKeep(S, pos, { px, end: pday, paid: raw < 0 && pos.hold ? raw : eff, f: fee + tax, fd: feeDue + taxDue, before, cap: casLevProfitCap(casLevLevel(w)), pd: opts && opts.stale ? pos.pd : pday, other: { raw: grp && capped ? Math.min(raw, Math.max(eff, bank0)) : capped ? raw : eff + owe, paid: eff > 0 ? eff + owe : eff, src: hp ? src : null }, loan: loanId }, t);
  const out = { px, pnl: eff, back, fee, tax, bad, clipped, why };
  casTradeLog(w, { d: pos.day, t: lqT(t) ? +t : 0, id: pos.id, m: pos.mk === "in" ? "i" : pos.mk === "grp" ? "g" : "o", a: "lc", n: pos.qty, p: px, f: fee, x: tax, g: eff - fee - tax - pos.fee, y: pos.side === "long" ? "l" : "s", v: pos.lev, w: why, mk: pos.mk });
  if (why === "liq") S.notes.push(lqFxTxt(pos.id, casFill(T.liqNote, { name: lqName(pos.id), side: sideW, px: lqPxW(pos.id, px), back: casNum(back) })));
  if (why === "stop") S.notes.push(lqFxTxt(pos.id, casFill(T.stopNote, { name: lqName(pos.id), side: sideW, px: lqPxW(pos.id, px), back: casNum(back) })));
  if (why === "take") S.notes.push(lqFxTxt(pos.id, casFill(T.takeNote, { name: lqName(pos.id), side: sideW, px: lqPxW(pos.id, px), back: casNum(back) })));
  if (why === "close" && pos.mk === "fx") S.notes.push(casFill(T.fxCloseNote, { name: lqName(pos.id), side: sideW, px: lqPxW(pos.id, px), back: casNum(back) }));
  if (why === "flat") S.notes.push(lqFxTxt(pos.id, casFill(T.flatNote, { name: lqName(pos.id), side: sideW, px: lqPxW(pos.id, px), back: casNum(back) })));
  if (clipped - owe > 0) S.notes.push(casFill(T.capNote, { over: casNum(clipped - owe) }));
  if (owe > 0) S.notes.push(casFill(T.owedNote, { over: casNum(owe) }));
  S.notes = S.notes.slice(-8);
  out.owed = owe;
  return out;
}

// ---------- 隔天補發（11-14，翊文：館內股賺的超過莊家壹天淨賠付上限，多的記欠條，之後有空間再補發） ----------
// w.lev.owed ＝ [{ day 那筆平倉的日子, amt 還欠多少 }]，舊的在前。欠條是莊家欠玩家的承諾，不是錢：還沒付之前不算玩家的錢（casBookGap 看不到，莊家的錢也還在莊家那邊）。
// 每次碰到錢包叫壹次（casLevSweep 開頭）：只付「日子比今天早」的，從最舊的開始，付到今天的全館淨賠付上限用完、莊家的錢不夠（莊家 ≤ 0 不付）為止，可以只付壹部分。
// 補發的錢算進莊家今天的淨賠付（跟股票賣出共用壹個數），但不算玩家自己的壹天淨賺上限（那個上限在平倉那天算過了）。回傳這次付了多少
export function casLevPayOwed(w, house, day) {
  const S = casLevFix(w), T = CAS_STOCK_LEV;
  if (!S.owed.length || !lqDay(day) || !(house.bankroll > 0)) return 0;
  const IH = casInHouseFix(house), hn = IH.net.day === day ? IH.net.n : (IH.net.day && IH.net.day > day ? null : 0);
  if (hn === null) return 0;
  let room = Math.min(Math.floor(house.bankroll), Math.floor(house.bankroll * NUM.casino.stock.netSellPct / 100) + NUM.casino.stock.netSellFlat - hn), paid = 0;
  for (const e of S.owed) {
    if (!(e.day < day) || room <= 0) continue;
    const n = Math.min(e.amt, room);
    e.amt -= n; room -= n; paid += n;
  }
  S.owed = S.owed.filter(e => e.amt > 0);
  if (paid > 0) {
    casHouseMove(house, "stockLev", -paid); w.chips += paid; IH.net = { day, n: hn + paid };
    S.gain += paid; casCount(house, "levOwedPaid", paid);
    S.notes.push(casFill(T.paidNote, { paid: casNum(paid), left: S.owed.length ? casFill(T.paidLeft, { left: casNum(S.owed.reduce((a, e) => a + e.amt, 0)) }) : "" })); S.notes = S.notes.slice(-8);
  }
  return paid;
}

// 這筆外匯部位有排隊的平倉、而且下一個真的新價出來了嗎（排隊的單在 w.fx.q，shared/stock/fx_trade.js）：{ q, idx, px } 或 null。跨日的不算：換日那一刻就收盤平掉了
function lqFxDue(w, house, pos) {
  if (pos.mk !== "fx" || !lqBox(w.fx) || !Array.isArray(w.fx.q)) return null;
  const q = w.fx.q.find(x => x && x.k === "close" && x.no === pos.no && x.day === (pos.hold ? pos.cd : pos.day)), nx = q && fxNextReal(house && house._fx, pos.id, q.day, q.idx);
  return nx ? { q, idx: nx.idx, px: nx.px } : null;
}

// ---------- 掃描：強制平倉、收盤自動平倉 ----------
// 每次碰到錢包（在換日、casStockTwSettle／casStockUsSettle／casInRoll 之前）叫壹次。價格走過的路（src.path）逐個價檢查，碰到強平就用那個價平倉；
// 然後這支如果已經收盤（今天還沒收盤的不動）、或是日子過了，用那天最後壹個價自動平倉。回傳平掉的 [{ pos, ...結算 }]
// 配股息和槓桿（決定 0112）：槓桿部位一律當天結束（收盤、或換日用那天最後一個價自動平倉），不會跨過除息日，所以不用調整進場價；
// 要是以後開放隔夜部位，除息日要把進場價、停損停利減一個股利、除權日價格除以配股比（不能放在這個 sweep 開頭：換日平倉用的是除息前的價）。
export function casLevSweep(w, house, day, t, src) {
  lqMig(w, house, day);
  const S = casLevFix(w, day), out = [];
  casLevPayOwed(w, house, day);
  lqLate(w, house, S, day, t);
  src = src || casLevSrc(house, day, t);
  for (const pos of S.pos.slice()) {
    lqFxAt(house, pos);
    lqMerge(house, pos);
    if (pos.hold && pos.mk !== "in" && pos.mk !== "grp" && !lqPegFlat(house, pos)) { lqSweepHold(w, house, S, pos, day, t, src, out); continue; } // 留倉：壹天壹天走（換比例的照舊用最後看到的價平掉）
    // 價位換成真實比例（規劃 2.8h，house.stk.peg.ev）時還有這檔的部位：之後的價是新的比例，不能跟開倉價比。保守做法：用換之前最後看到的價平倉
    if (pos.mk !== "in" && pos.mk !== "grp" && lqPegFlat(house, pos)) { out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, pos.px, t, "flat"))); continue; }
    let path = src.path(pos.id, pos.day, pos.chk) || [];
    // 外匯排隊平倉：下一個真的新價就該平掉，那之後的價不能再看（12-04 測試實測：不看遊戲、等到後面碰停利拿更好的價；反過來本來平掉的被強平）
    const due = lqFxDue(w, house, pos);
    if (due) path = path.slice(0, Math.max(0, due.idx - pos.chk - 1));
    const h = casLevCheck(pos, path);
    if (h.hit && pos.mk === "fx") { // 外匯：碰到之後用下一個真的新價成交（不撿跳一下又回來的壞價，數值平衡 12-04）；還沒有就先等
      const k = pos.chk + 1 + h.k, nx = fxNextReal(house && house._fx, pos.id, pos.day, k);
      if (nx) { out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, nx.px, t, h.why))); continue; }
      if (!(lqDay(day) && pos.day < day)) { pos.chk = k - 1; pos.px = h.px; continue; }
    }
    if (h.hit) { lqFxAt(house, pos, fxaUsMin(pos.day, pos.chk + 1 + h.k)); out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, h.px, t, h.why))); continue; }
    if (due) { const nw = src.now(pos.id); if (nw && nw.cv > 0) pos.cv = nw.cv; w.fx.q = w.fx.q.filter(x => x !== due.q); out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, due.px, t, "close"))); continue; }
    pos.chk += path.length;
    if (path.length) pos.px = path[path.length - 1];
    const nw = src.now(pos.id), stale = lqDay(day) && pos.day < day, held = casStockHeld(house, pos.id), closed = !held && (stale || (lqT(t) && nw && !nw.open)); // 停住的不平（隔天也不照停住前的價平掉）
    if (held) pos.froze = true;
    if (pos.mk === "grp" && !closed && nw && nw.px > 0) { const why = casLevTrig(pos, nw.px); if (why) { out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, nw.px, t, why))); continue; } } // 集團股：除了每 15 分鐘的價，現價（被別人推過的）也檢查
    if (!closed) { if (!stale && nw && nw.px > 0) { pos.px = nw.px; if (pos.mk === "fx" && nw.cv > 0) pos.cv = nw.cv; } continue; }
    if (pos.froze && stale && !(nw && nw.px > 0)) continue;
    const cp = src.close(pos.id, pos.day), px = pos.froze && stale ? nw.px : cp > 0 ? cp : pos.px; // 收盤價不知道（隔了很久沒碰）：用最後看到的價；停過的隔天照恢復後的價
    if (pos.cur === "USD" || pos.fxcv) lqFxAt(house, pos, fxaUsMin(pos.day, mkLen("us", pos.day)));
    out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, px, t, casLevTrig(pos, px) || "flat")));
  }
  return out;
}

// 留倉的部位：從上次檢查到的那天（pos.cd）壹天壹天往今天走。每天：強平、停損停利（第壹個碰到的價；外匯用碰到之後的下壹個真的新價），
//  沒碰到就換到下壹天：收壹晚過夜費、套除權息（進場價、停損停利減股利；配股價格除、股數乘），從那天第壹個價開始看。走到今天就停（不收盤平倉）
function lqSweepHold(w, house, S, pos, day, t, src, out) {
  const n0 = lqN(pos.nights), f0 = lqN(pos.nf);
  if (!Array.isArray(pos.xs)) pos.xs = lqExEvents(house, pos.id).filter(e => e.ex <= pos.cd).map(e => e.key); // 上線前開的部位：現在知道的當作套過了（不追討）
  if (!lqDay(pos.pd)) pos.pd = pos.cd;
  lqSweepDays(w, house, S, pos, day, t, src, out);
  const n = lqN(pos.nights) - n0, fee = lqN(pos.nf) - f0; // 這次掃描收了過夜費就寫壹句（測試 12-05：字寫好了沒接上，籌碼默默變少）
  if (n > 0) S.notes.push(lqFxTxt(pos.id, casFill(CAS_STOCK_LEV.nightNote, { name: lqName(pos.id), side: pos.side === "long" ? CAS_STOCK_LEV.long : CAS_STOCK_LEV.short, n, fee: pos.cur === "USD" ? fxaUsdText(fee) : casNum(fee) })));
}
function lqSweepDays(w, house, S, pos, day, t, src, out) {
  const D = house && house._fx;
  for (let guard = 0; guard < 400; guard++) {
    const d = pos.cd;
    if (lqDivAdj(house, pos, false)) S.notes.push(casFill(CAS_STOCK_LEV.lateAdj, { name: lqName(pos.id), side: pos.side === "long" ? CAS_STOCK_LEV.long : CAS_STOCK_LEV.short })); // 消息比換日晚到
    let path = src.path(pos.id, d, pos.chk) || [];
    if (pos.pend && path.length) { const k = pos.chk + 1; lqFxAt(house, pos, fxaUsMin(d, k)); out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, pos.mk === "fx" ? ((fxNextReal(D, pos.id, d, k - 1) || {}).px || path[0]) : path[0], t, pos.pend))); return; } // 前壹天碰到、還沒有下壹個價：用這天第壹個價
    const due = lqFxDue(w, house, pos);
    if (due) path = path.slice(0, Math.max(0, due.idx - pos.chk - 1));
    // 股價比例對不上時先停那支
    const skip = pos.mk === "tw" && pos.day < d && pos.pc > 0 && path.length > 0 && Math.abs(path[0] / pos.pc - 1) > NUM.casino.stock.liqSkip;
    // 記號留到下一次正常檢查
    if (skip) pos.sk = true; else if (path.length) delete pos.sk;
    const h = skip ? { hit: false } : casLevCheck(pos, path);
    if (h.hit && pos.mk === "fx") {
      const k = pos.chk + 1 + h.k, nx = fxNextReal(D, pos.id, d, k);
      if (nx) { out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, nx.px, t, h.why))); return; }
      pos.chk = k; pos.px = h.px; pos.pend = h.why; // 等下壹個價（可能是下壹個開盤日）
    } else if (h.hit) { if (pos.cur === "USD" || pos.fxcv) lqFxAt(house, pos, fxaUsMin(d, pos.chk + 1 + h.k)); out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, h.px, t, h.why))); return; }
    else if (due) { const nw = src.now(pos.id); if (nw && nw.cv > 0) pos.cv = nw.cv; w.fx.q = w.fx.q.filter(x => x !== due.q); out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, due.px, t, "close"))); return; }
    else { pos.chk += path.length; if (path.length) { pos.px = path[path.length - 1]; pos.pd = d; } }
    if (!(lqDay(day) && d < day)) { const nw = src.now(pos.id); if (!pos.pend && nw && nw.open && nw.px > 0) { pos.px = nw.px; pos.pd = day || d; if (pos.mk === "fx" && nw.cv > 0) pos.cv = nw.cv; } return; }
    pos.cd = lqAdd(d, 1); pos.chk = -1; 
    if (pos.mk === "fx" && w.fx && Array.isArray(w.fx.q)) for (const q of w.fx.q) if (q.k === "close" && q.no === pos.no && q.day === d) { q.day = pos.cd; q.idx = -1; } // 排隊的平倉跨到下壹天：用下壹天第壹個真的新價
    lqDivAdj(house, pos, true);
    pos.pc = pos.px; // 前一個交易日最後的價（知道的除權息已經換過）：平倉時看跳了多少
    if (lqNight(w, house, S, pos) && !(pos.sk && pos.margin > 0)) { out.push(Object.assign({ pos }, lqSettle(w, house, S, pos, pos.px, t, "liq", { stale: true }))); return; }
  }
}
// 壹晚的過夜費（做多：借的錢的利息；放空：借券費；外匯：名目 × nightPct）。籌碼不夠從保證金扣；扣到碰強平線回 true
function lqNight(w, house, S, pos) {
  const fee = pos.mk === "fx" ? Math.ceil(pos.notional * (+NUM.casino.fx.nightPct || 0) / 100) : pos.side === "long" ? Math.ceil(Math.max(0, pos.notional - pos.margin) * lqRate(pos.id, "interestPct") / 100 + pos.notional * (+NUM.casino.stock.holdPct || 0) / 100) /* 做多再加持有成本（跟現股壹樣，決定 0170；數值平衡 12-04：不然抱著做多穩賺） */ : Math.ceil(pos.notional * lqRate(pos.id, "borrowPct") / 100);
  if (!(fee > 0) || casStockHeld(house, pos.id)) return false; // 停住的玩家平不掉：不收過夜費
  if (pos.cur === "USD") return lqNightUsd(w, house, S, pos, fee);
  const a = Math.min(fee, Math.max(0, w.chips)), b = Math.min(fee - a, pos.margin);
  w.chips -= a; pos.margin -= b; S.hold = lqHeld(S);
  house.budget += a + b; casCount(house, "levNight", a + b); pos.fee += a + b; S.fee += a + b;
  pos.nights = lqN(pos.nights) + 1; pos.nf = lqN(pos.nf) + a + b;
  return pos.margin <= 0 || casLevHit(pos, pos.px);
}
// 除權息（決定 0112 的註解）：除息那天進場價、停損停利都減壹個股利（做多不賺不賠、放空等於付了股利）；配股價格除以配股比、股數乘上去。
//  消息（house.stk.div.ev，每小時抓一次）常常比換日晚：部位記著套過哪些（pos.xs），晚到的照樣補（lqDivAdj）；已經平掉的記在 S.xl，補收補付（lqLate）
function lqExEvents(house, id) { const H = casStockHouseFix(house); return ((H.div && H.div.ev) || []).filter(e => e.id === id); }
// 股數合併、大分割：開著的部位照比例換股數和價，保證金、賺賠不動。看「開倉時那一筆還沒套」（pos.peg），不看日期：
//  資料晚到時，當天用舊價開的單也要換。pos.mg 記套過哪幾筆
function lqMerge(house, pos) {
  if (pos.mk !== "tw" && pos.mk !== "us") return;
  for (const e of casStockHouseFix(house).peg.ev) {
    if (!e.split || e.id !== pos.id || e.seq <= pos.peg || (pos.mg || []).includes(e.seq)) continue;
    const qty = Math.floor(pos.qty * e.r + 1e-9);
    if (qty < 1) continue; // lqPegFlat 會平掉
    if (e.late && e.ex && pos.day > e.ex) { pos.mg = (pos.mg || []).concat(e.seq); continue; } // 除權日以後開的已經是新價
    const fresh = v => !!e.late && Math.abs(v / e.to - 1) < Math.abs(v / e.from - 1); // 價早就是新比例了（資料比價晚到）
    if (!(pos.day >= e.day && fresh(pos.entry))) {
      const px = fresh(pos.px) ? pos.px : lqP(pos.px / e.r);
      pos.entry = lqP(px - (px * e.r - pos.entry) * pos.qty / qty); // 湊不成一股的零頭算進進場價，現在的賺賠不變
      for (const k of ["stop", "take", "pc"]) if (pos[k] > 0) pos[k] = lqP(pos[k] / e.r) || null;
      pos.qty = qty; pos.px = px;
    }
    pos.mg = (pos.mg || []).concat(e.seq);
  }
}
// 換比例（不是換股數的那種），或換到一股都不剩：照舊用換之前最後看到的價平掉
const lqPegFlat = (house, pos) => casStockHouseFix(house).peg.ev.some(e => e.id === pos.id && e.seq > pos.peg && !(pos.mg || []).includes(e.seq));
function lqExAdj(house, pos, e) { // 套一個事件。結果跟消息抵達的順序無關：晚到的較早事件，要把套過的較晚事件算回去
  const H = casStockHouseFix(house), long = pos.side === "long";
  const after = lqExEvents(house, pos.id).filter(x => pos.xs.includes(x.key) && x.ex > pos.day && (x.ex > e.ex || (x.ex === e.ex && x.key > e.key)));
  const cash = x => { const v = casStockDivPx(H, pos.id, x.amt); return { v, vn: long ? lqP(v * (1 - casStockDivTaxPct(pos.id) / 100)) : v }; }; // 做多只拿稅後股利、放空付全額（數值平衡 12-04）
  const move = (en, v) => { if (pos[en]) pos[en] = lqP(pos[en] - v) || null; };
  if (e.kind === "div") {
    const merged = H.peg.ev.filter(m => m.split && m.id === pos.id && (pos.mg || []).includes(m.seq) && m.day > e.ex); // 配息是換股數以前的每股金額
    const R = after.reduce((a, x) => (x.kind === "split" && x.r > 1 ? a * x.r : a), merged.reduce((a, m) => a * m.r, 1)), { v, vn } = cash(e);
    if (v > 0 && v / R < pos.entry) { pos.entry = lqP(pos.entry - vn / R); move("stop", v / R); move("take", v / R); }
  } else if (e.kind === "split" && e.r > 1) {
    const dv = after.filter(x => x.kind === "div").map(cash);
    for (const d of dv) { pos.entry = lqP(pos.entry + d.vn); move("stop", -d.v); move("take", -d.v); }
    pos.entry = lqP(pos.entry / e.r); pos.qty = Math.floor(pos.qty * e.r); if (pos.stop) pos.stop = lqP(pos.stop / e.r) || null; if (pos.take) pos.take = lqP(pos.take / e.r) || null;
    for (const d of dv) { pos.entry = lqP(pos.entry - d.vn); move("stop", d.v); move("take", d.v); }
    if (e.ex > pos.pd) pos.px = lqP(pos.px / e.r); // pd：pos.px 是哪一天的價；除權日比它晚，現價（或平倉價）還是除權前的
  }
}
// 開著的部位：開倉隔天到現在（pos.cd）還沒套過的全套。回傳套了幾個
function lqDivAdj(house, pos, roll) {
  if (pos.mk !== "tw" && pos.mk !== "us") return 0;
  let n = 0;
  for (const e of lqExEvents(house, pos.id)) if (((roll && e.ex === pos.cd) || (e.ex > pos.day && e.ex <= pos.cd)) && !pos.xs.includes(e.key)) { lqExAdj(house, pos, e); pos.xs.push(e.key); n++; }
  return n;
}
// 平掉的單留一份（S.xl），消息晚到才算得出「準時到的話會是多少」。
//  留倉過了夜的台股、美股單（lqMayEx）才可能套到事件。一天淨賺上限照平倉順序分，所以同一天在它後面平掉的單不管哪個市場都要記（k "o"，金額都是籌碼）：
//  raw 上限砍之前的賺賠、paid 實際算給他的、src 對手盤是莊家的來源（館內股、集團股）。
//  可能套到事件的那種記部位和平倉價（算得回來）；paid 外幣是分，虧的留倉單含記成借款的那段、f 收到的手續費加稅、fd 應收的、pd 平倉價是哪一天的。
//  before 這筆之前當天的淨賺（籌碼）、cap 當時的上限、g 從跟單小錢包併回來的（自己一串，跟本人的上限分開算）
const lqMayEx = r => r.k !== "o" && !!r.h && (r.mk === "tw" || r.mk === "us") && r.end > r.day;
const lqDayHit = (S, end) => Array.isArray(S.xl) && S.xl.some(x => !x.g && x.end === end && lqMayEx(x));
const lqSize = r => (r.k === "o" ? Math.abs(r.raw) * (r.cur === "USD" ? r.fx / 100 : 1) : r.entry * r.qty * (r.cur === "USD" ? r.fx : r.cv > 0 ? r.cv : 1)); // 照籌碼比大小
function lqTrim(list) { // 超過筆數：先丟套不到事件的，再丟金額最小的（丟最舊的話，開平一堆小單就能把大單擠掉）
  const key = r => (lqMayEx(r) ? 1e18 : 0) + lqSize(r);
  for (const o of [false, true]) // 部位的紀錄和同一天的其他單（k "o"）各算各的，不互相擠
    for (let n = list.filter(r => (r.k === "o") === o).length; n > LQ_XL_MAX; n--) {
      let k = -1; for (let i = 0; i < list.length; i++) if ((list[i].k === "o") === o && (k < 0 || key(list[i]) < key(list[k]))) k = i;
      list.splice(k, 1);
    }
  return list;
}
// 吃同一個一天淨賺上限的其他結算（這裡的槓桿、外匯保證金帳戶、基金做高和放空）：那天有可能套到事件的單才記。o：{ id, side, raw, paid, before, cap, src }
export function casLevNote(S, end, o) {
  if (!lqDayHit(S, end)) return;
  S.xl.push(Object.assign({ k: "o", end }, o)); lqTrim(S.xl);
}
function lqKeep(S, pos, o, t) {
  if (pos.hold && (pos.mk === "tw" || pos.mk === "us") && o.end > pos.day && pos.pc > 0 && o.px <= pos.pc * (100 - LQ_JUMP) / 100 && lqT(t)) { if (!lqBox(S.exW)) S.exW = {}; S.exW[pos.id] = Math.max(+S.exW[pos.id] || 0, +t); }
  const r = Object.assign(pos.mg ? { mg: pos.mg.slice() } : {}, { no: pos.no, id: pos.id, mk: pos.mk, side: pos.side, qty: pos.qty, entry: pos.entry, cv: pos.cv, cur: pos.cur, fx: pos.fx, day: pos.day, h: !!pos.hold, margin: pos.margin, xs: (pos.xs || []).slice() }, o);
  if (!lqMayEx(r)) return casLevNote(S, r.end, Object.assign({ id: r.id, side: r.side, before: r.before, cap: r.cap }, o.other));
  delete r.other;
  if (!Array.isArray(S.xl)) S.xl = [];
  S.xl.push(r); lqTrim(S.xl);
}
// 跟單的小錢包要刪掉（停止跟單、搬進基金）：記的單併到本人的錢包，不然跟著不見（小錢包結束就能逃掉晚到的股利）
export function casLevKeptMove(from, to, g) {
  const list = from && from.lev && Array.isArray(from.lev.xl) ? from.lev.xl : [];
  if (!list.length) return;
  const S = casLevFix(to);
  S.xl = lqTrim((Array.isArray(S.xl) ? S.xl : []).concat(list.map(r => Object.assign({}, r, { g: r.g || String(g) }))));
}
// 照準時知道的重算一筆：{ should 賺賠, fees 手續費加稅 }
function lqRedo(r, before) {
  const room = Math.max(0, r.cap - before);
  if (r.k === "o") return { should: !(r.raw > 0) ? r.paid : r.cur === "USD" ? (fxaChips(r.raw, r.fx) > room ? Math.floor(room * 100 / r.fx) : r.raw) : Math.min(r.raw, room), fees: 0 };
  const usd = r.cur === "USD", rate = usd ? r.fx : 0, raw = casLevPnl(r, r.px);
  let should = raw;
  if (raw > 0) should = usd ? (fxaChips(raw, rate) > room ? Math.floor(room * 100 / rate) : raw) : Math.min(raw, room);
  else if (!r.h) should = Math.max(raw, -r.margin); // 當沖賠超過保證金的不追
  return { should, fees: Math.min(r.fd, Math.max(0, r.margin + should)) };
}
const lqNetChips = (r, pnl) => { const v = r.k === "o" ? pnl : Math.max(pnl, -r.margin); return r.cur === "USD" ? Math.round(v * r.fx / 100) : v; };
// 已經平掉、後來才知道持有期間有除權息：那一天的單照平倉順序重算一次，差額補收或補付
function lqLate(w, house, S, day, t) {
  if (!Array.isArray(S.xl)) return;
  if (lqDay(day)) S.xl = S.xl.filter(r => lqBox(r) && r.end >= lqAdd(day, -LQ_XL_DAYS));
  const hit = new Set(), grp = r => (r.g || "") + "|" + r.end;
  for (const r of S.xl) {
    if (!lqMayEx(r)) continue;
    for (const e of lqExEvents(house, r.id)) {
      if (!(e.ex > r.day && e.ex <= r.end) || r.xs.includes(e.key)) continue;
      const size0 = r.qty * r.px;
      lqExAdj(house, r, e); r.xs.push(e.key); hit.add(grp(r));
      if (e.kind === "split" && size0 > 0) r.fd = Math.round(r.fd * (r.qty * r.px) / size0); // 平倉價已經是除權後的：股數變多，手續費和稅跟著多（兩個一起換的金額不變）
    }
  }
  for (const key of hit) {
    let shift = 0;
    for (const r of S.xl) {
      if (grp(r) !== key) continue;
      r.before += shift;
      const x = lqRedo(r, r.before), delta = x.should - r.paid, more = x.fees - (r.f || 0), moved = lqNetChips(r, x.should) - lqNetChips(r, r.paid);
      r.paid = x.should; if (r.k !== "o") r.f = x.fees; shift += moved;
      if (!delta && !more) continue;
      if (r.cur === "USD") lqLateUsd(w, house, S, r, delta, more, day, t); else lqLateTwd(w, house, S, r, delta, more, day, t);
      if (!r.g) lqNetOf(S, r.end).n += moved;
      const net = delta - more, T = CAS_STOCK_LEV;
      if (net) S.notes.push(casFill(r.k === "o" ? (net > 0 ? T.capBack : T.capTake) : (net > 0 ? T.lateBack : T.lateTake), { name: r.name || lqName(r.id), side: r.side === "long" ? T.long : T.short, n: r.cur === "USD" ? fxaUsdText(Math.abs(net)) : casNum(Math.abs(net)) }));
      S.notes = S.notes.slice(-8);
    }
  }
}
const lqHasLoan = (w, tag) => !!(tag && lqBox(w.loan) && Array.isArray(w.loan.list) && w.loan.list.some(y => y.tag === tag));
function lqOffLater(w, S, r, n) {
  if (!w.tagK || !r.loan) return; // 呼叫的人先確定借款不在這個錢包裡（剛被整筆抵光的不能算「已經還掉」）
  const max = lqN(r.loan.split("|")[6]) - lqN(r.lo), m = Math.min(n, max); // max：原本借的，減掉之前的消息已經處理過的
  if (!(m > 0)) return;
  r.lo = lqN(r.lo) + m;
  S.off = (Array.isArray(S.off) ? S.off : []).concat({ tag: r.loan, n: m, max });
}
// delta：賺賠的差（正的給他）；more：手續費和稅的差（正的再收）。收不到的記借款
function lqLateTwd(w, house, S, r, delta, more, day, t) {
  if (delta > 0) { if (r.src) { casHouseMove(house, r.src, -delta); w.chips += delta; } else casWorldOut(w, house, "stockLevWin", delta, NUM.casino.world); if (lqHasLoan(w, r.loan)) lqLoanOff(w, house, r.loan, Math.min(delta, w.chips)); else lqOffLater(w, S, r, delta); }
  if (more < 0) { w.chips -= more; house.budget += more; }
  const lose = Math.max(0, -delta), fee = Math.max(0, more), a = Math.min(lose, Math.max(0, w.chips));
  if (a > 0) { if (r.src) { casHouseMove(house, r.src, a); w.chips -= a; } else casWorldIn(w, house, "stockLevLoss", a); }
  const c = Math.min(fee, Math.max(0, w.chips));
  if (c > 0) { w.chips -= c; house.budget += c; casCount(house, "levFee", c); }
  const short = lose - a + fee - c;
  if (short > 0) lqGapLoan(w, house, S, r, short, day, t);
  S.gain += delta - more;
}
function lqLateUsd(w, house, S, r, delta, more, day, t) {
  const rate = r.fx;
  if (delta > 0) { // 有跳空借款先拿籌碼抵（美金照那筆的匯率換），剩下的給美金
    const x = r.loan && lqBox(w.loan) && Array.isArray(w.loan.list) ? w.loan.list.find(y => y.tag === r.loan) : null;
    let cents = delta;
    if (x) { const off = Math.min(x.amt, Math.floor(delta * rate / 100)); if (off > 0) { casWorldOut(w, house, "stockLevWin", off, NUM.casino.world); lqLoanOff(w, house, r.loan, off); cents -= Math.min(delta, Math.ceil(off * 100 / rate)); } }
    else if (r.loan && w.tagK) { const off = Math.floor(delta * rate / 100); if (off > 0) { casWorldOut(w, house, "stockLevWin", off, NUM.casino.world); lqOffLater(w, S, r, off); cents -= Math.min(delta, Math.ceil(off * 100 / rate)); } }
    if (cents > 0) fxaGet(w, house, "USD", cents, "levWin", fxaChips(cents, rate));
  }
  if (more < 0) { const c = fxaChips(-more, rate); w.chips += c; house.budget -= c; }
  const lose = Math.max(0, -delta), fee = Math.max(0, more), a = Math.min(lose, casFxaFix(w).bal.USD);
  if (a > 0) fxaSpend(w, house, "USD", a, "levLoss");
  const c = Math.min(fee, casFxaFix(w).bal.USD);
  if (c > 0) { fxaFeeToPool(w, house, c, "fxaFee", "budget", rate); casCount(house, "levFee", fxaChips(c, rate)); }
  const short = lose - a + fee - c;
  if (short > 0) { // 美金不夠：先照那筆的匯率扣籌碼，再不夠才借
    const need = Math.ceil(short * rate / 100 - 1e-7), d = Math.min(need, Math.max(0, w.chips));
    if (d > 0) casWorldIn(w, house, "stockLevLoss", d);
    if (need > d) lqGapLoan(w, house, S, r, need - d, day, t);
  }
  casFxaFix(w);
  S.gainUsd = (S.gainUsd || 0) + delta - more;
}

// ---------- 平倉 ----------
// 玩家按平倉：先掃描（該強平、該收盤的先處理），還在的話用現在的價平倉。休市中的不能按（收盤時會自動平）
export function casLevClose(w, house, no, day, t, src, opts) {
  lqMig(w, house, day);
  const T = CAS_STOCK_LEV, S = casLevFix(w, day);
  src = src || casLevSrc(house, day, t);
  const had = S.pos.find(p => p.no === lqN(no));
  if (!had) return { ok: false, reason: T.none };
  const swept = casLevSweep(w, house, day, t, src), done = swept.find(r => r.pos === had);
  if (done) {
    const lines = [S.notes[S.notes.length - 1]];
    if (done.cur === "USD" && opts && opts.back) { // 這筆要換回籌碼：通知裡那句「留在外資帳戶」拿掉
      const i = S.notes.length - 1; S.notes[i] = lines[0] = String(S.notes[i]).split(CAS_FXA_US.usdKept).join("");
      lines.push(...lqUsdBack(w, house, had, Math.round(done.back * 100), day, t));
    }
    return { ok: true, auto: done.why, px: done.px, pnl: done.pnl, back: done.back, fee: done.fee, lines };
  }
  const nw = src.now(had.id);
  if (!nw || !nw.open || !(nw.px > 0)) return { ok: false, reason: T.closeHalt };
  lqFxAt(house, had);
  const r = lqSettle(w, house, S, had, nw.px, t, "close", opts), sideW = had.side === "long" ? T.long : T.short;
  if (r.cur === "USD") return Object.assign({ ok: true }, r, { lines: [casFill(T.closeOk, { name: lqName(had.id), side: sideW, px: lqPxW(had.id, r.px), pnlWord: r.pnl > 0 ? T.winWord : r.pnl < 0 ? T.loseWord : T.evenWord, pnl: fxaUsdText(Math.round(Math.abs(r.pnl) * 100)), back: lqUsdBackText(house, Math.round(r.back * 100)), fee: fxaUsdText(Math.round(r.fee * 100)), taxText: "" })].concat(r.backLines || [CAS_FXA_US.usdKept]) });
  return Object.assign({ ok: true }, r, { lines: [lqFxTxt(had.id, casFill(T.closeOk, { name: lqName(had.id), side: sideW, px: lqPxW(had.id, r.px), pnlWord: r.pnl > 0 ? T.winWord : r.pnl < 0 ? T.loseWord : T.evenWord, pnl: casNum(Math.abs(r.pnl)), back: casNum(r.back), fee: casNum(r.fee), taxText: r.tax > 0 ? (had.hold ? "，證交稅 " : "，當沖證交稅 ") + casNum(r.tax) : "" }))] });
}

// 平掉一部分（跟單倍數，決定 0176：帶單者賣一部分，跟單的槓桿單平一部分）：把一筆拆成兩筆，股數、保證金、名目、開倉費、過夜費照比例分，平掉拆出來的那筆。
// ratio 0～1；只給台股、美股（外匯平倉要排隊等下一個價）。算出來不到 1 股回 { ok: true, qty: 0 }（沒有東西可平）
export function casLevClosePart(w, house, no, ratio, day, t, src) {
  const T = CAS_STOCK_LEV, S = casLevFix(w, day);
  src = src || casLevSrc(house, day, t);
  const had = S.pos.find(p => p.no === lqN(no));
  if (!had || (had.mk !== "tw" && had.mk !== "us") || had.cur === "USD" || !(ratio > 0)) return { ok: false, reason: T.none };
  if (casLevSweep(w, house, day, t, src).some(r => r.pos === had)) return { ok: true, qty: had.qty };
  const nw = src.now(had.id);
  if (!nw || !nw.open || !(nw.px > 0)) return { ok: false, reason: T.closeHalt };
  const q = Math.floor(had.qty * Math.min(1, ratio));
  if (q <= 0) return { ok: true, qty: 0 };
  let part = had;
  if (q < had.qty) {
    const cut = v => Math.floor(lqN(v) * q / had.qty);
    part = Object.assign({}, had, { no: (S.seq += 1), qty: q, notional: cut(had.notional), margin: Math.max(1, cut(had.margin)), fee: cut(had.fee) });
    if (had.nf) part.nf = cut(had.nf);
    had.qty -= q; had.notional -= part.notional; had.margin = Math.max(1, had.margin - part.margin); had.fee -= part.fee; if (had.nf) had.nf -= part.nf;
    S.pos.push(part);
  }
  return Object.assign({ ok: true, qty: q }, lqSettle(w, house, S, part, nw.px, t, "close"));
}
// 留倉一晚的過夜費占保證金多少（跟 lqNight 同一套費率；跟單倍數留現金用）
export const casLevNightPerMargin = (id, side, lev) => (FX_IDS.includes(id) ? lev * (+NUM.casino.fx.nightPct || 0) : side === "long" ? (lev - 1) * lqRate(id, "interestPct") + lev * (+NUM.casino.stock.holdPct || 0) : lev * lqRate(id, "borrowPct")) / 100;

// ================================================================
//  美股槓桿改用美金（決定 0177、docs/規劃/經濟/外資帳戶規劃.md 3.4）。自己錢包的美股部位：pos.cur "USD"、cv 100（價差直接是美分），
//  margin、notional、fee、nf 是美分；mtwd 開倉那一刻保證金換成籌碼（本金上限用）；fx 最近一次用的匯率。
// ================================================================
const lqUsdSize = (margin, lev, px) => Math.floor(margin * lev / stCents(px));
const lqUsdCost = (side, notional, margin, id, hold) => {
  const c = lqCostOf(side, notional, margin, id);
  if (hold) { const x = Math.ceil(notional * (+lqC().hold.usFeePct || 0) / 100); c.fee += x; c.total += x; }
  return c;
};
// 部位成立：開倉費進博物館資金、保證金從可用美金搬到部位上。呼叫前要確認美金夠
function lqUsdPlace(w, house, S, p, rate, day, t) {
  const { id, side, lev, qty, px, cost, hold, stop, take, chk } = p, notional = stCents(px) * qty, margin = Math.ceil(notional / lev), mtwd = fxaChips(margin, rate);
  fxaFeeToPool(w, house, cost.total, "fxaFee", "budget", rate); casCount(house, "levFee", fxaChips(cost.total, rate));
  casFxaFix(w).bal.USD -= margin;
  S.seq += 1;
  const pos = { no: S.seq, id, mk: "us", side, lev, qty, entry: px, notional, margin, fee: cost.total, day, at: lqT(t) ? +t : null, chk, peg: lqN(casStockHouseFix(house).peg.seq), px, stop, take, cur: "USD", cv: 100, mtwd, fx: rate };
  if (hold) { pos.hold = true; pos.cd = day; pos.pd = day; pos.xs = []; } // xs：套過的除權息事件（晚到的要補，見 lqDivAdj）
  S.pos.push(pos); S.hold = lqHeld(S); S.feeUsd = (S.feeUsd || 0) + cost.total;
  casFxaFix(w);
  casCount(house, "levOpen");
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "lo", n: qty, p: px, f: cost.total, y: side === "long" ? "l" : "s", v: lev, mk: "us", c: "USD" });
  if (mtwd >= lqC().credit.openMin) lqCrGain(S, day, lqC().credit.openGain);
  const line = casFill(CAS_STOCK_LEV.openOk, { name: lqName(id), side: side === "long" ? CAS_STOCK_LEV.long : CAS_STOCK_LEV.short, lev, qty: casNum(qty), px: lqPxW(id, px), margin: fxaUsdText(margin), fee: fxaUsdText(cost.total), liq: lqPxW(id, casLevLiqPx(pos)) });
  return { pos, line: line + (stop || take ? " " + lqStopText(stop, take, id) : "") };
}
const lqPct = (px, pct, up) => { const v = +pct; return Number.isFinite(v) && v > 0 ? Math.round(px * (up ? 1 + v / 100 : 1 - v / 100) * 100) / 100 : null; };
// 自己錢包開美股槓桿：pay "usd" 馬上開（margin 是美元）；"twd" 檢查完排換匯（margin 是籌碼，開倉費另外鎖），換到美金才開
function lqOpenUsd(w, house, S, A, o, day, t) {
  const T = CAS_STOCK_LEV, { id, side, lev, hold, px, chk } = o, pay = A.pay;
  if (pay !== "usd" && pay !== "twd") return { ok: false, reason: CAS_FXA.payBad };
  const rate = fxaUsdRate(house);
  if (!rate) return { ok: false, reason: fxStaleText(day, CAS_FXA.stale, "換匯") };
  const level = casLevLevel(w), limit = casLevPosLimit(level), used = lqOpenPos(S, false, w), F = casFxaFix(w);
  const over = add => ({ ok: false, reason: casFill(T.posLimit, { limit: casNum(limit), level, used: casNum(used), add: casNum(add) }) });
  let qty = Math.floor(+A.qty), m = 0;
  if (!(qty > 0)) qty = 0;
  if (pay === "usd") { if (!qty && A.margin != null) qty = lqUsdSize(fxaUsdArg(A.margin), lev, px); }
  else {
    m = A.margin != null ? Math.floor(Number(String(A.margin).replace(/[,，\s]/g, ""))) : qty ? Math.ceil(Math.ceil(stCents(px) * qty / lev) * rate / 100 * (1 + (+NUM.casino.fxa.spread["USD-TWD"] || 0) / 100)) : 0;
    if (!(m > 0)) return { ok: false, reason: T.qtyBad };
  }
  const est = pay === "usd" ? qty : lqUsdSize(Math.floor(m * 100 / rate), lev, px);
  if (!Number.isFinite(est) || est <= 0) return { ok: false, reason: T.qtyBad };
  const notional = stCents(px) * est, margin = Math.ceil(notional / lev), cost = lqUsdCost(side, notional, margin, id, hold);
  const stop = A.stopPct != null ? lqPct(px, A.stopPct, side === "short") : lqPxArg(A.stop), take = A.takePct != null ? lqPct(px, A.takePct, side !== "short") : lqPxArg(A.take);
  const sWhy = lqStopWhy({ id, mk: "us", side, entry: px, qty: est, margin, cv: 100 }, px, stop, take);
  if (pay === "usd") {
    const mtwd = fxaChips(margin, rate);
    if (used + mtwd > limit) return over(mtwd);
    if (margin + cost.total > F.bal.USD) return { ok: false, reason: casFill(CAS_FXA.poorFx, { cur: "美金", n: fxaUsdText(F.bal.USD) }) };
    if (sWhy) return { ok: false, reason: sWhy };
    const r = lqUsdPlace(w, house, S, { id, side, lev, qty: est, px, cost, hold, stop, take, chk }, rate, day, t);
    S.opens = { day, n: (S.opens.day === day ? S.opens.n : 0) + 1 };
    return { ok: true, cur: "USD", pos: r.pos, cost, lines: [r.line] };
  }
  if (used + m > limit) return over(m);
  const fees = lqUsdCost(side, m * lev, m, id, hold), lock = m + fees.total;
  if (w.chips < lock) return { ok: false, reason: casFill(T.poor, { need: casNum(lock), margin: casNum(m), fee: casNum(fees.total) }) };
  if (sWhy) return { ok: false, reason: sWhy };
  const name = lqName(id);
  const r = casFxaQueue(w, house, { kind: "lev", from: "TWD", to: "USD", amt: lock, sid: id, name, side, lev, margin: m, mtwd: m, qty, hold, stop: A.stopPct != null ? null : stop, take: A.takePct != null ? null : take, stopPct: A.stopPct != null ? +A.stopPct : null, takePct: A.takePct != null ? +A.takePct : null }, day, t == null ? fxaFxNow(house) : t);
  if (!r.ok) return r;
  S.opens = { day, n: (S.opens.day === day ? S.opens.n : 0) + 1 };
  return { ok: true, queued: true, cur: "USD", lock, lines: [casFill(CAS_FXA_US.levQueued, { name })].concat(r.note ? [r.note] : []) };
}
// 籌碼付的槓桿單換到美金了：用換匯那一分鐘的股價開
FXA_FILL.lev = {
  ready(w, house, q, nx) {
    const r = fxaUsAt(house, q.sid, nx);
    return r.wait ? null : r.why ? casFill(CAS_FXA_US.levDropped, { name: q.name }) : true;
  },
  fill(w, house, q, usdMinor, nx) {
    const S = casLevFix(w), at = fxaUsAt(house, q.sid, nx), px = at.px, rate = nx.px && nx.px.fx_usdtwd > 0 ? nx.px.fx_usdtwd / 1000 : at.rate, hold = !!q.hold;
    let qty = 0, cost = null;
    if (px > 0 && rate > 0) {
      qty = lqUsdSize(usdMinor, q.lev, px);
      if (q.qty > 0) qty = Math.min(qty, q.qty);
      for (; qty > 0; qty--) {
        const notional = stCents(px) * qty, margin = Math.ceil(notional / q.lev);
        cost = lqUsdCost(q.side, notional, margin, q.sid, hold);
        if (margin + cost.total <= usdMinor) break;
        const guess = Math.floor(qty * usdMinor / (margin + cost.total)); if (guess < qty - 1) qty = guess + 1; // 差很多就先跳近一點
      }
    }
    if (!(qty > 0)) { fxaUnswap(w, house, q, usdMinor, usdMinor); return [casFill(CAS_FXA_US.levShort, { name: q.name })]; }
    const stop = q.stopPct != null ? lqPct(px, q.stopPct, q.side === "short") : q.stop || null, take = q.takePct != null ? lqPct(px, q.takePct, q.side !== "short") : q.take || null;
    const r = lqUsdPlace(w, house, S, { id: q.sid, side: q.side, lev: q.lev, qty, px, cost, hold, stop, take, chk: at.m }, rate, nx.day, fxaMs(nx.day, nx.idx));
    fxaUnswap(w, house, q, usdMinor, usdMinor - r.pos.margin - cost.total);
    return [r.line];
  },
};
// 拿回多少美金的寫法：寫出「美金」和約多少籌碼（12-08 館友把美金看成籌碼，以為錢不見了）
const lqUsdBackText = (house, cents) => casFill(CAS_FXA_US.usdBack, { usd: fxaUsdText(cents), n: casNum(fxaChips(cents, fxaUsdRate(house) || 0)) });
// 平倉拿回的美金排換匯。回傳要說的話
function lqUsdBack(w, house, pos, cents, day, t) {
  if (!(cents > 0)) return [];
  const r = casFxaQueue(w, house, { kind: "sellBack", from: "USD", to: "TWD", amt: cents, sid: pos.id, name: lqName(pos.id) }, day, t == null ? fxaFxNow(house) : t);
  return [r.ok ? CAS_FXA.sellBackQueued : CAS_FXA_US.keptUsd].concat(r.note ? [r.note] : []);
}
// 結算美金部位：保證金回可用美金，賺賠、費用都是美金；壹天淨賺上限、借款照匯率換成籌碼
function lqSettleUsd(w, house, S, pos, px, t, why, opts) {
  const T = CAS_STOCK_LEV, rate = pos.fx > 0 ? pos.fx : fxaUsdRate(house), raw = casLevPnl(pos, px), pday = pos.hold && lqDay(pos.cd) ? pos.cd : pos.day;
  let eff = Math.max(raw, -pos.margin), clipped = 0;
  const bad = raw < -pos.margin ? -pos.margin - raw : 0;
  let loanId = null;
  if (eff > 0) {
    const cap = casLevProfitCap(casLevLevel(w)), room = Math.max(0, cap - lqNetOf(S, pday).n);
    if (fxaChips(eff, rate) > room) { const most = Math.floor(room * 100 / rate); clipped = fxaChips(eff - most, rate); eff = most; }
  }
  const before = lqNetOf(S, pday).n;
  lqNetOf(S, pday).n += Math.round(eff * rate / 100);
  S.pos = S.pos.filter(p => p !== pos); S.hold = lqHeld(S);
  casFxaFix(w).bal.USD += pos.margin;
  if (eff > 0) fxaGet(w, house, "USD", eff, "levWin", fxaChips(eff, rate)); else if (eff < 0) fxaSpend(w, house, "USD", -eff, "levLoss");
  const equity = pos.margin + eff, notional = stCents(px) * pos.qty;
  const feeDue = Math.ceil(notional * (lqFeePct(pos.id) + (pos.hold ? +lqC().hold.usFeePct || 0 : 0)) / 100), fee = Math.min(feeDue, Math.max(0, equity));
  fxaFeeToPool(w, house, fee, "fxaFee", "budget", rate); casCount(house, "levFee", fxaChips(fee, rate));
  const taxRate = lqRate(pos.id, "taxPct"), taxDue = taxRate > 0 ? Math.max(1, Math.ceil(notional * taxRate / 100)) : 0, tax = Math.min(taxDue, Math.max(0, equity - fee));
  if (tax > 0) { fxaFeeToPool(w, house, tax, "fxaTax", "gov", rate); casCount(house, "levTax", fxaChips(tax, rate)); }
  const back = equity - fee - tax;
  if (bad > 0 && pos.hold) { // 留倉跳空賠超過保證金：先扣可用美金，還不夠的記籌碼借款
    const a = Math.min(bad, casFxaFix(w).bal.USD);
    if (a > 0) fxaSpend(w, house, "USD", a, "levLoss");
    if (bad > a) loanId = lqGapLoan(w, house, S, pos, Math.ceil((bad - a) * rate / 100 - 1e-7), pday, t);
  } else if (bad > 0) casCount(house, "levBadDebt", fxaChips(bad, rate));
  casFxaFix(w);
  S.gainUsd = (S.gainUsd || 0) + eff - fee - tax - pos.fee;
  if (lqT(t)) S.last[pos.id] = +t;
  casCount(house, "levClose");
  casTradeLog(w, { d: pos.day, t: lqT(t) ? +t : 0, id: pos.id, m: "o", a: "lc", n: pos.qty, p: px, f: fee, x: tax, g: eff - fee - tax - pos.fee, y: pos.side === "long" ? "l" : "s", v: pos.lev, w: why, mk: "us", c: "USD" });
  const say = { liq: T.liqNote, stop: T.stopNote, take: T.takeNote, flat: T.flatNote }[why];
  if (say) S.notes.push(casFill(say, { name: lqName(pos.id), side: pos.side === "long" ? T.long : T.short, px: lqPxW(pos.id, px), back: lqUsdBackText(house, back) }) + CAS_FXA_US.usdKept);
  if (clipped > 0) S.notes.push(casFill(T.capNote, { over: casNum(clipped) }));
  S.notes = S.notes.slice(-8);
  lqKeep(S, pos, { px, end: pday, paid: raw < 0 && pos.hold ? raw : eff, f: fee + tax, fd: feeDue + taxDue, before, cap: casLevProfitCap(casLevLevel(w)), fx: rate, pd: opts && opts.stale ? pos.pd : pday, other: { raw: clipped ? Math.max(raw, 0) : eff, paid: eff, src: null, cur: "USD", fx: rate }, loan: loanId }, t);
  const out = { cur: "USD", px, pnl: eff / 100, back: back / 100, fee: fee / 100, tax: tax / 100, bad: bad / 100, clipped, why, owed: 0 };
  if (opts && opts.back) out.backLines = lqUsdBack(w, house, pos, back, pday, t);
  return out;
}
// 美金部位的過夜費：先扣可用美金，不夠扣保證金；收到的照即時匯率換成籌碼進博物館資金
function lqNightUsd(w, house, S, pos, fee) {
  const F = casFxaFix(w), rate = pos.fx > 0 ? pos.fx : fxaUsdRate(house), a = Math.min(fee, F.bal.USD), b = Math.min(fee - a, pos.margin);
  pos.margin -= b; F.bal.USD += b;
  fxaFeeToPool(w, house, a + b, "fxaFee", "budget", rate); casCount(house, "levNight", fxaChips(a + b, rate));
  casFxaFix(w);
  pos.fee += a + b; S.feeUsd = (S.feeUsd || 0) + a + b;
  pos.nights = lqN(pos.nights) + 1; pos.nf = lqN(pos.nf) + a + b;
  return pos.margin <= 0 || casLevHit(pos, pos.px);
}
// 畫面（規劃 11.5）：美金部位是美元＋約合籌碼；改制前的舊單、帳戶裡的單是籌碼
function lqUsdView(house, p, x) {
  const rate = fxaUsdRate(house) || p.fx || p.cv;
  if (p.cur === "USD") return Object.assign(x, { cur: "USD", margin: p.margin / 100, pnl: casLevPnl(p, x.now) / 100, nightFee: lqN(p.nf) / 100, marginTwd: fxaChips(p.margin, rate), pnlTwd: Math.round(casLevPnl(p, x.now) * rate / 100) });
  if (p.fxcv) { const q = Object.assign({}, p, { cv: rate }); return Object.assign(x, { cur: "TWD", pnl: casLevPnl(q, x.now), maintPct: casLevMaint(q, x.now), ratio: casLevEquity(q, x.now) / p.margin, liqPx: casLevLiqPx(q), liq: casLevLiqPx(q) }); }
  return Object.assign(x, { cur: "TWD", legacy: !!p.legacy });
}

// ---------- 改停損、停利 ----------
// args：{ no（或 pid "p3"）, stop, take }。沒給的欄位（undefined）不動；給 null、0、空字串 ＝ 清掉。
// 先掃描（該強平、停損、停利、收盤的先處理）；還在的話用「現價」當參考價檢查（做多 停損 < 現價 < 停利）；休市中不能改（不然收盤後看著行情改就是偷看）。新的價只管「之後」的價
export function casLevSet(w, house, args, day, t, src) {
  const T = CAS_STOCK_LEV, A = args || {}, S = casLevFix(w, day);
  src = src || casLevSrc(house, day, t);
  const no = A.no != null ? lqN(A.no) : lqN(casLevPidNo(A.pid));
  const had = S.pos.find(p => p.no === no);
  if (!had) return { ok: false, reason: T.none };
  const swept = casLevSweep(w, house, day, t, src);
  if (swept.some(r => r.pos === had)) return { ok: false, reason: T.setGone, lines: [S.notes[S.notes.length - 1]] };
  const nw = src.now(had.id);
  if (!nw || !nw.open || !(nw.px > 0)) return { ok: false, reason: T.setHalt };
  const stop = A.stop === undefined ? had.stop : lqPxArg(A.stop), take = A.take === undefined ? had.take : lqPxArg(A.take);
  const why = lqStopWhy(had, nw.px, stop, take);
  if (why) return { ok: false, reason: why };
  had.stop = stop; had.take = take;
  return { ok: true, pos: had, stop, take, lines: [casFill(T.setOk, { name: lqName(had.id), text: stop || take ? lqStopText(stop, take, had.id) : T.setClear })] };
}

// ---------- 畫面 ----------
// 回傳 { lev: { max, byMarket, usWhy, opensLeft, fee, interest, borrow, force, rule }, positions: [...], credit: {...}, posLimit, posUsed, profitCap, netToday, notes }
// positions 的每項：{ no, id, name, market, side, lev, qty, entry, margin, now, pnl, maintPct, liqPx, openedDay, dayTrade }（另外給 sid、n、ratio、liq，名字照現在畫面的假資料）
// 不改任何東西（要強平、收盤平倉要先叫 casLevSweep）。要拿走的話（notes）由接線的人叫 casLevTakeNotes
export function casStockLevView(w, house, day, t, src) {
  lqMig(w, house, day);
  const lagMap = s => { const o = {}; for (const id of [...TW_IDS, ...US_IDS]) { const nw = s.now(id), r = nw && nw.open ? casLevLagWhy(nw) : null; if (r) o[id] = r; } return o; }; // 哪幾檔現在因為行情落後暫停新開
  const C = lqC(), T = CAS_STOCK_LEV, S = casLevFix(w), K = C.credit;
  src = src || casLevSrc(house, day, t);
  const level = casLevLevel(w), pts = S.cr.pts, byMarket = { in: casLevMaxLev("in", level), tw: casLevMaxLev("tw", level), us: casLevMaxLev("us", level), grp: casLevMaxLev("grp", level) }; // 倍數上限跟信用等級有關（levByCredit）
  const nxU = casLevNextUnlock(level), nxFx = NUM.casino.fx.on ? casLevNextUnlock(level, "fx") : null, ptsTo = lv => Math.max(0, lv * K.ptsPerLevel - pts), maxLevNow = Math.max(byMarket.in, byMarket.tw, byMarket.us, byMarket.grp);
  const owedTotal = S.owed.reduce((a, e) => a + e.amt, 0);
  const positions = S.pos.filter(p => p.mk !== "fx").map(p => { // 外匯的部位在外匯頁籤（casFxView）
    const nw = src.now(p.id), now = nw && nw.px > 0 && (p.day === day || p.hold) ? nw.px : p.px;
    return { no: p.no, id: p.id, name: lqName(p.id), market: p.mk, side: p.side, lev: p.lev, qty: p.qty, entry: p.entry, margin: p.margin, now, pnl: casLevPnl(p, now), maintPct: casLevMaint(p, now),
      liqPx: casLevLiqPx(p), stop: p.stop || null, take: p.take || null, openedDay: p.day, dayTrade: !p.hold, hold: !!p.hold, nights: lqN(p.nights), nightFee: lqN(p.nf), sid: p.id, n: p.qty, ratio: casLevEquity(p, now) / p.margin, liq: casLevLiqPx(p) };
  }).map(x => (casFxaUsd(x.id) ? lqUsdView(house, S.pos.find(p => p.no === x.no), x) : x));
  const posLimit = casLevPosLimit(level), posUsed = lqOpenPos(S, false, w);
  return {
    // hold：留倉（docs/規劃/經濟/槓桿留倉規劃.md）哪些市場能留、每晚的費率（%）
    lev: { max: Math.max(byMarket.in, byMarket.tw, byMarket.us, byMarket.grp), byMarket, hold: { on: !!(C.hold && C.hold.on), mks: ((C.hold && C.hold.mks) || []).slice(), interest: lqRate(TW_IDS[0], "interestPct"), borrow: lqRate(TW_IDS[0], "borrowPct"), keep: +NUM.casino.stock.holdPct || 0, twTaxPct: +((C.hold || {}).twTaxPct || 0), usFeePct: +((C.hold || {}).usFeePct || 0), rates: { tw: { interest: lqRate(TW_IDS[0], "interestPct"), borrow: lqRate(TW_IDS[0], "borrowPct"), keep: +NUM.casino.stock.holdPct || 0 }, us: { interest: lqRate(US_IDS[0], "interestPct"), borrow: lqRate(US_IDS[0], "borrowPct"), keep: +NUM.casino.stock.holdPct || 0 } } }, usWhy: casLevMaxLev("us") > 0 ? null : T.off, lagWhy: lagMap(src), maxLagMin: lqN(C.maxLagMin), owed: owedTotal, owedList: S.owed.map(e => ({ day: e.day, amt: e.amt })), owedText: owedTotal > 0 ? casFill(T.owedView, { amt: casNum(owedTotal) }) : "", opensLeft: C.opensDay > 0 ? Math.max(0, C.opensDay - (S.opens.day === day ? S.opens.n : 0)) : null,
      fee: lqFeePct() / 100, interest: C.interestPct / 100, borrow: C.borrowPct / 100, rates: { in: casLevRates("in"), tw: casLevRates(TW_IDS[0]), us: casLevRates(US_IDS[0]), grp: casLevRates("grp") }, // rates：各市場自己的費用（畫面照市場顯示，11-20 決定 0136）
      force: C.forcePct / 100, rule: casFill(T.rule, { costs: casLevCostText() }) },
    positions,
    credit: { level, name: T.levels[level] || T.levels[T.levels.length - 1], maxLev: maxLevNow, next: level >= K.maxLevel ? 0 : (level + 1) * K.ptsPerLevel - pts,
      nextUnlock: nxU ? { level: nxU.level, lev: nxU.lev, pts: ptsTo(nxU.level) } : null,
      nextText: nxU ? casFill(T.unlockNext, { level: nxU.level, lev: nxU.lev, pts: ptsTo(nxU.level) }) : nxFx ? casFill(T.unlockFx, { level: nxFx.level, lev: nxFx.lev, pts: ptsTo(nxFx.level) }) : T.unlockAll, /* 股票滿了、外匯還沒：不能寫「全部」（Yuga 12-28 回報） */ why: T.creditWhy, pts, posLimit, posUsed },
    posLimit, posUsed, profitCap: casLevProfitCap(level), netToday: lqNetPeek(S, day), notes: S.notes.slice(),
  };
}
// 把這次平倉、強平的話拿走（畫面下次拿到就說）
// 成交紀錄給畫面（shared/stock/trade_log.js）：最近 50 筆，新的在前，名字查好。
// profit ＝ 實際賺賠（賣出金額 − 手續費 − 證交稅 − 成本，跟錢包實際變化對得上，11-20 翊文）：存檔裡館外股、館內股的 g 是扣稅前（遊戲原本的 profit），這裡扣掉同一筆的 x；集團股的 g 本來就扣過稅；槓桿平倉的 g 已含兩次手續費和當沖稅。舊紀錄也這樣算，不改存檔
// market：out 館外股、in 館內股、grp 集團股；lev＝true 是槓桿的開倉／平倉（畫面放在「槓桿」頁籤）；kind：buy／sell／open／close；why 只有平倉有（close 手動、liq 強平、stop 停損、take 停利、flat 收盤自動）
export function casTradeView(w) {
  const L = w && Array.isArray(w.tl) ? w.tl : [], MK = { o: "out", i: "in", g: "grp" };
  return L.slice().reverse().map(r => {
    const lev = r.a === "lo" || r.a === "lc";
    const usd = r.c === "USD", div = usd ? 100 : 1; // 改用美金以後的美股紀錄：費用、損益是美分
    return Object.assign({ day: r.d || null, t: lqN(r.t) || null, id: r.id, name: lqName(r.id), market: MK[r.m] || "out", lev, kind: lev ? (r.a === "lo" ? "open" : "close") : r.a === "b" ? "buy" : "sell",
      side: lev ? (r.y === "s" ? "short" : "long") : null, mult: lev ? lqN(r.v) || null : null, why: lev && r.a === "lc" ? r.w || "close" : null,
      n: Math.max(0, Math.round((Number(r.n) || 0) * 10000) / 10000), price: Number(r.p) || 0, fee: lqN(r.f) / div, tax: lqN(r.x) / div, profit: r.a === "b" || r.a === "lo" ? null : Math.round((Number(r.g) || 0) - (r.a === "s" && r.m !== "g" ? lqN(r.x) : 0)) / div, order: !!r.q, debt: !!r.r }, r.by ? { by: r.by } : null, usd ? { cur: "USD" } : null);
  });
}
export function casLevTakeNotes(w) { const S = casLevFix(w), n = S.notes; S.notes = []; return n; }
// 畫面平倉送的單號是 "p3"（stock view 的 positions[].id）：只留數字。以前伺服器寫 /D/g（只去掉大寫 D），"p3" 變 NaN，平倉鈕永遠「找不到這筆部位」（11-14 測試發現）
export const casLevPidNo = pid => parseInt(String(pid == null ? "" : pid).replace(/\D/g, ""), 10);
