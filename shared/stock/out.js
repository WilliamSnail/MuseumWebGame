// ================================================================
//  股票（11-14，銀行第三步；翊文：「規劃好了我們就上線新的銀行體系讓大家玩，可以投資了」）
//  這壹步只做館外七支（shared/stock/text.js 的 OUT_STOCKS，每天的真實漲跌由 shared/stock/core.js 換算）。
//  館內五家店、槓桿、放空、當沖、盤中價格是後面幾步，規劃在 docs/規劃/經濟/經濟體系規劃/README.md 2.8。
//
//  錢怎麼動（shared/casino/book.js）：跟「海外（真實市場）」買賣（翊文 11-14：「股票不是跟"海外"買的嗎?」→「好更改」）。
//    買：股價×股數 錢給海外（casWorldIn，來源 stockBuy），手續費進博物館資金（搬）。
//    賣：股價×股數 海外付（casWorldOut，來源 stockSell），扣手續費進博物館資金（搬）。
//    莊家完全不出錢，所以沒有「全館持股 ≤ 莊家 50%」那種上限（以前莊家當對手盤時要有，莊家壹窮股市就停擺）。
//    海外（真實市場）就是整個台灣，接得住；要擋的是多頭時館裡的錢壹直變多（通膨），靠手續費、每天的持有成本（決定 0154 起不再有每人每天賣出上限）。
//    記帳照樣對得上：憑空的、消失的都有來源，日報看得到股市每天讓館裡多了或少了多少。
//
//  停盤：每支只在自己的盤中交易（台股 09:00～13:30、美股美東前壹天 21:00～16:00（21:00～04:00 夜盤、04:00～09:30 盤前，決定 0159、0186），也就是台灣上午到隔天清晨），盤外一律停，而且要等當天第壹個真實開盤價出來才開
//    （假日、美股國定假日抓不到開盤價就整天休市）。以前美股是「05:00 才動壹次、22:00～05:00 停盤」（11-14 規劃 2.8i 起改成盤中）。
//
//  上限：壹人壹天賣出 sellDay（以前擋多頭時壹口氣印太多錢；決定 0154 起 0 ＝ 不限）。
//
//  純函式：「今天」和「現在幾點」從參數來，不碰資料庫和 DOM。
//  莊家 house.stk：{ day, px: { id: 股價 }, prev: { id: 昨天的股價 }, held: { id: 全館持股 }, net: { day, n 今天全館淨賣出 } }
//  錢包 w.stk：{ own: { id: 股數 }, sold: { day, n 今天賣出的錢 }, fee 累計手續費, gain 累計賣出賺賠,
//    orders 掛單 [{ no, kind buy|sell|stop, id, n, px 限價或停損價, day 下單那天, exp 最後有效的那天, hold 鎖住的籌碼(只有 buy) }], seq, hold 鎖住的籌碼總和（錢還是玩家的，記帳算在 bkHeld）,
//    cx { day, n 今天取消幾次 }, notes 成交、取消的話（畫面下次拿到就說）}
//  限價單、停損單（規劃 2.8c，只做現股）：下單時鎖住籌碼（買）或股數（賣、停損）；每個價出來時 casStockMatch 照下單順序檢查；
//    成交價壹律用觸發的那個價（跳空比掛的價更好或更差都照它）。house.stk.hist { 日期: { id: 股價 } } 留最近幾天，隔幾天才上線的人，中間日子的價也算。
// ================================================================
import { NUM } from "../core/config.js";
import { casSellCap, casSellMoney, casSellTip, casSellView } from "./credit.js";
import { casCount, casPoolGain, casWorldIn, casWorldOut } from "../casino/book.js";
import { casTradeLog, casTradeMarkOrder, casTradeMergeSys } from "./trade_log.js";
import { gsFeePct, gsMatch } from "./grp.js";
import { IN_IDS, casInCostSeed, casInMatch, casInOrder, casInOrderHalt, casInPrice, casInSeen, casInValueApprox, casInView } from "./in.js";
import { CAS_STOCK_IN, IN_STOCKS } from "./in_text.js";
import { CAS_STOCK } from "../casino/text.js";
import { OUT_CATS, OUT_STOCKS } from "./text.js";
import { casExact, casFill, casNum, casPx } from "../casino/core.js";
import { outStockWeekend } from "./core.js";
import { fxStaleText } from "./fx.js";
import { TW_IDS, US_IDS, mkLen, usEarlyClose, usHoliday, usNextOpen, stockIsTw, stockIsUs, twIdx, usIdx, usOpenMs, usRestAt, usStartIdx, usT } from "./tw.js";
import { casFxaFix, casFxaOn, casFxaRates, fxaGet, fxaQuietNow, fxaSpend } from "./fxa_wallet.js";
import { CAS_FXA } from "./fxa_text.js";
import { FXA_FILL, casFxaQueue } from "./fxa.js";
import { casFxaUsd, fxaIsAcct, fxaOwes, fxaUsdText, fxaUsdArg, fxaMs, fxaFxNow, fxaUsdRate, fxaUsdRateAt, fxaChips, fxaLockFor, fxaFeeToPool, fxaUnswap, fxaUsAt, fxaUsMin } from "./fxa_us.js";
import { casFxaLatch, casFxaMigHist, casFxaMigHouse, casFxaMigWallet } from "./fxa_mig.js";
import { casStkUnpack } from "./pack.js";
import { CAS_FXA_US } from "./fxa_us_text.js";

const stBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const stN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
// 股價用小數兩位（決定 0108：真實價 30～140 元的股票，整數價一格跳 1～3% 會卡住）。錢包的籌碼、成本、手續費、稅、損益仍是整數：
//   每次真的動錢都在那一步取整數——買進成本無條件進位（玩家多付）、賣出收入無條件捨去（玩家少拿）、手續費進位、稅捨去、成本照比例捨去（跟舊做法一樣）。
export const stPx = v => (Number.isFinite(+v) && +v > 0 ? Math.round(+v * 100) / 100 : 0); // 價取到小數兩位
export const stCents = v => Math.round(+v * 100); // 價 → 分（整數）
export const stBuyCost = (px, n) => Math.ceil(stCents(px) * n / 100); // 買 n 股要付的錢：進位
export const stSellGet = (px, n) => Math.floor(stCents(px) * n / 100); // 賣 n 股拿到的錢：捨去
export const stValue = (px, n) => Math.floor(stCents(px) * n / 100); // 持股市值（帳面）：捨去
export const ST_FRAC = 10000; // 零碎股的單位：萬分之壹股（決定 0160）
export const stUnits = (S, id) => stN(S.own[id]) * ST_FRAC + stN(S.frac && S.frac[id]); // 這支總共幾個單位（整數股 × 萬 ＋ 零碎）
export const stUnitsValue = (px, u) => Math.floor(stCents(px) * u / ST_FRAC / 100); // u 個單位的市值：捨去
const stDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const stAddDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const ORDER_KINDS = ["buy", "sell", "stop"];
export const STOCK_IDS = OUT_STOCKS.map(s => s.id);
const stDef = id => OUT_STOCKS.find(s => s.id === id) || null;

// 這支現在停盤嗎。台股、美股都是：只有自己的盤中、而且今天的第壹個價（真實開盤價）已經抓到才開；house.stk.tw／us 是 casStockIntraApply 算的狀態。
// 給不出時間（t 是 null，例如掛單成交）不擋；沒算過狀態（測試、舊程式）當作沒開。沒有市場的股票（現在名單裡沒有，只有測試把美股名單清空時會碰到）不擋。
const stMk = id => (stockIsTw(id) ? "tw" : stockIsUs(id) ? "us" : null);
// 這支是不是因為股價比例對不上停著（shared/stock/tw.js 的 twHold；casStockIntraApply、casStockReals 記到莊家）
export const casStockHeld = (house, id) => !!(house && house.stk && house.stk.hold && house.stk.hold[id]);
function stHoldMark(H, ids, doc) {
  if (!doc) return;
  const hold = Object.assign({}, H.hold);
  for (const id of ids) { delete hold[id]; if (doc.hold && doc.hold[id]) hold[id] = doc.hold[id]; }
  H.hold = hold;
}
export function casStockIdHalt(house, id, day, t) {
  if (t == null || !Number.isFinite(+t)) return false;
  const mk = stMk(id), T = mk && house && house.stk && house.stk[mk];
  if (!mk) return false;
  if (casStockHeld(house, id)) return true;
  if (!(T && T.day === day && T.st === "open")) return true;
  if (mk === "us" && usRestAt(day, T.idx)) return true; // 美股中間休息的那壹小時（決定 0187）
  return !!(NUM.casino.stock.direct && T.stale && T.stale[id]); // 直接用真實價：超過 staleMin 分鐘沒有新價，這支暫停（價停在最後一個價）
}
// 盤中開著、但這支超過 staleMin 分鐘沒有新的真實價（直接用真實價）：說「暫停」，不要說「現在沒有開盤」（11-14 測試：10:07 開著，訊息卻說沒開盤）
// 美股整天休市的日子說「放假」和幾號再開，不要說「新的價回來就恢復」（12-24：上線後第一次遇到，12-25）
const stHolText = day => { const t = usNextOpen(day), s = new Date((t || 0) + 8 * 3600000).toISOString(); return CAS_STOCK.usHoliday.split("{at}").join(t ? `${+s.slice(5, 7)}/${+s.slice(8, 10)} ${s.slice(11, 16)}` : "下壹個交易日"); };
const stHaltWhy = (house, id, day) => { if (casStockHeld(house, id)) return CAS_STOCK.held; const mk = stMk(id), T = house && house.stk && house.stk[mk]; if (mk === "us" && usHoliday(day)) return stHolText(day); return mk === "us" && T && T.day === day && T.st === "open" && usRestAt(day, T.idx) ? CAS_STOCK.usRest : NUM.casino.stock.direct && T && T.day === day && T.st === "open" && T.stale && T.stale[id] ? CAS_STOCK.staleHalt : stockIsTw(id) ? CAS_STOCK.twHalt : CAS_STOCK.usHalt; };

// ---------- 補欄位 ----------
export function casStockFix(w) {
  if (!stBox(w.stk)) w.stk = { own: {}, sold: { day: null, n: 0 }, fee: 0, gain: 0, orders: [], seq: 0, hold: 0, cx: { day: null, n: 0 }, notes: [] };
  const S = w.stk;
  if (!stBox(S.own)) S.own = {};
  for (const k of Object.keys(S.own)) { const n = stN(S.own[k]); if (n > 0 && STOCK_IDS.includes(k)) S.own[k] = n; else delete S.own[k]; }
  if (!stBox(S.sold)) S.sold = { day: null, n: 0 };
  S.sold.day = stDay(S.sold.day) ? S.sold.day : null;
  S.sold.n = stN(S.sold.n);
  // 零碎股（決定 0160）：整數股照舊放 own；不到壹股的部分放 frac，單位是萬分之壹股（1～9999）。配息、掛單、還債賣股只看整數股
  if (!stBox(S.frac)) S.frac = {};
  for (const k of Object.keys(S.frac)) { const f = stN(S.frac[k]); if (f > 0 && f < ST_FRAC && STOCK_IDS.includes(k)) S.frac[k] = f; else delete S.frac[k]; }
  if (!stBox(S.cost)) S.cost = {}; // 每支持股的總成本（買進花的錢 ＋ 買進手續費；賣出時照比例扣）。資本利得稅、畫面的單位成本、損益用
  for (const k of Object.keys(S.cost)) { const n = stN(S.cost[k]); if (n > 0 && (S.own[k] > 0 || S.frac[k] > 0) && STOCK_IDS.includes(k)) S.cost[k] = n; else delete S.cost[k]; }
  S.fee = stN(S.fee);
  S.gain = Number.isFinite(+S.gain) ? Math.floor(+S.gain) : 0; // 可以是負的
  S.seq = stN(S.seq);
  for (const k of ["gainUsd", "feeUsd"]) if (S[k] !== undefined) S[k] = Number.isFinite(+S[k]) ? Math.round(+S[k]) : 0; // 改用美金以後的美股賺賠、手續費（美分）
  S.orders = (Array.isArray(S.orders) ? S.orders : []).map(o => stBox(o) ? Object.assign({ no: stN(o.no), kind: o.kind, id: o.id, n: stN(o.n), px: stPx(o.px), day: stDay(o.day) ? o.day : null, exp: stDay(o.exp) ? o.exp : null, hold: o.kind === "buy" ? stN(o.hold) : 0, at: o.at == null ? null : stN(o.at) },
    o.cur === "USD" ? { cur: "USD", pay: o.pay === "twd" ? "twd" : "usd", lockUsd: o.kind === "buy" ? stN(o.lockUsd) : 0, back: !!o.back } : null) : null) // 美股改用美金的單（決定 0177）
    .filter(o => o && ORDER_KINDS.includes(o.kind) && (stDef(o.id) || IN_IDS.includes(o.id)) && o.n > 0 && o.px > 0 && o.day && o.exp);
  S.hold = S.orders.reduce((a, o) => a + o.hold, 0); // 永遠由單算出來，不會和單對不上
  if (!stBox(S.cx)) S.cx = { day: null, n: 0 };
  S.cx.day = stDay(S.cx.day) ? S.cx.day : null; S.cx.n = stN(S.cx.n);
  S.peg = stN(S.peg); // 這個錢包換股數換到第幾次（house.stk.peg.ev 的 seq）
  if (!stBox(S.seen)) S.seen = {}; // 玩家上次看到的價（view 的 fresh 用）
  for (const k of Object.keys(S.seen)) { const n = stPx(S.seen[k]); if (n > 0 && STOCK_IDS.includes(k)) S.seen[k] = n; else delete S.seen[k]; }
  // 配股息（決定 0112）：dv.done 已經領過的事件、dv.start { 日期: { id: 股數 } } 每個遊戲日第一次被碰到時的持股（除息日當天先買的人領不到：領的是除息日開始時的持股）
  if (!stBox(S.dv)) S.dv = { done: {}, start: {}, last: null };
  if (S.dv.since !== undefined && !stDay(S.dv.since)) delete S.dv.since;
  S.dv.last = stDay(S.dv.last) ? S.dv.last : null; // 上次領息時的遊戲日：只領「除息日在這之後」的事件（舊錢包第一次不補領過去的，不然 1 個月內的除權會被套到早就調過價的持股上）
  if (!stBox(S.dv.done)) S.dv.done = {}; if (!stBox(S.dv.start)) S.dv.start = {};
  { for (const d of Object.keys(S.dv.start)) if (!stDay(d) || !stBox(S.dv.start[d])) delete S.dv.start[d];
    const full = stSnapLoad(S.dv), ds = Object.keys(full).sort();
    ds.slice(0, Math.max(0, ds.length - NUM.casino.stock.div.snapDays)).forEach(d => delete full[d]);
    for (const d of Object.keys(full)) for (const k of Object.keys(full[d])) if (!STOCK_IDS.includes(k)) delete full[d][k];
    stSnapSave(S.dv, full); }
  S.notes = (Array.isArray(S.notes) ? S.notes : []).filter(x => typeof x === "string").slice(-8);
  return S;
}
export function casStockHouseFix(house) {
  casStkUnpack(house); // 打包存的每分鐘價先解開（決定 0251），下面才會補空的欄位
  if (!stBox(house.stk)) house.stk = { day: null, px: {}, prev: {}, held: {}, net: { day: null, n: 0 } };
  const H = house.stk;
  H.day = stDay(H.day) ? H.day : null;
  for (const k of ["px", "prev", "held"]) if (!stBox(H[k])) H[k] = {};
  for (const id of STOCK_IDS) {
    H.px[id] = Math.max(NUM.casino.stock.floor, stPx(H.px[id]) || NUM.casino.stock.start);
    H.prev[id] = Math.max(NUM.casino.stock.floor, stPx(H.prev[id]) || H.px[id]);
    H.held[id] = stN(H.held[id]);
  }
  for (const k of Object.keys(H.px)) if (!STOCK_IDS.includes(k)) { delete H.px[k]; delete H.prev[k]; delete H.held[k]; }
  if (!stBox(H.hist)) H.hist = {};
  for (const d of Object.keys(H.hist)) { if (!stDay(d) || !stBox(H.hist[d])) delete H.hist[d]; }
  for (const k of ["tw", "us"]) { // 台股、美股盤中（casStockIntraApply 算的，不是存檔的來源）
    if (!stBox(H[k])) H[k] = { day: null, st: "pre", from: 0, idx: 0, ser: {}, past: {}, pastFrom: {} };
    if (!stBox(H[k].ser)) H[k].ser = {};
    if (!stBox(H[k].past)) H[k].past = {};
    if (!stBox(H[k].pastFrom)) H[k].pastFrom = {};
  }
  // 照真實股價的比例（規劃 2.8h）：peg.done[id] ＝ 這支已經換成比例（記第幾次換的），peg.ev ＝ 換的紀錄（錢包照順序換股數）；real[id] ＝ 畫面要的真實價
  if (!stBox(H.peg)) H.peg = { seq: 0, done: {}, ev: [] };
  H.peg.seq = stN(H.peg.seq); if (!stBox(H.peg.done)) H.peg.done = {}; if (!Array.isArray(H.peg.ev)) H.peg.ev = [];
  H.peg.ev = H.peg.ev.filter(e => stBox(e) && stDef(e.id) && stPx(e.from) > 0 && stPx(e.to) > 0 && stN(e.seq) > 0).map(e => Object.assign({ seq: stN(e.seq), id: e.id, from: stPx(e.from), to: stPx(e.to) }, e.usd ? { usd: true } : null, e.split && stDay(e.day) && e.r > 0 ? { split: true, day: e.day, r: +e.r, ...(e.late && stDay(e.ex) ? { late: true, ex: e.ex } : null) } : null));
  if (!stBox(H.split)) H.split = {}; // split[id]：這支最後一次照比例換股數是哪一天收的價
  if (!stBox(H.peg.dir)) H.peg.dir = {}; // dir[id]：這支已經換成「直接用真實價」（換過比例）
  if (!stBox(H.real)) H.real = {};
  H.fx = stOkFx(H.fx) ? H.fx : null; // 美股今天用的美元對台幣匯率（11-16，翊文：「×32 可以照今日台幣匯率嗎」）；沒有就用 peg.us
  if (!stBox(H.sym)) H.sym = {}; // 每支的真實代號和名字（11-16：新上架、還沒抓到價的也要先顯示）；只是顯示用，不影響價格
  for (const k of Object.keys(H.real)) { const r = H.real[k]; if (!STOCK_IDS.includes(k) || !stBox(r) || !(+r.px > 0)) delete H.real[k]; else H.real[k] = { sym: typeof r.sym === "string" ? r.sym.slice(0, 12) : "", name: typeof r.name === "string" ? stShortName(r.name) : "", px: +r.px, chg: Number.isFinite(+r.chg) ? +r.chg : 0 }; }
  // 配股息（決定 0112）：div.ev ＝ 伺服器抓到的除息、配股事件 [{ key, id, kind "div"｜"split", ex 除息日（台股台灣日期、美股美東日期）, amt 每股現金股利（真實幣別：台股台幣、美股美元）, r 配股後股數是原來的幾倍 }]
  if (!stBox(H.div)) H.div = { ev: [] };
  H.div.ev = (Array.isArray(H.div.ev) ? H.div.ev : []).filter(e => stBox(e) && typeof e.key === "string" && stDef(e.id) && stDay(e.ex) && (e.kind === "split" ? +e.r > 1 && +e.r <= 50 : +e.amt > 0)).map(e => ({ key: e.key.slice(0, 40), id: e.id, kind: e.kind === "split" ? "split" : "div", ex: e.ex, amt: e.kind === "split" ? 0 : +e.amt, r: e.kind === "split" ? +e.r : 0 })).slice(-300);
  if (!stBox(H.net)) H.net = { day: null, n: 0 };
  H.net.day = stDay(H.net.day) ? H.net.day : null;
  H.net.n = Number.isFinite(+H.net.n) ? Math.floor(+H.net.n) : 0;
  casFxaLatch(house); // 搬過家就不能關（決定 0177）
  if (casFxaOn()) casFxaMigHouse(house); // 美股改用美金：莊家第一次碰到就搬（決定 0177）
  return H;
}

