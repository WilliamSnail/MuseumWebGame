// 跟單（決定 0169、docs/規劃/經濟/跟單規劃.md，翊文 12-01：「像 eToro 那樣玩家跟玩家跟單」）
//  錢包 w.cp ＝ { lead: 帶單帳戶 | null, f: { 帶單者 uid: 跟單帳戶 }, earn 累計收到的抽成 }
//  帶單帳戶、跟單帳戶都是「小錢包」：有自己的 chips、stk（館外股，含零碎）、lev（槓桿、放空）、tl（成交紀錄），
//  所以買賣、零碎股、槓桿都直接用 stock.js、stock_lev.js 的同一套規則，不另外寫一份。
//  帶單帳戶 ＝ { chips, stk, lev, tl, on, put 淨撥進, since, hist: [[日子, 市值, 淨撥進]], ver 每買賣一次加一 }
//  帶單帳戶另有 cm { id: 配股、換股數讓股數變成幾倍 }：快照的 u ＝ 股數 ÷ cm，只有帶單者自己買賣才會變（跟單倍數看這個）
//  跟單帳戶另有 k 跟單倍數（1～NUM.casino.copy.maxMult，決定 0176；沒有 ＝ 1）、sp { id: { u 上次跟到的帶單股數, nos [我的槓桿單號], more 還沒投進去的加錢 } }（k ≥ 2 才有）
//  跟單帳戶 ＝ { chips, stk, lev, tl, nick 帶單者暱稱, put 淨撥進, hwm 最高水位, stop 停損 %, since, wk 上次結抽成那週的週一, map { 帶單者單號: 我的單號（0 ＝ 跳過）}, end 正在結束, paid 累計付的抽成 }
//  部分贖回（帶單基金規劃 4.2）：F.rd ＝ { amt 申請金額, q 每個部位要賣幾成, stk [還沒賣的股票 id], lev [還沒部分平倉的單號], ready 可以付了 }；付錢和抽成在 casCopySettle
//  帶單者公開的快照（伺服器寫進 copyLeads/{uid}）：casCopySnap。跟單照快照的比例調整：casCopySync。
//  錢：跟單帳戶的買賣跟一般館外股一樣跟外面世界那池買賣；抽成是跟單者 → 帶單者的搬（casCopySettle，兩個錢包同一個交易）。
//  美股改用美金（決定 0177）：小錢包自己不留美金。買美股排籌碼換匯、賣了排換回籌碼（s.fxa.q），排著的錢還是這個帳戶的（市值、能不能結束都要算）。
import { NUM } from "../core/config.js";
import { casFill, casNum } from "./core.js";
import { CAS_COPY } from "./copy_text.js";
import { casSayPub } from "./say.js";
import { casFxClose, casFxHeld, casFxOpen, casFxRelease, casFxSweep, casFxTakeNotes } from "../stock/fx_trade.js";
import { casStockHeld, ST_FRAC, STOCK_IDS, casStockBuy, casStockBuyAmt, casStockFix, casStockHouseFix, casStockIdHalt, casStockPegSync, casStockSell, casStockSellAmt, casStockWorth, stUnits, stUnitsValue } from "../stock/out.js";
import { casFxaQueue, casFxaSweep, casFxaTakeNotes } from "../stock/fxa.js";
import { casFxaUsd, fxaChips } from "../stock/fxa_us.js";
import { casFxaFix, casFxaRates, casFxaWorth, fxaDef } from "../stock/fxa_wallet.js";
import { casLevExWait, casLevLoanOffPend, casLevClose, casLevClosePart, casLevEquity, casLevFix, casLevKeptMove, casLevNightPerMargin, casLevGapWhy, casLevLevel, casLevMarket, casLevMaxLev, casLevOpen, casLevPayOwed, casLevSweep, casLevTakeNotes } from "../stock/lev.js";

const cyC = () => NUM.casino.copy;
const cyBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const cyN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const cyDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const cyUtc = s => { const [y, m, d] = String(s).split("-").map(Number); return Date.UTC(y, m - 1, d); };
const cyDiff = (a, b) => Math.round((cyUtc(b) - cyUtc(a)) / 86400000);
const cyMaxMult = () => Math.max(1, cyN(cyC().maxMult) || 1);
export const casCopyMult = F => (F && F.k > 1 ? Math.min(cyMaxMult(), cyN(F.k)) : 1);
// 那一週的週一（換日照遊戲的日子，週一 05:00 起算新的一週）
export const casCopyWeek = day => { if (!cyDay(day)) return null; const t = cyUtc(day), wd = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - wd * 86400000).toISOString().slice(0, 10); };

function cySubFix(x) {
  const s = cyBox(x) ? x : {};
  s.chips = cyN(s.chips);
  casStockFix(s); casLevFix(s);
  if (!Array.isArray(s.tl)) s.tl = [];
  s.put = cyN(s.put);
  s.since = cyDay(s.since) ? s.since : null;
  return s;
}
export function casCopyFix(w) {
  if (!cyBox(w.cp)) w.cp = { lead: null, f: {}, earn: 0 };
  const C = w.cp;
  if (cyBox(C.lead)) {
    const L = cySubFix(C.lead);
    L.tagK = "lead"; // 跳空借款的記號用（lev.js）
    L.on = !!L.on; L.ver = cyN(L.ver); L.units = Number.isFinite(+L.units) && +L.units > 0 ? +L.units : 0;
    L.ext = Number.isFinite(+L.ext) && +L.ext > 0 ? Math.min(+L.ext, L.units) : 0; // 持有人（不是帶單者自己）手上的單位數，併帳基金（決定 0182）；帶單者自己的 ＝ units − ext
    if (!cyBox(L.cm)) delete L.cm; else for (const id of Object.keys(L.cm)) if (!(+L.cm[id] > 0)) delete L.cm[id];
    L.hist = (Array.isArray(L.hist) ? L.hist : []).filter(e => Array.isArray(e) && cyDay(e[0]) && +e[1] > 0).map(e => [e[0], +e[1]]).slice(-(cyC().histDays + 1)); // [日子, 每單位淨值]
  } else C.lead = null;
  if (!cyBox(C.f)) C.f = {};
  for (const k of Object.keys(C.f)) {
    if (!cyBox(C.f[k])) { delete C.f[k]; continue; }
    const F = cySubFix(C.f[k]);
    F.tagK = k;
    F.nick = String(F.nick || "").slice(0, 24);
    F.hwm = cyN(F.hwm); F.stop = Math.min(90, cyN(F.stop)); F.paid = cyN(F.paid);
    F.mig = !!F.mig;
    F.wk = cyDay(F.wk) ? F.wk : null; F.end = !!F.end; F.owe = cyN(F.owe); // owe 還沒付的抽成（結算時現金不夠，等賣出再付）
    const k2 = Math.min(cyMaxMult(), cyN(F.k)); if (k2 > 1) F.k = k2; else delete F.k;
    if (F.k) { if (!cyBox(F.sp)) F.sp = {}; for (const id of Object.keys(F.sp)) { const x = F.sp[id]; if (!cyBox(x)) { delete F.sp[id]; continue; } x.u = cyN(x.u); x.more = cyN(x.more); x.nos = (Array.isArray(x.nos) ? x.nos : []).map(cyN).filter(n => n > 0); } } else delete F.sp;
    if (!cyBox(F.map)) F.map = {};
    for (const n of Object.keys(F.map)) F.map[n] = cyN(F.map[n]);
    const R = F.rd;
    if (!cyBox(R) || !(cyN(R.amt) > 0) || F.end) delete F.rd;
    else F.rd = { amt: cyN(R.amt), q: Math.min(1, Math.max(0, +R.q || 0)), stk: (Array.isArray(R.stk) ? R.stk : []).filter(id => STOCK_IDS.includes(id)), lev: (Array.isArray(R.lev) ? R.lev : []).map(cyN).filter(n => n > 0), ready: !!R.ready };
  }
  C.earn = cyN(C.earn);
  return C;
}
// 所有小錢包（帳本、淨值、每次碰到錢包時的強平和配息都要跑過）
export function casCopySubs(w) {
  if (!cyBox(w.cp)) return [];
  return [w.cp.lead].concat(Object.values(cyBox(w.cp.f) ? w.cp.f : {})).filter(cyBox);
}
// 每次碰到錢包：小錢包的槓桿強平、收盤平倉、隔天補發，和換比例、配息
export function casCopyTouch(w, house, day, t) {
  if (!cyBox(w.cp)) return;
  casCopyFix(w);
  const pts = cyBox(w.lev) && cyBox(w.lev.cr) ? cyN(w.lev.cr.pts) : 0;
  for (const s of casCopySubs(w)) {
    s.lev.cr.pts = pts; casFxSweep(s, house, day, t); casLevSweep(s, house, day, t); casLevPayOwed(s, house, day);
    if (s === w.cp.lead) cyLeadPeg(s, house); else casStockPegSync(s, house); // 小錢包的信用等級跟主人一樣（不然永遠是 0 級、只能 2 倍）
    const fxa = cyFxaTouch(s, house, day, t, s === w.cp.lead); // 要在換股數、配息之後（跟錢包一樣）
    const who = s === w.cp.lead ? CAS_COPY.whoLead : casFill(CAS_COPY.whoFollow, { nick: s.nick });
    for (const text of casLevTakeNotes(s).concat(casFxTakeNotes(s), fxa)) cyTell(w, casFill(CAS_COPY.subNote, { who, text })); // 小錢包的提示沒有畫面會讀：轉給主人（12-04 測試實測：外匯沒成交、強平都沒人知道）
    cyMoveLoans(w, s, house);
    cyNoLetter(s);
  }
}

