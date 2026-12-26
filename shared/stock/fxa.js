// 外資帳戶的換匯規則（決定 0177、docs/規劃/經濟/外資帳戶規劃.md 第二～七、十一節）。存檔欄位和外幣記帳在 fxa_wallet.js。
//  下一個價成交：換匯排進 w.fxa.q，記下單那一分鐘；之後第一個「用到的報價全是新價」的分鐘成交。有台幣的週一台北 09:00 前不成交，外幣之間不管。排隊的不能取消。
//  沒有新報價的時候（決定 0188）：台幣和美金之間，玩家自己按的單（換匯、用籌碼買美股和開槓桿、賣股換回籌碼）超過 NUM.casino.fx.staleMin 分鐘沒有新報價，
//   就照最後的匯率成交、價差改收 NUM.casino.fxa.quietSpread。掛單、系統代排的單（e.nq）、其他幣別照舊只認新報價。
//  掛單 w.fxa.o：照每分鐘的價補算（玩家不在線上也一樣結果），碰到之後的下一個價成交；有效幾個開盤日；取消要等下一個價才生效。
//  先鎖錢：排隊、掛單時付出的那一邊先從籌碼（單子的 lock）或外幣餘額（單子的 amt，算在 hold）鎖住。成交、取消、到期都不另外收費。
//  錢怎麼走：台幣換外幣，籌碼進海外那一池（fxaIn）；外幣換台幣，海外那一池付（fxaOut）；價差進博物館資金。外幣之間不動籌碼，價差少給外幣。
//  別的系統要「用籌碼付」或「賣了換回籌碼」：casFxaQueue 排單，在 FXA_FILL 登記成交後要做的事（這支不 import out.js、lev.js）。
//  w 可以是錢包，也可以是跟單、帶單的小錢包（沒有 loan、led 也行）。
//  匯率來源是掛在莊家上的 house._fx（casFxApply）；沒掛就不能下單、不成交、不強制換回。
import { NUM } from "../core/config.js";
import { casCount, casWorldIn, casWorldOut } from "../casino/book.js";
import { casFill, casNum } from "../casino/core.js";
import { casCreditLevel } from "./credit.js";
import { fxGameDay, fxIdx, fxOpenDay, fxStaleLong, fxStaleText } from "./fx.js";
import { fxqAdd, fxqDayOk, fxqLegs, fxqNextAll, fxqOpenAdd, fxqTwd } from "./fx_queue.js";
import { CAS_FXA, CAS_FXA_PAIRS } from "./fxa_text.js";
import { FXA_IDS, casFxaFix, casFxaOn, casFxaRates, casFxaTwd, fxaDef, fxaGet, fxaMajor, fxaMinor, fxaOwned, fxaQuietCfg, fxaQuietNow, fxaQuietSoon, fxaScale, fxaSpend, fxmBalOf } from "./fxa_wallet.js";

// 排進佇列的單成交前後要做的事：FXA_FILL[kind] = { ready(w, house, q, nx, day, t) → true 或原因字串, fill(w, house, q, usdMinor, nx, day, t) → 字串陣列 }
//  nx 是成交那一分鐘 { day, idx, px }。ready 回 null：先等，單子保留、下一次再問。回原因字串：整張取消、鎖的錢全退、不收費。回 true：先換匯，再叫 fill。
//  kind "buy"、"lev"：usdMinor 是剛換到、放進 bal 的美分；q.lock 是付掉的籌碼。沒登記的話單子留著等。
//  kind "sellBack"：不一定要登記；有登記的話 usdMinor 是剛換掉的美分，q.got 是實拿的籌碼。
export const FXA_FILL = {};

const fxaCfg = () => NUM.casino.fxa;
const fxaIsBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fxaInt = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const fxaIsCur = id => id === "TWD" || FXA_IDS.includes(id);
const fxaNum = v => Number(String(v == null ? "" : v).replace(/[,，\s]/g, ""));
const fxaSpread = (a, b) => { const S = fxaCfg().spread || {}; return +(S[a + "-" + b] != null ? S[a + "-" + b] : S[b + "-" + a]) || 0; }; // 一邊的價差（%）
const fxaCross = (a, b) => a !== "TWD" && b !== "TWD";
const fxaNote = (F, s) => { F.notes.push(s); F.notes = F.notes.slice(-8); };
const fxaName = id => (fxaDef(id) || { name: id }).name;
// 金額的字：籌碼照 casNum；外幣用主要單位、固定小數位
function fxaFmt(id, minor) {
  if (id === "TWD") return casNum(minor);
  const dp = fxaDef(id).dp;
  return fxaMajor(id, minor).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}
