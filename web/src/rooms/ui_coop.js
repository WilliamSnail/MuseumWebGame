// ================================================================
//  合作地下收藏庫的畫面（多人版 M4，翊文 11-08、11-09）
//  規則在 shared/coop/core.js、shared/coop/flow.js；伺服器在 functions/coop/core.js。這個檔只畫「伺服器給我的樣子」，什麼都不算。
//  - 入口：地下收藏庫的畫面（ADDONS.cellarTop）、館友小卡（FRIEND_ACTIONS）。邀請卡用 ui_party.js 那一套（PARTY_HOOKS 接回來）。
//  - 木框（overlay）開著的時候：準備區（聽 parties/{pid}）→ 走一趟（聽 coopView/{pid}/{我}）。
//  - 走的時候畫面不存檔（UI.saveHold）：每一步都是伺服器寫存檔，收到 save_changed 重新讀（ui_login.js）。
//  - 重新整理、斷線回來：進館時 PANELS.coopResume 讀 partyOf/{我}，還在隊伍裡就接回去。
//  - 關掉框：準備區＝離開隊伍；走到一半＝不關（要按「離隊」）；走完＝離開隊伍。
// ================================================================
import { ART } from "../core/art.js";
import { FX } from "../fx/fx.js";
import { NET } from "../core/net_firebase.js";
import { CELLAR_REWARDS, NUM } from "../../../shared/core/config.js";
import { rangeWords, trialById, trialRooms, trialState } from "../../../shared/core/shop.js";
import { describePepe, fromKey, isFree, migrateSave, nowMs, todayStr } from "../../../shared/core/logic.js";
import { cellarFloor } from "../../../shared/core/logic_base.js";
import { cellarFloors, memberPower } from "../../../shared/core/systems.js";
import { COOP } from "../../../shared/coop/base.js";
import { coopTurnsLeft } from "../../../shared/coop/flow.js";
import { COOP_CALLS, COOP_CARRY_TEXT, COOP_CLUE_TEXT, COOP_EVIDENCE, COOP_EVIDENCE_LINES, COOP_GUARD_TEXT, COOP_LETTERS, COOP_OVER_TEXT, COOP_PRESSURE_TEXT, COOP_RESIDENTS, COOP_SAY, COOP_TRUTH_TEXT } from "../../../shared/coop/text.js";
import { PARTY, canStartParty, fixParty, partyMembers } from "../../../shared/social/party.js";
import { ADDONS, FRIEND_ACTIONS, P, PANELS, SAVE, setCellarSnd, ask, checkEnding, collectionItems, itemHTML, ptNode, rerender, sanShort, setSave, showEvents, titleOfId, titleTag, updateStatus, useProfile } from "../core/ui_core.js"; import { UI, sndFile, btn, h, icon, note, snd } from "../core/ui_dom.js";
import { overlay } from "../panels/ui_board.js";
import { eventBoostText } from "../../../shared/story/events.js";
import { eventTagNode, liveEvent } from "../panels/ui_events.js";
import { cellarOpen } from "../../../shared/cellar/items.js";
import { PARTY_HOOKS, sendInvite } from "../panels/ui_party.js";
import { claimMyLikes, traceBox, traceWisp } from "./ui_trace.js";
import { afterEnter } from "./ui_rooms_main.js";
import { stageAct, stageProp } from "./ui_rooms_play.js";
import { fightCard, fightFx, fightHold, fightOnRedraw, fightReplaySync, fightStage } from "./ui_fight.js";
import { chestCard, restCard, routeCard, routeStage } from "./ui_route.js";
import { npcBox, npcCards, npcCount, npcReset } from "./ui_coop_npc.js";

const canPlay = () => !!P && !isFree(P);
// @retired 舊的地下 到期 2027-01-31 地下重造（決定 0207）換掉的；NUM.ui.crate 改回 false 才走得到
const ROLL_HOLD = 1800; // 骰子自己擲（大家看同壹顆，不用等誰按），停多久自己關
const hashOf = s => [...String(s)].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);

// ---------- 一次只有一隊 ----------
let S = null; // { pid, m, party, view, gone, out, shown, anim, busy, offs, timers, clock, pending, resumed, myVote, tickAt }

async function call(act, data) {
  if (!S) return null;
  return NET.call("coopStep", { pid: S.pid, act, data: data || {} });
}
async function doAct(act, data) {
  const s = S;
  if (!s || s.busy === act) return;
  s.busy = act;
  try { await call(act, data); }
  catch (e) { if (!/^現在/.test(e.message || "")) { snd("error"); note(e.message || "沒辦法。", "bad"); } } // 「現在不是投票的時候」：時間剛好到，不用提示
  finally { if (S === s) { s.busy = null; draw(); } }
}
async function partyAct(act, extra) {
  const s = S;
  if (!s || s.busy === act) return;
  s.busy = act;
  try { await NET.call("partyAction", Object.assign({ pid: s.pid, act }, extra || {})); }
  catch (e) { snd("error"); note(e.message || "沒辦法。", "bad"); }
  finally { if (S === s) { s.busy = null; draw(); } }
}

// ---------- 開、關 ----------
export function openCoop(pid, o = {}) {
  if (S && S.pid === pid) { if (!(S.m && S.m.layer.isConnected)) mount(); return; }
  if (S) endSession(false);
  NET.flush().catch(() => {}); // 手上的先送上去，之後都是伺服器寫（docs/規劃/多人/多人實作.md 第二節第 3 條）
  UI.saveHold = true;
  document.body.classList.add("coop-on");
  S = { pid, m: null, party: null, view: null, gone: false, out: null, shown: -1, anim: false, busy: null, offs: [], timers: {}, clock: null, pending: [], resumed: !!o.resumed, myVote: null, tickAt: 0, bestSent: false, chat: [], chatSeen: 0 };
  mount();
  const s = S, meId = NET.me && NET.me.id;
  s.offs.push(NET.watch(`parties/${pid}`, v => {
    if (S !== s) return;
    if (v == null) { if (s.party) s.gone = true; s.party = null; } else s.party = fixParty(v);
    if (s.party && s.party.phase === "lobby") {
      if (s.view) { s.view = null; s.shown = -1; s.bestSent = false; } // 再走壹趟：回到準備區（走完可能多走過一層）
      if (!s.bestSent && canPlay()) { s.bestSent = true; call("setBest", { best: P.cellar.best || 0 }).catch(() => {}); }
    }
    watchOff();
    draw();
  }));
  s.offs.push(NET.watch(`coopView/${pid}/${meId}`, v => { if (S === s && v && v.j) onView(JSON.parse(v.j)); }));
  s.offs.push(NET.watch(`coopChat/${pid}`, v => { if (S === s) onChat(v); }));
  s.offs.push(NET.on("roster", () => { if (S === s) { watchOff(); drawSide(); refreshInvite(); } }));
  s.clock = setInterval(tickClock, 250);
  fightOnRedraw(() => { if (S === s && s.view) draw(); }); // 結算演出壹格壹格重畫
  if (o.resumed) call("resume").catch(() => {});
  draw();
  snd("flip");
}
function mount() {
  S.m = overlay("nb-party nb-coop", "地下收藏庫", "合作地下收藏庫", "stairs", onFrameClose);
}
function runningNow() {
  if (!S || !S.party || S.party.phase !== "running" || S.gone || S.out) return false;
  return !(S.view && meOf(S.view).out); // 幽靈回到地面了：可以走了
}
function onFrameClose() {
  if (!S) return;
  if (runningNow()) { // 走到一半不會不小心離隊：框馬上回來，要離隊請按「離隊」
    mount();
    draw();
    note("走到壹半：要離開請按「離隊」。");
    return;
  }
  endSession(true);
}
// 收掉這一隊。leave：要不要告訴伺服器離開隊伍
async function endSession(leave) {
  const s = S;
  if (!s) return;
  S = null; npcReset(); if (leave && !s.gone) LEFT.set(s.pid, Date.now()); // 剛離開的隊伍：伺服器清 partyOf 要幾秒，這段時間大廳的「邀旅客壹起下地下」不要接回它
  s.offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } });
  clearInterval(s.clock);
  Object.values(s.timers).forEach(x => clearTimeout(x.t));
  document.body.classList.remove("coop-on");
  setCellarSnd(null); // 離開合作：地下的聲音收掉（11-15）
  if (s.m && s.m.layer.isConnected) s.m.close();
  if (leave && !s.gone) { try { await NET.call("partyAction", { pid: s.pid, act: "leave" }); } catch (e) { /* 隊伍已經不在了 */ } }
  // 伺服器剛寫過我的存檔：讀最新的，才放開存檔
  try { await reloadSave(); } catch (e) { /* 下次存的時候會碰到衝突，再讀一次 */ }
  UI.saveHold = false;
  if (!P) return;
  await showEvents(s.pending); // 這一趟拿到的解鎖、鑰匙、禁書……（最後會看要不要走結局）
  if (s.resumed) await afterEnter(); else await checkEnding();
}
async function reloadSave() {
  if (!UI.net) return;
  NET.dropPending();
  const r = await NET.loadSave();
  const mode = SAVE.current, playing = !!P;
  setSave(migrateSave(r.data));
  if (playing && mode && SAVE.profiles[mode]) useProfile(mode);
  updateStatus();
  if (P && UI.screen !== "title") rerender();
}

