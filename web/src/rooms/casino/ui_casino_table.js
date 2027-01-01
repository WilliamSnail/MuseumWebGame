// ================================================================
//  Hamachi 賭場：館友同桌的畫面（第二階段，決定 0040；規則 shared/casino/table.js，伺服器 functions/casino/table.js）
//  這個檔只畫「伺服器給我的樣子」：1–4 人同壹張桌、同壹副牌、同壹個莊家，各下各的注，輪流要牌，有時間限制。
//  - 入口：賭場「牌桌」頁籤下面（ADDONS.casinoTable）、館友小卡「邀請壹起玩 21 點」（FRIEND_ACTIONS）。邀請卡用 ui_party.js 那壹套（PARTY_HOOKS.table 接回來）。
//  - 木框開著：聽 parties/{pid}（誰在桌上）、casinoView/{pid}/{我}（我看到的樣子）、casinoChat/{pid}（桌上說的話）。
//  - 時間到了，畫面叫 tick（每個人錯開壹點時間，伺服器自己看是不是真的到了）；斷線的人超過 PARTY.offlineWaitMs，請伺服器把他移出隊伍（他那壹手當停牌）。
//  - 關掉框＝離桌（離開隊伍）。重新整理、斷線回來：進館時 PANELS.casinoResume 接回去。
//  別人說的話、暱稱壹律當純文字（textContent）。理智低時，牌會看錯（只有自己，結算翻回真的）。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { CAS_TEXT } from "../../../../shared/casino/text.js";
import { casCardName, casFill, casNum } from "../../../../shared/casino/core.js";
import { CAS_QUICK } from "../../../../shared/casino/table.js";
import { nowMs } from "../../../../shared/core/logic.js";
import { PARTY, cleanSay, fixParty, partyMembers } from "../../../../shared/social/party.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, P, PANELS, ask, closeOnOutside, miniLayer, setChips, titleOfId, titleTag } from "../../core/ui_core.js"; import { UI, btn, h, icon, note, snd, sndFile } from "../../core/ui_dom.js";
import { npcName } from "../../panels/ui_npc_card.js";
import { CHAT_TABLES } from "../../panels/ui_npc_chat.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";
import { PARTY_HOOKS, cardInvite } from "../../panels/ui_party.js";
import { friendInvites } from "./ui_invite_friends.js";
import { inviteFriends } from "../../../../shared/social/invites.js";
import { casinoState, handEl } from "./ui_casino.js";
import { handName, newSplits, seatMoney, seatStake, splitAces, splitHands, splitKey, splitPair, splitSum, splitTalk } from "./ui_casino_split.js";
import { actKeys, betOf, betRail, betSpot, chipsSettle, scoreTag } from "./ui_casino_blackjack.js";
import { bankPane, emptySeat, hashOf, npcFace, roomy, goingTag, seatEl, seatsFrame, seatsRoom, sideTabs } from "./ui_casino_seats.js";
import { keep, swapKids } from "./casino_keep.js";
import { waitIn } from "./casino_mark.js";
import { bjSayHeld, bjThinkPending, bjThinkView } from "./table_show.js";
import { SAY_MS, sayTimes } from "./holdem_show.js";
import { small as tiny } from "./holdem_hints.js";
import { BJ_PACE, bjPause, flyCards, howTo } from "./ui_casino_felt.js";
import { casOutSfx, casSfx } from "../../fx/casino_sfx.js";
import { askLine, queueLine, seatAsk, yieldWaitText, yieldNotes } from "./ui_seat_ask.js";
import { casOffList, casWaitSeat, casWho } from "./ui_npc_off.js";
import { cutNick } from "./holdem_hints.js";
import { APPLAUSE } from "../../../../shared/social/applause.js";
import { CAS_WK } from "./ui_casino_week.js";

const BUBBLE_MS = 7000; // 座位頭上的泡泡留幾毫秒
const SHOUT_MS = 2500, OPEN_MS = 3500; // 「拆牌！」、荷官拆牌開場的話
let T = null; // { bub, pid, m, view, chips, party, chat, offs, timers, clock, busy, tickKey, said, bet, gone, lastRound }

async function call(act, data) { return NET.call("casinoTable", Object.assign({ pid: T.pid, act }, data || {})); }
async function doAct(act, data) {
  const s = T;
  if (!s || s.busy) return null;
  s.busy = true; draw();
  let r = null;
  try {
    r = await call(act, data);
    if (T !== s) return r;
    if (r.view) onView(r.view);
    if (!r.ok) { snd("error"); if (r.gag) s.gag = r.reason; else note(r.reason || "沒辦法。", "bad"); } else s.gag = null;
  } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
  if (T === s) { s.busy = false; draw(); }
  return r;
}

