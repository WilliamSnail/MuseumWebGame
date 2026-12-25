// 同桌 21 點的假牌局（12-23）：網址 ?mock&table=bet 下注、play 輪到我、other 輪到別人、over 結果、five 每人五張、big 名字長金額長、solo 只有我（形狀照 shared/casino/table.js 的 casTView，手寫的，不是錄的）。
// 進去的方法：#casino 按「開壹桌」。每次叫 tick 都把倒數重設，畫面停著不會跳走。要登入兩個人真的打，用模擬器。
// 三位同桌：阿茶是畫好頭像的旅客、小雨是還沒畫的（放壹個字）、老K 是館友（佩佩）
import { casHand } from "../../../../shared/casino/core.js";
const FU = "n~v-lantern", XY = "n~v-xiaoyu", KK = "u-kk";
const HANDS = { play: { [FU]: [21, 45, 18], [XY]: [9, 33], me: [23, 43] }, five: { [FU]: [1, 14, 27, 40, 2], [XY]: [15, 2, 28, 41, 16], [KK]: [0, 13, 26, 39, 3], me: [1, 15, 29, 42, 4] } };
export function tableMockView(mode, me, nick, now = Date.now()) {
  const over = mode === "over" || mode === "five", bet = mode === "bet" || mode === "solo", hands = mode === "five" ? HANDS.five : HANDS.play;
  const seat = (uid, name, amt, o) => { const cards = bet ? [] : hands[uid === me ? "me" : uid] || [42, 30], t = casHand(cards); return Object.assign({ uid, nick: name, npc: uid.startsWith("n~") || undefined, bet: amt, st: bet ? (amt ? "bet" : "idle") : t.bust ? "done" : "stand", gone: false, timedOut: false, you: uid === me, cards, total: t.total, out: null, ach: null, ticket: false, warped: false }, o); };
  const res = (kind, net, why) => (over ? { out: { kind, net, why } } : {});
  const turn = mode === "play" || mode === "big" ? me : mode === "other" ? KK : null;
  const mine = seat(me, nick, bet ? 0 : 10000, Object.assign(mode === "play" ? { st: "play" } : {}, res("win", 10000, "dealerBust")));
  const seats = mode === "solo" ? [mine] : mode === "big" ? [seat(FU, "穿黑衣服的人", 12340000, {}), seat(XY, "賣傘的老闆", 13450000, {}), Object.assign(mine, { bet: 9870000, st: "play" }), seat(KK, "名字很長的館友老K", 12500000, { st: "play" })] : [seat(FU, "阿茶", 50000, res("lose", -50000, "bust")), seat(XY, "小雨", 20000, res("push", 0)), mine, seat(KK, "名字很長的館友老K", bet ? 0 : 1250000, Object.assign(bet ? {} : { st: over ? "stand" : "play" }, res("charlie", 2500000)))];
  const dealer = over ? [36, 2, 5, 16, 23] : [-1, 38];
  return { pid: "mock-table", round: 4, phase: bet ? "bet" : over ? "result" : "play", deadline: now + 22000, now, seq: 5, turn, seats, dealer: bet ? { cards: [], total: null, up: null } : { cards: dealer, total: over ? casHand(dealer).total : null, up: over ? 3 : 10 }, me, full: seats.length >= 4, chips: 9960000 };
}
export const tableMockChat = now => ({ a: { by: FU, name: "阿茶", text: "手太快。", at: now - 1000, npc: true }, b: { by: XY, name: "小雨", text: "穩穩來，不要急。", at: now - 500, npc: true } });
