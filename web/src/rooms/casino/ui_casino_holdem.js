// ================================================================
//  德州撲克 2～6 人桌（決定 0150，翊文 11-21；12-23 換成立體的桌子）。規則 shared/casino/holdem.js、holdem_eval.js；伺服器 functions/casino/holdem.js 的 casinoHoldem
//  館友對館友：隊伍 kind 是 "holdem"（邀請走現有的邀請）。這裡只管狀態和跟伺服器說話，畫桌子在 ui_casino_holdem_table.js；牌型、輸贏、抽水、邊界都在伺服器，畫面不算。
//  流程：還沒開桌（選盲注、帶多少）→ 坐下 → 邀館友或旅客 → 兩個人就自動開第壹手 → 輪流 → 攤牌看結果 → 下壹手。都在同壹張桌子上，不換頁。
//  畫面用 RTDB holdemView/{pid}/{我}（每個動作的回答裡也有 view）；到了 view.deadline 叫壹次 tick，伺服器照時間自動過牌或蓋牌。
//  入口：賭場左邊的「德州」（ADDONS.casinoGame）、接受邀請（PARTY_HOOKS.holdem）。
//  關掉框不算離桌（跟以前壹樣，手邊的籌碼還在桌上，從「德州」回得來）；按「離桌」才是。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { casNum } from "../../../../shared/casino/core.js";
import { NET } from "../../core/net_firebase.js";
import { dropAsk, leaveAsk, onJoinReply, openBlock, openCount, watchTables } from "./holdem_open.js";
import { ADDONS, PANELS, setChips } from "../../core/ui_core.js"; import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { PARTY_HOOKS, cardInvite } from "../../panels/ui_party.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";
import { casSfx } from "../../fx/casino_sfx.js";
import { markWait, waitIn } from "./casino_mark.js";
import { bjPause, flyCards, gameIntro } from "./ui_casino_felt.js";
import { bankPane, roomy, seatsFrame, seatsRoom, sideTabs } from "./ui_casino_seats.js";
import { keep, swapKids } from "./casino_keep.js";
import { needChips, turnSpot } from "./holdem_hints.js";
import { inkSetSay, endSend, sendBack, sendPassed, startSend, unsentOf } from "./holdem_send.js";
import { CHAT_TABLES } from "../../panels/ui_npc_chat.js";
import { BUBBLE_MS, SAY_MS, SHOWN_SAY_MS, SHOW_MS, isShowdown, keepHole, sayAfter, sayTimes, showSteps, showView, thinkPending, thinkView } from "./holdem_show.js";
import { COMPARE_MS, compareOf } from "./holdem_compare.js";
import { holdemFriends, openHoldemInvite } from "./ui_casino_holdem_npc.js";
import { ranksEl } from "./holdem_ranks.js";
import { seatAsk, yieldNotes } from "./ui_seat_ask.js";
import { inkDoneSay, bindPick, giftCard, isGod, itemSync } from "./holdem_items_ui.js";
import { gotPrep, gotItem } from "./holdem_got.js";
import { tuneArrive, tunePicker, tuneRadio } from "./holdem_tune.js";
import { hideSeen, itemFx } from "./holdem_item_fx.js";
import { dealt, hideMine, lookFirst, openMine, seeFlip, squeezeOff, stillDown, tapOn } from "./holdem_squeeze.js";
import { isPhone } from "./holdem_phone.js";
import { buyOf, holdemNotes, holdemSetup, holdemTable, paintClock } from "./ui_casino_holdem_table.js";

const SLOW_MS = 2500;
// { m 框, room 桌子, pid, view, viewAt, busy, lv, buy 帶多少, raise, mode（"" raise allin fold leave）, job 正在送的那筆（holdem_send.js）, sending（動作在送："yes"，久了 "slow"）, unsent 沒做成 { at 哪壹次輪到我, text }, rebuy, typing, bub 頭上的話, heard 排到第幾句, told 冒到第幾句, sayAt 下壹句最早什麼時候, offs, clock, tickFor, who 邀得動幾位旅客, side, sideOpen, show 攤牌演到哪（holdem_show.js）, kept 這手我的底牌（keepHole）, early 比牌還在亮輸的那五張（第幾手，holdem_compare.js）, skip }
let H = null;
const alive = st => H === st && st.m.layer.isConnected;
const seatMe = st => (st.view ? st.view.seats.find(s => s.me) : null);
// 真的坐在桌上：框開著不算，按了「離桌」、只是在看還沒坐下都不算；正在接回座位（loading）算
const atSeat = st => !!st && !st.left && (!!st.loading || !!seatMe(st));
const seen = st => { const v = hideMine(st, hideSeen(st, st.think ? thinkView(st.view, st.shownK, st.kept.hole) : st.show ? showView(st.view, st.show) : st.view)), c = v && compareOf(v); return v && Object.assign({}, v, { lit: c ? (st.early === v.hand && c.first) || c.last : null, talk: (v.talk || []).filter(x => !(x.n > st.told)) }); }; // 現在畫面上的樣子：攤牌演到壹半，結果先不給看；還沒冒出來的話，右欄也先不寫
const leftSec = st => { const v = st.view; return v && v.deadline ? Math.max(0, Math.ceil((v.deadline - (v.now + (Date.now() - (st.viewAt || Date.now())))) / 1000)) : 0; };

