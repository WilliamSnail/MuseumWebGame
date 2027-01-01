// ================================================================
//  Hamachi 賭場：館友同桌（第二階段，決定 0040）。純函式：只改傳進來的 t（牌桌）和錢包，亂數走 RNG。
//  1–4 人同一張桌、同一副牌（每一局洗一副新的 52 張）、同一個莊家；各下各的注，照入座的順序輪流要牌；
//  有時間限制：下注 NUM.casino.betMs、輪到你 turnMs、看結果 resultMs。時間到、斷線都當停牌（伺服器沒有計時器，
//  畫面到時間會叫 tick，casTAdvance 照時間往下走；很久沒人叫，下次一碰就補完）。
//  誰的牌別人看得到（跟真的賭桌一樣）；莊家的底牌結算才給；理智低的人看到的牌是假的（看的人自己的理智，結算翻回真的）。
//  離桌不影響別人：下注前離桌退注；打牌中離桌，這一手當停牌、照樣結算（錢進他的錢包），別人照常打。
//  牌桌（t）：{ v, pid, rid, round, phase: "bet"｜"play"｜"result", deadline, seq, seats: { uid: 座位 }, order: [uid…], dealer, deck, turn }
//  座位：{ uid, nick, bet, cards, st: "idle"｜"bet"｜"play"｜"stand"｜"done", san, bonusPct, allin, out, gone, idle, timedOut }
//  ctx：{ wallets: { uid: 錢包 }, house, day }（會改）。邀 NPC 的桌子還要 ctx.secret、ctx.npcList、ctx.counters（NPC 名單、全館進度），NPC 說的話寫進 ctx.says（陣列，伺服器之後推進聊天）。
//  NPC 座位（11-14，決定 0080，規則在 shared/casino/npc.js）：uid 是 "n~NPC的id"，座位多 npc：{ id, style, host 帶他來的館友, until 待到哪個毫秒, said 這局說了幾句 }；
//    沒有錢包：注從已知世界出、賠付回已知世界；下注、要牌、停牌都由伺服器馬上替他做，不等計時；館友先下注他才下注（桌上只有 NPC 時不開局）。
// ================================================================
import { NUM } from "../core/config.js";
import { CAS_TEXT } from "./text.js";
import { casBetCheck, casCanSplit, casDealerPlay, casHand, casHandsOf, casPair, casPlay, casPoint, casScore, casShown, casShuffle } from "./core.js";
import { srvSecret } from "../core/logic_base.js";
import { casBetMax, casPayLeft, casSettle, casSplitOk, casWinTickets } from "./wallet.js";
import { mulberry32, secretKey, secretSeed } from "../core/logic_base.js";
import { nwPoke, nwPokeKind } from "../world/core.js";
import { npcCasAccept, npcCasAsk, npcCasAway, npcCasBlocked, npcCasBet, npcCasChance, npcCasCool, npcCasCoolLeft, npcCasFix, casCatchOk, casStreak, npcCasFree, npcCasFresh, npcCasHit, npcCasPlayKey, npcCasInvitable, npcCasKeep, npcCasLate, npcCasLeaveWhy, npcCasLine, npcCasOwnLine, npcCasPay, npcCasRefund, npcCasRoll, npcCasSpare, npcCasStyle, npcCasTake, npcCasTold, npcCasTopNews, npcCasUp } from "./npc.js";
import { casCut, npcReplyCands } from "./npc_reply.js";
import { npcMvBook, npcMvBack, npcMvCancel, npcMvClear, npcMvComing, npcMvDone, npcMvDrop, npcMvLate, npcMvLeaving, npcMvList, npcMvNo, npcMvOffWhy, npcMvShow, npcMvWait, npcMvWhere, NPC_MOVE_GAMES } from "./npc_move.js";
import { casAskAnswer, casAskEnd, casAskTry, casAskView } from "./seat_ask.js";
import { casYield, casYieldAsk, casYieldFull, casYieldOff, casYieldRun, casYieldSeen, casYieldView } from "./seat_yield.js";
import { npcCardBand } from "../npc/card.js";
import { npcRelBonus, npcRelTogether, npcRelTravelerAdd } from "../social/npcrel.js";

export const CAS_QUICK = ["加油", "好牌", "莊家別爆", "再來壹把", "我不行了", "運氣來了"]; // 快速短句（自由打字另外走 cleanSay）

