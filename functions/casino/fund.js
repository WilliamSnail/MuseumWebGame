// 併帳基金的伺服器（決定 0182、docs/規劃/經濟/帶單併帳基金規劃.md）。規則在 shared/casino/fund.js。
//  持有人的動作（申購、贖回、取消、改停損）和排程的成交都用 playCore 的 opts.also：持有人和帶單者兩個錢包同一個交易，莊家（行情、開盤狀態）是完整的。
//  copyLinks/{uid} 的 fl ＝ 持有的基金（帶單者 uid 的清單）、fq ＝ 有單在排隊：排程每分鐘照 fq 成交，沒有排隊的每 syncMin 分鐘掃一次（停損、績效費、強平）。
import { NUM } from "../shared/core/config.js";
import { casCopyFix, casCopyView } from "../shared/casino/copy.js";
import { CAS_COPY } from "../shared/casino/copy_text.js";
import { casSayView } from "../shared/casino/say.js";
import { casFundLvBusy, casFundLvCancel, casFundLvCfg, casFundLvClose, casFundLvFix, casFundLvOpen, casFundLvRun, casFundLvView } from "../shared/casino/fund_lev.js";
import { casFundCancel, casFundFix, casFundMgrTag, casFundMigrate, casFundName, casFundRed, casFundRun, casFundSetStop, casFundShort, casFundSub, casFundView, casFundWaiting } from "../shared/casino/fund.js";
import { no } from "./core.js";
import { casFundHeld } from "../shared/casino/fund_holders.js";

export const FUND_OPS = ["sub", "red", "cancel", "setStop", "lvOpen", "lvClose", "lvCancel"];
// 舊的動作名（畫面還沒換、舊分頁）接到基金：follow、add → 申購；redeem → 贖回；stop → 全部贖回；redeemCancel → 取消最後一張贖回單
export function fundAlias(d) {
  const x = Object.assign({}, d || {}), op = String(x.op || "");
  if (op === "follow" || op === "add") x.op = "sub";
  else if (op === "redeem") x.op = "red";
  else if (op === "stop") { x.op = "red"; x.all = true; }
  else if (op === "redeemCancel") { x.op = "cancel"; x.last = "red"; }
  return x;
}
// 這個人現在持有的基金（帶單者 uid 清單）和有沒有單在排隊，寫進 copyLinks
export function fundLinkInfo(w) {
  const U = casFundFix(w), M = casFundLvFix(w);
  return { fl: [...new Set(Object.keys(U).concat(Object.keys(M)))], held: casFundHeld(w), fq: casFundWaiting(w) || casFundLvBusy(w) }; // 做高、放空的部位每分鐘要看強平
}
// 清單上每檔基金多的欄位（名字、風險等級、淨值、經理人那一欄：「館友第 N 天」或「開館元老」）
export function fundLeadRow(x, day) {
  return { name: casFundName(x.nick), short: casFundShort(x.nick), risk: x.risk || "RR4", nav: x.nv > 0 ? x.nv : 100, mgrTag: casFundMgrTag(x.born, day), ext: x.ext || 0, say: x.say || null };
}
// 畫面要的 copy 加上基金的欄位。navs：{帶單者 uid: 最新淨值（每單位，1 ＝ 100）}，沒有就用上次知道的
export function fundMerge(copy, ctx, navs) {
  const v = casFundView(ctx.w, ctx.house, uid => (navs && navs[uid]) || 0);
  copy.holds = v.holds; copy.cfg.fund = v.fund;
  copy.lv = casFundLvView(ctx.w); copy.cfg.lv = casFundLvCfg();
  if (copy.lead && v.fundLead) copy.lead = Object.assign(copy.lead, { navs: copy.lead.nav }, v.fundLead, { /* nav 換成現在的淨值（數字），淨值線留在 navs（12-22：自己的基金原本畫不出線） */ name: casFundName(ctx.nick), short: casFundShort(ctx.nick) });
  if (copy.lead) copy.lead.say = casSayView(casCopyFix(ctx.w).lead); // 經理人的話（自己的：沒寫也有，畫輸入框用）
  for (const h of v.holds) { // 舊畫面還在看 follows：基金持有也畫成壹列（錢都在基金裡，所以 chips 0、倍數 1）
    if (copy.follows.some(f => f.uid === h.uid)) continue;
    copy.follows.push({ uid: h.uid, k: 1, real: 1, nick: h.nick, eq: h.value, chips: 0, put: h.put, hwm: h.hwm, paid: h.paid, owe: 0, stop: h.stop, end: false, net: h.value, redeemMax: h.value, rd: null, ret: h.ret, hold: [], lev: [], fund: true });
  }
  return copy;
}
export const fundView = (ctx, navs) => fundMerge(casCopyView(ctx.w, ctx.house), ctx, navs);