// ---------- 換日調價 ----------
// 台股、美股都改成盤中（規劃 2.8d、2.8i）：當天的漲跌已經在盤中每分鐘動完、收盤價由 casStockTwSettle／casStockUsSettle 套上去，換日只剩 drag，不會再跳壹次（不然壹天動兩遍）。
// moves 參數留著只是舊程式還這樣叫，不看它。
// 每天扣 drag%（數值平衡 11-14：真實股市長期往上漂，不扣的話抱著就賺，手續費擋不住）。
// 同壹天只調壹次。回傳 { done, day, moves: { id: 真正用的漲跌 } }
// reals：{ id: { px 前壹個遊戲日最後壹次抓到的真實價（遊戲價已經算進去的）} }（casStockReals 算的）；沒給＝不換比例、不拉回（舊程式、測試）。
//   照真實比例（規劃 2.8h）：第壹次拿到某支的真實價時，把遊戲價換成「倍數 × 真實價」（H.peg.ev 記下，錢包照比例換股數）；
//   之後每天開盤把遊戲價往「倍數 × 真實價」拉回 lamPct% 的差距，壹天最多拉回 casStockPullMax（小於手續費加 drag，所以收盤前看差距也賺不到）。
export function casStockRoll(house, day, moves, reals) {
  const C = NUM.casino.stock, H = casStockHouseFix(house);
  if (!stDay(day) || H.day === day) return { done: false, day: H.day, moves: {} };
  const used = {};
  for (const id of STOCK_IDS) {
    const m = -C.drag / 100; // 換日不跳：開盤的跳空由開盤時真實的開盤價給，只扣 drag
    const before = H.px[id], real = reals && reals[id], mult = stPegMult(id), pm = stPxMult(H, id);
    H.prev[id] = before;
    let px = Math.max(C.floor, stPx(before * (1 + m)));
    if (C.direct) { // 直接用真實價（規劃 2.8l）：價 ＝ 倍數 × 前壹天收盤的真實價；沒有 drag、沒有拉回。第壹次換成這個價時錢包照比例換股數（市值不變）；真實價沒有（假日、還沒抓過）就維持原價
      px = before;
      if (real && real.px > 0 && mult > 0) {
        const target = Math.max(C.floor, stPx(pm * real.px));
        stPegDirect(H, id, target, before, mult);
        px = target; H.prev[id] = target;
      }
    } else if (real && real.px > 0 && mult > 0) {
      const target = Math.max(C.floor, stPx((casFxaUsd(id) ? 1 : mult) * real.px));
      if (!H.peg.done[id]) { // 第壹次：換成真實的比例
        H.peg.seq++; H.peg.done[id] = H.peg.seq; H.peg.ev.push(Object.assign({ seq: H.peg.seq, id, from: before, to: target }, casFxaUsd(id) ? { usd: true } : null)); // usd：美股改用美金時零頭補美金（跟 stPegDirect 一樣）
        const scale = target / before;
        for (const d of Object.keys(H.hist)) if (H.hist[d][id] > 0) H.hist[d][id] = Math.max(C.floor, stPx(H.hist[d][id] * scale));
        H.held[id] = Math.floor(stN(H.held[id]) * before / target);
        H.prev[id] = target;
        px = Math.max(C.floor, stPx(target * (1 + m)));
      } else { // 之後：每天拉回壹部分
        const D = px / target - 1, cap = casStockPullMax(), pull = Math.max(-cap, Math.min(cap, -C.peg.lamPct / 100 * D));
        px = Math.max(C.floor, stPx(px * (1 + pull)));
      }
    }
    H.px[id] = px;
    used[id] = m;
  }
  H.day = day;
  H.hist[day] = Object.assign({}, H.px); // 隔幾天才上線的人，掛單要照中間每天的價檢查
  for (const d of Object.keys(H.hist).sort().slice(0, -(C.order.days + 2))) delete H.hist[d];
  H.net = { day, n: 0 }; // 全館淨賣出每天重算
  return { done: true, day, moves: used };
}