const fxaWords = (from, paid, to, got) => ({ paid: fxaFmt(from, paid), from: fxaName(from), got: fxaFmt(to, got), to: fxaName(to) });

// 有逾期借款、或錢包是負的：回原因（只擋台幣換外幣）；沒有回 null
export function casFxaBlocked(w, day) {
  const late = fxaIsBox(w && w.loan) && Array.isArray(w.loan.list) && w.loan.list.some(x => x && fxqDayOk(x.due) && fxqDayOk(day) && day > x.due);
  return w && (w.chips < 0 || late) ? CAS_FXA.owe : null;
}
// 外幣持有上限（籌碼）：照信用級數放大，跟槓桿本金上限同一個算法。capLimit 0 ＝ 不設上限（決定 0189），回 0
export const casFxaCapLimit = w => (fxaCfg().capLimit > 0 ? Math.floor(fxaCfg().capLimit * (100 + NUM.casino.stockLev.stepPct * casCreditLevel(w)) / 100) : 0);
const FXA_NO_CAP = Number.MAX_SAFE_INTEGER; // 不設上限時「還能換進」給這個數（要能存成 JSON，不用 Infinity）
// 現在算進上限的：手上和鎖住的外幣（不含美金槓桿保證金）照即時匯率，加上排著要換成外幣的籌碼（換匯、掛單；買美股、開槓桿的不算）
export function fxaCap(w, house) {
  const F = casFxaFix(w), limit = casFxaCapLimit(w);
  const used = FXA_IDS.reduce((a, id) => a + casFxaTwd(house, id, F.bal[id] + F.hold[id] + fxmBalOf(w, id)), 0)
    + F.q.concat(F.o).filter(x => x.k === "swap" && x.from === "TWD").reduce((a, x) => a + fxaInt(x.lock), 0);
  return limit > 0 ? { limit, used, left: Math.max(0, limit - used) } : { limit: 0, used, left: FXA_NO_CAP, off: true }; // off：沒有上限，畫面不畫那一條
}
// 這一刻是第幾分鐘：今天最後一個價，和現在時間，取後面的（匯率還沒更新時，不讓單子撿到下單前就抓好的價）
function fxaMinute(D, legs, day, t) {
  const T = D && D.days && D.days[day];
  const last = Math.max(-1, ...legs.map(id => (T && T.ser && Array.isArray(T.ser[id]) ? T.ser[id].length - 1 : -1)));
  const now = Number.isFinite(+t) && +t > 0 && fxGameDay(t) === day ? fxIdx(t) : -1;
  return { last, now, idx: Math.max(last, now) };
}
const fxaSoonText = pct => casFill(CAS_FXA.quietSoon, { min: String(+NUM.casino.fx.staleMin || 0), pct: String(pct) });
// 現在能下單嗎：{ idx, px, quiet } 或 { why }。quiet（%，可以不給）：現在沒有新報價、但可以照最後匯率成交時的價差（fxaQuietNow），有給就不擋
function fxaMarket(house, legs, day, t, quiet) {
  if (!fxqDayOk(day) || !fxOpenDay(day)) return { why: CAS_FXA.halt };
  const D = house && house._fx, T = D && D.days && D.days[day];
  if (!T || !T.ser || legs.some(id => !Array.isArray(T.ser[id]) || !T.ser[id].length || (fxStaleLong(D, id) && !(quiet > 0)))) return { why: fxStaleText(day, CAS_FXA.stale, "換匯") }; // 超過 NUM.casino.fx.staleMin 分鐘沒有新報價才擋（12-07）；成交只用新價
  const m = fxaMinute(D, legs, day, t), maxLag = +NUM.casino.stockLev.maxLagMin || 0;
  if (maxLag > 0 && m.now - m.last > maxLag) return { why: fxStaleText(day, CAS_FXA.stale, "換匯") };
  const px = {}; for (const id of legs) px[id] = T.ser[id][T.ser[id].length - 1];
  return { idx: m.idx, px, quiet: quiet > 0 ? quiet : 0 };
}
// 一個 base 值多少 quote（照那幾個遊戲價算）
function fxaRate(px, base, quote) { const r = fxqTwd(px, fxaCross(base, quote)); return r[quote] > 0 ? r[base] / r[quote] : 0; }

