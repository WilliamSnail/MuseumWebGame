// ================================================================
//  德州撲克的立體桌（12-23，翊文：「德州也要改成立體的」，樣圖八張他說「照這樣做」）：把狀態畫成桌上的零件。
//    還沒開桌、被邀請來坐、打牌都在同壹張桌子：六個位子、中間（選盲注，或公共牌和底池）、桌緣壹條（牌子、拉桿、按鍵）。
//  只畫畫面：不碰伺服器，要做什麼叫 do（ui_casino_holdem.js 傳進來）。位子、桌緣用 ui_casino_seats.js 那壹套。
//  立體的桌子（blackjack_table_3d.js）照這些元件的位置放東西：.seats-heap（籌碼堆，data-chips="顏色:幾枚"）、.seats-slide（拉桿，data-at 0～1）、.seats-btn（莊家鈕）、.hd-board（公共牌）。
//  樣式在 css/rooms/casino/holdem.css（前綴 hd-，桌子加上 hd-felt）。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { holdemDescribe } from "../../../../shared/casino/holdem_eval.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { tipOn } from "../../core/ui_tip.js";
import { npcName } from "../../panels/ui_npc_card.js";
import { handEl } from "./ui_casino.js";
import { CHIPS, betSpot } from "./ui_casino_blackjack.js";
import { howtoEl } from "./holdem_howto.js";
import { holdemIcon } from "./holdem_icons.js";
import { emptySeat, npcFace, goingTag, seatEl } from "./ui_casino_seats.js";
import { queueLine } from "./ui_seat_ask.js";
import { casWaitSeat } from "./ui_npc_off.js";
import { holdemHint, holdemStage, lastText, cutNick, turnSpot, seatName, netShort, potLines, small as tiny, sum, timeUp, tooShort, winLine } from "./holdem_hints.js";
import { myCards, onBoard } from "./holdem_ranks.js";
import { compareOf } from "./holdem_compare.js";
import { seeNow } from "./holdem_squeeze.js";
import { tuneKey, tuneSheet } from "./holdem_tune.js";
import { decorSeats, edBadge, editionPick, isGod, itemBar, tableNotes, playChip, wornPic, watchKey } from "./holdem_items_ui.js";
import { bubbleEnd, isSplit } from "./holdem_show.js";
import { askKids, isPhone, raisePanel, sayEl, toolKey } from "./holdem_phone.js";
import { yieldWaitText } from "./ui_seat_ask.js";

const C = () => NUM.casino.holdem;
export const narrow = () => window.innerWidth <= 760; // 手機：位子小，狀態寫進名牌那壹行
export const buyRange = lv => { const bb = C().levels[lv][1]; return [bb * C().buyMinBB, Math.min(C().buyMax, bb * C().buyMaxBB)]; };
const STREETS = ["翻牌前", "翻牌", "轉牌", "河牌"];
const LV_COLOR = [0, 1, 2, 4]; // 四種盲注的籌碼是第幾色（blackjack.css 的 c0～c5）

// ---------- 字 ----------
// 回傳 { text, mine, low }：輪到我（最明顯）、輪到別人、結算（下壹手幾秒後開始）、等人（不倒數）
export function holdemTurn(v, left) {
  const act = v.phase === "play" && v.toAct ? v.seats.find(s => s.uid === v.toAct) : null;
  if (act && v.thinking) return { text: `${cutNick(act.nick)} 想壹下…`, mine: false, low: false };
  if (act) return { text: `${act.me ? "輪到你" : `輪到 ${cutNick(act.nick)}`}・${left} 秒`, mine: !!act.me, low: !!act.me && left * 1000 <= C().warnMs };
  if (v.showing) return { text: "攤牌", mine: false, low: false };
  if (v.phase === "over" && v.deadline) return { text: `下壹手 ${left} 秒後開始`, mine: false, low: false };
  return { text: v.seats.length < 2 ? "再壹個人就開始" : "等下壹手", mine: false, low: false };
}
// 賭神版：發下來直接看得到，還是先蓋著自己翻（holdem_squeeze.js）。隨時可以切
const seeKey = act => { const on = seeNow(); return h("button", { type: "button", class: "hd-rankkey hdq-see" + (on ? " on" : ""), "aria-pressed": String(on), "aria-label": "直接看牌", onClick: act.see }, h("i", { "aria-hidden": "true" }), h("span", null, narrow() ? "直接看" : "直接看牌")); };
const folded = s => s.st === "fold" || (s.st === "idle" && !!s.last && s.last.a === "fold");
const netText = n => (n > 0 ? `贏 ${casNum(n)}` : n < 0 ? `輸 ${casNum(-n)}` : "沒輸沒贏");
// 倒數旁邊那顆：寫我現在是什麼牌，按了打開牌型表（holdem_ranks.js）。寫「你有」，輪到別人的時候才不會看成別人的牌；整個牌型都在公共牌上，寫「桌上有」（大家都有）
function ranksKey(v, st, act) {
  // 手機旁邊還有看錶鈕，或賭神版有「直接看」而牌型名稱長的時候寫短的（拿掉「你有」和括號），倒數和牌型都不被切掉
  const mine = v.phase === "play" ? myCards(v) : null, short = narrow() && isGod(v) && v.hi && (v.hi.watch || (mine && holdemDescribe(mine).length > 5)), say = m => (short ? holdemDescribe(m).split("（").join(" ").split("）").join("").split(" 帶 ").join("帶").split(" 高").join("高") : holdemDescribe(m));
  const have = mine ? (onBoard(mine, v.board) ? (short ? (say(mine).length > 4 ? "" : "桌上") : "桌上有") : short ? "" : "你有") + say(mine) : "", on = st.side === "ranks" && (st.sideOpen || st.wide);
  return h("button", { type: "button", class: "hd-rankkey" + (on ? " on" : "") + (have.length > 8 ? " long" : ""), "aria-pressed": String(on), "aria-label": (have ? have + "。" : "") + "看牌型表", onClick: act.ranks }, icon("cards"), h("span", null, have || "牌型表"));
}

