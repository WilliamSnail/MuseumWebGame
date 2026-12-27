// ================================================================
//  館方基金（12-10 翊文：「基金頁面改成這樣，並加入這些基金」；選「照館內股票的籃子算」「照參考圖」）
//  四檔基金（NUM.casino.mf.funds），每檔是同壹個市場的幾支館外股。不是真的買股票，是照價算的籃子：
//    淨值 ＝ 100 × 平均（現價 ÷ 起始價）。等權重、買進持有；美股用美金價的漲跌，不算匯率（台幣避險）。
//    起始價記在 house.mf.base；價位換比例（house.stk.peg）時起始價跟著換，淨值不跳。
//  錢怎麼動（docs/規則/經濟系統的坑.md 第壹節）：跟買賣館外股壹樣，對手是海外。
//    申購：手續費 inPct% 進博物館資金（mfFee）；剩下的錢包 → 海外（mfIn）。
//    贖回：單位換成錢記在 w.mf.due（還不是錢，跟槓桿的欠條壹樣），下壹個遊戲日海外 → 錢包（mfOut）。
//  時間差（第三節）：持股的市場開著、而且每支都沒有暫停才成交，用當下的價（跟自己買股票同壹個價）。
//    收盤時下的單排著（錢不先扣），錢包下次被碰到、市場開著時成交；有單在排的錢包登記在 levHolds，排程每 syncMin 分鐘碰壹次。
//  存哪：house.mf ＝ { peg 換比例處理到第幾次, base: { 基金: { 股票: 起始價 } } }
//        w.mf ＝ { h: { 基金: { u 單位, put 投入（含手續費）, since } }, q: [{ no, f, k: "sub"|"red", amt, u, t }], seq, due: [{ amt, d 成交的遊戲日 }] }
// ================================================================
import { NUM } from "../core/config.js";
import { casDaysBetween, casFill, casNum } from "../casino/core.js";
import { casCount, casPoolGain, casWorldIn, casWorldOut } from "../casino/book.js";
import { casStockFix, casStockHeld, casStockHouseFix, casStockIdHalt, STOCK_IDS } from "../stock/out.js";
import { CAS_MF } from "./house_fund_text.js";

const mfK = () => NUM.casino.mf;
const mfBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const mfN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const mfR6 = x => Math.round(x * 1e6) / 1e6;
const mfDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const mfDef = id => (mfK().funds || []).find(f => f.id === id) || null;
const mfName = id => (CAS_MF.funds[id] ? CAS_MF.funds[id].name : id);
const mfTell = (w, line) => { const S = casStockFix(w); S.notes = S.notes.concat([line]).slice(-8); };