// 換匯和掛單共用的檢查。回 { why } 或 { from, to, n（付出那邊：籌碼或最小單位）, mk }。quietOk：沒有新報價時也收（現在換才給；掛單不給）
function fxaCheck(w, house, A, day, t, quietOk) {
  const no = why => ({ why });
  if (!casFxaOn()) return no(CAS_FXA.off);
  const from = String(A.from || ""), to = String(A.to || "");
  if (!fxaIsCur(from) || !fxaIsCur(to)) return no(CAS_FXA.bad);
  if (from === to) return no(CAS_FXA.same);
  const mk = fxaMarket(house, fxqLegs(from, to), day, t, quietOk ? fxaQuietNow(house && house._fx, from, to) : 0);
  if (mk.why) return no(mk.why);
  if (from === "TWD" && casFxaBlocked(w, day)) return no(CAS_FXA.owe);
  const F = casFxaFix(w), have = from === "TWD" ? Math.max(0, Math.floor(w.chips)) : F.bal[from], cap = from === "TWD" ? fxaCap(w, house) : null;
  const capWhy = () => casFill(CAS_FXA.cap, { limit: casNum(cap.limit), left: casNum(cap.left) });
  const poor = () => (from === "TWD" ? casFill(CAS_FXA.poorTwd, { n: casNum(have) }) : casFill(CAS_FXA.poorFx, { cur: fxaName(from), n: fxaFmt(from, have) }));
  let n;
  if (A.amt === "max") {
    n = cap ? Math.min(have, cap.left) : have;
    if (n <= 0) return no(cap && have > 0 ? capWhy() : poor());
  } else {
    const v = fxaNum(A.amt);
    n = from === "TWD" ? Math.floor(v) : fxaMinor(from, v);
    if (!Number.isFinite(v) || !(n > 0)) return no(CAS_FXA.bad);
    if (n > have) return no(poor());
  }
  // 外幣「全部」換回籌碼不受最低金額限制：不然零頭永遠換不回來
  if (!(A.amt === "max" && to === "TWD") && (from === "TWD" ? n : casFxaTwd(house, from, n)) < fxaCfg().minTwd) return no(casFill(CAS_FXA.min, { n: casNum(fxaCfg().minTwd) }));
  if (cap && n > cap.left) return no(capWhy());
  return { from, to, n, mk };
}
// 做一張單並鎖錢（放進哪一張清單由呼叫的人決定）
function fxaTicket(w, k, from, to, n, day, idx, extra) {
  const F = casFxaFix(w);
  F.seq += 1;
  const e = Object.assign({}, extra, { k, no: F.seq, from, to, amt: n, day, idx });
  if (from === "TWD") { e.lock = n; w.chips -= n; } else { delete e.lock; F.bal[from] -= n; }
  return e;
}
// 把一張單拿掉、鎖的錢放回可用（成交前、取消、到期、沒成交）。e.lock 留著給呼叫的人看
function fxaRelease(w, e) {
  const F = casFxaFix(w);
  if (!F.q.includes(e) && !F.o.includes(e)) return false;
  F.q = F.q.filter(x => x !== e); F.o = F.o.filter(x => x !== e);
  if (e.from === "TWD") w.chips += fxaInt(e.lock); else F.bal[e.from] += fxaInt(e.amt);
  casFxaFix(w);
  return true;
}