// ---------- 籌碼堆 ----------
// name：底池 pot、四疊盲注 lv0～lv3；手邊的不用給（casino_chip_moves.js 照坐在哪個位子認）
const heapEl = (chips, cls = "", name = null) => h("span", { class: "seats-heap" + (cls ? " " + cls : ""), "data-chips": chips, "data-heap": name, "aria-hidden": "true" });
// 這筆錢疊成幾疊（大的在前面；壹疊最多 10 枚）。只是好看，金額看旁邊的字。太少枚就把壹枚大的換成十枚小的，才像壹堆
export function heapOf(n, piles = 3) {
  const out = []; let left = Math.max(0, Math.floor(n) || 0);
  for (let i = CHIPS.length - 1; i >= 0 && out.length < piles; i--) for (let k = Math.floor(left / CHIPS[i][0]); k > 0 && out.length < piles; k -= 10) { out.push([i, Math.min(10, k)]); left -= Math.min(10, k) * CHIPS[i][0]; }
  const last = out[out.length - 1];
  if (last && last[0] > 0 && out.length < piles && out.reduce((a, x) => a + x[1], 0) < 5) { last[1]--; if (!last[1]) out.pop(); out.push([last[0] - 1, 10]); }
  if (out.length === 1 && piles > 2 && out[0][1] > 5) { const [i, k] = out[0], third = Math.floor(k / 3); out.splice(0, 1, [i, k - 2 * third], [i, third], [i, third]); } // 只有壹種籌碼：分成三疊，不然立體的會放大成壹根柱子
  return out.map(([i, k]) => CHIPS[i][1] + ":" + k).join(" ");
}
// 要帶上桌的那三疊：k 是拉桿的 0～1，越多越高
const growHeap = (c, k) => [[c, 3 + Math.round(k * 9)], [c === 2 ? 1 : 2, 4 + Math.round(k * 10)], [c, 2 + Math.round(k * 9)]].map(x => x.join(":")).join(" ");