// ---------- 開、關 ----------
// 右欄進場先開哪一頁（翊文 12-25）：看過「怎麼玩」的先看牌型表；這台機器還沒坐下過的先看怎麼玩
const ED_KEY = "pm-cas-hd-ed", lastEd = () => { try { return localStorage.getItem(ED_KEY) || ""; } catch (e) { return ""; } }; // 開桌上次選的版本，預設傳統版
const HOW_KEY = "pm-cas-hd-how", howSeen = () => { try { return !!localStorage.getItem(HOW_KEY); } catch (e) { return true; } };
function openHoldem(pid) {
  if (H && alive(H)) { if (pid && H.pid !== pid) sitAt(H, pid); return; }
  if (!UI.net || !NET.loggedIn) { note("要登入才能打德州。", "bad"); return; }
  const st = H = { m: null, room: null, myId: NET.me ? NET.me.id : null, pid: null, view: null, viewAt: 0, busy: false, loading: true, lv: 0, ed: lastEd(), buy: 0, raise: 0, mode: "", rebuy: false, typing: false, type: null, slide: null, bub: {}, offs: [], clock: null, tickFor: null, who: null, side: howSeen() ? "ranks" : "talk", sideOpen: false };
  st.sa = seatAsk({ view: () => (alive(st) ? st.view : null), draw, send: async d => { // 旅客來問「可以坐嗎？」
    const pid = st.pid, r = await NET.call("casinoHoldem", Object.assign({ pid }, d)), here = alive(st) && st.pid === pid;
    if (here && r && r.askOff != null) st.askOff = !!r.askOff; // 「今天先不要有人來問」：邀人視窗馬上照實寫
    if (here && r && r.gone) { answer(st, r); return { ok: true }; } if (here && r && r.view) take(st, r.view); return r;
  } });
  st.m = seatsFrame("德州", "Hamachi 賭場德州撲克", () => closed(st));
  st.redraw = () => { if (alive(st)) draw(); };
  const fit = () => { if (st.sq) st.sq.stop(); draw(); }; window.addEventListener("resize", fit); st.unfit = () => window.removeEventListener("resize", fit);
  st.offRoster = NET.on("roster", () => { if (alive(st)) draw(); });
  st.offOpen = watchTables(() => { if (alive(st)) draw(); });
  draw(); snd("flip"); gameIntro("holdem");
  if (typeof UI.chips !== "number") peek(st);
  if (pid) sitAt(st, pid); else resume(st);
}
function closed(st) {
  const sitting = !!seatMe(st) && !st.left;
  if (st.view && st.view.wait && !sitting && NET.loggedIn) NET.call("casinoHoldem", { act: "unwait", pid: st.pid }).catch(() => {}); // 關掉框就不等了：不然人不在，位子讓出來還會扣籌碼
  leaveAsk(); stop(st); squeezeOff(st); st.unfit(); if (typeof st.offRoster === "function") st.offRoster(); if (typeof st.offOpen === "function") st.offOpen();
  if (H === st) H = null;
  if (sitting && NET.loggedIn) note("你還坐在德州桌上，籌碼也在桌上。從賭場的「德州」可以回去。");
}
function stop(st) { st.offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } }); st.offs = []; clearInterval(st.clock); clearTimeout(st.whoT); }
const backToCasino = () => { if (PANELS.casino) PANELS.casino({ tab: "table" }); else if (H) H.m.close(); };
// 錢包有多少（還沒進過賭場的時候不知道）
async function peek(st) { try { const r = await NET.call("casino", { act: "peek" }); if (r && typeof r.chips === "number") { setChips(r.chips); if (alive(st)) draw(); } } catch (e) { /* 下次再問 */ } }

