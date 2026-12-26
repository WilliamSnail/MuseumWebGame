// ================================================================
//  旅客走到牌桌旁問「可以坐嗎？」（決定 0241，翊文 12-25：「可以，這是個好方法」）。21 點（table.js）、德州（holdem.js）共用。純函式：只改傳進來的桌子 t、ctx.house、ctx.wallets。
//  誰會來：今天的行程走到賭場那壹站的旅客（npc.js 的 npcCasHere），而且那張桌子現在邀得動（兩種桌子各自給名單 who）。散客沒有名字，不會來。
//  什麼時候：兩手之間。桌上有館友、有空位、沒有人正在問。每 checkMs 看壹次有沒有人想過來（同壹段時間結果都壹樣），問過要隔 gapMs。
//  會不會過來：照個性（ask.p：害羞的很少、大膽的常來），再加跟桌上館友的交情（npcRelBonus）。
//  館友按「好，請坐」才坐下，第壹個按的算邀他的人，規則跟被邀的壹樣；「先不要」他回壹句就走，不扣好感度，今天不再來問桌上這幾位；沒人按，過壹下自己走。
//  存在哪：桌子 t.ask { id, name, line, until, done 說過先不要了 }、t.askNext 最早什麼時候再有人來、t.asked { id: 什麼時候問的 }；
//    錢包 seatAsk { day, off 今天先不要有人來問, no: [說過先不要的旅客] }；莊家 npcCas.asking { id: 問到什麼時候 }（同壹位不會同時在兩桌問）。
//  數字：NUM.casino.npcCas.ask。
// ================================================================
import { NUM } from "../core/config.js";
import { mulberry32, secretKey, secretSeed } from "../core/logic_base.js";
import { npcRelBonus } from "../social/npcrel.js";
import { npcCasCoolLeft, npcCasFix, npcCasHere, npcCasLine, npcCasStyle } from "./npc.js";

const LATE_MS = 3000; // 最後壹秒按的，路上慢壹點也算
const saBox = o => !!o && typeof o === "object" && !Array.isArray(o);
const saCfg = () => NUM.casino.npcCas.ask || {};
const saDice = (t, ctx, id, tag) => mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${id}|seatask|${tag}`, ctx.day))();
// 今天的紀錄（換日就重來）
function saOf(w, day) { return saBox(w && w.seatAsk) && w.seatAsk.day === day ? w.seatAsk : null; }
function saFix(w, day) { const s = saOf(w, day); return s || (w.seatAsk = { day, off: false, no: [] }); }
export const casAskIsOff = (w, day) => !!(saOf(w, day) || {}).off;
// 邀人小視窗要的：我自己關了沒（askOff）、同桌別的館友關了沒（askMate）。壹個人關，整桌都不會有人來
export const casAskInfo = (ctx, uid) => ({ askOff: casAskIsOff(ctx.wallets[uid], ctx.day), askMate: Object.keys(ctx.wallets).some(u => u !== uid && casAskIsOff(ctx.wallets[u], ctx.day)) });
export function casAskOff(t, w, day, off) {
  if (!w) return { ok: false, write: false, reason: "你不在這桌。" };
  saFix(w, day).off = !!off;
  if (off) delete t.ask;
  return { ok: true, askOff: !!off };
}

// 有沒有人想過來。o：{ humans 桌上館友的 uid, free 還坐得下, who() 這桌現在邀得動誰 }。回傳有沒有改
export function casAskTry(t, ctx, now, o) {
  const C = saCfg(), list = Array.isArray(ctx.npcList) ? ctx.npcList : [];
  if (!C.on || t.ask || !o.free || !o.humans.length || !list.length || now < (t.askNext || 0)) return false;
  const ws = o.humans.map(u => ctx.wallets && ctx.wallets[u]).filter(Boolean), mine = ws.map(w => saOf(w, ctx.day)).filter(Boolean);
  if (mine.some(s => s.off)) return false;
  const here = npcCasHere(ctx.day, now, ctx.secret || "", list, ctx.counters || null); if (!here.size) return false;
  const c = npcCasFix(ctx.house, ctx.day), busy = saBox(c.asking) ? c.asking : {}, slot = Math.floor(now / C.checkMs);
  const can = x => here.has(x.id) && !o.humans.some(u => npcCasCoolLeft(ctx.house, ctx.day, u, x.id, now) > 0) /* 剛拒絕過桌上某位的邀請：不會馬上自己走過來 */ && !(busy[x.id] > now) && !mine.some(s => (s.no || []).includes(x.id)) && !(now - ((t.asked || {})[x.id] || 0) < C.againMs);
  const come = o.who().filter(can).sort((a, b) => saDice(t, ctx, a.id, slot + "|order") - saDice(t, ctx, b.id, slot + "|order"))
    .find(x => saDice(t, ctx, x.id, slot) * 100 < (C.p[npcCasStyle(list.find(n => n && n.id === x.id))] || 0) + Math.max(0, ...ws.map(w => npcRelBonus(w, x.id))));
  if (!come) return false;
  t.ask = { id: come.id, name: come.name, line: saLine(t, ctx, come.id, "ask", now), until: now + C.showMs };
  t.asked = Object.assign(Object.fromEntries(Object.entries(t.asked || {}).filter(([, at]) => now - at < C.againMs)), { [come.id]: now });
  t.askNext = now + C.showMs + saGap(t, ctx, come.id, now);
  c.asking = Object.assign(Object.fromEntries(Object.entries(busy).filter(([, until]) => until > now)), { [come.id]: t.ask.until + LATE_MS });
  return true;
}
const saGap = (t, ctx, id, now) => { const [a, b] = saCfg().gapMs; return a + Math.floor(saDice(t, ctx, id, now + "|gap") * (b - a + 1)); };
const saLine = (t, ctx, id, kind, now) => npcCasLine(ctx.npcList.find(n => n && n.id === id), kind, secretKey(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${id}|${kind}|${now}`, ctx.day));
// 時間到了沒人理他：自己走開。回傳有沒有改
export function casAskEnd(t, now) { if (!t.ask || now < t.ask.until + LATE_MS) return false; delete t.ask; return true; }

// 館友 uid 按了。sit()：讓他坐下（那張桌子自己的邀請，不用再問他答不答應），回傳跟邀請壹樣
export function casAskAnswer(t, ctx, uid, humans, id, yes, now, sit) {
  const a = t.ask;
  if (!a || a.id !== id || a.done) return { ok: false, write: false, late: true, reason: t.seats["n~" + id] || t.seats["npc:" + id] ? "已經有人請他坐了。" : "他已經走開了。" };
  if (yes) {
    const r = sit();
    if (r.ok) { delete t.ask; return { ok: true, sat: true, name: r.name }; }
    if (r.mine) return Object.assign({ write: false }, r); // 只是按的人自己的緣故：他還站著，別人可以請
    delete t.ask; return r; // 他坐不下（被別桌請走、滿了、要走了）：卡收掉，要寫得進去
  }
  for (const u of humans) { const w = ctx.wallets && ctx.wallets[u]; if (w) { const s = saFix(w, ctx.day); if (!s.no.includes(id)) s.no.push(id); } }
  t.ask = { id, name: a.name, line: saLine(t, ctx, id, "askno", now), until: now + saCfg().byeMs, done: true };
  return { ok: true, sat: false };
}
// 給畫面看的（坐滿了、時間過了就沒有）
export const casAskView = (t, now, full) => (t.ask && !full && now < t.ask.until ? Object.assign({}, t.ask) : null);