// ---------- 位子 ----------
// 自己坐下面，其他人照入座的順序從左下往順時針排；人少就先坐上面，看起來才像圍著桌子
const SPOTS = [[], ["top"], ["lu", "ru"], ["lu", "top", "ru"], ["ll", "lu", "ru", "rl"], ["ll", "lu", "top", "ru", "rl"]];
const ALL = ["ll", "lu", "top", "ru", "rl"];
function seatOf(v, s, spot, o) {
  const small = narrow(), res = v.phase === "over" ? v.res : null, net = res && res.net && s.uid in res.net ? res.net[s.uid] : null, rest = v.phase === "wait", out = !rest && folded(s), hand = res && res.names && res.names[s.uid];
  const cards = s.sitOut || (out && !s.me) ? null : (res && res.cards && res.cards[s.uid]) || (s.hole && s.hole.length ? s.hole : null);
  const log = v.log || [], latest = v.phase === "play" && log.length ? log[log.length - 1].uid === s.uid : false;
  const done = net != null ? [hand, isSplit(res, s.uid) ? "平分" : netText(net)].filter(Boolean).join(" ") : "", last = s.sitOut ? "等下壹手" : rest ? "" : lastText(s.last) || (s.st === "allin" ? "全下" : "");
  const money = "桌上 " + casNum(s.stack), line = small ? (net != null ? netShort(net) : s.sitOut ? "等下壹手" : out ? "蓋牌" : tiny(s.stack)) : casNum(s.stack);
  const state = s.me ? "" : small ? (net != null ? (hand && hand.length > 4 ? [hand.slice(0, -3), h("wbr"), hand.slice(-3)] : hand) : latest ? last : "") : done || last, who = s.npc ? npcName(String(s.uid).replace(/^npc:/, ""), s.nick) : s.me ? "你" : s.nick;
  const el = seatEl({ spot, uid: s.uid, you: s.me, name: who, face: s.npc ? npcFace(s.uid, s.nick) : null, tag: s.npc ? h("span", { title: "館內的旅客，不是真人" }, "客") : null, line, label: `${s.me ? "你" : s.nick}的位子，${money}`,
    cards: h("div", { class: "hd-row" }, cards ? handEl(cards, { label: `${s.me ? "你" : s.nick}的牌`, lit: v.lit }) : s.me ? h("div", { class: "cas-hand blackjack-slots", "aria-hidden": "true" }, h("span"), h("span")) : null, s.stack > 0 ? heapEl(heapOf(s.stack)) : null), n: 2,
    state: state || null, tone: net != null && isSplit(res, s.uid) ? "" : net > 0 ? "win" : net < 0 ? "lose" : "", bet: o.bet > 0 ? betSpot(o.bet, "", small ? tiny : casNum).el : null, bub: o.bub, turn: v.phase === "play" && v.toAct === s.uid, dim: out || s.sitOut || s.leaving });
  for (const w of [s.worn, s.watch]) if (w && w !== "jade") el.querySelector(".seats-plate").append(wornPic(w)); // 他戴著的戒指、手錶（玉尾戒人人有，不放）
  if (s.btn) el.append(h("span", { class: "seats-btn", title: "莊家牌：三個人以上，從他左邊開始先放籌碼；只有兩個人，他放小盲" }, "D"));
  if (res && (res.winners || []).includes(s.uid)) el.classList.add("win"); // 底池的籌碼飛給有 .win 的人
  if (!s.me && cards && cards.some(c => c >= 0)) el.classList.add("hd-shown"); // 有人的牌掀開了：手機左右四位的泡泡改蓋名牌，不蓋牌
  if (net != null && !s.me) el.classList.add("hd-done"); // 手機：頭像小壹點，名牌才寫得下輸贏；牌型放在牌的旁邊
  if (latest || net != null) { const x = el.querySelector(".seats-state"); if (x) x.classList.add("hd-last"); }
  if (s.going) { const t = goingTag(s.going); if (!el.querySelector(".hd-last")) t.classList.add("hd-last"); el.querySelector(".seats-plate").after(t); } // 手機只放得下壹個：剛動作、結算寫那個，其他時候寫他打完去哪
  return el;
}
const hollow = spot => h("div", { class: "seats-seat cas-seat hd-empty at-" + spot, dataset: { uid: "e-" + spot } }, h("div", { class: "blackjack-spot" }, h("span", { class: "blackjack-ring" })), h("small", null, "空位"));
function around(v, me, make, blank) {
  const lead = !me && v.wait ? v.seats.find(s => s.uid === v.wait.npc) : null; // 要讓給我的那位畫在下面
  const at = me ? v.seats.indexOf(me) : -1, others = (at < 0 ? v.seats.filter(s => s !== lead) : v.seats.slice(at + 1).concat(v.seats.slice(0, at))).slice(0, 5), spots = SPOTS[others.length];
  const seats = ALL.map(p => { const i = spots.indexOf(p); return i < 0 ? blank(p) : make(others[i], p); });
  const last = lead || (at < 0 && v.seats.length > 5 ? v.seats.find(s => !others.includes(s)) : null);
  if (last) seats.push(make(last, "me")); // 還沒坐下：要讓位的那位（或六位都有人時的最後一位）畫在下面
  return seats;
}

// ---------- 中間：公共牌、底池；結果放在桌緣 ----------
function boardEl(v) {
  const left = 5 - v.board.length;
  return h("div", { class: "hd-board", role: "group", "aria-label": "公共牌" }, v.board.length ? handEl(v.board, { label: "公共牌", lit: v.lit }) : null, left > 0 ? h("div", { class: "cas-hand blackjack-slots", "aria-hidden": "true" }, Array.from({ length: left }, () => h("span"))) : null);
}
function potEl(v) {
  const n = v.phase === "over" && v.res ? v.res.pot : v.pot; if (!(n > 0)) return null;
  const inPot = v.phase === "over" ? n : n - v.seats.reduce((a, s) => a + (s.bet || 0), 0); // v.pot 連這輪下注圈裡的都算；籌碼還在圈裡，底池就先不疊
  return tipOn(h("div", { class: "hd-pot" + (inPot >= 1e8 ? " hp-yi" : "") }, heapEl(heapOf(inPot, 5), "", "pot"), h("span", null, "底池 " + (t => (narrow() ? t.split(" ").join("") : t))(casNum(n >= 1e6 && n < 1e8 ? Math.floor(n / 1e4) * 1e4 : n))), (holdemStage(v, narrow()) || []).filter(Boolean).map(t => h("small", { class: "hd-stage" }, t))), { title: "底池", what: "這壹手大家放進去的籌碼，贏的人全拿（有人全下時會分主池、邊池）。", how: [`每手抽 ${v.rake.pct}%，最多 ${v.rake.capBB} 個大盲（${casNum(v.rake.cap)}），進莊家`, "只有底池超過 2 個大盲才抽"] });
}
function resultEl(v, me) {
  const r = v.phase === "over" ? v.res : null; if (!r) return null;
  const n = me && r.net && me.uid in r.net ? r.net[me.uid] : null, even = n != null && isSplit(r, me.uid), why = (compareOf(v) || {}).line;
  return h("div", { class: "cas-result seats-result hd-result k-" + (even ? "push" : n > 0 ? "win" : n < 0 ? "lose" : "push"), role: "status" }, h("b", null, n == null ? "這手你沒參加" : even ? "平分" : n > 0 ? "你贏了" : n < 0 ? "你輸了" : "沒輸沒贏"),
    h("span", null, why ? winLine(v).split("・")[0] : winLine(v)), why ? h("small", { class: "hd-why" + (why.length > 17 ? " long" : "") }, why) : null);
}

