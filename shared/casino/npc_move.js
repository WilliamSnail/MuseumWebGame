// ================================================================
//  邀正在別桌的旅客（翊文 12-27，決定 0278）：打完那一手、錢結清，才從原桌走到新桌。
//  約定記在 house.npcCas.wait[旅客] = { to, g, host, from, fg, until }：一位只有一筆，所以一次只有一桌能等他。
//  兩張桌子是兩份文件，不在一個交易裡改兩桌：新桌寫約定 → 原桌在手和手之間放人（npcCasFree）→ 新桌下一次動作收人。
//  這支只管記帳和判斷（不碰牌局、不碰錢）；放人、收人寫在各自的牌桌（table.js、holdem.js）。
//  g 是哪一種桌："bj"、"holdem"、"race"。house.npcCas.moved[旅客] = 上次換桌的時間。
// ================================================================
import { NUM } from "../core/config.js";
import { npcCasCanTop, npcCasFix, npcCasTable } from "./npc.js";
import { casWorldLow } from "./book.js";
import { casHouseLevel } from "./wallet.js";
import { npcDayStartMs, npcVisitsToday } from "../npc/spend.js";

const mvBox = o => !!o && typeof o === "object" && !Array.isArray(o);
const mvNum = v => (Number.isFinite(+v) ? +v : 0);
export const NPC_MOVE_GAMES = { bj: "21 點", holdem: "德州", race: "賽馬" };

const mvWaits = house => { const c = house.npcCas; if (!mvBox(c.wait)) c.wait = {}; return c.wait; };
const mvMovedAt = house => { const c = house.npcCas; if (!mvBox(c.moved)) c.moved = {}; return c.moved; };
const mvAtOf = (house, id) => (mvBox(house.npcCas) && mvBox(house.npcCas.at) && mvBox(house.npcCas.at[id]) ? house.npcCas.at[id] : null);
const mvDiving = (house, id, now) => { const d = mvBox(house.npcCoop) && mvBox(house.npcCoop.at) ? house.npcCoop.at[id] : null; return mvBox(d) && mvNum(d.until) + 600000 > now; };