// 換匯：{ from, to, amt }。amt 是付出那一邊（主要單位，美金可以有兩位小數），或 "max"。下一個價成交
export function casFxaSwap(w, house, args, day, t) {
  const c = fxaCheck(w, house, args || {}, day, t, true);
  if (c.why) return { ok: false, reason: c.why };
  const e = fxaTicket(w, "swap", c.from, c.to, c.n, day, c.mk.idx);
  casFxaFix(w).q.push(e); casFxaFix(w);
  const soon = c.mk.quiet ? 0 : fxaQuietSoon(house && house._fx, c.from, c.to);
  return { ok: true, no: e.no, lines: c.mk.quiet ? [casFill(CAS_FXA.queuedQuiet, { pct: String(c.mk.quiet) })] : [CAS_FXA.queued].concat(soon ? [fxaSoonText(soon)] : []) };
}
// 換匯掛單：{ from, to, amt, rate, days }。rate 照那一組的方向（一個 base 值多少 quote）；要比現在划算
export function casFxaOrder(w, house, args, day, t) {
  const A = args || {}, c = fxaCheck(w, house, A, day, t);
  if (c.why) return { ok: false, reason: c.why };
  const pair = CAS_FXA_PAIRS.find(p => p.includes(c.from) && p.includes(c.to)), rate = fxaNum(A.rate), days = Math.floor(+A.days);
  if (!(rate > 0) || !Number.isFinite(rate)) return { ok: false, reason: CAS_FXA.rateBad };
  if (!(days >= 1 && days <= fxaCfg().orderDays)) return { ok: false, reason: casFill(CAS_FXA.daysBad, { n: fxaCfg().orderDays }) };
  const now = fxaRate(c.mk.px, pair[0], pair[1]);
  if (c.to === pair[0] ? !(rate < now) : !(rate > now)) return { ok: false, reason: CAS_FXA.rateSide };
  const e = fxaTicket(w, "swap", c.from, c.to, c.n, day, c.mk.idx, { rate, pair: pair.join("-"), exp: fxqOpenAdd(day, days) });
  casFxaFix(w).o.push(e); casFxaFix(w);
  return { ok: true, no: e.no, lines: [casFill(CAS_FXA.orderOk, { exp: e.exp.slice(5).split("-").join("/") })] };
}
// 取消掛單：下一個價才生效（這一分鐘到下一個價之間碰到的照樣成交）。不收費
export function casFxaCancel(w, house, no, day, t) {
  if (!casFxaOn()) return { ok: false, reason: CAS_FXA.off };
  const o = casFxaFix(w).o.find(x => x.no === fxaInt(no));
  if (!o) return { ok: false, reason: CAS_FXA.none };
  if (!fxqDayOk(day) || !fxOpenDay(day)) return { ok: false, reason: CAS_FXA.halt };
  if (o.cx == null) { o.cx = fxaMinute(house && house._fx, fxqLegs(o.from, o.to), day, t).idx; o.cxDay = day; }
  return { ok: true, lines: [CAS_FXA.orderCancel] };
}
// 排一張別的系統的單：{ kind "buy"｜"lev"｜"sellBack", from, to, amt, name, … 其他欄位照存 }。
//  amt 是最小單位的整數：buy、lev（台幣 → 美金）是籌碼；sellBack（美金 → 台幣）是美分。不受外幣上限、最低金額限制；欠錢時 buy、lev 一樣擋
//  opts.sys：系統代排的單（限價、停損單碰到價，子帳戶賣股、股利換回籌碼）。day、t 是觸發那一刻，不看現在有沒有新價（休市也排得進去），之後第一個新價成交
//   （記 e.nq：沒有新報價時不照最後的匯率換，決定 0188）。玩家自己按的：沒有新報價也收，回傳多一個 note（要跟玩家講的那一句）
export function casFxaQueue(w, house, args, day, t, opts) {
  const A = Object.assign({}, args || {}), kind = String(A.kind || ""), amt = A.amt;
  if (!casFxaOn()) return { ok: false, reason: CAS_FXA.off };
  const buying = kind === "buy" || kind === "lev";
  if (!buying && kind !== "sellBack") return { ok: false, reason: CAS_FXA.bad };
  const from = buying ? "TWD" : "USD", to = buying ? "USD" : "TWD", n = Math.floor(+amt);
  if (A.from !== from || A.to !== to || !Number.isFinite(+amt) || !(n > 0)) return { ok: false, reason: CAS_FXA.bad };
  const sys = !!(opts && opts.sys);
  if (sys && !(fxqDayOk(day) && Number.isFinite(+t) && +t > 0)) return { ok: false, reason: CAS_FXA.stale };
  const mk = sys ? { idx: fxGameDay(+t) === day ? fxIdx(+t) : -1 } : fxaMarket(house, fxqLegs(from, to), day, t, fxaQuietNow(house && house._fx, from, to));
  if (mk.why) return { ok: false, reason: mk.why };
  if (buying && casFxaBlocked(w, day)) return { ok: false, reason: CAS_FXA.owe };
  const F = casFxaFix(w), have = buying ? Math.max(0, Math.floor(w.chips)) : F.bal.USD;
  if (n > have) return { ok: false, reason: buying ? casFill(CAS_FXA.poorTwd, { n: casNum(have) }) : casFill(CAS_FXA.poorFx, { cur: fxaName("USD"), n: fxaFmt("USD", have) }) };
  for (const k of ["kind", "k", "no", "from", "to", "amt", "lock", "day", "idx", "cx", "cxDay", "nq"]) delete A[k];
  if (sys) A.nq = 1;
  const e = fxaTicket(w, kind, from, to, n, day, mk.idx, A);
  casFxaFix(w).q.push(e); casFxaFix(w);
  const soon = sys || mk.quiet ? 0 : fxaQuietSoon(house && house._fx, from, to);
  const note = mk.quiet ? casFill(CAS_FXA.quietNote, { pct: String(mk.quiet) }) : soon ? fxaSoonText(soon) : null;
  return { ok: true, no: e.no, q: e, note, lines: [casFill(buying ? CAS_FXA.buyQueued : CAS_FXA.sellBackQueued, { name: e.name || fxaName("USD") })].concat(note ? [note] : []) };
}