// ---------- 跟伺服器說話 ----------
// 成功回 view 就換；gone（桌子收了）回到還沒開桌的樣子
function answer(st, r) {
  if (r && r.gone) { note(r.reason || "那桌已經收了。"); reset(st); } else if (r && r.stale) { note(r.reason); if (r.view) take(st, r.view); } else if (r && r.ok === false) { snd("error"); note(r.reason || "沒辦法。", "bad"); if (r.view) take(st, r.view); } else if (r) { if (r.pid && r.pid !== st.pid) { st.pid = r.pid; watch(st); } if (r.view) take(st, r.view); }
}
let leaving = null; // 離桌還在處理：要再開壹桌就先等它，不然會接到正在收的那桌（12-24）
const stillBusy = st => { if (st.busy) note("上壹個動作還在送，等壹下再按。"); return st.busy; };
// 賭神版的開幕禮
// 看 view.giftNew，按了「收下」才告訴伺服器看過（回應掉了、重新整理都還在）
function showGift(st, got) {
  if (st.giftDone) return;
  const pid = st.pid, el = giftCard(got, () => { st.giftEl = null; el.remove(); quiet(st, { act: "giftSeen", pid }); });
  st.giftDone = true; st.giftEl = el; st.m.surface.append(el); // 第壹次畫桌子會把 surface 整個換掉：draw() 再掛回去
}
// 賭神版的道具：按了就送，結果看回來的 view.hi
async function useItem(st, k, extra = {}) {
  st.item = null; st.pick = null; st.toolsOpen = false;
  const { r, how } = await call(st, Object.assign({ act: "item", pid: st.pid, item: k, hand: st.view.hand }, extra));
  const say = k === "ink" && !how && inkSetSay(r, NUM.casino.holdem.items.ink.hands);
  if (say) note(say);
}
// 回傳 { r 回答（出錯是 null）, how }。how 不是空的，就是這筆已經不用管了（holdem_send.js 的 sendBack）
async function call(st, data) {
  if (stillBusy(st)) return { r: null, how: "busy" };
  const job = startSend(st, data.at), slow = data.at ? setTimeout(() => { if (alive(st) && st.job === job) { st.sending = "slow"; draw(); } }, SLOW_MS) : 0;
  draw();
  let r = null, err = null;
  try { if (data.act === "open" && leaving) await leaving; /* 不等存檔：伺服器只看錢包和牌桌，存檔卡住的話動作就壹直沒送，等到超時被蓋牌（12-25） */ r = await NET.call("casinoHoldem", Object.assign({ god: true }, data)); } catch (e) { err = e; }
  clearTimeout(slow);
  const how = alive(st) ? sendBack(st, job) : "gone"; if (how === "gone") return { r, how };
  if (r && (!how || r.gone)) answer(st, r); else if (r && r.view) take(st, r.view); else if (!how) { snd("error"); note((err && err.message) || "沒辦法。", "bad"); }
  draw(); return { r, how };
}
// 送壹個動作。伺服器收了才收起「確定嗎」那頁；沒收到就留在原地，寫「沒送出去，再按壹次」。at 是按的時候看到的第幾手、第幾個動作：第壹次其實有送到的話，伺服器不會再做壹次（shared/casino/holdem.js 的 casHAct）
async function play(st, a, to) {
  if (stillBusy(st)) return;
  const at = turnSpot(st.view), mode = st.mode; st.unsent = null;
  const { r, how } = await call(st, { act: "act", pid: st.pid, a, to, at: at || undefined }); if (how || !st.view) return;
  st.unsent = unsentOf(st.view, at, a, mode, r); if (!st.unsent && st.mode === mode) st.mode = "";
  draw(); if (!r && st.pid) quiet(st, { act: "tick", pid: st.pid }); // 出錯：再問壹次現在的樣子，說不定其實有送到
}
// 不顯示忙碌的那種：時間到（伺服器自己會推新的 view）、重新拿畫面
async function quiet(st, data) { const pid = st.pid; try { const r = await NET.call("casinoHoldem", Object.assign({ god: true }, data)); if (alive(st) && st.pid === pid && r && (r.view || r.gone)) { answer(st, r); draw(); } } catch (e) { /* 下次再試 */ } }
function reset(st) { stop(st); squeezeOff(st); endSend(st); Object.assign(st, { unsent: null, pid: null, view: null, mode: "", rebuy: false, bub: {}, heard: null, told: null, sayAt: 0, who: null, tickFor: null, buy: 0, show: null, early: null, skip: false, think: null, shownK: 0 }); }
function take(st, v) {
  const prev = st.view, me = v.seats.find(s => s.me), was = prev && prev.seats.find(s => s.me);
  if (prev && prev.pid === v.pid && ((v.rev || 0) < (prev.rev || 0) || ((v.rev || 0) === (prev.rev || 0) && (v.q || 0) < (prev.q || 0)))) return; // 晚到的舊畫面（q：自己做過幾次別人看不到的動作）
  if (st.rebuy && me && me.stack >= needChips(v)) st.rebuy = false; // 再帶籌碼坐下了
  if (prev && prev.pid === v.pid) prev.seats.filter(s => s.npc && !v.seats.some(x => x.uid === s.uid)).forEach(s => { if (!(v.gave || []).some(g => g.npc === s.uid)) note(`${s.nick}先走了。`); }); // 旅客離座：不然只看到位子空掉
  if (was && !me && !st.left) { note("連續兩次沒動作，先請你離座，籌碼回錢包了。想玩再坐下。"); st.buy = 0; } // 被請離座要說壹句
  const gotAt = `${v.pid}.${v.hand}`; if (v.playGot && v.playGot.length && st.gotAt !== gotAt) { st.gotAt = gotAt; gotItem(st, v, { note, draw, alive: () => alive(st) }); } else gotPrep(v);
  try { tuneRadio(prev, v); tuneArrive(prev, v, st.justSat); } catch (e) { console.warn(e); } /* 聲音出錯不能擋住牌桌 */ if (me) st.justSat = false; // 出場曲（決定 0274）
  if (v.hi && v.hi.inkDone && st.inkDoneAt !== gotAt) { st.inkDoneAt = gotAt; note(inkDoneSay(v)); }
  if (v.hi && v.hi.inkSeen && st.sawAt !== gotAt) { st.sawAt = gotAt; setTimeout(() => { if (alive(st)) casSfx("push"); }, 700); } // 寫字那張被看了：晚壹點，不跟輸贏的聲音疊
  st.kept = keepHole(st.kept, v); st.view = v; st.viewAt = Date.now(); st.left = false;
  if (v.giftNew && v.phase !== "play") showGift(st, v.giftNew); // 打到壹半跳出來會蓋住倒數：等這手打完
  dealt(st, prev, v);
  // 旅客的動作一位一位演：剛進來、重新整理、分頁藏著就直接看現在
  if (!prev || prev.pid !== v.pid || document.hidden) st.shownK = v.acts; else if (prev.hand !== v.hand) st.shownK = 0;
  const slow = thinkPending(v, st.shownK).length > 0;
  if (!slow && !st.think) itemFx(st, prev, v, () => { if (alive(st)) draw(); });
  yieldNotes(st, v, prev);
  if (sendPassed(st, v)) endSend(st); // 回答還沒到，桌上已經往下打了：不等它，不然輪到我還鎖著，時間到就被蓋牌（12-25）
  if (typeof v.chips === "number") setChips(v.chips);
  if (!prev || prev.hand !== v.hand || prev.street !== v.street || prev.toAct !== v.toAct || prev.phase !== v.phase || prev.acts !== v.acts) { if (st.mode !== "leave" || v.phase !== "play") st.mode = ""; st.raise = 0; }
  if (v.legal) st.raise = Math.min(v.legal.maxTo, Math.max(v.legal.minTo, st.raise || 0));
  if (st.show && (v.phase !== "over" || v.hand !== st.show.hand)) { st.show = null; st.skip = false; } // 下壹手開始了，不演了
  if (st.think) return; // 正在演：迴圈自己會讀到新的
  if (slow) { runThink(st, prev); return; }
  st.shownK = v.acts;
  if (isShowdown(prev, v) && !document.hidden) { runShow(st, prev, v); return; }
  if (!st.show) { sounds(prev, v, me); speak(st, prev, v); }
}
// 旅客一位一位：亮起來、想一下、做。停多久是伺服器給的。點壹下桌子直接看到最後（只影響自己的畫面）
async function runThink(st, prev) {
  const run = st.think = {}, pid = st.pid, on = () => st.think === run && alive(st) && st.pid === pid;
  const fx = (a, b) => itemFx(st, a, b, () => { if (alive(st)) draw(); });
  let last = prev; st.skip = false; st.show = null;
  while (on()) {
    const v = st.view, next = thinkPending(v, st.shownK)[0];
    if (!next) break;
    const step = thinkView(v, st.shownK, st.kept.hole);
    if (!st.skip) { sounds(last, step, seatMe(st)); fx(last, step); }
    last = step;
    speak(st, { hand: v.hand, acts: st.shownK }, v, true, st.shownK);
    const dots = st.bub[next.uid] && st.bub[next.uid].until > Date.now() ? null : (st.bub[next.uid] = { text: "…", at: Date.now(), until: Date.now() + next.think });
    draw(); await bjPause(st, () => (on() ? st : null), next.think);
    if (!on()) return;
    if (dots && st.bub[next.uid] === dots) delete st.bub[next.uid];
    st.shownK = next.k;
  }
  if (!on()) return;
  const v = st.view; st.think = null; st.skip = false; st.shownK = v.acts; fx(last, v);
  if (isShowdown(last, v) && !document.hidden) { runShow(st, last, v); return; }
  sounds(last, v, seatMe(st)); speak(st, last, v); draw();
}
// 攤牌：籌碼收進底池、掀底牌、翻剩下的公共牌，最後才公布。點壹下桌子可以跳過
async function runShow(st, prev, v) {
  const mine = prev.seats.find(s => s.me), show = st.show = { hand: v.hand, from: prev.board.length, board: prev.board.length, up: false, mine: mine && mine.hole }, on = () => st.show === show && alive(st);
  if (!st.wide && st.side === "ranks") st.sideOpen = false; // 牌型表蓋著牌桌就看不到翻牌：先收起來
  const step = async (ms, sfx) => { if (!on()) return; if (sfx) casSfx(sfx); draw(); await bjPause(st, () => (on() ? st : null), ms); };
  st.skip = false; speak(st, prev, v, true); // 攤牌以前說的（全下、別人的反應）先冒
  await step(SHOW_MS.pot); show.up = true; const up = Date.now(); await step(SHOW_MS.cards, "dealer");
  for (const n of showSteps(show.board)) { show.board = n; await step(n === 3 ? SHOW_MS.flop : SHOW_MS.street, "deal"); }
  await step(SHOW_MS.result);
  if (!on()) return;
  st.sayAt = sayAfter(st.sayAt || 0, st.skip ? Date.now() : up); st.show = null; st.skip = false; sounds(prev, st.view, seatMe(st)); speak(st, st.view, st.view);
  st.early = v.hand; draw(); setTimeout(() => { if (alive(st) && st.early === v.hand) { st.early = null; draw(); } }, COMPARE_MS); // 比牌：先亮輸的那五張，再換成贏家的
}
// 旅客說話（shared/casino/holdem_say.js）：伺服器壹口氣做完好幾位的動作，話照動作的順序壹句壹句冒（holdem_show.js 的 sayTimes）。before：攤牌還沒演，結算才說的（end）先留著
function speak(st, prev, v, before, upto) { // upto：一位一位演的時候，只冒演到的那幾句
  const talk = v.talk || [], pid = st.pid;
  if (st.heard == null) st.heard = st.told = talk.reduce((a, x) => (x.hand === v.hand && x.k === v.acts ? a : Math.max(a, x.n || 0)), 0); // 剛進這桌、重新整理：只冒剛剛說的，以前的留在右欄
  const list = talk.filter(x => x.n > st.heard && !(before && x.end) && !(upto != null && x.hand === v.hand && x.k > upto)); if (!list.length) return;
  const now = Date.now(), acts = !prev ? v.acts : prev.hand === v.hand ? prev.acts : 0, at = sayTimes(list.map(x => (x.hand === v.hand ? x.k - acts : 0)), now, st.sayAt || 0, list.map(x => x.uid), st.sayBy || (st.sayBy = {}), list.map(x => x.re));
  st.heard = list[list.length - 1].n; st.sayAt = at[at.length - 1]; list.forEach((x, i) => { st.sayBy[x.uid] = at[i]; });
  list.forEach((x, i) => setTimeout(() => {
    if (!alive(st) || st.pid !== pid) return;
    st.told = Math.max(st.told || 0, x.n); st.bub[x.uid] = { text: x.text, at: Date.now(), until: Date.now() + BUBBLE_MS }; draw();
    const id = /^npc:([vc]-[a-z0-9-]+)/.exec(String(x.uid)); if (id) travelerHeard(id[1], x.text, "casino"); // 旅客說的話記進交談紀錄（11-22）
    for (const ms of [SHOWN_SAY_MS, BUBBLE_MS]) setTimeout(() => { if (alive(st)) draw(); }, ms + 100);
  }, at[i] - now));
}
// 聊聊（決定 0262）：同桌的旅客回我的那句（21 點那邊同壹套做法，ui_casino_table.js）
CHAT_TABLES.push(id => {
  const st = H;
  if (!st || !st.view || !alive(st) || !st.view.seats.some(x => x.me)) return null;
  const x = st.view.seats.find(s => (/^npc:([vc]-[a-z0-9-]+)/.exec(String(s.uid)) || [])[1] === id);
  if (!x) return null;
  const pid = st.pid;
  return text => {
    const by = st.sayBy || (st.sayBy = {}), at = sayTimes([0], Date.now(), st.sayAt || 0, [x.uid], by)[0], parts = text.split("｜");
    st.sayAt = by[x.uid] = at + (parts.length - 1) * SAY_MS.same; // 後來的牌局話排在這句後面，不會馬上蓋掉
    parts.forEach((part, i) => setTimeout(() => {
      if (!alive(st) || st.pid !== pid) return;
      st.bub[x.uid] = { text: part, at: Date.now(), until: Date.now() + BUBBLE_MS }; draw();
      for (const ms of [SHOWN_SAY_MS, BUBBLE_MS]) setTimeout(() => { if (alive(st)) draw(); }, ms + 100);
    }, at - Date.now() + i * SAY_MS.same));
  };
});
function sounds(prev, v, me) {
  if (v.res && (!prev || !prev.res || prev.res.hand !== v.res.hand)) { const n = v.res.net && me ? v.res.net[me.uid] : 0; snd(n > 0 ? "coin" : n < 0 ? "error" : "flip"); return; }
  if (!prev || v.phase !== "play") return;
  if (prev.hand !== v.hand || prev.street !== v.street) casSfx("deal");
  else if (v.pot > prev.pot) casSfx("bet");
  if (me && v.toAct === me.uid && prev.toAct !== v.toAct) casSfx("turn");
}
function watch(st) {
  stop(st);
  if (!st.pid || !NET.me) return;
  const pid = st.pid;
  st.offs.push(NET.watch(`holdemView/${pid}/${NET.me.id}`, x => { if (!alive(st) || st.pid !== pid) return; if (x && x.j) { take(st, JSON.parse(x.j)); draw(); } else if (x === null && st.view) { reset(st); note("你已經離開那桌了，籌碼回錢包了。"); draw(); peek(st); } })); // 座位被伺服器拿掉（在別的分頁離桌、斷線太久）：回到還沒開桌的畫面，不留壹張假的桌子
  st.clock = setInterval(() => { // 倒數的字；時間到叫壹次 tick
    if (!alive(st) || !st.view || !st.room) return;
    const v = st.view, left = leftSec(st);
    paintClock(st.room.el, seen(st), left);
    if (st.sq && st.sq.lost()) st.sq.stop(); // 畫布被別的演出拿走：直接翻開
    if (st.down != null && !stillDown(st.down, v, left)) { openMine(st); draw(); }
    if (v.wait && v.now + (Date.now() - st.viewAt) >= v.wait.until && st.waitTick !== v.wait.until) { st.waitTick = v.wait.until; quiet(st, { act: "tick", pid }); } // 等讓位等太久
    if (v.wait && Date.now() - (st.waitSeen || 0) > 20000) { st.waitSeen = Date.now(); quiet(st, { act: "stillWait", pid }); } // 告訴伺服器我還在等
    if (v.deadline && left <= 0 && st.tickFor !== v.deadline) { st.tickFor = v.deadline; quiet(st, { act: "tick", pid }); }
    if ((v.coming || []).length && !document.hidden && Date.now() - (st.comingAt || 0) >= 10000) { st.comingAt = Date.now(); quiet(st, { act: "tick", pid }); } // 等別桌的旅客：順便請伺服器推那一桌
    // 旅客在等別桌打完：沒有倒數可以等，每 10 秒問壹次（分頁藏著不問）
    if (v.phase === "wait" && v.waitWhy === "busy" && !document.hidden && Date.now() - (st.retryAt || 0) >= 10000) { st.retryAt = Date.now(); quiet(st, { act: "tick", pid }); }
  }, 500);
  askWho(st);
}
// 進壹張桌子（接受邀請）：先拿那桌的樣子，還沒坐下就選要帶多少
async function sitAt(st, pid) { reset(st); st.justSat = true; st.pid = pid; st.loading = true; draw(); watch(st); await quiet(st, { act: "buyin", pid }); st.loading = false; if (alive(st)) draw(); }
// 重新整理、斷線回來：還在德州隊伍裡就接回去
async function resume(st) {
  try {
    const pid = NET.me ? await NET.read(`partyOf/${NET.me.id}`) : null, p = typeof pid === "string" && pid ? await NET.read(`parties/${pid}`) : null;
    if (alive(st) && !st.pid && p && p.kind === "holdem") { await sitAt(st, pid); return; }
  } catch (e) { /* 沒有就是沒有 */ }
  st.loading = false; if (alive(st)) draw();
}
// 離桌：這手還沒打完、自己放了籌碼，先問壹次
async function leave(sure) {
  const st = H, me = st && seatMe(st);
  if (!st || !st.pid) return;
  if (!sure && me && st.view.phase === "play" && me.st === "in" && me.put > 0) { st.mode = st.mode === "leave" ? "" : "leave"; draw(); return; }
  const pid = st.pid;
  st.left = true; reset(st); draw(); // 先回到還沒開桌的樣子
  const w = leaving = NET.call("partyAction", { pid, act: "leave" }).catch(() => { /* 那桌已經收了 */ });
  await w; if (leaving === w) leaving = null;
  peek(st);
}

