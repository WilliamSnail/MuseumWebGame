// ================================================================
//  21 點拆牌的畫面（決定 0305）：自己的兩手左右並排、別人的兩小疊、「拆牌」鈕、合計。單人（ui_casino.js）、同桌（ui_casino_table.js）共用。
//  只畫畫面：能不能拆、輸贏、金額都是伺服器給的（canSplit、split、at、outs）。樣式在 css/rooms/casino/blackjack_split.css。
//  每壹手是壹個 .blackjack-seat：立體桌（casino_cards_3d.js 的 readTable）照它分牌。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { CAS_TEXT } from "../../../../shared/casino/text.js";
import { h } from "../../core/ui_dom.js";

const NAME = ["第壹手", "第二手"];
export const handName = i => NAME[i] || "";
const isAce = c => c >= 0 && c % 13 === 0;
// 拆 A：兩手各只補壹張（每手的第壹張就是拆開的那兩張）
export const splitAces = hands => hands.length === 2 && hands.every(x => x.cards.length === 2 && isAce(x.cards[0]));
const over21 = x => x.total > 21;
const five = x => x.cards.length >= 5 && x.total <= 21;
const points = x => (over21(x) ? "爆了" : five(x) ? "過五關" : x.total + " 點");
const money = (o, bet) => (o.kind === "lose" ? `輸 ${casNum(bet)}` : o.kind === "push" ? "退回" : `贏 ${casNum(o.net)}`);
const chip = x => h("b", { class: "blackjack-pt" + (over21(x) ? " bust" : "") }, points(x));

// d：{ hands:[{ cards, total, bet }], at 現在第幾手（2＝都打完）, outs 兩手的結果（沒有就是還沒揭曉）, mine 現在輪到我嗎, uid 給立體桌分牌用, draw(cards, i) 畫那壹手的牌, me 單人桌的第壹手沿用「me」這個位子 }
export function splitHands(d) {
  const aces = splitAces(d.hands);
  return h("div", { class: "blackjack-two", role: "group", "aria-label": "你的兩手" }, d.hands.map((x, i) => {
    const o = d.outs && d.outs[i], on = !o && d.mine && d.at === i;
    const tag = o ? `${NAME[i]}　${money(o, x.bet)}` : aces ? `${NAME[i]}・A 只補壹張` : on ? `${NAME[i]}・打這手` : over21(x) ? `${NAME[i]}・爆了` : d.at > i ? `${NAME[i]}・停牌` : NAME[i];
    return h("div", { class: ["blackjack-seat", "blackjack-half", d.me && i === 0 && "me", on && "on", !o && !on && !aces && d.at < 2 && "off"].filter(Boolean).join(" "), dataset: { uid: `${d.uid}-${i}` }, role: "group", "aria-label": `${NAME[i]}，押 ${casNum(x.bet)}，${points(x)}`, style: `--n:${Math.max(2, x.cards.length)}` },
      h("b", { class: "blackjack-tag" + (o ? " " + (o.kind === "lose" ? "lose" : o.kind === "push" ? "push" : "win") : "") }, tag),
      h("div", { class: "blackjack-hand" }, d.draw(x.cards, i)),
      h("div", { class: "blackjack-foot" }, h("span", null, "押 " + casNum(x.bet)), chip(x)));
  }));
}
// 別人的兩手：兩小疊加點數；on＝他現在打第幾手（沒輪到他給 -1）
export function splitPair(d) {
  return h("div", { class: "blackjack-pair" }, d.hands.map((x, i) => h("div", { class: "blackjack-seat blackjack-row" + (d.on === i ? " on" : ""), dataset: { uid: `${d.uid}-${i}` }, style: `--n:${Math.max(2, x.cards.length)}`, role: "group", "aria-label": `${NAME[i]}，${points(x)}` },
    h("div", { class: "blackjack-hand" }, d.draw(x.cards, i)), h("b", { class: "blackjack-pt" + (over21(x) ? " bust" : "") }, over21(x) ? "爆" : String(x.total)))));
}
// 同桌座位小牌上的錢。拆了的寫兩手合起來的：輸、贏看淨額，打平寫退回多少
export const seatMoney = x => (x.out.kind === "lose" ? `輸 ${casNum(x.split ? -x.out.net : x.bet)}` : x.out.kind === "push" ? `退回 ${casNum(x.split ? x.out.payout : x.bet)}` : `贏 ${casNum(x.out.net)}`);
// 單人按「要牌」就打完時，伺服器給的牌局已經結束。翻牌演出（finish）開始前莊家的暗牌要先蓋著，不然結果會先露出來
export function coverTillFinish(s, v) { if (v.state === "done") s.shown = 0; }
// 座位籌碼堆上的注：拆了的是兩手合計
export const seatStake = x => x.bet + (x.split ? x.split.bet : 0);
// 荷官收尾的話：照兩手各自的結果（outs 是伺服器給的）。拆了的整局 why 是 split，莊家爆、五張過關要從兩手裡看
export function splitTalk(outs) {
  if (outs.every(o => o.why === "bust")) return [CAS_TEXT.splitBothBust];
  const mark = o => (o.kind === "lose" ? "L" : o.kind === "push" ? "P" : "W"), key = outs.map(mark).sort((a, b) => "WLP".indexOf(a) - "WLP".indexOf(b)).join("");
  return [
    outs.some(o => o.why === "dealerBust") && CAS_TEXT.dealerBust[0],
    outs.some(o => o.kind === "charlie") && CAS_TEXT.splitCharlie,
    CAS_TEXT.splitResult[key === "PL" ? "LP" : key],
    outs.some(o => o.why === "tie21") && CAS_TEXT.splitTie21,
  ].filter(Boolean);
}
// 同桌這次的畫面裡誰剛拆了牌（st 記著這局已經喊過的）。剛打開牌桌時已經拆好的不喊
export function newSplits(st, v) {
  const now = v.seats.filter(x => x.split).map(x => x.uid);
  if (st.round !== v.round) { st.uids = new Set(st.round === undefined ? now : []); st.round = v.round; }
  const fresh = now.filter(u => !st.uids.has(u));
  fresh.forEach(u => st.uids.add(u));
  return fresh;
}
// 兩手合起來：淨賺多少
export function splitSum(outs) {
  const net = outs.reduce((n, o) => n + (+o.net || 0), 0);
  return h("div", { class: "blackjack-sum " + (net > 0 ? "win" : net < 0 ? "lose" : "push"), role: "status" }, h("b", null, net > 0 ? `兩手合計贏 ${casNum(net)}` : net < 0 ? `兩手合計輸 ${casNum(-net)}` : "兩手合計打平"));
}
// 「拆牌」鈕：只有伺服器說能拆才畫（bet：要再押多少）
const ART = '<svg viewBox="0 0 30 26" fill="#FFF7E3" stroke="#2A1A08" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="10" height="16" rx="2" transform="rotate(-14 8 11)"/><rect x="17" y="3" width="10" height="16" rx="2" transform="rotate(14 22 11)"/><path d="M11 23H3l3-3m-3 3 3 3M19 23h8l-3-3m3 3-3 3" fill="none"/></svg>';
export function splitKey(bet, busy, go) {
  const art = h("span", { class: "blackjack-cut-art" }); art.innerHTML = ART;
  return h("button", { type: "button", class: "blackjack-cut", disabled: busy ? true : null, onClick: go }, art, h("span", null, "拆牌", h("small", null, "再押 " + casNum(bet))));
}