// ---------- 開、關 ----------
export function openTable(pid) {
  if (T && T.pid === pid) { if (!T.m.layer.isConnected) mount(); return; }
  if (T) endTable(false);
  T = { who: null, splits: {}, bub: {}, bubFrom: Date.now() - 4000, bubSeen: {}, sayAt: 0, sayBy: {}, pid, m: null, view: null, chips: null, party: null, chat: [], side: "talk", sideOpen: false, unread: 0, room: null, offs: [], timers: {}, clock: null, busy: false, tickKey: "", gone: false, bet: "10000", gag: null, noted: "" };
  mount();
  const s = T, meId = NET.me && NET.me.id;
  s.offs.push(NET.watch(`parties/${pid}`, v => {
    if (T !== s) return;
    if (v == null) { if (s.party) s.gone = true; s.party = null; } else s.party = fixParty(v);
    watchOff(); draw();
  }));
  s.offs.push(NET.watch(`casinoView/${pid}/${meId}`, v => { if (T === s && v && v.j) onView(JSON.parse(v.j), true); }));
  s.offs.push(NET.watch(`casinoChat/${pid}`, v => { if (T === s) { s.chat = v ? Object.values(v).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-NUM.casino.chatKeep) : []; bubbles(s); drawChat(); } }));
  s.offs.push(NET.on("roster", () => { if (T === s) { watchOff(); draw(); } }));
  s.sa = seatAsk({ view: () => (T === s ? s.view : null), draw, send: async d => { const r = await NET.call("casinoTable", Object.assign({ pid }, d)); if (T === s && r && r.askOff != null) s.askOff = !!r.askOff; if (T === s && r && r.view) onView(r.view); return r; } }); // 旅客來問「可以坐嗎？」
  s.clock = setInterval(tickClock, 250);
  const fit = () => draw(); window.addEventListener("resize", fit); s.offs.push(() => window.removeEventListener("resize", fit));
  draw();
  snd("flip");
  refreshWho(s);
  // 入座（被邀請、重新整理、斷線回來都是這個）
  call("join").then(r => { if (T !== s) return; if (r && r.gone) { freshTable(s); return; } if (r.view) onView(r.view); }).catch(e => { if (T === s) note((e && e.message) || "入座不了。", "bad"); });
}
// 記著的桌子已經收了（伺服器回 gone，錢包上的舊記錄它已經清掉）：不要卡在「正在入座」，直接開新的一桌
async function freshTable(s) {
  const cs = casinoState();
  if (cs && cs.w) cs.w.tablePid = null;
  await endTable(false);
  note("那桌已經收了，幫你開了新的一桌。");
  await openNew();
}
function mount() { T.m = seatsFrame("同桌 21 點", "Hamachi 賭場同桌", onFrameClose); }
function onFrameClose() { if (T) endTable(true); }
async function endTable(leave) {
  const s = T;
  if (!s) return;
  T = null;
  s.offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } });
  clearInterval(s.clock); clearTimeout(s.whoT);
  Object.values(s.timers).forEach(x => clearTimeout(x.t));
  if (s.m && s.m.layer.isConnected) s.m.close();
  if (leave && !s.gone) { try { await NET.call("partyAction", { pid: s.pid, act: "leave" }); } catch (e) { /* 隊伍已經不在了 */ } }
}
// 我看到的樣子有更新（伺服器版本比較大的才算；自己叫的回覆不帶 chips，保留上一次的）
let inviteClose = null, inviteBase = 1; // 邀人的小窗：有人入座了就自己關（11-20，測試回報：乙入座 20 多秒後還開著寫『邀請送出了』）
function onView(v, fromWatch) {
  const s = T;
  if (!s) return;
  if (inviteClose && v.seats && v.seats.length > inviteBase) { const c = inviteClose; inviteClose = null; c(); }
  if (s.view && v.seq < s.view.seq && v.round <= s.view.round) return;
  const prev0 = s.view, toResult = !!(prev0 && prev0.phase !== "result" && v.phase === "result" && v.dealer && v.dealer.cards.length), toPlay = !!(prev0 && prev0.phase !== "play" && v.phase === "play");
  if (typeof v.chips === "number") { if (toResult) s.pendChips = v.chips; else { s.chips = v.chips; setChips(v.chips); } } // 結果要演完才換籌碼（翊文 11-21：「每壹個步驟太快了」）
  const prev = s.view, me0 = v.seats && v.seats.find(x => x.you), pme = prev && prev.seats && prev.seats.find(x => x.you);
  if (prev && v.phase === "play" && prev.phase !== "play") casSfx("deal"); // 下注時間到、開始發牌
  else if (prev && v.phase === "play" && me0 && pme && me0.cards.length > pme.cards.length) casSfx("hit"); // 我要了壹張
  else if (prev && v.phase === "play" && prev.phase === "play" && v.dealer && prev.dealer && v.dealer.cards.length > prev.dealer.cards.length) casSfx("dealer");
  if (prev && me0 && pme && !pme.bet && me0.bet) casSfx("bet"); // 我下注了
  if (me0 && v.phase === "play" && v.turn === me0.uid && prev && prev.turn !== v.turn) casSfx("turn"); // 輪到我
  // 旅客的動作壹下壹下演：剛進來、重新整理、分頁藏著就直接看現在
  if (!prev || prev.pid !== v.pid || document.hidden) s.shownK = v.npcK | 0;
  s.view = v;
  splitShow(s, v);
  wkNotes(s, v);
  yieldNotes(s, v, prev);
  if (v.phase === "result" && s.noted !== v.round + ":" + v.pid) { s.noted = v.round + ":" + v.pid; if (toResult) s.afterStage = () => resultNotes(v); else resultNotes(v); }
  if (s.think) { draw(); return; } // 正在演：迴圈自己會讀到新的
  if (bjThinkPending(v, s.shownK).length) { runThink(s, prev0, toPlay); return; }
  s.shownK = v.npcK | 0;
  draw();
  if (toResult) stageResult(s, prev0);
  else if (toPlay) stageDeal(s, v);
  bubbles(s); drawChat(); // 留著的話：畫面到了就放（還在演的話 sayHeld 會擋住）
}
// 有人拆牌：那個座位冒「拆牌！」（自己的不冒）、下注聲、荷官開場（畫在桌子中間，tableSaid）。只是畫面，不擋輪流
function splitShow(s, v) {
  for (const uid of newSplits(s.splits, v)) {
    const x = v.seats.find(y => y.uid === uid), text = splitAces([{ cards: x.cards }, { cards: x.split.cards }]) ? CAS_TEXT.splitAces : CAS_TEXT.splitOpen;
    casSfx("bet");
    const put = (key, b, ms) => { s.bub[key] = Object.assign(b, { until: Date.now() + ms }); setTimeout(() => { if (T === s && s.bub[key] === b) { delete s.bub[key]; draw(); } }, ms); };
    if (!x.you) put(uid, { text: CAS_TEXT.splitShout, shout: true }, SHOUT_MS);
    put("dealer", { text }, OPEN_MS);
    (s.dealerLog || (s.dealerLog = [])).push({ at: Date.now(), who: CAS_TEXT.dealer, text });
  }
}
// 旅客壹下壹下：輪到的亮起來、想壹下、做。停多久是伺服器給的。點壹下桌子直接看到最後
async function runThink(s, prev0, toPlay) {
  const run = s.think = {}, on = () => T === s && s.think === run;
  const wasResult = !!prev0 && prev0.phase === "result";
  if (toPlay) await stageDeal(s, bjThinkView(s.view, s.shownK));
  s.skip = false;
  while (on()) {
    const next = bjThinkPending(s.view, s.shownK)[0];
    if (!next) break;
    const dots = s.bub[next.uid] && s.bub[next.uid].until > Date.now() ? null : (s.bub[next.uid] = { text: "…", until: Date.now() + next.think });
    draw(); await bjPause(s, () => (on() ? s : null), next.think);
    if (!on()) return;
    if (dots && s.bub[next.uid] === dots) delete s.bub[next.uid];
    s.shownK = next.k;
    const after = bjThinkPending(s.view, s.shownK)[0];
    if (!s.skip && after && after.uid === next.uid) casSfx("hit"); // 他要了壹張
  }
  if (!on()) return;
  s.think = null; s.skip = false; s.shownK = s.view.npcK | 0;
  if (!wasResult && s.view.phase === "result" && s.view.dealer.cards.length) stageResult(s, { dealer: { cards: [-1, s.view.dealer.cards[1]] } });
  else { bubbles(s); draw(); }
}
// 發牌壹張壹張（你們各壹張、莊家明牌、你們各第二張、莊家暗牌）；演的時候點壹下牌桌可以跳過
async function stageDeal(s, v) {
  const seats = v.seats.filter(x => x.cards.length), order = [];
  seats.forEach(x => order.push(["s", x.uid, 0])); order.push(["d", null, 1]); seats.forEach(x => order.push(["s", x.uid, 1])); order.push(["d", null, 0]);
  s.skip = false; s.stage = { deal: 0, order };
  for (let k = 1; k <= order.length && T === s && s.stage; k++) { s.stage.deal = k; draw(); casSfx("deal"); await bjPause(s, () => T, BJ_PACE.deal); }
  if (T !== s) return;
  s.stage = null; s.skip = false; draw();
}
// 結果：停壹下，莊家先翻暗牌（停壹下），再壹張壹張補牌，最後才出每個人的輸贏和籌碼
async function stageResult(s, prev) {
  s.skip = false; s.stage = { rev: -1, prevDealer: prev.dealer.cards, out: true };
  draw();
  await bjPause(s, () => T, BJ_PACE.line);
  const n = s.view.dealer.cards.length;
  if (T === s && s.stage) { s.stage.rev = 2; casSfx("dealer"); draw(); await bjPause(s, () => T, BJ_PACE.hole); }
  for (let k = 3; k <= n && T === s && s.stage; k++) { s.stage.rev = k; casSfx("dealer"); draw(); await bjPause(s, () => T, BJ_PACE.dealerCard); }
  if (T === s) await bjPause(s, () => T, BJ_PACE.result);
  if (T !== s) return;
  s.stage = null; s.skip = false;
  if (s.pendChips != null) { s.chips = s.pendChips; setChips(s.pendChips); s.pendChips = null; }
  bubbles(s);
  draw();
  if (s.afterStage) { const f = s.afterStage; s.afterStage = null; f(); }
  const me = s.view && s.view.seats.find(x => x.you); // 荷官這手最後說的那句，也記進說過的話
  if (me && me.out) (s.dealerLog || (s.dealerLog = [])).push({ at: Date.now(), who: CAS_TEXT.dealer, text: dealerLine(me.out, me.outs) });
}
const sayHeld = (s, x) => bjSayHeld(x, s.view, !!(s.think || s.stage));
// 說過的話：荷官每手最後說的、同桌的館友和旅客在桌上說的（時間＋誰）
function sayEntries(s) {
  return (s.dealerLog || []).concat((s.chat || []).filter(x => !sayHeld(s, x)).map(x => ({ at: Number(x.at) || 0, who: String(x.name || "館友"), text: String(x.text || "") }))).sort((a, b) => a.at - b.at);
}
// 每週收藏（決定 0042）：伺服器在結算的那個交易裡發的，跟著給我的樣子一起來（wkNew.k 是第幾版，同一版只說一次）
function wkNotes(s, v) {
  const w = v.wkNew;
  if (!w || !Array.isArray(w.items) || s.wkSeen === w.k) return;
  s.wkSeen = w.k;
  CAS_WK.at = 0; // 賭場和劇情面板的進度過期，下次打開重問伺服器
  w.items.forEach(it => { note(`收藏品「${it.name}」到手了！到賭場「大禮包」頁籤的「本週收藏」看。`, "good"); snd("unlock"); });
  if (w.done) { note("這週的賭場收藏集滿了！到「本週收藏」領週章、讀集滿的故事。", "good"); snd("unlock"); }
}
function resultNotes(v) {
  const me = v.seats.find(x => x.you);
  if (!me || !me.out) return;
  casSfx(casOutSfx(me.out));
  setTimeout(() => { const r = T && T.room && T.room.el.isConnected ? T.room.area : null; if (r) chipsSettle(r.querySelector(".me .blackjack-ring"), r.querySelector(".dealer .seats-plate"), me.out); }, 60); // 等桌子重畫完，才找得到現在的圈
  if (me.out.kind === "blackjack") sndFile("applause-cheer", APPLAUSE.vol); // 同桌拿到 Blackjack
  for (const a of me.ach || []) { note(`成就「${a.name}」！在賭場的「我的」頁籤看、可以當稱號。`, "good"); snd("unlock"); }
  if (me.ticket) note(CAS_TEXT.packWon, "good");
}