// ---------- 桌緣 ----------
const KIND = [[/取消|先不要/, "hd-no"], [/蓋牌/, "stand"], [/半池|底池/, "hd-part"], [/加注/, "hd-up"], [/全下/, "hd-all"]]; // 平面桌子的按鍵顏色；立體的在 blackjack_table_3d.js 的 KEY_COLORS，兩邊要壹樣
const PIC = [[/取消|先不要|半池|底池/, null], [/蓋牌/, "fold"], [/全下/, "all"], [/加注/, "raise"], [/跟注/, "call"], [/過牌/, "check"]]; // 動作的小圖示；取消、加半池、加底池不放，主次才分得出來
const pic = text => { const n = (PIC.find(([re]) => re.test(text)) || [])[1]; return n ? holdemIcon(n) : null; };
const key = (text, small, go, busy, cls = "") => btn([pic(text), text, small ? h("small", null, small) : null], go, ["big", (KIND.find(([re]) => re.test(text)) || [])[1], cls].filter(Boolean).join(" "), { disabled: busy ? true : null });
const keys = (cols, ...list) => h("div", { class: "blackjack-acts", style: "grid-template-columns:" + cols }, list);
const tip = (t, warn) => h("p", { class: "seats-tip" + (warn ? " warn" : ""), role: warn ? "alert" : null }, t);
const parts = t => t.split("　").flatMap((x, i) => [i ? "　" : null, h("span", null, x)]).filter(Boolean); // 兩句的從中間斷行，不斷在句子裡
const hintOf = (v, left, say, first) => (first ? { text: first, warn: true } : say ? timeUp(v, left) || { text: say, warn: false } : holdemHint(v, left));
const hintEl = (v, left, say = "", first = "", big = false) => { const x = hintOf(v, left, say, first), el = tip(big ? askKids(x) : parts(x.text), x.warn); el.classList.add("hd-hint"); if (big) el.classList.add("hp-ask"); el.dataset.say = say; el.dataset.first = first; el.dataset.text = x.text; return el; }; // say：問「確定嗎」的那句；first：沒送出去、還在送，比什麼都先寫
function clockEl(v, left, more) {
  const t = holdemTurn(v, left);
  return h("p", { class: "cas-count hd-clock" + (t.mine ? " mine" : "") + (t.low ? " low" : ""), style: barOf(v, left), "data-keep": "", role: "timer" }, h("span", { class: "hd-left" }, t.text), more ? h("span", null, "　" + more) : null);
}
const barOf = (v, left) => "--k:" + (v.phase === "play" && v.toAct ? Math.max(0, Math.min(1, left * 1000 / C().turnMs)).toFixed(3) : 0); // 長條剩多少（用了朱古力、手錶超過壹整條就滿格）
// 倒數每半秒換字，不重畫桌子
export function paintClock(root, v, left) {
  const el = root.querySelector(".hd-clock"), t = holdemTurn(v, left); if (!el) return;
  const s = el.querySelector(".hd-left"); if (s && s.textContent !== t.text) s.textContent = t.text;
  el.classList.toggle("low", t.low); el.setAttribute("style", barOf(v, left));
  const p = root.querySelector(".hd-hint"), x = p && hintOf(v, left, p.dataset.say, p.dataset.first); if (p && p.dataset.text !== x.text) { p.dataset.text = x.text; p.replaceChildren(...(p.classList.contains("hp-ask") ? askKids(x) : parts(x.text))); p.classList.toggle("warn", x.warn); } // 剩 10 秒，那行換成時間到會怎樣
}
// 拉桿：st.slide 留著同壹個節點，拉到壹半桌子重畫也不會斷。o：{ id, min, max, step, value, label, on }
function slideEl(st, o) {
  const id = [o.id, o.min, o.max, o.step].join(), at = n => (o.max > o.min ? (n - o.min) / (o.max - o.min) : 1);
  if (!st.slide || st.slide.id !== id) {
    const input = h("input", { type: "range", min: String(o.min), max: String(o.max), step: String(o.step), "aria-label": o.label }), bar = h("span", { class: "seats-slide" }, input);
    // 最多的那格不壹定剛好是壹步：拉到最後壹步就當最多
    input.addEventListener("input", () => { const n = Number(input.value); st.slide.on(n > o.max - o.step ? o.max : n); });
    st.slide = { id, input, bar, el: h("div", { class: "hd-slide" }, h("span", null, casNum(o.min)), bar, h("span", null, casNum(o.max))) };
  }
  const x = st.slide; x.on = o.on;
  if (Number(x.input.value) !== o.value) x.input.value = String(o.value);
  x.input.setAttribute("aria-valuetext", casNum(o.value)); x.bar.dataset.at = at(o.value).toFixed(3); x.bar.style.setProperty("--at", x.bar.dataset.at);
  return x.el;
}
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// 空位。手機上面那排很窄：「5 位可邀」寫成「5 位」
function invSeat(p, inv, act) {
  const el = emptySeat(p, inv.n, inv.why, act.invite), small = isPhone() && inv.n && el.querySelector("small"); if (small) small.textContent = `${inv.n} 位`;
  return el;
}
function playRail(st, v, me, o, act) {
  const L = v.legal, phone = isPhone(), mode = L || st.mode === "leave" ? st.mode : "", clock = more => clockEl(v, o.left, more), now = () => h("div", { class: "hd-now" }, clock(""), isGod(v) && v.hi && v.phase === "play" ? watchKey(st, v.hi, act) : null, ranksKey(v, st, act), isGod(v) ? seeKey(act) : null), back = () => act.mode(""),
    first = st.sending === "slow" ? "還在送，網路有點慢" : L && st.unsent && st.unsent.at === turnSpot(v) ? st.unsent.text : "";
  if (mode === "leave") return [clock(""), hintEl(v, o.left, `這手還沒打完。離桌就是蓋牌：放進底池的 ${casNum(me.put)} 拿不回來，手邊的 ${casNum(me.stack)} 回錢包。`), keys("1fr 1.6fr", key("先不要", "", back), key("蓋牌離桌", "", () => act.leave(true)))]; // 動作還在送也離得開
  if (v.showing) return [clock(""), hintEl(v, o.left)];
  if (v.phase !== "play" || !L) {
    const broke = tooShort(v), over = v.phase === "over" && v.res, covered = v.phase === "wait" && v.seats.length < 2 && !st.wide && st.sideOpen; // 說明蓋住牌桌，看不到邀人的鈕
    // 輸光的那手：倒數先收起來（沒有籌碼，下壹手本來就輪不到他），留位置給「輸給誰」和補籌碼的鈕
    return [over && broke ? null : now(), resultEl(v, me), over ? h("p", { class: "seats-tip hd-pots" }, potLines(v, narrow()).map(t => h("span", null, t))) : hintEl(v, o.left, covered ? "看完收起來，就能邀人。" : ""), broke ? keys("1fr", key("再帶籌碼上桌", "", act.rebuy, st.busy, "hd-one")) : null];
  }
  const all = L.maxTo - me.bet; // 全下實際放進去多少（同桌的人都比較少的時候，不會是全部）
  if (mode === "fold") return [now(), hintEl(v, o.left, "過牌不用放籌碼，還是要蓋牌？", first), keys("1fr 1.6fr", key("過牌", "不放籌碼", () => act.send("check"), st.busy), key("確定蓋牌", "放棄這手", () => act.send("fold"), st.busy))];
  if (mode === "allin") return [phone ? h("div", { class: "hd-now" }, clock("")) : clock(`全下 ${casNum(all)}？`), phone ? h("p", { class: "hp-num" }, h("b", null, `全下 ${casNum(all)}？`), h("small", null, `加到 ${casNum(L.maxTo)}，再放 ${casNum(all)}`)) : null, hintEl(v, o.left, all < me.stack ? `輸了這 ${sum(all)}就沒了。同桌的人最多跟到這裡，其他的留著。` : `輸了這 ${sum(all)}就沒了，錢包的不受影響。`, first), keys("1fr 1.6fr", key("先不要", "", phone && st.allinFrom === "raise" ? () => act.mode("raise") : back, st.busy), key("確定全下", casNum(all), () => act.send("allin"), st.busy))];
  if (mode === "raise" && phone) return [now(), first ? hintEl(v, o.left, "", first) : null, ...raisePanel(st, v, me, act),
    keys("1fr 2.4fr", key("取消", "", back, st.busy), key("加注", "到 " + casNum(st.raise), () => (st.raise >= L.maxTo ? act.mode("allin") : act.send("raise", st.raise)), st.busy, "hp-big"))];
  if (mode === "raise") {
    const at = n => clamp(n, L.minTo, L.maxTo), half = at(v.curBet + Math.floor(v.pot / 2)), pot = at(v.curBet + v.pot);
    return [clock(first || "加注到 " + casNum(st.raise)), slideEl(st, { id: "raise" + v.hand + v.street, min: L.minTo, max: L.maxTo, step: Math.max(1, Math.floor(v.level.bb / 2)), value: st.raise, label: "加注加到多少", on: act.raise }),
      keys("1fr 1fr 1fr 1.6fr", key("取消", "", back, st.busy), key("加半池", casNum(half), () => act.raise(half), st.busy), key("加底池", casNum(pot), () => act.raise(pot), st.busy), key("加注", "再放 " + casNum(st.raise - me.bet), () => (st.raise >= v.legal.maxTo ? act.mode("allin") : act.send("raise", st.raise)), st.busy))];
  }
  const list = [key("蓋牌", "放棄", act.fold, st.busy), L.check ? key("過牌", "不放籌碼", () => act.send("check"), st.busy) : key(L.call >= me.stack ? "全下跟注" : "跟注", casNum(L.call), () => act.send("call"), st.busy)];
  const open = L.canRaise && L.minTo < L.maxTo; // 手機：能加注的時候「全下」收在加注那頁裡
  if (open) list.push(key("加注", phone ? `${sum(L.minTo)}到全下` : `到 ${narrow() ? tiny(L.minTo).replace(/\d$/, "$& ") : sum(L.minTo)}起`, () => act.mode("raise"), st.busy, phone ? "hp-big" : ""));
  if (L.canRaise && !(phone && open)) list.push(key("全下", casNum(all), () => act.mode("allin"), st.busy));
  if (phone) { list[1].classList.add("hp-big"); return [now(), hintEl(v, o.left, "", first, true), keys(list.length === 3 ? ".75fr 1.5fr 1.35fr" : "1fr 1.5fr", ...list)]; }
  return [now(), hintEl(v, o.left, "", first), keys(narrow() && list.length === 4 ? (L.check ? ".78fr 1.2fr 1.2fr 1fr" : ".85fr 1fr 1.25fr 1.05fr") : `repeat(${list.length},1fr)`, ...list)];
}

