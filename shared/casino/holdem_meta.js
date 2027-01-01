// ================================================================
//  元宇宙眼鏡（翊文 12-28；決定 0288）。純函式：只改傳進來的 t（桌子）、ctx（wallets、house、day、secret）、w、house。
//  精品部賣，買壹次永久，不能賣回、不能送。自己按才問：手上輪到你的時候，一手最多一次，兩樣選一樣：
//    "odds"  這手的勝算。只用自己的兩張、翻開的公共牌、還沒蓋牌的人數算。偶爾講錯，回給網頁的東西看不出是哪次
//    "habit" 看一位對手今晚的習慣：打了幾手、加注幾次、詐唬被抓到幾次。只用全桌看得到的事，從他坐下那桌開始算
//  每問一次收那桌大盲的一份，進莊家（來源 metaAsk）。一天問幾次有上限。旅客不用。
//  跟有框、隱形眼鏡同一手只能用一樣（變牌、藥水、朱古力、戒指手錶照舊）。問過的那一手名牌亮到打完，看不出問哪一樣。
//
//  【欄位】
//    錢包 w.hdi.meta（1＝有）、metaBuy（買那一下按鈕的代號）、metaDay { day, n 今天問幾次 }
//    座位 s.hi.meta { k "odds", pct, open, wrong } 或 { k "habit", to, nick, hands, raises, caught }；open 問的時候翻了幾張公共牌（之後又翻牌，畫面才寫得出那是什麼時候的勝算）。wrong 只放伺服器，整個 s.hi 不可以直接送網頁
//    座位 s.hi.raised 這手加注過；s.habit { hands, raises, caught } 只放伺服器
//    t.hiLast.metaOops 那手走到攤牌、有人問到的是錯的：打完桌上那一句（不寫是誰）
//
//  【什麼時候叫】（shared/casino/holdem.js）
//    hiMetaStart(t)          casHStart 裡 hiStart 之後
//    hiMetaRaised(t, s)      加注（含全下蓋過別人）的時候
//    hiMetaSettle(t, ctx)    hdSettle 裡 hiSettle 之後
//    hiMetaAsk(...)          casHItem（item "meta"，ask "odds"｜"habit"，to 看誰）
//    hiMetaView(v, t, uid, ctx)   casHView 最後
// ================================================================
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { casHouseMove } from "./book.js";
import { casCfStart, casCfMark } from "./cashflow.js";
import { holdemScore, holdemCat } from "./holdem_eval.js";
import { hiFix, hiIsGod, hiNote } from "./holdem_items.js";
import { HD_META } from "./holdem_items_say.js";

const mtC = () => NUM.casino.holdem.items.meta, mtN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
export const hiMetaOn = () => !!(NUM.casino.holdem.items.on && mtC().on);
const mtSell = () => !!(NUM.casino.holdem.items.on && mtC().sell);
export const hiMetaFee = t => Math.round(t.bl[1] * mtC().ask);
const mtLeft = (h, day) => Math.max(0, mtC().perDay - (h.metaDay && h.metaDay.day === day ? mtN(h.metaDay.n) : 0));

// ---------- 精品部買 ----------
export function casMetaShop(w) {
  if (!mtSell()) return null;
  const h = hiFix(w), C = mtC();
  return { price: C.price, owned: !!h.meta, askBB: C.ask, perDay: C.perDay, why: h.meta ? "" : w.chips < C.price ? "籌碼不夠。" : "" };
}
// id＝這壹下按鈕的代號：回覆掉了重送回 again，不多扣
export function casMetaBuy(w, house, id) {
  if (!mtSell()) return { ok: false, reason: "現在沒有賣這個。" };
  const h = hiFix(w), key = String(id || "").slice(0, 40), price = mtC().price;
  if (!key) return { ok: false, reason: "畫面不是最新的，重新整理壹下。" };
  if (h.metaBuy === key) return { ok: true, again: true };
  if (h.meta) return { ok: false, reason: "你已經有了。" };
  if (w.chips < price) return { ok: false, reason: "籌碼不夠。" };
  w.chips -= price;
  casHouseMove(house, "truckItem", price);
  h.meta = 1; h.metaBuy = key;
  return { ok: true, price };
}