// ---------- 伺服器給了新的樣子 ----------
function npcLeft(s, v) { // 旅客撐不住先上去了（run.log 的 npcLeave）：只說新的那幾筆
  const gone = (v.log || []).filter(e => e && e.npcLeave), seen = s.npcSeen == null ? gone.length : s.npcSeen;
  gone.slice(seen).forEach(e => note(`${e.name} 有點撐不住，先上去了。`));
  s.npcSeen = gone.length;
}
function onView(v) {
  const s = S;
  npcLeft(s, v);
  if (!s.view) { s.view = v; s.shown = v.step; draw(); return; } // 剛接回來：不重演
  const newStep = v.step > s.shown;
  s.view = v;
  if (v.deadline !== s.lastDeadline) { s.lastDeadline = v.deadline; s.myVote = null; s.myRoute = null; s.routeSel = null; s.tickAt = 0; }
  if (!newStep) { if (!s.anim) draw(); return; }
  s.shown = v.step;
  s.pending.push(...(v.fresh || []).filter(e => ["badge", "unlock", "chapter", "exhibit", "row", "theme", "recipe", "key", "book"].includes(e.type)));
  if (v.phase === "result") playResult(v);
  else if (!s.anim) {
    if (v.phase === "floorDone" || v.phase === "guess") snd("fanfare");
    else if (v.phase === "vote") snd("steps");
    else if (v.phase === "fight") snd("drum");
    else if (v.phase === "carry") snd("whoosh");
    else if (v.phase === "carried" && v.carry && v.carry.result) { if (v.carry.result.woke) snd("hurt"); else if (v.carry.result.kind === "ok") snd("coin"); }
    tellEvents(v.fresh || []);
    draw();
  }
}
// 擲骰的演出：大家看到同一顆（理智檢定各擲各的）
async function playResult(v) {
  const s = S;
  if (!s || s.anim) { draw(); return; }
  if (v.role === "guard") { tellEvents(v.fresh || []); draw(); return; } // 留守的人看不到骰子：只看結果
  s.anim = true;
  try {
    const l = v.last, c = l.check, me = v.me, nameOf = id => (v.members.find(m => m.id === id) || {}).name || "隊友";
    const stage = s.m.surface.querySelector(".cellar-stage");
    if (stage && c) { stageProp(stage, { type: c.type, skill: c.skill }, ""); await stageAct(stage, { type: c.type, skill: c.skill }); }
    if (c && c.type === "power") {
      snd("drum");
      await FX.rollOverlay({ title: "強度檢定", sub: `全隊強度 ${c.power}，再加擲出的 1～10，要 ≥ ${c.target}（大家看到同壹顆骰子）`, spec: "1D10", result: c.roll, auto: true, hold: ROLL_HOLD,
        outcome: { text: `${c.power} ＋ ${c.roll.total} ＝ ${c.total}　${c.success ? "過了" : "不夠"}${c.rerolled ? "（皇冠號令重擲過）" : ""}`, tone: c.success ? "good" : "bad" } });
    } else if (c && c.type === "skill") {
      await FX.rollOverlay({ title: `${nameOf(c.by)} 擲${c.skill}`, sub: `擲出 ≤ ${c.target} 就成功（大家看到同壹顆骰子）${c.rerolled ? "（皇冠號令重擲過）" : ""}`, spec: "d100", result: c.roll, auto: true, hold: ROLL_HOLD,
        outcome: { text: c.success ? "成功" : "失敗", tone: c.success ? "good" : "bad" } });
    } else if (c && c.type === "san" && c.san && c.san[me]) {
      const r = c.san[me];
      await FX.rollOverlay({ title: "你的理智檢定", sub: "每個人各擲各的，各扣各的", spec: "d100", result: r.roll, auto: true, hold: ROLL_HOLD,
        outcome: { text: r.success ? `成功：扣 ${r.loss}` : `失敗：扣 ${r.loss}`, tone: r.success ? "good" : "bad" } });
    }
    tellEvents(v.fresh || []);
    if (ADDONS.cellarFind && l.choice !== "retreat") ADDONS.cellarFind(l.room); // 撿籌碼（決定 0047）：跟單人同一個接口，不等伺服器；撤退不算
  } finally { if (S === s) { s.anim = false; draw(); } }
}
// 只有自己的事：發作、怪癖、看懂了、幽靈……
function tellEvents(list) {
  list.forEach(e => {
    if (e.type === "sanLoss") { if (e.loss) snd("hurt"); }
    else if (e.type === "ghost") { snd("eerie"); note("你的理智歸零了。你看著自己的手，手是透明的。", "bad", 9000); }
    else if (e.type === "understand" && e.success && e.line) note(`你看懂了：${e.line.text}`, "bad", 9000);
    else if (e.type === "bout") note("你瘋狂發作了。", "bad");
    else if (e.type === "quirk") note("你多了壹個怪癖。", "bad");
    else if (e.type === "injured") note(`你的「${describePepe(fromKey(e.key)).title}」受傷了（${e.days} 天後會好）。`, "bad");
    else if (e.type === "blocked") { snd("block"); note(e.what === "squat" ? "斯拉夫蹲穩住了，沒有佩佩受傷。" : "棒球帽擋下來了。", "good"); }
    else if (e.type === "insp" && e.gain) snd("coin");
    else if (e.type === "surface") note("你回到地面了。", "bad");
    else if (e.type === "truth" && e.isNew) note("這件事記進《看懂的事》了。", "good");
  });
}

// ---------- 倒數；時間到了請伺服器看一下（伺服器自己再看一次時間） ----------
function secLeft(v) { return v && v.deadline ? Math.max(0, Math.ceil((v.deadline - nowMs()) / 1000)) : null; }
function tickClock() {
  const s = S;
  if (!s || !s.view || s.view.ended) return;
  const v = s.view, left = secLeft(v);
  if (s.m && s.m.layer.isConnected) s.m.surface.querySelectorAll(".cx-clock").forEach(el => { el.textContent = left == null ? "" : `還有 ${left} 秒`; el.classList.toggle("soon", left != null && left <= 5); });
  // 打怪的計時圈（ui_fight.js）：--p ＝還剩幾成，最後 5 秒變紅跳動
  if (s.m && s.m.layer.isConnected) s.m.surface.querySelectorAll(".fg-timer").forEach(el => {
    const ms = v.deadline ? Math.max(0, v.deadline - nowMs()) : 0;
    el.style.setProperty("--p", String(Math.min(1, ms / COOP.fightMs)));
    el.classList.toggle("soon", left != null && left <= 5);
    const b = el.querySelector(".fg-sec"); if (b) b.textContent = left == null ? "" : String(Math.min(left, Math.ceil(COOP.fightMs / 1000)));
  });
  if (!v.deadline || s.anim) return;
  // 大家不要同時叫：照隊員順序差一點點；叫過了 4 秒還沒動再叫一次
  const i = Math.max(0, v.members.findIndex(m => m.id === v.me));
  if (nowMs() >= v.deadline + 300 + i * 500 && nowMs() - s.tickAt > 4000) {
    s.tickAt = nowMs();
    call("tick").catch(() => {});
  }
}

// ---------- 隊友斷線 ----------
function offline(id) {
  if (String(id).startsWith("npc:")) return false; // 旅客沒有帳號，不看在不在線
  if (!NET.roster.length) return false;
  const r = NET.roster.find(x => x.id === id);
  return !r || r.status === "offline";
}
function watchOff() {
  const s = S;
  if (!s) return;
  const meId = NET.me && NET.me.id, phase = s.party ? s.party.phase : null;
  const ids = !s.party || s.gone || phase === "done" ? [] : partyMembers(s.party).map(x => x.id).filter(id => id !== meId);
  for (const id of Object.keys(s.timers)) if (!ids.includes(id) || !offline(id)) { clearTimeout(s.timers[id].t); delete s.timers[id]; }
  const wait2 = phase === "running" ? COOP.offlineMs + 2000 : PARTY.offlineWaitMs;
  for (const id of ids) if (offline(id) && !s.timers[id]) s.timers[id] = { t: setTimeout(() => askPrune(id), wait2), tries: 0 };
}
async function askPrune(id) {
  const s = S, x = s && s.timers[id];
  if (!x) return;
  x.tries++;
  let r = null;
  const running = s.party && s.party.phase === "running";
  try { r = running ? await call("prune", { uid: id }) : await NET.call("partyAction", { pid: s.pid, act: "prune", uid: id }); } catch (e) { /* 隊伍不在了 */ }
  if (S === s && s.timers[id] === x && !(r && r.pruned) && x.tries < 3 && offline(id)) x.t = setTimeout(() => askPrune(id), PARTY.offlineWaitMs);
}

// ---------- 畫 ----------
function draw() {
  const s = S;
  if (!s || !s.m || !s.m.layer.isConnected || s.anim) return; // 擲骰演出的時候不換畫面（演完會再畫）
  if (s.out) { drawOut(); return; }
  if (!s.party) {
    s.m.setTop(null);
    s.m.surface.replaceChildren(h("div", { class: "cx-msg" }, h("p", { class: "nb-empty" }, s.gone ? "隊伍解散了。" : "正在連線……"), s.gone ? btn("回去", () => s.m.close(), "primary") : null));
    return;
  }
  const phase = s.party.phase;
  if ((phase === "running" || phase === "done") && s.view) { setCellarSnd(coopSnd(s.view)); drawRun(s.view); return; }
  setCellarSnd(null);
  if (phase === "running" || phase === "done") {
    s.m.setTop(null);
    s.m.surface.replaceChildren(h("p", { class: "nb-empty" }, "往下走……"));
    return;
  }
  drawLobby();
}
function drawOut() {
  const s = S;
  s.m.setTop(null);
  s.m.surface.replaceChildren(h("div", { class: "cx-msg" }, h("p", { class: "nb-empty" }, s.out === "afk" ? "你太久沒有動，隊伍先走了。這壹趟拿到的都留著。" : "你斷線太久，隊伍先走了。這壹趟拿到的都留著。"), btn("回去", () => s.m.close(), "primary")));
}