// ---------- 換 ----------
// 外幣換成籌碼（成交、強制換回共用）：minor 要已經在可用餘額。回傳拿到的籌碼。spread（%）不給就用平常的價差
function fxaToTwd(w, house, id, minor, r, spread) {
  const F = casFxaFix(w), value = fxaMajor(id, minor) * r[id], sp = spread != null ? +spread : fxaSpread(id, "TWD");
  const gross = Math.floor(value + 1e-6), net = Math.floor(value * (1 - sp / 100) + 1e-6), fee = gross - net;
  const cost = fxaSpend(w, house, id, minor, "swapOut");
  casWorldOut(w, house, "fxaOut", gross, NUM.casino.world);
  w.chips -= fee; house.budget = (+house.budget || 0) + fee; // 價差進博物館資金
  F.gain += net - cost;
  return net;
}
// 一張已經放回可用的單照那一分鐘的價換掉。回傳拿到的量（籌碼或最小單位）。spread（%）不給就用平常的價差
function fxaConvert(w, house, e, px, spread) {
  const { from, to } = e, amt = fxaInt(from === "TWD" ? e.lock : e.amt), r = fxqTwd(px, fxaCross(from, to)), sp = spread != null ? +spread : fxaSpread(from, to), keep = 1 - sp / 100;
  if (to === "TWD") return fxaToTwd(w, house, from, amt, r, sp);
  if (from === "TWD") {
    const fee = Math.ceil(amt * sp / 100 - 1e-6), got = Math.floor((amt - fee) / r[to] * fxaScale(to) + 1e-6);
    w.chips -= fee; house.budget = (+house.budget || 0) + fee;
    casWorldIn(w, house, "fxaIn", amt - fee);
    return fxaGet(w, house, to, got, "swapIn", amt);
  }
  const got = Math.floor(fxaMajor(from, amt) * r[from] / r[to] * keep * fxaScale(to) + 1e-6);
  const cost = fxaSpend(w, house, from, amt, "swapOut");
  return fxaGet(w, house, to, got, "swapIn", cost);
}
function fxaHist(w, nx, from, paid, to, got) {
  const F = casFxaFix(w), m = nx.idx + 300, two = n => String(n).padStart(2, "0");
  const major = (id, v) => (id === "TWD" ? v : fxaMajor(id, v));
  F.hist = F.hist.concat([{ day: nx.day, time: two(Math.floor(m / 60) % 24) + ":" + two(m % 60), from, to, paid: major(from, paid), got: major(to, got) }]).slice(-20);
}
// 有下一個價了：成交（或照規則整張取消）。回傳事件；還不能處理回 null
function fxaFill(w, house, e, nx, day, t, isOrder) {
  const buying = e.k === "buy" || e.k === "lev", hook = e.k !== "swap" ? FXA_FILL[e.k] : null;
  const ev = ok => ({ k: isOrder ? "order" : e.k, no: e.no, ok });
  if (e.from === "TWD" && casFxaBlocked(w, nx.day)) { // 排了之後欠錢了（借款照成交那天看過期沒有，不照回來的那天）
    fxaRelease(w, e); fxaNote(casFxaFix(w), buying ? casFill(CAS_FXA.buyOwe, { name: e.name || fxaName(e.to) }) : CAS_FXA.fillOwe);
    return ev(false);
  }
  if (buying && !hook) return null;
  if (hook && hook.ready) {
    const why = hook.ready(w, house, e, nx, day, t);
    if (why === null) return null; // 要等別的資料（美股那一分鐘的價還沒抓到）
    if (why !== true) {
      fxaRelease(w, e); fxaNote(casFxaFix(w), casFill(buying ? CAS_FXA.buyDropped : CAS_FXA.sellDropped, { name: e.name || fxaName("USD") }));
      return Object.assign(ev(false), { why });
    }
  }
  const paid = fxaInt(e.from === "TWD" ? e.lock : e.amt), quiet = nx.quiet ? fxaQuietCfg(e.from, e.to) : null; // quiet：沒有新報價，照最後的匯率、收比較大的價差
  const tail = quiet ? [casFill(CAS_FXA.quietFill, { pct: String(quiet.spread) })] : [];
  fxaRelease(w, e);
  const got = fxaConvert(w, house, e, nx.px, quiet ? quiet.spread : undefined);
  if (quiet) { casCount(house, "fxaQuiet", e.from === "TWD" ? paid : got); casCount(house, "fxaQuietN"); } // 照最後匯率成交的量（籌碼）和筆數：之後調 quietSpread 的根據（數值平衡 12-08）
  fxaHist(w, nx, e.from, paid, e.to, got);
  if (hook && hook.fill) {
    if (!buying) e.got = got; // 實拿的籌碼
    const lines = (hook.fill(w, house, e, buying ? got : paid, nx, day, t) || []).concat(tail);
    for (const s of lines) fxaNote(casFxaFix(w), s);
    return Object.assign(ev(true), { lines });
  }
  fxaNote(casFxaFix(w), casFill(isOrder ? CAS_FXA.orderFill : CAS_FXA.swapDone, fxaWords(e.from, paid, e.to, got)));
  for (const s of tail) fxaNote(casFxaFix(w), s);
  return ev(true);
}
const fxaValid = e => fxqDayOk(e.day) && fxaIsCur(e.from) && fxaIsCur(e.to) && e.from !== e.to;
// 掛單碰到了沒：下單那一分鐘之後、到期日（和取消生效）以前，第一個碰到匯率的新價
function fxaHit(D, o, legs, day, end) {
  const to = String(o.pair).split("-"), base = to[0], quote = to[1];
  for (let d = o.day; d <= day && d <= o.exp && (!end || d <= end.day); d = fxqAdd(d, 1)) {
    const T = D.days && D.days[d];
    if (!T || !T.ser || legs.some(id => !Array.isArray(T.ser[id]))) continue;
    const n = Math.min(...legs.map(id => T.ser[id].length)), gap = new Set();
    for (const id of legs) for (const i of (T.gap && T.gap[id]) || []) gap.add(i);
    for (let i = d === o.day ? Math.max(0, o.idx + 1) : 0; i < n && !(end && d === end.day && i > end.idx); i++) {
      if (gap.has(i) || legs.some(id => !(T.ser[id][i] > 0))) continue;
      const px = {}; for (const id of legs) px[id] = T.ser[id][i];
      const rate = fxaRate(px, base, quote);
      if (o.to === base ? rate <= o.rate : rate >= o.rate) return { day: d, idx: i };
    }
  }
  return null;
}
// 下單那天（休市日往後找第一個開盤日）的每分鐘價已經清掉、另存的也沒接回來（fxa_keep.js）
function fxaGone(D, from) {
  const first = fxqOpenAdd(from, 1);
  return !D.days[first] && (D.liveFrom || Object.keys(D.days).filter(fxqDayOk).sort()[0]) > first;
}
// 每次碰到錢包（要先 casFxApply）：錢包是負的先換回來還；排隊的有下一個價就成交；掛單看碰到了沒、取消生效了沒、到期了沒。回傳事件 [{ k, no, ok }]
export function casFxaSweep(w, house, day, t) {
  if (!fxaIsBox(w && w.fxa)) return [];
  const out = [];
  casFxaFix(w);
  if (w.chips < 0 && casFxaLiquidate(w, house, -w.chips, day, t).got > 0) out.push({ k: "liq", ok: true });
  const D = house && house._fx;
  if (!D || !D.days) return out;
  for (const e of casFxaFix(w).q.slice()) {
    if (!casFxaFix(w).q.includes(e) || !fxaValid(e)) continue;
    if (fxaGone(D, e.day)) continue; // 資料不在：一直等。不退款、不改用現在的價（不讓玩家挑回來的日子）
    const legs = fxqLegs(e.from, e.to);
    const nx = fxqNextAll(D, legs, e.day, e.idx, day, !fxaCross(e.from, e.to), e.nq ? null : fxaQuietCfg(e.from, e.to));
    if (!nx) continue;
    const r = fxaFill(w, house, e, nx, day, t, false);
    if (r) out.push(r);
  }
  for (const o of casFxaFix(w).o.slice()) {
    if (!casFxaFix(w).o.includes(o) || !fxaValid(o) || fxaGone(D, o.day)) continue; // 資料不在：不能當成沒碰到、到期退款
    const legs = fxqLegs(o.from, o.to), end = o.cx != null ? fxqNextAll(D, legs, o.cxDay, o.cx, day, false) : null; // end：取消之後的下一個價，只看到這裡
    const hit = fxaHit(D, o, legs, day, end);
    if (hit) {
      const nx = fxqNextAll(D, legs, hit.day, hit.idx, day, !fxaCross(o.from, o.to));
      if (!nx) continue;
      const r = fxaFill(w, house, o, nx, day, t, true);
      if (r) out.push(r);
    } else if (end) { fxaRelease(w, o); out.push({ k: "cancel", no: o.no, ok: true }); } // 取消生效
    else if (o.cx == null && day > o.exp) { fxaRelease(w, o); fxaNote(casFxaFix(w), CAS_FXA.orderExp); out.push({ k: "expire", no: o.no, ok: true }); }
  }
  return out;
}