// ---------- 時間：倒數、時間到叫 tick、斷線的隊友 ----------
const secLeft = d => Math.max(0, Math.ceil((d - nowMs()) / 1000));
function tickClock() {
  const s = T;
  if (!s || !s.view) return;
  const el = s.m.layer.querySelector(".cas-count");
  if (el) el.textContent = countText(s.think ? bjThinkView(s.view, s.shownK) : s.view);
  const key = `${s.view.deadline}:${s.view.seq}`, w = s.view.wait;
  if (w && nowMs() >= w.until && s.waitTick !== w.until) { s.waitTick = w.until; call("tick").then(r => { if (T === s && r.view) onView(r.view); }).catch(() => {}); } // 等讓位等太久：請伺服器取消
  if (w && Date.now() - (s.waitSeen || 0) > 20000) { s.waitSeen = Date.now(); call("stillWait").then(r => { if (T === s && r.view) onView(r.view); }).catch(() => {}); } // 告訴伺服器我還在等
  if ((s.view.coming || []).length && !document.hidden && Date.now() - (s.comingAt || 0) >= 10000) { s.comingAt = Date.now(); call("tick").then(r => { if (T === s && r.view) onView(r.view); }).catch(() => {}); } // 等別桌的旅客：順便請伺服器推那一桌
  if (nowMs() >= s.view.deadline && s.tickKey !== key && !s.busy) {
    s.tickKey = key;
    // 每個人錯開 0–1.5 秒：誰先叫都行，伺服器自己看是不是真的到了
    setTimeout(() => { if (T === s && s.view && `${s.view.deadline}:${s.view.seq}` === key) call("tick").then(r => { if (T === s && r.view) onView(r.view); }).catch(() => {}); }, hashOf(NET.me ? NET.me.id : "x") % 1500);
    setTimeout(() => { if (T === s && s.tickKey === key) s.tickKey = ""; }, 4000); // 沒變就再叫一次
  }
}
function countText(v) {
  const n = secLeft(v.deadline);
  if (v.phase === "bet") return `下注時間：還有 ${n} 秒`;
  if (v.phase === "play") { const who = v.seats.find(x => x.uid === v.turn); if (v.thinking) return who ? `${cutNick(who.nick)} 想壹下…` : ""; const part = who && who.you && who.split ? handName(who.at) : ""; return who ? `${who.you ? part || "輪到你" : `輪到 ${cutNick(who.nick)}`}：還有 ${n} 秒` : ""; } // 我拆了的寫第幾手；別人打哪手看他的框
  return `下壹局：還有 ${n} 秒`;
}
const offlineId = id => { if (!NET.roster.length) return false; const s = NET.roster.find(x => x.id === id); return !s || s.status === "offline"; };
function watchOff() {
  const s = T, meId = NET.me && NET.me.id;
  if (!s) return;
  const ids = s.party && !s.gone ? partyMembers(s.party).map(x => x.id).filter(id => id !== meId) : [];
  for (const id of Object.keys(s.timers)) if (!ids.includes(id) || !offlineId(id)) { clearTimeout(s.timers[id].t); delete s.timers[id]; }
  for (const id of ids) if (offlineId(id) && !s.timers[id]) s.timers[id] = { t: setTimeout(() => askPrune(id), PARTY.offlineWaitMs), tries: 0 };
}
async function askPrune(id) {
  const s = T, x = s && s.timers[id];
  if (!x) return;
  x.tries++;
  let r = null;
  try { r = await NET.call("partyAction", { pid: s.pid, act: "prune", uid: id }); } catch (e) { /* 隊伍不在了 */ }
  if (T === s && s.timers[id] === x && !(r && r.pruned) && x.tries < 3 && offlineId(id)) x.t = setTimeout(() => askPrune(id), PARTY.offlineWaitMs);
}

