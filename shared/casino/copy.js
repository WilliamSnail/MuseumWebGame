// 跟單（決定 0169、docs/規劃/經濟/跟單規劃.md，翊文 12-01：「像 eToro 那樣玩家跟玩家跟單」）
//  錢包 w.cp ＝ { lead: 帶單帳戶 | null, f: { 帶單者 uid: 跟單帳戶 }, earn 累計收到的抽成 }
//  帶單帳戶、跟單帳戶都是「小錢包」：有自己的 chips、stk（館外股，含零碎）、lev（槓桿、放空）、tl（成交紀錄），
//  所以買賣、零碎股、槓桿都直接用 stock.js、stock_lev.js 的同一套規則，不另外寫一份。
//  帶單帳戶 ＝ { chips, stk, lev, tl, on, put 淨撥進, since, hist: [[日子, 市值, 淨撥進]], ver 每買賣一次加一 }
//  跟單帳戶 ＝ { chips, stk, lev, tl, nick 帶單者暱稱, put 淨撥進, hwm 最高水位, stop 停損 %, since, wk 上次結抽成那週的週一, map { 帶單者單號: 我的單號（0 ＝ 跳過）}, end 正在結束, paid 累計付的抽成 }
//  帶單者公開的快照（伺服器寫進 copyLeads/{uid}）：casCopySnap。跟單照快照的比例調整：casCopySync。
//  錢：跟單帳戶的買賣跟一般館外股一樣跟外面世界那池買賣；抽成是跟單者 → 帶單者的搬（casCopySettle，兩個錢包同一個交易）。
import { NUM } from "../core/config.js";
import { casFill, casNum } from "./core.js";
import { CAS_COPY } from "./copy_text.js";
import { ST_FRAC, STOCK_IDS, casStockBuyAmt, casStockFix, casStockHouseFix, casStockIdHalt, casStockPegSync, casStockSellAmt, stUnits, stUnitsValue } from "./stock.js";
import { casLevClose, casLevEquity, casLevFix, casLevOpen, casLevPayOwed, casLevSweep } from "./stock_lev.js";

const cyC = () => NUM.casino.copy;
const cyBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const cyN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const cyDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const cyUtc = s => { const [y, m, d] = String(s).split("-").map(Number); return Date.UTC(y, m - 1, d); };
const cyDiff = (a, b) => Math.round((cyUtc(b) - cyUtc(a)) / 86400000);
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
    L.on = !!L.on; L.ver = cyN(L.ver);
    L.hist = (Array.isArray(L.hist) ? L.hist : []).filter(e => Array.isArray(e) && cyDay(e[0])).map(e => [e[0], cyN(e[1]), cyN(e[2])]).slice(-(cyC().histDays + 1));
  } else C.lead = null;
  if (!cyBox(C.f)) C.f = {};
  for (const k of Object.keys(C.f)) {
    if (!cyBox(C.f[k])) { delete C.f[k]; continue; }
    const F = cySubFix(C.f[k]);
    F.nick = String(F.nick || "").slice(0, 24);
    F.hwm = cyN(F.hwm); F.stop = Math.min(90, cyN(F.stop)); F.paid = cyN(F.paid);
    F.wk = cyDay(F.wk) ? F.wk : null; F.end = !!F.end;
    if (!cyBox(F.map)) F.map = {};
    for (const n of Object.keys(F.map)) F.map[n] = cyN(F.map[n]);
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
  for (const s of casCopySubs(w)) { casLevSweep(s, house, day, t); casLevPayOwed(s, house, day); casStockPegSync(s, house); }
}

// ---------- 市值 ----------
const cyPx = (house, id) => casStockHouseFix(house).px[id] || 0;
const cySpot = (s, house) => STOCK_IDS.reduce((a, id) => a + stUnitsValue(cyPx(house, id), stUnits(s.stk, id)), 0);
const cyLev = s => s.lev.pos.reduce((a, p) => a + Math.max(0, casLevEquity(p, p.px)), 0);
// 小錢包現在值多少：現金 ＋ 館外股市值 ＋ 槓桿部位（保證金加帳面損益，賠超過保證金算 0）
export function casCopyEquity(s, house) {
  if (!cyBox(s)) return 0;
  casStockFix(s); casLevFix(s);
  return cyN(s.chips) + cySpot(s, house) + cyLev(s);
}
// 帳本要的：小錢包裡還算玩家的錢（現金 ＋ 鎖住的保證金），持股市值不是錢（跟錢包一樣）
export const casCopyHeld = w => casCopySubs(w).reduce((a, s) => a + cyN(s.chips) + cyN(s.lev && s.lev.hold) + cyN(s.stk && s.stk.hold), 0);
// 淨值要的：小錢包全部的市值
export const casCopyWorth = (w, house) => casCopySubs(w).reduce((a, s) => a + casCopyEquity(s, house), 0);

