// ================================================================
//  德州攤牌以後，牌在桌上比（12-25，翊文：「讓牌在場上比較，稍微說明一下下」）。純函式：吃伺服器給的 view，不碰畫面。
//    compareOf(v)   { first 先亮哪幾張（沒有就 null）, last 停在哪幾張, line 為什麼贏 }。不是攤牌（有人蓋牌就贏、還在演）回 null：牌沒掀開，不能透露
//      我輸了先亮我的，我贏了（或沒參加）先亮第二大的，之後停在贏家的；平分直接亮平分的那幾位。有邊池只看主池（主池是大家都有份的那個）
//    whyBigger(大的七張, 小的七張, 大的是誰, 小的是誰, 我在不在裡面)   那壹句
//  挑五張用 holdem_ranks.js 的 bestFive，大小用伺服器比牌的那支（holdem_eval.js）。測試 test/web/holdem_compare.test.cjs。
// ================================================================
import { HD_RANK_NAMES, holdemCat, holdemDescribe, holdemName, holdemScore } from "../../../../shared/casino/holdem_eval.js";
import { seatName } from "./holdem_hints.js";
import { bestFive } from "./holdem_ranks.js";

export const COMPARE_MS = 2200; // 先亮的那五張停多久
const digits = sc => [4, 3, 2, 1, 0].map(k => Math.floor(sc / 15 ** k) % 15);
const of = name => (/[A-Za-z0-9]$/.test(name) ? name + " 的" : name + "的"); // 「老K 的」
// 有對子、三條、四條的帶點數，其他只寫牌型：「三條 K」「順子」
const kindOf = cards => { const sc = holdemScore(cards), cat = holdemCat(sc), all = holdemDescribe(cards); return [0, 1, 3, 7].includes(cat) || !all.includes("（") ? all : holdemName(sc); };
const big = text => text + (/[A-Za-z0-9]$/.test(text) ? " 大" : "大");

export function whyBigger(win, lose, winner, loser, mine = true) {
  const a = holdemScore(win), b = holdemScore(lose); if (a === b) return "五張壹樣大，平分";
  const cat = holdemCat(a), kind = kindOf(win), other = kindOf(lose), royal = kind !== other && cat === 8;
  if (cat !== holdemCat(b) || royal) return `${of(winner)}${kind}，比${of(loser)}${big(other)}`;
  const x = digits(a), y = digits(b), i = x.findIndex((n, k) => n !== y[k]), R = n => HD_RANK_NAMES[n], name = holdemName(a);
  const vs = mine ? `${R(x[i])} 比 ${R(y[i])} 大` : `${of(winner)} ${R(x[i])} 比${of(loser)} ${R(y[i])} 大`, left = `，比剩下的牌：${vs}`; // 沒參加的人看：要寫是誰的
  if (cat === 0) return i ? `都沒湊成牌型，比到第 ${i + 1} 張：${vs}` : `都沒湊成牌型，比最大那張：${vs}`;
  if (cat === 5) return i ? `都是同花，比到第 ${i + 1} 張：${vs}` : `都是同花，${vs}`;
  if (cat === 4 || cat === 8) return `都是${name}，${vs}${y[0] === 3 ? "（A2345 的 A 算 1）" : ""}`; // A 2 3 4 5 是最小的順子，看到 A 會以為最大
  if (cat === 6) return i ? `都是葫蘆，三張的壹樣，比那壹對：${vs}` : `都是葫蘆，比三張的：${vs}`;
  if (cat === 2) return i === 0 ? `都是兩對，比大的那對：${vs}` : i === 1 ? `都是兩對，大的壹樣，比小的那對：${vs}` : `都是壹樣的兩對${left}`;
  return i ? `都是${kind}${left}` : `都是${name}，${vs}`;
}

export function compareOf(v) {
  const r = v && v.phase === "over" && !v.showing ? v.res : null; if (!r || r.how !== "showdown" || !r.cards || !r.pots || !r.pots[0]) return null;
  const board = r.board && r.board.length === 5 ? r.board : v.board, main = r.pots[0], me = v.seats.find(s => s.me), seven = id => r.cards[id].concat(board), score = id => holdemScore(seven(id));
  const five = id => (holdemScore(board) === score(id) ? board.slice() : bestFive(seven(id))); // 整副都在桌上：亮桌上那五張
  const wins = main.winners.filter(id => r.cards[id]), rest = main.elig.filter(id => r.cards[id] && !wins.includes(id)).sort((x, y) => score(y) - score(x)); if (!wins.length) return null;
  const mine = !!me && !!r.cards[me.uid], won = mine && wins.includes(me.uid), last = [...new Set(wins.flatMap(five))];
  if (!rest.length || (won && wins.length > 1)) return { first: null, last, line: wins.length > 1 ? "五張壹樣大，平分" : "" };
  const other = mine && !won ? me.uid : rest[0], who = wins.length > 2 ? `${wins.length} 個人` : wins.map(id => seatName(v, id)).join("和");
  return { first: five(other), last, line: whyBigger(seven(wins[0]), seven(other), who, seatName(v, other), mine) };
}