// 第壹次換成「直接用真實價」（規劃 2.8l）：價從 before 換成 target，記壹筆換股數（錢包照比例換、市值不變）、歷史價同比例換、全館持股數同比例換。之後不再換
// dir[id] 記這支換成的倍數（舊的是 true ＝ 換過、倍數不記）；倍數改了（NUM.casino.stock.peg，決定 0081 把台股 ×24 改 ×1、美股 ×4 改 ×32）就再換壹次，錢包照 peg.ev 補換股數、市值不變
function stPegDirect(H, id, target, before, mult) {
  if (H.peg.dir[id] === mult) return false;
  H.peg.dir[id] = mult;
  if (!(before > 0) || target === before) return false;
  H.peg.seq++; H.peg.done[id] = H.peg.seq; H.peg.ev.push(Object.assign({ seq: H.peg.seq, id, from: before, to: target }, casFxaUsd(id) ? { usd: true } : null));
  const scale = target / before;
  for (const d of Object.keys(H.hist)) if (H.hist[d][id] > 0) H.hist[d][id] = Math.max(NUM.casino.stock.floor, stPx(H.hist[d][id] * scale));
  H.held[id] = Math.floor(stN(H.held[id]) * before / target);
  return true;
}
// 股數合併、超過 50 倍的分割（行情文件的 doc.sp，shared/stock/tw.js 收下新比例的前收時記的）：舊價照比例換、記一筆 peg.ev，
//   錢包、館方、槓桿單照那一筆換股數（總值不變）。只換一次；要在用新的價之前叫。
function stSplitApply(H, doc) {
  const sp = doc && doc.sp;
  if (!stBox(sp) || !stDay(H.day)) return;
  for (const id of Object.keys(sp)) {
    const e = sp[id], px = H.px[id], key = e && (e.ex || e.day);
    if (!stDef(id) || !stBox(e) || !stDay(e.day) || !(e.r > 0) || H.split[id] === key || e.day < H.day || !(px > 0)) continue;
    const ref = stOkPx(e.old) ? stDayBase(stMk(id), id, e.old, H.fx) : px, old = v => Math.abs(v / ref - 1) <= Math.abs(v / ref * e.r - 1); // 這個價還是舊比例嗎
    const late = !!e.late || !old(px), from = late ? ref : px, to = Math.floor(from * 100 / e.r) / 100; // 無條件捨去：換完的股數×新價不會比原來多，差額當零頭補現金
    if (!(to > 0)) continue;
    const move = v => Math.max(NUM.casino.stock.floor, stPx(v * to / from));
    H.peg.seq++; H.peg.ev.push(Object.assign({ seq: H.peg.seq, id, from, to, split: true, day: e.day, r: e.r }, late ? { late: true, ex: key } : null, casFxaUsd(id) ? { usd: true } : null));
    for (const d of Object.keys(H.hist)) if (H.hist[d][id] > 0 && (d < key || old(H.hist[d][id]))) H.hist[d][id] = move(H.hist[d][id]);
    H.held[id] = Math.floor(stN(H.held[id]) * e.r + 1e-9);
    if (!late) H.px[id] = to;
    if (!e.late && H.prev[id] > 0 && old(H.prev[id])) H.prev[id] = move(H.prev[id]);
    H.split[id] = key;
  }
}
// 手動換成真實價（11-15，翊文：「台股還停在 10,000 可以我們先手動改一次嗎」；那個固定動作 12-25 拿掉了，現在只剩測試用它造「換過比例」的莊家）：
//   closes ＝ { id: 最近壹次收盤的真實價 }。跟換日時壹樣用 stPegDirect（錢包照 peg.ev 換股數、市值不變；已經換過這個倍數的不再換）。回傳 [{ id, from, to }]
export function casStockPegNow(house, closes) {
  const H = casStockHouseFix(house), C = NUM.casino.stock, out = [];
  for (const id of STOCK_IDS) {
    const real = closes && closes[id], mult = stPegMult(id), before = H.px[id];
    if (!stOkPx(real) || !(mult > 0) || !(before > 0) || H.peg.dir[id] === mult) continue;
    const target = Math.max(C.floor, stPx(stPxMult(H, id) * real));
    stPegDirect(H, id, target, before, mult);
    H.px[id] = target; H.prev[id] = target;
    out.push({ id, from: before, to: target });
  }
  return out;
}
// ---------- 照真實股價的比例（規劃 2.8h） ----------
// 匯率：美元對台幣，合理範圍 15～60（超出的當壞資料）
const stOkFx = v => typeof v === "number" && isFinite(v) && v >= 15 && v <= 60;
// 一筆每日資料（stocksUs 的今天或 days 裡的某天）用的匯率：當天抓到的，沒有就用前壹天的（fxLast），再沒有 null
export const stFxOf = r => (r && stOkFx(r.fx) ? r.fx : r && stOkFx(r.fxLast) ? r.fxLast : null);
// 遊戲價 ＝ 這個倍數 × 真實價：台股 peg.tw；美股今天的匯率（H.fx），沒有就 peg.us。換股數的基準還是 stPegMult（固定），所以匯率變動只是價格漲跌、不換股數
const stPxMult = (H, id) => (casFxaUsd(id) ? 1 : stockIsUs(id) ? (stOkFx(H.fx) ? H.fx : NUM.casino.stock.peg.us) : stPegMult(id)); // 美股改用美金以後遊戲價就是美金價
export const stPegMult = id => (stockIsTw(id) ? NUM.casino.stock.peg.tw : stockIsUs(id) ? NUM.casino.stock.peg.us : 0);
// 壹天最多拉回幾（小數）：2 × 手續費 − drag，小於來回手續費加 drag；手續費改了自動跟著降
export const casStockPullMax = () => Math.max(0, 2 * NUM.casino.stock.feePct - NUM.casino.stock.drag) / 100;
const stOkPx = v => typeof v === "number" && isFinite(v) && v > 0;
// 某壹天（prevDay）收盤時，遊戲價已經算進去的真實價：doc 是 stocksTw／stocksUs 的資料（今天的，或 days 裡收進去的）。回傳 { id: { px, prev } }
function stRealMap(doc, prevDay) {
  const out = {};
  if (!doc || !stDay(prevDay)) return out;
  let close = null, prev = null;
  if (doc.day === prevDay) { close = {}; for (const id of Object.keys(doc.R || {})) if (doc.R[id] && stOkPx(doc.R[id].px)) close[id] = doc.R[id].px; prev = doc.prevReal; }
  else if (doc.days && doc.days[prevDay]) { close = doc.days[prevDay].close; prev = doc.days[prevDay].prev; }
  if (!close) return out;
  for (const id of Object.keys(close)) if (stOkPx(close[id])) out[id] = { px: close[id], prev: prev && stOkPx(prev[id]) ? prev[id] : null };
  return out;
}
// 換日前呼叫：前壹個遊戲日（house.stk.day）收盤的真實價，台股美股合起來
export function casStockReals(house, tw, us) {
  if (house) { const H = casStockHouseFix(house); stHoldMark(H, TW_IDS, tw); stHoldMark(H, US_IDS, us); } // 換日當天館方投資在盤中紀錄套上以前就會跑
  const H = casStockHouseFix(house);
  stSplitApply(H, tw); stSplitApply(H, us); // 換日前：股價比例變了的先換（不然收盤的新價會直接套在舊股數上）
  const out = Object.assign({}, stRealMap(tw, H.day), stRealMap(us, H.day));
  // 換股數那天之前的收盤是舊比例的，照比例換了才能拿來定今天的價
  for (const doc of [tw, us]) for (const [id, e] of Object.entries((doc && doc.sp) || {})) if (out[id] && e.r > 0 && e.day > H.day) out[id] = Object.assign({}, out[id], { px: stPx(out[id].px / e.r) });
  return out;
}
// 外面公司的名字最多留 20 個字，太長的補「…」：以前直接切，「ProShares Ultra Bloomberg…」變成「ProShares Ultra Bloo」，像打錯字（12-23）
export const stShortName = s => (s.length > 20 ? s.slice(0, 19).trimEnd() + "…" : s);
// 畫面要的真實價：只給「已經算進遊戲價」的那個（上壹個錨點，或還沒開盤時前壹收盤），不給即時的（不然不用看盤軟體就能搶跑）。syms：{ id: 代號 }（只有伺服器知道，shared 不寫死）
export function casStockSetReal(house, tw, us, day, syms, names) {
  const H = casStockHouseFix(house), sy = syms && typeof syms === "object" ? syms : {}, nm = names && typeof names === "object" ? names : {};
  H.sym = {}; for (const id of STOCK_IDS) if (typeof sy[id] === "string" && sy[id]) H.sym[id] = { sym: sy[id].slice(0, 12), name: typeof nm[id] === "string" ? stShortName(nm[id]) : "" };
  for (const doc of [tw, us]) {
    if (!doc || typeof doc !== "object") continue;
    let src = null;
    if (doc.day === day && doc.R) src = { R: doc.R, prev: doc.prevReal };
    else {
      const old = doc.day && doc.day < day && doc.R && Object.keys(doc.R).length ? { R: doc.R, prev: doc.prevReal, day: doc.day } : null;
      const key = doc.days ? Object.keys(doc.days).filter(d => d < day && doc.days[d].close).sort().pop() : null;
      src = old && (!key || old.day >= key) ? old : key ? { R: Object.fromEntries(Object.entries(doc.days[key].close).map(([k, v]) => [k, { px: v }])), prev: doc.days[key].prev } : null;
    }
    if (!src || !src.R) continue;
    for (const id of Object.keys(src.R)) {
      if (!STOCK_IDS.includes(id) || !src.R[id] || !stOkPx(src.R[id].px)) continue;
      const px = src.R[id].px, pv = src.prev && stOkPx(src.prev[id]) ? src.prev[id] : null;
      H.real[id] = { sym: typeof sy[id] === "string" ? sy[id] : "", name: typeof nm[id] === "string" ? nm[id] : "", px, chg: pv ? px / pv - 1 : 0 };
    }
  }
}
// 錢包照 house.stk.peg.ev 換股數：市值不變（股數 × 舊價 ÷ 新價，除不盡的零頭用籌碼補，從海外來，記 stockRebase）；這支的掛單全部取消、鎖住的籌碼退回。
// 每個交易開頭（碰到錢包時）呼叫壹次，已經換過的不會再換
export function casStockPegSync(w, house) {
  stMig(w, house);
  const S = casStockFix(w), H = casStockHouseFix(house);
  stSeed(S, H, w, house);
  casInCostSeed(w, house); // 館內股的舊持股也補成本記錄
  for (const e of H.peg.ev.filter(x => x.seq > S.peg).sort((a, b) => a.seq - b.seq)) {
    const name = stDef(e.id).name;
    if (e.usd) { stUsPeg(w, house, S, e, name); S.peg = e.seq; continue; }
    if (S.cost[e.id] == null && S.own[e.id] > 0) S.cost[e.id] = stBuyCost(e.from, S.own[e.id]); // 換股數之前還沒有成本記錄：用換之前的價算；換股數時總成本不變（市值不變，零頭用籌碼補不算成本）
    for (const o of S.orders.filter(x => x.id === e.id)) stDrop(w, S, o);
    { const f = e.late ? 0 : stN(S.frac[e.id]), cash = stUnitsValue(e.from, f); if (f > 0) { delete S.frac[e.id]; if (cash > 0) casWorldOut(w, house, "stockRebase", cash, NUM.casino.world); } } // 換比例：零碎股照換之前的價換成籌碼（決定 0160）
    const sh = stAtEx(S, e), keep = stN(S.own[e.id]) - sh; // keep：除權日以後才買的，不換
    if (sh > 0) {
      // 合股、大分割照股數比例算（換完的價四捨五入到分，不能拿它回推股數）
      const value = stValue(e.from, sh), ns = e.split ? Math.floor(sh * e.r + 1e-9) : Math.floor(value * 100 / stCents(e.to)), rem = Math.max(0, value - Math.floor(stCents(e.to) * ns / 100));
      if (keep + ns > 0) S.own[e.id] = keep + ns; else delete S.own[e.id];
      if (rem > 0) casWorldOut(w, house, "stockRebase", rem, NUM.casino.world);
      stNote(S, casFill(e.split ? CAS_STOCK.peg.merge : CAS_STOCK.peg.split, { name, from: casNum(sh), to: casNum(ns), rem: casNum(rem) }));
    }
    S.peg = e.seq;
  }
  S.peg = Math.max(S.peg, H.peg.seq);
  casStockDivSync(w, house, S, H);
  casStockHoldCost(w, house, S, H);
}
// ---------- 配股息（決定 0112） ----------
// 伺服器把抓到的除息、配股事件放進莊家（functions/stock/div.js 每小時抓 Yahoo，存 stocksDiv/latest；casino.js 每次交易前呼叫這個）。純函式：doc.ev 是 [{ id, kind, ex, amt|r }]
// 伺服器抓到的事件記「第壹次看到的時間」seen（看得出資料晚幾天到）。old：上次存的；以前就有、沒記到的留空
export function stDivSeen(old, ev, at) {
  const key = e => e.kind + "|" + e.id + "|" + e.ex, was = old && new Map(old.map(e => [key(e), e]));
  return ev.map(e => { const o = was && was.get(key(e)), seen = o ? o.seen : at; return seen ? Object.assign({}, e, { seen }) : e; });
}
const stSameEv = (a, b) => a.id === b.id && a.kind === b.kind && Math.abs(Date.parse(a.ex) - Date.parse(b.ex)) <= 10 * 86400000 && Math.abs((a.kind === "div" ? a.amt - b.amt : a.r - b.r) || 0) < 1e-6;
export function casStockSetDiv(house, doc) {
  const H = casStockHouseFix(house), list = doc && Array.isArray(doc.ev) ? doc.ev : [];
  const old = Object.fromEntries(H.div.ev.map(e => [e.key, e]));
  const now = new Set(list.filter(stBox).map(e => (e.kind === "split" ? "split" : "div") + "|" + e.id + "|" + e.ex)); // 這次資料裡有的：兩筆都在就是兩筆
  for (const e of list) {
    if (!stBox(e) || !stDef(e.id) || !stDay(e.ex)) continue;
    const kind = e.kind === "split" ? "split" : "div", key = kind + "|" + e.id + "|" + e.ex;
    if (kind === "div" ? !(+e.amt > 0 && +e.amt < 1e6) : !(+e.r > 1 && +e.r <= 50)) continue;
    const x = { key, id: e.id, kind, ex: e.ex, amt: kind === "div" ? +e.amt : 0, r: kind === "split" ? +e.r : 0 };
    if (!old[key] && Object.values(old).some(o => stSameEv(o, x) && !now.has(o.key))) continue; // 來源改了日子：還是舊的那筆（發過的不再發）
    old[key] = x;
  }
  const cut = H.day ? stAddDays(H.day, -NUM.casino.stock.div.keep) : "0000-00-00";
  H.div.ev = Object.values(old).filter(e => e.ex >= cut).sort((a, b) => (a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.key < b.key ? -1 : 1));
  if (doc && +doc.at > 0 && +doc.at >= (+H.div.at || 0)) { H.div.at = +doc.at; H.div.failed = Array.isArray(doc.failed) ? doc.failed.slice() : []; } // 伺服器哪時候抓的（lev.js 的 casLevExWait 要知道平倉以後抓過沒有）
  return H.div.ev.length;
}
// 這支股票的真實股利換成遊戲價：台股 ×1（NUM.casino.stock.peg.tw）、美股照今天的匯率；小數兩位
export const casStockDivPx = (H, id, amt) => stPx(amt * stPxMult(H, id));
// 股利所得稅率（%）：台股 30.11（分離課稅 28% ＋ 二代健保補充保費 2.11%）、美股 30（預扣）
export const casStockDivTaxPct = id => (stockIsUs(id) ? NUM.casino.stock.div.taxUs : NUM.casino.stock.div.taxTw);
// 資料晚到也照給（看那天開始時的持股，不看上次領息是哪天）。dv.since＝這個錢包從哪天開始有持股紀錄，之前的除息日不補領
// 錢包領股息、配股（每個交易開頭由 casStockPegSync 叫）。領的股數是「除息日開始時」的持股（S.dv.start 最早的那一天 ≥ 除息日；沒有紀錄的新錢包用現在的），所以除息日當天才買的人領不到
function casStockDivSync(w, house, S, H) {
  if (!stDay(H.day)) return;
  const start = stSnapLoad(S.dv);
  if (!stDay(S.dv.since)) { // 舊錢包第一次：從最早那天的持股紀錄開始；領過的清單以前滿了就丟舊的（分不出領過沒有），那種從上次領息那天開始
    const first = Object.keys(start).sort()[0];
    S.dv.since = (Object.keys(S.dv.done).length >= 120 ? S.dv.last : first || S.dv.last) || H.day;
  }
  if (!start[H.day]) start[H.day] = Object.assign({}, S.own); // 每個遊戲日第一次被碰到時記下持股（在任何買賣之前）
  const days = Object.keys(start).sort(), before = new Set(Object.keys(S.dv.done));
  S.dv.last = H.day;
  { const cut = stAddDays(H.day, -NUM.casino.stock.div.keep); for (const k of Object.keys(S.dv.done)) if (k.split("|")[2] < cut) delete S.dv.done[k]; } // 事件清單早就沒有的才丟
  const pay = (e, sh) => (casFxaUsd(e.id) ? stUsDivPay(w, house, S, H, e, sh) : stTwDivPay(w, house, S, H, e, sh));
  for (const e of H.div.ev) {
    if (S.dv.done[e.key] || e.ex > H.day) continue;
    S.dv.done[e.key] = 1;
    if (e.ex < S.dv.since) continue; // 開始有持股紀錄以前的除息日：不補領（也不補配股）
    const d = days.find(x => x >= e.ex), sh = d ? stN(start[d][e.id]) : stN(S.own[e.id]);
    if (!(sh > 0)) continue;
    if (!pay(e, sh)) { delete S.dv.done[e.key]; continue; } // 沒有匯率就留到下一次
    if (e.kind !== "split") continue;
    const bonus = Math.floor(sh * (e.r - 1) + 1e-9);
    if (!(bonus > 0)) continue;
    for (const x of days) if (x > e.ex) start[x][e.id] = stN(start[x][e.id]) + bonus; // 配股晚到：之後記的持股紀錄加上這次實際配到的股數
    // 配股之後的除息先發過了（那時還沒配到）：配到的股數補領
    for (const o of H.div.ev) if (o.kind === "div" && o.id === e.id && o.ex > e.ex && o.ex >= S.dv.since && before.has(o.key)) pay(o, bonus);
  }
  stSnapSave(S.dv, start);
}
// 持股紀錄：dv.log 是歷史（只存變動，存檔小）；dv.start 照舊格式（每天整份）只留最近壹天。
//  舊程式（部署中、退版）只看 dv.start：讀得懂、只是沒有歷史；它寫的那幾天換回來時蓋過 log
export function stSnapLoad(dv) {
  const full = Object.assign(stSnapOpen(stBox(dv.log) ? dv.log : {}, true), stSnapOpen(stBox(dv.start) ? dv.start : {}, false));
  return Object.fromEntries(Object.keys(full).filter(stDay).sort().map(d => [d, full[d]]));
}
export function stSnapSave(dv, full) {
  const ds = Object.keys(full).sort(), last = ds[ds.length - 1];
  if (!last) { dv.start = {}; delete dv.log; return; }
  dv.log = stSnapPack(full); dv.start = { [last]: Object.assign({}, full[last]) };
}
// 只存變動：最早那天整份，之後只記跟前壹筆不壹樣的，0＝沒了
export function stSnapOpen(snap, packed) {
  const out = {}; let cur = {};
  for (const d of Object.keys(snap).sort()) {
    cur = Object.assign({}, packed ? cur : null, snap[d]);
    for (const k of Object.keys(cur)) { const n = stN(cur[k]); if (n > 0) cur[k] = n; else delete cur[k]; }
    out[d] = cur;
  }
  return out;
}
export function stSnapPack(full) {
  const out = {}; let prev = null;
  for (const d of Object.keys(full).sort()) {
    const o = full[d], x = {};
    for (const k of Object.keys(o)) if (o[k] > 0 && (!prev || o[k] !== prev[k])) x[k] = o[k];
    if (prev) for (const k of Object.keys(prev)) if (prev[k] > 0 && !(o[k] > 0)) x[k] = 0;
    out[d] = x; prev = o;
  }
  return out;
}
// 兩個帳戶併成壹個（基金搬家，要在持股相加之前叫）：每天的持股相加。某邊沒有那天的紀錄，用它下壹筆（中間沒動過），沒有就用現在的
export function stSnapMerge(A, B) {
  const a = stSnapLoad(A.dv), b = stSnapLoad(B.dv), out = {};
  const at = (s, own, d) => { const k = Object.keys(s).sort().find(x => x >= d); return k ? s[k] : own; };
  for (const d of Object.keys(Object.assign({}, a, b))) {
    const o = Object.assign({}, at(a, A.own, d)), p = at(b, B.own, d);
    for (const id of Object.keys(p)) if (p[id] > 0) o[id] = stN(o[id]) + p[id];
    out[d] = o;
  }
  stSnapSave(A.dv, out);
}
function stTwDivPay(w, house, S, H, e, sh) {
  const name = stDef(e.id).name, W = NUM.casino.world;
  if (e.kind === "div") {
    const each = casStockDivPx(H, e.id, e.amt), gross0 = stSellGet(each, sh);
    if (!(gross0 > 0)) return true;
    const got = casWorldOut(w, house, "dividend", gross0, W); // 錢由海外付（沒有池子上限的部分）
    if (got <= 0) return true;
    const tax = Math.min(got, Math.ceil(got * Math.round(casStockDivTaxPct(e.id) * 100) / 10000)); // 股利所得稅：進位（跟手續費一致）
    if (tax > 0) { w.chips -= tax; casPoolGain(house, "gov", "divTax", tax); }
    casCount(house, "dividend", got); if (tax > 0) casCount(house, "divTax", tax);
    stNote(S, casFill(CAS_STOCK.div.pay, { name, n: casNum(sh), each: casPx(each), got: casNum(got), tax: casNum(tax), net: casNum(got - tax) }));
  } else {
    const exact = sh * (e.r - 1), bonus = Math.floor(exact + 1e-9), px = (H.hist[e.ex] && H.hist[e.ex][e.id]) || H.px[e.id], frac = Math.floor((exact - bonus) * px);
    if (S.cost[e.id] == null && S.own[e.id] > 0) S.cost[e.id] = stBuyCost(px * e.r, S.own[e.id]); // 配股之前還沒有成本記錄：用除權前的價（配股後價低了）
    if (bonus > 0) { S.own[e.id] = stN(S.own[e.id]) + bonus; H.held[e.id] = stN(H.held[e.id]) + bonus; } // 總成本不變（股數多了、單位成本低了）
    const cash = frac > 0 ? casWorldOut(w, house, "stockRebase", frac, W) : 0; // 配股的零股用現金補（跟換股數的零頭同壹個來源）
    casCount(house, "stockSplit", Math.max(1, bonus));
    stNote(S, casFill(CAS_STOCK.div.split, { name, n: casNum(sh), bonus: casNum(bonus), cash: casNum(cash) }));
  }
  return true;
}
// 持有成本（規劃 2.8l，取代 drag）：每過壹天（換日），館外股票持股市值的 holdPct% 從錢包搬進博物館資金（搬，不是燒掉）。壹次最多補 7 天；
// 第壹次碰到（沒有記錄）只記今天，不補扣。持股市值用現在的價算（換日後第壹次碰到錢包時扣）
function casStockHoldCost(w, house, S, H) {
  const C = NUM.casino.stock;
  if (!C.direct || !stDay(H.day)) return;
  const last = stDay(S.hold0) ? S.hold0 : null;
  if (casFxaOn() && !fxaUsdRate(house) && US_IDS.some(id => S.own[id] > 0)) return; // 美股持有成本要匯率換算，沒有就下一次再扣
  S.hold0 = H.day;
  if (!last || last >= H.day) return;
  const days = Math.min(7, Math.round((Date.parse(H.day + "T00:00:00Z") - Date.parse(last + "T00:00:00Z")) / 86400000));
  let mv = 0;
  for (const id of Object.keys(S.own)) if (stDef(id) && H.px[id] > 0 && !casFxaUsd(id)) mv += stValue(H.px[id], S.own[id]);
  const cost = Math.min(Math.max(0, w.chips), Math.floor(mv * C.holdPct / 100 * days));
  if (cost > 0) { w.chips -= cost; house.budget += cost; casCount(house, "stockHold", cost); }
  if (casFxaOn()) stUsHoldCost(w, house, S, H, days);
}
// 美股的持有成本：先扣美金，不夠的照即時匯率扣籌碼
function stUsHoldCost(w, house, S, H, days) {
  let mv = 0;
  for (const id of US_IDS) if (S.own[id] > 0 && H.px[id] > 0) mv += stCents(H.px[id]) * S.own[id];
  const usd = Math.floor(mv * NUM.casino.stock.holdPct / 100 * days), rate = fxaUsdRate(house);
  if (!(usd > 0) || !rate) return;
  const a = Math.min(usd, casFxaFix(w).bal.USD);
  if (a > 0 && fxaFeeToPool(w, house, a, "fxaFee", "budget", rate)) casCount(house, "stockHold", fxaChips(a, rate));
  const chips = Math.min(Math.max(0, w.chips), fxaChips(usd - a, rate));
  if (chips > 0) { w.chips -= chips; house.budget += chips; casCount(house, "stockHold", chips); }
}