// ---------- 還沒開桌、被邀請來坐（st.view 是那桌的樣子） ----------
// 帶多少：{ lv, min, max, top 錢包夠帶到多少, buy, ok }
export function buyOf(st, chips) {
  const join = !!st.view, has = chips == null ? Infinity : chips; let lv = join ? st.view.level.lv : st.lv;
  if (!join) while (lv > 0 && has < buyRange(lv)[0]) lv--;
  const at = join && st.view.seats.find(s => s.me), [min, max] = join ? [st.view.buy.min, st.view.buy.max - (at ? at.stack : 0)] : buyRange(lv), // 桌上還有剩的：上限要扣掉手邊的
     top = Math.min(max, has), bb = join ? st.view.level.bb : C().levels[lv][1];
  return { join, lv, min, max, top, bb, ok: top >= min, buy: clamp(st.buy || bb * 100, min, Math.max(min, top)) };
}
function levelEl(l, i, on, no, go) {
  const [mn, mx] = buyRange(i), small = narrow(), inside = [heapEl(LV_COLOR[i] + ":" + (3 + i * 3), on ? "on" : no ? "off" : "", "lv" + i), h("b", null, small ? (go ? "" : "大盲 ") + casNum(l[1]) : `${casNum(l[0])}／${casNum(l[1])}`), h("small", null, no ? "籌碼不夠" : small || !go ? "" : `${casNum(mn)}～${casNum(mx)}`)];
  if (!go) return h("div", { class: "hd-lv on" }, inside);
  return h("button", { type: "button", class: "hd-lv" + (on ? " on" : "") + (no ? " no" : ""), disabled: no ? true : null, "aria-pressed": String(on), "aria-label": `小盲 ${casNum(l[0])}，大盲 ${casNum(l[1])}，要帶 ${casNum(mn)} 到 ${casNum(mx)}${no ? "，籌碼不夠" : ""}`, onClick: go }, inside);
}
function setupArea(st, b, chips, act) {
  const v = st.view, me = v && v.seats.find(s => s.me), left = st.rebuy && me ? me.stack : chips, // 補籌碼：位子上寫桌上剩的，跟「桌上只剩」同壹個數；錢包的在最上面
    k = b.max > b.min ? (b.buy - b.min) / (b.max - b.min) : 0, L = C().levels;
  const own = seatEl({ spot: "me", uid: st.myId || "me", you: true, name: "你", line: left == null ? "……" : narrow() ? tiny(left) : casNum(left), label: "你的位子", cards: h("div", { class: "hd-mine" }, b.ok ? heapEl(growHeap(LV_COLOR[b.lv], k)) : null), n: 2, turn: true });
  const seats = b.join ? around(v, me, (s, p) => seatOf(v, Object.assign({}, s, { hole: [], last: null, bet: 0, btn: false }), p, {}), hollow) : ALL.map(hollow);
  const ask = v && v.wait ? null : b.join ? h("p", { class: "hd-ask join" }, st.rebuy ? (me && me.stack > 0 ? `桌上只剩 ${casNum(me.stack)}` : "桌上的籌碼用完了") + (narrow() ? "" : "，再帶壹些？") : "坐下來壹起打", h("small", null, `　可以${st.rebuy ? "再" : ""}帶 ${casNum(b.min)}～${casNum(b.max)}`)) : h("p", { class: "hd-ask" }, "選賭多大", h("small", null, narrow() ? "輪流先放的籌碼" : "　上排輪流先放（小盲／大盲），下排能帶多少"));
  const lvs = b.join ? [levelEl([v.level.sb, v.level.bb], b.lv, true, false, null)] : L.map((l, i) => levelEl(l, i, i === b.lv && b.ok, chips != null && chips < buyRange(i)[0], () => act.level(i)));
  const ed = b.join ? (isGod(v) ? edBadge(true) : null) : st.rebuy ? null : editionPick(st.ed || "", act.edition);
  // 賭神版：坐下以前就能選出場曲。開桌時放在兩張玩法卡下面，加入別人的桌子時自己壹顆
  const god = b.join ? isGod(v) : !!ed && st.ed === "god", key = god ? tuneKey(v, act.tune) : null;
  const corner = b.join || (narrow() && window.innerHeight <= 690); // 加入別人的桌子、矮手機：卡片下面沒地方，放右上角
  if (key && !corner) ed.append(key); else if (key) key.classList.add("corner");
  return [...seats, ...(seats.length > ALL.length ? [] : [own]), ...(ask ? [ask] : []), ...(ed ? [ed] : []), ...(key && corner ? [key] : []), ...(key && st.tuneOpen ? [tuneSheet(v, act.redraw, act.tune)] : []), h("div", { class: "hd-lvs" + (b.join ? " one" : ""), role: "group", "aria-label": "盲注" }, lvs)];
}
function setupRail(st, b, chips, act) {
  const w = st.view && st.view.wait; // 滿桌，在等旅客讓位（決定 0246）
  if (w) { const off = keys("1fr", key("不等了", "", act.unwait, st.busy, "hd-no hd-one")); off.classList.add("yield-off"); return [h("p", { class: "cas-count" }, yieldWaitText(w)), off]; }
  if (!b.ok) return [h("p", { class: "cas-count" }, "籌碼不夠"), tip(`最少要帶 ${casNum(b.min)}，你有 ${casNum(chips || 0)}。先去賺壹點，或到銀行借。`, true), keys("1fr", key("回賭場", "", act.back, st.busy, "hd-one"))];
  let pill;
  if (st.typing) {
    if (!st.type) { const done = () => { if (st.type) { const n = Math.floor(Number(st.type.value.replace(/[,，\s]/g, ""))) || 0; st.type = null; act.typed(n); } }; st.type = h("input", { class: "t-input hd-type", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "14", "aria-label": `帶多少上桌（${b.min} 到 ${b.top}）` }); st.type.value = String(b.buy); st.type.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); done(); } }); st.type.addEventListener("blur", done); }
    pill = st.type;
  } else pill = h("button", { type: "button", class: "cas-count mine hd-buy", title: "按壹下，自己打數字", onClick: act.type }, `帶 ${sum(b.buy)}上桌`, h("small", null, chips == null ? "" : `錢包剩 ${casNum(chips - b.buy)}`));
  return [pill, slideEl(st, { id: "buy" + b.lv, min: b.min, max: b.top, step: b.bb, value: b.buy, label: "帶多少籌碼上桌", on: act.buy }), keys("1fr", key(st.rebuy ? "帶上桌" : b.join ? "坐下" : "坐下開桌", "", act.sit, st.busy, "hd-one"))];
}

