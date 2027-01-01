// ================================================================
//  德州桌上的說明字（12-25，翊文：「目前整個牌桌狀況如何，現在要做什麼等等的」）。純函式：吃伺服器給的 view，回字，不碰畫面。
//  標準：沒打過的人看任何壹個畫面，都答得出「現在到哪了、為什麼、我該按哪顆（要花多少）」。
//    holdemHint(v, 剩幾秒)   桌緣那行小字 { text, warn 要醒目, rebuy 要給「再帶籌碼上桌」的鈕 }。照順序挑第壹個符合的
//    holdemStage(v, 窄不窄)   底池下面：[「轉牌・剩 3 人」, 「再翻 1 張」]。手機的「翻牌前」多壹個字，少寫壹個「剩」才放得進兩塊名牌中間
//    potLines(v, 窄不窄)      結算：每個池子給了誰、退了多少、抽多少，壹段壹句
//    winLine(v)              「淨贏 16 萬・三條」
//    turnSpot(v)             這是哪壹次輪到我（同壹次就壹樣）；notSent(v, 動作, 在哪頁) 沒送出去的時候寫什麼
//  要放多少壹律讀 legal.call（伺服器照籌碼和上限壓過的），不要自己減。
//  測試 test/web/holdem_hints.test.cjs。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { isSplit } from "./holdem_show.js";