// ---------- 買賣 ----------
// 成本記錄（11-14，資本利得稅）：有持股卻沒有成本記錄的舊持股，成本 ＝ 第壹次碰到時的價 × 股數（之前的漲幅不抽稅）。每次碰到錢包（casStockPegSync）、買賣時補
const stSeed = (S, H, w, house) => { for (const id of Object.keys(S.own)) if (S.cost[id] == null && H.px[id] > 0) { const c = casFxaUsd(id) ? stUsSeed(w, house, H.px[id], S.own[id]) : stBuyCost(H.px[id], S.own[id]); if (c > 0) S.cost[id] = c; } };
// 美股成本：自己的記美分；帶單、跟單子帳戶照舊記籌碼（沒有匯率就先不補）
const stUsSeed = (w, house, px, n) => (fxaIsAcct(w) ? (fxaUsdRate(house) ? fxaChips(stCents(px) * n, fxaUsdRate(house)) : 0) : stCents(px) * n);
// 美股改用美金：每個錢包第一次碰到時搬家
const stMig = (w, house, day) => { if (casFxaOn() && house) { const H = casStockHouseFix(house); casFxaMigWallet(w, house, day || H.day); } };
// 證交稅（決定 0111）：賣出金額 × 稅率，無條件進位、最少 1（捨去的話小單拆開就逃稅）；不超過賣出拿到的錢（扣完手續費）。台股、館內股收，美股 taxUs（預設不收）
export const casStockTaxPct = id => (stockIsUs(id) ? NUM.casino.stock.taxUs : NUM.casino.stock.taxPct);
export const casStockTax = (id, gross, fee) => { const pc = Math.round(casStockTaxPct(id) * 100); return pc > 0 && gross > 0 ? Math.min(Math.max(0, gross - fee), Math.max(1, Math.ceil(gross * pc / 10000))) : 0; };
// 費用的字（決定 0136）：0 寫「免手續費」，不寫「0%」
export const casFeeText = p => (+p > 0 ? +p + "%" : "免手續費");
// 這支館外股的手續費 %（決定 0136）：台股、美股各有自己的 feeOut，館內股、集團股用 feePct
export const casStockFeePct = id => { const O = NUM.casino.stock.feeOut; if (id === "grp" || String(id).startsWith("gs-")) return gsFeePct(); return O && stockIsUs(id) && O.us != null ? O.us : O && stockIsTw(id) && O.tw != null ? O.tw : NUM.casino.stock.feePct; };
const stFee = (n, id) => Math.ceil(n * casStockFeePct(id) / 100);
// 全館持股總市值（莊家曝險看這個）
export const casStockExposure = house => { const H = casStockHouseFix(house); return STOCK_IDS.reduce((s, id) => s + H.px[id] * H.held[id] * (casFxaUsd(id) ? casFxaRates(house).USD : 1), 0); };
const stSoldToday = (S, day) => (S.sold.day === day ? S.sold.n : 0);
const stNetToday = (H, day) => (H.net.day === day ? H.net.n : 0);

const stLocked = (S, id) => S.orders.reduce((a, o) => a + (o.kind !== "buy" && o.id === id ? o.n : 0), 0);

// 買 shares 股。回傳 { ok, lines } 或 { ok:false, reason }
export function casStockBuy(w, house, id, shares, day, t, opts) {
  stMig(w, house, day);
  if (casFxaUsd(id)) return stUsBuy(w, house, id, { shares }, day, t, opts); // 美股改用美金（決定 0177）
  const C = NUM.casino.stock, S = casStockFix(w), H = casStockHouseFix(house);
  if (!stDef(id) || !stDay(day)) return { ok: false, reason: CAS_STOCK.bad };
  if (casStockIdHalt(house, id, day, t)) return { ok: false, reason: stHaltWhy(house, id, day) };
  const n = Math.floor(Number(String(shares == null ? "" : shares).replace(/[,，\s]/g, "")));
  if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: CAS_STOCK.bad };
  const px = H.px[id], cost = stBuyCost(px, n), fee = stFee(cost, id);
  if (cost + fee > w.chips) return { ok: false, reason: CAS_STOCK.poor };
  stSeed(S, H, w, house);
  casWorldIn(w, house, "stockBuy", cost); // 錢給海外（house.ext 變多，不是燒掉）
  w.chips -= fee; casPoolGain(house, "budget", "stockFee", fee); casCount(house, "stockFee", fee); // 手續費進博物館資金（搬，不是憑空；拚經濟也是這樣直接動博物館資金）
  S.own[id] = stN(S.own[id]) + n;
  S.cost[id] = stN(S.cost[id]) + cost + fee; // 總成本含買進手續費
  S.fee += fee;
  H.held[id] = stN(H.held[id]) + n;
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "b", n, p: px, f: fee });
  return { ok: true, n, px, cost, fee, lines: [casFill(CAS_STOCK.buyOk, { name: stDef(id).name, n: casNum(n), px: casPx(px), cost: casNum(cost), fee: casNum(fee) })] };
}

// 賣 shares 股（"max" ＝全賣）
// opts.free ＝賣股還債（shared/bank/debt.js）：不受壹人壹天賣出上限、不算進今天賣出的額度和全館淨賣出
export function casStockSell(w, house, id, shares, day, t, opts) {
  const free = !!(opts && opts.free);
  stMig(w, house, day);
  if (shares === "max" && !free && stDef(id) && stN(casStockFix(w).frac[id]) > 0) return casStockSellAmt(w, house, id, "max", day, t, opts); // 有零碎股：全賣連零碎的壹起賣（決定 0160）
  if (casFxaUsd(id)) return stUsSell(w, house, id, { shares }, day, t, opts);
  const C = NUM.casino.stock, S = casStockFix(w), H = casStockHouseFix(house);
  if (!stDef(id) || !stDay(day)) return { ok: false, reason: CAS_STOCK.bad };
  if (casStockIdHalt(house, id, day, t)) return { ok: false, reason: stHaltWhy(house, id, day) };
  const have0 = stN(S.own[id]), have = Math.max(0, have0 - stLocked(S, id)); // 掛單鎖住的股不能賣
  if (have0 <= 0) return { ok: false, reason: CAS_STOCK.none };
  if (have <= 0) return { ok: false, reason: casFill(CAS_STOCK.order.noShares, { n: 0 }) };
  let n = shares === "max" ? have : Math.floor(Number(String(shares == null ? "" : shares).replace(/[,，\s]/g, "")));
  if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: CAS_STOCK.bad };
  if (n > have) return { ok: false, reason: casFill(have0 > have ? CAS_STOCK.order.noShares : CAS_STOCK.notEnough, { n: casNum(have) }) };
  const px = H.px[id], gross = stSellGet(px, n), fee = stFee(gross, id);
  stSeed(S, H, w, house);
  // 證交稅（決定 0111，取代資本利得稅）：賣出金額的 taxPct%（美股不收），不管賺賠；成本照股數比例扣（平均成本法）只用在損益顯示
  const fr = stN(S.frac[id]), costOut = n >= have0 && !fr ? stN(S.cost[id]) : Math.floor(stN(S.cost[id]) * n * ST_FRAC / (have0 * ST_FRAC + fr)), profit = gross - fee - costOut, tax = casStockTax(id, gross, fee), net = gross - fee - tax;
  // 壹人壹天賣出上限
  if (!free && stSoldToday(S, day) + gross > casSellCap(w)) return { ok: false, reason: casFill(CAS_STOCK.sellDay, { cap: casSellMoney(casSellCap(w)), n: casNum(Math.max(0, casSellCap(w) - stSoldToday(S, day))), up: casSellTip(w) }) };
  casWorldOut(w, house, "stockSell", gross, NUM.casino.world); // 海外付（house.ext 變少）
  w.chips -= fee + tax; casPoolGain(house, "budget", "stockFee", fee); casCount(house, "stockFee", fee);
  if (tax > 0) { casPoolGain(house, "gov", "stockTax", tax); casCount(house, "stockTax", tax); } // 資本利得稅進政府帳（決定 0110；以前進博物館資金）；日報看 house.act.stockTax
  S.own[id] = have0 - n;
  if (S.own[id] <= 0 && !fr) { delete S.own[id]; delete S.cost[id]; } else { if (S.own[id] <= 0) delete S.own[id]; S.cost[id] = Math.max(1, stN(S.cost[id]) - costOut); }
  S.gain += profit; // 累計賣出賺賠（扣稅前）
  S.fee += fee;
  if (!free) S.sold = { day, n: stSoldToday(S, day) + gross };
  H.held[id] = Math.max(0, stN(H.held[id]) - n);
  if (!free) H.net = { day, n: stNetToday(H, day) + gross };
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "s", n, p: px, f: fee, x: tax, g: profit, r: free });
  return { ok: true, n, px, gross, fee, tax, profit, net, lines: [casFill(CAS_STOCK.sellOk, { name: stDef(id).name, n: casNum(n), px: casPx(px), net: casNum(net), fee: casNum(fee), taxText: tax > 0 ? "，證交稅 " + casNum(tax) : "" })] };
}

