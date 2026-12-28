// ================================================================
//  德州攤牌怎麼演（12-23，美術統籌看圖：牌還沒翻完，「你贏了」就先出來了）。
//  伺服器壹口氣給結果（v.phase 是 over、v.res）；畫面照這裡壹步壹步來：籌碼收進底池 → 掀底牌 → 剩下的公共牌 → 才公布輸贏、牌型、新的籌碼，在桌上比牌（holdem_compare.js）。
//    showSteps(翻開幾張)   接下來要翻到第幾張：全下在翻牌圈是 [4, 5]
//    showView(v, show)     演到壹半的樣子：給畫桌子的程式用，形狀跟伺服器給的壹樣。show：{ board 翻開幾張, up 底牌掀了沒, mine 我的底牌 }
//    thinkView(v, 演到第幾個動作, 我的底牌)  旅客一位一位動作（翊文 12-27）
//    keepHole(記著的, v)   這手我的底牌：伺服器打完就清空，旅客還在想的時候畫面要靠這份
//    isSplit(結果, 誰)     這手他是平分，不是輸贏
//    sayTimes([每句是這次的第幾個動作], 現在, 前壹句什麼時候, [每句是誰說的], { 誰: 他前壹句什麼時候 }, [每句是不是在回前壹句])  旅客的話各在什麼時候冒：跟著那個動作，兩句之間至少隔 SAY_MS.gap（回話隔 SAY_MS.reply，看得出是在回那句），同壹個人的至少隔 SAY_MS.same（太近的話，後壹句會把前壹句蓋掉，來不及讀）
//  純函式，不碰畫面。測試在 test/web/holdem_show.test.cjs。
// ================================================================
export const SHOW_MS = { pot: 700, cards: 900, flop: 1100, street: 850, result: 500 }; // 每壹步停多久（毫秒）。攤牌伺服器給 10.5 秒，每多翻壹次公共牌再多 1 秒（NUM.casino.holdem 的 showMs、showCardMs）；公布以後要留 8 秒比牌
export const SAY_MS = { act: 600, gap: 900, reply: 1800, same: 3600, most: 4500, cards: 2500 }; // act 壹個動作算多久、gap 兩句之間至少多久、same 同壹個人的兩句至少多久、most 最晚拖多久、cards 底牌翻開多久以後才說話（手機的泡泡放在牌那排，太早會蓋到剛翻開的牌）
export function sayTimes(list, now, last, who = [], by = {}, re = []) {
  let at = last; const was = Object.assign({}, by);
  return list.map((k, i) => { at = Math.max(now + Math.min(SAY_MS.most, Math.max(0, k - 1) * SAY_MS.act), at + (re[i] ? SAY_MS.reply : SAY_MS.gap), (was[who[i]] ?? -Infinity) + SAY_MS.same); if (who[i]) was[who[i]] = at; return at; });
}
export const sayAfter = (last, up) => Math.max(last, up + SAY_MS.cards - SAY_MS.gap); // 攤牌：下壹句最早從什麼時候算
// 旅客的泡泡留多久。手機攤牌以後，左右四位的泡泡蓋在名牌上，只留 SHOWN_SAY_MS：伺服器只給大約 8 秒看誰贏誰輸（12-26）。
// b：{ at 冒出來的時候, until }；upAt：牌掀開的時候（0＝還沒）；side：手機的左右四位
export const BUBBLE_MS = 6000, SHOWN_SAY_MS = 3000;
export const bubbleEnd = (b, upAt, side) => (side && upAt ? Math.min(b.until, Math.max(b.at, upAt) + SHOWN_SAY_MS) : b.until);
export const showSteps = n => [3, 4, 5].filter(k => k > n);
// 這壹下有誰剛全下（賭神版放信封用）。下盲注就沒籌碼的不算：那是新的壹手
// 他全下以後這手就打完的（最後壹位全下跟注），伺服器已經把大家的狀態清掉，要看動作紀錄
const wentAllIn = (v, s) => s.st === "allin" || (v.phase !== "play" && (v.log || []).some(x => x.uid === s.uid && x.a === "allin"));
export const newAllIn = (was, v) => (was && was.pid === v.pid && was.hand === v.hand ? v.seats.filter(s => wentAllIn(v, s) && was.seats.some(o => o.uid === s.uid && o.st === "in")).map(s => s.uid) : []);
export const isShowdown = (was, v) => !!(was && was.phase === "play" && v.phase === "over" && was.hand === v.hand && v.res && v.res.how === "showdown");
// 平分：每個池子都有他的份，抽水扣掉以後變少，不是打輸
export const isSplit = (r, uid) => (r.pots || []).length > 0 && r.pots.every(p => p.winners.length > 1 && p.winners.includes(uid));
// 這個人從底池拿回多少（抽水照每個池子的大小分；除不盡的零頭不管，只差壹兩個籌碼）
const gainOf = (r, uid) => (r.pots || []).reduce((a, p) => a + (p.winners.includes(uid) ? Math.floor((p.amount - Math.floor((r.rake || 0) * p.amount / r.pot)) / p.winners.length) : 0), 0);
// 旅客做決定前停一下（翊文 12-27）：伺服器壹口氣做完，紀錄上寫了每壹下停多久（think）、第幾個動作（k）、做之前（pre）和做完（after）的 [籌碼, 這條街放的, 這手放的, 狀態]。
export function keepHole(kept, v) {
  const me = v.seats.find(s => s.me), hole = (me && me.hole) || [], same = !!kept && kept.pid === v.pid && kept.hand === v.hand;
  return hole.length || !same ? { pid: v.pid, hand: v.hand, hole } : kept;
}
// thinkView(v, 演到第幾個動作, 我的底牌)：下壹位還在想的樣子。公共牌、注、籌碼都退回那個時候；沒有要等的就回原樣
export const thinkPending = (v, shown) => (v.log || []).filter(x => x.think > 0 && x.k > shown);
export function thinkView(v, shown, mine = []) {
  const log = v.log || [], first = log.findIndex(x => x.think > 0 && x.k > shown);
  if (first < 0) return v;
  const next = log[first], street = next.street, over = v.phase === "over";
  const seats = v.seats.map(s => {
    const q = log.slice(0, first).reverse().find(x => x.uid === s.uid && x.street === street && x.after), p = log.slice(first).find(x => x.uid === s.uid && x.pre);
    let stack, bet, put, st, last = null;
    if (q) { [stack, bet, put, st] = q.after; last = { a: q.a, amt: q.amt }; }
    else if (p) { [stack, bet, put, st] = p.pre; if (p.street !== street) bet = 0; }
    else { stack = over && v.res && v.res.pots ? Math.max(0, s.stack - gainOf(v.res, s.uid)) : s.stack; bet = !over && v.street === street ? s.bet : 0; put = s.put; st = s.st; }
    return Object.assign({}, s, { stack, bet, put, st, last, hole: s.me ? (s.hole.length ? s.hole : mine) : st === "fold" || st === "idle" ? [] : [-1, -1] });
  });
  const hi = v.hi && Object.assign({}, v.hi, { pub: (v.hi.pub || []).filter(x => !(x.at > shown)), west: false });
  return Object.assign({}, v, { phase: "play", thinking: true, board: v.board.slice(0, [0, 3, 4, 5][street]), street, res: null, legal: null, deadline: null, toAct: next.uid,
    pot: seats.reduce((a, s) => a + (s.put || 0), 0), curBet: Math.max(0, ...seats.map(s => s.bet || 0)), seats, log: log.slice(0, first) }, hi ? { hi } : null);
}
export function showView(v, show) {
  const r = v.res, cards = r.cards || {};
  return Object.assign({}, v, {
    phase: "play", showing: true, from: show.from == null ? show.board : show.from, toAct: null, legal: null, deadline: null, pot: r.pot, board: v.board.slice(0, show.board), street: Math.max(0, show.board - 2),
    seats: v.seats.map(s => Object.assign({}, s, { stack: Math.max(0, s.stack - gainOf(r, s.uid)), st: cards[s.uid] ? "allin" : s.st, hole: s.me ? cards[s.uid] || show.mine || [] : !cards[s.uid] ? [] : show.up ? cards[s.uid] : [-1, -1] })),
  });
}
// 打牌拿到道具（holdem_got.js）：這手演完、籌碼收好才演。"wait" 再等｜"play" 演｜"text" 只出字（下壹手開始了，或離下壹手剩不到 GOT_NEED 秒）
//   show 攤牌還在演；calm 靜下來幾毫秒了；left 離下壹手幾秒，沒有倒數是 null
export const GOT_CALM = 1600;
const GOT_NEED = 3;
export const gotNow = ({ over, show, calm, left }) => (!over || (left != null && left < GOT_NEED) ? "text" : show || calm < GOT_CALM ? "wait" : "play");