// ---------- 帶單 ----------
const cyAge = (w, day) => (cyBox(w.bond) && cyDay(w.bond.born) && cyDay(day) ? cyDiff(w.bond.born, day) : 0);
const cyYoung = (w, day) => (cyAge(w, day) < cyC().ageDays ? { ok: false, reason: casFill(CAS_COPY.young, { n: cyC().ageDays }) } : null);
function cyLead(w, day) {
  const C = casCopyFix(w);
  if (!C.lead) C.lead = cySubFix({ since: day, on: false, ver: 0, hist: [] });
  C.lead.on = !!C.lead.on; C.lead.ver = cyN(C.lead.ver); if (!Array.isArray(C.lead.hist)) C.lead.hist = [];
  return C.lead;
}
export function casCopyLeadPut(w, amt, day) {
  if (!cyC().on) return { ok: false, reason: CAS_COPY.off };
  const y = cyYoung(w, day); if (y) return y;
  const n = cyN(amt);
  if (!(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  const L = cyLead(w, day);
  w.chips -= n; L.chips += n; L.put += n;
  return { ok: true, lines: [casFill(CAS_COPY.leadPut, { n: casNum(n) })] };
}
export function casCopyLeadTake(w, amt, day) {
  const L = casCopyFix(w).lead, n = cyN(amt);
  if (!L || !(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > L.chips) return { ok: false, reason: casFill(CAS_COPY.leadTakeMax, { n: casNum(L.chips) }) };
  L.chips -= n; w.chips += n; L.put = Math.max(0, L.put - n);
  if (L.chips + cyN(L.lev.hold) <= 0 && !STOCK_IDS.some(id => stUnits(L.stk, id) > 0)) L.on = false; // 全部拿光了：也不再帶單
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
// 帶單帳戶記一天的市值（換日第一次碰到、每次買賣後都更新今天那格）：近 30 天報酬、最大回檔用
export function casCopyLeadMark(w, house, day) {
  const L = cyBox(w.cp) ? w.cp.lead : null;
  if (!L || !cyDay(day)) return;
  const eq = casCopyEquity(L, house), h = L.hist, last = h[h.length - 1];
  if (last && last[0] === day) { last[1] = eq; last[2] = L.put; } else h.push([day, eq, L.put]);
  L.hist = h.slice(-(cyC().histDays + 1));
}
// 報酬（扣掉撥進撥出）：照每天的「市值 ÷ 淨撥進」連起來算
function cyStats(L, house) {
  const eq = casCopyEquity(L, house), h = L.hist.length ? L.hist : [], r = e => (e[2] > 0 ? e[1] / e[2] : 1);
  const now = L.put > 0 ? eq / L.put : 1, first = h.length ? r(h[0]) : now;
  let peak = 0, dd = 0;
  for (const e of h.concat([[null, eq, L.put]])) { const v = r(e); peak = Math.max(peak, v); if (peak > 0) dd = Math.max(dd, 1 - v / peak); }
  return { eq, ret: first > 0 ? Math.round((now / first - 1) * 10000) / 10000 : 0, all: Math.round((now - 1) * 10000) / 10000, dd: Math.round(dd * 10000) / 10000 };
}
// 公開的快照（copyLeads/{uid}）：比例、統計、最近 20 筆買賣。不寫現金多少以外的私事（錢包、賭場都不在裡面）
export function casCopySnap(w, house, nick, day) {
  const L = cyBox(w.cp) ? w.cp.lead : null;
  if (!L) return null;
  casStockFix(L); casLevFix(L);
  const st = cyStats(L, house), eq = st.eq, spot = {}, lev = [];
  for (const id of STOCK_IDS) { const v = stUnitsValue(cyPx(house, id), stUnits(L.stk, id)); if (v > 0 && eq > 0) spot[id] = Math.round(v / eq * 1e6) / 1e6; }
  for (const p of L.lev.pos) if (eq > 0 && (p.mk === "tw" || p.mk === "us")) lev.push({ no: p.no, id: p.id, side: p.side, lev: p.lev, f: Math.round(p.margin / eq * 1e6) / 1e6 });
  return { on: !!L.on, nick: String(nick || "").slice(0, 24), ver: L.ver, day: day || null, eq, ret30: st.ret, retAll: st.all, dd: st.dd, cash: eq > 0 ? Math.round(L.chips / eq * 1000) / 1000 : 1, spot, lev, tl: L.tl.slice(-20) };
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
  const n = cyN(A.amt), stop = A.stop == null ? K.stopPct : Math.min(90, cyN(A.stop));
  if (n < K.followMin) return { ok: false, reason: casFill(CAS_COPY.followMin, { n: casNum(K.followMin) }) };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  w.chips -= n;
  C.f[uid] = cySubFix({ chips: n, nick: snap.nick, put: n, hwm: n, stop, since: day, wk: casCopyWeek(day), map: {}, end: false, paid: 0 });
  return { ok: true, lines: [casFill(CAS_COPY.followOk, { nick: snap.nick, n: casNum(n), stop: stop ? stop + "%" : "不設" })] };
}
export function casCopyAdd(w, uid, amt) {
  const F = casCopyFix(w).f[uid], n = cyN(amt);
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  if (F.end) return { ok: false, reason: CAS_COPY.ending };
  if (!(n > 0)) return { ok: false, reason: CAS_COPY.bad };
  if (n > w.chips) return { ok: false, reason: casFill(CAS_COPY.poor, { n: casNum(Math.max(0, w.chips)) }) };
  w.chips -= n; F.chips += n; F.put += n; F.hwm += n;
  return { ok: true, lines: [casFill(CAS_COPY.addOk, { nick: F.nick, n: casNum(n) })] };
}
export function casCopyStop(w, uid) {
  const F = casCopyFix(w).f[uid];
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  F.end = true;
  return { ok: true, lines: [casFill(CAS_COPY.stopOk, { nick: F.nick })] };
}
const cyEmpty = s => s.lev.pos.length === 0 && !STOCK_IDS.some(id => stUnits(s.stk, id) > 0);
// 跟單帳戶照帶單快照調整。回傳 { lines, done（結束了、而且賣光了）, did（有沒有成交）}
//  1. 該停的（帶單者關了、自己按了停、碰到停損）：全部平倉、全賣，等賣光；休市的那幾支等開盤。
//  2. 槓桿：帶單者平了的那筆，我也平；帶單者新開的，我照「保證金占市值的比例」開同樣的倍數、方向。我被強平了不補開。
//  3. 現股：每支照「市值占比」調到一樣，先賣後買；差不到 1% 或不到 100 籌碼不動。休市的那幾支不動。
export function casCopySync(F, snap, house, day, t, src) {
  const K = cyC(), lines = [];
  let did = false;
  casStockFix(F); casLevFix(F);
  const halt = id => !!casStockIdHalt(house, id, day, t);
  const eq0 = casCopyEquity(F, house);
  if (!F.end && F.stop > 0 && F.put > 0 && eq0 * 100 <= F.put * (100 - F.stop)) { F.end = true; lines.push(casFill(CAS_COPY.stopHit, { nick: F.nick })); }
  if (!snap || !snap.on) F.end = true;
  if (F.end) {
    for (const p of F.lev.pos.slice()) { const r = casLevClose(F, house, p.no, day, t, src); if (r.ok) did = true; }
    for (const id of STOCK_IDS) if (stUnits(F.stk, id) > 0 && !halt(id)) { const r = casStockSellAmt(F, house, id, "max", day, t); if (r.ok) did = true; }
    return { lines, done: cyEmpty(F), did };
  }
  // 槓桿
  const live = new Set(snap.lev.map(x => x.no));
  for (const k of Object.keys(F.map)) {
    if (live.has(+k)) continue;
    const mine = F.map[k], p = F.lev.pos.find(x => x.no === mine);
    if (!p) { delete F.map[k]; continue; }
    if (halt(p.id)) continue;
    const r = casLevClose(F, house, mine, day, t, src);
    if (r.ok) { did = true; delete F.map[k]; }
  }
  const eq = casCopyEquity(F, house);
  for (const x of snap.lev) {
    if (F.map[x.no] != null || halt(x.id)) continue;
    const m = Math.floor(x.f * eq);
    if (m < K.minTrade) { F.map[x.no] = 0; continue; }
    const r = casLevOpen(F, house, { id: x.id, side: x.side, lev: x.lev, margin: m }, day, t, src);
    if (r.ok) { F.map[x.no] = r.pos.no; did = true; } else F.map[x.no] = 0; // 開不了（錢不夠、超過上限…）就跳過這筆，不一直重試
  }
  // 現股
  const eq2 = casCopyEquity(F, house), gap = Math.max(K.minTrade, Math.floor(eq2 * K.driftPct / 100)), buys = [];
  for (const id of STOCK_IDS) {
    if (halt(id)) continue;
    const u = stUnits(F.stk, id), cur = stUnitsValue(cyPx(house, id), u), want = Math.floor((snap.spot[id] || 0) * eq2), diff = want - cur;
    if (want <= 0 && u > 0) { const r = casStockSellAmt(F, house, id, "max", day, t); if (r.ok) did = true; continue; }
    if (Math.abs(diff) < gap) continue;
    if (diff < 0) { const r = casStockSellAmt(F, house, id, -diff, day, t); if (r.ok) did = true; } else buys.push([id, diff]);
  }
  for (const [id, diff] of buys) {
    const amt = Math.min(diff, F.chips);
    if (amt < K.minTrade) continue;
    const r = casStockBuyAmt(F, house, id, amt, day, t);
    if (r.ok) did = true;
  }
  return { lines, done: false, did };
}
// 該不該結抽成：這週還沒結（週一換日之後），或已經結束、賣光了
export const casCopySettleDue = (F, day) => !!F && ((F.end && cyEmpty(F)) || (cyDay(day) && F.wk !== casCopyWeek(day)));
// 結抽成（兩個錢包同一個交易）：fw 跟單者、lw 帶單者（可以是 null：帶單者的錢包不見了就不抽）。
//  抽成 ＝ (市值 − 最高水位) × feePct%，捨去；先從跟單帳戶的現金付，不夠的從跟單者自己的錢包付（同一個人），再不夠就付到 0 為止。
//  付完最高水位改成「扣掉抽成後的市值」。賠的時候不抽、最高水位不動。結束而且賣光了：剩下的現金回到跟單者的錢包。
export function casCopySettle(fw, uid, lw, house, day, nick) {
  const C = casCopyFix(fw), F = C.f[uid];
  if (!F) return { ok: false, reason: CAS_COPY.notFollow };
  const eq = casCopyEquity(F, house), gain = Math.max(0, eq - F.hwm), fee = lw ? Math.floor(gain * cyC().feePct / 100) : 0, lines = [], got = [];
  let paid = 0;
  if (fee > 0) {
    const a = Math.min(fee, F.chips); F.chips -= a; paid += a;
    const b = Math.min(fee - paid, Math.max(0, fw.chips)); fw.chips -= b; paid += b;
    if (paid > 0) {
      lw.chips += paid; casCopyFix(lw).earn += paid; F.paid += paid;
      lines.push(casFill(CAS_COPY.feePaid, { nick: F.nick, gain: casNum(gain), fee: casNum(paid) }));
      got.push(casFill(CAS_COPY.feeGot, { nick: String(nick || "館友"), fee: casNum(paid) }));
    }
  }
  if (gain > 0) F.hwm = Math.max(F.hwm, eq - fee);
  F.wk = casCopyWeek(day);
  let back = 0;
  if (F.end && cyEmpty(F)) { back = F.chips; fw.chips += back; delete C.f[uid]; lines.push(casFill(CAS_COPY.done, { nick: F.nick, n: casNum(back) })); }
  return { ok: true, fee: paid, back, lines, got };
}
// 快照有沒有變（跟單排程用）：帶單者買賣（ver）、部位開平（強平也算）、打開關掉
export const casCopySig = snap => (snap ? [snap.on ? 1 : 0, snap.ver, (snap.lev || []).map(x => x.no).join(".")].join(":") : "");
// 給畫面的：我的帶單帳戶、我跟的單
export function casCopyView(w, house) {
  const C = casCopyFix(w), out = { earn: C.earn, lead: null, follows: [], cfg: { feePct: cyC().feePct, maxFollow: cyC().maxFollow, leadMin: cyC().leadMin, followMin: cyC().followMin, stopPct: cyC().stopPct, minTrade: cyC().minTrade } };
  const hold = s => STOCK_IDS.filter(id => stUnits(s.stk, id) > 0).map(id => ({ id, n: stUnits(s.stk, id) / ST_FRAC, value: stUnitsValue(cyPx(house, id), stUnits(s.stk, id)) }));
  const levs = s => s.lev.pos.map(p => ({ no: p.no, id: p.id, side: p.side, lev: p.lev, margin: p.margin, eq: Math.max(0, casLevEquity(p, p.px)) }));
  if (C.lead) { const st = cyStats(C.lead, house); out.lead = { on: C.lead.on, chips: C.lead.chips, put: C.lead.put, eq: st.eq, ret30: st.ret, retAll: st.all, dd: st.dd, hold: hold(C.lead), lev: levs(C.lead), tl: C.lead.tl.slice(-20) }; }
  for (const uid of Object.keys(C.f)) { const F = C.f[uid], eq = casCopyEquity(F, house); out.follows.push({ uid, nick: F.nick, eq, chips: F.chips, put: F.put, hwm: F.hwm, paid: F.paid, stop: F.stop, end: F.end, ret: F.put > 0 ? Math.round((eq / F.put - 1) * 10000) / 10000 : 0, hold: hold(F), lev: levs(F) }); }
  return out;
}