const C = () => NUM.casino.holdem;
export const sum = n => casNum(n).replace(/\d$/, "$& "); // 後面還要接字的金額：「38 萬全部」「5,000 全部」
export const cutNick = s => { let a = [...String(s || "")]; if (a.length > 6) a = [...(String(s).replace(/[（(].*$/, "").trim() || String(s))]; return a.length > 6 ? a.slice(0, 6).join("") + "…" : a.join(""); }; // 暱稱太長會把後面的字擠掉；先拿掉括號裡的職稱，不要切成「梁安（還款專…」
const meOf = v => v.seats.find(s => s.me) || null;
// 這個人叫什麼：我是「你」。結算的時候他可能已經離桌了，名字看 res.nicks
export function seatName(v, uid) { const s = v.seats.find(x => x.uid === uid); return s ? (s.me ? "你" : cutNick(s.nick)) : cutNick(((v.res && v.res.nicks) || {})[uid]); }
// 籌碼夠不夠再發牌：伺服器要 2 個大盲（shared/casino/holdem.js 的 casHStart）
export const needChips = v => 2 * v.level.bb;
const inHand = (v, me) => v.phase === "play" && me.st !== "idle";
export const tooShort = v => { const me = meOf(v); return !!me && !inHand(v, me) && me.stack < needChips(v); };

// 動作的字（名牌、右欄的紀錄都用這份）
const actText = (a, n) => ({ fold: "蓋牌", check: "過牌", call: `跟注 ${casNum(n)}`, raise: `加注到 ${casNum(n)}`, allin: `全下 ${casNum(n)}`, sb: `小盲 ${casNum(n)}`, bb: `大盲 ${casNum(n)}` })[a] || "";
export const lastText = l => (l ? actText(l.a, l.amt) + (l.to ? "（超時）" : "") : "");

// 輪到我、剩最後幾秒：時間到會怎樣。按了蓋牌、全下還沒按確定的時候也要說，不然會以為已經送出去了
export function timeUp(v, left) {
  const me = meOf(v), L = v.legal; if (!me || !L || left * 1000 > C().warnMs) return null;
  return { text: `時間到會自動${L.check ? "過牌" : "蓋牌"}${me.timeouts + 1 >= C().maxTimeouts ? "，還會離座" : ""}`, warn: true };
}
// 輪到我：先說為什麼要放這些，再說要放多少。超時過的，原因照寫，後面加壹句（12-25：沒打過的人看照片，只剩超時那句就不知道為什麼要放錢）
function myTurn(v, me, left) {
  const max = C().maxTimeouts, up = timeUp(v, left); if (up) return up;
  const x = whyPay(v, me);
  return me.timeouts > 0 ? { text: `${x.text.split("　")[0]}　再超時 ${Math.max(1, max - me.timeouts)} 次會離座`, warn: true } : x;
}
function whyPay(v, me) {
  const L = v.legal, last = me.timeouts > 0 ? {} : me.last || {}; // 後面還要接超時那句：盲注的說明先不寫，手機才不會變三行
  if (L.check) return { text: v.street ? "這輪還沒人下注，過牌不用放籌碼" : last.a === "bb" ? `你是大盲，先放了 ${casNum(last.amt)}　沒人加注，過牌不用放籌碼` : "沒人加注，過牌不用放籌碼" };
  if (L.call >= me.stack) return { text: v.curBet - me.bet > L.call ? `要再放 ${sum(v.curBet - me.bet)}，你只剩 ${sum(L.call)}也能跟　輸贏照你放的算` : "跟這壹注要放下全部籌碼" };
  const need = `再放 ${sum(L.call)}才能跟`;
  if (v.street === 0 && v.curBet === v.level.bb) return { text: last.a === "sb" ? `你是小盲，先放了 ${casNum(last.amt)}，${need}` : `大盲是 ${casNum(v.level.bb)}，${need}` };
  const by = (v.log || []).filter(x => x.street === v.street && (x.a === "raise" || x.a === "allin") && x.amt === v.curBet).pop(), who = by && (seatName(v, by.uid) || cutNick(by.nick));
  return { text: who ? `${who}${by.a === "allin" ? "全下" : "加到"} ${casNum(by.amt)}，${need}` : need };
}
export function holdemHint(v, left) {
  const me = meOf(v), log = v.log || [], pick = text => ({ text, warn: false, rebuy: false, ...(typeof text === "object" ? text : {}) });
  if (!me) return pick("");
  if (v.legal) return pick(myTurn(v, me, left));
  if (v.showing) return pick(v.from < 5 ? "沒人再下注，直接翻牌。點桌子可跳過" : "點壹下桌子可以跳過"); // 不寫「現在是什麼牌」：牌還在飛，字會先說出來
  if (v.thinking) return pick("點壹下桌子，直接看結果"); // 旅客在想：要讓人知道可以跳過
  if (inHand(v, me)) {
    if (me.st === "fold") return pick(log.some(x => x.uid === me.uid && x.a === "fold" && x.to) ? "時間到，幫你蓋牌了。下壹手照常玩" : `你蓋牌了，${me.put > 0 ? `這手放的 ${sum(me.put)}不退，` : ""}等這手打完`);
    if (me.st === "allin") return pick("你全下了，這手打完就知道輸贏");
    const l = me.last || {}; if (l.a === "sb" || l.a === "bb") return pick(`你是${l.a === "sb" ? "小盲" : "大盲"}，先放了 ${casNum(l.amt)}　大小盲每手換人`);
  } else if (v.phase !== "over") {
    if (tooShort(v)) return pick({ text: me.stack > 0 ? `桌上的籌碼不到 ${casNum(needChips(v))}，再帶壹些才能玩` : "桌上的籌碼用完了，再帶壹些才能玩", rebuy: true });
    if (v.pairLeft != null && v.pairLeft < needChips(v) && (me.sitOut || (v.phase === "wait" && v.seats.length > 1))) return pick("跟同桌某位今天輸贏到上限了，明天再打，或換人坐");
    if (v.phase === "wait" && v.waitWhy === "busy" && v.seats.length > 1) return pick("有旅客還在別桌打，打完就會自己開始。");
    if (v.phase === "wait") return pick(v.seats.length < 2 ? "按「＋ 邀人」，找館友或館裡的旅客來坐。" : waitFor(v));
    if (me.sitOut) return pick("你這手先不玩，等下壹手。");
  }
  return pick(log.slice(-2).map(e => `${seatName(v, e.uid) || cutNick(e.nick)} ${lastText(e)}`).join("　›　") || (v.phase === "play" ? "發好牌了。" : ""));
}

// 坐著兩個人以上卻開不了，不是我的問題：說等誰。每個人的籌碼都夠，就是旅客今天的額度用完了（shared/casino/holdem.js 的 casHStart）
function waitFor(v) {
  const low = v.seats.filter(s => !s.me && s.stack < needChips(v));
  return low.length ? `等${low.length > 1 ? ` ${low.length} 個人` : seatName(v, low[0].uid)}補籌碼，補好就開下壹手。` : "同桌的旅客沒錢下注了，邀別人來坐。";
}

// 手機直拿把那行拆成兩塊：大字是現在要做的（最後一個逗號後面），前面是原因；「再超時 N 次會離座」變紅牌
export function splitAsk(text) {
  const parts = String(text || "").split("　"), badge = parts.find(x => x.startsWith("再超時")) || "", rest = parts.filter(x => x !== badge);
  const last = rest.pop() || "", i = last.lastIndexOf("，");
  return { pre: rest.concat(i < 0 ? [] : [last.slice(0, i)]).join("，"), big: i < 0 ? last : last.slice(i + 1), badge };
}

// 按了沒送到伺服器（網路斷了、伺服器出錯）：留在同壹頁，寫清楚再按哪壹顆。以前跳回四顆鈕，只閃過壹則提示，沒注意就超時被蓋牌（12-25）
export const turnSpot = v => (v && v.legal && v.at) || ""; // 伺服器給的「第幾手.第幾個動作」
export function notSent(v, a, mode) {
  const me = meOf(v), name = { allin: "確定全下", raise: "加注", check: "過牌", fold: mode === "fold" ? "確定蓋牌" : "蓋牌", call: me && v.legal && v.legal.call >= me.stack ? "全下跟注" : "跟注" }[a];
  return `沒送出去，再按壹次${name ? `「${name}」` : ""}`;
}

// 現在到哪了。攤牌演到壹半的時候，跟著翻開的張數
export function holdemStage(v, small) {
  if (v.phase !== "play") return null;
  const n = v.board.length, left = v.seats.filter(s => s.st === "in" || s.st === "allin").length, at = n < 3 ? "翻牌前" : n === 3 ? "翻牌" : n === 4 ? "轉牌" : v.showing ? "攤牌" : "河牌";
  return [`${at}・${small && n < 3 ? "" : "剩 "}${left} 人`, n < 3 ? "再翻 3 張" : n < 5 ? `再翻 ${5 - n} 張` : v.showing ? "" : "最後壹輪"];
}

// ---------- 結算 ----------
export function winLine(v) {
  const me = meOf(v), r = v.res, n = me && r.net && me.uid in r.net ? r.net[me.uid] : null; if (n == null) return "";
  const even = isSplit(r, me.uid), hand = (r.names || {})[me.uid], much = casNum(Math.abs(n));
  if (!n && !even && (me.last || {}).a === "fold") return "這手沒放籌碼";
  return [n ? (even ? (n > 0 ? "多 " : "抽水後少 ") : n > 0 ? "淨贏 " : "淨輸 ") + much : "", hand].filter(Boolean).join("・");
}
// 主池、邊池各給了誰。別人贏的寫他是什麼牌：輸了要看得出輸在哪。「超過你放的」只寫打到最後、可是那個池子他沒放到的
export function potLines(v, small) {
  const r = v.res, me = meOf(v), names = r.names || {}, pots = Array.isArray(r.pots) && r.pots.length ? r.pots : [{ amount: r.pot, winners: r.winners || [], elig: [] }], many = pots.length > 1, fold = r.how === "fold";
  const who = p => p.winners.map(id => seatName(v, id)).filter(Boolean).join("、") || "離桌的人", mine = p => !!me && p.winners.includes(me.uid);
  const why = p => { if (fold || mine(p)) return ""; if (many && me && names[me.uid] && !(p.elig || []).includes(me.uid)) return "（超過你放的）"; const n = names[p.winners[0]]; return n ? `（${n}）` : ""; };
  const out = [], list = pots.map((p, i) => `${many ? (i ? (pots.length > 2 ? "邊池" + i : "邊池") : "主池") : fold ? (small ? "都蓋牌，底池" : "大家都蓋牌，底池") : "底池"} ${sum(p.amount)}給${who(p)}${why(p)}`);
  out.push(list.shift()); if (!small) out.push(...list.splice(0)); // 手機：短的跟主池排同壹行，邊池自己壹行，才不會變三行壓到牌
  if (r.back && me && r.back.uid === me.uid && r.back.amt > 0) out.push(`多放的 ${sum(r.back.amt)}退你`);
  if (r.rake && !(small && (out.length + list.length > 2 || tooShort(v)))) // 手機只放得下兩行：下面還要放補籌碼的鈕
    out.push(`賭場抽 ${casNum(r.rake)}`);
  return out.concat(list);
}
// 手機名牌上的金額：不留空格、最多四個數字（「1234萬」「52.3萬」），跟頭像放在壹起才寫得下。準的數字在按鍵和結算那幾行
export const small = n => { const step = n >= 1e9 ? 1e7 : n >= 1e8 ? 1e6 : n >= 1e6 ? 1e4 : n >= 1e5 ? 1e3 : 1; return casNum(Math.floor(n / step) * step).replace(/ /g, ""); };
export const netShort = n => (n > 0 ? "+" : n < 0 ? "-" : "") + small(Math.abs(n));