export function casTNew({ pid, now }) {
  return { v: 1, pid, rid: `${pid}:0`, round: 0, phase: "bet", deadline: now + NUM.casino.betMs, seq: 0, seats: {}, order: [], dealer: [], deck: [], turn: null, askNext: now + NUM.casino.npcCas.ask.firstMs };
}
const casTSeatNew = (uid, nick) => ({ uid, nick, bet: 0, cards: [], st: "idle", san: 99, bonusPct: 0, allin: false, out: null, gone: false, idle: 0, timedOut: false });
export const casTSeats = t => t.order.map(id => t.seats[id]).filter(Boolean);
const casTBettors = t => casTSeats(t).filter(s => s.bet > 0);
const casTHumanBet = t => casTSeats(t).some(s => !s.npc && s.bet > 0);
const npcOf = (ctx, s) => (Array.isArray(ctx.npcList) ? ctx.npcList.find(x => x && x.id === s.npc.id) : null) || { id: s.npc.id, name: s.nick };
// 這位 NPC 說壹句（種子含祕密：同壹局同壹種不會每次都壹樣）
function npcSay(t, ctx, s, kind, tag) {
  const text = (kind === "leave" && npcCasOwnLine(ctx.house, ctx.day, npcOf(ctx, s))) || npcCasLine(npcOf(ctx, s), kind, secretKey(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.rid}|${kind}|${tag == null ? s.npc.said : tag}`, ctx.day), s.npc.recent, casTWords(t));
  if (text && Array.isArray(ctx.says)) { casCut(text).forEach(part => ctx.says.push({ by: s.uid, name: s.nick, npc: true, text: part })); s.npc.said++; npcHeard(s, text); casTWords(t).push(text); casTReply(t, ctx, s, text); }
  return text;
}
// 個性使出來的那壹下說壹句（決定 0259，旅客檔 casino.quirk）。只看桌上看得到的
function casTQuirk(t, ctx, s, kind) {
  const q = (npcOf(ctx, s).casino || {}).quirk, pool = q && Array.isArray(q[kind]) ? q[kind] : [], r = mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.rid}|quirk|${kind}`, ctx.day));
  if (!pool.length || r() * 100 >= NUM.casino.holdem.say.p.quirk || !Array.isArray(ctx.says)) return;
  const fresh = pool.filter(x => !(s.npc.recent || []).includes(x)), from = fresh.length ? fresh : pool.filter(x => x !== (s.npc.recent || []).slice(-1)[0]), text = (from.length ? from : pool)[Math.floor(r() * (from.length || pool.length))];
  casCut(text).forEach(part => ctx.says.push({ by: s.uid, name: s.nick, npc: true, text: part })); npcHeard(s, text); casTWords(t).push(text);
}
// 結算那壹批說滿了沒（say.table 句）：泡泡壹句壹句冒，太多會蓋掉輸贏
const casTFull = ctx => ctx.talkFrom != null && ctx.says.length - ctx.talkFrom >= NUM.casino.npcCas.say.table;
// 這一局說出口的話（口頭禪一局一次）
function casTWords(t) { if (!t.words || t.words.rid !== t.rid) t.words = { rid: t.rid, list: [] }; return t.words.list; }
// 記下他最近說過的（下次先說沒說過的）
function npcHeard(s, text) { s.npc.recent = (Array.isArray(s.npc.recent) ? s.npc.recent : []).concat(text).slice(-NUM.casino.npcCas.say.recent); }
// 打牌當中（決定 0255）：館友要牌、停牌、爆掉，或莊家亮 A、10 點，同桌壹位旅客可能說壹句。只看桌上看得到的；不佔他結算的句數，壹局全桌最多 say.live.max 句
function casTLive(t, ctx, kind) {
  const C = NUM.casino.npcCas.say.live;
  if (!t.live || t.live.rid !== t.rid) t.live = { rid: t.rid, n: 0 };
  const can = casTSeats(t).filter(s => s.npc && !s.gone);
  if (t.live.n >= C.max || !can.length) return;
  const pct = C[kind] * (can.length === 1 ? C.alone : 1); // 只有壹位旅客時少說壹點
  const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${t.rid}|live|${kind}|${t.seq}`, ctx.day));
  if (rnd() * 100 >= pct) return;
  const s = can[Math.floor(rnd() * can.length)], said = s.npc.said;
  if (npcSay(t, ctx, s, kind, "live" + t.seq)) { s.npc.said = said; t.live.n++; }
}
// 同桌的旅客聽到那句要不要接：一局最多 reply.perRound 次；接的那句還可以被回一次（一來一回），不佔他原本的說話句數
function casTReply(t, ctx, s, text, depth = 0) {
  const C = NUM.casino.npcCas.say.reply;
  if (!t.replied || t.replied.rid !== t.rid) t.replied = { rid: t.rid, n: 0 };
  if (t.replied.n >= C.perRound || depth >= C.depth || casTFull(ctx)) return;
  const can = npcReplyCands(casTSeats(t).filter(x => x.npc && x !== s && !x.gone), s.npc.id, text, ctx.npcList);
  if (!can.length) return;
  const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${t.rid}|reply|${s.uid}|${text}`, ctx.day));
  if (rnd() * 100 >= C.p) return;
  const [x, say] = can[Math.floor(rnd() * can.length)], back = npcCasFresh(say.filter(y => casCatchOk(y, casTWords(t))), x.npc.recent, rnd());
  if (!back) return;
  casTWords(t).push(back);
  casCut(back).forEach(part => ctx.says.push({ by: x.uid, name: x.nick, npc: true, re: true, text: part }));
  t.replied.n++; npcHeard(x, back);
  casTReply(t, ctx, x, back, depth + 1);
}
// NPC 走（說離開的話、退還沒打的注、從座位和「在賭場」名單拿掉）。reason 只記在回傳，不影響錢
function casTNpcGo(t, ctx, s, reason) {
  if (s.bet > 0 && s.out == null) { npcCasRefund(ctx.house, s.npc.id, s.bet); s.bet = 0; }
  if (reason !== "silent") npcSay(t, ctx, s, "leave", reason);
  delete t.seats[s.uid];
  t.order = t.order.filter(x => x !== s.uid);
  npcCasFree(ctx.house, s.npc.id, t.pid);
  t.seq++;
}
// 這桌旅客還沒結算的注先佔住全館今天的額度（最多輸贏兩倍）；照座位重算，叫幾次都壹樣