// ---------- 邀人 ----------
async function askWho(st) {
  clearTimeout(st.whoT); const pid = st.pid;
  try { const r = await NET.call("casinoHoldem", { act: "npcWho", pid }); if (alive(st) && st.pid === pid && r && (r.gone || (r.ok && Array.isArray(r.who)))) { if (r.gone) answer(st, r); else { st.who = r.who.length; st.askOff = r.askOff; } draw(); } } catch (e) { /* 當不知道 */ }
  if (alive(st) && st.pid === pid) st.whoT = setTimeout(() => askWho(st), 60000);
}
function inviteInfo(st) {
  const n = holdemFriends(st.view).length + (st.who || 0);
  return { n, why: n || st.who == null ? "" : "現在沒有館友在線，館裡也沒有旅客能邀（晚點再來看看）" };
}
function invite() {
  const st = H; if (!st || !st.pid) return;
  const w = !st.askOff && inviteInfo(st).why; /* 說過「今天先不要有人來問」的，沒人能邀也打得開：改回來的鈕在裡面 */ if (w) { note(w); return; }
  const pid = st.pid, here = () => alive(st) && st.pid === pid; // 離桌、換桌以後才回來的，不可以把舊的桌子又畫回來
  openHoldemInvite(() => (alive(st) ? st : null), v => { if (!here()) return; if (v) take(st, v); draw(); askWho(st); }, r => { if (here()) { answer(st, r); draw(); } });
}

