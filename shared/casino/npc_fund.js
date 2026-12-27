// ================================================================
//  有名字的旅客用自己的存款買基金（決定 0250）。純函式。
//  兩種：館方基金（照價算的籃子，shared/bank/house_fund.js）、館友開的併帳基金（shared/casino/fund.js）。做高、放空不買（下一支）。
//  兩步走：
//    casNpcFundStep(house, …) 每次有人進來時叫：旅客一天看幾次盤（looks，決定 0264）；同一檔一天只動一次，不會當天買了又賣、賣了又買。館方基金當場成交；館友基金只排單（house.npcFund.q，不扣錢）。
//    casNpcFundRun(lw, …)   經理人的錢包被碰到時叫（他自己的動作、或排程 copyTick）：排的單在這裡成交。
//  館友基金的單位記在經理人錢包的帶單帳戶裡（lead.npc），錢和單位在同一份文件。
//  莊家 house.npcFund ＝ { day, done: { 旅客: 今天看到第幾段 }, spent: { 旅客: 今天已經拿去申購的 }, act: { 旅客: { 基金: 哪天動過 } }, did, nav: { 館方基金: [近幾天淨值] }, due: [{ npc, amt, day }],
//    p: { 旅客: { mf: { 館方基金: [單位, 投入] }, cp: { 經理人: [現值, 投入] } } },
//    q: { 經理人: [{ npc, k: "sub"｜"red", amt, day }] }, lead: { 經理人: { on, r, ready } } }
//  館友基金的資料只放「開不開、近幾天報酬」，不放大小。
// ================================================================
import { NUM } from "../core/config.js";
import { casCount, casHouseMove, casHouseWorldIn, casHouseWorldOut, casPoolGain, casWorldIn, casWorldOut } from "./book.js";
import { casCopyFrozen, casCopyEquity, casCopyFix, casCopyNav, casCopyTouch, casCopyWeek } from "./copy.js";
import { casFundInvest, casFundLeadTell, casFundRaise, casFundRates, casFundWaitFor } from "./fund.js";
import { casLevExWait } from "../stock/lev.js";
import { casFxHeld } from "../stock/fx_trade.js";
import { casMfNav, casMfOpen } from "../bank/house_fund.js";
import { CAS_MF } from "../bank/house_fund_text.js";
import { npcCasStyle } from "./npc.js";
import { casDaysBetween, casFill, casNum } from "./core.js";
import { casStockFix } from "../stock/out.js";
import { CAS_FUND } from "./copy_text.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { nwBal, nwEarn, nwPlayKeep, nwSeeded, nwStake } from "../world/core.js";

const nfC = () => NUM.casino.copy.npcFund;
const nfBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const nfN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const nfR6 = x => Math.round(x * 1e6) / 1e6;
const nfSign = g => { const flat = nfC().flat; return g > flat ? 1 : g < -flat ? -1 : 0; };
const nfNote = (s, id, fid, side, sign) => (s.did[id] || (s.did[id] = [])).push([fid, side, sign]); // fid："" ＝ 館友開的

export function casNpcFundFix(house) {
  const s = nfBox(house.npcFund) ? house.npcFund : (house.npcFund = {});
  for (const k of ["done", "spent", "act", "did", "p", "q", "lead", "nav"]) if (!nfBox(s[k])) s[k] = {};
  if (!Array.isArray(s.due)) s.due = [];
  s.due = s.due.filter(x => nfBox(x) && typeof x.npc === "string" && nfN(x.amt) > 0 && typeof x.day === "string");
  if (typeof s.day !== "string") s.day = "";
  for (const id of Object.keys(s.p)) {
    const r = s.p[id];
    if (!nfBox(r)) { delete s.p[id]; continue; }
    for (const k of ["mf", "cp"]) {
      if (!nfBox(r[k])) r[k] = {};
      for (const f of Object.keys(r[k])) { const x = r[k][f]; if (!Array.isArray(x) || !(+x[0] > 0) || !(+x[1] >= 0)) delete r[k][f]; }
    }
  }
  for (const u of Object.keys(s.q)) { s.q[u] = (Array.isArray(s.q[u]) ? s.q[u] : []).filter(o => nfBox(o) && typeof o.npc === "string" && (o.k === "red" || (o.k === "sub" && nfN(o.amt) > 0))); if (!s.q[u].length) delete s.q[u]; }
  return s;
}
const nfRec = (s, id) => s.p[id] || (s.p[id] = { mf: {}, cp: {} });
const nfDrop = (s, id) => { const r = s.p[id]; if (r && !Object.keys(r.mf).length && !Object.keys(r.cp).length) delete s.p[id]; };
const nfQueued = (s, id) => Object.entries(s.q).filter(([, l]) => l.some(o => o.npc === id)).map(([u]) => u);
const nfQueuedAmt = (s, id) => Object.values(s.q).reduce((a, l) => a + l.reduce((b, o) => b + (o.npc === id && o.k === "sub" ? o.amt : 0), 0), 0);

