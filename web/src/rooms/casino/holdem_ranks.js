// ================================================================
//  德州的牌型表（12-25）：右欄「牌型」那頁。從大到小十種，壹種壹行，附五張例子。
//  有人是這種牌的那行，畫他真的那五張，不畫例子（沒打過的人會把例子 7 7 7 當成自己的牌）。
//    handRow(牌)       這幾張牌是第幾行（0 最大＝皇家同花順，9 最小＝高牌）。用伺服器比牌的那支算（holdem_eval.js），不另外寫壹份大小
//    myCards(v)        我看得到的牌：兩張底牌加已經翻開的。蓋牌了、還沒發、攤牌還在演，回 null
//    bestFive(牌)      從這幾張裡挑出來比的那五張，湊成牌型的排前面
//    onBoard(牌, 公共牌) 整個牌型都在桌上，大家都有
//    rowTags(v)        每壹行有誰 { 第幾行: [{ name, cards, score }] }，牌大的在前、那行畫他的牌：打牌的時候只有我；結算以後，翻了牌的都有，才看得出為什麼贏
//    ranksEl(v)        整頁
//  例子的牌由測試對過：每壹行真的是那種牌，而且壹行比壹行小（test/web/holdem_ranks.test.cjs）。
// ================================================================
import { CAS_RANKS, CAS_SUITS } from "../../../../shared/casino/core.js";
import { HOLDEM_HAND_NAMES, holdemCat, holdemDescribe, holdemScore } from "../../../../shared/casino/holdem_eval.js";
import { h } from "../../core/ui_dom.js";
import { seatName } from "./holdem_hints.js";

// [壹句話, 例子, 前面幾張是重點（其他的是湊滿五張，畫淡壹點）]，從大到小
export const RANK_ROWS = [
  ["最大同花順", "10♠ J♠ Q♠ K♠ A♠", 5],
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
const HIGH = c => (c % 13 + 12) % 13; // A 最大
export function bestFive(cards) {
  let best = cards, top = -1;
  const pick = (from, got) => { if (got.length === 5) { const sc = holdemScore(got); if (sc > top) { top = sc; best = got; } return; } for (let i = from; i <= cards.length - (5 - got.length); i++) pick(i + 1, got.concat(cards[i])); };
  if (cards.length > 5) pick(0, []);
  const row = handRow(best), many = c => best.filter(x => x % 13 === c % 13).length;
  if (row > 1 && row !== 5) return best.slice().sort((x, y) => many(y) - many(x) || HIGH(y) - HIGH(x) || x - y); // 壹樣的排前面
  const low = best.some(c => c % 13 === 1); // 順子照順序排；A 2 3 4 5 的 A 排最前面
  return best.slice().sort((x, y) => (low ? x % 13 - y % 13 : HIGH(x) - HIGH(y)));
}
// 整個牌型都在公共牌上（每個人都有）。五張都用到的牌型，要跟桌上那五張壹樣大才算；對子、三條那種，看那幾張是不是桌上的
export const onBoard = (cards, board) => { const row = handRow(cards); return row < 9 && board.length >= 3 && handRow(board) === row && ([2, 6, 7, 8].includes(row) ? holdemDescribe(board) === holdemDescribe(cards) : holdemScore(board) === holdemScore(cards)); };
export function rowTags(v) {
  const out = {}, mine = myCards(v), cards = v && v.phase === "over" && !v.showing && v.res && v.res.cards, all = [];
  if (mine) all.push({ name: v.phase === "over" ? "你" : onBoard(mine, v.board) ? "桌上就有" : "你現在", all: mine });
  if (cards) for (const s of v.seats) if (!s.me && cards[s.uid]) all.push({ name: seatName(v, s.uid), all: cards[s.uid].concat(v.board) });
  for (const x of all.map(x => ({ name: x.name, cards: bestFive(x.all), score: holdemScore(x.all) })).sort((x, y) => y.score - x.score)) { const i = handRow(x.cards); (out[i] || (out[i] = [])).push(x); }
  return out;
}
export const whoText = list => list.map((x, i) => (i ? (x.score === list[i - 1].score ? "＝" : "＞") : "") + x.name).join(""); // 同壹種的看得出誰大：「阿福＞老K」
export const rankCardEl = (c, dim) => h("i", { class: (Math.floor(c / 13) % 3 ? "red" : "") + (dim ? " dim" : "") }, CAS_RANKS[c % 13], h("small", null, CAS_SUITS[Math.floor(c / 13)]));
export function ranksEl(v) {
  const tags = rowTags(v), mine = myCards(v), on = mine ? handRow(mine) : -1;
  return [h("p", { class: "hd-rk-top" }, Object.keys(tags).length ? "從大到小。有標記的那行是真的牌，其他是例子" : "從大到小。你的兩張加桌上的，挑五張比"),
    h("ol", { class: "hd-rk" }, RANK_ROWS.map((r, i) => h("li", { class: i === on ? "on" : null, "aria-current": i === on ? "true" : null },
      h("b", null, rowName(i)), h("span", { class: "hd-rk-ex", "aria-hidden": "true" }, (tags[i] ? tags[i][0].cards : r.cards).map((c, k) => rankCardEl(c, k >= r.key))),
      h("small", null, tags[i] ? h("em", null, whoText(tags[i])) : null, h("span", { class: "hd-rk-say" }, r.say))))),
    h("p", { class: "hd-rk-top" }, "同壹種比點數，A 最大，都壹樣就平分")];
}