// ---------- 畫面 ----------
// 桌上的按鈕叫這些。按鈕會留著不換（casino_keep.js），所以都讀現在的 H，不記當時的值
let waiting = 0;
const later = () => { if (!waiting) waiting = requestAnimationFrame(() => { waiting = 0; draw(); }); }; // 拉桿壹拉很多次，壹格畫面只重畫壹次
const DO = {
  back: backToCasino, leave, invite, redraw: () => draw(), tune: on => { H.tuneOpen = on; draw(); },
  mvCancel: id => quiet(H, { act: "npcCancel", pid: H.pid, npc: id }), // 不等別桌那位了
  item: k => { H.item = k; H.pick = null; H.itemHand = H.view && H.view.hand; H.mode = ""; draw(); },
  use: k => { if (k === "meta") return useItem(H, "meta", { ask: "odds" }); if (k === "meta-habit") { H.item = null; H.pick = { k: "meta" }; draw(); return; } const mine = k === "swap" || k === "ink" || k === "relabel"; if (mine) openMine(H, true); if (mine || k === "us" || k === "west") { H.item = null; H.pick = { k }; draw(); } else useItem(H, k, k === "radio" ? { tune: H.radioTune || H.view.radio.tune } : {}); }, // 要選對象的：收起小卡，直接在桌上點
  picked: x => { if (H.pick.k === "meta") { H.metaClosed = null; return useItem(H, "meta", { ask: "habit", to: x.to }); } if (H.pick.k !== "relabel") return useItem(H, H.pick.k, x); H.pick = { k: "relabel", idx: x.idx }; draw(); },
  suit: i => { H.pick = Object.assign({}, H.pick, { suit: i, card: null }); draw(); }, card: c => { H.pick = Object.assign({}, H.pick, { card: c }); draw(); },
  write: () => { const p = H.pick; if (p && p.card != null) { snd("pick"); useItem(H, "relabel", { idx: p.idx, card: p.card }); } },
  edition: ed => { H.ed = ed; try { localStorage.setItem(ED_KEY, ed); } catch (e) { /* 記不住就算了 */ } casSfx("bet"); draw(); },
  mode: m => { if ((m === "raise" || m === "allin") && lookFirst(H)) return; if (m === "raise" && H.mode !== "allin") H.raise = H.view.legal.minTo; H.allinFrom = m === "allin" ? H.mode : ""; H.mode = m; H.unsent = null; H.toolsOpen = false; casSfx("bet"); draw(); },
  tools: on => { H.toolsOpen = on; H.item = null; H.pick = null; draw(); },
  raise: n => { H.raise = n; later(); },
  fold: () => { if (H.view.legal && H.view.legal.check) DO.mode("fold"); else DO.send("fold"); }, // 可以免費過牌還蓋牌：多半是按錯，先問壹次
  send: (a, to) => { if (a !== "check" && a !== "fold" && lookFirst(H)) return; play(H, a, to); },
  see: () => { note(seeFlip(H) ? "直接看牌：開。發下來就看得到。" : "直接看牌：關。下壹手起先蓋著，自己翻。"); draw(); },
  rebuy: () => { H.rebuy = true; H.buy = 0; draw(); },
  unwait: () => call(H, { act: "unwait", pid: H.pid }),
  level: i => { H.lv = i; H.buy = 0; casSfx("bet"); draw(); },
  buy: n => { H.buy = n; later(); },
  type: () => { H.typing = true; draw(); if (H.type) { H.type.focus(); H.type.select(); } },
  typed: n => { H.typing = false; if (n > 0) { H.buy = n; const b = buyOf(H, UI.chips); if (b.buy !== n) note(`可以帶 ${casNum(b.min)} 到 ${casNum(b.top)}。`); H.buy = b.buy; } draw(); },
  ranks: () => { const st = H, on = st.side === "ranks" && (st.sideOpen || st.wide); st.side = on ? "talk" : "ranks"; st.sideOpen = !on; draw(); }, // 倒數旁邊的「牌型」：再按壹次收起來
  sit: () => { const st = H, b = buyOf(st, UI.chips); if (!b.join) dropAsk(); st.justSat = true; call(st, b.join ? { act: "buyin", pid: st.pid, buy: b.buy } : { act: "open", lv: b.lv, buy: b.buy, ed: st.ed || undefined }); },
};
// 這台機器第壹次坐下：先把「怎麼玩」打開（手機的右欄平常收著）
function firstSeat(st) {
  if (st.first != null) return;
  st.first = false; if (howSeen()) return; try { localStorage.setItem(HOW_KEY, "1"); } catch (e) { return; }
  st.first = st.guide = true; st.side = "talk"; st.sideOpen = true;
}
function draw() {
  const st = H;
  if (!st || !st.m || !st.m.layer.isConnected) return;
  if (!(st.show ? st.show.up : st.view && st.view.phase === "over")) st.upAt = 0; // 牌掀開的時候（泡泡要提早收）
  else if (!st.upAt) { st.upAt = Date.now(); setTimeout(() => { if (alive(st)) draw(); }, SHOWN_SAY_MS + 100); }
  const seated = !!seatMe(st) && !st.rebuy, wide = st.wide = roomy(), chips = typeof UI.chips === "number" ? UI.chips : null; if (seated) firstSeat(st);
  const q = st.view && st.view.join, asking = q && q.uid + ":" + q.until; // 有人要求入桌：窄畫面右欄蓋著桌子就先收起來（只收這一次，自己再打開不管）
  if (!wide && st.guide && st.view && st.view.legal) st.sideOpen = st.guide = false; // 玩法卡蓋住牌桌、倒數照走：輪到你就收起來
  if (asking && st.knock !== asking) { st.knock = asking; if (!wide) st.sideOpen = st.guide = false; }
  const was = st.topEls || [], top = [keep(was[0], chips == null ? null : h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(chips)))), keep(was[1], wide ? null : btn([icon("scroll"), seated ? " 玩法" : " 怎麼玩"], () => { H.sideOpen = !H.sideOpen; if (H.sideOpen) H.side = seated && howSeen() ? "ranks" : "talk"; draw(); }, "small seats-talk")),
    keep(was[2], st.pid ? btn("離桌", () => leave(), "small seats-leave") : btn("回賭場", backToCasino, "small seats-leave"))];
  if (!was.length || top.some((e, i) => e !== was[i])) st.m.setTop(st.topEls = top);
  if (st.loading && !st.view) { waitIn(st.m.surface, "正在搬椅子……"); return; }
  const R = st.room || (st.room = seatsRoom(() => { if (H && (H.show || H.think)) H.skip = true; else if (H && H.early != null) { H.early = null; draw(); } }));
  R.table.classList.add("hd-felt");
  R.table.classList.toggle("hd-p", isPhone() && !!st.view); // 手機直拿的新排法（holdem_phone.css）
  if (st.view) itemSync(st, st.view);
  R.table.classList.toggle("hdi-on", seated && isGod(st.view));
  bindPick(R.area, () => H, DO);
  if (!R.el.isConnected) st.m.surface.replaceChildren(R.el);
  if (st.giftEl && !st.giftEl.isConnected) st.m.surface.append(st.giftEl);
  const [area, rail] = seated ? holdemTable(st, { view: seen(st), left: leftSec(st), invite: inviteInfo(st), ask: free => st.sa.card(free, !st.show) }, DO) : holdemSetup(st, chips, DO);
  // 還沒坐下、也沒受邀的時候看得到開著的桌：電腦在右欄最上面，手機收成一顆鈕
  const browsing = !seated && !st.view, pill = browsing && !wide, n = pill ? openCount() : 0;
  if (!pill) st.openSheet = false;
  const extra = !pill ? [] : st.openSheet ? [h("div", { class: "hdo-sheet", role: "dialog", "aria-label": "現在開著的桌" }, btn("關掉", () => { H.openSheet = false; draw(); }, "small hdo-close"), openBlock({ chips }))]
    : [n ? btn(`現在有 ${n} 桌 ›`, () => { H.openSheet = true; draw(); }, "small primary hdo-pill") : h("p", { class: "hdo-pill none" }, "現在沒有人開桌")];
  R.table.classList.toggle("hd-raising", seated && st.mode === "raise" && !!(st.view && st.view.legal));
  R.table.classList.toggle("hd-tools", seated && !!(st.toolsOpen || st.item || st.pick)); // 手機：開著道具小卡、正在點牌時，下面只留道具那幾排，桌子不會被擠扁
  R.table.classList.toggle("hd-over", !!st.view && st.view.phase === "over");
  R.put(R.area, extra.length ? [...area, ...extra] : area); R.put(R.rail, rail, [st.busy]);
  R.side.hidden = !wide && !st.sideOpen;
  // 電腦：有人開桌就多一個頁籤放第一個，還沒自己換過頁的時候先開它
  const open = browsing && wide ? openCount() : 0, side = open && !st.picked ? "open" : st.side === "open" && !open ? "talk" : st.side;
  const tabs = sideTabs([...(open ? [["open", `有 ${open} 桌`, "users"]] : []), ["talk", seated ? "這桌" : "怎麼玩", "scroll"], ["ranks", "牌型", "cards"], ["bank", "銀行", "bank"]], side, id => { H.side = id; H.picked = true; draw(); }, () => { H.sideOpen = false; draw(); });
  tabs.classList.toggle("hdo-four", !!open);
  const tune = () => ((st.view ? isGod(st.view) : st.ed === "god") ? [tunePicker(st.view, draw)] : []); // 賭神版才有出場曲（決定 0274）
  const talk = () => { const list = holdemNotes(seated ? seen(st) : null, st.first, st.how || (st.how = {}), DO.ranks, !!(st.view && st.view.wait), DO.mvCancel); // 看得到開著的桌的時候不再寫「還沒開桌」，兩句重複
    const shown = browsing && wide ? [open ? null : h("p", { class: "hdo-none" }, "現在沒有人開桌"), ...list.slice(1)] : list; return seated ? [...shown, ...tune()] : [shown[0], ...tune(), ...shown.slice(1)]; }; // 開桌前：開著的桌 → 出場曲 → 怎麼玩
  const notes = st.notesEl || (st.notesEl = h("div", { class: "seats-pane" }));
  R.put(notes, side === "ranks" ? ranksEl(seated ? seen(st) : null) : side === "open" ? [openBlock({ chips })] : talk());
  if (wide || !st.sideOpen) st.guide = false; // 收起來過就不再出現
  const alone = seated && st.view.phase === "wait" && st.view.seats.length < 2, got = st.guide && side === "talk" ? btn(alone ? "看懂了，去邀人" : "看懂了", () => { H.sideOpen = false; draw(); }, "primary hd-got") : null; // 自己打開的那次蓋住了邀人的位子，最下面固定壹顆收起來的鈕
  swapKids(R.side, [keep(R.side.firstElementChild, tabs), side === "bank" ? bankPane(st) : notes, got && keep(R.side.querySelector(".hd-got"), got)]);
  const log = notes.querySelector(".hd-log"); if (log) log.scrollTop = log.scrollHeight;
  const page = R.side.hidden ? "" : side; if (page !== st.page) { st.page = page; const on = notes.querySelector(".hd-rk .on"); notes.scrollTop = 0; if (on) on.scrollIntoView({ block: "nearest" }); } // 換頁：從最上面看起；牌型表要看得到我現在那壹行
  R.table.dataset.round = st.view ? `${st.view.hand}.${seen(st).street}${st.show ? "+" : ""}` : "0.0"; // 換輪，下注圈裡的才收進底池（casino_chip_moves.js）
  flyCards(R.table, st.skip || st.snap);
  tapOn(st, seated && !st.item && !st.pick && !st.giftEl && (wide || !st.sideOpen));
}