// 同一檔一天只動一次。key：館方基金的 id，或經理人的 uid
const nfTouch = (s, id, key, day) => { (s.act[id] || (s.act[id] = {}))[key] = day; };
const nfTouched = (s, id, key, day) => !!(s.act[id] && s.act[id][key] === day);

// ---------- 館方基金 ----------
// 存款 → 海外（手續費進博物館資金）
function nfMfBuy(house, s, id, fid, amt, day) {
  const M = NUM.casino.mf, nav = casMfNav(house, fid);
  if (!(nav > 0) || amt < M.minAmt) return false;
  const paid = nwStake(house, id, amt, x => casHouseWorldOut(house, "npcMf", x, NUM.casino.world));
  if (!(paid > 0)) return false;
  const fee = Math.min(paid, Math.ceil(paid * M.inPct / 100 - 1e-9)), net = paid - fee;
  casHouseMove(house, "npcMfFee", -fee); casPoolGain(house, "budget", "mfFee", fee); casCount(house, "mfFee", fee);
  casHouseWorldIn(house, "npcMfIn", net);
  const r = nfRec(s, id), [u0, put0] = r.mf[fid] || [0, 0];
  r.mf[fid] = [nfR6(u0 + net / nav), put0 + paid];
  nfNote(s, id, fid, 1, 0); nfTouch(s, id, fid, day);
  return true;
}
// 全部贖回：單位現在就消掉，錢下一個遊戲日入帳（跟館友一樣）
function nfMfSell(house, s, id, fid, day) {
  const nav = casMfNav(house, fid), x = s.p[id] && s.p[id].mf[fid];
  if (!x || !(nav > 0)) return false;
  const pay = Math.floor(x[0] * nav * (1 - NUM.casino.mf.outPct / 100));
  if (pay > 0) s.due.push({ npc: id, amt: pay, day });
  nfNote(s, id, fid, -1, nfSign(x[1] > 0 ? x[0] * nav / x[1] - 1 : 0));
  nfTouch(s, id, fid, day); delete s.p[id].mf[fid]; nfDrop(s, id);
  return true;
}
function nfPayDue(house, s, day) {
  const M = NUM.casino.mf, keep = [];
  for (const x of s.due) {
    if (!(x.day < day && casDaysBetween(x.day, day) >= M.payDays)) { keep.push(x); continue; }
    const got = casHouseWorldOut(house, "npcMfOut", x.amt, NUM.casino.world), before = nfN(house.world);
    casHouseWorldIn(house, "npcMf", got);
    nwEarn(house, x.npc, before, nfN(house.world) - before);
  }
  s.due = keep;
}

// ---------- 旅客看盤 ----------
// 挑一檔館方基金：小心的挑最近跌最少的，其他挑最近賺最多的
function nfPickMf(house, s, style, held) {
  const l = (NUM.casino.mf.funds || []).map(f => f.id).filter(f => !held[f]);
  const ret = f => { const h = s.nav[f] || [], n = casMfNav(house, f); return h.length && h[0] > 0 ? n / h[0] - 1 : 0; };
  return l.sort((a, b) => (style === "careful" ? Math.min(0, ret(b)) - Math.min(0, ret(a)) || ret(b) - ret(a) : ret(b) - ret(a)))[0] || null;
}
const nfPickLead = (s, held) => Object.keys(s.lead).filter(u => s.lead[u].on && s.lead[u].ready && !held[u]).sort((a, b) => s.lead[b].r - s.lead[a].r)[0] || null;