// ---------- 莊家那邊：起始價 ----------
export function casMfHouseFix(house) {
  const H = casStockHouseFix(house);
  if (!mfBox(house.mf)) house.mf = { peg: mfN(H.peg && H.peg.seq), base: {} };
  const M = house.mf;
  M.peg = mfN(M.peg);
  if (!mfBox(M.base)) M.base = {};
  for (const e of (H.peg && H.peg.ev ? H.peg.ev : []).filter(x => x.seq > M.peg).sort((a, b) => a.seq - b.seq)) { // 價位換比例：起始價照同壹個比例換
    for (const f of Object.keys(M.base)) if (M.base[f][e.id] > 0 && e.from > 0) M.base[f][e.id] = M.base[f][e.id] * e.to / e.from;
    M.peg = e.seq;
  }
  M.peg = Math.max(M.peg, mfN(H.peg && H.peg.seq));
  // 配股、分割（house.stk.div.ev，2～50 倍那種）：起始價也照比例除，淨值不掉。done 記做過的；since 以前的不回頭調
  const splits = ((H.div && H.div.ev) || []).filter(e => e.kind === "split" && +e.r > 1);
  if (!M.since) M.since = H.day || null;
  if (!mfBox(M.done)) M.done = {};
  for (const e of splits) {
    if (M.done[e.key] || !H.day || e.ex > H.day) continue;
    M.done[e.key] = 1;
    if (e.ex >= M.since) for (const f of Object.keys(M.base)) if (M.base[f][e.id] > 0) M.base[f][e.id] /= e.r;
  }
  { const keys = new Set(splits.map(e => e.key)); for (const k of Object.keys(M.done)) if (!keys.has(k)) delete M.done[k]; }
  for (const f of mfK().funds || []) {
    if (!mfBox(M.base[f.id])) M.base[f.id] = {};
    const B = M.base[f.id];
    for (const id of f.ids) if (!(B[id] > 0) && STOCK_IDS.includes(id) && H.px[id] > 0) B[id] = H.px[id];
    for (const id of Object.keys(B)) if (!f.ids.includes(id)) delete B[id];
  }
  return M;
}
// 每單位淨值（100 起跳）。prev：用昨天收盤價算
export function casMfNav(house, fid, prev) {
  const f = mfDef(fid), M = casMfHouseFix(house), H = house.stk;
  if (!f) return 0;
  let s = 0, n = 0;
  for (const id of f.ids) { const b = M.base[fid][id], p = prev ? H.prev[id] : H.px[id]; if (b > 0 && p > 0) { s += p / b; n++; } }
  return n ? Math.round(100 * s / n * 1e4) / 1e4 : 0;
}
// 近 7 日漲跌：days ＝ stocksDaily 的 { 日子: { 股票: [開, 高, 低, 收] } }（走勢圖那份），f ＝ casMfView 的壹檔。
//  拿 7 個日曆天前（含）最後壹個每支都有收盤價的日子算當時的淨值。資料不夠回 null。
//  變動超過一半也回 null：那是價位換過比例，歷史的收盤沒有回頭調
export function casMfWeek(f, days, today) {
  const ago = new Date(Date.parse(today + "T00:00:00Z") - 7 * 86400000).toISOString().slice(0, 10), ids = (f && f.ids) || [], base = (f && f.base) || {};
  const ok = d => ids.every(id => base[id] > 0 && days[d][id] && days[d][id][3] > 0);
  const d = Object.keys(days || {}).filter(x => x <= ago).sort().reverse().find(ok);
  if (!d || !ids.length || !(f.nav > 0)) return null;
  const then = 100 * ids.reduce((s, id) => s + days[d][id][3] / base[id], 0) / ids.length, c = Math.round((f.nav / then - 1) * 1e4) / 1e4;
  return Math.abs(c) <= 0.5 ? c : null;
}
// 能不能成交：市場開著、每支都沒有暫停
export function casMfOpen(house, fid, day, t) {
  const f = mfDef(fid);
  return !!f && f.ids.every(id => !casStockIdHalt(house, id, day, t == null ? 0 : t));
}

const mfHeld = (house, f) => f.ids.some(id => casStockHeld(house, id));

// ---------- 錢包 ----------
export function casMfFix(w) {
  if (!mfBox(w.mf)) w.mf = { h: {}, q: [], seq: 0, due: [] };
  const M = w.mf;
  if (!mfBox(M.h)) M.h = {};
  for (const f of Object.keys(M.h)) {
    const x = M.h[f];
    if (!mfDef(f) || !mfBox(x)) { delete M.h[f]; continue; }
    x.u = +x.u > 1e-9 ? mfR6(+x.u) : 0; x.put = mfN(x.put); x.since = mfDay(x.since) ? x.since : null;
    if (!(x.u > 0)) delete M.h[f];
  }
  M.q = (Array.isArray(M.q) ? M.q : []).filter(o => mfBox(o) && mfDef(o.f) && (o.k === "sub" || o.k === "red") && mfN(o.no) > 0)
    .map(o => ({ no: mfN(o.no), f: o.f, k: o.k, amt: o.k === "sub" ? mfN(o.amt) : 0, u: o.k === "red" && +o.u > 0 ? mfR6(+o.u) : 0, t: mfN(o.t) }))
    .filter(o => (o.k === "sub" ? o.amt > 0 : o.u > 0));
  M.seq = mfN(M.seq);
  M.due = (Array.isArray(M.due) ? M.due : []).filter(x => mfBox(x) && mfN(x.amt) > 0 && mfDay(x.d)).map(x => ({ amt: mfN(x.amt), d: x.d }));
  return M;
}
// 有單在排、或有錢還沒入帳：排程要幫他碰
export const casMfWaiting = w => !!(mfBox(w && w.mf) && ((Array.isArray(w.mf.q) && w.mf.q.length) || (Array.isArray(w.mf.due) && w.mf.due.length)));
const mfLocked = (M, fid) => M.q.filter(o => o.f === fid && o.k === "red").reduce((a, o) => a + o.u, 0);