// 小錢包的換匯（決定 0177）：排著的美股買賣有下一個價就成交；小錢包不留美金（有剩的排換回籌碼）。回傳要轉給主人的話
//  帶單帳戶排著的買單成交了：股數這時才變，ver 加一（跟單的人照快照的 sig 知道要調）。跟單帳戶照著買成功的不用一筆一筆講
function cyFxaTouch(s, house, day, t, lead) {
  if (!cyBox(s.fxa)) return [];
  const ev = casFxaSweep(s, house, day, t), usd = casFxaFix(s).bal.USD;
  if (usd > 0) casFxaQueue(s, house, { kind: "sellBack", from: "USD", to: "TWD", amt: usd, name: fxaDef("USD").name, div: true }, day, t, { sys: true }); // div：不算賣股賺賠
  if (lead && ev.some(e => e.k === "buy" && e.ok)) s.ver += 1;
  const notes = casFxaTakeNotes(s), quiet = lead ? [] : ev.filter(e => e.ok).flatMap(e => e.lines || []);
  return notes.filter(x => !quiet.includes(x));
}
// 小錢包還有沒換完的錢（排著的單、剩的外幣、鎖住的籌碼）
const cyFxaBusy = s => {
  if (!cyBox(s.fxa)) return false;
  const F = casFxaFix(s);
  return F.q.length > 0 || F.o.length > 0 || F.holdTwd > 0 || Object.values(F.bal).some(v => v > 0);
};
// 跟單的錢包裡有沒有在等換匯的跟單帳戶（跟單排程要每分鐘照做，不能等整 syncMin 分鐘）
export const casCopyWaiting = w => !!(cyBox(w.cp) && cyBox(w.cp.f) && Object.values(w.cp.f).some(s => cyBox(s) && cyBox(s.fxa) && Array.isArray(s.fxa.q) && s.fxa.q.length > 0));

// 小錢包排著的股票通知沒有人寄（寄信只看主人的錢包）：清掉，不要越積越多
const cyNoLetter = s => { if (s.stk) delete s.stk.box; };

// 帶單帳戶的配股、換股數：記下股數變成幾倍（買賣不會在這裡發生），快照的 u 才分得出「帶單者買賣」和「公司改股數」
function cyLeadPeg(L, house) {
  const before = {}; for (const id of STOCK_IDS) { const u = stUnits(L.stk, id); if (u > 0) before[id] = u; }
  casStockPegSync(L, house); cyNoLetter(L);
  for (const id of Object.keys(before)) { const u = stUnits(L.stk, id); if (u > 0 && u !== before[id]) { if (!cyBox(L.cm)) L.cm = {}; L.cm[id] = (L.cm[id] || 1) * u / before[id]; } }
}

// 小錢包跳空記下的借款掛到主人名下（12-05 測試實測：留在小錢包沒有人看得到、不會到期扣款，停止跟單時整筆消失）
function cyMoveLoans(w, s, house) {
  const list = cyBox(s.loan) && Array.isArray(s.loan.list) ? s.loan.list : [];
  if (list.length) {
    if (!cyBox(w.loan)) w.loan = { list: [], seq: 0 };
    if (!Array.isArray(w.loan.list)) w.loan.list = [];
    for (const x of list) w.loan.list.push(Object.assign(x, { id: (w.loan.seq = cyN(w.loan.seq) + 1) }));
  }
  delete s.loan;
  casLevLoanOffPend(w, s, house);
}

// 要讓錢包主人知道的事（停損、抽成、結束）：放進銀行的提示 w.stk.notes，下次任何銀行、賭場回應帶出去（casStockTakeNotes）。
//  跟單排程是在玩家不在的時候跑的，不放這裡就沒有人看得到（12-01 測試實測發現：字寫好了但沒送出去）
const cyTell = (w, line) => { const S = casStockFix(w); S.notes = S.notes.concat([line]).slice(-8); };