function nfOne(house, s, n, day, t, rnd) {
  const R = nfC(), style = npcCasStyle(n), id = n.id, queued = new Set(nfQueued(s, id));
  let blocked = false;
  const rec = s.p[id];
  if (rec) for (const fid of Object.keys(rec.mf)) {
    const [u, put] = rec.mf[fid], nav = casMfNav(house, fid), g = put > 0 ? u * nav / put - 1 : 0, lazy = rnd() < R.idle / R.looks.length; // idle 是一天的機會，分給每次
    if (nfTouched(s, id, fid, day) || !(g >= R.take[style] || g <= R.cut[style] || lazy)) continue;
    if (casMfOpen(house, fid, day, t)) nfMfSell(house, s, id, fid, day); else blocked = true;
  }
  if (rec) for (const u of Object.keys(rec.cp)) {
    const [v, put] = rec.cp[u], g = put > 0 ? v / put - 1 : 0, lazy = rnd() < R.idle / R.looks.length;
    if (!queued.has(u) && !nfTouched(s, id, u, day) && (g >= R.take[style] || g <= R.cut[style] || lazy)) { (s.q[u] || (s.q[u] = [])).push({ npc: id, k: "red", day }); nfTouch(s, id, u, day); }
  }
  if (day < R.from) return !blocked; // 開始日以前（或停下來了）只賣不買
  const want = rnd() < R.buy[style], coin = rnd();
  if (!want || nfQueuedAmt(s, id) > 0) return !blocked; // 已經有一張申購排著
  const mine = s.p[id] || { mf: {}, cp: {} }, waiting = nfQueued(s, id);
  const count = Object.keys(mine.mf).length + new Set(Object.keys(mine.cp).concat(waiting)).size;
  if (count >= R.maxFunds) return !blocked;
  const spare = nwBal(house, id) - Math.max(R.floor, nwPlayKeep(n)) - nfQueuedAmt(s, id);
  const spent = nfN(s.spent[id]), amt = Math.min(R.dayCap, R.dayMax - spent, Math.floor(Math.max(0, spare) * R.dayPct), Math.max(0, spare));
  if (amt < NUM.casino.copy.followMin) return !blocked;
  const today = Object.fromEntries(Object.entries(s.act[id] || {}).filter(([, d]) => d === day)); // 今天動過的不再買
  const lead = coin < (R.member[style] || 0) ? nfPickLead(s, Object.assign(today, mine.cp, Object.fromEntries(waiting.map(u => [u, 1])))) : null;
  if (lead) { (s.q[lead] || (s.q[lead] = [])).push({ npc: id, k: "sub", amt, day, keep: nwPlayKeep(n) }); nfTouch(s, id, lead, day); s.spent[id] = spent + amt; return !blocked; }
  const fid = nfPickMf(house, s, style, Object.assign({}, today, mine.mf));
  if (!fid) return !blocked;
  if (!casMfOpen(house, fid, day, t)) return false; // 這檔的市場沒開：同一天晚點再看
  if (nfMfBuy(house, s, id, fid, amt, day)) s.spent[id] = spent + amt;
  return !blocked;
}

// 旅客今天到第 tick 格為止，輪到看第幾次了（沒人進來漏掉的不補，一次只看一次）
export function casNpcFundLooks(secret, day, id, tick) {
  const rnd = mulberry32(secretSeed(`${secret}|${day}|${id}|fundAt`, day));
  let k = 0; nfC().looks.forEach(([a, b], i) => { if (tick >= a + Math.floor(rnd() * (b - a))) k = i + 1; });
  return k;
}

// 輪到的旅客各看一次盤。某位出錯就跳過他；回傳 [{ npc, err }]
export function casNpcFundStep(house, list, day, t, secret = "") {
  const out = [], R = nfC();
  if (!R || !R.on) return out;
  // 開始日以前：沒有人買過就什麼都不寫
  const old = house.npcFund;
  if (day < R.from && !(old && (Object.keys(old.p || {}).length || (old.due || []).length))) return out;
  const s = casNpcFundFix(house), C = NUM.casino.stockIn;
  if (s.day !== day) {
    s.day = day; s.done = {}; s.spent = {}; s.did = {};
    for (const id of Object.keys(s.act)) { for (const k of Object.keys(s.act[id] || {})) if (s.act[id][k] !== day) delete s.act[id][k]; if (!Object.keys(s.act[id] || {}).length) delete s.act[id]; }
    for (const f of NUM.casino.mf.funds || []) { const v = casMfNav(house, f.id); if (v > 0) s.nav[f.id] = (s.nav[f.id] || []).concat([v]).slice(-R.navDays); }
  }
  const skip = (id, e) => out.push({ npc: id, err: String((e && e.message) || e) });
  try { nfPayDue(house, s, day); } catch (e) { skip("due", e); }
  const listed = new Set(list.map(n => n && n.id));
  for (const id of Object.keys(s.p)) if (!listed.has(id)) try { // 從名單拿掉的旅客：全部贖回
    for (const fid of Object.keys(s.p[id].mf)) if (casMfOpen(house, fid, day, t)) nfMfSell(house, s, id, fid, day);
    for (const u of s.p[id] ? Object.keys(s.p[id].cp) : []) if (!nfQueued(s, id).includes(u)) (s.q[u] || (s.q[u] = [])).push({ npc: id, k: "red", day });
  } catch (e) { skip(id, e); }
  const tick = Math.floor(((Math.floor(+t / 60000) + 480) % 1440 - C.from) / C.step);
  for (const n of list) {
    if (!n || !n.budget || n.kind === "trace" || !nwSeeded(house, n.id)) continue;
    const look = casNpcFundLooks(secret, day, n.id, tick);
    if (look <= nfN(s.done[n.id])) continue;
    const rnd = mulberry32(secretSeed(`${secret}|${day}|${n.id}|fund|${look}`, day));
    try { if (nfOne(house, s, n, day, t, rnd)) s.done[n.id] = look; } catch (e) { s.done[n.id] = look; skip(n.id, e); }
  }
  return out;
}