// 欠款到期、賣股還債要錢：外幣照即時中間價扣價差立刻換回籌碼，湊到 needChips 為止（休市、沒新價也照最後的價）。
//  順序：可用的外幣 → 排著、掛著而鎖住的外幣 → 排著、掛著要換外幣的籌碼（換匯只退需要的部分；買美股、開槓桿整張退）。
//  美股掛單鎖的美金、美金槓桿保證金不動。回傳 { got 多出來可用的籌碼, lines }
export function casFxaLiquidate(w, house, needChips, day, t) {
  const need = fxaInt(Math.ceil(+needChips || 0)), D = house && house._fx, lines = [];
  if (!(need > 0) || !fxaIsBox(w && w.fxa) || !D || !D.px) return { got: 0, lines };
  const r = fxqTwd(D.px, false);
  let got = 0;
  const say = s => { lines.push(s); fxaNote(casFxaFix(w), s); };
  const sell = (id, most) => { // 從可用的 id 換，最多 most
    const keep = 1 - fxaSpread(id, "TWD") / 100, net = n => Math.floor(fxaMajor(id, n) * r[id] * keep + 1e-6);
    if (!(r[id] > 0) || !(most > 0) || got >= need) return;
    let n = Math.min(most, Math.ceil((need - got) / (r[id] * keep) * fxaScale(id)));
    while (n < most && net(n) < need - got) n += 1;
    if (!(net(n) > 0)) return;
    const back = fxaToTwd(w, house, id, n, r);
    got += back; say(casFill(CAS_FXA.liquidated, { paid: fxaFmt(id, n), cur: fxaName(id), got: casNum(back) }));
  };
  for (const id of FXA_IDS) sell(id, casFxaFix(w).bal[id]);
  const locked = () => casFxaFix(w).q.concat(casFxaFix(w).o);
  for (const e of locked().filter(x => FXA_IDS.includes(x.from))) {
    if (got >= need || !(r[e.from] > 0)) continue;
    const F = casFxaFix(w), whole = fxaInt(e.amt), before = F.bal[e.from];
    e.amt = 0; F.bal[e.from] += whole; casFxaFix(w);
    sell(e.from, whole);
    const left = Math.max(0, casFxaFix(w).bal[e.from] - before); // 沒用到的放回單子上
    e.amt = left; casFxaFix(w).bal[e.from] -= left;
    if (!left) { F.q = F.q.filter(x => x !== e); F.o = F.o.filter(x => x !== e); }
    casFxaFix(w);
  }
  let back = 0;
  for (const e of locked().filter(x => x.from === "TWD")) {
    if (got >= need) break;
    const n = e.k === "swap" ? Math.min(fxaInt(e.lock), need - got) : fxaInt(e.lock);
    e.lock -= n; e.amt = e.lock; w.chips += n; got += n; back += n;
    if (!e.lock) { const F = casFxaFix(w); F.q = F.q.filter(x => x !== e); F.o = F.o.filter(x => x !== e); }
    casFxaFix(w);
  }
  if (back > 0) say(casFill(CAS_FXA.lockBack, { n: casNum(back) }));
  return { got, lines };
}
export function casFxaTakeNotes(w) { if (!fxaIsBox(w && w.fxa)) return []; const F = casFxaFix(w), n = F.notes; F.notes = []; return n; }