// ---------- 準備區 ----------
function drawLobby() {
  const s = S, party = s.party, meId = NET.me && NET.me.id, ms = partyMembers(party), mine = party.members[meId];
  const isLeader = party.leader === meId;
  const can = canStartParty(party, meId);
  const total = ms.reduce((n, m) => n + m.pick.length, 0);
  const helper = Math.max(0, COOP.teamMin - total);
  const pet = (key, big) => h("div", { class: "pt-pet" + (big ? "" : " cx-mini"), title: describePepe(fromKey(key)).full, html: itemHTML({ kind: "pepe", key, pick: fromKey(key) }) });
  const card = m => {
    const off = m.id !== meId && offline(m.id);
    return h("div", { class: "pt-member cx-member" + (m.ready ? " ready" : "") + (m.id === meId ? " me" : "") + (off ? " off" : "") },
      h("b", { class: "pt-nick" }, m.nick, m.id === party.leader ? h("small", null, "隊長") : null), titleTag(titleOfId(m.id)),
      m.guard ? h("div", { class: "cx-guard-mark", html: ART.icon("eye") }) : h("div", { class: "cx-pets" }, m.pick.length ? m.pick.map(k => pet(k)) : h("div", { class: "pt-pet empty cx-mini" }, "還沒選")),
      h("span", { class: "pt-name" }, m.guard ? "留在監視器前" : typeof m.best === "number" ? (m.best ? `走過 B${m.best}` : "還沒下去過") : "　"),
      h("span", { class: "pt-state" }, off ? "不在線……" : m.ready ? "準備好了" : m.guard ? "還沒準備好" : "還在選"));
  };
  const empties = Array.from({ length: Math.max(0, PARTY.maxMembers.cellar - ms.length - npcCount(party)) }, () => h("div", { class: "pt-member wait cx-member" }, h("b", null, "空位")));
  const members = h("div", { class: "pt-members cx-members" }, ms.map(card), npcCards(party), empties);

  // 層數：隊長選；看每個人自己的進度（決定：每個人都要走過上一層）
  const known = ms.filter(m => !m.guard).map(m => (typeof m.best === "number" ? m.best : null)).filter(x => x != null); // 留守的人不下去：不看他走到哪
  const reach = known.length ? Math.min(...known) + 1 : 1;
  const floors = h("div", { class: "cx-floors", role: "group", "aria-label": "下到第幾層" }, cellarFloors().map(n => {
    const f = cellarFloor(n), on = party.floor === n && !party.trial, open = n <= reach;
    return h("button", { type: "button", class: "cx-floor" + (on ? " on" : "") + (open ? "" : " locked"), disabled: !isLeader || !open, "aria-pressed": String(on), title: open ? f.name : `隊上有人還沒走過 B${n - 1}`, onClick: () => doAct("setFloor", { floor: n }) },
      h("b", null, `B${n}`), h("span", null, open ? f.name : "還不能去"));
  }));
  // 試煉房間（決定 0041）：沿用同一個隊伍、投票、骰子；過關後技能成長每個人各算各的
  const trialPick = party.trial ? trialById(party.trial) : null, myTrial = trialPick && canPlay() ? trialState(P, trialPick.id) : null;
  const trials = h("div", { class: "cx-floors", role: "group", "aria-label": "試煉房間" }, trialRooms().map(r => {
    const on = party.trial === r.id, open = r.floor <= reach;
    return h("button", { type: "button", class: "cx-floor cx-trial" + (on ? " on" : "") + (open ? "" : " locked"), disabled: !isLeader || !open, "aria-pressed": String(on), title: open ? `${r.skill}試煉` : `隊上有人還沒走過 B${r.floor - 1}`, onClick: () => doAct("setTrial", { id: on ? null : r.id }) },
      h("b", null, `B${r.floor}`), h("span", null, open ? r.title : "還不能去"));
  }));
  const trialBoostNow = liveEvent("trialBoost");
  const trialNote = trialPick ? h("p", { class: "pt-hint cx-trial-note" }, `試煉「${trialPick.title}」（${trialPick.skill}）：大家壹起投票、看同壹顆骰子，過了每個人各自算技能成長（${trialPick.skill} +${rangeWords(NUM.shop.trialSkill)}，壹間壹週拿 ${NUM.shop.trialPerWeek} 次）。這週拿過了、技能滿了、還沒走過 B${trialPick.floor} 的人可以陪打，但不拿成長；不算每天 ${COOP.dailyRewarded} 趟，也沒有靈感。`,
    myTrial ? h("b", null, myTrial.state === "open" ? "　你現在拿得到成長。" : `　你現在不拿成長（${myTrial.reason}）。`) : null,
    trialBoostNow ? h("span", null, "　", eventTagNode(trialBoostNow), ` ${eventBoostText(trialBoostNow)}`) : null) : null;
  const fail = party.fail && party.fail.reason ? h("p", { class: "pt-hint pt-warn" }, `開始不了：${party.fail.reason}`) : null;
  const today = todayStr(), boost = liveEvent("coopBoost"), left = canPlay() ? coopTurnsLeft(P, today, boost) : 0; // boost：限時活動（決定 0041）；真正算不算由伺服器按出發那一刻的時間決定
  const foot = h("div", { class: "pt-foot" }, fail,
    boost && !trialPick ? h("p", { class: "pt-hint ev-note" }, eventTagNode(boost), ` ${boost.title}：${eventBoostText(boost)}。按出發那一刻還在活動內才算，走到活動結束後也照算。`) : null,
    h("p", { class: "pt-hint cx-grow" }, trialPick ? "試煉只有壹間房，走完就回地面。" : left ? `今天還有 ${left} 趟有獎勵（壹天前 ${COOP.dailyRewarded} 趟${boost ? "，限時活動中多 1 趟" : ""}）；之後只有好玩，第壹次過關的獎勵照舊。` : "今天的獎勵拿完了，這趟只有好玩；第壹次過關的獎勵照舊。"),
    isLeader ? [can.ok ? null : h("p", { class: "pt-hint" }, can.waitFor === meId ? "等你準備好" : can.reason), btn([icon("stairs"), trialPick ? ` 進試煉：${trialPick.title}` : ` 下到 B${party.floor || 1}`], async () => { await NET.flush().catch(() => {}); doAct("start"); }, "primary", { disabled: !can.ok || s.busy === "start" })]
      : h("p", { class: "pt-hint" }, "等隊長按出發。"));
  s.m.setTop(btn("離開隊伍", () => s.m.close(), "small"));
  const keep = s.m.surface.querySelector(".pt-pick");
  const top = keep ? keep.scrollTop : 0;
  s.m.surface.replaceChildren(h("div", { class: "pt-wrap" },
    h("p", { class: "nb-hint pt-intro" }, `壹隊 1–${COOP.maxPlayers} 個人，每人帶 ${COOP.eachMin}–${COOP.eachMax} 隻（隊伍最多 ${COOP.teamMax} 隻）；不到 ${COOP.teamMin} 隻由${COOP.helperName}補。大家壹起投票，看同壹顆骰子，理智各扣各的。全隊的理智越低，下面越危險。`),
    members,
    npcBox(party, s.pid, { redraw: draw, seatsUsed: ms.length + npcCount(party), blocked: party.trial ? "試煉房間不能帶旅客。" : ms.some(m => m.guard) ? "有人留守的隊不能帶旅客。" : null }),
    h("div", { class: "cx-row" }, h("span", { class: "cx-label" }, "下到"), floors),
    h("div", { class: "cx-row" }, h("span", { class: "cx-label" }, "或試煉"), trials),
    trialNote,
    total ? h("p", { class: "pt-hint" }, helper ? `隊伍 ${total} 隻，${COOP.helperName}補 ${helper} 隻。` : `隊伍 ${total} 隻。`, total > COOP.teamMax ? h("b", { class: "pt-warn" }, `　太多了，最多 ${COOP.teamMax} 隻。`) : null) : null,
    mine ? picker(mine, ms) : null,
    inviteBox(ms),
    foot));
  const pick = s.m.surface.querySelector(".pt-pick");
  if (pick && top) pick.scrollTop = top;
}
// 挑佩佩：強度高的先；受傷的不能帶。按一下放進去、再按一下拿下來
function picker(mine, ms) {
  const s = S;
  if (!canPlay()) return h("p", { class: "pt-hint" }, "要用挑戰模式的參觀者才能下去。");
  const chosen = mine.pick;
  const guardBtn = ms.length > 1 ? btn(mine.guard ? "我要下去" : "我留守（看監視器）", () => doAct("setGuard", { on: !mine.guard }), "small", { title: "留在館長室的監視器前：看得到地圖和每間房的危險度，看不到房間裡的細節。不用帶佩佩。" }) : null;
  const readyBtn = mine.ready
    ? btn("取消準備", () => partyAct("ready", { ready: false }), "small")
    : btn("準備好了", async () => { await NET.flush().catch(() => {}); partyAct("ready", { ready: true }); }, "primary small", { disabled: !chosen.length && !mine.guard });
  if (mine.guard) return h("div", { class: "pt-mine" }, h("p", { class: "pt-cost" }, "你留在館長室的監視器前：看得到地圖和每間房的危險度，看不到房間裡的細節。要靠講的。"), h("div", { class: "pt-mine-btns" }, guardBtn, readyBtn));
  // 「再走壹趟」會把上壹趟挑的原樣帶過來：裡面有這壹趟受傷的，自動拿下來（受傷的按鈕是灰的，自己取消不了，會卡住開不了）
  const hurtPicked = chosen.filter(k => P.injured[k]);
  if (hurtPicked.length && s && s.dropHurt !== chosen.join()) {
    s.dropHurt = chosen.join();
    partyAct("pick", { keys: chosen.filter(k => !P.injured[k]) });
    if (mine.ready) partyAct("ready", { ready: false });
    note(`上壹趟受傷的佩佩先拿下來了（${hurtPicked.length} 隻），換壹隻再準備。`);
  }
  const items = collectionItems("pepe").slice().sort((a, b) => (!!P.injured[a.key] - !!P.injured[b.key]) || (memberPower(b, null) - memberPower(a, null))).slice(0, 60);
  const toggle = it => {
    if (P.injured[it.key]) { note("牠受傷了，先休息。", "bad"); return; }
    let next = chosen.includes(it.key) ? chosen.filter(k => k !== it.key) : chosen.concat(it.key);
    if (next.length > COOP.eachMax) next = next.slice(next.length - COOP.eachMax);
    partyAct("pick", { keys: next });
  };
  const list = items.length ? h("div", { class: "pt-pick" }, items.map(it => {
    const hurt = !!P.injured[it.key], on = chosen.includes(it.key);
    return h("button", { type: "button", class: "pt-opt" + (on ? " on" : "") + (hurt ? " cx-hurt" : ""), title: describePepe(it.pick).full, "aria-pressed": String(on), disabled: hurt, onClick: () => toggle(it) },
      h("span", { class: "pt-opt-art", html: itemHTML(it) }), h("span", { class: "pt-opt-t" }, describePepe(it.pick).title), h("span", { class: "cx-pw" }, hurt ? "受傷" : `強度 ${memberPower(it, null)}`));
  })) : h("p", { class: "pt-hint" }, "收藏裡還沒有佩佩：先去手作坊做壹隻。");
  return h("div", { class: "pt-mine" }, h("p", { class: "pt-cost" }, `挑 ${COOP.eachMin}–${COOP.eachMax} 隻（已經挑了 ${chosen.length} 隻）。你的理智 ${P.sanity}。`), list, h("div", { class: "pt-mine-btns" }, guardBtn, readyBtn));
}
// 館友上線或下線時，只換準備區的邀請那一列（整頁重畫會丟掉挑佩佩的捲動位置）
function refreshInvite() {
  const s = S;
  if (!s || !s.m || !s.m.layer.isConnected || s.anim || s.out || !s.party || s.view || s.party.phase !== "lobby") return;
  const old = s.m.surface.querySelector(".cx-invite");
  const nu = inviteBox(partyMembers(s.party));
  if (old && nu) old.replaceWith(nu);
  else if (old) old.remove();
  else if (nu) draw(); // 原本滿員沒有這一列，現在有空位：整頁重畫
}
// 邀請在線的館友（也可以從館友的小卡邀請）
function inviteBox(ms) {
  if (ms.length >= PARTY.maxMembers.cellar) return null;
  const inTeam = new Set(ms.map(m => m.id));
  const on = NET.roster.filter(p => !p.me && p.status !== "offline" && !inTeam.has(p.id));
  return h("div", { class: "cx-invite" }, h("span", { class: "cx-label" }, "邀請"),
    on.length ? on.map(p => btn(p.nick, () => sendInvite(p, "cellar"), "small")) : h("span", { class: "pt-hint" }, "現在沒有別的館友在線。壹個人也能下去。"));
}

