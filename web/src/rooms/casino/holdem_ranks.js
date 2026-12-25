// ================================================================
//  德州的牌型表（12-25）：右欄「牌型」那頁。從大到小十種，壹種壹行，附五張例子，標出我現在是哪壹種。
//    handRow(牌)       這幾張牌是第幾行（0 最大＝皇家同花順，9 最小＝高牌）。用伺服器比牌的那支算（holdem_eval.js），不另外寫壹份大小
//    myCards(v)        我看得到的牌：兩張底牌加已經翻開的。蓋牌了、還沒發、攤牌還在演，回 null
//    rowTags(v)        每壹行要貼誰的名字：打牌的時候只有我；結算以後，翻了牌的都貼，才看得出為什麼贏
//    ranksEl(v)        整頁
//  例子的牌由測試對過：每壹行真的是那種牌，而且壹行比壹行小（test/web/holdem_ranks.test.cjs）。
// ================================================================
import { CAS_RANKS, CAS_SUITS } from "../../../../shared/casino/core.js";
import { HOLDEM_HAND_NAMES, holdemCat, holdemDescribe, holdemScore } from "../../../../shared/casino/holdem_eval.js";
import { h } from "../../core/ui_dom.js";
import { seatName } from "./holdem_hints.js";

// [壹句話, 例子, 前面幾張是重點（其他的是湊滿五張，畫淡壹點）]，從大到小
export const RANK_ROWS = [
  ["最大的同花順", "10♠ J♠ Q♠ K♠ A♠", 5],
  ["同花又連號", "5♥ 6♥ 7♥ 8♥ 9♥", 5],
  ["四張壹樣", "9♠ 9♥ 9♦ 9♣ K♠", 4],
  ["三張加壹對", "Q♠ Q♥ Q♦ 4♣ 4♠", 5],
  ["五張同花色", "A♦ J♦ 8♦ 6♦ 2♦", 5],
  ["五張連號", "4♣ 5♥ 6♠ 7♦ 8♣", 5],
  ["三張壹樣", "7♠ 7♥ 7♦ K♣ 2♠", 3],
  ["兩個壹對", "J♠ J♦ 3♥ 3♣ A♠", 4],
  ["兩張壹樣", "10♥ 10♣ A♦ 6♠ 3♥", 2],
  ["比最大那張", "A♣ Q♦ 9♠ 5♥ 3♣", 1],
].map(([say, ex, key]) => ({ say, key, cards: ex.split(" ").map(x => CAS_RANKS.indexOf(x.slice(0, -1)) + 13 * CAS_SUITS.indexOf(x.slice(-1))) }));
export const handRow = cards => { const sc = holdemScore(cards), cat = holdemCat(sc); return cat === 8 && holdemDescribe(cards) === holdemDescribe(RANK_ROWS[0].cards) ? 0 : 9 - cat; };
export const rowName = i => (i ? HOLDEM_HAND_NAMES[9 - i] : holdemDescribe(RANK_ROWS[0].cards));

export function myCards(v) {
  const me = v && v.seats.find(s => s.me); if (!me || v.showing) return null;
  const hole = v.phase === "play" ? (me.st === "in" || me.st === "allin" ? me.hole : null) : v.phase === "over" && v.res && v.res.cards ? v.res.cards[me.uid] : null;
  return hole && hole.length === 2 && hole.every(c => c >= 0) ? hole.concat(v.board) : null;
}
export function rowTags(v) {
  const out = {}, add = (i, name) => (out[i] || (out[i] = [])).push(name), mine = myCards(v); if (mine) add(handRow(mine), v.phase === "over" ? "你" : "你現在");
  if (v && v.phase === "over" && !v.showing && v.res && v.res.cards) for (const s of v.seats) if (!s.me && v.res.cards[s.uid]) add(handRow(v.res.cards[s.uid].concat(v.board)), seatName(v, s.uid));
  return out;
}
const cardEl = (c, dim) => h("i", { class: (Math.floor(c / 13) % 3 ? "red" : "") + (dim ? " dim" : "") }, CAS_RANKS[c % 13], h("small", null, CAS_SUITS[Math.floor(c / 13)]));
export function ranksEl(v) {
  const tags = rowTags(v), mine = myCards(v), on = mine ? handRow(mine) : -1;
  return [h("p", { class: "hd-rk-top" }, "從大到小。你的兩張加桌上的，挑五張比"),
    h("ol", { class: "hd-rk" }, RANK_ROWS.map((r, i) => h("li", { class: i === on ? "on" : null, "aria-current": i === on ? "true" : null },
      h("b", null, rowName(i)), h("span", { class: "hd-rk-ex", "aria-hidden": "true" }, r.cards.map((c, k) => cardEl(c, k >= r.key))),
      h("small", null, tags[i] ? h("em", null, tags[i].join("、")) : null, h("span", { class: "hd-rk-say" }, r.say))))),
    h("p", { class: "hd-rk-top" }, "同壹種就比點數，花色不分大小")];
}