// 還有效的約定；過期的當場刪掉。沒有回 null
export function npcMvWait(house, id, now) {
  if (!mvBox(house.npcCas) || !mvBox(house.npcCas.wait)) return null;
  const w = house.npcCas.wait[id];
  if (!w) return null;
  if (mvBox(w) && mvNum(w.until) > now) return w;
  delete house.npcCas.wait[id];
  return null;
}
// 椅子的記號過期了（跟 npcCasAway 同一條：常客到期就算，別人多給 10 分鐘）：那桌很久沒人碰
const mvOld = (at, id, now) => mvNum(at.until) + (NUM.casino.npcCas.sure.includes(id) ? 0 : 600000) <= now;
// 這位現在在哪（給桌號 pid、g 的人看）：free 沒有椅子｜here 就在這桌｜table 在別桌，可以約｜stale 記號過期、原桌可能還坐著他（照樣邀得到、走得過來，原桌先放人、退錢）｜asked 別人先約了｜mine 這桌約了｜rest 剛換過桌｜dive 在地下｜race 在跑道邊（還不能約，等賽馬那桌接上）
// 過期的賽馬記號當沒有；21 點、德州不行：館友坐著不下注，記號不續，人還在桌上
export function npcMvWhere(house, id, now, pid, g) {
  if (mvDiving(house, id, now)) return "dive";
  const w = npcMvWait(house, id, now);
  if (w) return w.to === pid && w.g === g ? "mine" : "asked";
  const at = mvAtOf(house, id);
  if (!at) return "free";
  if (at.pid === pid && (!at.g || at.g === g)) return "here";
  if (at.pid === "race") return mvOld(at, id, now) ? "free" : "race"; // 跑道邊的沒有籌碼在桌上
  if (mvOld(at, id, now)) return "stale";
  return npcMvRest(house, id, now) > 0 ? "rest" : "table";
}
export const npcMvRest = (house, id, now) => Math.max(0, mvNum(mvBox(house.npcCas) && mvBox(house.npcCas.moved) ? house.npcCas.moved[id] : 0) + NUM.casino.npcCas.move.restMs - now);
// 在別桌、約得動的：[{ id, name, from }]（from 是哪一種桌）。今天次數用完的不列（四位常客不限）
// 條件跟直接邀一樣：今天的行程還在館裡、上牌桌、莊家撐得住（錢到了那桌才看：籌碼還在原桌）
export function npcMvList(house, day, now, list, pid, g, secret, counters) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), out = [];
  if (!C.on || casWorldLow(house, NUM.casino.world)) return out;
  const m = (now - npcDayStartMs(day)) / 60000, level = casHouseLevel(house) === "ok";
  const here = new Set(npcVisitsToday(day, secret || "", list || [], counters || null).filter(v => v.start <= m && m < v.end).map(v => v.id));
  for (const id of Object.keys(c.at)) {
    const n = (list || []).find(x => x && x.id === id);
    if (!n || n.kind === "trace" || !npcCasTable(n) || !here.has(id) || npcMvWhere(house, id, now, pid, g) !== "table") continue;
    if (!(mvNum(n.budget && n.budget.perDay) > 0) || (!level && !npcCasCanTop(house, n))) continue;
    if (!C.sure.includes(id) && mvNum((c.by[id] || {}).n) >= C.perNpcDay) continue;
    out.push({ id, name: n.name, from: c.at[id].g || "" });
  }
  return out;
}
// 灰色那幾位的原因（x 是 npcCasBlocked 的一筆）
export function npcMvOffWhy(house, x, now, pid, g) {
  const w = npcMvWait(house, x.id, now), rest = npcMvRest(house, x.id, now);
  if (w) return Object.assign({}, x, { why: w.to === pid && w.g === g ? "打完這手就過來" : "有人約他了" });
  return rest > 0 && x.why.startsWith("正在別桌") ? Object.assign({}, x, { why: `剛換過桌，${Math.ceil(rest / 60000)} 分鐘後再邀` }) : x;
}
// 不能約的原因（邀的時候回給按的人）；可以約（free、table）回 null
export function npcMvNo(house, id, now, where) {
  if (where === "asked") return "有人約他了";
  if (where === "mine") return "已經約好了，打完這手就過來";
  if (where === "rest") return `他剛換過桌，${Math.ceil(npcMvRest(house, id, now) / 60000)} 分鐘後再邀`;
  return where === "dive" || where === "race" ? "他已經跟別人去玩了" : null;
}
// 約定收掉以後，原桌要再推一下（把「打完去哪」拿掉）：記在 ctx.mvAlso，伺服器照著推
export function npcMvBack(ctx, w) {
  if (w && w.from) (ctx.mvAlso || (ctx.mvAlso = [])).push(...(w.fg ? [w.fg] : ["bj", "holdem"]).map(g => ({ pid: w.from, g })));
}
// 約的人走了、桌子收了：他約的（host 不給＝這桌約的全部）收掉
export function npcMvClear(house, now, pid, g, host) {
  let changed = false;
  for (const [id, w] of npcMvComing(house, now, pid, g)) if (!host || w.host === host) { npcMvDrop(house, id); changed = true; }
  return changed;
}
// 給畫面的「誰要過來」
export const npcMvShow = (house, now, pid, g, list) => npcMvComing(house, now, pid, g).map(([id, w]) => ({ id, name: ((list || []).find(x => x && x.id === id) || {}).name || id, host: w.host, until: w.until }));
// 畫面上寫著要過來、時間到了還沒到的：回他們（old 是桌上原本那份名單）
export const npcMvLate = (old, list, now) => (old || []).filter(x => x.until <= now && !list.some(y => y.id === x.id));
// 寫下約定（叫的人已經查過 npcMvWhere 是 table、也擲過骰了）
export function npcMvBook(house, day, id, now, pid, g, host) {
  npcCasFix(house, day);
  const at = mvAtOf(house, id);
  mvWaits(house)[id] = { to: pid, g, host: host || null, from: at ? at.pid : null, fg: at ? at.g || null : null, until: now + NUM.casino.npcCas.move.waitMs };
}
export function npcMvDrop(house, id) { if (mvBox(house.npcCas) && mvBox(house.npcCas.wait)) delete house.npcCas.wait[id]; }
// 約定的人收回（只有他自己約的那一筆）
export function npcMvCancel(house, id, now, pid, g, host) {
  const w = npcMvWait(house, id, now);
  if (!w || w.to !== pid || w.g !== g || w.host !== host) return false;
  npcMvDrop(house, id);
  return true;
}
// 有人在等「坐在這桌的這一位」嗎：有回約定
export function npcMvLeaving(house, id, now, pid, g) {
  const w = npcMvWait(house, id, now);
  return w && w.from === pid && (!w.fg || w.fg === g) && !(w.to === pid && w.g === g) ? w : null;
}
// 要到這桌來的：[[id, 約定]]，照 id 排
export function npcMvComing(house, now, pid, g) {
  if (!mvBox(house.npcCas) || !mvBox(house.npcCas.wait)) return [];
  return Object.keys(house.npcCas.wait).sort().map(id => [id, npcMvWait(house, id, now)]).filter(([, w]) => w && w.to === pid && w.g === g);
}
// 這桌動過以後，還要推一下哪幾桌 [{ pid, g }]：要到這桌來、原桌還沒放人的那些原桌；從這桌走掉、新桌還沒收的那些新桌。
// g 空的＝舊資料，兩種牌桌都推一下
export function npcMvTouch(house, now, pid, g) {
  const seen = new Map(), add = (p, fg) => { for (const x of fg ? [fg] : ["bj", "holdem"]) seen.set(p + "|" + x, { pid: p, g: x }); };
  for (const [id, w] of npcMvComing(house, now, pid, g)) if (mvAtOf(house, id) && w.from) add(w.from, w.fg);
  if (mvBox(house.npcCas) && mvBox(house.npcCas.wait)) for (const [id, w] of Object.entries(house.npcCas.wait)) if (mvBox(w) && w.from === pid && (!w.fg || w.fg === g) && !mvAtOf(house, id) && mvNum(w.until) > now) add(w.to, w.g);
  return [...seen.values()];
}
// 坐下了：約定收掉、記剛換過桌
export function npcMvDone(house, id, now) {
  npcMvDrop(house, id);
  const m = mvMovedAt(house);
  for (const k of Object.keys(m)) if (mvNum(m[k]) + NUM.casino.npcCas.move.restMs <= now) delete m[k];
  m[id] = now;
}