// 現在邀得動幾位（伺服器 npcWho 的名單）。失敗就當不知道（按鈕照常能按，按下去由伺服器說原因）
async function refreshWho(s) {
  clearTimeout(s.whoT);
  try { const r = await NET.call("casinoTable", { act: "npcWho", pid: s.pid }); if (T === s && r && r.ok && Array.isArray(r.who)) { s.who = r.who.length; s.askOff = r.askOff; draw(); } } catch (e) { /* 當不知道 */ }
  if (T === s) s.whoT = setTimeout(() => refreshWho(s), 60000);
}
// 在線、還沒在這桌的館友（邀館友和邀旅客合成壹顆：翊文 11-14「邀旅客可以跟邀館友和在一起嗎」）
const atTable = () => (T && T.party ? partyMembers(T.party).map(x => x.id) : []);
const onlineFriends = () => inviteFriends(NET.roster, atTable());
// 空位上寫可邀幾位（館友＋旅客）；沒有人能邀，按了說原因
function inviteInfo(s, v) {
  const C = NUM.casino.npcCas, mine = v.seats.filter(x => x.npc && x.mine).length, fr = onlineFriends().length;
  const tableFull = v.seats.filter(x => x.npc).length >= C.tableMax, handsFull = mine >= (C.perHost || 1), guests = tableFull || handsFull;
  const npcN = guests ? 0 : Math.min(s.who || 0, (C.perHost || 1) - mine, NUM.casino.seats - v.seats.length), none = !fr && (guests || s.who === 0);
  const why = !none ? "" : handsFull ? `沒有館友在線；你已經帶了 ${mine} 位旅客（最多 ${C.perHost || 1} 位）` : guests ? `沒有館友在線，旅客這桌最多 ${C.tableMax} 位` : "現在沒有館友在線，館裡也沒有旅客能邀（晚點再來看看）";
  return { n: fr + npcN, why };
}
// 新來的話（比開桌前幾秒新、比上次記的新）在座位頭上冒泡泡，BUBBLE_MS 後收起來。一次來好幾句的照先後壹句壹句冒（holdem_show.js 的 sayTimes）：接話的晚一點，同壹個人的兩句不互相蓋掉
function bubbles(s) {
  const list = s.chat.filter(x => { const at = Number(x.at) || 0, key = String(x.by || ""); return key && at > s.bubFrom && !((s.bubSeen[key] || 0) >= at) && !sayHeld(s, x); });
  if (!list.length) return;
  const at = sayTimes(list.map(() => 0), Date.now(), s.sayAt, list.map(x => String(x.by)), s.sayBy, list.map(x => x.re));
  s.sayAt = at[at.length - 1];
  list.forEach((x, i) => {
    const key = String(x.by), wait = Math.max(0, at[i] - Date.now()), show = () => {
      if (T !== s) return;
      s.bub[key] = { text: String(x.text || ""), until: Date.now() + BUBBLE_MS, npc: !!x.npc };
      setTimeout(() => { if (T === s && s.bub[key] && s.bub[key].until <= Date.now() + 50) { delete s.bub[key]; draw(); } }, BUBBLE_MS + 100);
      draw();
    };
    s.bubSeen[key] = Number(x.at) || 0; s.sayBy[key] = at[i];
    const nm = x.npc && /^n~([vc]-[a-z0-9-]+)/.exec(key); if (nm) travelerHeard(nm[1], x.text, "casino"); // 旅客說的話記進交談紀錄（11-21）
    if (!NET.me || key !== NET.me.id) s.unread = 1;
    if (wait) setTimeout(show, wait); else show();
  });
}
// 聊聊（決定 0262）：同桌的旅客回我的那句，冒在他座位的泡泡。牌局的話排在前面的照舊先講，這句接在後面；不動倒數、不送指令
CHAT_TABLES.push(id => {
  const s = T;
  if (!s || !s.view || !s.m.layer.isConnected || !s.view.seats.some(x => x.you)) return null;
  const x = s.view.seats.find(v => v.npc && (/^n~([vc]-[a-z0-9-]+)/.exec(String(v.uid)) || [])[1] === id);
  if (!x) return null;
  const key = String(x.uid);
  return text => {
    const at = sayTimes([0], Date.now(), s.sayAt || 0, [key], s.sayBy)[0], parts = text.split("｜");
    s.sayAt = s.sayBy[key] = at + (parts.length - 1) * SAY_MS.same; // 後來的牌局話排在這句後面，不會馬上蓋掉
    parts.forEach((part, i) => setTimeout(() => {
      if (T !== s) return;
      s.bub[key] = { text: part, until: Date.now() + BUBBLE_MS, npc: true };
      setTimeout(() => { if (T === s && s.bub[key] && s.bub[key].until <= Date.now() + 50) { delete s.bub[key]; draw(); } }, BUBBLE_MS + 100);
      draw();
    }, at - Date.now() + i * SAY_MS.same));
  };
});