// ---------- 走一趟 ----------
function meOf(v) { return v.members.find(m => m.id === v.me) || {}; }
// 這一趟走的那一層：合作試煉（決定 0041）是只有一間房的小層
// 地下的聲音（11-15）：合作這壹趟現在在第幾層、在做什麼。route、floorDone、guess、走完＝看地圖；vote、chest、carry＝探索；fight 分遭遇和守門
const COOP_SND = { route: "map", floorDone: "map", guess: "map", over: "map", vote: "explore", chest: "explore", carry: "explore", rest: "rest" };
function coopSnd(v) {
  if (!v || !v.floor || v.ended || v.phase === "over") return { floor: v && v.floor || null, mode: "map" };
  const mode = v.phase === "fight" ? (v.fightKind === "gate" ? (v.fight && v.fight.phase === 2 ? "gate2" : "gate") : "fight") : COOP_SND[v.phase] || "map";
  return { floor: v.floor, mode, rank: mode === "fight" ? v.fightRank || 1 : 0, trial: !!v.trial }; // trial：合作試煉（打鬥換戰鼓） // rank：遭遇的怪物等級（3＝強怪，換 Dark Gladiator，11-16）
}
function floorOf(v) { const t = v.trial && trialById(v.trial.id); return t ? { floor: t.floor, name: t.title, rooms: [t] } : cellarFloor(v.floor); }
function roomOf(v) { const f = floorOf(v); return f ? f.rooms[v.idx] : null; }
// 合作試煉：每個人這間算不算拿成長（開始時查的；過關那一刻會再查一次）
const trialWhy = x => (x && x.state === "open" ? "拿得到成長" : x && x.reason ? `陪打，不拿成長（${x.reason}）` : "陪打");
function oddLine(v) {
  const lv = v.pressure ? v.pressure.lv : 0, t = COOP_PRESSURE_TEXT[lv];
  if (!lv || !t) return null;
  return t.odd[hashOf(`${v.id}:${v.floor}:${v.idx}`) % t.odd.length];
}
function drawRun(v) {
  const s = S, me = meOf(v), f = floorOf(v), lv = v.pressure ? v.pressure.lv : 0;
  fightReplaySync(v); // 打怪物：新的壹回合結算出來，開始演（docs/規劃/舊的/打怪演出規劃.md）
  const hold = fightHold(v); // 打完最後壹回合還在演：先畫打怪的舞台，演完才換到下壹步
  const top = [h("span", { class: "cx-clock" }), v.ended ? null : btn("離隊", leaveRun, "small")];
  s.m.setTop(top);
  const guard = v.role === "guard";
  const head = h("div", { class: "cx-head" },
    h("h3", null, guard ? `B${v.floor}　監視器` : v.trial ? `B${v.floor}　試煉：${f ? f.name : ""}（${v.trial.skill}）` : `B${v.floor}　${f ? f.name : ""}`),
    // 下去的人看不到地圖：這隊有人留守的話，連走到第幾間的小點也不給（要靠講）
    f && !v.cmap && !(v.hasGuard && !guard) ? h("div", { class: "room-dots" }, f.rooms.map((r, i) => h("i", { class: i < v.idx ? "done" : i === v.idx && v.phase !== "floorDone" ? "now" : v.phase === "floorDone" ? "done" : "" }))) : null,
    v.trial ? h("p", { class: "ev-note" }, "每個人各自擲、各自算成長：", v.members.filter(m => !m.guard && m.out !== "left").map(m => h("span", { class: "cx-tw" }, `${m.name}${m.id === v.me ? "（你）" : ""}：${trialWhy(v.trial.elig && v.trial.elig[m.id])}　`))) : null,
    v.event ? h("p", { class: "ev-note" }, eventTagNode(v.event), ` ${v.event.title}：${eventBoostText(v.event)}`) : null, // 這一趟是在限時活動中開始的，照活動算到走完（決定 0041）
    lv && !v.ended ? h("p", { class: "cx-press lv" + lv }, COOP_PRESSURE_TEXT[lv].hint, h("small", null, `（平均理智 ${v.pressure.avg}）`)) : null,
    v.pressure && v.pressure.woke ? h("p", { class: "cx-press lv2" }, COOP_CARRY_TEXT.woke) : null,
    v.hasGuard && !guard ? h("p", { class: "cx-press" }, COOP_GUARD_TEXT.below) : null);
  // 地圖選路（地下室改版，ui_route.js）：選路的時候上面是地圖
  const st = hold ? fightStage(hold, null) : v.phase === "route" && v.cmap ? routeStage(v, S.routeSel, id => { S.routeSel = id; draw(); }) : v.phase === "fight" && v.fight ? fightStage(v, S.pickKey === `${v.fight.foe}:${v.fight.phase}:${v.fight.round}` ? S.myPick : null) : guard ? monitor(v) : stage(v);
  const main = h("div", { class: "cx-main" }, head, st, hold ? fightCard(hold, meOf(hold), { mine: null, setMine: () => {}, act: () => {} }) : phaseCard(v, me));
  // 幽影：走進新的一間，偶爾有館友的佩佩半透明走過去
  const wispKey = `${v.floor}:${v.idx}`;
  if (!guard && v.phase === "vote" && s.wispKey !== wispKey) { s.wispKey = wispKey; setTimeout(() => { if (S === s) traceWisp(s.m.surface.querySelector(".cellar-stage"), v.floor); }, 1500); }
  // 同壹步重畫（有人投票、說話）：捲軸留在原地；換了階段：捲到看得到卡片
  const old = s.m.surface.querySelector(".cx-main"), oldScroll = old ? [old.scrollTop, s.m.surface.querySelector(".cx-run").scrollTop] : null, same = s.drawnKey === `${v.step}:${v.phase}`;
  s.drawnKey = `${v.step}:${v.phase}`;
  // 右邊的對話不跟著重畫：打字打到一半不會被洗掉，中文輸入法也不會被打斷（只換左邊和隊員）
  let runEl = s.m.surface.querySelector(".cx-run");
  if (runEl) old.replaceWith(main);
  else {
    // 手機橫拿的打怪畫面：舞台在左、指令面板在右（介面重塑 prompt 的 U-7，prompt 頁在 docs/素材/），隊員和聊天那欄收起來，點右上角的按鈕蓋上來（fight.css 最後壹段）
    const sideBtn = h("button", { type: "button", class: "cx-side-toggle", "aria-expanded": "false", onClick: () => { const on = runEl.classList.toggle("side-open"); sideBtn.setAttribute("aria-expanded", String(on)); } }, "隊員和聊天");
    runEl = h("div", { class: "cx-run" }, main, h("aside", { class: "cx-side" }, h("div", { class: "cx-side-top" }), chatPanel()), sideBtn);
    s.m.surface.replaceChildren(runEl);
  }
  runEl.className = "cx-run pr" + lv + (v.role ? " role-" + v.role : "") + (runEl.classList.contains("side-open") ? " side-open" : "");
  runEl.querySelector(".cx-side-top").replaceChildren(sideBox(v), evidenceBox(v));
  refreshChat(v);
  if (same && oldScroll) { main.scrollTop = oldScroll[0]; runEl.scrollTop = oldScroll[1]; }
  else {
    const card = main.querySelector(".cx-card");
    if (card && v.phase !== "vote" && main.scrollHeight > main.clientHeight) main.scrollTop = Math.max(0, card.offsetTop - main.offsetTop - 8);
    else main.scrollTop = 0;
    runEl.scrollTop = 0;
  }
  tickClock();
}
function drawSide() {
  const s = S;
  if (!s || !s.view || s.anim || !s.m) return;
  const top = s.m.surface.querySelector(".cx-side-top");
  if (top) top.replaceChildren(sideBox(s.view), evidenceBox(s.view));
  refreshChat(s.view);
}
async function leaveRun() {
  const yes = await ask("真的要離隊？你拿到的都留著，你的佩佩會先回去。", "離隊", "留下來");
  if (yes && S) { S.gone = true; const s = S; await NET.call("partyAction", { pid: s.pid, act: "leave" }).catch(() => {}); endSession(false); }
}
// 舞台：最多 6 隻，頭上寫是誰的
function stage(v) {
  const room = roomOf(v), st = h("div", { class: "cellar-stage cx-stage" + (v.team.length > 6 ? " cx-dense" : "") }); // 7～8 隻：名牌縮小、單雙數上下錯開
  st.append(h("div", { class: "cellar-scene", html: ART.cellarScene ? ART.cellarScene(v.floor) : "" }));
  st.append(h("div", { class: "cs-prop" }, h("div", { class: "cs-p-art" }), h("span", { class: "cs-p-label" })));
  const nameOf = id => (v.members.find(m => m.id === id) || {}).name || "";
  st.append(h("div", { class: "cs-team" }, v.team.map((it, i) => h("div", { class: "cs-frog" + (it.helper ? " cx-helper" : "") + (it.owner === v.me ? " cx-mine" : ""), style: { "--i": i, "--n": v.team.length, "--row": 0 }, dataset: { key: it.key } },
    h("span", { class: "cs-tag" }, it.helper ? COOP.helperName : nameOf(it.owner), room ? `・${memberPower(it, room)}` : ""),
    h("div", { class: "cs-art", html: itemHTML({ kind: "pepe", key: it.key, pick: it.pick, perfect: it.perfect }) }),
    h("div", { class: "cs-pops" })))), h("div", { class: "cs-float" }));
  const odd = v.ended ? null : oddLine(v);
  if (odd) st.append(h("p", { class: "cx-odd" }, odd));
  return st;
}
function phaseCard(v, me) {
  // 寶箱點：剛走進來那壹次響開箱聲（11-15 翊文，Pixabay「Chest Opening」）；同壹格重畫不再響
  if (v.phase === "chest" && S.phaseWas !== "chest") sndFile("chest-open", 0.45);
  S.phaseWas = v.phase;
  if (me.out === "ghost" && !v.ended) return h("div", { class: "note-card room-card cx-card" }, h("i", { class: "pin" }), h("h2", { class: "room-title" }, "你回到地面了"), h("p", { class: "cx-text" }, "大家往下走了。你的參觀者留在這壹層的樓梯口，接下來要換下壹位。"), h("div", { class: "cx-card-foot" }, btn("回去", () => S.m.close(), "primary")));
  if (v.phase === "over" || v.ended) return overCard(v, me);
  if (v.phase === "carry") return carryCard(v, me);
  if (v.phase === "carried") return carriedCard(v, me);
  if (v.phase === "guess") return guessCard(v, me);
  if (v.phase === "floorDone") return floorCard(v, me);
  if (v.phase === "route") return routeCard(v, me, { sel: S.routeSel, mine: S.myRoute, go: node => { S.myRoute = node; if (node !== "retreat") S.routeSel = node; draw(); doAct("route", { node }); snd("click"); } });
  if (v.phase === "rest") return restCard(v, me, { mine: S.myRoute, pick: p => { S.myRoute = p; draw(); doAct("rest", { pick: p }); snd("click"); } });
  if (v.phase === "chest") return chestCard(v, me, { ack: () => doAct("ack") });
  // 打怪物（地下室改版）：我這回合選的先記在畫面上（S.myPick），伺服器回來之前按鈕就亮著；換回合就清掉
  if (v.phase === "fight" && v.fight) {
    const key = `${v.fight.foe}:${v.fight.phase}:${v.fight.round}`;
    if (S.pickKey !== key) { S.pickKey = key; S.myPick = null; }
    return fightCard(v, me, { mine: S.myPick, setMine: p => { S.myPick = p; draw(); }, act: data => doAct("fight", data) });
  }
  if (v.role === "guard") return guardCard(v, me);
  if (v.phase === "vote") return voteCard(v, me);
  if (v.phase === "result") return resultCard(v, me);
  return overCard(v, me);
}
// 館友留下的痕跡（機制 7）：同一間重畫時不要重讀（留言牌的表單也不要被洗掉），留同一塊
function roomTraces(id, canSign) {
  const s = S, key = id + (canSign ? ":done" : "");
  if (s.traceKey !== key || !s.traceEl) {
    s.traceKey = key; s.traceEl = traceBox(id, { canSign });
    // 遇到館友在地下工作的參觀者（決定 0064 第三部分，ui_work.js）：跟痕跡放在壹起，同壹間重畫時留同壹塊
    const meet = ADDONS.cellarMeet ? ADDONS.cellarMeet({ id }, "coop:" + (s.view && s.view.floor != null ? s.view.floor : "")) : null;
    if (meet) s.traceEl = h("div", null, meet, s.traceEl);
    // 招領單：別的館友以前理智歸零的參觀者（翊文 11-13，ui_lost.js）
    const lost = ADDONS.cellarLost ? ADDONS.cellarLost({ id }, "coop:" + (s.view && s.view.floor != null ? s.view.floor : "")) : null;
    if (lost) s.traceEl = h("div", null, lost, s.traceEl);
  }
  return s.traceEl;
}
// 門上的記號：只有自己看到的（真的只送這幾個給我，別人的、哪個是假的都不在我手上）
function clueBox(v, me) {
  if (v.role === "guard") return h("p", { class: "cx-clue" }, COOP_CLUE_TEXT.guard);
  if (!v.clue) return null;
  const solo = v.members.filter(m => !m.out && !m.guard).length < 2;
  return h("div", { class: "cx-clue" + (me.ghost ? " real" : "") },
    h("p", null, me.ghost ? COOP_CLUE_TEXT.ghost : solo ? COOP_CLUE_TEXT.solo : COOP_CLUE_TEXT.hint),
    h("div", { class: "cx-seen" }, h("span", null, me.ghost ? "真正的記號：" : "你看到的記號："), v.clue.seen.map(sym => h("b", null, sym))));
}
function revealBox(v) {
  const rev = v.last && v.last.reveal;
  if (!rev) return null;
  const nameOf = id => (v.members.find(m => m.id === id) || {}).name || "隊友";
  const fakes = Object.entries(rev.fake || {});
  return h("div", { class: "cx-reveal" },
    h("p", null, `門上真正的記號是 ${rev.truth.join("・")}，對上的是${COOP_LETTERS[rev.answer]}。${rev.hit ? "你們選對了。" : "你們選的不是它。"}`),
    fakes.map(([id, sym]) => h("p", { class: "cx-fake" }, `${nameOf(id)} 多看到的「${sym}」，門上沒有。`)));
}
// 對話：短句、叫聲、自由打字（決定 0020、0036）。伺服器變形（理智低的人說的話會變），大家看到的都是同壹句。
// 打的字只當資料：一律是文字節點（h() 的字串），不會變成標籤。
function onChat(val) {
  const s = S, list = val ? Object.entries(val).map(([id, m]) => Object.assign({ key: id }, m)).sort((a, b) => (a.at || 0) - (b.at || 0)) : [];
  const fresh = list.length > s.chatSeen ? list.slice(s.chatSeen) : [];
  const first = s.chatSeen === 0 && s.chatFirst !== false;
  s.chat = list; s.chatSeen = list.length; s.chatFirst = false;
  if (!first) fresh.forEach(m => { if (m.by !== (NET.me && NET.me.id)) { if (m.k === "call") croak(m.id, m.text); else snd("flip"); } });
  const box = s.chatEls && s.chatEls.log;
  if (box) { box.replaceChildren(...chatLines()); box.scrollTop = box.scrollHeight; }
}
function chatLines() {
  const meId = NET.me && NET.me.id;
  const list = S.chat.slice(-40);
  if (!list.length) return [h("p", { class: "cx-log-empty" }, "還沒有人說話。")];
  const reported = S.reported || (S.reported = {});
  return list.map(m => h("p", { class: "cx-line" + (m.by === meId ? " me" : "") + (m.k === "call" ? " call" : "") + (m.k === "text" ? " typed" : "") }, h("b", null, m.name), h("span", null, m.text),
    m.k === "text" && m.by !== meId ? h("button", { type: "button", class: "cx-report-btn", disabled: !!reported[m.key], title: "把這句話記下來給管理員", onClick: () => reportLine(m) }, reported[m.key] ? "檢舉了" : "檢舉") : null));
}
async function reportLine(m) {
  const yes = await ask(`檢舉 ${m.name} 說的這句話？會記下來給管理員看。`, "檢舉", "算了");
  if (!yes || !S) return;
  try {
    await call("report", { key: m.key });
    S.reported[m.key] = true;
    if (S.chatEls) S.chatEls.log.replaceChildren(...chatLines());
    note("記下來了，謝謝你。", "good");
  } catch (e) { snd("error"); note(e.message || "檢舉不了。", "bad"); }
}
// 打字的那一格：整趟用同壹個，不重畫
function sendTyped() {
  const s = S, input = s && s.chatEls && s.chatEls.input;
  if (!input) return;
  const t = input.value;
  if (!t.trim()) return;
  input.value = "";
  const back = reason => { if (!input.value) input.value = t; note(reason, "bad"); };
  call("say", { text: t }).then(r => { if (r && r.ok === false) back(r.reason || "說慢壹點"); }).catch(e => { snd("error"); back(e.message || "說不出來。"); });
}
function chatPanel() {
  const s = S;
  if (s.chatEls) return s.chatEls.root;
  const log = h("div", { class: "cx-log", role: "log", "aria-live": "polite" }, chatLines());
  const input = h("input", { class: "t-input cx-type", type: "text", maxlength: String(PARTY.sayMax), autocomplete: "off", placeholder: `打字（最多 ${PARTY.sayMax} 字）`, "aria-label": "打字" });
  input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendTyped(); } });
  const typeRow = h("div", { class: "cx-typerow" }, input, btn("說", sendTyped, "small"));
  const ctrl = h("div", { class: "cx-ctrl" });
  const root = h("div", { class: "cx-chat" }, log, typeRow, ctrl);
  s.chatEls = { root, log, input, typeRow, ctrl };
  return root;
}
// 換手上的短句（記號、選項每間不一樣）。打字那一格不動；幽靈、走完了就收起來
function refreshChat(v) {
  const s = S;
  if (!s || !s.chatEls) return;
  const { log, typeRow, ctrl } = s.chatEls, me = meOf(v);
  const can = !me.ghost && !v.ended && !me.out;
  typeRow.hidden = !can;
  ctrl.replaceChildren(...(can ? sayButtons(v) : me.ghost ? [h("p", { class: "cx-ghostsay" }, "你不能說話了。")] : []));
  later0(() => { log.scrollTop = log.scrollHeight; });
}
function sayButtons(v) {
  const s = S;
  const send = data => { call("say", data).then(r => { if (r && r.ok === false) note(r.reason || "說慢壹點"); }).catch(e => { snd("error"); note(e.message || "說不出來。", "bad"); }); };
  const syms = v.clue && v.clue.marks ? [...new Set(Object.values(v.clue.marks).flat())].sort() : [];
  const room = roomOf(v), n = room ? room.choices.length : 0;
  const tab = s.sayTab || "say";
  const tabs = h("div", { class: "cx-say-tabs" }, [["say", "短句"], ["sym", "記號"], ["pick", "選項"]].map(([id, t]) => h("button", { type: "button", class: "cx-say-tab" + (tab === id ? " on" : ""), onClick: () => { s.sayTab = id; refreshChat(s.view); } }, t)));
  let body;
  if (tab === "sym") body = syms.length ? syms.map(x => btn(`我看到「${x}」`, () => send({ say: "see", x }), "small")) : [h("span", { class: "pt-hint" }, "這壹間沒有記號。")];
  else if (tab === "pick") body = Array.from({ length: n }, (_, i) => COOP_LETTERS[i]).flatMap(x => [btn(`選${x}`, () => send({ say: "pick", x }), "small"), btn(`別選${x}`, () => send({ say: "avoid", x }), "small")]);
  else body = COOP_SAY.filter(x => !x.arg).map(x => btn(x.text, () => send({ say: x.id }), "small"));
  return [tabs, h("div", { class: "cx-say" }, body),
    h("div", { class: "cx-calls", "aria-label": "佩佩的叫聲" }, COOP_CALLS.map(x => btn(x.text, () => { croak(x.id, x.text); send({ call: x.id }); }, "small cx-call")))];
}
const later0 = fn => setTimeout(fn, 0);
// 佩佩的叫聲、敲一下：自己合成（決定 0008）。很短、很小聲。還沒有人聽過
let audio = null;
function tone(fn) {
  if (FX.settings.muted) return;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    fn(audio, audio.currentTime);
  } catch (e) { /* 這台電腦出不了聲 */ }
}
function croak(id, text) {
  const base = { gua: 170, wa: 300, shh: 900, guu: 130 }[id] || 200, odd = !["呱", "哇", "噓", "咕"].includes(text);
  tone((c, t) => {
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = id === "shh" ? "triangle" : "sawtooth";
    f.type = "bandpass"; f.frequency.value = base * 3; f.Q.value = 2;
    o.frequency.setValueAtTime(base * (odd ? 0.7 : 1), t);
    o.frequency.exponentialRampToValueAtTime(base * (odd ? 0.45 : 1.25), t + 0.11);
    o.frequency.exponentialRampToValueAtTime(base * (odd ? 0.9 : 0.8), t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(f); f.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.28);
  });
}
function knockSound() {
  tone((c, t) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.15);
  });
}
const choiceDesc = (o, v) => {
  if (!o) return "";
  if (o.type === "power") return `全隊強度 ${o.power}＋擲 1～10，要 ≥ ${o.target}`;
  if (o.type === "skill") return `${(v.members.find(m => m.id === o.by) || {}).name || ""} 擲${o.skill} ${o.value}%`;
  if (o.type === "san") return `每個人理智檢定：${sanShort(o.spec)}`;
  return "安全";
};
function voteCard(v, me) {
  const room = roomOf(v), pv = v.room;
  if (!room || !pv) return h("p", { class: "nb-empty" }, "……");
  const can = !me.ghost && !me.guard;
  const voted = id => v.votes && v.votes[id] !== undefined;
  const mine = S.myVote != null ? S.myVote : v.votes ? v.votes[v.me] : undefined;
  const namesFor = c => v.members.filter(m => v.votes && v.votes[m.id] === c).map(m => h("span", { class: "cx-v" }, m.name));
  const vote = c => { S.myVote = c; draw(); doAct("vote", { choice: c }); snd("click"); };
  const knock = c => { doAct("knock", { choice: c }); knockSound(); };
  const clue = v.clue, seen = clue ? clue.seen : [];
  const markRow = i => {
    const list = clue && clue.marks ? clue.marks[i] : null;
    return list ? h("span", { class: "cx-marks", "aria-label": `記號：${list.join("、")}` }, list.map(sym => h("i", { class: seen.includes(sym) ? "seen" : "" }, sym))) : null;
  };
  const knocked = v.knocked || {};
  const choices = h("div", { class: "choices cx-choices" }, room.choices.map((c, i) => btn([h("b", { class: "cx-letter" }, COOP_LETTERS[i]), h("span", { class: "cx-label2" }, c.label, markRow(i)), h("small", null, choiceDesc(pv.choices[i], v)), h("span", { class: "cx-vs" }, namesFor(i))],
    () => (me.ghost ? knock(i) : vote(i)), (c.check.type === "none" ? "ghost" : "") + (mine === i ? " cx-on" : "") + (knocked[i] ? " cx-tremble" : "") + (me.ghost && clue && clue.answer === i ? " cx-real" : ""),
    { disabled: me.ghost ? !!v.iKnocked : !can, "aria-pressed": String(mine === i), title: knocked[i] ? "這個選項在發抖" : null })));
  const leader = v.members.find(m => m.id === v.leader);
  const waiting = v.members.filter(m => !m.out && !m.ghost && !m.guard && !voted(m.id)).map(m => m.name);
  return h("div", { class: "note-card room-card cx-card" + (room.boss ? " boss" : "") },
    h("i", { class: "pin" }),
    h("div", { class: "nc-tags" }, room.mood ? h("span", { class: "tag" }, `房間的心情：${room.mood}`) : null, room.color ? h("span", { class: "tag" }, `房間的顏色：${room.color}`) : null, leader ? h("span", { class: "tag cx-leader" }, `這間的領隊：${leader.name}（平手他決定）`) : null),
    h("h2", { class: "room-title" }, ptNode(room.title)),
    h("div", { class: "nc-text" }, room.lines.map(l => h("p", null, ptNode(l)))),
    clueBox(v, me),
    roomTraces(room.id, false),
    choices,
    h("div", { class: "cx-card-foot" },
      can ? btn(["撤退", h("span", { class: "cx-vs" }, namesFor("retreat"))], () => vote("retreat"), "ghost small" + (mine === "retreat" ? " cx-on" : ""), { "aria-pressed": String(mine === "retreat") }) : h("span", { class: "pt-hint" }, me.ghost ? "你已經不能投票了。" : "你在監視器前。"),
      h("span", { class: "pt-hint cx-wait" }, waiting.length ? `等 ${waiting.join("、")}` : "開票中……"), h("span", { class: "cx-clock" })));
}
// ---------- 留守：監視器（機制 5） ----------
const DANGER_TEXT = d => COOP_GUARD_TEXT.danger[d] || "";
function monitor(v) {
  const map = v.map || { rooms: [], options: [] };
  return h("div", { class: "cx-monitor", role: "img", "aria-label": "地下收藏庫的地圖" },
    h("div", { class: "cx-map" }, map.rooms.map(r => h("div", { class: "cx-mroom d" + r.danger + (r.now ? " now" : "") + (r.done ? " done" : "") }, h("b", null, `第 ${r.i + 1} 間`), h("span", null, r.done ? "走過了" : `危險度：${DANGER_TEXT(r.danger)}`)))),
    h("p", { class: "cx-mnote" }, COOP_GUARD_TEXT.hint));
}
function guardCard(v, me) {
  const map = v.map || { options: [] }, votes = v.votes || {};
  if (v.phase === "result") {
    const l = v.last || {}, ok = l.check ? l.check.success : true;
    return h("div", { class: "note-card room-card cx-card cx-result " + (ok ? "ok" : "bad") }, h("i", { class: "pin" }),
      h("h2", { class: "room-title" }, l.choice === "retreat" ? "他們撤退了" : `他們選了${COOP_LETTERS[l.choice] || ""}：${ok ? "過了" : "沒過"}`),
      l.hazard ? h("p", { class: "cx-hurtline" }, COOP_GUARD_TEXT.hazardHit) : null,
      memberTable(v),
      ackFoot(v));
  }
  const namesFor = c => v.members.filter(m => votes[m.id] === c).map(m => h("span", { class: "cx-v" }, m.name));
  return h("div", { class: "note-card room-card cx-card cx-guard" }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, `第 ${v.idx + 1} 間的選項`),
    h("p", { class: "pt-sub" }, COOP_CLUE_TEXT.guard),
    h("div", { class: "cx-opts" }, map.options.map(o => h("div", { class: "cx-opt d" + o.danger + (o.hazard ? " hazard" : "") }, h("b", { class: "cx-letter" }, COOP_LETTERS[o.i]), h("span", null, `危險度：${DANGER_TEXT(o.danger)}`), o.hazard ? h("em", null, COOP_GUARD_TEXT.hazard) : null, h("span", { class: "cx-vs" }, namesFor(o.i))))),
    h("div", { class: "cx-card-foot" }, h("span", { class: "pt-hint cx-wait" }, "用右邊的短句告訴他們。"), h("span", { class: "cx-clock" })));
}
function ackFoot(v) {
  const acked = v.acks && v.acks[v.me];
  const waiting = v.members.filter(m => !m.out && !(v.acks && v.acks[m.id])).length;
  return h("div", { class: "cx-card-foot" }, btn(acked ? "等大家……" : "繼續", () => doAct("ack"), "primary", { disabled: !!acked }), h("span", { class: "pt-hint cx-wait" }, waiting ? `還有 ${waiting} 個人在看` : ""), h("span", { class: "cx-clock" }));
}
// ---------- 兩個人一起搬（機制 8） ----------
function carryCard(v, me) {
  const c = v.carry || { picks: {} }, can = !me.ghost && !me.guard, mine = c.picks ? c.picks[v.me] : null;
  const solo = v.members.filter(m => !m.out && !m.guard).length === 1;
  const namesFor = side => v.members.filter(m => c.picks && c.picks[m.id] === side).map(m => h("span", { class: "cx-v" }, m.name));
  const pick = side => { doAct("carry", { side }); snd("click"); };
  const b = (side, label) => btn([label, h("span", { class: "cx-vs" }, namesFor(side))], () => pick(side), (side === "skip" ? "ghost" : "primary") + (mine === side ? " cx-on" : ""), { disabled: !can });
  return h("div", { class: "note-card room-card cx-card cx-carry" }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, "這個要壹起搬"),
    h("p", { class: "cx-text" }, (solo ? COOP_CARRY_TEXT.solo : COOP_CARRY_TEXT.ask).split("{x}").join(c.item || "")),
    h("div", { class: "cx-go" }, b("L", "抬左邊"), b("R", "抬右邊"), b("skip", "不抬")),
    h("div", { class: "cx-card-foot" }, h("span", { class: "pt-hint cx-wait" }, can ? "兩邊都要有人，不要抓同壹邊。手工藝高比較不會手滑。" : "你現在抬不動。"), h("span", { class: "cx-clock" })));
}
function carriedCard(v, me) {
  const c = v.carry || {}, r = c.result || {}, nameOf = id => (id ? (v.members.find(m => m.id === id) || {}).name : COOP.helperName);
  return h("div", { class: "note-card room-card cx-card cx-result " + (r.kind === "ok" ? "ok" : r.woke ? "bad" : "") }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, r.kind === "ok" ? "搬回來了" : r.woke ? "碎了" : "沒有搬"),
    h("p", { class: "cx-text" }, c.line || ""),
    (r.rolls || []).length ? h("div", { class: "cx-table" }, r.rolls.map(x => h("div", { class: "cx-tr" }, h("b", null, nameOf(x.id)), h("span", null, `擲 ${x.roll}，要 ≤ ${x.target}`), h("span", { class: "cx-san" }, x.ok ? "穩住了" : "手滑")))) : null,
    r.insp ? h("p", { class: "cx-reward" }, `全隊 +${r.insp} 靈感`) : null,
    r.woke ? h("p", { class: "cx-hurtline" }, COOP_CARRY_TEXT.woke) : null,
    ackFoot(v));
}
// ---------- 湊證據猜真相（機制 3） ----------
function evidenceBox(v) {
  if (!v.truth || v.role === "guard" && !v.truth.found.length) return null;
  const t = v.truth, nameOf = id => (v.members.find(m => m.id === id) || {}).name || "";
  return h("div", { class: "cx-evid" }, h("b", null, `證據 ${t.found.length}／${t.need}`),
    t.found.length ? h("ul", null, t.found.map(x => h("li", { title: COOP_EVIDENCE_LINES[x.kind] || "" }, COOP_EVIDENCE[x.kind], h("small", null, `　${nameOf(x.by)} 找到的`)))) : h("p", null, "還沒有。過了房間才找得到東西。"));
}
function guessCard(v, me) {
  const t = v.truth, can = !me.ghost && !me.guard, votes = v.votes || {}, found = t.found.map(x => x.kind), mine = votes[v.me];
  const namesFor = id => v.members.filter(m => votes[m.id] === id).map(m => h("span", { class: "cx-v" }, m.name));
  return h("div", { class: "note-card room-card cx-card cx-guess" }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, "這壹層住的是什麼？"),
    h("p", { class: "cx-text" }, `你們湊到了：${found.map(k => COOP_EVIDENCE[k]).join("、")}。猜對了大家有獎勵、記進《看懂的事》；猜錯了全隊擲理智。理智低的人找到的，不壹定是真的。`),
    h("div", { class: "choices cx-choices" }, COOP_RESIDENTS.map(r => btn([h("span", { class: "cx-label2" }, r.name, h("span", { class: "cx-marks" }, r.ev.map(k => h("i", { class: found.includes(k) ? "seen wide" : "wide" }, COOP_EVIDENCE[k])))), h("small", null, r.desc), h("span", { class: "cx-vs" }, namesFor(r.id))],
      () => { doAct("guess", { id: r.id }); snd("click"); }, mine === r.id ? "cx-on" : "", { disabled: !can }))),
    h("div", { class: "cx-card-foot" }, h("span", { class: "pt-hint cx-wait" }, can ? "大家投票，平手領隊決定。" : "等大家決定。"), h("span", { class: "cx-clock" })));
}
function truthLine(v) {
  const t = v.truth;
  if (!t || !t.done || !t.guess) return null;
  const r = COOP_RESIDENTS.find(x => x.id === t.id), nameOf = id => (v.members.find(m => m.id === id) || {}).name || "";
  const fakes = (v.last && v.last.truth && v.last.truth.fakes) || [];
  return h("div", { class: "cx-reveal" }, h("p", null, (t.right ? COOP_TRUTH_TEXT.right : COOP_TRUTH_TEXT.wrong).split("{x}").join(r ? r.name : "")),
    fakes.map(x => h("p", { class: "cx-fake" }, `${nameOf(x.by)} 找到的「${COOP_EVIDENCE[x.kind]}」，不是真的。`)));
}
function resultLines(v) {
  const l = v.last, room = (floorOf(v) || { rooms: [] }).rooms.find(r => r.id === l.room);
  const nameOf = id => (v.members.find(m => m.id === id) || {}).name || "隊友";
  const lines = [];
  if (l.choice === "retreat" || !room) return { room, lines, ch: null };
  const ch = room.choices[l.choice];
  lines.push(`全隊選了「${ch.label}」${l.vote.tied && l.vote.tied.length ? (l.vote.by === "leader" ? `（平手，領隊 ${nameOf(l.vote.leader)} 決定）` : "（平手）") : ""}`);
  if (l.vote.abstain && l.vote.abstain.length) lines.push(`${l.vote.abstain.map(nameOf).join("、")} 棄權`);
  return { room, lines, ch };
}
function memberTable(v) {
  const l = v.last, fx = l && l.fx && l.fx.members ? l.fx.members : {};
  return h("div", { class: "cx-table" }, v.members.filter(m => !m.guard && m.out !== "left").map(m => {
    const f = fx[m.id] || {}, r = l && l.check && l.check.san ? l.check.san[m.id] : null, parts = [];
    if (r) parts.push(`擲 ${r.roll.total} ${r.success ? "過" : "沒過"}`);
    const loss = (f.sanLoss || 0) + (f.hazard || 0) + (r ? r.loss : 0) + (r ? (f.pressure || 0) + (f.dark || 0) : 0);
    if (loss) parts.push(`理智 −${loss}`);
    if (f.sanGain) parts.push(`理智 +${f.sanGain}`);
    if (f.insp && !m.npc) parts.push(`+${f.insp} 靈感`);
    if (f.myth) parts.push(`神話 +${f.myth}`);
    return h("div", { class: "cx-tr" + (m.id === v.me ? " me" : "") + (m.ghost ? " ghost" : "") }, h("b", null, m.name, m.npc ? h("small", { class: "cx-npc-tag" }, "旅客") : null), h("span", null, parts.join("，") || "沒事"), h("span", { class: "cx-san" }, m.ghost ? "名牌空白" : `理智 ${m.san}`));
  }));
}
function resultCard(v, me) {
  const l = v.last, { room, lines, ch } = resultLines(v);
  const success = l.check ? (l.check.type === "san" && l.fx && l.fx.members[v.me] ? l.fx.members[v.me].success : l.check.success) : true;
  const text = ch ? ((success ? ch.success : ch.fail) || {}).text : "";
  const acked = v.acks && v.acks[v.me];
  const waiting = v.members.filter(m => !m.out && !(v.acks && v.acks[m.id])).length;
  const hurt = l.fx && l.fx.injured ? l.fx.injured : [];
  const nameOf = id => (v.members.find(m => m.id === id) || {}).name || "隊友";
  return h("div", { class: "note-card room-card cx-card cx-result " + (success ? "ok" : "bad") },
    h("i", { class: "pin" }),
    room ? h("h2", { class: "room-title" }, ptNode(room.title)) : null,
    lines.map(t => h("p", { class: "pt-sub" }, t)),
    (l.check && l.check.notes ? l.check.notes.filter(n => /記號|皇冠|紳士帽|壓力/.test(n)) : []).map(n => h("p", { class: "pt-sub" }, n)),
    text ? h("p", { class: "cx-text" }, ptNode(text)) : null,
    hurt.map(x => h("p", { class: "cx-hurtline" }, `${nameOf(x.owner)} 的「${describePepe(fromKey(x.key)).title}」受傷了（${x.days} 天後會好）。`)),
    room ? roomTraces(room.id, true) : null,
    revealBox(v),
    l.hazard && !success ? h("p", { class: "cx-hurtline" }, v.hasGuard ? COOP_GUARD_TEXT.hazardHit : "房間裡還有別的東西。") : null,
    l.evidence ? h("p", { class: "cx-found" }, `${nameOf(l.evidence.by)} 找到了證據：${COOP_EVIDENCE[l.evidence.kind]}。${COOP_EVIDENCE_LINES[l.evidence.kind] || ""}`) : null,
    memberTable(v),
    h("div", { class: "cx-card-foot" }, btn(acked ? "等大家……" : "繼續", () => doAct("ack"), "primary", { disabled: !!acked }), h("span", { class: "pt-hint cx-wait" }, waiting ? `還有 ${waiting} 個人在看` : ""), h("span", { class: "cx-clock" })));
}
function rewardText(r) {
  if (!r || !r.first) return "";
  const x = r.reward || {}, parts = [];
  if (x.insp) parts.push(`+${x.insp} 靈感`);
  const cr = CELLAR_REWARDS[r.floor];
  if (cr && cr.unlock) parts.push(`新的選項「${cr.unlock[1]}」`);
  if (cr && cr.key) parts.push(cr.key === "bg" ? "「背景」的鑰匙" : "「手上拿的東西」的鑰匙");
  if (cr && cr.book) parts.push("壹本禁書");
  return parts.join("、");
}
function floorCard(v, me) {
  const f = cellarFloor(v.last && v.last.floorDone ? v.last.floorDone : v.floor);
  const r = v.last && v.last.rewards ? v.last.rewards[v.me] : null;
  const rw = rewardText(r && Object.assign({ floor: f.floor }, r));
  const can = !me.ghost && !me.guard, mine = S.myVote != null ? S.myVote : v.votes ? v.votes[v.me] : undefined;
  const namesFor = c => v.members.filter(m => v.votes && v.votes[m.id] === c).map(m => h("span", { class: "cx-v" }, m.name));
  const vote = go => { S.myVote = go; draw(); doAct("floor", { go }); };
  return h("div", { class: "note-card room-card cx-card cx-floor-done" }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, v.last && v.last.fled ? (v.last.fled === "flee" ? "逃出來了" : "牠自己走掉了") : `B${f.floor} 走完了`),
    v.last && v.last.fled ? h("p", { class: "cx-text" }, v.last.fled === "flee" ? fightFx("flee", "inline") : null, v.last.fled === "flee" ? "守門的還在。這壹層不算走完，下次再來。" : `打了 ${NUM.fight.maxRounds} 回合還沒讓牠安靜下來。守門的還在，這壹層不算走完，下次再來。`) : v.fightLast && v.fightLast.over === "win" ? h("p", { class: "cx-reward" }, fightFx("stamp"), `登記了「${v.fightLast.name}」${v.fightLast.last ? "，最後壹下是 " + ((v.members.find(m => m.id === v.fightLast.last) || {}).name || "") : ""}`) : null,
    // 守門沒打贏：走完才看得到的那段話先不給（不然像是走完了）
    f.clear && !(v.last && v.last.fled) ? h("p", { class: "cx-text" }, ptNode(f.clear)) : null,
    v.last && v.last.fled ? null : truthLine(v),
    v.last && v.last.fled ? null : me.guard ? h("p", { class: "pt-sub" }, "你在監視器前，這層不算你走過。") : rw ? h("p", { class: "cx-reward" }, `第壹次走完：${rw}`) : h("p", { class: "pt-sub" }, "這層你走過了。"),
    me.ghost ? h("p", { class: "cx-hurtline" }, "你的參觀者撐到這裡。大家往下走的話，你就回到地面。") : null,
    h("div", { class: "cx-go" },
      v.next ? btn([icon("stairs"), ` 往下到 B${v.next}`, h("span", { class: "cx-vs" }, namesFor("down"))], () => vote("down"), "primary" + (mine === "down" ? " cx-on" : ""), { disabled: !can }) : null,
      btn(["回到地面", h("span", { class: "cx-vs" }, namesFor("up"))], () => vote("up"), "ghost" + (mine === "up" ? " cx-on" : ""), { disabled: !can })),
    h("div", { class: "cx-card-foot" }, h("span", { class: "pt-hint" }, can ? "大家投票；平手領隊決定；沒投就回地面。" : "等大家決定。"), h("span", { class: "cx-clock" })));
}
// 合作試煉走完：每個人的成長（各算各的）
function trialResult(v) {
  if (!v.trial || !v.trial.fx) return null;
  const fx = v.trial.fx;
  return h("div", { class: "cx-table cx-trial-res" }, v.members.filter(m => fx[m.id]).map(m => {
    const x = fx[m.id];
    const t = x.state === "grown" ? `${x.skill} ${x.before} → ${x.after}${x.boost ? "（限時活動）" : ""}` : x.state === "noGrow" ? `陪打，沒有成長（${x.reason || ""}）` : x.state === "ghost" ? "撐不住了，沒有成長" : "這次沒過，沒有成長";
    return h("div", { class: "cx-tr" + (m.id === v.me ? " me" : "") }, h("b", null, m.name), h("span", null, t), h("span", { class: "cx-san" }, ""));
  }));
}
function overCard(v, me) {
  const s = S, isLeader = s.party && s.party.leader === v.me;
  const sum = v.summary || [];
  if (v.over === "lost" && s.safeKey !== v.id) { s.safeKey = v.id; sndFile("bench-thud", 0.5); setTimeout(() => snd("defeat"), 250); } // 走不下去：悶響加低沉的收尾（翊文 11-15：「失敗時也配壹首低沉的收尾」）
  if (v.over !== "lost" && s.safeKey !== v.id) { s.safeKey = v.id; setTimeout(() => sndFile("safe-return", 0.45), 600); } // 平安回到地面：鋼琴弦樂，壹趟只播壹次（11-15 翊文）
  return h("div", { class: "note-card room-card cx-card cx-over" }, h("i", { class: "pin" }),
    h("h2", { class: "room-title" }, v.over === "lost" ? "這壹趟到這裡" : "回到地面了"),
    h("p", { class: "cx-text" }, COOP_OVER_TEXT[v.over] || COOP_OVER_TEXT.done),
    me.got && me.got.bagLost ? h("p", { class: "cx-hurtline" }, `大家都倒下了，背包掉了壹半：靈感 −${me.got.bagLost}（留下 ${me.got.insp}）`) : null,
    truthLine(v),
    trialResult(v),
    v.report ? reportSheet(v.report, { live: true }) : null,
    v.report ? null : h("div", { class: "cx-table" }, sum.map(x => h("div", { class: "cx-tr" + (x.id === v.me ? " me" : "") + (x.ghost ? " ghost" : "") }, h("b", null, x.name),
      h("span", null, `理智 ${x.startSan} → ${x.san}，靈感 +${x.got.insp}${x.got.bagLost ? `（背包掉了壹半：−${x.got.bagLost}）` : ""}${x.got.injured.length ? `，${x.got.injured.length} 隻受傷` : ""}`), h("span", { class: "cx-san" }, x.ghost ? "理智歸零" : x.out === "left" ? "先走了" : "")))),
    h("div", { class: "cx-card-foot" },
      isLeader && !me.ghost && !(P && P.dark) ? btn([icon("stairs"), " 再走壹趟"], () => doAct("again"), "small") : null,
      btn("回去", () => s.m.close(), "primary")));
}
// 右邊：隊員
function sideBox(v) {
  const meId = v.me;
  return h("div", { class: "cx-mates" }, v.members.filter(m => m.out !== "left").map(m => {
    const off = m.id !== meId && offline(m.id), pct = Math.round(100 * Math.max(0, m.san) / Math.max(1, m.max || 99));
    const tags = [m.npc ? "旅客" : null, m.id === v.leader && v.phase === "vote" ? "領隊" : null, m.guard ? "留守" : null, m.ghost ? "名牌空白" : null, m.out === "ghost" ? "回到地面了" : null, off ? "不在線" : null].filter(Boolean);
    const did = v.phase === "vote" || v.phase === "floorDone" ? v.votes && v.votes[m.id] !== undefined : v.phase === "result" ? v.acks && v.acks[m.id] : false;
    return h("div", { class: "cx-mate" + (m.id === meId ? " me" : "") + (off ? " off" : "") + (m.ghost ? " ghost" : "") },
      h("div", { class: "cx-mate-top" }, h("b", null, m.name), did ? h("i", { class: "cx-did", "aria-label": "好了" }, "✓") : null),
      tags.length ? h("div", { class: "cx-tags" }, tags.map(t => h("span", null, t))) : null,
      m.guard ? null : h("div", { class: "cx-bar", role: "img", "aria-label": `理智 ${m.san}` }, h("i", { style: { width: pct + "%" } })),
      m.guard ? null : h("div", { class: "cx-mate-n" }, `理智 ${m.san}`, m.got && m.got.insp && !m.npc ? `・靈感 +${m.got.insp}` : ""));
  }));
}