// 成交壹張單（市場要開著）。回傳 true ＝ 這張單處理完了（成交或取消）
function mfFill(w, house, o, day, t) {
  const K = mfK(), M = w.mf, nav = casMfNav(house, o.f), name = mfName(o.f);
  if (!(nav > 0)) return false;
  if (o.k === "sub") {
    if (o.amt > w.chips) { mfTell(w, casFill(CAS_MF.subDrop, { name, n: casNum(o.amt) })); return true; }
    const fee = Math.ceil(o.amt * K.inPct / 100 - 1e-9), net = o.amt - fee, units = mfR6(net / nav);
    if (fee > 0) { w.chips -= fee; casPoolGain(house, "budget", "mfFee", fee); casCount(house, "mfFee", fee); }
    casWorldIn(w, house, "mfIn", net);
    const h = M.h[o.f] || (M.h[o.f] = { u: 0, put: 0, since: day });
    h.u = mfR6(h.u + units); h.put += o.amt;
    mfTell(w, casFill(CAS_MF.subDone, { name, n: casNum(o.amt), nav: nav.toFixed(2), fee: casNum(fee), units: String(units) }));
    return true;
  }
  const h = M.h[o.f], u = h ? Math.min(o.u, h.u) : 0;
  if (!(u > 0)) return true;
  const pay = Math.floor(u * nav * (1 - K.outPct / 100));
  h.put = Math.floor(h.put * (1 - u / h.u)); h.u = mfR6(h.u - u);
  if (!(h.u > 1e-9)) delete M.h[o.f];
  if (pay > 0) M.due.push({ amt: pay, d: day });
  mfTell(w, casFill(CAS_MF.redDone, { name, units: String(u), nav: nav.toFixed(2), n: casNum(pay) }));
  return true;
}
// 錢包被碰到時：入帳到期的贖回、排著的單照順序成交（市場開著的才成交）
export function casMfTouch(w, house, day, t) {
  if (!mfBox(w.mf)) return;
  const M = casMfFix(w), K = mfK();
  const keep = [];
  for (const x of M.due) {
    if (x.d < day && casDaysBetween(x.d, day) >= K.payDays) { const n = casWorldOut(w, house, "mfOut", x.amt, NUM.casino.world); mfTell(w, casFill(CAS_MF.paid, { n: casNum(n) })); }
    else keep.push(x);
  }
  M.due = keep;
  if (M.q.length) {
    casMfHouseFix(house);
    M.q = M.q.slice().sort((a, b) => a.t - b.t || a.no - b.no).filter(o => !(casMfOpen(house, o.f, day, t) && mfFill(w, house, o, day, t)));
  }
  if (!Object.keys(M.h).length && !M.q.length && !M.due.length) delete w.mf;
}

