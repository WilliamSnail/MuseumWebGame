// ================================================================
//  德州的牌桌道具（決定 0272）：起手巧克力、玉尾戒、後悔眼鏡。搓牌只是畫面的動畫，這裡沒有。純函式：只改傳進來的桌子 t、錢包 w；亂數走 RNG()。
//  總開關 NUM.casino.holdem.items.on：關著就什麼都不記、不給、畫面也拿不到東西。
//  道具放錢包 w.hdi（伺服器的資料，不是玩家存檔）：
//    { day, hands 今天打了幾手, choco 幾塊, glasses 幾副, ring 有沒有戒指, bluffs 拿戒指的進度, spins 今天轉了幾次有作用的, real 今天轉完攤牌是真的, fake 是假的 }
//    day 換了：hands、spins、real、fake 歸零；手上的東西和進度留著。
//  桌子上多的欄位（舊桌沒有＝沒用過）：seat.choco／seat.ring 這手用過了；t.fx [{ n, uid, item }] 這手誰用了什麼（全桌看得到）；
//    t.ring { uid, street, asked: { 旅客 uid: 1 } } 戒指現在有沒有作用；t.peek { hand, cards, who: [可以看的人], used: { uid: 1 } } 沒發出來的公共牌。
//    t.peek 只有伺服器看得到整包；casHView 只把 cards 給用過眼鏡的那個人。
// ================================================================
import { NUM } from "../core/config.js";
import { RNG } from "../core/logic_base.js";
import { holdemCat, holdemScore } from "./holdem_eval.js";

export const hdItemOn = () => !!(NUM.casino.holdem.items && NUM.casino.holdem.items.on);
const hdiN = v => Math.max(0, Math.floor(+v) || 0);
export function hdItemFix(w, day) {
  const x = w.hdi && typeof w.hdi === "object" ? w.hdi : {};
  if (x.day !== day) { x.day = day; x.hands = 0; x.spins = 0; x.real = 0; x.fake = 0; }
  for (const k of ["hands", "choco", "glasses", "bluffs", "spins", "real", "fake"]) x[k] = hdiN(x[k]);
  x.ring = !!x.ring;
  w.hdi = x;
  return x;
}
// 自己的兩張牌有沒有讓牌型比公共牌本身好（沒有公共牌的時候公共牌算高牌）
export const hdOwnMade = (hole, board) => holdemCat(holdemScore(hole.concat(board))) > (board.length ? holdemCat(holdemScore(board)) : 0);

// ---------- 用道具 ----------
// 現在不能用的原因；可以用回 null
export function hdItemNo(t, uid, item, w, day) {
  const s = t.seats[uid];
  if (!s) return "你不在這桌。";
  if (!w) return "你還沒有錢包。";
  const x = hdItemFix(w, day);
  if (item === "glasses") {
    if (x.glasses < 1) return "你沒有後悔眼鏡。";
    if (t.phase === "play") return "這手打完才能看。";
    const p = t.peek;
    if (!p || p.hand !== t.hand) return "公共牌已經發完了。";
    return p.who.includes(uid) ? null : "這手你沒有蓋牌。";
  }
  if (item !== "choco" && item !== "ring") return "不認得的道具。";
  if (item === "ring" ? !x.ring : x.choco < 1) return item === "ring" ? "你還沒有玉尾戒。" : "你沒有巧克力。";
  if (s[item]) return item === "ring" ? "這手轉過了。" : "這手吃過了。";
  if (t.phase !== "play" || t.toAct !== uid) return "輪到你才能用。";
  return null;
}
// 這手已經用過了（重送的那一次）：回成功、不再扣
const hdiUsed = (t, uid, item) => (item === "glasses" ? !!(t.peek && t.peek.hand === t.hand && t.peek.used[uid]) : !!(t.seats[uid] && t.seats[uid][item]));
// at：畫面看到的是第幾手（view 的 at 原樣帶回來，只看手的部分）。換手了就不做
export function casHItem(t, uid, item, ctx, now, at) {
  if (!hdItemOn()) return { ok: false, write: false, reason: "牌桌道具還沒開。" };
  if (typeof at !== "string" || +at.split(".")[0] !== t.hand) return { ok: false, stale: true, write: false, reason: "桌上已經往下打了，看壹下再決定。" };
  if (hdiUsed(t, uid, item)) return { ok: true, write: false };
  const w = ctx.wallets[uid], no = hdItemNo(t, uid, item, w, ctx.day);
  if (no) return { ok: false, write: false, reason: no };
  const x = w.hdi, s = t.seats[uid];
  if (item === "glasses") { x.glasses--; t.peek.used[uid] = 1; return { ok: true }; }
  s[item] = true;
  if (!Array.isArray(t.fx)) t.fx = [];
  t.fx.push({ n: t.fx.length + 1, uid, item });
  if (item === "choco") { x.choco--; t.deadline += NUM.casino.holdem.items.chocoMs; }
  else if (x.spins < NUM.casino.holdem.items.ring.perDay) { x.spins++; t.ring = { uid, street: t.street, asked: {} }; }
  return { ok: true };
}