// @retired-end
// ---------- 探險報告（機制 9）：以前走出來的報告還看得到、還掛在展廳；新的地下不產生 ----------
// o.live：走完當下的那張（有「掛到展廳」「貼到交誼廳」）；o.posted：交誼廳上的（寫誰貼的）
export function reportSheet(rep, o = {}) {
  const hung = P && P.hallReport === rep.id;
  return h("article", { class: "cx-report" },
    h("div", { class: "cx-rep-head" }, h("b", null, rep.title), h("span", null, `${rep.date || ""}${rep.floors && rep.floors.length ? `・B${rep.floors.join("、B")}` : ""}`)),
    h("div", { class: "cx-rep-mem" }, (rep.members || []).map(m => h("span", { class: (m.ghost ? "ghost" : "") + (m.guard ? " guard" : "") }, h("b", null, m.name), m.guard ? " 留守" : ` 理智 ${m.san0} → ${m.san1}`, m.insp ? `，靈感 +${m.insp}` : ""))),
    h("ul", { class: "cx-rep-lines" }, (rep.lines || []).map(l => h("li", { class: "k-" + l.k }, l.t))),
    o.posted ? h("p", { class: "cx-rep-by" }, `${o.posted} 貼的`) : null,
    o.live || o.panel ? h("div", { class: "cx-rep-btns" },
      btn(hung ? "從展廳拿下來" : "掛到展廳", () => reportAct("hang", hung ? null : rep.id), "small"),
      btn("貼到交誼廳", () => reportAct("post", rep.id), "small")) : null);
}
async function reportAct(act, id) {
  try {
    await NET.flush().catch(() => {});
    await NET.call("coopTrace", { act, id });
    note(act === "post" ? "貼到交誼廳了。" : id ? "掛到展廳了。" : "從展廳拿下來了。", "good");
    snd("submit");
  } catch (e) { snd("error"); note(e.message || "沒辦法。", "bad"); }
}
// 大家貼的探險報告（交誼廳）
function openLounge() {
  const m = overlay("nb-party nb-lounge", "交誼廳", "交誼廳", "users");
  m.surface.replaceChildren(h("p", { class: "nb-empty" }, "正在讀……"));
  NET.read("lounge").then(v => {
    if (!m.layer.isConnected) return;
    const list = v ? Object.values(v).sort((a, b) => (b.at || 0) - (a.at || 0)) : [];
    m.surface.replaceChildren(h("div", { class: "pt-wrap" }, h("p", { class: "nb-hint pt-intro" }, "館友貼的探險報告。"),
      list.length ? list.map(x => reportSheet(x.report, { posted: x.nick })) : h("p", { class: "nb-empty" }, "還沒有人貼。")));
  });
  snd("flip");
}
// 我的探險報告
function openReports() {
  const m = overlay("nb-party nb-lounge", "探險報告", "探險報告", "scroll");
  const list = (P && P.coopReports) || [];
  m.surface.replaceChildren(h("div", { class: "pt-wrap" }, list.length ? list.map(x => reportSheet(x, { panel: true })) : h("p", { class: "nb-empty" }, "還沒有報告。下去走壹趟就有了。")));
  snd("flip");
}
PANELS.lounge = openLounge;
// 掛在展廳（ui_rooms_collect.js 的 ADDONS.hall2）
ADDONS.hall2 = root => {
  const rep = P && P.hallReport && (P.coopReports || []).find(r => r.id === P.hallReport);
  if (rep) root.append(h("div", { class: "cx-hall" }, h("h3", null, "掛在牆上的探險報告"), reportSheet(rep)));
};
ADDONS.reportSheet = reportSheet; // 參觀館友的展廳也看得到（ui_visit.js）
ADDONS.friendsFoot = close => (UI.net && !cellarOpen() ? btn("交誼廳：大家貼的探險報告", () => { close(); openLounge(); }, "small") : null);