// ---------- 經理人的錢包被碰到時 ----------
export const casNpcFundHas = lw => !!(lw && lw.cp && lw.cp.lead && nfBox(lw.cp.lead.npc) && Object.keys(lw.cp.lead.npc).length);
function nfLeadFix(L) {
  if (!nfBox(L.npc)) L.npc = {};
  for (const id of Object.keys(L.npc)) { const x = L.npc[id]; if (!nfBox(x) || !(+x.units > 1e-9)) { delete L.npc[id]; continue; } x.put = nfN(x.put); x.hwm = nfN(x.hwm); }
  return L.npc;
}
// 開不開、近幾天報酬（給旅客挑；不放大小）
function nfInfo(L, nav, day, leadMin) {
  const h = L.hist || [], R = nfC(), old = h.length > R.readyDays ? h[h.length - 1 - R.readyDays] : null;
  return { on: !!(L.on && !L.noNpc && nav * L.units >= leadMin && !(L.npcOff && casDaysBetween(L.npcOff, day) < R.offDays)), r: old && old[1] > 0 ? nfR6(nav / old[1] - 1) : 0, ready: !!old };
}

// 經理人開關「收不收旅客的錢」。關掉：旅客全部贖回（不收進出費），至少 offDays 天才能再收
export function casNpcFundSet(lw, allow, day) {
  const L = casCopyFix(lw).lead;
  if (!L) return { ok: false };
  if (!allow && !L.noNpc) { L.noNpc = true; if (day >= nfC().from) L.npcOff = day; } // 還沒開始的時候關掉，不用等幾天
  else if (allow) delete L.noNpc;
  return { ok: true };
}