// ---------- 問 ----------
// 現在能不能問。回原因，能問回 ""
export function hiMetaWhy(t, uid, ctx) {
  if (!hiMetaOn()) return "還沒開放。";
  if (!hiIsGod(t)) return "傳統版沒有道具。";
  const s = t.seats[uid], w = ctx.wallets && ctx.wallets[uid];
  if (!s) return "你不在這桌。";
  if (s.npc) return "旅客不用這個。";
  if (!w) return "錢包讀不到。";
  const h = hiFix(w), mine = s.hi || {};
  if (!h.meta) return "你沒有元宇宙眼鏡。";
  if (t.phase !== "play" || s.st !== "in" || t.toAct !== uid) return "輪到你的時候才能用。";
  if (mine.meta) return "這手問過了。";
  if (mine.used === "us" || mine.used === "west") return "這手用過別的眼鏡了。";
  if (t.order.some(id => t.seats[id].st === "allin")) return "有人全下了，不能用。";
  if (mtLeft(h, ctx.day) <= 0) return "今天問滿了。";
  return w.chips < hiMetaFee(t) ? "籌碼不夠。" : "";
}

// 勝算（0～1）：對手的兩張和還沒翻的公共牌，從「不是我手上、不是桌面」的牌裡抽。不看牌堆和別人的手牌
function mtEquity(hole, board, foes, rnd, times = 2000) {
  const rest = [];
  for (let c = 0; c < 52; c++) if (!hole.includes(c) && !board.includes(c)) rest.push(c);
  const open = 5 - board.length, need = open + 2 * foes;
  let win = 0;
  for (let n = 0; n < times; n++) {
    for (let i = 0; i < need; i++) { const j = i + Math.floor(rnd() * (rest.length - i)), x = rest[i]; rest[i] = rest[j]; rest[j] = x; }
    const full = board.concat(rest.slice(0, open)), mine = holdemScore(hole.concat(full));
    let ties = 0, lost = false;
    for (let f = 0; f < foes && !lost; f++) { const sc = holdemScore([rest[open + 2 * f], rest[open + 2 * f + 1]].concat(full)); if (sc > mine) lost = true; else if (sc === mine) ties++; }
    if (!lost) win += 1 / (ties + 1);
  }
  return win / times;
}
const mtPct = x => Math.max(1, Math.min(99, Math.round(x)));
function mtOdds(t, uid, ctx) {
  const s = t.seats[uid], foes = t.order.filter(id => id !== uid && (t.seats[id].st === "in" || t.seats[id].st === "allin")).length;
  // 種子帶著手上和桌面的牌：同一桌重開、手數從頭算，也不會照舊的順序
  const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|hmeta|${ctx.day}|${t.pid}|${t.hand}|${uid}|${s.hole}|${t.board}`, ctx.day));
  const miss = rnd() < mtC().wrong, up = rnd() < 0.5;
  const real = mtPct(mtEquity(s.hole, t.board, foes, rnd) * 100), pct = miss ? mtPct(real + (up ? mtC().off : -mtC().off)) : real;
  return { k: "odds", pct, open: t.board.length, wrong: pct !== real };
}
const mtHabit = s => (s.habit || (s.habit = { hands: 0, raises: 0, caught: 0 }));
// 給網頁的那份答案：拿掉只放伺服器的欄位
const mtShow = a => { const { wrong, ...x } = a; return x; };

export function hiMetaAsk(t, uid, ask, to, ctx, hand, now) {
  const no = reason => ({ ok: false, write: false, reason });
  if (ask !== "odds" && ask !== "habit") return no("看不懂要問什麼。");
  const s = t.seats[uid], done = s && hand === t.hand && s.hi && s.hi.meta;
  if (done && done.k === ask && (ask === "odds" || done.to === to)) return { ok: true, again: true, write: false, meta: mtShow(done) }; // 重送：不多扣
  if (hand !== t.hand) return { ok: false, write: false, stale: true, reason: "桌上已經往下打了。" };
  const why = hiMetaWhy(t, uid, ctx);
  if (why) return no(why);
  const o = ask === "habit" && t.order.includes(to) ? t.seats[to] : null; // 只認這桌坐著的人：直接拿網頁給的字查，"constructor" 這種也查得到東西
  if (ask === "habit" && (!o || to === uid || o.leaving)) return no("要選一位同桌的對手。");
  // 先扣錢再回答，同一筆交易
  const w = ctx.wallets[uid], h = hiFix(w), fee = hiMetaFee(t), left = mtLeft(h, ctx.day);
  casCfStart(w, ctx.day, now); w.chips -= fee; casCfMark(w, "metaAsk", ctx.day, now); // 收支紀錄：牌桌上扣的錢不另外記的話會混進「其他往來」
  casHouseMove(ctx.house, "metaAsk", fee);
  h.metaDay = { day: ctx.day, n: mtC().perDay - left + 1 };
  const ans = o ? Object.assign({ k: "habit", to, nick: o.nick }, mtHabit(o)) : mtOdds(t, uid, ctx);
  (s.hi || (s.hi = {})).meta = ans;
  hiNote(t, { k: "meta", uid, nick: s.nick }); // 全桌只知道他問了
  return { ok: true, meta: mtShow(ans) };
}

// ---------- 對手習慣、打完那一句 ----------
export function hiMetaStart(t) {
  if (!hiMetaOn() || !hiIsGod(t)) return;
  for (const id of t.order) { const s = t.seats[id]; if (s.hole.length) mtHabit(s).hands++; }
}
export function hiMetaRaised(t, s) {
  if (!hiMetaOn() || !hiIsGod(t)) return;
  (s.hi || (s.hi = {})).raised = true;
  mtHabit(s).raises++;
}
// 詐唬被抓到：加注過、走到攤牌、輸了，而且亮出來的只有高牌，或只有公共牌自己就有的對子
function mtBluffed(hole, board) {
  const cards = hole.concat(board), cat = holdemCat(holdemScore(cards));
  if (cat === 0) return true;
  if (cat > 2) return false;
  const count = a => a.reduce((n, c) => { n[(c % 13 + 12) % 13]++; return n; }, new Array(13).fill(0)), all = count(cards), pub = count(board); // 照大小排：2 最前、A 最後
  const used = all.map((n, r) => (n >= 2 ? r : -1)).filter(r => r >= 0).slice(-cat); // 只看牌型真的用到的那幾對（最大的）
  return cat === 0 || used.every(r => pub[r] >= 2);
}
export function hiMetaSettle(t, ctx) {
  if (!hiMetaOn() || !hiIsGod(t) || !t.res || t.res.how !== "showdown") return;
  const dealt = t.order.map(id => t.seats[id]).filter(s => s && s.hole.length);
  for (const s of dealt) if (s.hi && s.hi.raised && s.st !== "fold" && !s.leaving && !t.res.winners.includes(s.uid) && mtBluffed(s.hole, t.board)) mtHabit(s).caught++;
  if (t.hiLast && dealt.some(s => s.hi && s.hi.meta && s.hi.meta.wrong)) {
    const lines = HD_META.oops;
    t.hiLast.metaOops = lines[secretSeed(`${ctx.secret || ""}|hmetaoops|${ctx.day}|${t.pid}|${t.hand}`, ctx.day) % lines.length];
  }
}

// ---------- 畫面 ----------
// 併進 casHView 做好的 v。開關關著什麼都不加
export function hiMetaView(v, t, uid, ctx) {
  if (!v.hi || !hiMetaOn()) return;
  if (t.phase === "play") for (const x of v.seats) { const hi = t.seats[x.uid].hi; if (hi && hi.meta) x.lit = true; }
  const L = t.hiLast;
  if (L && L.hand === t.hand && t.phase !== "play" && L.metaOops) v.hi.metaOops = L.metaOops;
  const s = t.seats[uid], w = ctx.wallets && ctx.wallets[uid];
  if (!s || !w || !v.hi.have || !hiFix(w).meta) return;
  v.hi.have.meta = { left: mtLeft(hiFix(w), ctx.day), fee: hiMetaFee(t), perDay: mtC().perDay };
  v.hi.why.meta = hiMetaWhy(t, uid, ctx);
  if (s.hi && s.hi.meta) v.hi.meta = mtShow(s.hi.meta);
}