// @retired 舊的地下 到期 2027-01-31 地下重造（決定 0207）換掉的；NUM.ui.crate 改回 false 才走得到
// ---------- 入口 ----------
async function openNew() {
  if (!canPlay()) { note("要先用挑戰模式的參觀者進館。", "bad"); return; }
  try {
    await NET.flush().catch(() => {});
    const r = await NET.call("coopStep", { act: "open" });
    if (r && r.pid) openCoop(r.pid);
  } catch (e) { snd("error"); note(e.message || "開不了隊伍。", "bad"); }
}
// 大廳的「邀旅客壹起下地下」（ui_hallnow.js）：已經在隊伍裡就接回去、沒有就開新的隊伍，進準備區（那裡的「旅客」那塊可以邀人）
const LEFT = new Map(); // pid → 離開的時間
ADDONS.coopWithNpc = async () => {
  if (!canPlay()) { note("要先用挑戰模式的參觀者進館。", "bad"); return; }
  try {
    const pid = NET.me ? await NET.read(`partyOf/${NET.me.id}`) : null;
    if (S && S.pid) { /* 準備區已經開著 */ } else if (typeof pid === "string" && pid && !(LEFT.has(pid) && Date.now() - LEFT.get(pid) < 15000)) openCoop(pid); else await openNew();
    setTimeout(() => { const el = document.querySelector(".cx-npc"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); }, 600);
  } catch (e) { snd("error"); note(e.message || "開不了隊伍。", "bad"); }
};
// 試煉房間那邊的「邀館友壹起」（ui_shop.js）：開壹隊、選好那間試煉，進準備區
export async function openCoopTrial(id) {
  if (!canPlay()) { note("要先用挑戰模式的參觀者進館。", "bad"); return; }
  try {
    await NET.flush().catch(() => {});
    const r = await NET.call("coopStep", { act: "open" });
    if (!r || !r.pid) return;
    await NET.call("coopStep", { pid: r.pid, act: "setTrial", data: { id } });
    openCoop(r.pid);
  } catch (e) { snd("error"); note(e.message || "開不了隊伍。", "bad"); }
}
// 地下收藏庫的畫面最上面
ADDONS.cellarTop = () => {
  if (!UI.net || !canPlay()) return null;
  claimMyLikes().catch(() => {}); // 有館友讚了我的牌子：領靈感（ui_trace.js）
  const boost = liveEvent("coopBoost"); // 限時活動（決定 0041）
  // 翊文 11-11：「壹起下去其實是很重點的但太小了」：地下收藏庫最上面壹大塊，按鈕做大，說明分三點
  const online = (NET.roster || []).filter(p => p && !p.me && (p.status === "online" || p.status === "away")).length;
  return h("section", { class: "cx-entry cx-hero", "aria-label": "壹起下去" },
    h("div", { class: "cxh-main" },
      h("h2", { class: "cxh-t" }, icon("users"), " 跟館友壹起下去"),
      h("ul", { class: "cxh-pts" },
        h("li", null, "最多 4 個人，每間房壹起投票，看同壹顆骰子"),
        h("li", null, "壹個人也可以開，等館友加入"),
        h("li", null, "全隊的理智越低，下面越危險")),
      boost ? h("p", { class: "ev-note" }, eventTagNode(boost), ` 「${boost.title}」：${eventBoostText(boost)}。`) : null,
      h("div", { class: "cxh-acts" },
        btn([icon("users"), " 壹起下去"], openNew, "primary big cxh-go"),
        h("span", { class: "cxh-on" }, online ? `現在有 ${online} 位館友在線` : "現在沒有別的館友在線，也可以先開好等人"))),
    h("div", { class: "cxh-side" }, btn([icon("scroll"), " 探險報告"], openReports, "small"), btn([icon("users"), " 交誼廳"], openLounge, "small")));
};
// @retired-end
FRIEND_ACTIONS.push({ id: "cellar", label: "邀請壹起打地下收藏庫", show: p => p.status !== "offline" && canPlay(), run: p => sendInvite(p, cellarOpen() ? "board" : "cellar") });
// @retired 舊的地下 到期 2027-01-31 地下重造（決定 0207）換掉的；NUM.ui.crate 改回 false 才走得到
PARTY_HOOKS.cellar = {
  open: pid => openCoop(pid),
  isOpen: pid => !!(S && S.pid === pid),
  say: m => {
    if (m.joined) note(`${m.joined} 加入了隊伍。`, "good");
    if (m.left) note(m.why === "offline" ? `${m.left} 斷線了，離開了隊伍。` : m.why === "afk" ? `${m.left} 太久沒有動，離開了隊伍。` : `${m.left} 離開了隊伍。`);
  },
};
// 進館時：還在隊伍裡就接回去（重新整理過、斷線回來）。回傳有沒有接回去
PANELS.coopResume = async () => {
  if (S || !UI.net || !canPlay() || !NET.me) return false;
  const pid = await NET.read(`partyOf/${NET.me.id}`);
  if (typeof pid !== "string" || !pid) return false;
  const p = fixParty(await NET.read(`parties/${pid}`));
  if (!p || p.kind !== "cellar" || !p.members[NET.me.id]) return false;
  openCoop(pid, { resumed: true });
  return true;
};
NET.on("message", m => {
  if (!m || !S || m.t !== "coop_out" || m.pid !== S.pid) return;
  S.out = m.why || "afk";
  draw();
});
NET.on("logout", () => { if (S) { const s = S; S = null; s.offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } }); clearInterval(s.clock); Object.values(s.timers).forEach(x => clearTimeout(x.t)); document.body.classList.remove("coop-on"); UI.saveHold = false; } });