export function casNpcFundRun(lw, leadUid, house, day, t) {
  const R = nfC();
  if (!R || !R.on) return;
  const L = casCopyFix(lw).lead;
  if (!L) return;
  if (day < R.from && !casNpcFundHas(lw) && !((house.npcFund && house.npcFund.q && house.npcFund.q[leadUid]) || []).length) return;
  const s = casNpcFundFix(house), has = casNpcFundHas(lw), queue = s.q[leadUid] || [];
  if (!L.on && !has && !queue.length) { delete s.lead[leadUid]; return; }
  casCopyTouch(lw, house, day, t);
  const H = nfLeadFix(L), closing = !L.on || !!L.noNpc;
  if (!L.on && has) L.npcOff = day; // 停止帶單：跟關掉一樣，之後至少 offDays 天
  // 剛停止帶單：館友的自動贖回單要等排程才排得出來，旅客先等一下（館友先拿）
  // 剛從開著變成停止：旅客先等一下。一天最多三次
  if (L.on) L.npcOn = 1;
  else if (L.npcOn) {
    delete L.npcOn;
    const s = L.npcStop && L.npcStop.day === day ? L.npcStop : (L.npcStop = { day, n: 0 });
    if (s.n < 3) { s.n++; L.mqT = +t; }
  }
  let q = day < R.from ? queue.filter(o => o.k !== "sub") : queue.slice(); // 停下來的時候，排著的申購也取消（沒扣錢）
  if (closing) { // 不收了：排的申購取消（沒扣錢），手上的全部排贖回
    q = q.filter(o => o.k === "red");
    for (const id of Object.keys(H)) { const o = q.find(x => x.npc === id); if (o) o.free = true; else q.push({ npc: id, k: "red", day, free: true }); }
  }
  // 淨值、要等哪些市場算一次要好幾毫秒：有單、換週、換天才查市場
  const wk = casCopyWeek(day), prev = s.lead[leadUid], stale = !prev || prev.day !== day;
  const wait = q.length || stale || Object.values(H).some(x => x.wk !== wk) ? casFundWaitFor(L, house, day) : null;
  const open = !!wait && wait.need.every(mk => wait.open[mk]) && !casLevExWait(L.lev, house, t) && !casCopyFrozen(L, house);
  const nav0 = casCopyNav(L, house);
  if (!L.npcGate || L.npcGate.day !== day) L.npcGate = { day, cap: Math.floor(casCopyEquity(L, house) * R.outPct / 100), used: 0, in: 0 };
  const G = L.npcGate, K = NUM.casino.copy;
  const perf = (x, value) => Math.floor(Math.max(0, value - x.hwm) * K.feePct / 100); // 超過最高水位的部分抽成，跟館友一樣，不設上限
  const keep = [];
  for (const o of q) {
    if (o.k === "sub" && o.day !== day) continue; // 隔天還沒成交的申購作廢（沒扣錢）
    if (!open) { keep.push(o); continue; }
    const nav = casCopyNav(L, house), eq = casCopyEquity(L, house), rate = casFundRates(L, house);
    if (!(nav > 0)) { keep.push(o); continue; }
    if (o.k === "sub") {
      const room = Math.min(R.inDay - G.in, K.fund.navCap - eq, nwBal(house, o.npc) - Math.max(R.floor, o.keep || 0));
      const amt = Math.floor(Math.min(o.amt, room));
      if (amt < K.followMin) continue;
      let got = 0;
      const paid = nwStake(house, o.npc, amt, x => (got = casWorldOut(lw, house, "npcFund", x, NUM.casino.world)));
      if (!(paid > 0)) continue;
      lw.chips -= got; L.chips += got; // 帳記在經理人的錢包上（小錢包的帳不併進全館帳），錢進基金帳戶
      const fee = Math.ceil(got * rate.inR - 1e-9), net = got - fee, units = nfR6(net / nav);
      L.units = nfR6(L.units + units); L.ext = nfR6(L.ext + units); G.in += got;
      const x = H[o.npc] || (H[o.npc] = { units: 0, put: 0, hwm: 0, wk: casCopyWeek(day) });
      x.since = x.since || day; x.units = nfR6(x.units + units); x.put += got; x.hwm += net;
      casFundLeadTell(lw, L, day, t, Object.assign({ sub: got }, casFundInvest(L, house, net, eq, day, t))); // 一次一則彙總，不逐筆發
      nfNote(s, o.npc, "", 1, 0); nfTouch(s, o.npc, leadUid, day);
      continue;
    }
    // 贖回。館友排著的贖回先付：最近 15 分鐘還有館友在等，旅客先不拿
    const x = H[o.npc];
    if (!x) continue;
    if (L.mqT && +t - L.mqT < R.memberWaitMs) { keep.push(o); continue; }
    const forced = !!o.free, outR = forced ? 0 : rate.outR, fee = perf(x, x.units * nav), uf = nfR6(fee / nav), b = nfR6(x.units - uf);
    let take = b;
    if (!forced) take = Math.min(b, Math.max(0, (G.cap - G.used) / nav));
    const cash = Math.max(0, L.chips - casFxHeld(L));
    let pay = Math.floor(take * nav * (1 - outR));
    if (pay > cash) {
      if (casFundRaise(L, house, pay - cash, day, t)) casFundLeadTell(lw, L, day, t, { red: true });
      const have = Math.max(0, L.chips - casFxHeld(L));
      pay = Math.floor(take * nav * (1 - outR));
      if (pay > have) { take = nfR6(take * have / pay); pay = Math.floor(take * nav * (1 - outR)); }
    }
    if (!(pay > 0)) { // 值不到 1 籌碼的零頭直接收掉
      if (nav > 0 && x.units * nav < 2) { L.units = nfR6(L.units - x.units); L.ext = nfR6(Math.max(0, L.ext - x.units)); delete H[o.npc]; } else keep.push(o);
      continue;
    }
    const part = take / b, gone = nfR6(x.units * part), feeNow = Math.floor(fee * part);
    const before = nfN(house.world);
    L.chips -= pay; lw.chips += pay; casWorldIn(lw, house, "npcFund", pay);
    nwEarn(house, o.npc, before, nfN(house.world) - before);
    L.units = nfR6(L.units - take); L.ext = nfR6(Math.max(0, L.ext - gone)); G.used += take * nav;
    casCopyFix(lw).earn += feeNow;
    const sign = nfSign(x.put > 0 ? (take * nav) / (x.put * part) - 1 : 0);
    x.units = nfR6(x.units - gone); x.put = Math.floor(x.put * (1 - part)); x.hwm = Math.floor(x.hwm * (1 - part));
    if (x.units > 1e-6) keep.push(o); else delete H[o.npc];
    nfNote(s, o.npc, "", -1, sign); nfTouch(s, o.npc, leadUid, day);
  }
  if (keep.length) s.q[leadUid] = keep; else delete s.q[leadUid];
  // 進出費留在基金裡造成的淨值跳動，不算進做高、放空的價（跟館友申贖一樣）
  const navOut = q.length ? casCopyNav(L, house) : nav0;
  if (nav0 > 0 && navOut > 0 && Math.abs(navOut / nav0 - 1) > 1e-12) L.fa = (L.fa > 0 ? L.fa : 1) * (navOut / nav0);
  // 週結績效費（用單位付）
  let paid = 0;
  for (const x of Object.values(H)) {
    if (x.wk === wk || !open) continue;
    const nav = navOut, value = Math.floor(x.units * nav), fee = perf(x, value), uf = nfR6(fee / nav);
    if (fee > 0) { x.units = nfR6(x.units - uf); L.ext = nfR6(Math.max(0, L.ext - uf)); casCopyFix(lw).earn += fee; paid += fee; }
    x.hwm = Math.max(x.hwm, value - fee); x.wk = wk;
  }
  if (paid > 0) { const S = casStockFix(lw); S.notes = S.notes.concat([casFill(CAS_FUND.npcPerf, { n: casNum(paid) })]).slice(-8); }
  // 莊家那邊的鏡像（旅客卡、挑基金用）。週結用單位付，淨值不變
  const nav = navOut;
  for (const id of Object.keys(s.p)) if (s.p[id].cp[leadUid] && !H[id]) { delete s.p[id].cp[leadUid]; nfDrop(s, id); }
  for (const [id, x] of Object.entries(H)) nfRec(s, id).cp[leadUid] = [Math.max(1, Math.floor(x.units * nav)), x.put];
  if (L.on) s.lead[leadUid] = Object.assign(nfInfo(L, nav, day, K.leadMin), { day, need: wait ? wait.need.slice() : prev.need }); else delete s.lead[leadUid];
  if (!Object.keys(H).length) delete L.npc;
}