// ---------- 入口 ----------
ADDONS.casinoGame({ id: "holdem", name: "德州", ic: "users", pane: () => {
  if (!NUM.casino.holdem || !NUM.casino.holdem.on) return h("p", { class: "nb-empty" }, "德州撲克現在不開。");
  setTimeout(() => openHoldem(), 0); // 德州自己壹個框：等賭場這次畫完再開（開了會把賭場的框關掉）
  return markWait("正在搬椅子……");
} });
PARTY_HOOKS.holdem = {
  open: pid => openHoldem(pid),
  isOpen: pid => !!(H && H.pid === pid),
  sitting: () => atSeat(H), // 坐在桌上：賽馬的邀請先不接（ui_party.js 的 cantGo）
  joinReply: m => { if (onJoinReply(m)) openHoldem(m.pid); },
  say: m => { if (m.joined) note(`${m.joined} 坐下來了。`, "good"); if (m.left) note(`${m.left} 離桌了。`); },
};
NET.on("logout", () => { if (H) H.m.close(); });

// 館友小卡「邀請同桌打德州」：自己坐在德州桌上（框關了、還沒離桌也算）才出現。在不在德州隊伍裡就是在不在桌上
let atTable = false, offAt = null;
const watchSeat = () => {
  if (NET.state === "online" && !offAt && NET.me) offAt = NET.watch(`partyOf/${NET.me.id}`, async pid => { const p = pid ? await NET.read(`parties/${pid}`) : null; atTable = !!p && p.kind === "holdem"; });
  else if (NET.state === "stopped" && offAt) { offAt(); offAt = null; atTable = false; }
};
NET.on("status", watchSeat);
NET.on("logout", () => { if (offAt) offAt(); offAt = null; atTable = false; });
cardInvite("holdem", "holdem", () => atTable);