// ---------- 整張桌子：回傳 [桌面, 桌緣] ----------
export function holdemSetup(st, chips, act) { const b = buyOf(st, chips); return [setupArea(st, b, chips, act), setupRail(st, b, chips, act)]; }
export function holdemTable(st, o, act) {
  const v = o.view, me = v.seats.find(s => s.me), now = Date.now(), bub = (s, p) => { const x = st.bub[s.uid]; return x && bubbleEnd(x, st.upAt, narrow() && p !== "top") > now ? x.text : null; };
  const mine = v.legal && st.mode === "raise" ? st.raise : v.legal && st.mode === "allin" ? v.legal.maxTo : me.bet; // 加注的時候，自己面前先看到要放多少
  const used = SPOTS[Math.min(5, v.seats.length - 1)], sa = o.ask(ALL.filter(p => !used.includes(p))); // 旅客來問「可以坐嗎？」，站在其中壹個空位
  const come = [...(v.coming || [])]; // 約了還沒到的旅客：坐在空位上（決定 0278）
  const said = isPhone() ? v.seats.map(s => ({ name: s.me ? "你" : cutNick(s.nick), text: bub(s, "top"), at: (st.bub[s.uid] || {}).at || 0 })).filter(x => x.text) : [];
  const seats = around(v, me, (s, p) => seatOf(v, s, p, { bet: s.bet, bub: isPhone() ? null : bub(s, p) }), p => (sa && sa.spot === p ? sa.el : come.length ? casWaitSeat(p, come.shift(), act.mvCancel) : invSeat(p, o.invite, act)));
  const phone = isPhone(), all = [...seats, seatOf(v, me, "me", { bet: mine, bub: phone ? null : undefined })], area = [...all, boardEl(v), potEl(v), ...(sa && sa.spot === "over" ? [sa.el] : [])], rail = playRail(st, v, me, o, act);
  const chip = playChip(v); if (chip) area.push(chip); // 打牌拿還差幾手，兩種桌都有
  if (phone) { const s = sayEl(said); if (s) area.push(s); }
  if (!isGod(v)) return [area, rail];
  const card = decorSeats(st, v, all, act); if (card) area.push(card);
  const bar = itemBar(st, v, act);
  if (phone) {
    const spot = [v.hand, v.street, v.toAct].join(); if (st.toolsAt !== spot) { st.toolsAt = spot; st.toolsOpen = false; } // 換人、換輪、時間到：道具自己收起來
    if (st.pick) st.toolsOpen = false; // 在桌上點人、點牌的時候把那排收掉
    if (bar) {
      const w = v.hi.watch && watchKey(st, v.hi, act); if (w) { const old = rail[0] && rail[0].querySelector(".hdi-watch"); if (old) old.remove(); bar.querySelector(".hdi-side.r").append(w); }
      area.push(toolKey(st, bar, () => act.tools(!st.toolsOpen)));
      bar.classList.toggle("shut", !st.toolsOpen && !st.item && !st.pick); rail.push(bar);
      const now = st.toolsOpen && rail.find(x => x && x.classList && x.classList.contains("hd-now")); if (now) now.append(btn("✕ 收起來", () => act.tools(false), "hp-shut"));
    }
    return [[...area, edBadge(), tableNotes(v)], rail];
  }
  const at = rail.findIndex(n => n && n.classList.contains("blackjack-acts")), hint = narrow() ? rail.findIndex(n => n && n.classList.contains("hd-hint")) : -1;
  if (bar) rail.splice(at < 0 ? rail.length : at, 0, bar);
  // 手機：沒有下注鍵的時候留同樣高的空位，道具不會掉到下注鍵的位置（輪到你那壹刻不會按錯）。結果畫面不留：多這壹塊，結果框會蓋住自己的手牌，手機多高都壹樣
  if (bar && narrow() && at < 0 && v.phase !== "over") rail.splice(rail.indexOf(bar) + 1, 0, h("div", { class: "hdi-hold", "aria-hidden": "true" }));
  // 下注鍵剛出現的 0.6 秒不吃點擊：原本手指按著的地方突然換成蓋牌、全下
  if (at < 0) st.noKeys = true;
  else if (narrow()) { if (st.noKeys) { st.noKeys = false; st.keysAt = Date.now(); } rail[rail.indexOf(bar) + 1].addEventListener("click", e => { if (Date.now() - (st.keysAt || 0) < 600) e.stopPropagation(); }, true); }
  if (bar && chip && narrow()) { area.splice(area.indexOf(chip), 1); bar.prepend(chip); } // 手機桌布上沒空位（右上角會壓到標籤）：放道具列上面那條縫
  if (hint >= 0) { rail[hint].classList.add("hdi-hint"); area.push(...rail.splice(hint, 1)); } // 手機：那兩行搬到公共牌下面的空桌布，位置讓給道具
  return [[...area, edBadge(), tableNotes(v)], rail];
}