// 持有人的動作。play(opts, fn) ＝ playCore 包好的；snap：帶單者的公開快照（copyLeads/{uid}）
//  成交馬上試一次（等開盤的單不會成交，只是排著），兩個錢包同一個交易
export function fundAct(play, me, d, snap, linkOld, view) {
  const uid = String(d.uid || ""), op = String(d.op || "");
  const also = snap && uid !== me.uid ? [{ uid, nick: snap.nick }] : [];
  return play({ also }, ctx => {
    const day = ctx.day, t = ctx.t, nav = snap && snap.nv > 0 ? snap.nv / 100 : 0;
    const r = op === "sub" ? casFundSub(ctx.w, uid, snap, { amt: d.amt, stop: d.stop, ack: d.ack === true, self: uid === me.uid }, day, t)
      : op === "red" ? casFundRed(ctx.w, uid, { amt: d.amt, all: !!d.all }, nav, t, ctx.others[uid], ctx.house)
      : op === "setStop" ? casFundSetStop(ctx.w, uid, d.stop)
      : op === "lvOpen" ? casFundLvOpen(ctx.w, uid, snap, { uid: me.uid, side: d.side, lev: d.lev, margin: d.margin, self: uid === me.uid }, ctx.house, ctx.others[uid] ? casCopyFix(ctx.others[uid]).lead : null, day, t)
      : op === "lvClose" ? casFundLvClose(ctx.w, uid, d.no, t)
      : op === "lvCancel" ? casFundLvCancel(ctx.w, uid, d.no)
      : casFundCancel(ctx.w, uid, d.last === "red" ? lastRed(ctx.w, uid) : d.no);
    if (!r.ok) return no(r);
    const lw = ctx.others[uid];
    if (lw) { casFundRun(ctx.w, lw, uid, ctx.house, day, t); casFundLvRun(ctx.w, lw, uid, me.uid, ctx.house, day, t); ctx.othersDirty[uid] = true; }
    ctx.extraDocs.push([`copyLinks/${me.uid}`, Object.assign({}, linkOld || {}, { nick: me.nick, at: Date.now() }, fundLinkInfo(ctx.w), { leads: (linkOld && linkOld.leads) || {} })]);
    return view(ctx, { lines: r.lines });
  });
}
function lastRed(w, uid) {
  const u = casFundFix(w)[uid], reds = u ? u.q.filter(o => o.k === "red" && !o.auto) : [];
  return reds.length ? reds[reds.length - 1].no : 0;
}

// 排程：這位持有人的基金成交（每分鐘有單在排隊的；其他每 syncMin 分鐘）。回傳還有沒有單在排隊
export async function fundTick(playCore, fUid, link, snaps) {
  const fl = (link.fl || []).filter(uid => snaps[uid] !== undefined);
  if (!fl.length) return null;
  const also = fl.map(uid => ({ uid, nick: (snaps[uid] && snaps[uid].nick) || "" }));
  let pend = false;
  await playCore({ uid: fUid, nick: link.nick }, null, { also }, ctx => {
    for (const uid of fl) {
      const lw = ctx.others[uid];
      if (!lw) continue;
      const r = casFundRun(ctx.w, lw, uid, ctx.house, ctx.day, ctx.t);
      const v = casFundLvRun(ctx.w, lw, uid, fUid, ctx.house, ctx.day, ctx.t);
      ctx.othersDirty[uid] = true;
      if (r.pend || v.pend) pend = true;
    }
    ctx.extraDocs.push([`copyLinks/${fUid}`, Object.assign({}, link, fundLinkInfo(ctx.w), { at: Date.now() })]);
    return { ok: true };
  });
  return pend;
}
// 搬家：舊的跟單帳戶一次搬進基金（NUM.casino.copy.fund.migrate）。搬不了的先設 mig，跟單排程會把外匯單平掉
export async function fundMigrate(playCore, fUid, link, snaps) {
  if (!NUM.casino.copy.fund || !NUM.casino.copy.fund.migrate) return 0;
  let n = 0;
  for (const uid of Object.keys(link.leads || {})) {
    const s = snaps[uid];
    if (!s || !s.on) continue;
    try {
      const r = await playCore({ uid: fUid, nick: link.nick }, null, { also: [{ uid, nick: s.nick }] }, ctx => {
        const lw = ctx.others[uid];
        if (!lw || !casCopyFix(ctx.w).f[uid]) return { ok: false, reason: CAS_COPY.bad };
        const m = casFundMigrate(ctx.w, lw, uid, ctx.house, ctx.day, ctx.t);
        ctx.othersDirty[uid] = true;
        if (m.ok) ctx.extraDocs.push([`copyLinks/${fUid}`, Object.assign({}, link, { leads: Object.fromEntries(Object.entries(link.leads || {}).filter(([k]) => k !== uid)) }, fundLinkInfo(ctx.w), { at: Date.now() })]);
        return { ok: true, moved: !!m.ok };
      });
      if (r && r.moved) n++;
    } catch (e) { console.warn("基金搬家", fUid, uid, e && e.message); }
  }
  return n;
}