// ---------- 市值 ----------
const cyPx = (house, id) => casStockHouseFix(house).px[id] || 0;
export const cyStkVal = (s, house, id) => casStockWorth(house, id, stUnits(s.stk, id)); // 這支持股值多少籌碼（美股改用美金以後照即時匯率）
export const cySpot = (s, house) => STOCK_IDS.reduce((a, id) => a + cyStkVal(s, house, id), 0);
const cyLev = s => s.lev.pos.reduce((a, p) => a + Math.max(0, casLevEquity(p, p.px)), 0);
// 小錢包現在值多少：現金 ＋ 館外股市值 ＋ 槓桿部位（保證金加帳面損益，賠超過保證金算 0）
export function casCopyEquity(s, house) {
  if (!cyBox(s)) return 0;
  casStockFix(s); casLevFix(s);
  let fxa = 0; // 換匯排著的：鎖住的籌碼、還沒換回來的美金
  if (cyBox(s.fxa)) { fxa = casFxaWorth(s, house); fxa += cyN(s.fxa.holdTwd); }
  return cyN(s.chips) + cySpot(s, house) + cyLev(s) + cyN(cyBox(s.fx) ? s.fx.hold : 0) + fxa; // 外匯排隊、掛單鎖住的錢也是這個帳戶的
}
// 帳本要的：小錢包裡還算玩家的錢（現金 ＋ 鎖住的保證金），持股市值不是錢（跟錢包一樣）
//  併帳基金（決定 0182）：排隊中的申購先收的錢（w.cp.u[帶單者].q 的 sub）還是玩家的錢，算在這裡
const cyEscrow = w => (cyBox(w.cp) && cyBox(w.cp.u) ? Object.values(w.cp.u) : []).reduce((a, u) => a + (cyBox(u) && Array.isArray(u.q) ? u.q.filter(x => x && x.k === "sub").reduce((b, x) => b + cyN(x.amt), 0) : 0), 0);
const cyLvHeld = w => (cyBox(w.cp) && cyBox(w.cp.lv) ? Object.values(w.cp.lv) : []).filter(cyBox).reduce((a, h) => a + (h.pos || []).concat(h.q || []).reduce((b, x) => b + cyN(x && x.margin), 0), 0); // 基金做高、放空基金（fund_lev.js）
const cyLvAny = L => !!(L && cyBox(L.lv) && Object.keys(L.lv).length);
export const casCopyHeld = w => casCopySubs(w).reduce((a, s) => a + cyN(s.chips) + cyN(s.lev && s.lev.hold) + cyN(s.stk && s.stk.hold) + cyN(s.fxa && s.fxa.holdTwd), 0) + cyEscrow(w) + cyLvHeld(w);
// 淨值要的：小錢包全部的市值，加上基金單位的市值（單位 × 上次知道的每單位淨值）
const cyUnitsWorth = w => Math.floor((cyBox(w.cp) && cyBox(w.cp.u) ? Object.values(w.cp.u) : []).reduce((a, u) => a + (cyBox(u) ? (+u.units || 0) * (+u.nav || 0) : 0), 0));
//  決定 0214：自己管的基金只算自己那幾單位（L.ext 是別人的）；做高放空照現在的市值（保證金加賺賠，賠光算 0），跟基金頁同壹個算法
const cyOwnPart = L => (L && L.ext > 0 && L.units > 0 ? Math.max(0, L.units - L.ext) / L.units : 1);
const cyLvPnl = w => (cyBox(w.cp) && cyBox(w.cp.lv) ? Object.values(w.cp.lv) : []).filter(cyBox).reduce((a, h) => a + (h.nav > 0 ? (h.pos || []).reduce((b, p) => b + (cyBox(p) && p.units > 0 && p.entry > 0 ? Math.max(-cyN(p.margin), Math.round((p.side === "short" ? p.entry - h.nav : h.nav - p.entry) * p.units)) : 0), 0) : 0), 0);
export const casCopyWorth = (w, house) => { const L = cyBox(w.cp) ? w.cp.lead : null; return casCopySubs(w).reduce((a, s) => a + Math.floor(casCopyEquity(s, house) * (s === L ? cyOwnPart(L) : 1)) - cyN(s.owe), 0) + cyUnitsWorth(w) + cyEscrow(w) + cyLvHeld(w) + cyLvPnl(w); };
// 跟 12-22 以前的算法差多少（別人的錢、做高放空的賺賠）：只給換算法那壹次用（bank/core.js 的 casNetShift）
export const casCopyShift = (w, house) => { const L = cyBox(w.cp) ? w.cp.lead : null, eq = L ? casCopyEquity(L, house) : 0; return cyLvPnl(w) - (L ? eq - Math.floor(eq * cyOwnPart(L)) : 0); };
// 主人欠錢（錢包是負的、借款過期）：小錢包不能新開槓桿（錢包本身就擋，帳戶裡沒有借款所以要另外擋）
export const casCopyDebt = (w, day) => w.chips < 0 || (cyBox(w.loan) && Array.isArray(w.loan.list) && w.loan.list.some(x => x && cyDay(day) && day > x.due));

