// 跟單（決定 0169、docs/規劃/經濟/跟單規劃.md）：館友跟館友的館外股（像 eToro）。規則在 shared/casino/copy.js。
//  casinoCopy：畫面叫的動作（看列表、帶單撥錢、開關、在帶單帳戶買賣、跟單、加錢、停止、部分贖回、取消贖回）
//  copyTick：每分鐘的排程。帶單者有新買賣（快照的 sig 變了）就讓跟的人照比例調；每 syncMin 分鐘全部掃一次（停損、強平、收盤）；該結抽成的結
//  文件：copyLeads/{uid} 帶單者的公開快照（playCore 每次碰到帶單者的錢包就寫）；copyLinks/{uid} 跟單者跟了誰（{ nick, leads: { 帶單者 uid: 上次照的 sig } }）
//  抽成是兩個錢包同一個交易（copySettle），不經過莊家。
import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
import { onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { NUM } from "../shared/core/config.js";
import { taipeiDay } from "../shared/core/logic.js";
import { casWalletFix } from "../shared/casino/wallet.js";
import { casStockViewAll, STOCK_IDS } from "../shared/stock/out.js";
import { casFxaOn } from "../shared/stock/fxa_wallet.js";
import { casHoldNow } from "../shared/stock/fxa_keep.js";
import { casLevClose, casLevGapWhy, casLevSet } from "../shared/stock/lev.js";
import { CAS_COPY } from "../shared/casino/copy_text.js";
import { casSaySet } from "../shared/casino/say.js";
import { casCopyAdd, casCopyDebt, casCopyFix, casCopyLeadArgs, casCopyLeadOpen, casCopyLeadStock, casCopyTouch, casCopyFollow, casCopyLeadPut, casCopyLeadSet, casCopyLeadTake, casCopySettle, casCopySettleDue, casCopySig, casCopyStop, casCopyRedeem, casCopyRedeemCancel, casCopySync, casCopyView, casCopyWaiting } from "../shared/casino/copy.js";
import { OUT_STOCKS } from "../shared/stock/text.js";
import { memberOf, needMember, now } from "../coop/party.js";
import { levStock, no, playCore, shape } from "./core.js";
import { fxRun, stocksFx } from "../stock/fx.js";
import { casFxApply, casFxCancel, casFxClose, casFxOrder, casFxView } from "../shared/stock/fx_trade.js";
import { FX_IDS } from "../shared/stock/fx.js";
import { casMfCancel, casMfRed, casMfSub, casMfView } from "../shared/bank/house_fund.js";
import { casFundHolders, casLeadCounts } from "../shared/casino/fund_holders.js";
import { casNpcFundDue, casNpcFundSet } from "../shared/casino/npc_fund.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { FUND_OPS, fundAct, fundAlias, fundLeadRow, fundLinkInfo, fundMigrate, fundTick, fundView } from "./fund.js";

const db = () => getFirestore();
const parse = s => (s.exists ? JSON.parse(s.data().data) : null);
const NPC_NAMES = Object.fromEntries(NPC_LIST.map(n => [n.id, n.name]));
const put = (tx, ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
const walletRef = uid => db().doc(`casinoWallets/${uid}`);
const leadRef = uid => db().doc(`copyLeads/${uid}`);
const linkRef = uid => db().doc(`copyLinks/${uid}`);
const NAME = Object.fromEntries(OUT_STOCKS.map(s => [s.id, s.name]));

// 跟單者的 copyLinks：照錢包現在跟了誰重寫（sig 沿用舊的，排程才知道哪些要調）
function linkDoc(w, nick, old, sigs) {
  const C = casCopyFix(w), leads = {};
  for (const uid of Object.keys(C.f)) leads[uid] = sigs && sigs[uid] != null ? sigs[uid] : old && old.leads && old.leads[uid] != null ? old.leads[uid] : "";
  const fi = fundLinkInfo(w); // 持有的基金（決定 0182）：fl 清單、fq 有單在排隊
  return Object.assign({ nick: String(nick || ""), leads, at: Date.now() }, casCopyWaiting(w) ? { wait: true } : null, fi.fl.length ? { fl: fi.fl, held: fi.held } : null, fi.fq ? { fq: true } : null); // wait：有跟單帳戶在等換匯，排程下一分鐘照做
}
// 帶單者列表（公開的快照，只有打開的）：跟的人數從 copyLinks 數
async function leadList() {
  const [ls, ks] = await Promise.all([db().collection("copyLeads").where("on", "==", true).get(), db().collection("copyLinks").get()]);
  const n = casLeadCounts(ks.docs.map(d => d.data() || {}));
  const out = [], day = taipeiDay(now());
  ls.forEach(d => { const x = d.data(); out.push(Object.assign(fundLeadRow(x, day), { uid: d.id, nick: x.nick, eq: x.eq, ret30: x.ret30, retAll: x.retAll, dd: x.dd, cash: x.cash, followers: n[d.id] || 0, since: x.since || null, nav: (x.nav || []).map(e => [e.d, e.v]),
    spot: Object.entries(x.spot || {}).map(([id, f]) => ({ id, name: NAME[id] || id, f })).sort((a, b) => b.f - a.f), lev: (x.lev || []).map(p => Object.assign({ name: NAME[p.id] || p.id }, p)), tl: (x.tl || []).slice(-20) })); });
  return { list: out.sort((a, b) => (a.nick < b.nick ? -1 : a.nick > b.nick ? 1 : 0)), n }; // 照名字排，不照報酬排（界線：不排行）；n：每位帶單者現在幾人跟（自己的也算得出來）
}
// 誰買了 uid 的基金：copyLinks 的 fl 有他的那幾位，一人讀一次錢包（經理人打開名單才讀）
async function fundBuyers(uid) {
  const ks = await db().collection("copyLinks").where("fl", "array-contains", uid).get(), day = taipeiDay(now());
  const got = await Promise.all(ks.docs.filter(d => d.id !== uid).map(async d => { const s = await walletRef(d.id).get(); return s.exists ? { nick: (d.data() || {}).nick || "", w: casWalletFix(parse(s), day) } : null; }));
  return got.filter(Boolean);
}
// 帶單帳戶的下單畫面要的：跟銀行股票頁同一個格式（casStockViewAll ＋ 槓桿那幾欄），只是換成帶單帳戶這個小錢包
function leadStocks(ctx) {
  const L = casCopyFix(ctx.w).lead;
  if (!L) return null;
  casCopyTouch(ctx.w, ctx.house, ctx.day, ctx.t); // 這次剛開的帶單帳戶也要先帶到主人的信用等級（畫面的倍數上限照它）
  const v = casStockViewAll(L, ctx.house, ctx.day, ctx.t, ctx.stale), lv = levStock(Object.assign({}, ctx, { w: L }));
  return Object.assign(v, { lev: lv.lev, positions: lv.positions, credit: lv.credit, trades: lv.trades, levCap: lv.levCap, fx: casFxView(L, ctx.house, ctx.day, ctx.t) }); // fx：帶單帳戶自己的外匯部位、掛單
}
const view = (ctx, extra, navs) => shape(ctx, Object.assign({ copy: fundView(ctx, navs), leadStocks: leadStocks(ctx), mf: casMfView(ctx.w, ctx.house, ctx.day, ctx.t) }, extra || {})); // mf：館方基金（12-10）

// 帶單帳戶裡買賣：只准館外股，不能掛單。照錢包的同一套規則，只是換成帶單帳戶這個小錢包
const LEAD_OPS = ["buy", "sell", "buyAmt", "sellAmt", "open", "close", "levset", "fxOrder", "fxCancel"]; // 外匯（決定 0171）：open、close 給外匯的 id 就走外匯；掛單 fxOrder、fxCancel
// 帶單帳戶切換（翊文 12-04）：銀行切到帶單帳戶時，股票、外匯頁籤送原本的動作（act2 ＝ 原本的 op），這裡換成帶單帳戶的名字
//  外匯掛單 order → fxOrder、取消 cancel → fxCancel；平倉、改停損停利的畫面單號 pid "p3" → no
export function leadAlias(L, d) {
  const x = Object.assign({}, d || {}), op = String(x.act2 || "");
  if (x.no == null && x.pid != null) x.no = parseInt(String(x.pid).split("p").join(""), 10);
  if (op === "order" && FX_IDS.includes(String(x.id || ""))) x.act2 = "fxOrder";
  if (op === "cancel" && L && L.fx && (L.fx.o || []).some(o => o.no === +x.no)) x.act2 = "fxCancel";
  return x;
}
function leadTrade(ctx, d) {
  const L = casCopyFix(ctx.w).lead, id = String(d.id || ""); // 外層的 op 是 "trade"，股票動作放 act2
  d = leadAlias(L, d); const op = String(d.act2 || "");
  if (!L) return { ok: false, reason: CAS_COPY.bad };
  if (!LEAD_OPS.includes(op)) return { ok: false, reason: CAS_COPY.noOrder };
  if ((op !== "close" && op !== "levset" && op !== "fxCancel") && !STOCK_IDS.includes(id) && !FX_IDS.includes(id)) return { ok: false, reason: CAS_COPY.outOnly };
  if (FX_IDS.includes(id) && (op === "buy" || op === "sell" || op === "buyAmt" || op === "sellAmt")) return { ok: false, reason: CAS_COPY.outOnly }; // 外匯只有槓桿
  // 有人對基金做高、放空時，經理人下單不能讓「曝險 × 持有人倍數」超過上限（fund_lev.js；先在複製的錢包試一次）
  const run = (w, house) => {
  const L = casCopyFix(w).lead;
  const isFxPos = no => L.lev.pos.some(p => p.no === +no && p.mk === "fx") || ((L.fx && L.fx.q) || []).some(x => x.no === +no);
  return op === "buy" || op === "sell" || op === "buyAmt" || op === "sellAmt" ? casCopyLeadStock(w, house, op, d, ctx.day, ctx.t)
    : op === "open" ? casCopyLeadOpen(w, house, d, ctx.day, ctx.t) /* 主人欠錢擋下（模擬找到的洞） */ : op === "levset" ? casLevSet(L, house, casCopyLeadArgs(d), ctx.day, ctx.t)
    : op === "fxOrder" ? (casCopyDebt(w, ctx.day) ? { ok: false, reason: CAS_COPY.debt } : d.hold && casLevGapWhy(w) ? { ok: false, reason: casLevGapWhy(w) } : casFxOrder(L, house, casCopyLeadArgs(d), ctx.day, ctx.t)) : op === "fxCancel" ? casFxCancel(L, house, d.no, ctx.day, ctx.t)
    : isFxPos(d.no) ? casFxClose(L, house, d.no, ctx.day, ctx.t) : casLevClose(L, house, d.no, ctx.day, ctx.t);
  };
  const r = run(ctx.w, ctx.house);
  if (r.ok) L.ver += 1;
  return r;
}

export const casinoCopy = onCall(async req => {
  const me = await needMember(req), d = req.data || {}, op = String(d.op || "");
  if (!NUM.casino.copy.on) return { ok: false, reason: CAS_COPY.off };
  const play = fn => playCore(me, null, {}, fn);
  const play2 = (opts, fn) => playCore(me, null, opts, fn);
  if (op === "list") { const ls = await leadList(), mine = await play(ctx => view(ctx, null, Object.fromEntries(ls.list.map(x => [x.uid, x.nav / 100])))); return Object.assign({}, mine, { leads: ls.list.filter(x => x.uid !== me.uid), me: me.uid, myFollowers: ls.n[me.uid] || 0 }); }
  if (op === "holders") { const list = await fundBuyers(me.uid); return play(ctx => view(ctx, { holders: casFundHolders(ctx.w, me.uid, list, ctx.house, NPC_NAMES) })); } // 只用登入者自己的 uid，不看請求裡的任何欄位
  if (op === "leadPut" || op === "leadTake" || op === "leadSet") return play(ctx => {
    const r = op === "leadPut" ? casCopyLeadPut(ctx.w, d.amt, ctx.day, ctx.house, ctx.t) : op === "leadTake" ? casCopyLeadTake(ctx.w, d.amt, ctx.day, ctx.house) : casCopyLeadSet(ctx.w, !!d.on, ctx.house, ctx.day);
    return r.ok ? view(ctx, { lines: r.lines }) : no(r);
  });
  if (op === "npcSet") return play(ctx => { const r = casNpcFundSet(ctx.w, !!d.on, ctx.day); return r.ok ? view(ctx) : { ok: false, reason: CAS_COPY.bad }; }); // 收不收旅客的錢（決定 0250）
  if (op === "say") return play(ctx => { const r = casSaySet(ctx.w, d.text, ctx.t); return r.ok ? view(ctx, { lines: r.lines }) : no(r); }); // 經理人的話（12-07）：寫、改、清空自己的壹句話；快照由 playCore 順手寫
  if (op === "lead") return play(ctx => view(ctx));
  if (op === "mfSub" || op === "mfRed" || op === "mfCancel") return play(ctx => { // 館方基金（12-10，shared/bank/house_fund.js）：只動自己的錢包
    const r = op === "mfSub" ? casMfSub(ctx.w, ctx.house, String(d.f || ""), d.amt, ctx.day, ctx.t) : op === "mfRed" ? casMfRed(ctx.w, ctx.house, String(d.f || ""), { amt: d.amt, all: !!d.all }, ctx.day, ctx.t) : casMfCancel(ctx.w, d.no);
    return r.ok ? view(ctx, { lines: r.lines }) : no(r);
  }); // 切到帶單帳戶時拿畫面（不查帶單者列表，比 list 輕）
  if (op === "trade") return play(ctx => { const r = leadTrade(ctx, d); return r.ok ? view(ctx, { lines: r.lines }) : no(r); });
  if (FUND_OPS.includes(op) || ["follow", "add", "stop", "redeem", "redeemCancel"].includes(op)) { // 基金（決定 0182）：舊的動作名接過來；還沒搬家的舊跟單帳戶（copyLinks.leads 裡有這位），舊動作照舊
    const fd = fundAlias(d), fuid = String(fd.uid || "");
    const [ls, ks] = await Promise.all([leadRef(fuid).get(), linkRef(me.uid).get()]);
    const snap = ls.exists ? ls.data() : null, old = ks.exists ? ks.data() : null;
    if (FUND_OPS.includes(op) || !(old && old.leads && old.leads[fuid] != null)) return fundAct(play2, me, fd, snap, old, view);
  }
  if (["follow", "add", "stop", "redeem", "redeemCancel"].includes(op)) {
    const uid = String(d.uid || ""), [ls, ks] = await Promise.all([leadRef(uid).get(), linkRef(me.uid).get()]);
    const snap = ls.exists ? ls.data() : null, old = ks.exists ? ks.data() : null;
    return play(ctx => {
      const r = op === "follow" ? casCopyFollow(ctx.w, uid, snap, { amt: d.amt, stop: d.stop, k: d.k, self: uid === me.uid }, ctx.day) : op === "add" ? casCopyAdd(ctx.w, uid, d.amt) : op === "redeem" ? casCopyRedeem(ctx.w, uid, d.amt, ctx.house) : op === "redeemCancel" ? casCopyRedeemCancel(ctx.w, uid) : casCopyStop(ctx.w, uid);
      if (!r.ok) return no(r);
      ctx.extraDocs.push([`copyLinks/${me.uid}`, linkDoc(ctx.w, me.nick, old, { [uid]: "" })]); // 這位的 sig 清空：下一分鐘排程就照做（新跟的照比例買、加的錢照比例買、停止、贖回的開始賣）
      return view(ctx, { lines: r.lines });
    });
  }
  return { ok: false, reason: CAS_COPY.bad };
});

// 抽成、結束：跟單者和帶單者兩個錢包同一個交易。莊家只讀（股價），不寫
async function copySettle(fUid, lUid, fNick) {
  const day = taipeiDay(now()), fxDoc = casFxaOn() ? await stocksFx() : null;
  return db().runTransaction(async tx => {
    const [fs, ls, hs] = await Promise.all([tx.get(walletRef(fUid)), tx.get(walletRef(lUid)), tx.get(db().doc("casinoHouse/main"))]);
    if (!fs.exists || !hs.exists) return { ok: false };
    const fw = casWalletFix(parse(fs), day), lw = ls.exists ? casWalletFix(parse(ls), day) : null, house = parse(hs);
    if (fxDoc) casFxApply(house, fxDoc); // 算市值要即時匯率（美股改用美金，決定 0177）
    if (!casCopySettleDue(casCopyFix(fw).f[lUid], day)) return { ok: false };
    const r = casCopySettle(fw, lUid, lw, house, day, fNick);
    if (!r.ok) return r;
    put(tx, walletRef(fUid), fw);
    if (lw && r.fee > 0) put(tx, walletRef(lUid), lw);
    return r;
  });
}

// 每分鐘：先讓帶單者的錢包被碰一次（強平、收盤平倉、快照），再照快照調跟的人，最後結該結的抽成
export async function copyRun(nowMs) {
  const K = NUM.casino.copy;
  if (!K.on) return "off";
  const ks = await db().collection("copyLinks").get();
  const full = Math.floor(nowMs / 60000) % K.syncMin === 0, did = [];
  if (ks.empty) return (full && (await npcFundTick(nowMs, new Set()))) || "沒有人跟單";
  const links = []; ks.forEach(x => links.push([x.id, x.data() || {}]));
  const leadUids = [...new Set(links.flatMap(([, x]) => Object.keys(x.leads || {}).concat(x.fl || [])))];
  //  帶單者有外匯：不是整 10 分鐘也每分鐘碰（不然他不上線時跟的人要等整 10 分鐘，12-04 測試實測）
  //  帶單者有持股或槓桿部位：也每分鐘碰，公開快照的報酬才跟得上行情（12-04 翊文：「報酬兩邊好像不壹樣」，copy-status 查到帶單者的價落後跟單者）
  const live = x => !!(x.fund || x.fx || (Array.isArray(x.lev) && x.lev.length) || (x.spot && Object.keys(x.spot).length));
  for (const uid of leadUids) { const s = await leadRef(uid).get(); if (s.exists && s.data().on && (full || live(s.data()))) { try { await playCore({ uid, nick: s.data().nick }, null, {}, () => ({ ok: true })); } catch (e) { console.warn("copyTick 帶單者", uid, e && e.message); } } }
  const snaps = {};
  await Promise.all(leadUids.map(async uid => { const s = await leadRef(uid).get(); snaps[uid] = s.exists ? s.data() : null; }));
  for (let [fUid, link] of links) {
    if (!Object.keys(link.leads || {}).length && !(link.fl || []).length && !link.wait) { if (full) { try { await linkRef(fUid).delete(); } catch (e) { console.warn("copyTick 清空的 link", fUid, e && e.message); } } continue; } // 沒跟任何人了
    // 基金（決定 0182）：整 syncMin 分鐘先把舊的跟單帳戶搬進基金；有單在排隊的每分鐘成交，其他每 syncMin 分鐘掃一次（停損、績效費）
    if (full && Object.keys(link.leads || {}).length) { try { if (await fundMigrate(playCore, fUid, link, snaps)) { const nl = await linkRef(fUid).get(); link = nl.exists ? nl.data() : { nick: link.nick, leads: {} }; } } catch (e) { console.warn("copyTick 搬家", fUid, e && e.message); } }
    if ((link.fl || []).length && (full || link.fq)) { try { await fundTick(playCore, fUid, link, snaps); did.push(fUid); } catch (e) { console.warn("copyTick 基金", fUid, e && e.message); } }
    const leads = link.leads || {}, need = (Object.keys(leads).length || !!link.wait) && (full || !!link.wait || Object.keys(leads).some(uid => leads[uid] !== casCopySig(snaps[uid])));
    if (!need) continue;
    let due = [];
    try {
      const r = await playCore({ uid: fUid, nick: link.nick }, null, {}, ctx => {
        const C = casCopyFix(ctx.w), sigs = {};
        for (const uid of Object.keys(C.f)) { casCopySync(C.f[uid], snaps[uid], ctx.house, ctx.day, ctx.t, undefined, ctx.w); sigs[uid] = casCopySig(snaps[uid]); if (casCopySettleDue(C.f[uid], ctx.day)) due.push(uid); }
        ctx.extraDocs.push([`copyLinks/${fUid}`, linkDoc(ctx.w, link.nick, link, sigs)]);
        return { ok: true };
      });
      if (r && r.ok === false) due = [];
      did.push(fUid);
    } catch (e) { console.warn("copyTick 跟單", fUid, e && e.message); due = []; }
    for (const lUid of due) { try { await copySettle(fUid, lUid, link.nick); } catch (e) { console.warn("copyTick 結抽成", fUid, lUid, e && e.message); } }
    if (due.length) { const w = await walletRef(fUid).get(); if (w.exists) { const fw = casWalletFix(parse(w), taipeiDay(nowMs)); const doc = linkDoc(fw, link.nick, link); await (Object.keys(doc.leads).length || (doc.fl || []).length ? linkRef(fUid).set(doc) : linkRef(fUid).delete()); } }
  }
  if (full) await npcFundTick(nowMs, new Set(leadUids.filter(uid => snaps[uid] && live(snaps[uid]))));
  return did.length ? "調了 " + did.length + " 位" : "沒有要調的";
}
// 旅客買基金（決定 0250）：沒有館友跟、或平常沒動作的基金，有旅客排著單或今天還沒看過才碰一次。done：這一輪已經碰過的
async function npcFundTick(nowMs, done) {
  const [ls, hs] = await Promise.all([db().collection("copyLeads").where("on", "==", true).get(), db().doc("casinoHouse/main").get()]);
  if (!hs.exists) return "";
  const house = parse(hs), day = taipeiDay(nowMs), on = new Map();
  ls.forEach(x => on.set(x.id, (x.data() || {}).nick));
  const uids = new Set([...on.keys(), ...Object.keys((house.npcFund && house.npcFund.q) || {})]);
  let n = 0;
  for (const uid of uids) {
    if (done.has(uid) || !casNpcFundDue(house, uid, day, on.has(uid))) continue;
    try { const s = on.has(uid) ? null : await leadRef(uid).get(); await playCore({ uid, nick: on.get(uid) || (s && s.exists ? s.data().nick : "") }, null, {}, () => ({ ok: true })); n++; }
    catch (e) { console.warn("copyTick 旅客基金", uid, e && e.message); }
  }
  return n ? "旅客基金 " + n + " 檔" : "";
}
// levHolds 的錢包（有留倉單，決定 0172；外資帳戶有排隊單、掛單，決定 0177）：每 syncMin 分鐘碰一次，換匯成交、強平、停損、過夜費照時間順序結算
export async function holdRun(nowMs) {
  if (Math.floor(nowMs / 60000) % NUM.casino.copy.syncMin !== 0) return "";
  const ks = await db().collection("levHolds").get();
  let n = 0, add = 0;
  // 該登記卻沒登記的（登記的規則後來才補上、人又沒再上線，例如 12-24 以前開的保證金帳戶單）：每小時掃一次錢包，碰一下就會登記
  if (Math.floor(nowMs / 60000) % 60 === 0) {
    const had = new Set(ks.docs.map(d => d.id)), day = taipeiDay(nowMs);
    for (const ref of await db().collection("casinoWallets").listDocuments()) { // 只拿名單，一次讀一個，省記憶體（copyTick 是 512 MiB，以前 256 常滿）
      if (had.has(ref.id)) continue;
      try {
        const d = await ref.get(); if (!d.exists) continue;
        if (!casHoldNow(casWalletFix(parse(d), day))) continue;
        const m = await memberOf(d.id);
        if (m) { await playCore({ uid: d.id, nick: m.nick || "" }, null, {}, () => ({ ok: true })); add++; }
      } catch (e) { console.warn("copyTick 補登記", ref.id, e && e.message); }
    }
  }
  for (const d of ks.docs) { try { await playCore({ uid: d.id, nick: (d.data() || {}).nick || "" }, null, {}, () => ({ ok: true })); n++; } catch (e) { console.warn("copyTick 留倉", d.id, e && e.message); } }
  return [n ? "留倉 " + n + " 位" : "", add ? "補登記 " + add + " 位" : ""].filter(Boolean).join("、");
}
export const copyTick = onSchedule({ schedule: "* * * * *", timeZone: "Asia/Taipei", retryCount: 0, timeoutSeconds: 120, memory: "512MiB" }, async () => {
  const now0 = Date.now();
  let fx = ""; try { fx = await fxRun(now0); } catch (e) { console.warn("外匯抓價失敗", e && e.message); } // 外匯每分鐘的匯率（決定 0171）：不另開排程，併在這裡
  let hold = ""; try { hold = await holdRun(now0); } catch (e) { console.warn("留倉掃描失敗", e && e.message); }
  console.log("copyTick", fx, hold, await copyRun(now0));
});