// 排程要不要替這位經理人多碰一次錢包：有旅客排著單（而且市場開過盤），或開著的基金今天還沒看過
export function casNpcFundDue(house, uid, day, on) {
  const s = house && house.npcFund;
  if (!NUM.casino.copy.npcFund.on) return false;
  const i = s && s.lead && s.lead[uid], q = s && s.q && s.q[uid];
  if (day < NUM.casino.copy.npcFund.from && !(q && q.length) && !Object.values((s && s.p) || {}).some(p => p.cp && p.cp[uid])) return false;
  if (q && q.length) return ((i && i.need) || []).every(mk => house.stk && house.stk[mk] && house.stk[mk].day === day);
  return !!on && !(i && i.day === day);
}

// ---------- 給旅客卡 ----------
const nfName = fid => (!fid ? "館友開的基金" : CAS_MF.funds[fid] ? CAS_MF.funds[fid].name : fid);
export function casNpcFundCard(house, id) {
  const r = house && house.npcFund && house.npcFund.p && house.npcFund.p[id];
  if (!r) return [];
  const mf = Object.entries(r.mf || {}).map(([fid, [u, put]]) => ({ name: nfName(fid), gain: nfSign(put > 0 ? u * casMfNav(house, fid) / put - 1 : 0) }));
  const cp = Object.values(r.cp || {}).map(([v, put]) => ({ name: nfName(""), gain: nfSign(put > 0 ? v / put - 1 : 0) }));
  return mf.concat(cp);
}
export function casNpcFundDid(house, id, day) {
  const s = house && house.npcFund, l = s && s.day === day && s.did && s.did[id];
  return (Array.isArray(l) ? l : []).map(([fid, side, sign]) => (side > 0 ? `今天買了${nfName(fid)}` : `今天賣掉了${nfName(fid)}，${sign > 0 ? "賺了" : sign < 0 ? "賠了" : "打平"}`));
}