// 給畫面的（bankHall.fxa，欄位照規劃 11.3）。開關關著回 null
export function casFxaView(w, house, day, t) {
  if (!casFxaOn()) return null;
  const F = casFxaFix(w), R = casFxaRates(house), D = house && house._fx, open = fxqDayOk(day) && fxOpenDay(day);
  const major = (id, v) => (id === "TWD" ? v : fxaMajor(id, v));
  const curs = FXA_IDS.map(id => {
    const c = fxaDef(id), mine = F.bal[id] + F.hold[id], owned = fxaOwned(w, id), twd = casFxaTwd(house, id, mine);
    const cost = owned > 0 ? Math.floor(F.cost[id] * mine / owned) : 0; // 美金槓桿保證金那部分的成本不算在這裡
    return { id, name: c.name, unit: c.unit, sym: c.sym, dp: c.dp, bal: fxaMajor(id, F.bal[id]), locked: fxaMajor(id, F.hold[id]), rate: R[id], spread: fxaSpread(id, "TWD"), twd, cost, pnl: twd - cost, stale: !!R.stale[id] };
  });
  const pairs = CAS_FXA_PAIRS.map(([base, quote]) => {
    const rate = D && D.px && fxaCross(base, quote) ? fxaRate(D.px, base, quote) : R[quote] > 0 ? R[base] / R[quote] : 0;
    const quiet = fxaQuietNow(D, base, quote); // 沒有新報價、照最後的匯率換：這時候的價差（%）；不是就 0。這時候「現在換」可以、掛單不行
    return { id: base + "-" + quote, base, quote, rate, spread: fxaSpread(base, quote), open, quiet, stale: !D || fxqLegs(base, quote).some(id => !(D.px && D.px[id] > 0) || (fxStaleLong(D, id) && !quiet)) }; // 畫面的「不能換」跟伺服器同一個判斷（fxaMarket）
  });
  return {
    on: true, open, blocked: casFxaBlocked(w, day), cash: w.chips, curs, total: curs.reduce((a, x) => a + x.twd, 0), gain: F.gain,
    rates: { TWD: 1, USD: R.USD, JPY: R.JPY, EUR: R.EUR }, pairs, cap: fxaCap(w, house), minTwd: fxaCfg().minTwd, orderDays: fxaCfg().orderDays,
    queue: F.q.map(x => Object.assign({ no: x.no, kind: x.k, from: x.from, to: x.to, amt: major(x.from, x.amt) }, x.sid ? { sid: x.sid } : null, x.name ? { name: x.name } : null, x.n != null ? { n: x.n } : null)),
    orders: F.o.map(x => ({ no: x.no, from: x.from, to: x.to, amt: major(x.from, x.amt), pair: x.pair, rate: x.rate, exp: x.exp, cancelling: x.cx != null })),
    hist: F.hist.slice().reverse(), notes: F.notes.slice(),
  };
}