// ---------- 畫面 ----------
// 莊家的牌：結果演出中先看到翻牌前的樣子，再翻暗牌、壹張壹張補；發牌中只看到發到的
function dealerCards(s, v) {
  const st = s.stage;
  if (st && st.out) return st.rev < 2 ? st.prevDealer : v.dealer.cards.slice(0, Math.max(2, st.rev));
  if (st && st.order) return v.dealer.cards.filter((c, i) => st.order.slice(0, st.deal).some(o => o[0] === "d" && o[2] === i));
  return v.dealer.cards;
}
const KINDS = { win: "贏了", blackjack: "黑傑克！", charlie: "五張過關！", push: "平手", lose: "輸了" };
const hiding = () => !!(T && T.stage && T.stage.out); // 結果還在演：先不說輸贏
const outWord = x => (x.out.kind === "lose" && x.out.why === "bust" ? "爆牌" : x.split && x.out.kind === "push" ? "打平" : KINDS[x.out.kind] || ""); // 拆了的跟合計一樣寫「打平」
const pointsOf = (n, big) => (big ? scoreTag(n, "點") : n ? h("b", { class: "seats-score", "data-keep": "", "aria-label": n + " 點" }, String(n)) : null);
// 自己坐下面，其他人照入座的順序從左下往順時針排
const SPOTS = ["ll", "lu", "rl"];
function seatCard(x, v, spot) {
  const out = x.out && !hiding() ? x.out : null, bub = T.bub[x.uid], st = T.stage && T.stage.order ? T.stage : null;
  const cards = st ? x.cards.filter((c, i) => st.order.slice(0, st.deal).some(o => o[0] === "s" && o[1] === x.uid && o[2] === i)) : x.cards;
  const two = x.split ? [{ cards: x.cards, total: x.total, bet: x.bet }, { cards: x.split.cards, total: x.split.total, bet: x.split.bet }] : null, draw1 = (c, i) => handEl(c, { warped: x.warped, label: `${x.nick} 的第${i ? "二" : "壹"}手` }); // 拆牌（決定 0305）
  const state = out ? h("span", null, h("span", { class: "seats-long" }, outWord(x), "　"), seatMoney(x)) : x.gone ? "離桌了，當停牌" : x.st === "idle" ? (v.phase === "bet" ? "還沒下注" : "旁觀") : x.st === "bet" ? "下好注了" : x.st === "play" ? (v.turn === x.uid ? "要牌中……" : "等輪到") : x.st === "done" ? "爆了" : x.timedOut ? "時間到，停牌" : "停牌";
  const name = x.npc && String(x.uid).startsWith("n~") ? npcName(String(x.uid).slice(2), x.nick) : x.you ? "你" : x.nick;
  const spotEl = betSpot(x.you && v.phase === "bet" && !x.bet ? betOf(T.bet) : seatStake(x), "", window.innerWidth <= 760 ? tiny : casNum);
  const el = seatEl({ spot, uid: x.uid, you: x.you, name, face: x.npc ? npcFace(x.uid, x.nick) : null, tag: x.npc ? h("span", { title: "館內的旅客，不是真人" }, "客") : null, line: x.you ? (out ? outWord(x) : state) : titleTag(titleOfId(x.uid), "seats-ttl"), label: `${x.nick} 的位子`,
    cards: two ? (x.you ? h("span") : splitPair({ hands: two, uid: x.uid, on: v.turn === x.uid ? x.at : -1, draw: draw1 })) : cards.length ? handEl(cards, { warped: x.warped, label: `${x.nick} 的牌` }) : null, n: two ? 2 : cards.length, score: two ? null : pointsOf(st || !x.cards.length ? null : x.total, x.you),
    state: x.you ? null : state, tone: out ? out.kind : "", bet: two && x.you ? null : spotEl.el, bub: bub && bub.until > Date.now() && (bub.shout || !crowded(v)) ? String(bub.text) : null, turn: v.turn === x.uid, dim: x.gone || x.st === "done" });
  if (two) el.classList.add(x.you ? "split-away" : "split-pair"); // 我的兩手另外畫在下面（splitPanel）；位子留著給立體桌量大小
  if (x.going) el.querySelector(".seats-plate").after(goingTag(x.going));
  return el;
}
function dealerSeat(s, v) {
  const cards = dealerCards(s, v), n = s.stage ? null : v.dealer.total != null ? v.dealer.total : v.dealer.up;
  return seatEl({ spot: "top", dealer: true, uid: "dealer", name: CAS_TEXT.dealer, face: h("img", { class: "seats-face", src: "/tasks/giver-yuga.webp", alt: "", width: 40, height: 40 }), line: "莊家", label: "莊家", cards: cards.length ? handEl(cards, { label: "莊家的牌" }) : null, n: cards.length, score: scoreTag(cards.length && n != null ? n : null, v.dealer.total != null ? "點" : "明牌") });
}
const anySplit = v => v.seats.some(x => x.split);
const crowded = v => anySplit(v) || v.seats.some(x => x.canSplit); // 有「拆牌」鈕的時候座位旁的泡泡也會被蓋住
// 我拆了：兩手畫在自己這邊
function splitPanel(x, v) {
  const outs = x.outs && !hiding() ? x.outs : null;
  return h("div", { class: "blackjack-mine" }, splitHands({ hands: [{ cards: x.cards, total: x.total, bet: x.bet }, { cards: x.split.cards, total: x.split.total, bet: x.split.bet }], at: x.at, outs, mine: v.phase === "play" && v.turn === x.uid, uid: x.uid, draw: (c, i) => handEl(c, { warped: x.warped, label: "你的" + handName(i) }) }));
}
// 有人拆牌的時候座位很擠：旅客的話改放桌子中間、前面寫名字（合計出來時先讓給合計）
function tableSaid(s, v) {
  const now = Date.now(), last = Object.entries(s.bub).filter(([, b]) => b && b.until > now && !b.shout).sort((a, b) => (b[0] === "dealer") - (a[0] === "dealer") || b[1].until - a[1].until)[0], // 荷官拆牌開場先說（旅客的話留比較久，不讓它蓋掉）
    who = last && (last[0] === "dealer" ? { nick: CAS_TEXT.dealer } : v.seats.find(x => x.uid === last[0]));
  return who ? h("p", { class: "blackjack-said", role: "status" }, h("b", null, (last[0] === "dealer" ? who.nick : cutNick(who.nick)) + "："), String(last[1].text)) : null;
}
// 桌緣那壹條：下注、要牌停牌、等別人、結果，高度都壹樣，桌子不會跳
function railParts(s, v, me) {
  const say = t => h("p", { class: "seats-tip" }, t), turn = v.phase === "play" && me && v.turn === me.uid && me.st === "play";
  const clock = h("p", { class: "cas-count" + (turn || (v.phase === "bet" && me && !me.bet) ? " mine" : ""), "data-keep": "", role: "timer" }, countText(v));
  if (v.thinking) return [clock, say("點壹下桌子，直接看結果")];
  if (s.stage) return [clock, say("點壹下桌子可以跳過")];
  // 還沒坐下（滿桌）：在等旅客讓位、或可以按坐下
  if (!me) {
    const one = (label, act) => h("div", { class: "blackjack-acts" + (act === "unwait" ? " yield-off" : ""), style: "grid-template-columns:1fr" }, btn(label, () => doAct(act), "big", { disabled: s.busy ? true : null }));
    if (v.wait) return [clock, h("p", { class: "cas-count yield-wait" }, yieldWaitText(v.wait)), one("不等了", "unwait")];
    return v.canSit ? [clock, say(v.full ? "坐滿了，按坐下有旅客會讓。" : "現在可以坐了。"), one("坐下", "join")] : [clock, say("這桌坐滿了，先看看。")];
  }
  if (v.phase === "bet" && me && !me.bet) return [s.gag ? h("p", { class: "seats-tip warn", role: "alert" }, h("b", null, CAS_TEXT.dealer + "："), s.gag) : clock, ...betRail({ chips: s.chips == null ? NUM.casino.maxBet : s.chips, busy: s.busy, text: s.bet, spot: { set: n => s.room.area.querySelector(".at-me .blackjack-spot").replaceWith(betSpot(n).el) }, verb: "下注", onText: t => { s.bet = t; }, onGo: text => doAct("bet", { text }) })];
  if (turn) return [clock, actKeys(s.busy, () => doAct("hit", { seq: s.view.seq }), () => doAct("stand", { seq: s.view.seq }))];
  if (v.phase === "play" && me && me.split && splitAces([{ cards: me.cards }, { cards: me.split.cards }])) return [clock, say("拆 A 各補壹張就停。")];
  if (v.phase === "result" && me && me.out) return [clock, h("p", { class: "seats-tip" }, h("b", null, CAS_TEXT.dealer + "："), dealerLine(me.out, me.outs))];
  return [clock, say(v.phase === "bet" ? "下好注了，等其他人（時間到就發牌）。" : v.phase === "play" && me && !me.bet ? "這局你沒下注，旁觀。下壹局再下。" : v.phase === "play" ? "等其他人要牌。" : "準備下壹局。")];
}
function draw() {
  const s = T;
  if (!s || !s.m.layer.isConnected) return;
  const v = s.think ? bjThinkView(s.view, s.shownK) : s.view, wide = roomy();
  if (wide || s.sideOpen) s.unread = 0;
  const chips = s.chips != null ? h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(s.chips))) : null;
  const talk = wide ? null : btn([icon("mail"), " 說話", s.unread ? h("i", { class: "seats-dot", "aria-label": "有新的話" }) : null], () => { s.sideOpen = !s.sideOpen; draw(); }, "small seats-talk");
  const was = s.topEls || [], top = [keep(was[0], chips), keep(was[1], talk), was[2] || btn("離桌", () => s.m.close(), "small seats-leave")];
  if (!was.length || top.some((e, i) => e !== was[i])) s.m.setTop(s.topEls = top);
  if (!v) { if (s.gone) s.m.surface.replaceChildren(h("p", { class: "nb-empty" }, "這桌收了。")); else waitIn(s.m.surface, "正在入座……"); return; }
  const R = s.room || (s.room = seatsRoom(() => { if (T === s && (s.stage || s.think)) s.skip = true; }));
  if (!R.el.isConnected) s.m.surface.replaceChildren(R.el);
  const me = v.seats.find(x => x.you), at = v.seats.indexOf(me), lead = !me && v.wait ? v.seats.find(x => x.uid === v.wait.npc) : null, // 還沒坐下：要讓給我的那位畫在下面
    others = me ? v.seats.slice(at + 1).concat(v.seats.slice(0, at)) : v.seats.filter(x => x !== lead), low = me ? null : lead || others.pop(), inv /* 沒坐下：下面固定畫壹位（立體桌要照下面那個位子量大小） */ = inviteInfo(s, v), sa = s.sa.card(SPOTS.filter((p, i) => !others[i]), !s.stage);
  const res = v.phase === "result" && me && me.out && !hiding();
  const both = res && me.split && me.outs, said = crowded(v) && !res ? tableSaid(s, v) : null; // 結果牌出來就不放中間那句（會壓住）
  const mid = h("div", { class: "seats-mid" }, res && !both ? h("div", { class: "cas-result seats-result k-" + me.out.kind, role: "status" }, h("b", null, outWord(me)), h("span", null, seatMoney(me))) : me && me.warped ? h("p", { class: "cas-warn", role: "note" }, "眼睛有點花……牌好像不太對勁。") : null);
  const come = [...(v.coming || [])], cancel = id => call("npcCancel", { npc: id }).then(r => { if (T === s && r && r.view) onView(r.view); }).catch(e => note((e && e.message) || "沒辦法。", "bad")); // 約了還沒到的旅客：坐在空位上（決定 0278）
  R.put(R.area, [...(low ? [seatCard(low, v, "me")] : []), dealerSeat(s, v), h("div", { class: "blackjack-shoe at-ru", "aria-hidden": "true" }, h("i")), mid, ...SPOTS.map((p, i) => (others[i] ? seatCard(others[i], v, p) : sa && sa.spot === p ? sa.el : come.length ? casWaitSeat(p, come.shift(), cancel) : emptySeat(p, inv.n, inv.why, () => { const w = T && !T.askOff && inviteInfo(T, T.view).why; /* 說過「今天先不要有人來問」的，沒人能邀也打得開：改回來的鈕在裡面 */ if (w) note(w); else openNpcInvite(s.pid); }))), me ? seatCard(me, v, "me") : null, me && me.split ? splitPanel(me, v) : null, both ? splitSum(me.outs) : null, said, me && me.canSplit && !s.stage && !s.think ? splitKey(me.bet, s.busy, () => doAct("split", { seq: s.view.seq })) : null], [v.round]);
  R.table.classList.toggle("split", anySplit(v));
  R.put(R.rail, railParts(s, v, me), [s.chips, v.phase, s.busy]);
  R.table.classList.toggle("staging", !!s.stage);
  R.side.hidden = !wide && !s.sideOpen;
  const tabs = sideTabs([["talk", "這桌", "mail"], ["bank", "銀行", "bank"]], s.side, id => { s.side = id; draw(); }, () => { s.sideOpen = false; draw(); });
  swapKids(R.side, [keep(R.side.firstElementChild, tabs), s.side === "bank" ? bankPane(s) : talkPane(s, v)]);
  flyCards(R.table, s.skip);
  drawChat();
}
// 右欄：這桌說過的話、說話的框（銀行那頁在 ui_casino_seats.js）
function talkPane(s, v) {
  const el = s.talkEl || (s.talkEl = h("div", { class: "seats-pane" }, h("p", { class: "seats-round" }), h("div", { class: "cas-say cas-chat", role: "log", "aria-live": "polite", "aria-label": "桌上說的話" }), chatForm(),
    howTo(["黑傑克（前兩張就 21 點）賠 3：2，五張沒爆賠 2：1，其他贏的賠 1：1。平手退注，21 點平手算莊家贏。莊家 16 點以下要牌。", "壹副牌、壹個莊家，照入座的順序輪流要牌。", "時間到、斷線都當停牌；有人離桌不影響別人。"])));
  el.firstElementChild.textContent = `第 ${v.round + 1} 局・${v.seats.length}／${NUM.casino.seats} 人`;
  const q = h("div", null, queueLine(v)); if (s.queueEl) s.queueEl.remove(); s.queueEl = q; el.firstElementChild.after(q); return el;
}
function dealerLine(o, outs) {
  if (o.why === "split" && outs) return splitTalk(outs).join("，");
  if (o.why === "bust") return CAS_TEXT.bust;
  if (o.kind === "charlie") return CAS_TEXT.charlie.join("，");
  if (o.why === "dealerBust") return CAS_TEXT.dealerBust.join("，");
  if (o.why === "tie21") return CAS_TEXT.push + "，" + CAS_TEXT.push21;
  if (o.kind === "push") return CAS_TEXT.push;
  return o.kind === "lose" ? CAS_TEXT.lose : CAS_TEXT.win;
}
function drawChat() {
  const s = T;
  if (!s) return;
  const box = s.m.layer.querySelector(".cas-chat");
  if (!box) return;
  const list = sayEntries(s), key = list.length + ":" + (list.length ? list[list.length - 1].at : 0);
  if (box.dataset.key === key) return; box.dataset.key = key;
  box.replaceChildren(...(list.length ? list.map(x => h("p", null, h("b", null, x.who), "：", x.text)) : [h("p", null, "還沒有人說話。")]));
  box.scrollTop = box.scrollHeight;
}
function chatForm() {
  const input = h("input", { class: "t-input cas-chat-in", type: "text", maxlength: String(PARTY.sayMax * 2), "aria-label": "跟同桌的人說話", placeholder: "說句話（純文字）" });
  const send = async text => {
    const t = cleanSay(text);
    if (!t) return;
    try { const r = await call("say", { text: t }); if (r && r.ok === false) note(r.reason || "說慢壹點", "bad"); else input.value = ""; } catch (e) { note((e && e.message) || "說不出去。", "bad"); }
  };
  const form = h("form", { class: "cas-chat-form" }, input, h("button", { type: "submit", class: "btn small" }, "說"));
  form.addEventListener("submit", e => { e.preventDefault(); send(input.value); });
  return h("div", null, h("div", { class: "cas-quick" }, CAS_QUICK.map((q, i) => btn(q, async () => { try { const r = await call("say", { quick: i }); if (r && r.ok === false) note(r.reason, "bad"); } catch (e) { note((e && e.message) || "說不出去。", "bad"); } }, "small ghost"))), form);
}