// ---------- 旅客看到戒指 ----------
// 轉完戒指的人在同一條街下注或加注，旅客要跟的時候擲一次：信了就把「跟」改成「蓋」。大牌不理；不偷看任何人的牌
export function hdItemRingFold(t, s, ctx, pl, monster) {
  const r = t.ring;
  if (!hdItemOn() || !r || r.street !== t.street || pl.a !== "call" || monster || r.asked[s.uid]) return pl;
  const by = t.seats[r.uid], w = ctx.wallets[r.uid];
  if (!by || !w || !by.last || !(by.last.a === "raise" || by.last.a === "allin") || by.bet !== t.curBet || t.curBet <= s.bet) return pl;
  r.asked[s.uid] = 1;
  const C = NUM.casino.holdem.items.ring, x = hdItemFix(w, ctx.day), trust = Math.max(0, 1 - Math.max(0, x.fake - x.real) * C.trustStep);
  return RNG() < (C.believe[s.npc.style] != null ? C.believe[s.npc.style] : C.believe.basic) * trust ? { a: "fold", to: 0, why: "ring" } : pl;
}

// ---------- 發牌、結算 ----------
export function hdItemNewHand(t) {
  for (const id of t.order) { const s = t.seats[id]; delete s.choco; delete s.ring; }
  delete t.fx; delete t.ring; delete t.peek;
}
// 結算時叫一次（牌堆清掉之前）。dealt：這手發到牌的座位；how："fold"｜"showdown"
export function hdItemSettle(t, ctx, dealt, how) {
  delete t.ring;
  if (!hdItemOn()) return;
  const C = NUM.casino.holdem.items, alive = dealt.filter(s => s.st === "in" || s.st === "allin");
  if (how === "fold" && t.board.length < 5) {
    const deck = t.deck.slice(), cards = [];
    while (t.board.length + cards.length < 5 && deck.length) cards.push(deck.pop());
    t.peek = { hand: t.hand, cards, who: dealt.filter(s => s.st === "fold" && !s.npc).map(s => s.uid), used: {} };
  }
  for (const s of dealt) {
    const w = s.npc ? null : ctx.wallets[s.uid];
    if (!w) continue;
    const x = hdItemFix(w, ctx.day);
    x.hands++;
    if (x.hands === C.chocoHands) x.choco = Math.min(C.max, x.choco + 1);
    if (x.hands === C.glassHands) x.glasses = Math.min(C.max, x.glasses + 1);
    if (!alive.includes(s)) continue;
    if (how === "showdown") { if (s.ring) x[hdOwnMade(s.hole, t.board) ? "real" : "fake"]++; continue; }
    // 戒指怎麼拿：翻牌以後自己下注或加注、對手全蓋，而且自己的牌沒讓牌型變好。只看自己的牌，不拿蓋掉的牌來比（那樣等於告訴他別人拿什麼）
    const bet = (t.log || []).some(a => a.uid === s.uid && a.street >= 1 && (a.a === "raise" || a.a === "allin"));
    if (!x.ring && t.board.length >= 3 && bet && !hdOwnMade(s.hole, t.board) && ++x.bluffs >= C.bluffNeed) x.ring = true;
  }
}

// ---------- 給一個人看的 ----------
export function hdItemView(t, uid, w, day) {
  if (!hdItemOn() || !w) return null;
  const C = NUM.casino.holdem.items, x = hdItemFix(w, day), s = t.seats[uid];
  const v = {
    choco: x.choco, glasses: x.glasses, ring: x.ring, hands: x.hands, bluffs: x.bluffs,
    need: { chocoHands: C.chocoHands, glassHands: C.glassHands, bluffNeed: C.bluffNeed, max: C.max },
    used: { choco: !!(s && s.choco), ring: !!(s && s.ring) },
    no: { choco: hdItemNo(t, uid, "choco", w, day), ring: hdItemNo(t, uid, "ring", w, day), glasses: hdItemNo(t, uid, "glasses", w, day) },
  };
  if (t.peek && t.peek.hand === t.hand && t.peek.used[uid]) { v.peek = t.peek.cards.slice(); v.no.glasses = null; }
  return v;
}