export function casTSit(t, uid, nick, ctx, now) {
  if (t.seats[uid]) { t.seats[uid].gone = false; t.seats[uid].nick = nick; return { ok: true, again: true }; }
  // 坐滿了（排隊的也算）：有旅客就讓位（決定 0246）。沒給 ctx 的不排
  if (casYieldFull(t, NUM.casino.seats)) {
    if (!ctx) return { ok: false, reason: "這桌坐滿了。" };
    const r = casYieldAsk(t, ctYield(t, ctx), ctx, uid, nick, null, now, t.phase !== "play");
    casTComingTrim(t, ctx, now);
    return r;
  }
  ctSeat(t, uid, nick);
  casTComingTrim(t, ctx, now);
  return { ok: true };
}
function ctSeat(t, uid, nick) { t.seats[uid] = casTSeatNew(uid, nick); t.order.push(uid); }
// 讓位給館友要用的（seat_yield.js）
const ctYield = (t, ctx) => ({
  seats: NUM.casino.seats,
  npcs: () => casTSeats(t).filter(s => s.npc),
  check: () => null,
  sit: q => { ctSeat(t, q.uid, q.nick); const w = ctx.wallets[q.uid]; if (w) w.tablePid = t.pid; t.seq++; },
  go: (s, line) => { casTNpcGo(t, ctx, s, "silent"); if (Array.isArray(ctx.says)) ctx.says.push({ by: s.uid, name: s.nick, npc: true, text: line }); },
  // 兩手之間：打牌中離桌、已經結算的空座位先收掉
  tidy: () => { if (t.phase === "play") return; for (const s of casTSeats(t)) if (s.gone) { delete t.seats[s.uid]; t.order = t.order.filter(x => x !== s.uid); t.seq++; } },
});
// 「不等了」
export const casTStillWait = (t, uid, now) => (casYieldSeen(t, uid, now) ? { ok: true } : { ok: true, write: false });
export const casTUnwait = (t, uid) => (casYieldOff(t, uid) ? { ok: true } : { ok: true, write: false });
// 下注：扣錢包（ctx.wallets[uid]）。人都下好了就馬上發牌。info：{ san, bonusPct }（伺服器從存檔讀的）
export function casTBet(t, uid, text, info, ctx, now) {
  const s = t.seats[uid], w = ctx.wallets[uid];
  if (!s || !w) return { ok: false, mine: true, reason: "你不在這桌" };
  if (t.phase !== "bet") return { ok: false, reason: "這局已經開始了，等下一局" };
  if (s.bet > 0) return { ok: false, reason: "你已經下注了" };
  const hs = ctx.house, left = hs ? casPayLeft(hs, ctx.day) : Infinity, top = hs ? Math.min(casBetMax(hs), left === Infinity ? Infinity : Math.floor(left / NUM.casino.risk.betMult)) : Infinity;
  if (hs && (left <= 0 || top < NUM.casino.minBet)) return { ok: false, gag: true, reason: CAS_TEXT.payCapDone };
  const chk = casBetCheck(text, w.chips, top);
  if (!chk.ok) return { ok: false, gag: true, reason: chk.line };
  s.allin = chk.bet === w.chips;
  w.chips -= chk.bet;
  w.tablePid = t.pid;
  Object.assign(s, { bet: chk.bet, st: "bet", san: Number.isFinite(info.san) ? info.san : 99, bonusPct: info.bonusPct || 0, idle: 0 });
  t.seq++;
  casTNpcBets(t, ctx, now);
  if (casTSeats(t).every(x => x.bet > 0)) casTDeal(t, ctx, now);
  casYieldRun(t, ctYield(t, ctx), ctx, now, false);
  return { ok: true };
}
// 有館友下了注，桌上的 NPC 才跟著下（下注階段、還沒下的）：該走的先走（時間到、額度用完），下不了注也走。不發牌（叫的人自己看是不是都下好了）
function casTNpcBets(t, ctx, now) {
  casTNpcLeave(t, ctx, now); // 別桌約走的：下注之前就走
  if (t.phase !== "bet" || !casTHumanBet(t)) return;
  for (const s of casTSeats(t)) {
    if (!s.npc || s.bet > 0) continue;
    if (s.npc.late && !npcCasKeep(ctx.house, ctx.day, s.npc.id, t.pid, s.npc.host, now, "bj")) { casTNpcGo(t, ctx, s, "silent"); continue; }
    const n = npcOf(ctx, s); if (npcCasTopNews(ctx.house, ctx.day, n)) { npcSay(t, ctx, s, "broke", "top"); npcSay(t, ctx, s, "again", "top"); npcCasTold(ctx.house, ctx.day, n.id); }
    const why = npcCasLeaveWhy(ctx.house, ctx.day, n, s.npc.until, now);
    if (why) { casTNpcGo(t, ctx, s, why); continue; }
    const P = NUM.casino.npcCas.play[s.npc.play], mult = P && P.bet ? (s.npc.tilt && P.bet.tilt) || P.bet.mult || 1 : 1;
    const bet = npcCasBet(n, ctx.house, ctx.day, mult), got = bet > 0 ? npcCasTake(ctx.house, s.npc.id, bet) : 0;
    if (got <= 0) { casTNpcGo(t, ctx, s, "loss"); continue; }
    Object.assign(s, { bet: got, st: "bet", idle: 0 });
    if (s.npc.tilt && P && P.bet && P.bet.tilt) casTQuirk(t, ctx, s, "tilt"); // 賭氣加大注的那壹局
    if (s.npc.first) { s.npc.first = false; if (mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.rid}|first`, ctx.day))() < 0.5) npcSay(t, ctx, s, "sit"); }
  }
}
// 發牌：每位下了注的人兩張、莊家兩張（[0] 底牌、[1] 明牌）。前兩張 21 點的自動停牌
export function casTDeal(t, ctx, now) {
  const bet = casTBettors(t);
  if (!bet.length) return false;
  t.deck = casShuffle();
  if (srvSecret()) t.ws = 1; else delete t.ws; // 這一局看牌用哪種抽法（casWarpCard）：打到一半的局不換
  t.dealer = [];
  t.slow = [];
  for (const s of bet) s.cards = [t.deck.pop()];
  t.dealer.push(t.deck.pop());
  for (const s of bet) { s.cards.push(t.deck.pop()); s.st = casHand(s.cards).total === 21 ? "stand" : "play"; }
  t.dealer.push(t.deck.pop());
  for (const s of casTSeats(t)) if (!s.bet) s.idle++;
  t.phase = "play";
  t.turn = null;
  t.deadline = now + NUM.casino.turnMs;
  t.seq++;
  if (npcCasUp(t.dealer) >= 10) casTLive(t, ctx, "dealerHigh"); // 只看明牌
  casTNextTurn(t, ctx, now, null);
  return true;
}
// 看的人 me 眼裡 s 的第一手（理智低會看錯牌，只有打牌中）
const casTSeen = (t, me, s) => casShown(s.cards, `${t.rid}:${me.uid}:${s.uid}`, me.san, false, t.ws);
// 輪到下一位（from 之後第一個還在要牌的）；沒有了就莊家補牌、結算
function casTNextTurn(t, ctx, now, from) {
  const seats = casTSeats(t).filter(s => s.bet > 0);
  let i = from ? seats.findIndex(s => s.uid === from) : -1;
  const k0 = t.npcK | 0; // 這次旅客做了哪幾下：停多久加回倒數
  for (let guard = 0; guard < 8; guard++) {
    const next = seats.slice(i + 1).find(s => s.st === "play");
    if (!next) break;
    if (!next.npc) { next.canSplit = casSplitOk(next, "cards", ctx.wallets[next.uid], ctx.house, ctx.day, casTSeen(t, next, next)); t.turn = next.uid; t.deadline = now + NUM.casino.turnMs + casTPace(t, k0); return; }
    casTNpcPlay(t, ctx, next); // NPC 不等計時：馬上打完
    i = seats.indexOf(next);
  }
  casTFinish(t, ctx, now);
  t.deadline += casTPace(t, k0);
}
// 旅客做決定前停壹下（翊文 12-27；跟德州壹樣）：t.slow 是這局旅客的每壹下 { k 第幾下, uid, n 做之前幾張, total 做之前幾點, think 停多久 }，畫面照著壹下壹下演。
// 停多久只看他自己攤在桌上的點數、是誰、亂數；不看牌堆和莊家的底牌
function casTThink(t, ctx, s) {
  const C = NUM.casino.think, total = casHand(s.cards).total, k = (t.npcK = (t.npcK | 0) + 1);
  const [a, b] = total >= C.hardFrom && total <= C.hardTo ? C.hard : C.easy, r = mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|think|${s.uid}|${k}`, ctx.day))();
  (t.slow || (t.slow = [])).push({ k, uid: s.uid, n: s.cards.length, total, think: Math.round((a + (b - a) * r) * (C.who[s.npc.id] || 1)) });
}
// k0 之後那幾下加起來停多久；超過上限就壹起等比例縮短
function casTPace(t, k0) {
  const list = (t.slow || []).filter(x => x.k > k0), sum = list.reduce((n, x) => n + x.think, 0), most = NUM.casino.think.most;
  if (sum <= most) return sum;
  list.forEach(x => { x.think = Math.floor((x.think * most) / sum); });
  return list.reduce((n, x) => n + x.think, 0);
}
// NPC 打這壹手：照他的打法要牌，直到停牌、爆牌、五張過關、二十壹點
function casTNpcPlay(t, ctx, s) {
  const up = npcCasUp(t.dealer), style = s.npc.style || npcCasStyle(npcOf(ctx, s)), P = NUM.casino.npcCas.play[s.npc.play], seen = {};
  for (const o of casTSeats(t)) if (o !== s && o.npc && o.npc.play) seen[o.npc.play] = { hit: o.cards.length > 2 }; // 看得到的：他這局要過牌
  let quirk = "";
  for (let k = 0; k < 6 && s.st === "play"; k++) {
    const before = casHand(s.cards).total;
    casTThink(t, ctx, s);
    if (npcCasHit(style, s.cards, up, P, seen) && t.deck.length) {
      if (before >= 17) quirk = "hit17";
      else if (P && P.bj && before >= (P.bj.standFrom || 99) && Object.keys(P.bj.follow || {}).some(x => seen[x] && seen[x].hit)) quirk = "follow";
      s.cards.push(t.deck.pop());
      const h = casHand(s.cards);
      if (h.bust) s.st = "done"; else if (h.charlie || h.total === 21) s.st = "stand";
    } else { s.st = "stand"; if (P && P.bj && P.bj.wrongStand && before >= 12 && before <= 15) quirk = "stand"; }
  }
  if (s.st === "play") s.st = "stand";
  if (quirk) casTQuirk(t, ctx, s, quirk);
  t.seq++;
}
// 要牌、停牌。seq 要是最新的（連點兩下第二下會被擋）
export function casTAct(t, uid, act, seq, ctx, now) {
  const s = t.seats[uid];
  if (!s) return { ok: false, mine: true, reason: "你不在這桌" };
  if (t.phase !== "play") return { ok: false, reason: "現在不是打牌的時候" };
  if (t.turn !== uid || s.st !== "play") return { ok: false, reason: "還沒輪到你" };
  if (seq !== t.seq) return { ok: false, reason: "畫面不是最新的，再看壹下" };
  if (act !== "hit" && act !== "stand" && act !== "split") return { ok: false, reason: "要加牌還是不要？" };
  if (act === "split") {
    const w = ctx.wallets[uid];
    if (!casSplitOk(s, "cards", w, ctx.house, ctx.day, casTSeen(t, s, s))) return { ok: false, reason: "這手不能拆" };
    if (!casPair(s.cards)) { s.noSplit = true; t.seq++; return { ok: false, reason: "看錯了" }; } // 看起來是一對、其實不是（決定 0307）：不扣籌碼、倒數照舊
    w.chips -= s.bet; // 同一個交易扣錢；重送的 seq 是舊的，上面就擋掉了
  }
  t.seq++;
  const i = s.split ? s.at : 0;
  if (casPlay(s, "cards", t.deck, act)) s.st = !s.split && casHand(s.cards).bust ? "done" : "stand";
  if (act !== "split") casTLive(t, ctx, act === "stand" ? "youStand" : casHand(casHandsOf(s, "cards")[i]).bust ? "youBust" : "youHit");
  if (s.st !== "play") casTNextTurn(t, ctx, now, uid);
  else t.deadline = now + NUM.casino.turnMs; // 還在要牌：時間重算
  return { ok: true };
}
// 離桌（離開隊伍之前叫）。回傳 { ok, refund }
export function casTLeave(t, uid, ctx, now) {
  const s = t.seats[uid], w = ctx.wallets[uid];
  if (casYieldOff(t, uid) && w) w.tablePid = null;
  if (ctx.house && npcMvClear(ctx.house, now, t.pid, "bj", uid)) casTComing(t, ctx, now); // 約人的走了：他約的取消
  if (!s) return { ok: true, nothing: true };
  let refund = 0;
  if (t.phase === "bet" && s.bet > 0) { refund = s.bet; if (w) w.chips += refund; }
  if (w) w.tablePid = null;
  if (t.phase === "play" && s.bet > 0 && s.out == null) {
    s.gone = true; // 這一手當停牌，結算照常（錢進他的錢包，結算後座位才拿掉）
    if (s.st === "play") { while (!casPlay(s, "cards", t.deck, "stand")); s.st = "stand"; if (t.turn === uid) casTNextTurn(t, ctx, now, uid); }
    t.seq++;
    return { ok: true, refund, stays: true };
  }
  delete t.seats[uid];
  t.order = t.order.filter(x => x !== uid);
  if (t.turn === uid) t.turn = null;
  t.seq++;
  casTNpcSweep(t, ctx);
  casYieldRun(t, ctYield(t, ctx), ctx, now, false); // 空出位子：先給排隊的
  if (t.phase === "bet" && t.order.length && casTHumanBet(t) && casTSeats(t).every(x => x.bet > 0)) casTDeal(t, ctx, now);
  return { ok: true, refund };
}
// 全部打完：莊家補牌（人都爆了或五張過關就不用補）、算輸贏、派彩進每個人的錢包
export function casTFinish(t, ctx, now) {
  const bet = casTBettors(t);
  if (bet.some(s => casHandsOf(s, "cards").some(c => { const h = casHand(c); return !h.bust && !h.charlie; }))) casDealerPlay(t.dealer, t.deck);
  const withOthers = bet.filter(s => !s.npc).length > 1; // 跟館友同桌（成就「同桌壹夜」；跟 NPC 同桌不算）
  for (const s of bet) {
    const o = casScore(s, "cards", t.dealer, s.bonusPct);
    if (s.npc && s.npc.play && o.kind !== "push") s.npc.tilt = o.kind === "lose" && !s.npc.tilt; // 賭氣只有下壹局，贏了、或賭完壹次就退回平常（決定 0259）
    if (s.npc) { npcCasPay(ctx.house, ctx.day, s.npc.id, s.bet, s.out); nwPoke(ctx.house, ctx.day, s.npc.host, s.npc.id, nwPokeKind(s.out)); continue; } // NPC：賠付回他的存款
    const w = ctx.wallets[s.uid];
    if (w) {
      const r = casSettle(w, ctx.house, { bet: s.bet, split: s.split, out: s.out, outs: s.outs, allin: s.allin, settled: false }, { day: ctx.day, withOthers });
      s.ach = r.ach || [];
      s.ticket = !!(r.ok && casWinTickets(w, s));
    }
  }
  npcRelTogether(ctx, bet); // 旅客的好感度：壹起打滿幾手
  t.phase = "result";
  t.turn = null;
  t.deadline = now + NUM.casino.resultMs;
  t.seq++;
  casTNpcSpeak(t, ctx, bet);
  (ctx.says || []).forEach(x => { if (x.end == null) x.end = t.round; }); // 這一步結算了第幾局：畫面演完那局才放這些話
  ctAsk(t, ctx, now);
}
// 結算後 NPC 說話（壹位最多 say.cap 句、全桌最多 say.table 句，種子決定說幾句、說不說）：大家先各說自己的輸贏，有空位才替別人喝采。接話緊跟在他接的那句後面
function casTNpcSpeak(t, ctx, bet) {
  const C = NUM.casino.npcCas.say;
  ctx.talkFrom = Array.isArray(ctx.says) ? ctx.says.length : 0;
  const who = bet.filter(s => s.npc && t.seats[s.uid] && s.out).map(s => {
    const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.rid}|speak`, ctx.day));
    return { s, rnd, cap: Math.min(C.cap, 1 + (rnd() * 100 < C.pTwo ? 1 : 0)) };
  });
  casTNotice(t, ctx, bet);
  for (const { s, rnd, cap } of who) {
    const k = s.out.kind, own = k === "blackjack" ? "bj" : k === "win" || k === "charlie" ? "win" : k === "push" ? "push" : s.out.why === "bust" ? "bust" : "lose";
    if (!casTFull(ctx) && s.npc.said < cap && rnd() * 100 < C.pSelf) npcSay(t, ctx, s, own);
  }
  for (const { s, rnd, cap } of who) if (!casTFull(ctx) && s.npc.said < cap && bet.some(x => x.uid !== s.uid && x.out && ["win", "blackjack", "charlie"].includes(x.out.kind)) && rnd() * 100 < C.pCheer) npcSay(t, ctx, s, "cheer");
  delete ctx.talkFrom;
}
// 注意到你（決定 0255）：這張桌子連贏、連輸，或黑傑克、五張過關（畫面上的大贏），同桌壹位旅客先說壹句。壹局只挑壹位館友
function casTNotice(t, ctx, bet) {
  let said = false;
  for (const s of bet) {
    if (s.npc || !t.seats[s.uid] || !s.out) continue;
    const k = s.out.kind, kind = casStreak(s, k === "lose" ? -1 : k === "push" ? 0 : 1, k === "blackjack" || k === "charlie"), can = casTSeats(t).filter(x => x.npc && !x.gone);
    if (!kind || said || s.gone || !can.length) continue;
    const x = can[Math.floor(mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.rid}|notice|${s.uid}`, ctx.day))() * can.length)], n = x.npc.said;
    said = !!npcSay(t, ctx, x, kind, "notice"); x.npc.said = n;
  }
}
// 看結果的時間到了：下一局（走掉的座位拿掉）
function casTNextRound(t, ctx, now, real = now) {
  for (const s of casTSeats(t)) if (s.gone) { delete t.seats[s.uid]; t.order = t.order.filter(x => x !== s.uid); }
  for (const s of casTSeats(t)) { Object.assign(s, { bet: 0, cards: [], st: "idle", out: null, allin: false, timedOut: false, ach: null, ticket: false }); delete s.split; delete s.at; delete s.outs; delete s.canSplit; delete s.noSplit; if (s.npc) s.npc.said = 0; }
  t.dealer = []; t.deck = []; t.turn = null;
  t.round++; t.rid = `${t.pid}:${t.round}`;
  t.phase = "bet"; t.deadline = now + NUM.casino.betMs; t.seq++;
  casTNpcSweep(t, ctx); // 帶他來的館友走了、沒有人了，NPC 也走（時間到、額度用完的，等他下注的那刻自己走）
  casYieldRun(t, ctYield(t, ctx), ctx, real, true); // 下壹局開始前：旅客讓位給排隊的館友。補跑換局時 now 是回推的時間，「回報夠不夠新」要用真正的現在（real）
}
// 帶 NPC 來的館友不在座位上（或沒有人了）：NPC 走。只在不是打牌的時候（打牌中不動座位）；下注階段還沒有館友下注，NPC 先下的注退回去
function casTNpcSweep(t, ctx) {
  if (t.phase === "play") return;
  for (const s of casTSeats(t)) { const h = s.npc && t.seats[s.npc.host]; if (s.npc && (!h || h.gone)) casTNpcGo(t, ctx, s, "host"); }
  if (t.phase === "bet" && !casTHumanBet(t)) for (const s of casTSeats(t)) if (s.npc && s.bet > 0) { npcCasRefund(ctx.house, s.npc.id, s.bet); Object.assign(s, { bet: 0, st: "idle" }); t.seq++; }
}
// 桌子收了、隊伍解散：還沒結算的 NPC 注退回已知世界，NPC 全部從「在賭場」名單拿掉（不說話）
export function casTNpcDrop(t, ctx) {
  delete t.yield; delete t.coming;
  if (ctx.house) npcMvClear(ctx.house, ctx.now || 0, t.pid, "bj"); // 收桌：約好要來的取消
  for (const s of casTSeats(t)) if (s.npc) casTNpcGo(t, ctx, s, "silent");
}
// 照時間往下走：下注時間到就發牌；輪到的人時間到當停牌；看結果的時間到換下一局。回傳有沒有改
export function casTAdvance(t, ctx, now) {
  let changed = casAskEnd(t, now);
  if (casYieldRun(t, ctYield(t, ctx), ctx, now, t.phase === "bet")) changed = true; // 過期的、空出來的位子
  for (let n = 0; n < 24; n++) {
    if (now < t.deadline) break;
    // 下一段的時間從「這一段到期的時候」起算（最多晚 3 秒，叫 tick 的人慢了壹點，下一位還是有完整的時間）；
    // 很久沒人叫的時候，壹段壹段往下補，不用等
    const base = Math.min(now, t.deadline + 3000);
    if (t.phase === "bet") {
      if (casTHumanBet(t)) casTDeal(t, ctx, base);
      else { t.deadline = base + NUM.casino.betMs; t.seq++; changed = true; if (t.deadline > now) break; continue; }
    } else if (t.phase === "play") {
      const s = t.seats[t.turn];
      if (!s) casTNextTurn(t, ctx, base, null);
      else {
        s.timedOut = true; t.seq++;
        if (casPlay(s, "cards", t.deck, "stand")) { s.st = "stand"; casTNextTurn(t, ctx, base, s.uid); } else t.deadline = base + NUM.casino.turnMs; // 拆牌的第二手照樣有時間
      }
    } else if (t.phase === "result") casTNextRound(t, ctx, base, now);
    else break;
    changed = true;
  }
  if (casTNpcMove(t, ctx, now)) changed = true;
  return changed;
}