// ---------- 入口 ----------
async function openNew() {
  if (!UI.net || !NET.loggedIn) { note("要登入才能同桌。", "bad"); return; }
  try {
    const r = await NET.call("casinoTable", { act: "open" });
    if (r && r.pid) openTable(r.pid);
  } catch (e) { snd("error"); note((e && e.message) || "開不了桌。", "bad"); }
}
ADDONS.casinoTable = () => {
  const cs = casinoState(), tp = cs && cs.w && cs.w.tablePid;
  return h("section", { class: "cas-sec cas-mp", "aria-label": "跟館友同桌" }, h("h3", null, icon("users"), " 跟館友同桌"),
    h("p", { class: "cas-note" }, "1 到 4 人同壹張桌、同壹副牌、同壹個莊家：各下各的注，輪流要牌，每次有時間限制；斷線、超時當停牌；有人離桌不影響別人。壹個人也可以開。"),
    h("div", { class: "cas-acts" }, tp ? btn("回到牌桌", () => openTable(tp), "primary") : btn([icon("users"), " 開壹桌"], openNew),
      h("small", { class: "cas-hint" }, "開好桌之後，按「邀人一起玩」邀館友或館裡的旅客。")));
};
cardInvite("table", "table", () => !!UI.net);
PARTY_HOOKS.table = {
  open: pid => openTable(pid),
  isOpen: pid => !!(T && T.pid === pid),
  sitting: () => !!T,
  say: m => {
    if (m.joined) note(`${m.joined} 坐下來了。`, "good");
    if (m.left) note(m.why === "offline" ? `${m.left} 斷線了，離桌了。` : `${m.left} 離桌了。`);
  },
};
// 進館時：還在這壹桌的隊伍裡（重新整理過、斷線回來）。11-16 翊文：「有時候壹登入後進大廳會跑進賭桌而不是公告」：
//   以前直接打開牌桌、afterEnter 就停了，公佈欄、簽到、今天的心情都沒跳。現在只回傳那桌的 pid，等公告和簽到都處理完才問要不要回去（casinoOffer）
PANELS.casinoResume = async () => {
  if (T || !UI.net || !NET.me) return null;
  const pid = await NET.read(`partyOf/${NET.me.id}`);
  if (typeof pid !== "string" || !pid) return null;
  const p = fixParty(await NET.read(`parties/${pid}`));
  if (!p || p.kind !== "table" || !p.members[NET.me.id]) return null;
  return pid;
};
// 問要不要回到那壹桌：等畫面上沒有別的視窗（公佈欄、簽到卡、信）才問，最多等 2 分鐘；選「離桌」就離開那桌的隊伍
PANELS.casinoOffer = (pid, tries = 0) => {
  if (!pid || T || !NET.me) return;
  const busy = UI.busy || document.querySelector(".mini-layer, .ask, .nb-layer, .fx-overlay, .fx-roll-card, .fx-spot-card, .m-door");
  if (busy) { if (tries < 60) setTimeout(() => PANELS.casinoOffer(pid, tries + 1), 2000); return; }
  ask("你剛剛還坐在壹桌 21 點。要回到牌桌嗎？", "回到牌桌", "離桌").then(yes => {
    if (yes) { openTable(pid); return; }
    NET.call("partyAction", { pid, act: "leave" }).catch(() => { /* 那桌已經收了 */ });
  });
};
NET.on("logout", () => { if (T) { const s = T; T = null; s.offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } }); clearInterval(s.clock); Object.values(s.timers).forEach(x => clearTimeout(x.t)); } });