// ---------- 帶單 ----------
const cyAge = (w, day) => (cyBox(w.bond) && cyDay(w.bond.born) && cyDay(day) ? cyDiff(w.bond.born, day) : 0);
export const cyYoung = (w, day) => (cyAge(w, day) < cyC().ageDays ? { ok: false, reason: casFill(CAS_COPY.young, { n: cyC().ageDays }) } : null);
function cyLead(w, day) {
  const C = casCopyFix(w);
  if (!C.lead) C.lead = cySubFix({ since: day, on: false, ver: 0, hist: [] });
  C.lead.on = !!C.lead.on; C.lead.ver = cyN(C.lead.ver); C.lead.units = +C.lead.units > 0 ? +C.lead.units : 0; if (!Array.isArray(C.lead.hist)) C.lead.hist = [];
  return C.lead;
}
// 淨值單位法（模擬找到的洞：用撥進撥出改報酬率）：撥進撥出照當下的「每單位淨值」增減單位數，報酬只看每單位淨值
export const casCopyNav = (L, house) => (L.units > 0 ? casCopyEquity(L, house) / L.units : 1);
// 做高、放空用的價（fund_lev.js）：淨值扣掉申購贖回造成的跳動。L.fa ＝ 申贖讓淨值變了幾倍（沒有就是 1）
export const casCopyLvPx = (L, house) => casCopyNav(L, house) / (L.fa > 0 ? L.fa : 1);
export function casCopyLeadPut(w, amt, day, house, t) {
  if (!cyC().on) return { ok: false, reason: CAS_COPY.off };
  const y = cyYoung(w, day); if (y) return y;
  const n = cyN(amt);
  if (!(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  const L = cyLead(w, day);
  if (L.ext > 0 && casCopyFrozen(L, house)) return { ok: false, reason: CAS_COPY.held };
  if (L.ext > 0 && casLevExWait(L.lev, house, t)) return { ok: false, reason: CAS_COPY.exWait }; // 淨值可能不對：撥錢進去會占持有人便宜
  if (!(L.units > 0)) { L.hist = []; L.since = day; delete L.fa; } // 第一次撥、或全部拿光後再放：淨值從頭算，舊的淨值線清掉
  const nav = casCopyNav(L, house);
  w.chips -= n; L.chips += n; L.put += n; L.units += n / (nav > 0 ? nav : 1);
  return { ok: true, lines: [casFill(CAS_COPY.leadPut, { n: casNum(n) })] };
}
export function casCopyLeadTake(w, amt, day, house) {
  const L = casCopyFix(w).lead, n = cyN(amt);
  if (!L || !(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > L.chips) return { ok: false, reason: casFill(CAS_COPY.leadTakeMax, { n: casNum(L.chips) }) };
  if ((L.ext > 0 || cyLvAny(L)) && casCopyFrozen(L, house)) return { ok: false, reason: CAS_COPY.heldTake }; // 有別人的錢、淨值是舊的：現金也先不能領走
  const nav = casCopyNav(L, house);
  const shorts = cyBox(L.lv) ? Object.values(L.lv).reduce((a, x) => a + (+(x && x.short) || 0), 0) : 0;
  if (shorts > 0 && L.units - L.ext - n / nav < shorts / (L.fa > 0 ? L.fa : 1) - 1e-6) return { ok: false, reason: CAS_COPY.lvOwn };
  if (L.ext > 0 || cyLvAny(L)) { // 基金裡有別人的錢：帶單者自己至少留 max(leadMin, 基金的 ownMinPct%)（決定 0182）
    const own = L.units - L.ext, left = (own - n / nav) * nav;
    if (left < Math.max(cyC().leadMin, casCopyEquity(L, house) * cyC().fund.ownMinPct / 100)) return { ok: false, reason: casFill(CAS_COPY.ownMin, { n: casNum(Math.max(cyC().leadMin, Math.ceil(casCopyEquity(L, house) * cyC().fund.ownMinPct / 100))) }) };
  }
  L.chips -= n; w.chips += n; L.put = Math.max(0, L.put - n); L.units = nav > 0 ? Math.max(L.ext, L.units - n / nav) : 0;
  if (!(L.ext > 0) && !cyLvAny(L) && L.chips + cyN(L.lev.hold) + cyN(cyBox(L.fx) ? L.fx.hold : 0) <= 0 && !cyFxaBusy(L) && !STOCK_IDS.some(id => stUnits(L.stk, id) > 0)) { L.on = false; L.units = 0; } // 全部拿光了：也不再帶單
  return { ok: true, lines: [casFill(CAS_COPY.leadTake, { n: casNum(n) })] };
}
export function casCopyLeadSet(w, on, house, day) {
  if (!cyC().on) return { ok: false, reason: CAS_COPY.off };
  if (on) { const y = cyYoung(w, day); if (y) return y; }
  const L = cyLead(w, day);
  if (on && casCopyEquity(L, house) < cyC().leadMin) return { ok: false, reason: casFill(CAS_COPY.leadMin, { n: casNum(cyC().leadMin) }) };
  L.on = !!on; L.ver += 1;
  return { ok: true, on: L.on, lines: [on ? CAS_COPY.leadOn : CAS_COPY.leadOff] };
}
// 帶單帳戶記一天的每單位淨值（換日第一次碰到、每次買賣後都更新今天那格）：近 30 天報酬、最大回檔用
export function casCopyLeadMark(w, house, day) {
  const L = cyBox(w.cp) ? w.cp.lead : null;
  if (!L || !cyDay(day) || !(L.units > 0)) return;
  const nav = casCopyNav(L, house), h = L.hist, last = h[h.length - 1];
  if (last && last[0] === day) last[1] = nav; else h.push([day, nav]);
  L.hist = h.slice(-(cyC().histDays + 1));
}
// 報酬：每單位淨值的變化（撥進撥出不影響）；all 從開始（每單位 1）算
function cyStats(L, house) {
  const eq = casCopyEquity(L, house), now = casCopyNav(L, house), h = L.hist, first = h.length ? h[0][1] : now;
  let peak = 0, dd = 0;
  for (const v of h.map(e => e[1]).concat([now])) { peak = Math.max(peak, v); if (peak > 0) dd = Math.max(dd, 1 - v / peak); }
  const r4 = x => Math.round(x * 10000) / 10000;
  return { eq, ret: first > 0 ? r4(now / first - 1) : 0, all: L.units > 0 ? r4(now - 1) : 0, dd: r4(dd) };
}
// 淨值線給畫面（開帳 ＝ 100）：一天一點，最後一點是現在
function cyNavLine(L, house, day) {
  const h = L.hist.map(e => [e[0], e[1]]), last = h[h.length - 1];
  if (L.units > 0) { const v = casCopyNav(L, house); if (last && (!day || last[0] === day)) last[1] = v; else if (day) h.push([day, v]); }
  return h.slice(-(cyC().histDays + 1)).map(e => [e[0], Math.round(e[1] * 10000) / 100]);
}
// 風險等級（決定 0182）：帶單帳戶現在有槓桿單或外匯部位 ＝ RR5，其他 ＝ RR4
export const casCopyRisk = L => (L && (L.lev.pos.length > 0 || (cyBox(L.fx) && ((L.fx.q || []).length || (L.fx.o || []).length))) ? "RR5" : "RR4");
// 公開的快照（copyLeads/{uid}）：比例、統計、最近 20 筆買賣。不寫現金多少以外的私事（錢包、賭場都不在裡面）
export function casCopySnap(w, house, nick, day) {
  const L = cyBox(w.cp) ? w.cp.lead : null;
  if (!L) return null;
  casStockFix(L); casLevFix(L);
  const st = cyStats(L, house), eq = st.eq, spot = {}, lev = [], u = {};
  for (const id of STOCK_IDS) { const n = stUnits(L.stk, id), v = cyStkVal(L, house, id); if (v > 0 && eq > 0) { spot[id] = Math.round(v / eq * 1e6) / 1e6; u[id] = Math.round(n / ((L.cm && L.cm[id]) || 1)); } }
  for (const p of L.lev.pos) if (eq > 0 && (p.mk === "tw" || p.mk === "us" || p.mk === "fx")) lev.push({ no: p.no, id: p.id, side: p.side, lev: p.lev, f: Math.round(p.margin / eq * 1e6) / 1e6, hold: !!p.hold }); // hold：留倉單，跟單者也開留倉
  const fx = L.lev.pos.some(p => p.mk === "fx") || !!(L.fx && ((L.fx.q || []).length || (L.fx.o || []).length)) || !!(L.fxa && (L.fxa.q || []).length); // 有外匯的單或部位、排著的美股換匯：跟單排程每分鐘都要碰帶單者（匯率每分鐘動、排隊的單下一分鐘成交）
  return { fx, nv: Math.round(casCopyNav(L, house) * 1000000) / 10000, risk: casCopyRisk(L), say: casSayPub(L), born: cyBox(w.bond) && cyDay(w.bond.born) ? w.bond.born : null, ext: Math.round(L.ext * 1e6) / 1e6, fund: L.ext > 0 || cyLvAny(L) ? 1 : 0, on: !!L.on, nick: String(nick || "").slice(0, 24), ver: L.ver, day: day || null, eq, ret30: st.ret, retAll: st.all, dd: st.dd, since: L.since, nav: cyNavLine(L, house, day).map(e => ({ d: e[0], v: e[1] })) /* 這份直接寫進 Firestore：不能陣列包陣列 */, cash: eq > 0 ? Math.round(L.chips / eq * 1000) / 1000 : 1, spot, u, lev, tl: L.tl.slice(-20) };
}

// ---------- 跟單 ----------
export function casCopyFollow(w, uid, snap, args, day) {
  const K = cyC(), C = casCopyFix(w), A = args || {};
  if (!K.on) return { ok: false, reason: CAS_COPY.off };
  const y = cyYoung(w, day); if (y) return y;
  if (!snap || !snap.on) return { ok: false, reason: CAS_COPY.noLead };
  if (A.self) return { ok: false, reason: CAS_COPY.self };
  if (C.f[uid]) return { ok: false, reason: CAS_COPY.already };
  if (Object.keys(C.f).length >= K.maxFollow) return { ok: false, reason: casFill(CAS_COPY.maxFollow, { n: K.maxFollow }) };
  const n = cyN(A.amt), stop = A.stop == null ? K.stopPct : Math.min(90, cyN(A.stop)), k = A.k == null ? 1 : Math.floor(+A.k);
  if (!(k >= 1 && k <= cyMaxMult())) return { ok: false, reason: casFill(CAS_COPY.multBad, { n: cyMaxMult() }) };
  if (n < K.followMin) return { ok: false, reason: casFill(CAS_COPY.followMin, { n: casNum(K.followMin) }) };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  w.chips -= n;
  C.f[uid] = cySubFix({ chips: n, nick: snap.nick, put: n, hwm: n, stop, since: day, wk: casCopyWeek(day), map: {}, end: false, paid: 0, owe: 0 });
  if (k > 1) Object.assign(C.f[uid], { k, sp: {} });
  return { ok: true, lines: [casFill(k > 1 ? CAS_COPY.followOkMult : CAS_COPY.followOk, { nick: snap.nick, n: casNum(n), k, stop: stop ? stop + "%" : "不設" })] };
}
export function casCopyAdd(w, uid, amt) {
  const F = casCopyFix(w).f[uid], n = cyN(amt);
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  if (F.end) return { ok: false, reason: CAS_COPY.ending };
  if (F.rd) return { ok: false, reason: CAS_COPY.redeeming };
  if (!(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  w.chips -= n; F.chips += n; F.put += n; F.hwm += n;
  if (F.sp) for (const x of Object.values(F.sp)) x.more += n; // k 倍：帶單者沒買賣也要把加的錢投進去
  return { ok: true, lines: [casFill(CAS_COPY.addOk, { nick: F.nick, n: casNum(n) })] };
}
export function casCopyStop(w, uid) {
  const F = casCopyFix(w).f[uid];
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  F.end = true; delete F.rd; // 全部停止：贖回中的那筆併在一起
  return { ok: true, lines: [casFill(CAS_COPY.stopOk, { nick: F.nick })] };
}
const cyEmpty = s => s.lev.pos.length === 0 && !STOCK_IDS.some(id => stUnits(s.stk, id) > 0) && !(cyBox(s.fx) && cyN(s.fx.hold) > 0) && !cyFxaBusy(s);
// 排著的美股單：這支還在等成交的買單鎖了多少籌碼、全部等著換回來的約多少籌碼
const cyPending = (F, id) => (cyBox(F.fxa) && Array.isArray(F.fxa.q) ? F.fxa.q : []).filter(q => q && q.k === "buy" && q.sid === id).reduce((a, q) => a + cyN(q.lock), 0);
export const cyIncoming = (F, house) => (cyBox(F.fxa) && Array.isArray(F.fxa.q) ? F.fxa.q : []).filter(q => q && q.k === "sellBack").reduce((a, q) => a + fxaChips(cyN(q.amt), casFxaRates(house).USD), 0);
// ---------- 部分贖回（帶單基金規劃 4.2） ----------
const cyHeldBack = F => (F.rd ? F.rd.amt : 0); // 等著付出去的錢：跟單照快照調整時不拿去買
const cyFree = F => Math.max(0, F.chips - cyN(F.owe) - casFxHeld(F) - cyReserve(F)); // 現在就能付的現金（k 倍的過夜費照留）
// 能部分賣的：現股、台股和美股的槓桿（外匯不能部分平倉）
const cySellable = (F, house) => cySpot(F, house) + F.lev.pos.filter(p => p.mk !== "fx").reduce((a, p) => a + Math.max(0, casLevEquity(p, p.px)), 0);
function cyRedeemInfo(F, house) {
  const net = Math.max(0, casCopyEquity(F, house) - cyN(F.owe));
  return { net, max: Math.min(net, cyFree(F) + Math.floor(cySellable(F, house))) };
}
// 贖回 amt 籌碼。剩下的低於最少跟單金額 ＝ 全部停止（回傳 full）。這裡只登記，賣部位在 casCopySync、付錢和抽成在 casCopySettle
export function casCopyRedeem(w, uid, amt, house) {
  const K = cyC(), F = casCopyFix(w).f[uid], n = cyN(amt);
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  if (F.end) return { ok: false, reason: CAS_COPY.ending };
  if (F.rd) return { ok: false, reason: CAS_COPY.redeeming };
  if (n < K.minTrade) return { ok: false, reason: casFill(CAS_COPY.redeemSmall, { n: casNum(K.minTrade) }) };
  casStockFix(F); casLevFix(F);
  const I = cyRedeemInfo(F, house);
  if (n > I.net) return { ok: false, reason: casFill(CAS_COPY.redeemOver, { n: casNum(I.net) }) };
  if (I.net - n < K.followMin) { casCopyStop(w, uid); return { ok: true, full: true, lines: [casFill(CAS_COPY.redeemAll, { nick: F.nick, n: casNum(K.followMin) })] }; }
  if (n > I.max) return { ok: false, reason: casFill(CAS_COPY.redeemMax, { n: casNum(I.max) }) };
  const need = n - cyFree(F), part = need > 0; // 先拿現金，不夠的照比例賣
  F.rd = { amt: n, q: part ? Math.min(1, need / cySellable(F, house)) : 0, stk: part ? STOCK_IDS.filter(id => stUnits(F.stk, id) > 0) : [], lev: part ? F.lev.pos.filter(p => p.mk !== "fx").map(p => p.no) : [], ready: false };
  return { ok: true, lines: [casFill(part ? CAS_COPY.redeemSell : CAS_COPY.redeemCash, { nick: F.nick, n: casNum(n) })] };
}
export function casCopyRedeemCancel(w, uid) {
  const F = casCopyFix(w).f[uid];
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  if (!F.rd) return { ok: false, reason: CAS_COPY.redeemNone };
  delete F.rd;
  return { ok: true, lines: [casFill(CAS_COPY.redeemCancel, { nick: F.nick })] };
}
// 跟單排程裡賣贖回要的那幾成。休市、今天賣超過上限的留著下次；都賣完、換匯也換回來了（或現金已經夠）就標 ready
function cyRedeemSell(F, house, day, t, src, halt, ok) {
  const R = F.rd;
  R.stk = R.stk.filter(id => {
    if (!(stUnits(F.stk, id) > 0)) return false;
    if (halt(id)) return true;
    const v = cyStkVal(F, house, id), chips = R.q >= 1 ? Infinity : Math.floor(v * R.q);
    return chips >= 1 && !ok(cySell(F, house, id, chips, day, t));
  });
  R.lev = R.lev.filter(no => {
    const p = F.lev.pos.find(x => x.no === no);
    if (!p) return false;
    if (halt(p.id)) return true;
    return !ok(R.q >= 1 ? casLevClose(F, house, no, day, t, src) : casLevClosePart(F, house, no, R.q, day, t, src));
  });
  if (cyFree(F) >= R.amt) { R.stk = []; R.lev = []; R.ready = true; }
  else R.ready = !R.stk.length && !R.lev.length && !(cyIncoming(F, house) > 0);
}
// 等開盤的時候跌到付完剩不到最少跟單金額：改成全部停止。要在結抽成之前做，剩下的獲利才抽得到
function cyRedeemShort(F, house) {
  if (!F.rd || !F.rd.ready || F.end) return null;
  if (casCopyEquity(F, house) - F.owe - Math.min(F.rd.amt, cyFree(F)) >= cyC().followMin) return null;
  F.end = true; delete F.rd;
  return casFill(CAS_COPY.redeemAll, { nick: F.nick, n: casNum(cyC().followMin) });
}
// 付贖回的錢（casCopySettle 裡，兩個錢包同一個交易）。抽成當下結：贖回這部分在最高水位之上的抽 feePct%；最高水位、淨撥進照比例扣
function cyRedeemPay(fw, F, lw, house) {
  const R = F.rd, out = { fee: 0, lines: [], got: 0 };
  if (!R || !R.ready || F.end) return out;
  delete F.rd;
  const net = casCopyEquity(F, house) - F.owe, pay = Math.min(R.amt, cyFree(F));
  if (!(pay > 0)) { out.lines.push(casFill(CAS_COPY.redeemEmpty, { nick: F.nick })); return out; }
  const p = pay / net, gain = Math.max(0, net - F.hwm) * p, fee = lw ? Math.floor(gain * cyC().feePct / 100) : 0;
  F.chips -= pay; fw.chips += pay - fee;
  if (fee > 0) { lw.chips += fee; casCopyFix(lw).earn += fee; F.paid += fee; }
  F.hwm = Math.floor(F.hwm * (1 - p)); F.put = Math.floor(F.put * (1 - p));
  if (F.sp) for (const x of Object.values(F.sp)) x.more = Math.floor(x.more * (1 - p));
  out.fee = fee; out.got = pay - fee;
  out.lines.push(casFill(fee > 0 ? CAS_COPY.redeemPaidFee : CAS_COPY.redeemPaid, { nick: F.nick, n: casNum(pay - fee), fee: casNum(fee) }));
  return out;
}

// 照籌碼金額賣現股（Infinity ＝ 全賣）。美股改用美金以後 casStockSellAmt 的金額是美元，要換算
// 帳戶裡有沒有暫停買賣的股票（股價比例對不上時）：淨值是舊的，申購贖回、撥錢、基金的做高放空都先等
export const casCopyFrozen = (L, house) => STOCK_IDS.some(id => casStockHeld(house, id) && cyStkVal(L, house, id) > 0) || L.lev.pos.some(p => casStockHeld(house, p.id));
export function cySell(F, house, id, chips, day, t) {
  let amt = chips === Infinity ? "max" : chips;
  if (amt !== "max" && casFxaUsd(id)) { const rate = casFxaRates(house).USD; amt = chips >= cyStkVal(F, house, id) || !(rate > 0) ? "max" : (Math.ceil(chips * 100 / rate) / 100).toFixed(2); }
  return casStockSellAmt(F, house, id, amt, day, t);
}
// k 倍跟帶單者的現股（決定 0176）：開 k 倍的留倉多單（超過自己的信用上限用上限）。只有帶單者那一支的股數（快照的 u）變了、或自己加了錢才動；
//  股價漲跌造成的比例偏移不追。帶單者賣一部分 → 照股數比例部分平倉；買進 → 照新買的那份開一筆。休市、開不了：不記成跟到了，下次再試
//  保證金目標 ＝ 帶單者那一支占市值的比例 × 我的市值；現金留 nightReserve 晚的過夜費
const cyMine = (F, rec) => rec.nos.map(no => F.lev.pos.find(p => p.no === no)).filter(Boolean);
const cyReserve = F => Math.ceil(F.lev.pos.filter(p => p.hold).reduce((a, p) => a + p.margin * casLevNightPerMargin(p.id, p.side, p.lev), 0) * cyN(cyC().nightReserve));
function cySpotClose(F, snap, house, day, t, src, halt, ok) {
  let pending = false;
  for (const id of Object.keys(F.sp)) {
    const rec = F.sp[id], u = cyN(snap.u[id]);
    rec.nos = cyMine(F, rec).map(p => p.no); // 被強平、停損掉的不補開
    if (u >= rec.u - 1 && u > 0) continue; // 沒賣（差 1 個單位是捨入）
    if (halt(id)) { pending = true; continue; }
    const ratio = u > 0 ? 1 - u / rec.u : 1;
    let all = true;
    for (const p of cyMine(F, rec)) { const r = ratio >= 1 ? casLevClose(F, house, p.no, day, t, src) : casLevClosePart(F, house, p.no, ratio, day, t, src); if (ok(r) !== true) all = false; }
    if (!all) { pending = true; continue; }
    if (u > 0) { rec.u = u; rec.nos = cyMine(F, rec).map(p => p.no); } else delete F.sp[id];
  }
  return pending;
}
function cySpotOpen(F, snap, house, day, t, src, halt, ok, owner, waiting) {
  const K = cyC(), base = Math.max(0, casCopyEquity(F, house) - F.owe - cyHeldBack(F));
  if (owner && (casCopyDebt(owner, day) || casLevGapWhy(owner))) return; // 主人欠錢、有跳空借款：先不開，還清了才跟
  for (const id of Object.keys(snap.u)) {
    const rec = F.sp[id] || { u: 0, nos: [], more: 0 }, u = cyN(snap.u[id]), f = +snap.spot[id] || 0;
    const bought = u > rec.u + 1;
    if (!(u > 0) || (!bought && !(rec.more > 0)) || halt(id)) continue;
    const mk = casLevMarket(id), lev = Math.max(1, Math.min(casCopyMult(F), casLevMaxLev(mk, casLevLevel(F))));
    const share = bought ? (rec.u > 0 ? (u - rec.u) / u : 1) : 0, want = Math.floor(f * (share * base + (1 - share) * Math.min(base, rec.more))); // share：帶單者新買的那份占現在的幾成
    if (want < K.minTrade) continue; // 太小：不記，之後累積夠了再跟
    const per = casLevNightPerMargin(id, "long", lev) * cyN(K.nightReserve), avail = Math.max(0, F.chips - F.owe - cyHeldBack(F) - casFxHeld(F) - cyReserve(F));
    let m = Math.min(want, Math.floor(avail / (1 + per))), r = null;
    for (let tries = 0; tries < 8 && m >= K.minTrade; tries++, m = Math.floor(m * 0.99)) { r = casLevOpen(F, house, { id, side: "long", lev, margin: m, hold: true }, day, t, src); if (r.ok) break; }
    if (r && !r.ok) continue; // 開不了（收盤競價、超過本金上限、付不起費用…）：下次再試
    if (!r && waiting) continue; // 還有賣不掉的，等現金回來
    if (r) { ok(r); rec.nos.push(r.pos.no); }
    rec.u = Math.max(rec.u, u); rec.more = 0; F.sp[id] = rec; // 太小、沒現金：這次算跟過了
  }
}
// 跟單帳戶照帶單快照調整。回傳 { lines, done（結束了、而且賣光了）, did（有沒有成交）}。owner ＝ 跟單者的錢包（看欠不欠錢）
//  1. 該停的（帶單者關了、自己按了停、碰到停損）：全部平倉、全賣，等賣光；休市的那幾支等開盤。
//  2. 順序：平槓桿 → 賣現股 → 開槓桿 → 買現股（帶單者同一分鐘賣現股改開槓桿，要先有現金才開得了）。
//  3. 槓桿：帶單者平了的那筆，我也平；新開的，我照「保證金占市值的比例」開。倍數超過我的信用等級就用我能開的最高倍；
//     錢不夠（台股要先付手續費和利息）就把保證金縮到付得起。我被強平了不補開。主人欠錢時不新開。
//  4. 現股：每支照「市值占比」調到一樣；差不到 1% 或不到 100 籌碼不動。休市的那幾支不動。
//  5. 還沒付的抽成（owe）：留著那麼多現金不花，不夠就照比例賣一點。
export function casCopySync(F, snap, house, day, t, src, owner) {
  const K = cyC(), lines = [];
  let did = false;
  casStockFix(F); casLevFix(F); F.owe = cyN(F.owe);
  const halt = id => !!casStockIdHalt(house, id, day, t), ok = r => { if (r && r.ok) did = true; return r && r.ok; };
  const net = () => casCopyEquity(F, house) - F.owe;
  if (F.mig && !F.end) { // 要搬進併帳基金（決定 0182）：外匯單平掉、排隊的不開了，其他不動，等伺服器搬
    if (F.fx && Array.isArray(F.fx.q)) { for (const x of F.fx.q) if (x.k === "open") casFxRelease(F, x); F.fx.q = F.fx.q.filter(x => x.k !== "open"); }
    for (const p of F.lev.pos.slice()) if (p.mk === "fx") ok(casFxClose(F, house, p.no, day, t, src));
    return { lines, done: false, did };
  }
  if (!F.end && F.stop > 0 && F.put > 0 && net() * 100 <= F.put * (100 - F.stop)) { F.end = true; lines.push(casFill(CAS_COPY.stopHit, { nick: F.nick })); if (owner) cyTell(owner, lines[lines.length - 1]); }
  if (!snap || !snap.on) F.end = true;
  if (F.end) {
    delete F.rd;
    if (F.fx && Array.isArray(F.fx.q)) { for (const x of F.fx.q) if (x.k === "open") casFxRelease(F, x); F.fx.q = F.fx.q.filter(x => x.k !== "open"); } // 還在等成交的外匯開倉：不開了
    for (const p of F.lev.pos.slice()) ok(p.mk === "fx" ? casFxClose(F, house, p.no, day, t, src) : casLevClose(F, house, p.no, day, t, src));
    if (F.sp) F.sp = {};
    for (const id of STOCK_IDS) if (stUnits(F.stk, id) > 0 && !halt(id)) ok(casStockSellAmt(F, house, id, "max", day, t));
    return { lines, done: cyEmpty(F), did };
  }
  // 1. 帶單者平了的槓桿
  const live = new Set(snap.lev.map(x => x.no));
  for (const k of Object.keys(F.map)) {
    if (live.has(+k)) continue;
    const mine = F.map[k], p = F.lev.pos.find(x => x.no === mine);
    if (!p) { if (F.fx && Array.isArray(F.fx.q) && F.fx.q.some(x => x.k === "open" && x.no === mine)) casFxClose(F, house, mine, day, t, src); delete F.map[k]; continue; } // 外匯還在排隊就被帶單者平了：取消
    if (p.mk === "fx") { if (ok(casFxClose(F, house, mine, day, t, src))) delete F.map[k]; continue; }
    if (!halt(p.id) && ok(casLevClose(F, house, mine, day, t, src))) delete F.map[k];
  }
  const mult = casCopyMult(F), useSp = mult > 1 && cyBox(snap.u); // k 倍：現股改開槓桿（舊快照沒有股數：等帶單者的錢包下次被碰到）
  const waiting = useSp ? cySpotClose(F, snap, house, day, t, src, halt, ok) : false;
  if (F.rd) cyRedeemSell(F, house, day, t, src, halt, ok); // 贖回要的先賣
  // 2. 現股：算目標，先賣（含要留給抽成的現金）
  const eq = casCopyEquity(F, house), base = Math.max(0, eq - F.owe - cyHeldBack(F)), gap = Math.max(K.minTrade, Math.floor(base * K.driftPct / 100)), buys = [];
  for (const id of mult > 1 ? [] : STOCK_IDS) {
    if (halt(id)) continue;
    const u = stUnits(F.stk, id), pend = cyPending(F, id), cur = cyStkVal(F, house, id) + pend, want = Math.floor((snap.spot[id] || 0) * base), diff = want - cur; // pend：排著還沒成交的也算持股
    if (want <= 0 && u > 0) { ok(cySell(F, house, id, Infinity, day, t)); continue; }
    if (Math.abs(diff) < gap) continue;
    if (diff > 0) buys.push([id, diff]); else if (!pend) ok(cySell(F, house, id, -diff, day, t)); // 買單還在排：等成交了再調
  }
  if (F.owe > F.chips) for (const id of STOCK_IDS) { // 現金不夠付抽成：再賣一點
    const short = F.owe - F.chips - cyIncoming(F, house); // 美股賣掉的錢要等換回來：排著的不要重賣
    if (short <= 0) break;
    if (halt(id) || !(stUnits(F.stk, id) > 0)) continue;
    const v = cyStkVal(F, house, id), need = Math.max(K.minTrade, casFxaUsd(id) ? Math.ceil(short * 1.01) : short); // 1.01：換回籌碼的價差、手續費
    ok(cySell(F, house, id, need >= v ? Infinity : need, day, t));
  }
  if (mult > 1 && F.owe > F.chips) for (const p of F.lev.pos.slice()) { // k 倍沒有現股：付抽成的現金靠部分平倉
    if (F.chips >= F.owe) break;
    const eqP = casLevEquity(p, cyPx(house, p.id));
    if (p.mk === "fx" || halt(p.id) || !(eqP > 0)) continue;
    ok(casLevClosePart(F, house, p.no, Math.min(1, Math.max(K.minTrade, F.owe - F.chips) * 1.05 / eqP + 1 / p.qty), day, t, src));
  }
  if (useSp) cySpotOpen(F, snap, house, day, t, src, halt, ok, owner, waiting);
  // 3. 帶單者新開的槓桿
  const debt = owner ? casCopyDebt(owner, day) : false;
  for (const x of snap.lev) {
    if (F.map[x.no] != null || halt(x.id) || debt || (x.hold && owner && casLevGapWhy(owner))) continue; // 主人有跳空借款：不跟新的留倉（還清了才補）
    const mk = casLevMarket(x.id), hold = !!x.hold, lev = Math.max(1, Math.min(x.side === "short" ? x.lev : x.lev * mult, casLevMaxLev(mk, casLevLevel(F)), hold && mk === "fx" ? Math.max(1, Math.floor(+NUM.casino.fx.holdLev || 1)) : Infinity));
    let avail = Math.max(0, F.chips - F.owe - cyHeldBack(F) - casFxHeld(F)); // 排隊中的外匯開倉要付的錢先留著
    if (mult > 1 && hold) avail = Math.floor(Math.max(0, avail - cyReserve(F)) / (1 + casLevNightPerMargin(x.id, x.side, lev) * cyN(K.nightReserve)));
    let m = Math.min(Math.floor(x.f * base), mk === "fx" ? Math.floor(avail / (1 + lev * +((NUM.casino.fx.spread || {})[x.id] || 0) / 100)) : avail), r = null;
    for (let tries = 0; tries < 4 && m >= K.minTrade; tries++, m = Math.floor(m * 0.97)) {
      r = mk === "fx" ? casFxOpen(F, house, { id: x.id, side: x.side, lev, margin: m, hold }, day, t, src) : casLevOpen(F, house, { id: x.id, side: x.side, lev, margin: m, hold }, day, t, src);
      if (r.ok) break;
    }
    if (r && r.ok) { F.map[x.no] = r.pos ? r.pos.no : r.no; did = true; } else F.map[x.no] = 0; // 外匯成功時是排隊的單號（下一分鐘成交後部位用同一號）；開不了（太小、超過上限…）就跳過這筆，不一直重試
  }
  // 4. 買現股（留著要付的抽成）
  for (const [id, diff] of buys) {
    const amt = Math.min(diff, Math.max(0, F.chips - F.owe - cyHeldBack(F) - casFxHeld(F)));
    if (amt >= K.minTrade) ok(casStockBuyAmt(F, house, id, amt, day, t));
  }
  return { lines, done: false, did };
}
// 該不該結抽成：這週還沒結（週一換日之後）、有欠的抽成而且現金夠了、贖回可以付了，或已經結束、賣光了
export const casCopySettleDue = (F, day) => !!F && ((F.end && cyEmpty(F)) || (cyDay(day) && F.wk !== casCopyWeek(day)) || (F.owe > 0 && F.chips >= F.owe) || !!(F.rd && F.rd.ready));
// 結抽成（兩個錢包同一個交易）：fw 跟單者、lw 帶單者（null：帶單者的錢包不見了就不抽）。
//  抽成 ＝ (市值 − 還沒付的 − 最高水位) × feePct%，捨去。只從跟單帳戶的現金付；不夠的記成 owe，跟單排程會先賣股票湊現金，下次再付。
//  算過抽成之後最高水位 ＝ 市值 − 這次的抽成（不管付了沒）；賠的時候不抽、最高水位不動。結束而且賣光了：先付欠的，剩下的回到跟單者的錢包。
export function casCopySettle(fw, uid, lw, house, day, nick) {
  const C = casCopyFix(fw), F = C.f[uid];
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  const lines = [], got = [], wk = casCopyWeek(day), short = cyRedeemShort(F, house);
  if (short) lines.push(short);
  let fee = 0, gain = 0;
  if (F.wk !== wk || (F.end && cyEmpty(F))) {
    const eq = casCopyEquity(F, house) - F.owe;
    gain = Math.max(0, eq - F.hwm); fee = lw ? Math.floor(gain * cyC().feePct / 100) : 0;
    if (gain > 0) F.hwm = eq - fee;
    F.owe += fee; F.wk = wk;
  }
  if (!lw) F.owe = 0;
  const paid = Math.min(F.owe, Math.max(0, F.chips - casFxHeld(F)));
  if (paid > 0) {
    F.chips -= paid; F.owe -= paid; lw.chips += paid; casCopyFix(lw).earn += paid; F.paid += paid;
    lines.push(casFill(gain > 0 ? CAS_COPY.feePaid : CAS_COPY.feeOwed, { nick: F.nick, gain: casNum(gain), fee: casNum(paid) }));
    got.push(casFill(CAS_COPY.feeGot, { nick: String(nick || "館友"), fee: casNum(paid) }));
  }
  const red = cyRedeemPay(fw, F, lw, house); // 部分贖回：這週的抽成先結完才付
  lines.push(...red.lines); if (red.fee > 0) got.push(casFill(CAS_COPY.redeemFeeGot, { nick: String(nick || "館友"), fee: casNum(red.fee) }));
  let back = 0;
  if (F.end && cyEmpty(F) && F.owe <= 0) { back = F.chips; fw.chips += back; casLevKeptMove(F, fw, `c:${uid}:${day}`); cyMoveLoans(fw, F, house); delete C.f[uid]; lines.push(casFill(CAS_COPY.done, { nick: F.nick, n: casNum(back) })); }
  lines.forEach(t => cyTell(fw, t)); if (lw) got.forEach(t => cyTell(lw, t));
  return { ok: true, fee: paid + red.fee, owe: F.owe, back, redeemed: red.got, lines, got };
}
// 快照有沒有變（跟單排程用）：帶單者買賣（ver）、部位開平（強平也算）、打開關掉
export const casCopySig = snap => (snap ? [snap.on ? 1 : 0, snap.ver, (snap.lev || []).map(x => x.no).join(".")].join(":") : "");
// 給畫面的：我的帶單帳戶、我跟的單
export function casCopyView(w, house) {
  const C = casCopyFix(w), out = { earn: C.earn, lead: null, follows: [], cfg: { feePct: cyC().feePct, maxMult: cyMaxMult(), levCap: casLevMaxLev("us", casLevLevel(w)), fxHold: Math.floor(+NUM.casino.fx.holdLev || 0), maxFollow: cyC().maxFollow, leadMin: cyC().leadMin, followMin: cyC().followMin, stopPct: cyC().stopPct, minTrade: cyC().minTrade } };
  const hold = s => STOCK_IDS.filter(id => stUnits(s.stk, id) > 0).map(id => ({ id, n: stUnits(s.stk, id) / ST_FRAC, value: cyStkVal(s, house, id) }));
  const levs = s => s.lev.pos.map(p => ({ no: p.no, id: p.id, side: p.side, lev: p.lev, margin: p.margin, eq: Math.max(0, casLevEquity(p, p.px)) }));
  if (C.lead) { const st = cyStats(C.lead, house); out.lead = { since: C.lead.since, nav: cyNavLine(C.lead, house), on: C.lead.on, chips: C.lead.chips, put: C.lead.put, eq: st.eq, ret30: st.ret, retAll: st.all, dd: st.dd, hold: hold(C.lead), lev: levs(C.lead), tl: C.lead.tl.slice(-20) }; }
  const expo = s => cySpot(s, house) + s.lev.pos.reduce((a, p) => a + p.qty * p.px * (p.cv > 0 ? p.cv : 1), 0); // 現在的部位值（現股＋槓桿名目照現價）
  for (const uid of Object.keys(C.f)) { const F = C.f[uid], eq = casCopyEquity(F, house); out.follows.push({ uid, k: casCopyMult(F), real: eq > 0 ? Math.round(expo(F) / eq * 100) / 100 : 0, nick: F.nick, eq, chips: F.chips, put: F.put, hwm: F.hwm, paid: F.paid, owe: F.owe, stop: F.stop, end: F.end, net: Math.max(0, eq - F.owe), redeemMax: cyRedeemInfo(F, house).max, rd: F.rd ? { amt: F.rd.amt, left: F.rd.stk.concat(F.rd.lev.map(no => (F.lev.pos.find(p => p.no === no) || {}).id).filter(Boolean)) } : null, ret: F.put > 0 ? Math.round((eq / F.put - 1) * 10000) / 10000 : 0, hold: hold(F), lev: levs(F) }); }
  return out;
}
// 帶單帳戶開槓桿：主人錢包欠錢（負的、借款過期）時擋下（錢包本身開槓桿也是這樣擋，帳戶裡沒有借款所以要另外看主人）
export function casCopyLeadOpen(w, house, args, day, t, src) {
  const L = casCopyFix(w).lead;
  if (!L) return { ok: false, reason: CAS_COPY.bad };
  if (casCopyDebt(w, day)) return { ok: false, reason: CAS_COPY.debt };
  if (args && args.hold && casLevGapWhy(w)) return { ok: false, reason: casLevGapWhy(w) };
  const A = casCopyLeadArgs(args);
  return casLevMarket(A.id) === "fx" ? casFxOpen(L, house, A, day, t, src) : casLevOpen(L, house, A, day, t, src);
}
// 帶單帳戶的下單只收這些欄位：畫面送的別的東西（pay、back、free…）一律不看
const CY_LEAD_ARGS = ["id", "side", "dir", "lev", "qty", "margin", "stop", "take", "stopPct", "takePct", "hold", "px", "days", "no", "pid"];
export const casCopyLeadArgs = args => Object.fromEntries(CY_LEAD_ARGS.filter(k => args && args[k] !== undefined).map(k => [k, args[k]]));
// 帶單帳戶買賣現股（op buy、sell、buyAmt、sellAmt）。美股改用美金：帶單帳戶固定用籌碼付、賣了換回籌碼，畫面不能改
export function casCopyLeadStock(w, house, op, args, day, t) {
  const L = casCopyFix(w).lead, A = args || {}, id = String(A.id || "");
  if (!L) return { ok: false, reason: CAS_COPY.bad };
  if (op === "buy") return casStockBuy(L, house, id, A.n, day, t, { pay: "twd" });
  if (op === "sell") return casStockSell(L, house, id, A.n, day, t, { back: true });
  if (op === "buyAmt") return casStockBuyAmt(L, house, id, A.amt, day, t, { pay: "twd" });
  if (op === "sellAmt") return casStockSellAmt(L, house, id, A.amt === "max" ? "max" : A.amt, day, t, { back: true });
  return { ok: false, reason: CAS_COPY.bad };
}