// ---------- 右欄「這桌」：還沒開桌是怎麼玩；開桌以後是這手的紀錄和旅客說的話 ----------
// first：這台機器第壹次坐下，「怎麼玩」先打開。手機把它放最上面，拉出來就看得到
export function holdemNotes(v, first, cache, ranks, waiting, cancel) {
  if (!v) return [h("p", { class: "seats-round" }, waiting ? "這桌坐滿了，在等位子" : "還沒開桌"), howtoEl(cache, true, ranks)];
  const at = v.phase === "wait" ? "等人" : v.phase === "over" ? "結算" : STREETS[v.street] || "";
  const log = (v.log || []).map(e => h("p", null, h("b", null, seatName(v, e.uid) || e.nick), " ", lastText(e))), talk = (v.talk || []).map(x => h("p", null, h("b", null, x.nick), "：", x.text));
  const how = howtoEl(cache, first, ranks), top = narrow() || first;
  return [top ? how : null, queueLine(v), h("p", { class: "seats-round" }, h("span", null, v.hand ? `第 ${v.hand} 手・${at}` : at), h("small", null, `盲注 ${casNum(v.level.sb)}／${casNum(v.level.bb)}`), h("small", null, `${v.seats.length}／${v.seatsMax} 人`)),
    h("div", { class: "cas-say cas-chat hd-log", role: "log", "aria-label": "這手的紀錄" }, log.length ? log : h("p", null, "這手還沒有人動作。")), talk.length ? h("div", { class: "cas-say hd-talk", role: "log", "aria-label": "旅客說的話" }, talk) : null, top ? null : how];
}