// ---------- 邀館內的旅客、委託人一起玩（翊文 11-14；伺服器 PR 465，決定 0080）----------
// casinoTable：open（開桌拿 pid）→ npcWho（現在邀得動誰：沒在名單裡的不亮按鈕）→ npcInvite（答應、拒絕都有他說的話，reason 直接顯示）。
// 答應了就坐進這桌（一個人也能開＝私人桌；有館友在桌上＝多人桌）。不在畫面自己擲骰、不猜他答不答應。
async function tablePid() {
  if (T) return T.pid;
  const cs = casinoState(), tp = cs && cs.w && cs.w.tablePid;
  if (tp) return tp;
  const r = await NET.call("casinoTable", { act: "open" });
  if (!r || !r.pid) throw new Error((r && r.reason) || "開不了桌。");
  return r.pid;
}
export async function openNpcInvite(pidGiven) {
  if (!UI.net || !NET.loggedIn) { note("要登入才能邀請。", "bad"); return; }
  const m = miniLayer("邀人一起玩 21 點", "在線的館友會收到邀請；館裡的旅客、委託人，答不答應要看他自己。");
  m.card.classList.add("cas-npcinv");
  inviteBase = T && T.view && T.view.seats ? T.view.seats.length : 1;
  inviteClose = () => m.close(); const _c = m.close; m.close = () => { if (inviteClose) inviteClose = null; _c(); };
  m.layer.classList.add("sp-top"); // 從牌桌裡按「邀旅客一起玩」時，牌桌（z 8800）會蓋住預設的小視窗（z 80）
  closeOnOutside(m);
  const sentTo = new Set();
  const C = NUM.casino.npcCas, cap = C.perHost || 1;
  const seatsNow = () => T && T.pid === pid && T.view ? T.view.seats : null; // 牌桌開著：照桌上的樣子算我帶了幾位、還有幾個空位
  let pid = pidGiven || null, who = null, said = null, busy = null, failed = "", off = [], brought = 0, askOff = null, askMate = false;
  const mineNow = () => { const v = seatsNow(); return v ? Math.max(brought, v.filter(x => x.npc && x.mine).length + (T.view.coming || []).filter(x => x.mine).length) : brought; };
  const roomNow = () => { const v = seatsNow(); return v ? Math.min(cap - mineNow(), C.tableMax - v.filter(x => x.npc).length, NUM.casino.seats - v.length) : cap - mineNow(); };
  const load = async () => {
    try {
      if (!pid) pid = await tablePid();
      let r = await NET.call("casinoTable", { act: "npcWho", pid });
      if (!r || !r.ok) { pid = null; pid = await tablePid(); r = await NET.call("casinoTable", { act: "npcWho", pid }); } // 記著的桌子已經收了：重新開一桌
      who = r && r.ok && Array.isArray(r.who) ? r.who : []; if (r && r.ok) { askOff = r.askOff; askMate = !!r.askMate; off = r.off || []; }
      if (!r || !r.ok) failed = (r && r.reason) || "現在問不到。";
    } catch (e) { who = []; failed = (e && e.message) || "現在問不到。"; }
    draw();
  };
  const setAsk = async off => { try { const r = await NET.call("casinoTable", { act: "npcAskOff", pid, off }); if (r && r.ok) { askOff = !!r.askOff; if (T && T.pid === pid) { T.askOff = askOff; if (r.view) onView(r.view); } } else note((r && r.reason) || "沒改成。", "bad"); } catch (e) { note((e && e.message) || "沒改成。", "bad"); } if (m.layer.isConnected) draw(); };
  const invite = async x => {
    if (busy) return;
    busy = x.id; draw();
    try {
      const r = await NET.call("casinoTable", { act: "npcInvite", pid, npc: x.id });
      if (r && r.ok && r.invite) {
        said = { name: r.invite.name || x.name, line: r.invite.line || "", ok: !!r.invite.accepted };
        travelerHeard(x.id, r.invite.line, "casino");
        // 答應了：視窗不關，可以接著邀（翊文 11-17：「讓邀請去賭場的旅客不只能帶一個人」，壹位館友最多 perHost 位）；後面的牌桌先開好
        if (r.invite.accepted) who = who.filter(w => w.id !== x.id); // 答應了＝去賭場了
        else await load(); // 拒絕：能不能馬上再邀照伺服器（留在名單上，或進灰色那幾列）
        if (r.invite.accepted) { snd("coin"); brought = Math.max(brought + 1, +r.invite.brought || 0); openTable(pid); if (T && T.pid === pid) refreshWho(T); m.layer.classList.add("sp-top"); }
        else { snd("error"); if (T && T.pid === pid) refreshWho(T); } // 被拒絕：牌桌上「N 位可邀」也跟著少
      } else { said = { name: x.name, line: (r && r.reason) || "邀不了。", ok: false, reason: true }; snd("error"); }
    } catch (e) { said = { name: x.name, line: (e && e.message) || "邀不了。", ok: false, reason: true }; snd("error"); }
    busy = null;
    if (m.layer.isConnected) draw();
  };
  const draw = () => {
    if (!m.layer.isConnected) return;
    m.card.querySelectorAll(".cas-ni").forEach(e => e.remove());
    m.card.append(
      ...friendInvites({ kind: "table", present: atTable(), sent: sentTo, label: "邀請同桌", redraw: draw, before: async () => { if (!pid) { try { pid = await tablePid(); } catch (e) { /* 伺服器會再開 */ } } } }),
      h("h4", { class: "cas-ni cas-ni-h" }, h("span", { "aria-hidden": "true" }, "♠"), " 館裡的旅客", h("i", { class: "cas-ni-cnt" + (roomNow() <= 0 ? " full" : "") }, ` 已帶 ${mineNow()}／${cap} 位`)),
      said ? h("div", { class: "cas-ni cas-ni-say" + (said.ok ? " ok" : "") }, h("b", null, said.reason ? "沒邀成" : said.name + (said.ok ? "答應了" : "拒絕了")), h("p", { class: "cas-bub npc" }, said.reason ? said.line : `${said.name}：${said.line}`)) : null,
      who === null ? h("p", { class: "cas-ni cas-ni-empty" }, "問問看誰在館裡……")
        : roomNow() <= 0 ? h("p", { class: "cas-ni cas-ni-empty" }, mineNow() >= cap ? `你已經帶了 ${mineNow()} 位旅客，最多 ${cap} 位。有人離開再邀。` : "這桌坐滿了。")
        : who.length ? h("ul", { class: "cas-ni cas-ni-list" }, who.map(x => h("li", null, casWho(x), btn(busy === x.id ? "邀請中……" : "邀他去賭場", () => invite(x), "small primary", { disabled: busy ? true : null }))))
        : h("p", { class: "cas-ni cas-ni-empty" }, failed || "現在沒有人邀得動：旅客在館裡的時間有限，身上錢不夠的也不會來。晚點再看看。"),
      casOffList(off), askLine(askOff, setAsk, askMate),
      h("div", { class: "cas-ni cas-ni-acts" }, mineNow() > 0 ? btn("去牌桌", () => { m.close(); openTable(pid); }, "primary") : null, btn("關起來", () => m.close(), "ghost")));
  };
  draw();
  load();
}
ADDONS.npcInvite = openNpcInvite;