// ---------- 零碎股：照金額買賣（決定 0160，翊文 11-27「輸入金額而非股數的零碎股交易」）----------
// 只有館外股（台股、美股）。買：amt 是這次最多花多少（含手續費），買得到幾個萬分之壹股就買幾個；賣：amt 是想賣出的金額（扣手續費、稅之前），"max" ＝ 全賣（含零碎）。
// 其他規則（停盤、賣出上限、證交稅、成本照比例扣）跟整數股壹樣；錢壹樣從海外進出（casWorldIn／casWorldOut）
const stAmt = v => Math.floor(Number(String(v == null ? "" : v).replace(/[,，\s]/g, "")));
const stSetUnits = (S, H, id, u) => {
  const before = stN(S.own[id]), own = Math.floor(u / ST_FRAC), f = u - own * ST_FRAC;
  if (own > 0) S.own[id] = own; else delete S.own[id];
  if (f > 0) S.frac[id] = f; else delete S.frac[id];
  H.held[id] = Math.max(0, stN(H.held[id]) + own - before); // 莊家曝險只算整數股（零碎的每人每支最多壹股，略過）
};
export const casUnitsText = u => (u % ST_FRAC ? casExact(Math.floor(u / ST_FRAC)) + "." + String(u % ST_FRAC).padStart(4, "0").replace(/0+$/, "") : casNum(u / ST_FRAC));
export function casStockBuyAmt(w, house, id, amt, day, t, opts) {
  stMig(w, house, day);
  if (casFxaUsd(id)) return stUsBuy(w, house, id, { amt }, day, t, opts);
  const S = casStockFix(w), H = casStockHouseFix(house);
  if (!stDef(id) || !stDay(day)) return { ok: false, reason: CAS_STOCK.bad }; // stDef 只認館外股
  if (casStockIdHalt(house, id, day, t)) return { ok: false, reason: stHaltWhy(house, id, day) };
  const A = stAmt(amt), px = H.px[id], c = stCents(px);
  if (!Number.isFinite(A) || A <= 0 || !(c > 0)) return { ok: false, reason: CAS_STOCK.bad };
  if (A > w.chips) return { ok: false, reason: CAS_STOCK.poor };
  if (A < NUM.casino.stock.fracMin) return { ok: false, reason: casFill(CAS_STOCK.frac.min, { n: casNum(NUM.casino.stock.fracMin) }) }; // 太小的金額：零碎股市值捨去後一買就是 0（12-01）
  const costOf = u => Math.ceil(c * u / ST_FRAC / 100), tot = u => { const k = costOf(u); return k + stFee(k, id); };
  let u = Math.floor(A * 100 * ST_FRAC / (c * (1 + casStockFeePct(id) / 100)));
  while (u > 0 && tot(u) > A) u--;
  const cost = costOf(u), fee = stFee(cost, id);
  if (u <= 0 || cost <= 0) return { ok: false, reason: CAS_STOCK.frac.tooSmall };
  stSeed(S, H, w, house);
  casWorldIn(w, house, "stockBuy", cost);
  w.chips -= fee; casPoolGain(house, "budget", "stockFee", fee); casCount(house, "stockFee", fee);
  stSetUnits(S, H, id, stUnits(S, id) + u);
  S.cost[id] = stN(S.cost[id]) + cost + fee;
  S.fee += fee;
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "b", n: u / ST_FRAC, p: px, f: fee });
  return { ok: true, n: u / ST_FRAC, px, cost, fee, lines: [casFill(CAS_STOCK.buyOk, { name: stDef(id).name, n: casUnitsText(u), px: casPx(px), cost: casNum(cost), fee: casNum(fee) })] };
}
// 清掉不到 1 籌碼的零頭（翊文 12-01）：不動籌碼、不收費和稅、不算進每天賣出上限；成本記成虧損。賣的錢捨去本來就是 0，所以沒有套利
function stDustClear(w, S, H, id, u, px, day, t, house) {
  stSeed(S, H, w, house);
  const costOut = stN(S.cost[id]);
  stSetUnits(S, H, id, 0); delete S.cost[id]; S.gain -= costOut;
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "s", n: u / ST_FRAC, p: px, f: 0, x: 0, g: -costOut });
  return { ok: true, n: u / ST_FRAC, px, gross: 0, fee: 0, tax: 0, profit: -costOut, net: 0, dust: true, lines: [casFill(CAS_STOCK.frac.dustOk, { name: stDef(id).name, n: casUnitsText(u) })] };
}
export function casStockSellAmt(w, house, id, amt, day, t, opts) {
  stMig(w, house, day);
  if (casFxaUsd(id)) return stUsSell(w, house, id, { amt }, day, t, opts); // 金額是美金
  const S = casStockFix(w), H = casStockHouseFix(house);
  if (!stDef(id) || !stDay(day)) return { ok: false, reason: CAS_STOCK.bad }; // stDef 只認館外股
  if (casStockIdHalt(house, id, day, t)) return { ok: false, reason: stHaltWhy(house, id, day) };
  const all = stUnits(S, id), have = Math.max(0, all - stLocked(S, id) * ST_FRAC), px = H.px[id], c = stCents(px);
  if (all <= 0) return { ok: false, reason: CAS_STOCK.none };
  if (have <= 0) return { ok: false, reason: casFill(CAS_STOCK.order.noShares, { n: 0 }) };
  let u;
  if (amt === "max") u = have;
  else {
    const A = stAmt(amt);
    if (!Number.isFinite(A) || A <= 0 || !(c > 0)) return { ok: false, reason: CAS_STOCK.bad };
    u = Math.ceil(A * 100 * ST_FRAC / c);
    if (u > have) return { ok: false, reason: casFill(CAS_STOCK.frac.notEnough, { v: casNum(stUnitsValue(px, have)) }) };
  }
  const gross = Math.floor(c * u / ST_FRAC / 100), fee = stFee(gross, id);
  if (gross <= 0 && amt === "max" && u === all) return stDustClear(w, S, H, id, u, px, day, t, house); // 全賣不到 1 籌碼的零頭：清掉，不拿錢（12-01）
  if (gross <= 0) return { ok: false, reason: CAS_STOCK.frac.tooSmall };
  stSeed(S, H, w, house);
  const costOut = u >= all ? stN(S.cost[id]) : Math.floor(stN(S.cost[id]) * u / all), profit = gross - fee - costOut, tax = casStockTax(id, gross, fee), net = gross - fee - tax;
  if (stSoldToday(S, day) + gross > casSellCap(w)) return { ok: false, reason: casFill(CAS_STOCK.sellDay, { cap: casSellMoney(casSellCap(w)), n: casNum(Math.max(0, casSellCap(w) - stSoldToday(S, day))), up: casSellTip(w) }) };
  casWorldOut(w, house, "stockSell", gross, NUM.casino.world);
  w.chips -= fee + tax; casPoolGain(house, "budget", "stockFee", fee); casCount(house, "stockFee", fee);
  if (tax > 0) { casPoolGain(house, "gov", "stockTax", tax); casCount(house, "stockTax", tax); }
  stSetUnits(S, H, id, all - u);
  if (all - u <= 0) delete S.cost[id]; else S.cost[id] = Math.max(1, stN(S.cost[id]) - costOut);
  S.gain += profit; S.fee += fee;
  S.sold = { day, n: stSoldToday(S, day) + gross };
  H.net = { day, n: stNetToday(H, day) + gross };
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "s", n: u / ST_FRAC, p: px, f: fee, x: tax, g: profit });
  return { ok: true, n: u / ST_FRAC, px, gross, fee, tax, profit, net, lines: [casFill(CAS_STOCK.sellOk, { name: stDef(id).name, n: casUnitsText(u), px: casPx(px), net: casNum(net), fee: casNum(fee), taxText: tax > 0 ? "，證交稅 " + casNum(tax) : "" })] };
}

// 畫面要的：這支最近一次（或下一次）的除息日、每股配多少（遊戲價單位，沒資料 null）
function stDivInfo(H, id, day) {
  const L = H.div.ev.filter(e => e.id === id && e.kind === "div").sort((a, b) => (a.ex < b.ex ? -1 : 1)), last = L[L.length - 1];
  return last ? { ex: last.ex, each: casStockDivPx(H, id, last.amt), future: last.ex > day } : null;
}
// ---------- 畫面要的 ----------
// 回傳 { list: [{ id, name, line, kind, price, chg, mine, value }], fee, halt, exposeLeft, sellLeft, total }
// stale：哪幾支今天沒有新資料（shared/stock/core.js 的 outStockStale）。標出來，不要讓人以為真的沒漲跌
const stLastSession = (T, id) => { // 最近壹場（有兩個以上的價）的盤中走勢
  const P = T && stBox(T.past) ? T.past : {};
  for (const d of Object.keys(P).sort().reverse()) {
    const ser = P[d] && P[d][id];
    if (Array.isArray(ser) && ser.length > 1) return { day: d, from: stN(T.pastFrom && T.pastFrom[d]), ser: ser.slice(), base: stN(T.pastBase && T.pastBase[d] && T.pastBase[d][id]) || null };
  }
  return null;
};
export function casStockView(w, house, day, t, stale) {
  stMig(w, house, day);
  const C = NUM.casino.stock, S = casStockFix(w), H = casStockHouseFix(house);
  const old = Array.isArray(stale) ? stale : [];
  const list = OUT_STOCKS.map(d => {
    const mk = stMk(d.id), tw = mk === "tw", price = H.px[d.id], mine = stN(S.own[d.id]), frac = stN(S.frac[d.id]) / ST_FRAC, has = mine > 0 || frac > 0; // frac：零碎股（0～0.9999 股，決定 0160）
    // 「今天」的漲跌跟今天的開盤基準比（盤中價就是從這個基準算的），不是跟 H.prev。11-14 翊文：紅爪晶片盤中壹路跌卻顯示 ▲0.4%——
    //   11-13 那天 05:00 換日還是舊做法（把前壹晚美股的漲跌套進價格），H.prev 是那之前的價，所以「今天」把昨晚的漲幅也算進來了
    const base = mk && H[mk] && H[mk].day === day && H.hist[day] && H.hist[day][d.id] > 0 ? H.hist[day][d.id] : 0, prev = base || H.prev[d.id];
    const costTotal = has ? (S.cost[d.id] != null ? S.cost[d.id] : stBuyCost(price, mine)) : 0, dayChg = prev > 0 ? Math.round((mine + frac) * (price - prev)) : 0, value = stUnitsValue(price, stUnits(S, d.id)); // 持股明細（跟館內股同樣的欄位，casInView）：costTotal 總成本（含買進手續費；還沒有記錄的舊持股用現價）、avgCost 單位成本、dayChg 今天的市值變動（籌碼）、dayPct 今天的漲跌幅（比例）、pnl 未實現損益、pnlPct 損益比例
    return { id: d.id, name: d.name, fee: casStockFeePct(d.id) / 100, taxPct: casStockTaxPct(d.id) / 100, cat: d.cat || null, line: d.intro, kind: "out", price, prevClose: prev, chg: prev > 0 ? (price - prev) / prev : 0, mine, frac, value,
      costTotal, avgCost: has ? Math.round(costTotal / (mine + frac) * 100) / 100 : 0, dayChg, dayPct: prev > 0 ? (price - prev) / prev : 0, pnl: value - costTotal, pnlPct: costTotal > 0 ? (value - costTotal) / costTotal : 0, tax: casStockTaxPct(d.id) / 100, locked: stLocked(S, d.id), free: Math.max(0, mine - stLocked(S, d.id)),
      stale: casStockHeld(house, d.id) ? CAS_STOCK.held : old.includes(d.id) ? (mk === "us" && usHoliday(day) ? stHolText(day) : CAS_STOCK.stale) : null,
      // 11-14（規劃 2.8d）：market "tw" 台股盤中會動；halted 這支現在不能買賣；twState 台股的狀態（pre 開盤前、pending 等開盤價、open、closed）；
      //   intraday 今天盤中每分鐘的價（從 intradayFrom 分鐘起，0 ＝ 09:00；其他股票是空陣列）；fresh 價格自從玩家上次按「看過了」之後變過
      //   11-14（規劃 2.8i）：美股也盤中了：usState 美股的狀態（pre、pending、open、closed；其他股是 null）；intraday／intradayFrom 美股 ＝ 從美東 09:30 起算的分鐘（0 ＝ 09:30）
      div: stDivInfo(H, d.id, day), market: mk || "us", halted: casStockIdHalt(house, d.id, day, t), twState: tw ? H.tw.st : null, usState: mk === "us" ? H.us.st : null,
      intraday: mk && H[mk].day === day && Array.isArray(H[mk].ser[d.id]) ? H[mk].ser[d.id].slice() : [], intradayFrom: mk && H[mk].day === day ? H[mk].from : 0,
      // 11-17 翊文：「這個圖應該保留昨天股市結束之後的摺線圖吧?」：今天還沒有盤中的價（開盤前、等開盤價、休市）就給最近壹場的走勢 lastSession { day, from, ser, base 那天的昨收 }
      lastSession: mk && !(H[mk].day === day && Array.isArray(H[mk].ser[d.id]) && H[mk].ser[d.id].length) ? stLastSession(H[mk], d.id) : null,
      fresh: S.seen[d.id] !== price,
      // 11-14（規劃 2.8h）：real 真實代號、已經算進遊戲價的真實價、真實漲跌 %（沒有資料是 null）；mult 遊戲價 ＝ 倍數 × 真實價
      real: H.real[d.id] ? Object.assign({}, H.real[d.id]) : null, code: H.sym && H.sym[d.id] ? Object.assign({}, H.sym[d.id]) : null, mult: stPxMult(H, d.id) };
  }).map(x => (casFxaUsd(x.id) ? stUsView(w, house, S, H, x) : x));
  const out = {
    list, cats: OUT_CATS.map(c => ({ id: c.id, name: c.name })), fee: C.feePct / 100, feeTw: casStockFeePct(TW_IDS[0]) / 100, feeUs: casStockFeePct(US_IDS[0]) / 100, taxPct: C.taxPct / 100, taxUsPct: C.taxUs / 100, halt: false, // halt：舊欄位，不再有全館停盤，看每支的 halted
    tw: { state: H.tw.day === day ? H.tw.st : "closed", from: C.tw.from, len: C.tw.len },
    us: { state: H.us.day === day ? H.us.st : "closed", from: usT(day).open, len: mkLen("us", day), early: usEarlyClose(day), reg: usT(day).reg || 0, pre: usT(day).pre || 0, night: usT(day).night || 0, rest: usT(day).rest || null, start: usStartIdx(day) }, // night：第幾分鐘起是夜盤（之前是盤後）；rest：中間休息的分鐘；start：今天從第幾分鐘才開始（決定 0187） // pre：第幾分鐘起是盤前（之前是夜盤，決定 0186）；reg：第幾分鐘起是正常盤（決定 0159）；from 美東當天 00:00 起算的分鐘（−180 ＝ 前壹天 21:00）；len 1140 分鐘
    usOpenAt: usOpenMs(day), // 這個遊戲日美股開盤的毫秒（日光節約已算進去；畫面要顯示台灣時間幾點開盤用 new Date(usOpenAt)，收盤 ＝ usOpenAt ＋ len×60000）
   
    total: list.reduce((s, x) => s + (x.cur === "USD" ? x.valueTwd : x.value), 0), feePaid: S.fee,
    exposeLeft: null, // 跟海外買賣（11-14）：沒有莊家的上限了
    bankroll: house.bankroll, houseBroke: false,
    ...casSellView(w, stSoldToday(S, day)),
    orders: S.orders.map(o => Object.assign({ no: o.no, market: IN_IDS.includes(o.id) ? "in" : stMk(o.id) || "us", kind: o.kind, kindName: CAS_STOCK.order.kinds[o.kind], id: o.id, name: stOrderName(o), n: o.n, px: o.px, now: IN_IDS.includes(o.id) ? casInPrice(house, o.id, day, t).px : H.px[o.id], day: o.day, exp: o.exp, lock: o.kind === "buy" ? o.hold : 0, lockShares: o.kind === "buy" ? 0 : o.n },
      o.cur === "USD" ? { cur: "USD", pay: o.pay, back: o.back, lockUsd: o.lockUsd / 100 } : null)),
    orderLeft: Math.max(0, C.order.max - S.orders.length), orderMax: C.order.max, orderPerStock: C.order.perStock, orderDays: C.order.days,
    cancelLeft: Math.max(0, C.order.cancelDay - (S.cx.day === day ? S.cx.n : 0)), lockChips: S.hold,
    orderRule: CAS_STOCK.order.rule,
    soon: CAS_STOCK.soon, // 館內五家店、槓桿、放空、當沖還沒做
  };
  if (casFxaOn()) out.fxa = stUsFxaView(w, house, day, out.list);
  return out;
}
// 美股那幾支換成美金給畫面（規劃 11.5）
function stUsView(w, house, S, H, x) {
  const rate = casFxaRates(house).USD, units = stUnits(S, x.id), has = units > 0, valueC = Math.floor(stCents(x.price) * units / ST_FRAC);
  let costC = 0;
  if (has) { const c = S.cost[x.id]; costC = c == null ? Math.floor(stCents(x.price) * units / ST_FRAC) : fxaIsAcct(w) ? (rate > 0 ? Math.round(c / rate * 100) : 0) : c; }
  const shares = units / ST_FRAC;
  return Object.assign(x, { cur: "USD", value: valueC / 100, costTotal: costC / 100, avgCost: has ? Math.round(costC / shares) / 100 : 0, dayChg: x.prevClose > 0 ? Math.round(shares * (x.price - x.prevClose) * 100) / 100 : 0,
    pnl: (valueC - costC) / 100, pnlPct: costC > 0 ? (valueC - costC) / costC : 0, twd: Math.floor(x.price * rate), valueTwd: fxaChips(valueC, rate) });
}
function stUsFxaView(w, house, day, list) {
  const R = casFxaRates(house), us = list.filter(x => x.cur === "USD");
  return { on: true, rate: R.USD, stale: !!R.stale.USD, quiet: fxaQuietNow(house && house._fx, "TWD", "USD"), usdBal: casFxaFix(w).bal.USD / 100, totalUsd: Math.round(us.reduce((s, x) => s + x.value * 100, 0)) / 100, totalUsdTwd: us.reduce((s, x) => s + x.valueTwd, 0), blocked: fxaOwes(w, day) ? CAS_FXA.owe : null };
}
// 館外七支＋館內五家店壹起給畫面（館內店排前面）。館內股的格式：market "in"、intraday（每 inDay.step 分鐘一個價）、intradayFrom、halted、fresh；外層 inDay
export function casStockViewAll(w, house, day, t, stale) {
  const v = casStockView(w, house, day, t, stale), iv = casInView(w, house, day, t);
  v.list = iv.list.concat(v.list);
  v.inDay = iv.inDay; v.inCap = iv.cap; v.inSellLeft = iv.sellLeft; v.inExposeLeft = iv.exposeLeft; v.inRule = iv.rule;
  v.total += iv.total; v.feePaid += iv.feePaid;
  return v;
}
// 存在股票裡的錢（記帳快照用：持股市值是帳面的，錢其實在莊家那裡，所以不加進總額）
export const casStockValue = (w, house) => { stMig(w, house); const S = casStockFix(w), H = casStockHouseFix(house); return STOCK_IDS.reduce((s, id) => s + stWorth(H, house, id, stUnits(S, id)), 0) + S.hold + casInValueApprox(w, house); }; // 鎖在買單裡的籌碼也算玩家的
// u 個單位（萬分之一股）現在值多少籌碼：美股改用美金以後照即時匯率換
export const casStockWorth = (house, id, u) => stWorth(casStockHouseFix(house), house, id, u);
const stWorth = (H, house, id, u) => { const px = H.px[id] || 0; return !(u > 0) ? 0 : casFxaUsd(id) ? fxaChips(Math.floor(stCents(px) * u / ST_FRAC), casFxaRates(house).USD) : stUnitsValue(px, u); };
export function casStockTakeNotes(w) { const S = casStockFix(w); const n = S.notes; S.notes = []; return n; }


