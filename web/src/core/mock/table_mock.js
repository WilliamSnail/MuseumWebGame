// 同桌 21 點的假牌局（12-23）：網址 ?mock&table=bet 下注、play 輪到我、other 輪到別人、over 結果、five 每人五張、big 名字長金額長、solo 只有我（形狀照 shared/casino/table.js 的 casTView，手寫的，不是錄的）。
// 進去的方法：#casino 按「開壹桌」。每次叫 tick 都把倒數重設，畫面停著不會跳走。要登入兩個人真的打，用模擬器。
// 三位同桌：阿茶是畫好頭像的旅客、小雨是還沒畫的（放壹個字）、老K 是館友（佩佩）
import { casHand } from "../../../../shared/casino/core.js";
const FU = "n~v-lantern", XY = "n~v-xiaoyu", KK = "u-kk";
const HANDS = { play: { [FU]: [21, 45, 18], [XY]: [9, 33], me: [23, 43] }, five: { [FU]: [1, 14, 27, 40, 2], [XY]: [15, 2, 28, 41, 16], [KK]: [0, 13, 26, 39, 3], me: [1, 15, 29, 42, 4] } };
// 旅客來問「可以坐嗎？」（決定 0241）：ask 結算的時候阿茶、老K 在桌上，小雨來問；asksolo 只有我。按了「先不要」他回壹句，按「好，請坐」就坐下
let asked = "";
const LAST = { ask: "不好意思，可以坐嗎？", no: "好，那我去繞壹圈喔。" }; // 放最長的，看放不放得下
export function tableMockAsk(d) { if (d.act === "unwait") { waited = true; return { ok: true }; } asked = d.act === "npcAskOff" ? (d.off === false ? "" : "off") : d.yes ? "yes" : "no"; return { ok: true, askOff: asked === "off" }; }
export const mockAsk = (id, name, now) => (asked === "yes" || asked === "off" ? null : { id, name, line: LAST[asked || "ask"], until: now + (asked ? 8000 : 25000), ...(asked ? { done: true } : {}) });
let waited = false; // 按過「不等了」
// 拆牌（決定 0305）：split 能拆、split1／split2 打第壹／二手、splitbust 第壹手爆了、splitaces 拆 A（別人還在打）、splitfive、splitres、splitbig 大數字、splitother 別人拆牌輪到他、splitshout 看別人當場拆（幾秒後老K 拆）、splitpill 結果：老K 兩手都輸、阿茶一贏一輸、splitlong 收尾那句最長
let shoutFrom = 0;
const S = (me, cards, more, at, o) => Object.assign(me, { cards, total: casHand(cards).total, split: { cards: more, total: casHand(more).total, bet: me.bet }, at, outs: null }, o);
const won = (kind, net) => ({ kind, net, why: "split" });
function splitMock(mode, me, nick, now) {
  if (mode === "splitshout") { const v = tableMockView("other", me, nick, now), kk = v.seats.find(x => x.uid === KK); if (now - (shoutFrom || (shoutFrom = now)) > 5000) S(kk, [8, 45], [21, 12], 0, { st: "play" }); else Object.assign(kk, { cards: [8, 21], total: 18 }); return Object.assign(v, { deadline: now + 9000 }); }
  if (mode === "splitlong") { const v = tableMockView("over", me, nick, now), x = v.seats.find(y => y.uid === me); S(x, [7, 14, 2, 13, 3], [20, 28], 2, { out: won("win", 40000), outs: [{ kind: "charlie", why: "charlie", net: 20000 }, { kind: "win", why: "dealerBust", net: 20000 }] }); return v; } // 收尾那句最長的
  if (mode === "splitpill") { const v = tableMockView("over", me, nick, now), of = (uid, a, b, out) => S(v.seats.find(x => x.uid === uid), a, b, 2, { st: "stand", out, outs: [] }); of(KK, [8, 45], [21, 12], { kind: "lose", why: "split", net: -2500000, payout: 0 }); of(FU, [8, 22], [34, 12], { kind: "push", why: "split", net: 0, payout: 100000 }); return v; }
  const v = tableMockView(mode === "splitres" || mode === "splitfive" ? "over" : mode === "splitother" ? "other" : "play", me, nick, now), mine = v.seats.find(x => x.uid === me), kk = v.seats.find(x => x.uid === KK);
  if (mode === "split") return Object.assign(mine, { cards: [7, 20], total: 16, canSplit: true }), v; // 8♠ 8♥
  if (mode === "split1") S(mine, [7, 17], [20, 50], 0);
  else if (mode === "split2") S(mine, [7, 17, 5], [20, 2, 14], 1);
  else if (mode === "splitbust") S(mine, [7, 19, 12], [20, 2], 1);
  else if (mode === "splitaces") { S(mine, [0, 25], [13, 5], 2, { st: "stand" }); v.turn = KK; kk.st = "play"; }
  else if (mode === "splitbig") { mine.bet = 120000000; S(mine, [7, 17], [20, 50], 0); }
  else if (mode === "splitfive") { S(mine, [7, 14, 2, 13, 3], [20, 28, 40, 29, 26], 2, { out: won("win", 40000), outs: [won("win", 20000), won("win", 20000)] }); v.turn = null; }
  else if (mode === "splitres") { S(mine, [7, 17, 5], [20, 2, 14, 51], 2, { out: won("push", 0), outs: [won("win", 10000), { kind: "lose", net: -10000 }] }); v.turn = null; }
  else if (mode === "splitother") for (const x of v.seats.filter(s => s.uid !== me)) { S(x, [8, 45, 27], [21, 12], x.uid === KK ? 1 : 2, { st: x.uid === KK ? "play" : "stand", out: null }); }
  return v;
}
export function tableMockView(mode, me, nick, now = Date.now()) {
  if (/^split/.test(mode)) return splitMock(mode, me, nick, now);
  if (mode === "yield") { // 滿桌在等旅客讓位（決定 0246）：我還沒坐下
    const v = tableMockView("other", me, nick, now), mi = Object.assign({}, v.seats.find(x => x.uid === KK), { uid: "u-mi", nick: "阿咪" });
    v.seats = v.seats.filter(x => x.uid !== me).concat(mi);
    return Object.assign(v, { full: true, ask: null, wait: waited ? null : { name: "阿茶", npc: (v.seats.find(x => x.nick === "阿茶") || {}).uid, until: now + 300000 }, queue: ["阿寶"], canSit: waited });
  }
  if (mode === "ask" || mode === "asksolo") {
    const v = tableMockView(mode === "ask" ? "over" : "solo", me, nick, now), xy = tableMockView("over", me, nick, now).seats.find(x => x.uid === XY);
    v.seats = v.seats.filter(x => x.uid !== XY); if (asked === "yes") v.seats.push(Object.assign(xy, { bet: 0, st: "idle", cards: [], out: undefined }));
    return Object.assign(v, { full: false, ask: mockAsk("v-xiaoyu", "小雨", now) });
  }
  const over = mode === "over" || mode === "five", bet = mode === "bet" || mode === "solo", hands = mode === "five" ? HANDS.five : HANDS.play;
  const seat = (uid, name, amt, o) => { const cards = bet ? [] : hands[uid === me ? "me" : uid] || [42, 30], t = casHand(cards); return Object.assign({ uid, nick: name, npc: uid.startsWith("n~") || undefined, bet: amt, st: bet ? (amt ? "bet" : "idle") : t.bust ? "done" : "stand", gone: false, timedOut: false, you: uid === me, cards, total: t.total, out: null, ach: null, ticket: false, warped: false }, o); };
  const res = (kind, net, why) => (over ? { out: { kind, net, why } } : {});
  const turn = mode === "play" || mode === "big" ? me : mode === "other" ? KK : null;
  const mine = seat(me, nick, bet ? 0 : 10000, Object.assign(mode === "play" ? { st: "play" } : {}, res("win", 10000, "dealerBust")));
  const seats = mode === "solo" ? [mine] : mode === "big" ? [seat(FU, "穿黑衣服的人", 12340000, {}), seat(XY, "賣傘的老闆", 13450000, {}), Object.assign(mine, { bet: 9870000, st: "play" }), seat(KK, "名字很長的館友老K", 12500000, { st: "play" })] : [seat(FU, "阿茶", 50000, res("lose", -50000, "bust")), seat(XY, "小雨", 20000, res("push", 0)), mine, seat(KK, "名字很長的館友老K", bet ? 0 : 1250000, Object.assign(bet ? {} : { st: over ? "stand" : "play" }, res("charlie", 2500000)))];
  const dealer = over ? [36, 2, 5, 16, 23] : [-1, 38];
  return { pid: "mock-table", round: 4, phase: bet ? "bet" : over ? "result" : "play", deadline: now + 22000, now, seq: 5, turn, seats, dealer: bet ? { cards: [], total: null, up: null } : { cards: dealer, total: over ? casHand(dealer).total : null, up: over ? 3 : 10 }, me, full: seats.length >= 4, chips: 9960000 };
}
export const tableMockChat = now => ({ a: { by: FU, name: "阿茶", text: "手太快。", at: now - 1000, npc: true }, b: { by: XY, name: "小雨", text: "穩穩來，不要急。", at: now - 500, npc: true, re: true } });