// ---------- 別桌的旅客（決定 0278，npc_move.js） ----------
function casTSay(t, ctx, s, kind) { // 一定要看得到的話：不算在這局的句數裡
  const text = npcCasLine(npcOf(ctx, s), kind, secretKey(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.rid}|${kind}`, ctx.day), s.npc.recent);
  if (text && Array.isArray(ctx.says)) { ctx.says.push({ by: s.uid, name: s.nick, npc: true, text }); npcHeard(s, text); }
}
// 這桌被約走的：錢不在桌上、大家也看完結果了才走。牌局在打（不管他這手有沒有下注）、或他下了注還沒發牌，先說一句，打完再走
function casTNpcLeave(t, ctx, now) {
  let changed = false;
  for (const s of casTSeats(t)) {
    if (!s.npc) continue;
    const w = npcMvLeaving(ctx.house, s.npc.id, now, t.pid, "bj");
    if (!w) { if (s.npc.going) { delete s.npc.going; t.seq++; changed = true; } continue; }
    if ((t.phase === "result" && now >= t.deadline) || (t.phase === "bet" && !s.bet)) { casTSay(t, ctx, s, "moved"); casTNpcGo(t, ctx, s, "silent"); changed = true; }
    else if (!s.npc.going) { s.npc.going = NPC_MOVE_GAMES[w.g]; casTSay(t, ctx, s, "moving"); t.seq++; changed = true; }
  }
  return changed;
}
// 放人、收人、把「誰要過來」記在桌上給畫面看
function casTNpcMove(t, ctx, now) {
  if (!ctx.house || !ctx.house.npcCas) return false;
  let changed = casTNpcLeave(t, ctx, now);
  // 約定說他在這桌、其實沒有椅子：記號拿掉（原桌早就收了他）
  for (const [id, w] of Object.entries(ctx.house.npcCas.wait || {})) if (w && w.from === t.pid && (w.fg === "bj" || (!w.fg && !(((ctx.house.npcCas.at || {})[id] || {}).until > now))) && !t.seats["n~" + id] && ((ctx.house.npcCas.at || {})[id] || {}).pid === t.pid) { npcCasFree(ctx.house, id, t.pid); changed = true; }
  for (const [id, w] of npcMvComing(ctx.house, now, t.pid, "bj")) {
    if ((ctx.house.npcCas.at || {})[id]) continue; // 原桌還沒放人
    const n = (ctx.npcList || []).find(x => x && x.id === id), h = t.seats[w.host];
    const no = !n || !h || h.gone || casYieldFull(t, NUM.casino.seats) || casTSeats(t).filter(s => s.npc).length >= NUM.casino.npcCas.tableMax || npcMvWhere(ctx.house, id, now, t.pid, "bj") === "dive";
    const news = !no && npcCasTopNews(ctx.house, ctx.day, n); // 先補錢再看坐不坐得起（跟直接邀一樣）
    const poor = !no && npcCasSpare(ctx.house, n) < NUM.casino.minBet;
    npcMvDrop(ctx.house, id);
    if (no || poor) { if (n && Array.isArray(ctx.says)) ctx.says.push({ by: "n~" + id, name: n.name, npc: true, text: "抱歉，這次過不去了。" }); }
    else { npcMvDone(ctx.house, id, now); casTNpcSeat(t, ctx, n, w.host, now, news, "arrive"); }
    changed = true;
  }
  if (casTComing(t, ctx, now)) changed = true;
  return changed;
}
function casTComing(t, ctx, now) {
  const list = npcMvShow(ctx.house, now, t.pid, "bj", ctx.npcList);
  if (JSON.stringify(list) === JSON.stringify(t.coming || [])) return false;
  for (const x of npcMvLate(t.coming, list, now)) if (!t.seats["n~" + x.id] && Array.isArray(ctx.says)) ctx.says.push({ by: "n~" + x.id, name: x.name, npc: true, text: "我那手打太久了，下次吧。" });
  if (list.length) t.coming = list; else delete t.coming;
  t.seq++;
  return true;
}
// 館友坐下（或排隊）把位子坐滿了：約好還沒到的當場取消（後約的先），旅客留在原桌
function casTComingTrim(t, ctx, now) {
  if (!ctx || !ctx.house || !ctx.house.npcCas || now == null) return;
  const list = npcMvComing(ctx.house, now, t.pid, "bj").sort((a, b) => b[1].until - a[1].until), over = t.order.length + casYield(t).length + list.length - NUM.casino.seats;
  if (over <= 0 || !list.length) return;
  for (const [id, w] of list.slice(0, over)) {
    npcMvDrop(ctx.house, id); npcMvBack(ctx, w);
    const n = (ctx.npcList || []).find(x => x && x.id === id);
    if (n && Array.isArray(ctx.says)) ctx.says.push({ by: "n~" + id, name: n.name, npc: true, text: "坐滿了啊，下次吧。" });
  }
  casTComing(t, ctx, now);
}
// 約的人收回
export function casTNpcCancel(t, ctx, uid, npcId, now) {
  const w = npcMvWait(ctx.house, npcId, now);
  if (!npcMvCancel(ctx.house, npcId, now, t.pid, "bj", uid)) return { ok: false, write: false, reason: "沒有在等他了" };
  npcMvBack(ctx, w);
  casTComing(t, ctx, now);
  return { ok: true };
}
// 讓他坐下（邀請答應了、或從別桌走過來了）。kind：坐下說哪一種話
function casTNpcSeat(t, ctx, n, uid, now, news, kind) {
  const hs = ctx.house, list = ctx.npcList || [], late = !!npcCasLate(ctx.day, n.id), until = npcCasAccept(hs, ctx.day, n, t.pid, uid, now, ctx.secret || "", "bj");
  const s = { uid: "n~" + n.id, nick: n.name, bet: 0, cards: [], st: "idle", san: 99, bonusPct: 0, allin: false, out: null, gone: false, idle: 0, timedOut: false, npc: { id: n.id, style: npcCasStyle(n), play: npcCasPlayKey(n), host: uid, until, late, said: 0, first: true } };
  t.seats[s.uid] = s; t.order.push(s.uid); t.seq++;
  if (ctx.wallets && ctx.wallets[uid]) npcRelTravelerAdd(ctx.wallets[uid], n.id, ctx.day, "invite", list); // 邀請被答應：旅客好感度 +1
  if (news) { npcSay(t, ctx, s, "broke", "in"); npcCasTold(hs, ctx.day, n.id); }
  const line = npcSay(t, ctx, s, news ? "again" : kind, "in");
  return { s, line, until };
}

// ---------- 邀請在場的 NPC（決定 0080） ----------
// 現在邀得動誰：[{ id, name }]（在館裡、不在賭場、今天還有額度）。不給他在哪家店（各家店現在幾位 NPC 是明天的跳空，不外洩）
// uid 有給：他剛拒絕過這位館友、30 分鐘還沒到的，不列出來（不然按下去只得到「N 分鐘後再邀」）
// 同一位旅客在同一桌只會有一個位子：給了 t 就把已經坐著的濾掉
// move：邀請名單要連在別桌的一起列（from 是哪一種桌）；旅客自己走過來問的（seat_ask.js）不列，不會把人從別桌拉走
export function casTNpcWho(ctx, now, uid, t, move = false) {
  const l = npcCasInvitable(ctx.house, ctx.day, now, ctx.secret || "", Array.isArray(ctx.npcList) ? ctx.npcList : [], ctx.counters || null).filter(x => ["free", "stale"].includes(npcMvWhere(ctx.house, x.id, now, t && t.pid, "bj")));
  if (move && t) l.push(...npcMvList(ctx.house, ctx.day, now, ctx.npcList, t.pid, "bj", ctx.secret, ctx.counters));
  return l.filter(x => !(t && t.seats["n~" + x.id]) && !(uid && npcCasCoolLeft(ctx.house, ctx.day, uid, x.id, now) > 0)).map(x => ({ ...x, w: npcCardBand(ctx.house, x.id) }));
}
// 邀請名單給畫面的兩份（伺服器的 npcWho 叫這支）：邀得動的（含在別桌的）和灰色的。合起來壹定包含每位在館的常客
export const casTNpcList = (ctx, now, uid, t) => ({ who: casTNpcWho(ctx, now, uid, t, true), off: casTNpcOff(ctx, now, uid, t) });
// 名單下面灰色的那幾位：人在但現在邀不到，why 是原因（決定 0256）。剛婉拒這位館友的也算；已經坐在這桌的不列
export function casTNpcOff(ctx, now, uid, t) {
  const list = Array.isArray(ctx.npcList) ? ctx.npcList : [], ok = casTNpcWho(ctx, now, null, t, true), can = new Set(ok.map(x => x.id));
  const off = npcCasBlocked(ctx.house, ctx.day, now, ctx.secret || "", list, ctx.counters || null).filter(x => !can.has(x.id)).map(x => npcMvOffWhy(ctx.house, x, now, t && t.pid, "bj"));
  for (const x of ok) { const left = uid ? npcCasCoolLeft(ctx.house, ctx.day, uid, x.id, now) : 0; if (left > 0) off.push({ id: x.id, name: x.name, why: `剛婉拒你，${Math.ceil(left / 60000)} 分鐘後再邀` }); }
  return off.filter(x => !(t && t.seats["n~" + x.id]));
}
// 旅客自己走過來問「可以坐嗎？」（決定 0241，seat_ask.js）：這局結算的時候看壹次
const ctHumans = t => casTSeats(t).filter(s => !s.npc && !s.gone).map(s => s.uid);
const ctAsk = (t, ctx, now) => casAskTry(t, ctx, now, { humans: ctHumans(t), free: !casYieldFull(t, NUM.casino.seats) && casTSeats(t).filter(s => s.npc).length < NUM.casino.npcCas.tableMax, who: () => casTNpcWho(ctx, now, null, t) });
export const casTAskAnswer = (t, ctx, uid, npcId, yes, now) => (ctHumans(t).includes(uid) ? casAskAnswer(t, ctx, uid, ctHumans(t), npcId, yes, now, () => casTNpcInvite(t, ctx, uid, npcId, now, true)) : { ok: false, write: false, reason: "你不在這桌" });
// 館友 uid 邀 npcId 壹起玩（own：他自己走過來問的，不用再擲他答不答應）。回傳 { ok: false, reason }（邀不了：不在桌上、沒位子、他不在館裡…，什麼都沒改）
//   或 { ok: true, accepted, name, line }（accepted ＝ 答應了、坐下了；沒答應就是被拒絕，line 是他的拒絕台詞，同壹位 30 分鐘內不能再邀）
export function casTNpcInvite(t, ctx, uid, npcId, now, own = !!(t.ask && t.ask.id === npcId && !t.ask.done)) {
  const C = NUM.casino.npcCas, me = t.seats[uid], list = Array.isArray(ctx.npcList) ? ctx.npcList : [], hs = ctx.house, sec = ctx.secret || "";
  if (!C.on) return { ok: false, reason: "邀請客人還沒開放" };
  if (!me || me.npc || me.gone) return { ok: false, mine: true, reason: "你不在這桌" };
  if (t.seats["n~" + npcId]) return { ok: false, reason: "他已經在這桌了" };
  const coming = npcMvComing(hs, now, t.pid, "bj"), held = casTSeats(t).filter(s => s.npc).length + coming.length; // 約了還沒到的也佔位子
  if (casTSeats(t).filter(s => s.npc && s.npc.host === uid).length + coming.filter(([, w]) => w.host === uid).length >= (C.perHost || 1)) return { ok: false, mine: true, reason: (C.perHost || 1) > 1 ? `你已經帶了 ${C.perHost || 1} 位客人` : "你已經帶了壹位客人" };
  const n = list.find(x => x && x.id === npcId && x.kind !== "trace");
  if (!n) return { ok: false, reason: "他不在館裡" };
  if (held >= C.tableMax) return { ok: false, reason: "這桌的客人夠多了" };
  if (casYieldFull(t, NUM.casino.seats - coming.length)) return { ok: false, reason: "這桌坐滿了" };
  const where = npcMvWhere(hs, npcId, now, t.pid, "bj"), far = where === "table" || where === "stale"; // stale：原桌先退錢，一樣是走過來
  const no = npcMvNo(hs, npcId, now, where) || (where === "table" && own ? "他已經跟別人去玩了" : null); // 自己走過來問的那位要是已經坐到別桌：不把人拉回來
  if (no) {
    const said = where === "rest" ? npcCasLine(n, "rested", secretKey(`${ctx.secret || ""}|${ctx.day}|${npcId}|${t.pid}|rested`, ctx.day)) : "";
    return { ok: false, reason: said ? `「${said}」${no}` : no };
  }
  const left = npcCasCoolLeft(hs, ctx.day, uid, npcId, now);
  if (left > 0 && !own) return { ok: false, reason: `他剛拒絕過你，${Math.ceil(left / 60000)} 分鐘後再邀`, wait: left };
  const news = npcCasTopNews(hs, ctx.day, n); // 進桌前補到錢：坐下先講輸光、又有錢那兩句
  if (!far && npcCasSpare(hs, n) < NUM.casino.minBet) return { ok: false, reason: "他說最近先不下注，看看就好" }; // 在別桌的：錢還在那邊，到了再看
  if (!casTNpcWho(ctx, now, null, t, far).some(x => x.id === npcId)) return { ok: false, reason: "他現在不在館裡，或今天不想玩了" };
  const p = npcCasChance(hs, ctx.day, n, ctx.counters || null, ctx.wallets && ctx.wallets[uid] ? npcRelBonus(ctx.wallets[uid], npcId) : 0), ask = npcCasAsk(hs, ctx.day, npcId);
  const seat = (kind, tag) => npcCasLine(n, kind, secretKey(`${sec}|${ctx.day}|${npcId}|${t.pid}|${kind}|${tag}`, ctx.day));
  if (!own && npcCasRoll(sec, ctx.day, uid, npcId, ask) >= p) { // 被拒絕
    npcCasCool(hs, ctx.day, uid, npcId, now);
    const line = seat("refuse", ask);
    if (line && Array.isArray(ctx.says)) ctx.says.push({ by: "n~" + npcId, name: n.name, npc: true, text: line });
    return { ok: true, accepted: false, name: n.name, line };
  }
  if (far) { // 約好：原桌放了人，這桌下一次動作才坐下（扣次數也是那時候）
    npcMvBook(hs, ctx.day, npcId, now, t.pid, "bj", uid); casTComing(t, ctx, now);
    if (own && t.ask && t.ask.id === npcId) delete t.ask;
    return { ok: true, accepted: true, coming: true, name: n.name, line: "好，我打完這手就過去。" };
  }
  const { s, line, until } = casTNpcSeat(t, ctx, n, uid, now, news, own ? "sit" : "accept");
  if (own && t.ask && t.ask.id === npcId) delete t.ask;
  if (own) s.npc.first = false; // 剛說過「我先看看牌」，下注的時候不要再說壹次
  casTNpcBets(t, ctx, now);
  if (t.phase === "bet" && casTHumanBet(t) && casTSeats(t).every(x => x.bet > 0)) casTDeal(t, ctx, now);
  return { ok: true, accepted: true, name: n.name, line, until, brought: casTSeats(t).filter(x => x.npc && x.npc.host === uid).length };
}

// ---------- 給每個人看的樣子 ----------
// 沒有 deck、沒有別人的錢包。莊家的底牌結算才給；理智低的人看到的牌是假的（用看的人自己的理智）
export function casTView(t, uid, now) {
  const me = t.seats[uid];
  const san = me ? me.san : 99, real = t.phase === "result";
  const seats = casTSeats(t).map(s => {
    const cards = casShown(s.cards, `${t.rid}:${uid}:${s.uid}`, san, real, t.ws);
    const second = s.split ? casShown(s.split.cards, `${t.rid}:${uid}:${s.uid}:2`, san, real, t.ws) : null;
    const more = second ? { split: { cards: second, total: casHand(second).total, bet: s.split.bet }, at: s.at, outs: real ? s.outs : null } : {};
    if (s.uid === uid && t.phase === "play" && t.turn === uid && s.canSplit && casCanSplit(s, "cards", cards)) more.canSplit = true;
    return { ...more, uid: s.uid, nick: s.nick, npc: s.npc ? true : undefined, going: (s.npc && s.npc.going) || undefined, mine: s.npc && s.npc.host === uid ? true : undefined, bet: s.bet, st: s.st, gone: s.gone, timedOut: s.timedOut, you: s.uid === uid, cards, total: casHand(cards).total,
      out: real ? s.out : null, ach: real && s.uid === uid ? s.ach || [] : null, ticket: real && s.uid === uid ? !!s.ticket : false, warped: s.uid === uid && !real && (cards.some((c, i) => c !== s.cards[i]) || (!!second && second.some((c, i) => c !== s.split.cards[i]))) };
  });
  const dealerShown = casShown(t.dealer, `${t.rid}:${uid}:d`, san, real, t.ws);
  const dealer = t.phase === "result" ? { cards: dealerShown, total: casHand(dealerShown).total, up: casPoint(t.dealer[1]) }
    : t.phase === "play" ? { cards: [-1, dealerShown[1]], total: null, up: casPoint(t.dealer[1]) } : { cards: [], total: null, up: null };
  return { pid: t.pid, round: t.round, phase: t.phase, deadline: t.deadline, now, seq: t.seq, turn: t.turn, npcK: t.npcK | 0, slow: t.phase === "bet" ? [] : t.slow || [], seats, dealer, me: uid, full: casYieldFull(t, NUM.casino.seats), coming: (t.coming || []).map(x => ({ id: x.id, name: x.name, until: x.until, mine: x.host === uid })), ask: casAskView(t, now, casYieldFull(t, NUM.casino.seats)), ...casYieldView(t, uid, now, { seats: NUM.casino.seats, npcs: () => casTSeats(t).filter(s => s.npc) }) };
}