// ---------- 限價單、停損單（規劃 2.8c，只做現股） ----------
const stOrderName = o => (stDef(o.id) || IN_STOCKS.find(s => s.id === o.id)).name; // 館內店的單也在這張清單裡（shared/stock/in.js 的 casInOrder）
const stKind = o => CAS_STOCK.order.kinds[o.kind];
const stNote = (S, line) => { S.notes.push(line); S.notes = S.notes.slice(-8); };
// 下單。kind：buy 限價買、sell 限價賣、stop 停損賣；px 限價（整數）。下單時價格要比現價「更有利」，不然就等於市價單（會變成偷看價格的洞）
export function casStockOrder(w, house, kind, id, shares, px, day, t, opts) {
  if (IN_IDS.includes(id)) return casInOrder(w, house, kind, id, shares, px, day, t); // 館內五家店：莊家當對手盤（規劃 2.8g）
  stMig(w, house, day);
  const C = NUM.casino.stock, O = CAS_STOCK.order, S = casStockFix(w), H = casStockHouseFix(house);
  if (!ORDER_KINDS.includes(kind) || !stDef(id) || !stDay(day)) return { ok: false, reason: CAS_STOCK.bad };
  if (casStockIdHalt(house, id, day, t)) return { ok: false, reason: stHaltWhy(house, id, day) };
  const num = v => Math.floor(Number(String(v == null ? "" : v).replace(/[,，\s]/g, "")));
  const n = num(shares), p = stPx(Number(String(px == null ? "" : px).replace(/[,，s]/g, "")));
  if (!Number.isFinite(n) || n <= 0 || !Number.isFinite(p) || p < C.floor) return { ok: false, reason: CAS_STOCK.bad };
  if (S.orders.length >= C.order.max) return { ok: false, reason: casFill(O.full, { n: C.order.max }) };
  if (S.orders.filter(o => o.id === id).length >= C.order.perStock) return { ok: false, reason: casFill(O.fullStock, { n: C.order.perStock }) };
  const now = H.px[id];
  if (kind === "sell" ? p <= now : p >= now) return { ok: false, reason: casFill(O.px, { px: casFxaUsd(id) ? fxaUsdText(stCents(now)) : casPx(now) }) };
  // 有效到當天收盤（規劃 2.8d、2.8i；台股 13:30、美股美東 16:00，沒成交就取消，exp ＝ 下單那天；美股的收盤在台灣隔天凌晨，但還是同壹個遊戲日）。沒有盤中的股票（現在只有測試會碰到）還是有效到下壹次換日調價
  const mk = stMk(id);
  const o = { no: ++S.seq, kind, id, n, px: p, day, exp: stAddDays(day, mk ? C.order.days - 1 : C.order.days), hold: 0, at: mk && H[mk].day === day && H[mk].st === "open" ? stN(H[mk].idx) : null }; // at：盤中下的單，記下是第幾分鐘，之後只檢查這之後的價
  if (casFxaUsd(id)) return stUsOrder(w, house, S, o, opts, day);
  if (kind === "buy") {
    o.hold = stBuyCost(p, n) + stFee(stBuyCost(p, n), id);
    if (o.hold > w.chips) { S.seq--; return { ok: false, reason: CAS_STOCK.poor }; }
    w.chips -= o.hold; S.hold += o.hold;
  } else {
    const free = stN(S.own[id]) - stLocked(S, id);
    if (n > free) { S.seq--; return { ok: false, reason: casFill(O.noShares, { n: casNum(Math.max(0, free)) }) }; }
  }
  S.orders.push(o);
  const line = casFill(kind === "buy" ? O.buyOk : kind === "sell" ? O.sellOk : O.stopOk, { name: stOrderName(o), n: casNum(n), px: casPx(p), lock: casNum(o.hold) });
  return { ok: true, order: o, lines: [line] };
}
// 退回鎖住的籌碼，從清單拿掉
const stDrop = (w, S, o) => { if (o.hold > 0) { w.chips += o.hold; S.hold -= o.hold; o.hold = 0; } const usd = o.lockUsd > 0; if (usd) { casFxaFix(w).bal.USD += o.lockUsd; o.lockUsd = 0; } S.orders = S.orders.filter(x => x.no !== o.no); if (usd) casFxaFix(w); };
// 取消壹張（玩家自己取消：停盤不行、壹天最多 cancelDay 次、不收費）
export function casStockCancel(w, no, day, t, house) {
  stMig(w, house, day);
  const C = NUM.casino.stock, O = CAS_STOCK.order, S = casStockFix(w);
  const o = S.orders.find(x => x.no === stN(no));
  if (!o) return { ok: false, reason: O.noOrder };
  if (casInOrderHalt(o.id, t)) return { ok: false, reason: CAS_STOCK_IN.halt }; // 館內店休市（23:30～05:00）也不准取消
  if (house && !casStockHeld(house, o.id) && casStockIdHalt(house, o.id, day, t)) return { ok: false, reason: stHaltWhy(house, o.id, day) }; // 休市時間不准取消（不然看著盤外的行情再取消就是偷看）
  if (S.cx.day !== day) S.cx = { day, n: 0 };
  if (S.cx.n >= C.order.cancelDay) return { ok: false, reason: casFill(O.cancelDay, { n: C.order.cancelDay }) };
  S.cx.n++;
  stDrop(w, S, o);
  return { ok: true, lines: [O.cancelOk] };
}
// 照價格檢查這個錢包所有的單（在換日調價之後、錢包被碰到時呼叫；以後盤中價格出來也呼叫同壹個）。
// 檢查的價：下單之後每天的收盤價（house.stk.hist）加上現價；單依下單順序處理，成交價壹律是觸發的那個價。
// 過期：超過最後有效日，或最後有效日的停盤時段（22:00）→ 取消退回。回傳 { fills, cancels }
export function casStockMatch(w, house, day, t) {
  stMig(w, house, day);
  const C = NUM.casino.stock, O = CAS_STOCK.order, S = casStockFix(w), H = casStockHouseFix(house);
  const out = { fills: 0, cancels: 0 };
  const inr = casInMatch(w, house, day, t); // 館內店的單另外檢查（15 分鐘的價）
  out.fills += inr.fills; out.cancels += inr.cancels;
  const gr = gsMatch(w, house, day, t); out.fills += gr.fills; out.cancels += gr.cancels; // 世界集團股票的單（決定 0124）
  if (!stDay(day) || !S.orders.length) return out;
  // 成交時 casStockBuy／casStockSell 會再呼叫 casStockFix，把 S.orders 換成新的物件：不能拿壹開始的舊物件，要照單號每次重新找（11-14 測試發現：後面的單退了鎖卻刪不掉，變成幽靈單，下次又成交壹次）
  for (const no of S.orders.map(x => x.no).sort((a, b) => a - b)) {
    const o = S.orders.find(x => x.no === no);
    if (!o || IN_IDS.includes(o.id)) continue;
    // 要檢查的價：下單之後每天的價（不含超過最後有效日的）和現價
    const okPts = [], okAt = []; // okAt：每個價是哪一天第幾分鐘（美股改用美金後，排換匯要用觸發那一刻）
    const add = (p, d, m) => { okPts.push(p); okAt.push({ d, m }); };
    const mk = stMk(o.id), tw = !!mk, T = mk ? H[mk] : null; // tw：這支有盤中（台股、美股）
    for (const d of Object.keys(H.hist).filter(d => d >= o.day && d < day && d <= o.exp).sort()) {
      if (d > o.day && H.hist[d][o.id] > 0) add(H.hist[d][o.id], d, 0);
      if (tw && T.past[d] && Array.isArray(T.past[d][o.id])) { // 那天盤中每分鐘的價（規劃 2.8d、2.8i）；下單那天只看下單之後
        const from = T.pastFrom[d] || 0, after = d === o.day && o.at != null ? o.at : -1;
        T.past[d][o.id].forEach((p, i) => { if (from + i > after && p > 0) add(p, d, from + i); });
      }
    }
    if (day <= o.exp) {
      const ticks = tw && T.day === day && Array.isArray(T.ser[o.id]) && T.ser[o.id].length ? T.ser[o.id] : null;
      if (!ticks) { if (!tw || o.day < day) add(H.px[o.id], day, null); }
      else {
        if (o.day < day && H.hist[day] && H.hist[day][o.id] > 0) add(H.hist[day][o.id], day, 0); // 今天開盤前的價（換日扣 drag 後）
        const after = o.day === day && o.at != null ? o.at : -1; // 當天下的單只看下單之後的價
        ticks.forEach((p, i) => { if (T.from + i > after && p > 0) add(p, day, T.from + i); });
      }
    }
    const k = okPts.findIndex(p => (o.kind === "buy" ? p <= o.px : o.kind === "sell" ? p >= o.px : p <= o.px)), hit = k < 0 ? null : okPts[k];
    if (hit == null) {
      // 過期：最後有效日的價已經調進來（H.day ≥ exp）而且沒成交；行情晚到就多等壹天
      const twDone = tw && (day > o.exp || (day === o.exp && T.day === day && T.st === "closed")); // 有盤中的股票：當天收盤就過期；隔天才回來也算
      if (twDone || (!tw && ((H.day && H.day >= o.exp) || day > stAddDays(o.exp, 1)))) { stDrop(w, S, o); stNote(S, casFill(O.expire, { name: stOrderName(o), kind: stKind(o), n: casNum(o.n) })); out.cancels++; }
      continue;
    }
    if (casFxaUsd(o.id)) { stUsTrigger(w, house, o, hit, okAt[k], day, t, out); continue; }
    // 成交：先把鎖住的還回去，再照市價單的做法走壹遍（手續費、記帳都跟市價單壹樣）。用 hit 當成交價
    stDrop(w, S, o);
    const saved = H.px[o.id];
    H.px[o.id] = hit;
    const r = o.kind === "buy" ? casStockBuy(w, house, o.id, o.n, day, null) : casStockSell(w, house, o.id, o.n, day, null);
    H.px[o.id] = saved;
    if (r.ok) {
      out.fills++; casTradeMarkOrder(w);
      stNote(S, o.kind === "buy" ? casFill(O.fillBuy, { name: stOrderName(o), n: casNum(r.n), px: casPx(r.px), cost: casNum(r.cost), fee: casNum(r.fee) })
        : casFill(O.fillSell, { name: stOrderName(o), kind: stKind(o), n: casNum(r.n), px: casPx(r.px), net: casNum(r.net), fee: casNum(r.fee), taxText: r.tax > 0 ? "，證交稅 " + casNum(r.tax) : "" }));
    } else { out.cancels++; stNote(S, casFill(O.capCancel, { name: stOrderName(o), kind: stKind(o), n: casNum(o.n) })); }
  }
  return out;
}