// ---------- 玩家的動作 ----------
export function casMfSub(w, house, fid, amt, day, t) {
  const K = mfK(), f = mfDef(fid), a = mfN(amt);
  if (!K.on) return { ok: false, reason: CAS_MF.off };
  if (!f) return { ok: false, reason: CAS_MF.bad };
  if (a < K.minAmt) return { ok: false, reason: casFill(CAS_MF.minSub, { n: casNum(K.minAmt) }) };
  if (a > w.chips) return { ok: false, reason: casFill(CAS_MF.poor, { n: casNum(Math.max(0, w.chips)) }) };
  const M = casMfFix(w), nav = casMfNav(house, fid), h = M.h[fid];
  const queued = M.q.filter(o => o.f === fid && o.k === "sub").reduce((s, o) => s + o.amt, 0);
  if ((h ? h.u * nav : 0) + queued + a > K.cap) return { ok: false, reason: casFill(CAS_MF.capFull, { n: casNum(K.cap) }) };
  M.seq += 1;
  const o = { no: M.seq, f: fid, k: "sub", amt: a, u: 0, t: mfN(t) };
  M.q.push(o);
  const name = mfName(fid);
  if (casMfOpen(house, fid, day, t)) { casMfTouch(w, house, day, t); return { ok: true, lines: [casFill(CAS_MF.subOk, { name, n: casNum(a) })] }; }
  return { ok: true, wait: true, lines: [casFill(mfHeld(house, f) ? CAS_MF.subHeld : CAS_MF.subWait, { name, n: casNum(a), mk: CAS_MF.mk[f.mk] })] };
}
// 贖回 amt 籌碼（照現在的淨值換成單位）或 all 全部
export function casMfRed(w, house, fid, A, day, t) {
  const K = mfK(), f = mfDef(fid), M = casMfFix(w), h = M.h[fid];
  if (!f) return { ok: false, reason: CAS_MF.bad };
  const free = h ? mfR6(h.u - mfLocked(M, fid)) : 0, nav = casMfNav(house, fid);
  if (!(free > 0) || !(nav > 0)) return { ok: false, reason: CAS_MF.redNone };
  const all = !!(A && A.all), amt = mfN(A && A.amt);
  if (!all && amt < K.minAmt) return { ok: false, reason: casFill(CAS_MF.redSmall, { n: casNum(K.minAmt) }) };
  const u = all ? free : Math.min(free, mfR6(amt / nav));
  M.seq += 1;
  M.q.push({ no: M.seq, f: fid, k: "red", amt: 0, u, t: mfN(t) });
  const name = mfName(fid);
  if (casMfOpen(house, fid, day, t)) {
    const pay = Math.floor(u * nav * (1 - K.outPct / 100));
    casMfTouch(w, house, day, t);
    return { ok: true, lines: [casFill(CAS_MF.redOk, { name, units: String(u), n: casNum(pay) })] };
  }
  return { ok: true, wait: true, lines: [casFill(mfHeld(house, f) ? CAS_MF.redHeld : CAS_MF.redWait, { name, units: String(u), mk: CAS_MF.mk[f.mk] })] };
}
export function casMfCancel(w, no) {
  const M = casMfFix(w), i = M.q.findIndex(o => o.no === mfN(no));
  if (i < 0) return { ok: false, reason: CAS_MF.cancelNone };
  M.q.splice(i, 1); // 申購的錢本來就還沒扣，贖回的單位本來就還在
  return { ok: true, lines: [CAS_MF.cancelOk] };
}

// 淨值要的（決定 0214）：持有的單位照現在的淨值，加上贖回了還沒入帳的錢。排著的申購還沒扣錢，不算
export function casMfWorth(w, house) {
  const M = mfBox(w && w.mf) ? w.mf : null;
  if (!M || !house) return 0;
  const held = Object.entries(mfBox(M.h) ? M.h : {}).reduce((a, [f, x]) => a + (mfDef(f) && mfBox(x) && +x.u > 0 ? Math.floor(+x.u * casMfNav(house, f)) : 0), 0);
  return held + (Array.isArray(M.due) ? M.due : []).reduce((a, x) => a + (mfBox(x) ? mfN(x.amt) : 0), 0);
}

// ---------- 給畫面的 ----------
export function casMfView(w, house, day, t) {
  const K = mfK(), M = mfBox(w.mf) ? casMfFix(w) : { h: {}, q: [], due: [] };
  casMfHouseFix(house);
  const funds = (K.funds || []).map(f => {
    const nav = casMfNav(house, f.id), prev = casMfNav(house, f.id, true), h = M.h[f.id], T = CAS_MF.funds[f.id] || {};
    const value = h ? Math.floor(h.u * nav) : 0;
    return { id: f.id, name: T.name || f.id, kind: T.kind || "", desc: T.desc || "", mk: f.mk, mkName: CAS_MF.mk[f.mk], ids: f.ids.slice(), base: Object.assign({}, house.mf.base[f.id]), nav, prev, chg: prev > 0 ? Math.round((nav / prev - 1) * 1e4) / 1e4 : 0, open: casMfOpen(house, f.id, day, t), held: mfHeld(house, f),
      hold: h ? { units: h.u, value, put: h.put, ret: h.put > 0 ? Math.round((value / h.put - 1) * 1e4) / 1e4 : 0, since: h.since } : null };
  });
  const outFee = K.outPct > 0 ? casFill(CAS_MF.outFee, { n: K.outPct }) : CAS_MF.outFree;
  return { on: !!K.on, funds, q: M.q.map(o => Object.assign({}, o)), due: M.due.map(x => Object.assign({}, x)), total: funds.reduce((s, f) => s + (f.hold ? f.hold.value : 0), 0),
    cfg: { inPct: K.inPct, outPct: K.outPct, minAmt: K.minAmt, cap: K.cap, rule: casFill(CAS_MF.rule, { inPct: K.inPct, outFee }) } };
}