// ================================================================
//  美股改用美金（決定 0177、docs/規劃/經濟/外資帳戶規劃.md 第三節）。開關 casFxaOn() 開著、而且是美股才走這裡。
//  錢是美分整數；用籌碼付、賣了換回籌碼都排換匯（shared/stock/fxa.js），成交用換匯那一分鐘的股價。
// ================================================================
const stUsNo = reason => ({ ok: false, reason });
const stUsPoor = w => stUsNo(casFill(CAS_FXA.poorFx, { cur: "美金", n: fxaUsdText(casFxaFix(w).bal.USD) }));
const stUsPoorTwd = w => stUsNo(casFill(CAS_FXA.poorTwd, { n: casNum(Math.max(0, w.chips)) }));
const stUsCost = (px, u) => Math.ceil(stCents(px) * u / ST_FRAC); // u 個單位要付幾美分：進位
const stUsGet = (px, u) => Math.floor(stCents(px) * u / ST_FRAC); // 賣 u 個單位拿幾美分：捨去
// A 美分（含手續費）最多買幾個單位
function stUsUnits(px, A, id) {
  let u = Math.floor(A * ST_FRAC / (stCents(px) * (1 + casStockFeePct(id) / 100)));
  while (u > 0 && stUsCost(px, u) + stFee(stUsCost(px, u), id) > A) u--;
  return u;
}
// 美金買進記帳：股款離開、手續費進博物館資金。呼叫前要先確認美金夠
function stUsTake(w, house, S, H, id, u, cost, fee, rate) {
  stSeed(S, H, w, house);
  fxaSpend(w, house, "USD", cost, "stockBuy");
  casCount(house, "usBuy", fxaChips(cost, rate)); // 館內 GDP 的股票淨買（shared/casino/gdp.js）
  fxaFeeToPool(w, house, fee, "fxaFee", "budget", rate);
  casCount(house, "stockFee", fxaChips(fee, rate));
  stSetUnits(S, H, id, stUnits(S, id) + u);
}
// 買。req ＝ { shares } 或 { amt }（pay "usd" 金額是美元、"twd" 是籌碼）。opts.pay
function stUsBuy(w, house, id, req, day, t, opts) {
  const S = casStockFix(w), H = casStockHouseFix(house), acct = fxaIsAcct(w);
  if (!stDay(day)) return stUsNo(CAS_STOCK.bad);
  if (casStockIdHalt(house, id, day, t)) return stUsNo(stHaltWhy(house, id, day));
  const pay = acct ? "twd" : opts && opts.pay, px = H.px[id], name = stDef(id).name, byAmt = req.amt !== undefined;
  if (pay !== "usd" && pay !== "twd") return stUsNo(CAS_FXA.payBad);
  const n = byAmt ? 0 : stAmt(req.shares), A = byAmt ? (pay === "usd" ? fxaUsdArg(req.amt) : stAmt(req.amt)) : 0;
  if (!(byAmt ? A > 0 : n > 0) || !(px > 0)) return stUsNo(CAS_STOCK.bad);
  const rate = fxaUsdRate(house);
  if (!rate) return stUsNo(fxStaleText(day, CAS_FXA.stale, "換匯"));
  if (byAmt) {
    if (pay === "usd" ? A > casFxaFix(w).bal.USD : A > w.chips) return pay === "usd" ? stUsPoor(w) : stUsPoorTwd(w);
    if ((pay === "usd" ? fxaChips(A, rate) : A) < NUM.casino.stock.fracMin) return stUsNo(casFill(CAS_STOCK.frac.min, { n: casNum(NUM.casino.stock.fracMin) }));
  }
  const u = byAmt ? (pay === "usd" ? stUsUnits(px, A, id) : 0) : n * ST_FRAC;
  if (pay === "usd") {
    const cost = stUsCost(px, u), fee = stFee(cost, id);
    if (u <= 0 || cost <= 0) return stUsNo(CAS_STOCK.frac.tooSmall);
    if (cost + fee > casFxaFix(w).bal.USD) return stUsPoor(w);
    stUsTake(w, house, S, H, id, u, cost, fee, rate);
    S.cost[id] = stN(S.cost[id]) + cost + fee; S.feeUsd = (S.feeUsd || 0) + fee;
    casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "b", n: u / ST_FRAC, p: px, f: fee, c: "USD" });
    return { ok: true, cur: "USD", n: u / ST_FRAC, px, cost: cost / 100, fee: fee / 100, lines: [casFill(CAS_STOCK.buyOk, { name, n: casUnitsText(u), px: fxaUsdText(stCents(px)), cost: fxaUsdText(cost), fee: fxaUsdText(fee) })] };
  }
  if (!acct && fxaOwes(w, day)) return stUsNo(CAS_FXA.owe);
  const lock = byAmt ? A : fxaLockFor(stUsCost(px, u) + stFee(stUsCost(px, u), id), rate, fxaQuietNow(house && house._fx, "TWD", "USD"));
  if (lock > w.chips) return stUsPoorTwd(w);
  const r = casFxaQueue(w, house, { kind: "buy", from: "TWD", to: "USD", amt: lock, sid: id, name, ...(byAmt ? { mode: "amt" } : { mode: "shares", n }) }, day, t == null ? fxaFxNow(house) : t);
  if (!r.ok) return r;
  return { ok: true, queued: true, cur: "USD", n, px, lock, lines: [casFill(CAS_FXA.buyQueued, { name })].concat(r.note ? [r.note] : []) };
}
// 換匯成交之後才買到的股數：成交那一天到今天之間的除權息補上
export function stUsLate(w, house, S, H, id, u, from) {
  const sh = Math.floor(u / ST_FRAC);
  if (!(sh > 0) || !stDay(H.day) || !(from < H.day)) return;
  { const full = stSnapLoad(S.dv); for (const d of Object.keys(full)) if (d > from) full[d][id] = stN(full[d][id]) + sh; stSnapSave(S.dv, full); }
  for (const e of H.div.ev) if (e.id === id && e.ex > from && e.ex <= H.day && S.dv.done[e.key]) stUsDivPay(w, house, S, H, e, sh);
}
FXA_FILL.buy = {
  ready(w, house, q, nx) {
    if (q.fixPx > 0) return true; // 限價單：價已經在觸發時定了
    const r = fxaUsAt(house, q.sid, nx);
    return r.wait ? null : r.why ? casFill(CAS_FXA.buyDropped, { name: q.name }) : true;
  },
  fill(w, house, q, usdMinor, nx) {
    const S = casStockFix(w), H = casStockHouseFix(house), id = q.sid, at = q.fixPx > 0 ? null : fxaUsAt(house, id, nx);
    const px = q.fixPx > 0 ? q.fixPx : at.px, rate = nx.px && nx.px.fx_usdtwd > 0 ? nx.px.fx_usdtwd / 1000 : fxaUsdRateAt(house, fxaMs(nx.day, nx.idx));
    let u = 0;
    if (px > 0 && rate > 0) {
      if (q.mode === "amt") u = stUsUnits(px, usdMinor, id);
      else { let n = Math.min(q.n, Math.floor(usdMinor / stCents(px))); while (n > 0 && stUsCost(px, n * ST_FRAC) + stFee(stUsCost(px, n * ST_FRAC), id) > usdMinor) n--; u = n * ST_FRAC; }
    }
    if (u <= 0) { fxaUnswap(w, house, q, usdMinor, usdMinor); return [casFill(CAS_FXA_US.buyShort, { name: q.name })]; }
    const cost = stUsCost(px, u), fee = stFee(cost, id), acct = fxaIsAcct(w);
    stUsTake(w, house, S, H, id, u, cost, fee, rate);
    const back = fxaUnswap(w, house, q, usdMinor, usdMinor - cost - fee), chips = Math.max(0, q.amt - back);
    S.cost[id] = stN(S.cost[id]) + (acct ? chips : cost + fee);
    if (acct) S.fee += fxaChips(fee, rate); else S.feeUsd = (S.feeUsd || 0) + fee;
    stUsLate(w, house, S, H, id, u, nx.day);
    casTradeLog(w, { d: nx.day, t: fxaMs(nx.day, nx.idx), id, m: "o", a: "b", n: u / ST_FRAC, p: px, f: fee, c: "USD", q: q.fixPx > 0, by: q.by });
    casTradeMergeSys(w);
    // 系統替基金買的（有人申購、贖回）不逐筆發提示：那時已經發過一則彙總（fund.js fdLeadTell）
    return q.by ? [] : [casFill(CAS_FXA_US.buyDone, { name: q.name, n: casUnitsText(u), px: fxaUsdText(stCents(px)), chips: casNum(chips), back: casNum(back) })];
  },
};
// 賣到的美金排換匯。at ＝ 下單那一刻（掛單成交是觸發那一刻）
function stUsBack(w, house, amt, extra, day, t, sys) {
  return casFxaQueue(w, house, Object.assign({ kind: "sellBack", from: "USD", to: "TWD", amt }, extra), day, t == null ? fxaFxNow(house) : t, { sys });
}
// 換回籌碼成交時要做的事（賣股還債在 shared/bank/debt.js 登記 debt）
export const casStockBackHook = {};
FXA_FILL.sellBack = {
  ready: () => true,
  fill(w, house, q, usdMinor, nx, day, t) {
    const got = stN(q.got);
    if (fxaIsAcct(w) && !q.div) { const S = casStockFix(w); S.gain += got - stN(q.costOut); } // 子帳戶：換回籌碼那一刻才知道賺賠
    return q.debt && casStockBackHook.debt ? casStockBackHook.debt(w, house, q, got, day, t) : [];
  },
};
// 賣。req ＝ { shares } 或 { amt }（金額是美元）。opts：free（賣股還債）、back（換回籌碼）、debt、qt（掛單觸發那一刻 { d, ms }）
function stUsSell(w, house, id, req, day, t, opts) {
  const O = opts || {}, S = casStockFix(w), H = casStockHouseFix(house), acct = fxaIsAcct(w), free = !!O.free, byAmt = req.amt !== undefined;
  if (!stDef(id) || !stDay(day)) return stUsNo(CAS_STOCK.bad);
  if (casStockIdHalt(house, id, day, t)) return stUsNo(stHaltWhy(house, id, day));
  const all = stUnits(S, id), px = H.px[id], name = stDef(id).name;
  let u;
  if (byAmt) {
    const have = Math.max(0, all - stLocked(S, id) * ST_FRAC);
    if (all <= 0) return stUsNo(CAS_STOCK.none);
    if (have <= 0) return stUsNo(casFill(CAS_STOCK.order.noShares, { n: 0 }));
    if (req.amt === "max") u = have;
    else {
      const A = fxaUsdArg(req.amt);
      if (!(A > 0)) return stUsNo(CAS_STOCK.bad);
      u = Math.ceil(A * ST_FRAC / stCents(px));
      if (u > have) return stUsNo(casFill(CAS_FXA_US.notEnough, { v: fxaUsdText(stUsGet(px, have)) }));
    }
  } else {
    const have0 = stN(S.own[id]), have = Math.max(0, have0 - stLocked(S, id));
    if (have0 <= 0) return stUsNo(CAS_STOCK.none);
    if (have <= 0) return stUsNo(casFill(CAS_STOCK.order.noShares, { n: 0 }));
    const n = req.shares === "max" ? have : stAmt(req.shares);
    if (!(n > 0)) return stUsNo(CAS_STOCK.bad);
    if (n > have) return stUsNo(casFill(have0 > have ? CAS_STOCK.order.noShares : CAS_STOCK.notEnough, { n: casNum(have) }));
    u = n * ST_FRAC;
  }
  const gross = stUsGet(px, u);
  stSeed(S, H, w, house);
  if (gross <= 0 && req.amt === "max" && u === all) { // 清掉不到 1 美分的零頭
    if (!acct) S.gainUsd = (S.gainUsd || 0) - stN(S.cost[id]); else S.gain -= stN(S.cost[id]);
    stSetUnits(S, H, id, 0); delete S.cost[id];
    return { ok: true, cur: "USD", n: u / ST_FRAC, px, gross: 0, fee: 0, tax: 0, profit: 0, net: 0, netMinor: 0, dust: true, lines: [casFill(CAS_FXA_US.dust, { name, n: casUnitsText(u) })] };
  }
  if (gross <= 0) return stUsNo(CAS_STOCK.frac.tooSmall);
  const rate = fxaUsdRate(house);
  if (!rate) return stUsNo(fxStaleText(day, CAS_FXA.stale, "換匯"));
  const fee = Math.min(gross, stFee(gross, id)), tax = casStockTax(id, gross, fee), net = gross - fee - tax, value = fxaChips(gross, rate);
  if (!free && stSoldToday(S, day) + value > casSellCap(w)) return stUsNo(casFill(CAS_STOCK.sellDay, { cap: casSellMoney(casSellCap(w)), n: casNum(Math.max(0, casSellCap(w) - stSoldToday(S, day))), up: casSellTip(w) })); // 賣出上限照即時匯率換成籌碼算
  const costOut = u >= all ? stN(S.cost[id]) : Math.floor(stN(S.cost[id]) * u / all), profit = acct ? fxaChips(gross - fee, rate) - costOut : gross - fee - costOut;
  fxaGet(w, house, "USD", gross, "stockSell", value);
  casCount(house, "usSell", value);
  fxaFeeToPool(w, house, fee, "fxaFee", "budget", rate);
  fxaFeeToPool(w, house, tax, "fxaTax", "gov", rate);
  casCount(house, "stockFee", fxaChips(fee, rate)); if (tax > 0) casCount(house, "stockTax", fxaChips(tax, rate));
  stSetUnits(S, H, id, all - u);
  if (all - u <= 0) delete S.cost[id]; else S.cost[id] = Math.max(1, stN(S.cost[id]) - costOut);
  if (acct) S.fee += fxaChips(fee, rate); else { S.gainUsd = (S.gainUsd || 0) + profit; S.feeUsd = (S.feeUsd || 0) + fee; }
  if (!free) { S.sold = { day, n: stSoldToday(S, day) + value }; H.net = { day, n: stNetToday(H, day) + value }; }
  casTradeLog(w, { d: day, t: +t || 0, id, m: "o", a: "s", n: u / ST_FRAC, p: px, f: fee, x: tax, g: acct ? 0 : profit, r: free, c: "USD" });
  const lines = [casFill(CAS_STOCK.sellOk, { name, n: casUnitsText(u), px: fxaUsdText(stCents(px)), net: fxaUsdText(net), fee: fxaUsdText(fee), taxText: tax > 0 ? "，證交稅 " + fxaUsdText(tax) : "" })];
  let queued = false;
  if ((acct || O.back) && net > 0) {
    const r = stUsBack(w, house, net, Object.assign({ sid: id, name }, acct ? { costOut } : null, O.debt ? { debt: true } : null), O.qt ? O.qt.d : day, O.qt ? O.qt.ms : t, acct || !!O.qt); // 子帳戶不留美金、掛單碰到價：休市也排得進去
    queued = r.ok; lines.push(r.ok ? CAS_FXA.sellBackQueued : CAS_FXA_US.keptUsd);
    if (r.note) lines.push(r.note);
  } else if (net > 0) lines.push(casFill(CAS_FXA_US.usdSold, { usd: fxaUsdText(net), n: casNum(fxaChips(net, rate)) })); // 沒換回籌碼：說錢在外資帳戶
  return { ok: true, cur: "USD", queued, n: u / ST_FRAC, px, gross: gross / 100, fee: fee / 100, tax: tax / 100, profit: acct ? profit : profit / 100, net: net / 100, netMinor: net, lines };
}
// 掛單：用美金付鎖美金（o.lockUsd）；用籌碼付鎖籌碼（o.hold，含價差和多鎖的 1%）
function stUsOrder(w, house, S, o, opts, day) {
  const O = CAS_STOCK.order, A = opts || {}, acct = fxaIsAcct(w);
  Object.assign(o, { cur: "USD", pay: "usd", lockUsd: 0, back: false });
  let lock = "";
  if (o.kind === "buy") {
    const pay = acct ? "twd" : A.pay, cost = stCents(o.px) * o.n, total = cost + stFee(cost, o.id);
    if (pay !== "usd" && pay !== "twd") { S.seq--; return stUsNo(CAS_FXA.payBad); }
    o.pay = pay;
    if (pay === "usd") {
      const F = casFxaFix(w);
      if (total > F.bal.USD) { S.seq--; return stUsPoor(w); }
      F.bal.USD -= total; o.lockUsd = total; lock = fxaUsdText(total);
    } else {
      const rate = fxaUsdRate(house);
      if (!acct && fxaOwes(w, day)) { S.seq--; return stUsNo(CAS_FXA.owe); }
      if (!rate) { S.seq--; return stUsNo(fxStaleText(day, CAS_FXA.stale, "換匯")); }
      const chips = fxaLockFor(total, rate);
      if (chips > w.chips) { S.seq--; return stUsPoorTwd(w); }
      w.chips -= chips; o.hold = chips; S.hold += chips; lock = casNum(chips) + " 籌碼";
    }
  } else {
    const free = stN(S.own[o.id]) - stLocked(S, o.id);
    if (o.n > free) { S.seq--; return stUsNo(casFill(O.noShares, { n: casNum(Math.max(0, free)) })); }
    o.back = acct || !!A.back;
  }
  S.orders.push(o);
  casFxaFix(w);
  return { ok: true, order: o, lines: [casFill(o.kind === "buy" ? O.buyOk : o.kind === "sell" ? O.sellOk : O.stopOk, { name: stOrderName(o), n: casNum(o.n), px: fxaUsdText(stCents(o.px)), lock })] };
}
// 掛單碰到價了。at ＝ { d 哪一天, m 第幾分鐘（null ＝ 現在） }
function stUsTrigger(w, house, o, hit, at, day, t, out) {
  const O = CAS_STOCK.order, S = casStockFix(w), H = casStockHouseFix(house);
  const ms = at.m == null ? (t == null ? fxaFxNow(house) : +t) : fxaUsMin(at.d, at.m);
  if (!fxaUsdRate(house) || ms == null) return; // 沒有每分鐘的匯率：單留著，下一次再看
  const x = S.orders.find(q => q.no === o.no), name = stOrderName(x), kind = stKind(x), n = x.n, back = x.back, pay = x.pay, hold = x.hold;
  stDrop(w, S, x);
  const cancel = () => { out.cancels++; stNote(casStockFix(w), casFill(O.capCancel, { name, kind, n: casNum(n) })); };
  if (x.kind === "buy" && pay === "twd") { // 籌碼付：排換匯，股價就用觸發的這個
    if (!fxaIsAcct(w) && fxaOwes(w, day)) return cancel();
    const r = casFxaQueue(w, house, { kind: "buy", from: "TWD", to: "USD", amt: hold, sid: o.id, name, mode: "shares", n, fixPx: hit }, at.d, ms, { sys: true });
    if (!r.ok) return cancel();
    out.fills++; stNote(casStockFix(w), casFill(CAS_FXA.buyQueued, { name }));
    return;
  }
  const saved = H.px[o.id];
  H.px[o.id] = hit;
  const r = x.kind === "buy" ? stUsBuy(w, house, o.id, { shares: n }, day, null, { pay: "usd" }) : stUsSell(w, house, o.id, { shares: n }, day, null, { back, qt: { d: at.d, ms } });
  H.px[o.id] = saved;
  if (!r.ok) return cancel();
  out.fills++; casTradeMarkOrder(w);
  const px = fxaUsdText(stCents(hit));
  stNote(casStockFix(w), x.kind === "buy" ? casFill(O.fillBuy, { name, n: casNum(r.n), px, cost: fxaUsdText(Math.round(r.cost * 100)), fee: fxaUsdText(Math.round(r.fee * 100)) })
    : casFill(O.fillSell, { name, kind, n: casNum(r.n), px, net: fxaUsdText(r.netMinor), fee: fxaUsdText(Math.round(r.fee * 100)), taxText: r.tax > 0 ? "，證交稅 " + fxaUsdText(Math.round(r.tax * 100)) : "" }));
}
// 美股除息、配股：稅後股利進美金帳戶（子帳戶排換回籌碼），預扣稅照即時匯率進政府帳。沒有匯率回 false（下一次再領）
function stUsDivPay(w, house, S, H, e, sh) {
  const rate = fxaUsdRate(house), name = stDef(e.id).name, acct = fxaIsAcct(w), now = fxaFxNow(house);
  if (!rate || now == null) return false;
  const turn = cents => { if (acct && cents > 0) stUsBack(w, house, cents, { sid: e.id, name, div: true }, house._fx.day, now, true); };
  if (e.kind === "div") {
    const gross = stCents(casStockDivPx(H, e.id, e.amt)) * sh;
    if (!(gross > 0)) return true;
    const tax = Math.min(gross, Math.ceil(gross * Math.round(casStockDivTaxPct(e.id) * 100) / 10000)), net = gross - tax;
    fxaGet(w, house, "USD", gross, "dividend", fxaChips(gross, rate));
    fxaFeeToPool(w, house, tax, "fxaTax", "gov", rate);
    casCount(house, "dividend", fxaChips(gross, rate)); if (tax > 0) casCount(house, "divTax", fxaChips(tax, rate));
    turn(net);
    stNote(S, casFill(acct ? CAS_FXA_US.divAcct : CAS_FXA_US.divPay, { name, n: casNum(sh), each: fxaUsdText(stCents(casStockDivPx(H, e.id, e.amt))), got: fxaUsdText(gross), tax: fxaUsdText(tax), net: fxaUsdText(net) }));
  } else {
    const exact = sh * (e.r - 1), bonus = Math.floor(exact + 1e-9), px = (H.hist[e.ex] && H.hist[e.ex][e.id]) || H.px[e.id], cash = Math.floor((exact - bonus) * stCents(px));
    if (S.cost[e.id] == null && S.own[e.id] > 0) { const c = stUsSeed(w, house, stPx(px * e.r), S.own[e.id]); if (c > 0) S.cost[e.id] = c; }
    if (bonus > 0) { S.own[e.id] = stN(S.own[e.id]) + bonus; H.held[e.id] = stN(H.held[e.id]) + bonus; }
    if (cash > 0) { fxaGet(w, house, "USD", cash, "stockRebase", fxaChips(cash, rate)); turn(cash); }
    casCount(house, "stockSplit", Math.max(1, bonus));
    stNote(S, casFill(CAS_STOCK.div.split, { name, n: casNum(sh), bonus: casNum(bonus), cash: fxaUsdText(cash) }));
  }
  return true;
}
// 改用美金以後又換比例（真實價的倍數改了）：市值不變，零頭進美金帳戶
// 這次換股數要換幾股：準時的是全部；晚到的只換除權日開始時就有的（持股紀錄；沒有紀錄＝那之後沒動過）
function stAtEx(S, e) {
  const own = stN(S.own[e.id]), start = e.late && e.ex && S.dv && S.dv.start ? stSnapLoad(S.dv) : null, d = start && Object.keys(start).sort().find(x => x >= e.ex);
  return d ? Math.min(own, stN(start[d][e.id])) : own;
}
function stUsPeg(w, house, S, e, name) {
  const H = casStockHouseFix(house), rate = fxaUsdRate(house) || 0, now = fxaFxNow(house);
  if (S.cost[e.id] == null && S.own[e.id] > 0) { const c = stUsSeed(w, house, e.from, S.own[e.id]); if (c > 0) S.cost[e.id] = c; }
  for (const o of S.orders.filter(x => x.id === e.id)) stDrop(w, S, o);
  const f = e.late ? 0 : stN(S.frac[e.id]), sh = stAtEx(S, e), keep = stN(S.own[e.id]) - sh;
  if (!(f > 0) && !(sh > 0)) return;
  const value = stCents(e.from) * sh, ns = e.split ? Math.floor(sh * e.r + 1e-9) : Math.floor(value / stCents(e.to)), rem = Math.max(0, value - ns * stCents(e.to)) + stUsGet(e.from, f);
  if (!e.late) delete S.frac[e.id];
  if (keep + ns > 0) S.own[e.id] = keep + ns; else delete S.own[e.id];
  if (rem > 0) {
    fxaGet(w, house, "USD", rem, "stockRebase", fxaChips(rem, rate));
    if (fxaIsAcct(w) && now != null) stUsBack(w, house, rem, { sid: e.id, name, div: true }, house._fx.day, now, true);
  }
  stNote(S, casFill(e.split ? CAS_FXA_US.merge : CAS_FXA_US.pegSplit, { name, from: casNum(sh), to: casNum(ns), rem: fxaUsdText(rem) }));
}

// 玩家按了「看過了」：記下現在的價，之後 view 的 fresh 才會是 false（價格再變又變 true）
export function casStockSeen(w, house) {
  stMig(w, house);
  const S = casStockFix(w), H = casStockHouseFix(house);
  S.seen = {};
  for (const id of STOCK_IDS) S.seen[id] = H.px[id];
  return { ok: true, lines: [] };
}

// ---------- 台股、美股盤中（規劃 2.8d、2.8i） ----------
// 把伺服器抓價算好的盤中資料（Firestore stocksTw/latest、stocksUs/latest，shared/stock/tw.js 的格式）套到莊家：
// 盤中那幾支的股價 ＝ 這個分鐘的價（今天開盤價 × rel），house.stk.tw／us 記今天的狀態和盤中每分鐘的價（畫面、掛單檢查用）。
// 每次錢包被碰到、在 casStockRoll 之後呼叫；沒有資料或還沒換日就只更新狀態。純函式：t 從參數來。
// 狀態 st：pre 開盤前、pending 開盤後等第壹個價（真實開盤價）、open、closed（收盤、超過 giveUp 分鐘沒抓到、週末假日）
// 那天的基準價（昨收）＝ 倍數 × 真實前壹收盤；美股改用美金後倍數是 1。盤中圖、每天的開高低收（daily.js）共用
export function stDayBase(mk, id, prevReal, fx) { return Math.max(NUM.casino.stock.floor, stPx((mk === "us" ? (casFxaOn() ? 1 : fx) : stPegMult(id)) * prevReal)); }
export const stTwPx = (base, rel) => Math.max(NUM.casino.stock.floor, stPx(base * rel));
const MKT = { tw: { ids: TW_IDS, C: () => NUM.casino.stock.tw, idx: (t, day) => twIdx(t) }, us: { ids: US_IDS, C: () => NUM.casino.stock.us, idx: (t, day) => usIdx(t, day) } };
export function casStockIntraApply(house, mk, data, day, t) {
  const C = NUM.casino.stock, M = MKT[mk], MC = M.C(), H = casStockHouseFix(house), T = H[mk], tw = data;
  stHoldMark(H, M.ids, tw);
  const m = M.idx(t, day);
  if (m == null || !stDay(day)) return T;
  const rolled = H.day === day;
  const rec = d => (tw && tw.day === d ? tw : tw && tw.days && tw.days[d]) || null; // d 那天的資料：{ openIdx, ser, closed }
  stSplitApply(H, tw);
  const cur = rolled ? rec(day) : null;
  if (mk === "us") { const f = stFxOf(tw); if (f) H.fx = f; } // 今天的匯率（開盤時抓壹次，整天固定）
  const fxOf = r => stFxOf(r) || (stOkFx(H.fx) ? H.fx : null) || NUM.casino.stock.peg.us;
  let st;
  if (outStockWeekend(day) || !rolled) st = m < 0 ? "pre" : "closed";
  else if (m < (mk === "us" ? usStartIdx(day) : 0)) st = "pre"; // 美股：星期壹從夜盤才開始、夏令等換日（決定 0187）
  else if (cur && cur.openIdx != null) st = m < cur.openIdx ? "pending" : m < mkLen(mk, day) ? "open" : "closed";
  else if (cur && cur.closed) st = "closed";
  else st = m < (mk === "us" ? usT(day) : MC).giveUp ? "pending" : "closed";
  T.day = day; T.st = st; T.from = 0; T.idx = 0; T.ser = {};
  T.lag = cur && cur.lag ? Object.assign({}, cur.lag) : {}; T.stale = cur && cur.stale ? Object.assign({}, cur.stale) : {}; // 真實行情落後幾分鐘、這段沒抓到真實價的（槓桿單的安全閥讀，shared/stock/lev.js）
  // 今天換過日、卻沒有今天的基準價（11-13：換日在「記基準價」的程式上線之前跑的，美股第壹晚整晚畫不出盤中）：用現在的價補上。
  //   沒有基準價時盤中價不會動到 H.px（下面那段跑不到），所以這時的 H.px 就是今天換日後的開盤基準
  if (rolled && !H.hist[day]) H.hist[day] = Object.assign({}, H.px);
  if (cur && cur.openIdx != null && m >= cur.openIdx && H.hist[day]) {
    T.from = cur.openIdx; T.idx = Math.min(m, mkLen(mk, day));
    for (const id of M.ids) {
      const arr = cur.ser && cur.ser[id];
      let base = H.hist[day][id];
      if (C.direct && cur.prevReal && stOkPx(cur.prevReal[id])) { // 直接用真實價：基準 ＝ 倍數 × 真實前壹收盤，今天的漲跌 ＝ 真實的漲跌（同壹個前壹收盤）
        base = stDayBase(mk, id, cur.prevReal[id], fxOf(cur));
        stPegDirect(H, id, base, H.hist[day][id], stPegMult(id)); // 換日時沒有真實價（第壹次、休市），第壹次開盤才換比例
        H.hist[day][id] = base; H.prev[id] = base;
      }
      if (!Array.isArray(arr) || !arr.length || !(base > 0)) continue;
      const i = Math.min(T.idx, arr.length - 1);
      T.ser[id] = arr.slice(cur.openIdx, i + 1).map(r => stTwPx(base, r));
      if (T.ser[id].length) H.px[id] = T.ser[id][T.ser[id].length - 1];
    }
  }
  // 前幾天盤中的價（隔幾天才上線的人，掛單也要照中間每天盤中的價檢查）
  T.past = {}; T.pastFrom = {}; T.pastBase = {}; // pastBase：那天的昨收（盤中價的基準），開盤前畫「上一場」的走勢要用（11-17）
  const days = Object.keys(Object.assign({}, tw && tw.days, tw && tw.day ? { [tw.day]: 1 } : {})).filter(d => d < day && H.hist[d]).sort().slice(-(C.order.days + 1));
  for (const d of days) {
    const r = rec(d);
    if (!r || r.openIdx == null || !r.ser) continue;
    T.past[d] = {}; T.pastFrom[d] = r.openIdx; T.pastBase[d] = {};
    for (const id of M.ids) { const x = data.sp && data.sp[id]; let b = C.direct && r.prev && stOkPx(r.prev[id]) ? stDayBase(mk, id, r.prev[id], fxOf(r)) : H.hist[d][id]; if (x && x.r > 0 && d < x.day && C.direct && r.prev && stOkPx(r.prev[id])) b = stPx(b / x.r); if (Array.isArray(r.ser[id]) && b > 0) { T.past[d][id] = r.ser[id].slice(r.openIdx).map(x => stTwPx(b, x)); T.pastBase[d][id] = b; } }
  }
  if (mk === "us" && casFxaOn()) { // 停盤的分鐘（排換匯成交的美股單要看）；搬家前的歷史價照那天的匯率修正
    T.halt = cur && cur.halt ? Object.assign({}, cur.halt) : {}; T.pastHalt = {};
    for (const d of days) { const r = rec(d); if (r && r.halt) T.pastHalt[d] = Object.assign({}, r.halt); }
    casFxaMigHist(house, tw);
  }
  return T;
}
// 台股（舊名字，測試和 functions 在用）
export const casStockTwApply = (house, tw, day, t) => casStockIntraApply(house, "tw", tw, day, t);
// 美股：t 是現在的毫秒，day 是遊戲日期 ＝ 美東日期
export const casStockUsApply = (house, us, day, t) => casStockIntraApply(house, "us", us, day, t);
// 換日調價之前，先把上一個遊戲日的收盤價套到莊家（沒人在收盤之後碰到莊家的話，house 裡還是盤中某個價；換日要從真正的收盤價算）。
// 台股：那天 14:00 台灣時間；美股：那天美東收盤（開盤 ＋ len 分鐘）之後 1 分鐘（冬令剛好是隔天 05:00 換日那一刻，所以一定要在這裡補，不能靠玩家剛好在收盤前碰到）
export function casStockTwSettle(house, tw, day) {
  const H = casStockHouseFix(house);
  if (!H.day || H.day === day || !stDay(day)) return;
  casStockTwApply(house, tw, H.day, Date.parse(H.day + "T14:00:00+08:00"));
}
export function casStockUsSettle(house, us, day) {
  const H = casStockHouseFix(house);
  if (!H.day || H.day === day || !stDay(day)) return;
  casStockUsApply(house, us, H.day, usOpenMs(H.day) + (mkLen("us", H.day) + 1) * 60000);
}

// 大廳導覽圖銀行的「新」（11-13，美術統籌要的）：館外有幾支股票的價格自從玩家上次按「看過了」之後變過。
//   跟 casStockView 的 fresh 同壹個算法，只回數字；價是莊家文件現在記的價（盤中最後碰到的那壹下），不另外讀行情
export function casStockFreshN(w, house) {
  const S = casStockFix(w), H = casStockHouseFix(house);
  return OUT_STOCKS.reduce((n, d) => n + (S.seen[d.id] !== H.px[d.id] ? 1 : 0), 0);
}
