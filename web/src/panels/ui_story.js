// ================================================================
//  每週劇情的畫面（規則在 shared/story/core.js；規劃 docs/規劃/劇情/每週劇情.md；內容 content/weeks/，格式 content/README.md）
//  這個檔放：
//    「每週劇情」面板（選單、大廳、公佈欄的「前往」打開）：本週、週章、劇情線、劇情回顧（任務在任務板、背包在館友證）
//    圖書館書架的頁籤（館藏、禁書、主線、每週劇情、節日）和合訂本
//    畫廊的「今日特展」、地下收藏庫的「本週異狀」和這週多出來的房間
//    大廳的小卡、狀態列的「追蹤」那一行、公佈欄的「本週地下收藏庫」公告
//    賭場的每週收藏（決定 0042）：劇情面板的「本週賭場收藏」、劇情線裡的一條「賭場收藏」、集滿後的小故事放書架的「每週劇情」（畫法在 ui_casino_week.js）
//  舊的檔只加幾行接口：ui_core.js（HOOKS.status、選單、狀態列的格子）、ui_rooms_main.js（大廳、畫廊、圖書館）、ui_rooms_play.js（地下收藏庫）。
//  ui_core 不能 import 這個檔（它在後面）：這裡把自己登記進 ui_core 的 PANELS、HOOKS。
//  介面上的字照第 1 代用「壹」。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { activeQuirks, isFree, nowMs, todayStr } from "../../../shared/core/logic.js";
import { NOTICE_EXTRA } from "../../../shared/game/notices.js";
import { casWkBase } from "../../../shared/casino/week.js";
import { casWkDefFor } from "../../../shared/casino/wallet.js";
import { isFresh, markFresh } from "../../../shared/core/fresh.js";
import { LINE_KINDS, STORY_TASKS, claimMile, taskPts, dayPts, giverName, giverPick, milesText, milesView, ptsDay, storyAct, weekPts, stampHow, bookHint, bookState, claimDayBonus, claimSpot, claimTask, claimWeekBonus, dayBonusState, isoWeek, itemName, itemUsable, lineById, markLinesSeen, readStoryBook, rewardText, roomOpen, sanitizeSvg, seasonName, seasonOf, setStoryHolidayOf, shelfTabOf, seasonLines, spotClaimed, startStoryRoom, storyLibrary, storyLines, storyNotice, storyPastWeeks, storyWeek, syncStory, taskCount, taskDone, taskGo, taskTarget, taskText, todayOf, trackLine, unclaimed, useStoryItem, viewCollectWork, viewShowWork, weekBonusState, weekLeftText, weekReview } from "../../../shared/story/core.js";
import { itemDesc, storyState } from "../../../shared/story/state.js";
import { pocketName } from "../../../shared/cellar/items.js";
import { ART } from "../core/art.js";
import { understoodCard, markText, ptMark, setChips } from "../core/ui_core.js";
import { NET } from "../core/net_firebase.js";
import { ADDONS, HOOKS, P, PANELS, SCREENS, freshMark, freshTag, go, markFreshNav, miniLayer, navTo, noteCured, persist, placard, ptNode, quirkHereBox, rerender, sanFlow, sanShort, sanWords, updateStatus } from "../core/ui_core.js"; import { $$, UI, btn, cicon, h, icon, later, note, snd, sndFile } from "../core/ui_dom.js";
import { CAS_AUC } from "../../../shared/casino/auction.js";
import { casebookView, clueNew, clueSync, understandView } from "../../../shared/story/clues.js";
import { sceneCard, sceneTick } from "./ui_scene.js";
import { voteTimes } from "../../../shared/story/vote.js";
import { FRESH_KEY } from "../../../shared/core/fresh.js";
import { overlay } from "./ui_board.js";
import { noticeCard } from "./ui_party.js";
import { eventListBox } from "./ui_events.js";
import { CAS_WK, weekBox, wkGotCount, wkNextText } from "../rooms/casino/ui_casino_week.js";
import { bookBack, bookGain, bookReader, roomHead } from "../core/ui_room.js";
import { keepScroll } from "../core/quiet_render.js";
import { TASK_ICON, claimBurst, giverTap, ptsPanel, taskCard } from "./ui_tasks.js";
import { holidayOf } from "../../../shared/story/holidays.js";
import { ART_HOOKS, artMarketOpen, artMarketRow, artMarketShelf, auctionOn, auctionOpen, auctionPane, collectOn } from "../rooms/ui_art.js"; // 藝術市場：今日特展的畫可以跟館方買賣（11-14）

// 節日接上每週劇情（11-09）：那一天是節日，週包的那天就帶著節日（名字、節日的話、藝術品），書和公告可以提到它
setStoryHolidayOf(holidayOf);

// ---------- 內容：content/weeks/ 下面所有的 json（帳本 content/story/ 不在這裡，不打包進網頁） ----------
const RAW = import.meta.glob("../../../content/weeks/**/*.json", { eager: true, import: "default" });
const FILES = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.split("/content/weeks/")[1], v]));
export let STORY_LIB = storyLibrary(FILES); // 全館投票公布後換成含勝方那版的（voteSync）

// 今天這一週（照 todayStr()，台灣時間 05:00 換日、週一 05:00 換週）。同一天同一個備用週就用同一份
let weekCache = { key: null, W: null };
export function weekFor(today) {
  const label = isoWeek(today), rec = P && P.story && P.story.weeks && P.story.weeks[label];
  const key = today + "|" + ((rec && rec.fb) || "");
  if (weekCache.key !== key) weekCache = { key, W: storyWeek(STORY_LIB, today, P) };
  return weekCache.W;
}
export function curWeek() { return P && !isFree(P) ? weekFor(todayStr()) : null; }
// 賭場的每週收藏（決定 0042）：某一週的內容（沒有就 null）。一週只整理一次
const casDefs = {};
export function casinoDefOf(label, fb) {
  const key = label + "|" + (fb || "");
  if (!(key in casDefs)) casDefs[key] = casWkDefFor(STORY_LIB, label, fb);
  return casDefs[key];
}
export const weekCasino = W => (W ? casinoDefOf(W.label, W.fallback) : null);
const on = () => !!(P && !isFree(P));

// ---------- 下一步、任務的「前往」 ----------
export function goStep(step) {
  if (!step) return;
  if (step.panel && PANELS[step.panel]) { PANELS[step.panel](step.params); return; }
  if (!step.room) { note(step.text || "明天 05:00 之後再來看看。"); return; }
  if (!SCREENS[step.room] && PANELS[step.room] && P && !P.dark) { PANELS[step.room](step.params); return; } // 賭場是蓋在畫面上的框：參數（例：餐車那頁）交給它
  if (step.params) go(step.room, step.params); else navTo(step.room);
}

// ---------- 每次 updateStatus：看有沒有新的書、做完的任務（ui_core 的 HOOKS.status 叫） ----------
// 第一次（剛進館）不跳提示，只標「新」：新的一天的東西由公佈欄說
let warm = false, queue = [], ticking = false;
export function storyTick() {
  if (!on()) { trackBar(); roomTaskBar(); return; }
  voteSync();
  const W = curWeek();
  if (!W) { trackBar(); roomTaskBar(); return; }
  const today = todayStr();
  const ev = syncStory(P, W, today);
  // 撿到線索：壹句很淡的話，不說是哪件事（剛進館補記的不說）。晚壹點再說，不然會被「讀完了」的提示蓋掉
  const picked = clueNew(P, STORY_LIB, today);
  if (picked.length) {
    persist();
    if (warm) setTimeout(() => note((picked.length > 1 ? "有幾個地方，你多看了壹眼。" : picked[0].text) + "（記進了疑點簿）"), 1200);
  }
  const sh = showToday();
  if (sh) {
    const box = (P.fresh && P.fresh.gallery) || {}, key = SHOW_FRESH(today);
    Object.keys(box).forEach(k => { if (k.startsWith("show:") && k !== key) delete box[k]; }); // 前幾天的不留
    if (sh.unseen && !(key in box)) { markFresh(P, "gallery", key, UI.screen); markFreshNav(); persist(); }
  }
  const seen = clueSync(P, STORY_LIB, today); // 線索 → 你看懂了（集齊才有事件）
  if (seen.length) { seen.forEach(() => markFresh(P, "origin", FRESH_KEY.understood, UI.screen)); markFreshNav(); cards.push(...seen); persist(); }
  if (warm) sceneTick(STORY_LIB); // 幕（12-18）：那天起進館就演，照順序補演
  if (warm && ev.some(e => e.type === "storyTask" && STORY_TASKS[e.task.kind] && STORY_TASKS[e.task.kind].chip)) settleChips(); // 賭場、銀行、餐車、參觀、送佩佩的任務做完了：去領籌碼（伺服器自己再看做過沒有）
  if (ev.length) {
    ev.forEach(e => { if (e.type === "storyBook") markFresh(P, "origin", "story:" + e.book.id, UI.screen); });
    if (warm) queue.push(...ev);
    persist();
  }
  // 新制（每日任務改積分）第壹次：進館跳壹張提示，只跳壹次（記在這台裝置，不動存檔格式）
  const dN = todayOf(W);
  // 記號等卡收起來才寫（onClose）：卡被投票等框蓋著時重新整理，下次進館還會再跳
  // 自動化瀏覽器（截圖、ui:check、實測）和開發版的 #畫面 網址不跳：那些每次都是新的瀏覽器，記號存不住，會壹直蓋住要照的畫面（12-11 翊文）
  const autoShot = (typeof navigator !== "undefined" && navigator.webdriver) || (import.meta.env.DEV && !!location.hash);
  if (warm && dN && ptsDay(dN) && !ptsIntroUp && !autoShot) { let seen = true; try { seen = localStorage.getItem("pm-pts-intro") === "1"; } catch (e) { /* ignore */ }
    if (!seen) { ptsIntroUp = true; noticeCard({ wait: true, onClose: () => { try { localStorage.setItem("pm-pts-intro", "1"); } catch (e) { /* ignore */ } }, who: "任務", text: "每日任務換成積分了：每天最多 120 分，每週 500 分領大獎，中間還有獎勵。", actions: [{ label: "打開任務板", primary: true, run: () => PANELS.today && PANELS.today() }, { label: "知道了" }], ms: 30000 }); } }
  warm = true;
  trackBar();
  roomTaskBar();
  menuBadge(W);
  // 不用 later：換畫面時 later 的計時器會被取消，ticking 就卡住，之後的事件全部不見
  if (queue.length && !ticking) { ticking = true; setTimeout(flushEvents, 0); }
  showCards();
}
// ---------- 全館投票的內容分版（決定 0166；shared/story/vote.js） ----------
// 公布時間過後跟伺服器看壹次結果（第壹個看的人會讓伺服器結算），拿到了就把勝方那版內容放進來。拿不到就先不放，十分鐘後再試
let voteGot = false, voteAsking = false, voteAsked = 0;
let backOpen = false; // 任務板「前幾天的每日任務」點開了沒（領完重畫時保持原樣）
let ptsIntroUp = false; // 新制提示這次開網頁已經跳過（卡還藏著也算），不再疊第二張
async function voteSync() {
  if (voteGot || voteAsking || !UI.net || !NET.loggedIn) return;
  const t = nowMs();
  if (t < voteTimes().resultAt || t - voteAsked < 600000) return;
  voteAsking = true; voteAsked = t;
  try {
    const r = await NET.call("storyVote", { op: "peek" });
    const winner = r && r.result && r.result.winner;
    if (winner) { voteGot = true; STORY_LIB = storyLibrary(FILES, winner); weekCache = { key: null, W: null }; pastCache = { key: null, list: [] }; updateStatus(); }
  } catch (e) { /* 離線或讀不到：下次再看 */ }
  finally { voteAsking = false; }
}
// ---------- 每日任務的「做過了」和籌碼（決定 0146） ----------
// 真的做了那壹件事的那壹刻叫 actDone("casino")：記進存檔（storyAct），任務就算做完；有籌碼的任務做完會自動去領
// key：同壹件事重畫畫面會再叫壹次的（看股票），帶上看的是哪壹支；同壹天同壹個 key 只記壹次（12-11 起記次數，補做壹次只算壹天）
const actKeys = new Set();
export function actDone(kind, key) {
  if (!P || isFree(P)) return;
  if (key != null) { const k = todayStr() + "|" + kind + "|" + key; if (actKeys.has(k)) return; actKeys.add(k); }
  if (storyAct(P, kind, todayStr())) { persist(); updateStatus(); }
}
ADDONS.actDone = actDone;
ADDONS.sceneCard = reader => sceneCard(STORY_LIB, reader); // 圖書館館藏書架上的「幕」（ui_rooms_main.js） // 公佈欄（ui_board.js）透過 ADDONS 叫，不 import 這支
let settling = false;
// 跟伺服器領籌碼：每日任務（賭場、銀行、餐車、參觀、送佩佩，壹天最多 2 個）和每週積分的籌碼、禮盒。博物館資金出，不夠就先不付，下次再領
export async function settleChips(quiet) {
  if (settling || !UI.net || !NET.loggedIn) return;
  settling = true;
  try {
    await NET.flush().catch(() => {}); // 伺服器要先看到存檔裡做完了
    const r = await NET.call("casino", { act: "taskChips" });
    if (r && r.got > 0) { snd("coin"); note(`Yuga Bot 撥給你 ${r.got.toLocaleString("en-US")} 籌碼（每日任務、每週積分）`, "good", 6000); }
    else if (r && r.short && !quiet) note("博物館資金現在吃緊，籌碼晚點再領（不會不見）。");
    if (r && typeof r.chips === "number") setChips(r.chips);
  } catch (e) { /* 下次再領 */ }
  finally { settling = false; }
}
// 「你看懂了」壹張壹張來，按了才換下壹張（翊文 11-09：「看懂會說你看懂了什麼」）。
// 載入存檔時就會集齊，那時還在標題畫面，要等進到遊戲才跳，不然玩家看不到
var cards = [], carding = false;
async function showCards() {
  if (carding || !cards.length || UI.screen === "title") return;
  carding = true;
  try { while (cards.length) await understoodCard(cards.shift()); }
  finally { carding = false; }
}
function flushEvents() {
  ticking = false;
  const ev = queue; queue = [];
  const W = curWeek();
  if (!W) return;
  ev.forEach(e => {
    if (e.type === "storyBook") {
      const l = lineById(W, e.book.line);
      note(`書架多了壹本：〈${e.book.title}〉（圖書館的「${shelfName(shelfTabOf(l))}」）`, "good", 7000);
    } else if (e.type === "storyTask") {
      snd("bell");
      note(`任務完成：${taskText(e.task, W)}。到「任務板」領獎勵。`, "good", 0, PANELS.today ? { label: "打開任務板", run: () => PANELS.today() } : undefined);
    } else if (e.type === "storySpot") {
      snd("unlock");
      const r = claimSpot(P, W, e.room.id, todayStr());
      note(`找到了：${e.room.title}${r.ok && rewardText(r.reward) ? `　${rewardText(r.reward)}` : ""}${r.ok && r.grown ? `（${r.grown.skill} ${r.grown.before} → ${r.grown.after}）` : ""}`, "good");
      if (r.ok && r.reward.items.length) itemsFlow(r.reward.items);
      updateStatus();
    }
  });
  persist();
}
// 《看懂的事》的「這些週看懂的」：已經看懂的、快看懂的（只有拿到部分線索才列，不給 text）。圖書館的書用（shared/story/clues.js）
export function weekUnderstood() { return P && !isFree(P) ? understandView(P, STORY_LIB, todayStr()) : { done: [], near: [], keeps: [] }; }
// 選單裡「每週劇情」的數字：可以領的獎勵（有新的劇情線、下一步只亮小點）
function claimables(W) {
  if (!W || W.past) return 0;
  let n = unclaimed(P, W).length;
  W.days.forEach(d => { if (dayBonusState(P, W, d.n) === "ready") n++; });
  if (weekBonusState(P, W) === "ready") n++;
  const cv = CAS_WK.view; // 賭場收藏集滿了、週章還沒領（伺服器給的進度，拿到過才知道）
  if (cv && cv.week === W.label && cv.done && !cv.claimed && weekCasino(W)) n++;
  return n;
}
function menuBadge(W) {
  const el = document.querySelector(".md-story");
  if (!el) return;
  const n = claimables(W), fresh = linesNow(W).some(l => l.fresh);
  const b = el.querySelector(".md-badge");
  const t = n ? `${n} 個可以領` : fresh ? "有新的下壹步" : "";
  if (b && b.textContent !== t) b.textContent = t;
  el.classList.toggle("has-badge", !!t);
}
// 狀態列的「追蹤」那一行（點了走過去）
// 房間裡的『這裡有任務』小橫幅（11-20，任務入口重新規劃）：進了有今天任務能做的房間，頂上出壹條；做完換成『完成 +N 分・回任務板』；可以關（這個房間這個狀態今天不再出）
// 今天某位交代人交代的任務那壹句：還沒做完說 says、做完了說 done（台詞照內容檔）。沒有就 null（餐車的堂主字條、房間小橫幅用）
export function giverTaskLine(giver, room) { // room：說話的地方（賭場 "casino"）；壹位交代人壹天有兩個任務時，挑現在該說的那壹句（shared/story/core.js 的 giverPick）
  const W = on() ? curWeek() : null; if (!W || W.past) return null;
  const d = todayOf(W); if (!d) return null;
  const g = giverPick(d.daily, giver, t => taskDone(P, t), room, W); if (!g) return null;
  return { text: g.text, done: g.done, name: giverName(giver), id: g.task.id };
}
const RT_SKIP = {}; // 關掉的：「房間|狀態」→ 今天的日期
function roomTaskBar() {
  let el = document.getElementById("rtk");
  const hide = () => { if (el) el.hidden = true; };
  const W = on() ? curWeek() : null, room = UI.screen, d = W ? todayOf(W) : null;
  if (!W || W.past || !d || !room || room === "lobby" || UI.screen === "title") { hide(); return; }
  const mine = d.daily.concat(W.weekly).filter(t => { const g = taskGo(t, W); return g && g.room === room; });
  const pend = mine.filter(t => !taskDone(P, t)), got = mine.filter(t => taskDone(P, t) && !((storyState(P).tasks[t.id] || {}).claimed));
  const state = pend.length ? "todo" : got.length ? "done" : "";
  const day = todayStr();
  if (!state || RT_SKIP[room + "|" + state] === day) { hide(); return; }
  if (!el) {
    el = h("div", { id: "rtk", class: "rtk", role: "status" });
    document.body.append(el);
  }
  const t = pend[0] || got[0], n = taskCount(P, W, t), tgt = taskTarget(t, W);
  // 字拆兩段：前段太長時用「…」收，後段（進度、還有幾個）一定排得出來（手機只排一行，12-18）
  const head = pend.length ? `這裡有任務：${taskText(t, W)}` : `完成 +${taskPts(t) || 0} 分${got.length > 1 ? `（共 ${got.length} 個）` : ""}・到任務板領獎勵`;
  const tail = pend.length ? `（${n}／${tgt}）${pend.length > 1 ? `　還有 ${pend.length - 1} 個` : ""}` : "";
  const text = head + tail;
  const gl = t.giver && t.says && t.giver !== "yuga" ? `${giverName(t.giver)}：${state === "done" && t.done ? t.done : t.says}` : "", gid = gl ? t.giver : ""; // 交代人在這個房間多說壹句（Yuga 的話荷官在賭場自己說）
  const key = state + "|" + text + "|" + gl;
  if (el.dataset.k !== key || el.dataset.room !== room) {
    el.dataset.k = key; el.dataset.room = room;
    el.className = "rtk " + state;
    el.replaceChildren(
      h("button", { type: "button", class: "rtk-main", onClick: () => PANELS.today && PANELS.today() }, icon(state === "done" ? "check" : "scroll"), h("span", { class: "rtk-col" }, h("span", { class: "rtk-t" }, h("span", { class: "rtk-h" }, head), tail ? h("span", { class: "rtk-n" }, tail) : null), gl ? h("small", { class: "rtk-g" }, giverTap(h("b", null, giverName(gid)), gid), gl.slice(giverName(gid).length)) : null), h("span", { class: "rtk-go", "aria-hidden": "true" }, "任務板 →")),
      h("button", { type: "button", class: "rtk-x", "aria-label": "先關掉這條", title: "先關掉", onClick: () => { RT_SKIP[room + "|" + state] = day; el.hidden = true; } }, icon("close")));
  }
  el.hidden = false;
}
export function trackBar() {
  const el = document.getElementById("st-follow");
  if (!el) return;
  const W = on() ? curWeek() : null;
  const l = W ? linesNow(W).find(x => x.tracked) : null;
  if (!l || !l.next) { el.hidden = true; return; }
  const txt = `追蹤：${l.next.text}`;
  if (el.dataset.t !== txt) {
    el.dataset.t = txt;
    el.replaceChildren(icon("sparkle"), h("span", { class: "st-follow-t" }, txt));
    el.title = `〈${l.name}〉的下壹步：${l.next.text}${l.next.room || l.next.panel ? "（點了過去）" : ""}`;
    el.setAttribute("aria-label", el.title);
  }
  el.onclick = () => goStep(l.next);
  el.hidden = false;
}

// ---------- 領獎勵：拿到的東西可以「馬上使用」 ----------
function claimFlow(r, after) {
  if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
  snd("coin");
  note(`領到了：${rewardText(r.reward)}`, "good");
  updateStatus(); persist();
  if (r.reward.items && r.reward.items.length) itemsFlow(r.reward.items, after);
  else if (after) after();
}
function itemsFlow(ids, after) {
  const m = miniLayer("拿到了", "可以馬上使用，也可以先收著（收著的在館友證的「背包」，選單也打得開）。");
  m.layer.classList.add("sp-top");
  const close = () => { m.close(); if (after) after(); };
  const list = h("div", { class: "sp-gotlist" });
  const draw = () => list.replaceChildren(...ids.map((id, i) => {
    const can = itemUsable(P, id), used = list.dataset["u" + i];
    return h("div", { class: "sp-got" }, h("b", null, itemName(id)), h("small", null, itemDesc(id)),
      used ? h("span", { class: "sp-used" }, icon("check"), " ", used)
        : can.ok ? btn("馬上使用", () => { const u = useStoryItem(P, id); if (!u.ok) { note(u.reason, "bad"); return; } snd("unlock"); list.dataset["u" + i] = u.text; note(`用了${itemName(id)}：${u.text}`, "good"); updateStatus(); persist(); draw(); }, "primary small")
          : h("span", { class: "sp-keep" }, can.reason));
  }));
  draw();
  m.card.append(list, btn("收著，關掉", close, "ghost"));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) close(); });
  m.card.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  const f = m.card.querySelector(".btn"); if (f) f.focus();
}

// ---------- 「每週劇情」面板 ----------
const SP_TABS = [["week", "本週"], ["lines", "劇情線"], ["case", "疑點簿"], ["review", "劇情回顧"]];
export function openStory(o = {}) {
  if (!P) return;
  if (isFree(P)) { note("每週劇情在挑戰模式裡。"); return; }
  const m = overlay("nb-story", "每週劇情", "每週劇情和劇情線", "book");
  let tab = SP_TABS.some(t => t[0] === o.tab) ? o.tab : "week", drawn = ""; // drawn：上壹次畫的是哪壹頁
  const draw = () => {
    storyTick();
    const W = curWeek(), S = storyState(P);
    const lines = W ? linesNow(W) : [];
    const dots = { week: claimables(W) > 0, lines: lines.some(l => l.fresh) };
    m.setTop([h("span", { class: "sp-stamps", title: ["週章怎麼拿："].concat(stampHow()).join("\n") }, cicon("stamp"), ` 週章 ${S.stamps} 枚`), PANELS.shop ? btn([cicon("shop"), " 兌換所"], () => PANELS.shop(), "primary small sp-shop") : null]);
    const tabs = h("div", { class: "nb-tabs", role: "tablist", "aria-label": "每週劇情" }, SP_TABS.map(([id, name]) =>
      h("button", { type: "button", role: "tab", "aria-selected": String(id === tab), class: "nb-tab" + (id === tab ? " on" : ""), onClick: () => { tab = id; draw(); } },
        name, dots[id] ? h("span", { class: "nb-dot", "aria-label": id === "week" ? "有獎勵可以領" : "有新的下壹步" }) : null)));
    const body = tab === "week" ? weekPane(W, draw, m) : tab === "lines" ? linesPane(W, lines, draw, m) : tab === "case" ? casePane() : reviewPane(m);
    const swap = () => m.surface.replaceChildren(tabs, h("div", { class: "sp-body" }, body));
    if (drawn === tab) keepScroll(m.surface, swap); else swap(); // 同壹頁重畫（領獎勵、用東西）停在原本的地方，換頁才從最上面開始
    drawn = tab;
    if (tab === "lines") markLinesSeen(P, lines);
    persist();
  };
  draw();
  snd("flip");
}
const sec = (title, ...kids) => h("section", { class: "sp-sec" }, h("h3", null, title), ...kids);
// 疑點簿：只列問題和出處，不解釋（典藏冊「書和看懂的事」那頁也放這壹份，ui_pass.js，決定 0058）
const CB_KIND = { book: "書", room: "房間", work: "畫" };
export function casePane() {
  const v = casebookView(P, STORY_LIB, todayStr());
  if (!v.weeks.length) return h("p", { class: "nb-empty" }, "疑點簿還是空的。讀書、看今日特展、走地下收藏庫的時候，有些地方會讓你多看壹眼。");
  return [h("p", { class: "sp-note cb-lead" }, "這裡記每週的問題，和你在哪裡多看了壹眼。那壹週過完，會寫下這週弄清楚了什麼、還剩什麼沒解開。"),
    v.weeks.map(w => sec(`〈${w.title || w.week}〉${w.now ? "・這週" : ""}`,
      w.question ? h("p", { class: "cb-q" }, w.question) : null,
      w.answer ? h("div", { class: "cb-ans" }, h("b", null, "這週弄清楚的"), h("p", null, ptNode(w.answer))) : null, // 11-16：過完的週寫結論
      w.got.length ? h("ul", { class: "cb-list" }, w.got.map(g => h("li", null, h("span", { class: "cb-kind" }, CB_KIND[g.kind] || "書"), h("b", null, g.title ? `〈${g.title}〉` : "沒有名字的地方"), h("small", null, `第 ${g.day} 天`))))
        : h("p", { class: "sp-note" }, "還沒有多看壹眼的地方。"),
      w.left ? h("p", { class: "sp-note" }, `這週還有 ${w.left} 個地方，你還沒留意到。`) : null)),
    v.near.length ? sec("快要想通的", v.near.map(x => h("p", { class: "uk-near" }, `有件事快看懂了：還差 ${x.left} 條。`, x.hint ? h("span", { class: "uk-hint" }, ptNode(x.hint)) : null))) : null];
}
function taskRow(W, t, draw, m) {
  const S = storyState(P), st = S.tasks[t.id] || {}, n = taskCount(P, W, t), tgt = taskTarget(t, W);
  const r = Object.assign({}, t.reward, { stamps: t.weekly ? NUM.story.stampPerTask : 0 });
  const where = taskGo(t, W);
  return taskCard({ t, sayText: t.giver && t.says ? (taskDone(P, t) && t.done ? t.done : t.says) : null, text: taskText(t, W), kindIcon: TASK_ICON[t.kind], pts: t.weekly ? 0 : taskPts(t), n, tgt, reward: r, state: st.claimed ? "claimed" : st.done ? "done" : "todo",
    words: t.weekly && t.words ? ptMark(t.words) : null, where, past: W.past, onGo: () => { m.close(); goStep(where); }, onClaim: () => { const r = claimTask(P, W, t.id, todayStr()); if (r && r.ok && t.giver && ADDONS.giverTaskDone) ADDONS.giverTaskDone(t.giver); claimFlow(r, draw); } });
}
export function storyTodayNodes(m, draw) {
  if (!on()) return null;
  const W = curWeek(); if (!W) return null;
  const x = storyTaskSections(W, draw, m);
  return x.daily || x.weekly ? h("div", { class: "td-story" }, x.daily, x.weekly, x.old) : null;
}
function bonusRow(text, state, reward, claim) {
  return h("li", { class: "sp-task sp-bonus" + (state === "claimed" ? " claimed" : "") },
    h("span", { class: "sp-check", "aria-hidden": "true" }, icon("star")),
    h("span", { class: "sp-t-main" }, h("span", { class: "sp-t-text" }, text), h("small", { class: "sp-t-r" }, rewardText(reward))),
    h("span", { class: "sp-t-n" }),
    state === "claimed" ? h("span", { class: "sp-claimed" }, icon("check"), " 領過了") : state === "ready" ? btn("領獎勵", claim, "primary small") : h("span", { class: "sp-wait" }, state === "late" ? "補做的沒有" : "還沒"));
}
// 每週活躍積分：今天幾分、這週幾分、里程碑（決定 0146）
function ptsBox(W, S, d, draw) {
  const C = NUM.story.pts, wk = weekPts(S, W), td = dayPts(S, d), ms = milesView(P, W);
  const claim = v => {
    const r = claimMile(P, W, v.at, todayStr());
    if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
    claimBurst(`${v.at} 分的獎勵`, milesText(v) + (r.pocket && r.pocket.id ? `、${pocketName(r.pocket.id)}（地下用）` : ""));
    claimFlow(r, draw);
    if (r.chips || r.box) setTimeout(() => settleChips(), 600);
  };
  return h("div", null, ptsPanel({ td, cap: C.dayCap, wk, goal: C.goal, ms, milesText, onClaim: claim }),
    h("p", { class: "sp-note" }, `每週拿到 ${C.goal} 分是大獎；300 分先領壹半。籌碼從博物館資金出：賭場、銀行、餐車、參觀、送佩佩這幾個任務，做完各給 ${C.taskChip.toLocaleString("en-US")}（壹天最多 ${C.taskChipDay} 個）。`));
}
// 任務板用（ui_today.js）：今天的每日任務（含積分板）、每週任務、補做。11-20 從 weekPane 搬出來，劇情面板只留壹行連結
export function storyTaskSections(W, draw, m) {
  const S = storyState(P), d = todayOf(W), today = todayStr();
  if (!d) return { daily: null, weekly: null, old: null };
  const pdNew = d && ptsDay(d), bonusText = x => ptsDay(x) ? `拿滿 ${NUM.story.pts.dayCap} 分，多壹份` : "3 個都做完，多壹份";
  const daily = d ? sec(`今天的每日任務（第 ${d.n} 天）`, pdNew ? ptsBox(W, S, d, draw) : null, h("ul", { class: "sp-tasks" }, d.daily.map(t => taskRow(W, t, draw, m)),
    bonusRow(bonusText(d), dayBonusState(P, W, d.n), d.dailyBonus, () => claimFlow(claimDayBonus(P, W, d.n, today), draw))),
    h("p", { class: "sp-note" }, pdNew ? `每個任務有積分，壹天最多算 ${NUM.story.pts.dayCap} 分，挑自己想做的。前幾天沒做的這週裡都可以補做，同壹件事做壹次只算壹天，今天的先算；積分算在那壹天。「多壹份」只給當天拿滿的。` : "前幾天沒做的，這週裡都可以補做，獎勵照領。「3 個都做完，多壹份」只給當天做完的。")) : null;
  const wbr = Object.assign({}, W.weeklyBonus, { stamps: (W.weeklyBonus.stamps || 0) + NUM.story.stampAllBonus });
  const weekly = sec("每週任務", h("ul", { class: "sp-tasks" }, W.weekly.map(t => taskRow(W, t, draw, m)),
    bonusRow("5 個都做完：這週限定的那份", weekBonusState(P, W), wbr, () => claimFlow(claimWeekBonus(P, W, today), draw))),
    h("p", { class: "sp-note" }, `每週任務做完壹個拿 ${NUM.story.stampPerTask} 枚週章，全部做完再多 ${NUM.story.stampAllBonus} 枚。週章會存起來，可以到兌換所換裝備、提升技能。`));
  // 前幾天的每日任務：沒做的可以補做，做完沒領的可以領（決定 0060）。全部領過的那天不列
  // 12-11 翊文（玩家：「為什麼感覺每日任務有 2、3 日」）：積分制壹天 6 個加起來超過上限，本來就做不完，前幾天永遠清不掉、越到週末越長。
  //   改成：那天已經拿滿積分，沒做的就不列（只剩做完沒領的）；整段預設收成壹行，點開才看。
  const open = t => !(S.tasks[t.id] && S.tasks[t.id].claimed);
  const full = x => ptsDay(x) && dayPts(S, x) >= NUM.story.pts.dayCap;
  const left = x => x.daily.filter(open).filter(t => !full(x) || taskDone(P, t));
  const back = W.days.filter(x => x.n < W.dayNo && (left(x).length || dayBonusState(P, W, x.n) === "ready"));
  const backN = back.reduce((a, x) => a + left(x).length, 0);
  const old = back.length ? sec("前幾天的每日任務（可以補做）", h("details", { class: "sp-back", open: backOpen, onToggle: e => { backOpen = e.currentTarget.open; } }, h("summary", null, backN ? `還有 ${backN} 個可以補做或領，點開看` : "有獎勵可以領，點開看"), back.map(x => [h("h4", { class: "sp-day-h" }, `第 ${x.n} 天`),
    h("ul", { class: "sp-tasks" }, left(x).map(t => taskRow(W, t, draw, m)),
      bonusRow(ptsDay(x) ? `當天拿滿 ${NUM.story.pts.dayCap} 分，多壹份` : "3 個都在當天做完，多壹份", dayBonusState(P, W, x.n), x.dailyBonus, () => claimFlow(claimDayBonus(P, W, x.n, today), draw)))]),
    h("p", { class: "sp-note" }, "要補前幾天的，同壹件事再做壹次（做壹次只算壹天，今天的先算）。補做的獎勵照領、書照樣解開；每週任務的「每日任務全部做完」只算當天做完的天。那天已經拿滿積分的，沒做的不再列。"))) : null;
  return { daily, weekly, old };
}
// 背包裡能用的道具（館友證的「背包」頁用，ui_pass.js；12-12 從每週劇情搬過去）：list 是 passBag(P).list，用完叫 draw 重畫
export function bagRows(list, draw) {
  return h("ul", { class: "sp-bag" }, list.map(({ id, n }) => {
    const can = itemUsable(P, id);
    return h("li", null, h("b", null, `${itemName(id)} ×${n}`), h("small", null, itemDesc(id)),
      can.ok ? btn("使用", () => { const u = useStoryItem(P, id); if (!u.ok) { note(u.reason, "bad"); return; } snd("unlock"); note(`用了${itemName(id)}：${u.text}`, "good"); updateStatus(); persist(); draw(); }, "small") : h("span", { class: "sp-keep" }, can.reason));
  }));
}
function weekPane(W, draw, m) {
  if (!W) return h("p", { class: "nb-empty" }, "這週還沒有地下收藏庫的劇情。");
  const S = storyState(P), d = todayOf(W), today = todayStr();
  const head = h("div", { class: "sp-head" },
    h("p", { class: "sp-kicker" }, `本週地下收藏庫・第 ${W.dayNo} 天／7 天・這週還剩 ${weekLeftText(nowMs(), W.start)}`),
    h("h2", null, `〈${W.title}〉`), W.summary.map(s => h("p", null, ptMark(s))),
    d && d.recap ? h("p", { class: "sp-question sp-recap" }, h("span", null, "前情"), d.recap) : null,
    W.question ? h("p", { class: "sp-question" }, h("span", null, "本週疑點"), W.question) : null,
    h("div", { class: "sp-go" }, btn([icon("book"), " 圖書館的書架"], () => { m.close(); go("origin", { tab: "weekly" }); }, "small"),
      d && d.show ? btn([icon("gallery"), ` 今日特展：${d.show.title}`], () => { m.close(); go("gallery", { show: true }); }, "small") : null,
      btn([icon("stairs"), " 地下收藏庫"], () => { m.close(); navTo("cellar"); }, "small")));
  const events = eventListBox(W.events);
  const cdef = weekCasino(W), casino = cdef ? weekBox(cdef, todayStr(), { after: draw }) : null; // 賭場的每週收藏（決定 0042）
  const anomaly = W.anomaly ? sec("本週異狀", h("div", { class: "sp-anomaly" }, h("b", null, W.anomaly.title), W.anomaly.text.map(s => h("p", null, ptMark(s))))) : null;
  const taskLink = sec("每日任務和每週任務", h("p", { class: "sp-note" }, "任務搬到「任務板」了：今天的積分、交代的人、每日和每週任務、補做都在那裡。"), btn([icon("calendar"), " 打開任務板"], () => { m.close(); if (PANELS.today) PANELS.today(); }, "primary small"));
  const bagSec = sec("背包", h("p", { class: "sp-note" }, "背包搬到「館友證」了：技能書、急救箱、材料都在那裡用，選單也打得開。"), btn([icon("bag"), " 打開背包"], () => { m.close(); if (PANELS.pass) PANELS.pass({ tab: "deco" }); }, "small"));
  return [head, events, anomaly, casino, taskLink, bagSec];
}
function lineCard(l, draw, m) {
  return h("li", { class: "sp-line" + (l.done ? " done" : "") + (l.tracked ? " tracked" : "") },
    h("div", { class: "sp-l-head" }, h("span", { class: "sp-l-kind" }, l.kindText), h("b", null, l.name), l.fresh ? h("span", { class: "nb-dot", "aria-label": "新的下壹步" }) : null),
    h("p", { class: "sp-l-prog" }, l.kind === "casino" ? `收到了 ${l.read}／${l.books} 件` : `讀了 ${l.read}／${l.books} 本`, l.kind === "main" || l.kind === "season" || l.kind === "casino" ? null : `・${l.done ? "走完了" : `第 ${Math.min(7, curWeek() ? curWeek().dayNo : 7)} 天／7 天`}`),
    l.next ? h("p", { class: "sp-l-next" }, h("span", null, "下壹步："), h("b", null, l.next.text)) : h("p", { class: "sp-l-next" }, l.done ? (l.kind === "casino" ? "這週的都收齊了。東西在賭場的「本週收藏」看得到。" : "這條線走完了，收進「劇情回顧」。") : ""),
    h("div", { class: "sp-l-act" },
      l.next && (l.next.room || l.next.panel) && !l.done ? btn(["前往 ", h("span", { "aria-hidden": "true" }, "→")], () => { m.close(); goStep(l.next); }, "primary small") : null,
      !l.done ? btn(l.tracked ? "不追蹤了" : "追蹤這條", () => { trackLine(P, l.id); persist(); trackBar(); draw(); }, l.tracked ? "ghost small" : "small") : null));
}
function linesPane(W, lines, draw, m) {
  if (!W || !lines.length) return h("p", { class: "nb-empty" }, "現在沒有進行中的劇情線。");
  return [h("p", { class: "sp-note sp-lines-help" }, "每條線寫著讀到哪、下壹步去哪裡。追蹤壹條，大廳和狀態列會寫它的下壹步，點了直接過去。"),
    h("ul", { class: "sp-lines" }, lines.map(l => lineCard(l, draw, m)))];
}
function reviewPane(m) {
  const past = storyPastWeeks(STORY_LIB, todayStr(), P), oldSeasons = seasonLines(P, allWeeks()).filter(l => l.done).reverse(); // 換季之後舊的季節線也收在這裡
  const W = curWeek(), nowDone = W ? storyLines(P, W).filter(l => l.done) : []; // 這週就走完的（週日讀完結局）：先列出來，不用等到下週
  if (!past.length && !oldSeasons.length && !nowDone.length) return h("p", { class: "nb-empty" }, "走完的劇情線會收在這裡，隨時可以回去重讀。這週的線要到週日才會走完。");
  return h("ul", { class: "sp-review" }, nowDone.map(l => h("li", null, h("span", { class: "sp-l-kind" }, `本週・${W.label}`), h("b", null, `〈${l.name}〉`), h("small", null, `讀了 ${l.read}／${l.books} 本`),
    btn("到書架看", () => { m.close(); go("origin", { tab: "weekly", week: W.label }); }, "small"))), oldSeasons.map(l => h("li", null, h("span", { class: "sp-l-kind" }, l.kindText), h("b", null, `〈${l.name}〉`), h("small", null, `讀了 ${l.read}／${l.books} 本`),
    btn("到書架看", () => { m.close(); go("origin", { tab: "season" }); }, "small"))), past.map(w => {
    const lines = storyLines(P, w);
    const read = w.books.filter(b => bookState(P, w, b) === "read").length, all = shownBooks(w).length;
    return h("li", null, h("span", { class: "sp-l-kind" }, `${seasonName(seasonOf(w.label))}・${w.label}`), h("b", null, `〈${w.title}〉`),
      h("small", null, `${lines.map(l => l.name).join("、")}・讀了 ${read}／${all} 本`),
      btn("到書架看", () => { m.close(); go("origin", { tab: "weekly", week: w.label }); }, "small"));
  }));
}

// ---------- 「今天」清單（ui_today.js）要的 ----------
// 今天的每日任務壹條壹條（文字、做了沒、領了沒、進度、前往哪裡、Yuga Bot 交代的話）、每週任務做了幾個、可以領的獎勵。自由模式、沒有這週的劇情回 null
export function storyToday() {
  if (!on()) return null;
  const W = curWeek();
  if (!W) return null;
  const S = storyState(P), d = todayOf(W);
  const row = t => ({ id: t.id, text: taskText(t, W), done: taskDone(P, t), claimed: !!(S.tasks[t.id] && S.tasks[t.id].claimed), n: taskCount(P, W, t), tgt: taskTarget(t, W),
    go: W.past ? null : taskGo(t, W), yuga: t.giver === "yuga" && t.says ? t.says : "" });
  const gt = d ? d.daily.find(t => t.giver && t.says && !taskDone(P, t)) || d.daily.find(t => t.giver && t.says) : null; // 今天第壹個有交代人的任務（大廳小牌放頭像和壹句話）
  return { pts: d && ptsDay(d) ? { td: dayPts(S, d), cap: NUM.story.pts.dayCap, wk: weekPts(S, W), goal: NUM.story.pts.goal } : null,
    giver: gt ? { id: gt.giver, name: giverName(gt.giver), says: gt.says } : null, dailyLeft: d ? d.daily.filter(t => !taskDone(P, t)).length : 0, dailyN: d ? d.daily.length : 0,
    title: W.title, daily: (d ? d.daily : []).map(row), weekly: [W.weekly.filter(t => taskDone(P, t)).length, W.weekly.length], claim: claimables(W) };
}

// ---------- 大廳總覽（ui_hub.js）裡的那壹列：標題、剩幾天、劇情線的下壹步、按鈕。任務的數字在總覽的格子裡，這裡不重複 ----------
export function storyHub() {
  if (!on()) return null;
  const W = curWeek();
  if (!W) return null;
  const d = todayOf(W), lines = linesNow(W);
  const tracked = lines.find(l => l.tracked) || null, show = tracked || lines.find(l => l.next && !l.next.wait) || null;
  const fresh = lines.some(l => l.fresh);
  const pending = claimables(W) > 0 || fresh || (d ? d.daily : []).concat(W.weekly).some(t => !taskDone(P, t));
  return h("div", { class: "hub-row hub-story" },
    h("span", { class: "hst-head" }, h("small", null, icon("book"), `本週地下收藏庫・第 ${W.dayNo} 天・還剩 ${weekLeftText(nowMs(), W.start)}`),
      h("b", null, `〈${W.title}〉`, fresh ? h("span", { class: "nb-dot", "aria-label": "有新的下壹步" }) : null)),
    show && show.next ? h("button", { type: "button", class: "sl-track", onClick: () => goStep(show.next) }, icon("sparkle"),
      h("span", null, `${tracked ? "追蹤" : "劇情線"}〈${show.name}〉：`, h("b", null, show.next.text)), show.next.room || show.next.panel ? h("span", { class: "sl-arrow", "aria-hidden": "true" }, "→") : null) : null,
    h("div", { class: "hst-btns" }, btn("每週劇情", () => openStory(), "primary small" + (pending ? " sl-nudge" : "")), btn("劇情線", () => openStory({ tab: "lines" }), "small"), PANELS.shop ? btn("兌換所", () => PANELS.shop(), "small") : null));
}

// ---------- 大廳的小卡（有總覽之後大廳不放了；留著給沒有總覽的情況） ----------
export function storyLobby() {
  if (!on()) return null;
  const W = curWeek();
  if (!W) return null;
  const S = storyState(P), d = todayOf(W), lines = linesNow(W);
  const tracked = lines.find(l => l.tracked) || null, show = tracked || lines.find(l => l.next && !l.next.wait) || null;
  const n = claimables(W), fresh = lines.some(l => l.fresh);
  const chip = (t, cls) => h("span", { class: "sl-chip" + (cls ? " " + cls : "") }, t);
  // 還有事做就每幾秒閃一下（翊文 11-09：「劇情按鈕可以幾秒閃一下，提示大家要來按嗎」）：獎勵、新的下壹步、任務沒做完。全做完就不閃
  const pending = n > 0 || fresh || (d ? d.daily : []).concat(W.weekly).some(t => !taskDone(P, t));
  const card = h("section", { class: "story-lobby", "aria-label": "本週地下收藏庫" },
    h("div", { class: "sl-head" }, h("span", { class: "sl-tag" }, icon("book"), " 本週地下收藏庫"), h("b", { class: "sl-title" }, `〈${W.title}〉`),
      h("span", { class: "sl-left" }, `第 ${W.dayNo} 天・這週還剩 ${weekLeftText(nowMs(), W.start)}`), fresh ? h("span", { class: "nb-dot", "aria-label": "有新的下壹步" }) : null),
    h("div", { class: "sl-stats" }, chip(`每日任務 ${d ? d.daily.filter(t => taskDone(P, t)).length : 0}／${d ? d.daily.length : 0}`), chip(`每週任務 ${W.weekly.filter(t => taskDone(P, t)).length}／${W.weekly.length}`),
      chip(`週章 ${S.stamps} 枚`), n ? chip(`${n} 個獎勵可以領`, "hot") : null),
    show && show.next ? h("button", { type: "button", class: "sl-track", onClick: () => goStep(show.next) }, icon("sparkle"),
      h("span", null, `${tracked ? "追蹤" : "劇情線"}〈${show.name}〉：`, h("b", null, show.next.text)), show.next.room || show.next.panel ? h("span", { class: "sl-arrow", "aria-hidden": "true" }, "→") : null) : null,
    h("div", { class: "sl-btns" }, btn("打開每週劇情", () => openStory(), "primary small" + (pending ? " sl-nudge" : "")), btn("劇情線", () => openStory({ tab: "lines" }), "small"), PANELS.shop ? btn("兌換所", () => PANELS.shop(), "small") : null));
  return card;
}

// ---------- 圖書館：書架的頁籤 ----------
export const ORIGIN_TABS = [["shelf", "館藏"], ["forbidden", "禁書"], ["mainline", "主線"], ["map", "地圖"], ["weekly", "每週劇情"], ["season", "季節與節日"], ["curate", "策展"], ["guestbook", "旅客留言簿"], ["talk", "交談紀錄"]]; // 策展：主題展的手記（決定 0035，ui_themeshow.js）
const shelfName = id => (ORIGIN_TABS.find(t => t[0] === id) || [id, id])[1];
// 全部的週（今天這週＋以前的），舊的在前
let pastCache = { key: null, list: [] };
function allWeeks() {
  const W = curWeek(), today = todayStr(), key = today + "|" + Object.keys((P && P.story && P.story.weeks) || {}).length; // 每次 updateStatus 都會用到（季節線），一天算一次就好
  if (pastCache.key !== key) pastCache = { key, list: storyPastWeeks(STORY_LIB, today, P).reverse() };
  return W ? pastCache.list.concat([W]) : pastCache.list.slice();
}
// 現在看得到的劇情線：這週的＋還在走的季節線（換季之後舊的那條收進劇情回顧）
function linesNow(W) { return W ? storyLines(P, W).concat(seasonLines(P, allWeeks()).filter(l => !l.done), casinoLine(W) || []) : []; }
// 賭場的每週收藏也是一條可以追蹤的線（決定 0042）：下一步是「去賭場做哪件事」，進度是伺服器給的（拿不到就請他去賭場看）
function casinoLine(W) {
  const def = weekCasino(W);
  if (!def || W.past) return null;
  const S = storyState(P), id = "casino:" + W.label, view = CAS_WK.view, v = view && view.week === W.label ? view : null;
  const done = !!(v && v.done && v.claimed), t = done ? "" : wkNextText(def, view, todayStr());
  const first = v ? def.items.find(x => x.date <= todayStr() && !v.got[x.id]) : null;
  const key = done ? "done" : !v ? "view" : v.done ? "claim" : first ? first.id : "";
  return { id, name: def.title || "賭場收藏", kind: "casino", kindText: "賭場收藏", week: W.label, books: casWkBase(def).length, read: wkGotCount(def, view), next: t ? { text: t, panel: "casino", params: { tab: "week" } } : null,
    done, fresh: !done && !!t && S.seen[id] !== key, key, tracked: S.track === id, started: true };
}
const kindOfBook = (w, b) => { const l = lineById(w, b.line); return l ? l.kind : "week"; };
const tabOfBook = (w, b) => shelfTabOf({ kind: kindOfBook(w, b) });
// 這本算不算「新」：剛解開還沒看到的，或這週的書還沒讀
// 11-30 翊文：「每周劇情沒有讀過有新的時不會顯示 新」→ 原本進出圖書館一次「新」就消掉，書明明還沒讀。這週還沒讀的一直標新
function storyFresh(w, b, st, cur) {
  if (st === "locked") return false;
  return isFresh(P, "origin", "story:" + b.id) || (st === "open" && !!cur && w.label === cur.label);
}
// 導覽列、大廳導覽圖的圖書館「新」：這週還沒讀的書有幾本（fresh.js 的 freshRooms 的 extra）
ADDONS.freshExtra = () => {
  const W = on() ? curWeek() : null;
  return { origin: W ? W.books.filter(b => bookState(P, W, b) === "open").length : 0 };
};
// 每個頁籤：幾本（打得開的）、沒讀幾本、有沒有新的
function storyCounts() {
  const out = { mainline: [0, 0, 0], weekly: [0, 0, 0], season: [0, 0, 0], curate: ADDONS.curateCounts ? ADDONS.curateCounts() : [0, 0, 0], map: ADDONS.mapCounts ? ADDONS.mapCounts() : [0, 0, 0] };
  if (!on()) return out;
  const cur = curWeek();
  allWeeks().forEach(w => shownBooks(w).forEach(b => {
    const st = bookState(P, w, b), c = out[tabOfBook(w, b)];
    if (!c || st === "locked") return;
    c[0]++; if (st === "open") c[1]++; if (storyFresh(w, b, st, cur)) c[2]++;
  }));
  return out;
}
// 讀完一本：劇情的頁籤（主線、每週、季節）數字和「新」當場更新，不用等重畫
function refreshTabFresh() {
  const sc = storyCounts();
  ["mainline", "weekly", "season"].forEach(id => {
    const b = document.querySelector(".origin-tabs .tab-" + id), c = sc[id];
    if (!b) return;
    const t = b.querySelector(".tab-c"); if (t) t.textContent = c[1] ? `${c[0]}・${c[1]} 沒讀` : String(c[0]);
    if (!c[2]) b.querySelectorAll(".tab-fresh").forEach(x => x.remove());
  });
}
// counts：館藏、禁書的 [幾本, 沒讀幾本, 新的幾本]（ui_rooms_main.js 算好傳進來）
export function originTabs(tab, counts = {}) {
  const sc = storyCounts();
  // 手機上頁籤排一排、橫著滑（origin.css）：畫好後把選中的那個捲進來，不然選了「交談紀錄」回來會看不到它亮著（12-18）
  requestAnimationFrame(() => { const bar = document.querySelector(".origin-tabs"), on = bar && bar.querySelector(".seg-btn.on"); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - 24); });
  return h("div", { class: "seg big-tabs origin-tabs", role: "tablist", "aria-label": "書架的分類" }, ORIGIN_TABS.map(([id, name]) => {
    const c = counts[id] || sc[id] || [0, 0, 0];
    const b = h("button", { type: "button", role: "tab", "aria-selected": String(id === tab), class: "seg-btn tab-" + id + (id === tab ? " on" : ""), onClick: () => go("origin", { tab: id }, { action: false }) },
      h("span", null, name), h("span", { class: "tab-c", title: `${c[0]} 本，${c[1]} 本還沒讀` }, c[1] ? `${c[0]}・${c[1]} 沒讀` : String(c[0])));
    if (c[2]) b.append(freshTag("tab-fresh"));
    return b;
  }));
}
// 一排書，超過 NUM.story.shelfRow 本就分頁（手機也一樣，不會撐長）
// 架子比較窄、放不下 NUM.story.shelfRow 本時，照量到的寬度少放幾本（11-29：第 8 本被擠到下一層，壓在「這一季」底下看不到）
export function shelfRow(key, label, spines, extra) {
  let per = NUM.story.shelfRow, pages = Math.max(1, Math.ceil(spines.length / per));
  const store = UI.shelfPage || (UI.shelfPage = {});
  let p = Math.min(store[key] || 0, pages - 1);
  const box = h("div", { class: "shelf story-shelf" }, h("span", { class: "shelf-label" }, label));
  const fit = () => {
    const shown = [...box.children].filter(x => x.classList.contains("spine"));
    if (!shown.length || !box.clientWidth) return;
    const cs = getComputedStyle(box), gap = parseFloat(cs.columnGap) || 0;
    const room = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const step = Math.max(...shown.map(x => { const s = getComputedStyle(x); return x.offsetWidth + (parseFloat(s.marginLeft) || 0) + (parseFloat(s.marginRight) || 0); })) + gap;
    const n = Math.max(1, Math.min(NUM.story.shelfRow, Math.floor((room + gap) / step)));
    if (n === per) return;
    const at = p * per;
    per = n; pages = Math.max(1, Math.ceil(spines.length / per)); p = Math.min(Math.floor(at / per), pages - 1);
    draw();
  };
  if (spines.length > 1 && typeof ResizeObserver === "function") new ResizeObserver(() => fit()).observe(box);
  const draw = () => {
    box.replaceChildren(h("span", { class: "shelf-label" }, label), ...(spines.length ? spines.slice(p * per, p * per + per) : [h("p", { class: "shelf-empty" }, extra || "這裡還沒有書。")]),
      pages > 1 ? h("div", { class: "shelf-pager" },
        h("button", { type: "button", class: "shelf-pg-b", "aria-label": "上壹排", disabled: p === 0, onClick: () => { p--; store[key] = p; draw(); } }, icon("arrowLeft"), h("span", { class: "pg-t" }, "上壹排")),
        h("b", { class: "shelf-pg-n" }, `${p + 1}／${pages}`),
        h("button", { type: "button", class: "shelf-pg-b", "aria-label": "下壹排", disabled: p >= pages - 1, onClick: () => { p++; store[key] = p; draw(); } }, h("span", { class: "pg-t" }, "下壹排"), icon("arrowRight"))) : null);
  };
  draw();
  return box;
}
// 等某壹幕演完才有的書（12-18，shared/story/scenes.js）：鎖著時整本不出現（書架、目錄、讀了幾本都不算）
const hiddenBook = (w, b) => !!(b.unlock && b.unlock.type === "scene") && bookState(P, w, b) === "locked";
const shownBooks = w => w.books.filter(b => !hiddenBook(w, b));
function spineFor(w, b, reader) {
  const st = bookState(P, w, b);
  const el = h("button", { type: "button", class: "spine story" + (st === "locked" ? " locked sealed" : "") + (st === "open" ? " lit" : "") + (b.ending ? " ending" : ""),
    "aria-label": st === "locked" ? `還打不開的書。${bookHint(w, b)}` : `〈${b.title}〉${st === "open" ? "（還沒讀）" : ""}` },
  h("span", { class: "spine-t" }, st === "locked" ? "？" : b.spine), st === "locked" ? icon("lock") : null);
  freshMark(el, storyFresh(w, b, st, curWeek()));
  el.addEventListener("click", () => {
    $$(".spine.on").forEach(x => x.classList.remove("on")); el.classList.add("on");
    openStoryBook(w, b, reader, el);
  });
  return el;
}
export function openStoryBook(w, b, reader, el) {
  const st = bookState(P, w, b);
  if (st === "locked") {
    snd("eerie", 1);
    reader.replaceChildren(h("div", { class: "book sealed-book" }, h("h2", { class: "book-title" }, "還打不開的書"), h("p", { class: "book-hint" }, icon("key"), " 怎麼打開"), h("p", { class: "sealed-hint" }, bookHint(w, b)), bookBack(reader)));
    return;
  }
  const l = lineById(w, b.line);
  if (l && l.kind === "main" && b.big) sndFile("impact-boom", 0.55); // 大揭曉的那本（書上寫 big: true）先轟壹聲（11-16 翊文）
  if (l && l.kind === "main") sndFile(["film-reveal", "film-inspiring", "film-sad"][[...b.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 3], 0.45, { duck: true }); // 背景音樂先讓開（11-22）；主線劇情揭露：三首輪流（沒有情緒資料，用書 id 固定分配）（翊文 11-15、11-16）
  bookReader(reader, b.title, b.pages, { onEnd: () => {
    const r = readStoryBook(P, w, b.id, todayStr());
    if (r.first && r.insp) { bookGain(reader, `+${r.insp} 靈感`, "good"); snd("coin"); }
    if (r.first && b.ending) note(`〈${l ? l.name : w.title}〉走完了。`, "good");
    if (el) el.classList.remove("lit");
    // 11-30 翊文：「讀完也要馬上拿掉新」→ 這本的新標記清掉，書背、頁籤上的「新」不等換畫面
    const fb = P.fresh && P.fresh.origin; if (fb && ("story:" + b.id) in fb) fb["story:" + b.id] = false;
    if (el) { el.classList.remove("has-fresh"); el.querySelectorAll(".fresh-tag").forEach(x => x.remove()); el.setAttribute("aria-label", `〈${b.title}〉`); }
    storyTick(); updateStatus(); persist();
    refreshTabFresh();
    const spot = ADDONS.mapOfBook && ADDONS.mapOfBook(b.title), gains = spot && reader.querySelector(".book-gains"); // 讀完：這本寫到的地方，地圖上找得到（12-22）
    if (gains) gains.after(h("button", { type: "button", class: "book-map", onClick: () => { UI.mapAt = spot.id; go("origin", { tab: "map" }, { action: false }); } }, icon("arrowRight"), `在地圖上看：${spot.short || spot.name}`));
  } });
  const book = reader.querySelector(".book");
  if (book) book.insertBefore(h("p", { class: "book-from" }, `${l ? `${LINE_KINDS[l.kind] || ""}〈${l.name}〉・` : ""}${w.label}・第 ${b.day} 天`), (book.querySelector(".book-title") || {}).nextSibling || null);
}
// 照書名找那本書：打得開才回傳「翻開它」的函式（館外地圖的「打開這本」，12-22）
ADDONS.storyOpener = title => {
  for (const w of allWeeks()) for (const b of shownBooks(w)) if (b.title === title && bookState(P, w, b) !== "locked") return () => { go("origin", { tab: tabOfBook(w, b) }, { action: false }); setTimeout(() => { const r = document.querySelector(".reader"); if (r) openStoryBook(w, b, r); }, 60); };
  return null;
};
// 賭場集滿的小故事（決定 0042）：領過週章（P.story.cas）才放上書架，過了那週還是讀得到
function casinoStory(w) {
  const def = weekCasino(w), S = storyState(P);
  return def && S.cas[w.label] && def.reward.story.pages.length ? { def, title: def.reward.story.title || "賭場的小故事", pages: def.reward.story.pages } : null;
}
function openCasinoStory(w, st, reader) {
  bookReader(reader, st.title, st.pages);
  const book = reader.querySelector(".book");
  if (book) book.insertBefore(h("p", { class: "book-from" }, `賭場收藏〈${st.def.title}〉・${w.label}`), (book.querySelector(".book-title") || {}).nextSibling || null);
}
function casinoSpine(w, reader) {
  const st = casinoStory(w);
  if (!st) return null;
  const el = h("button", { type: "button", class: "spine story casino", "aria-label": `賭場收藏的小故事：${st.title}` }, h("span", { class: "spine-t" }, "賭場"));
  el.addEventListener("click", () => { $$(".spine.on").forEach(x => x.classList.remove("on")); el.classList.add("on"); snd("flip"); openCasinoStory(w, st, reader); });
  return el;
}
// 一週（合訂本裡的一冊）：書的清單
function weekVolume(w, reader) {
  const items = shownBooks(w).map(b => {
    const st = bookState(P, w, b);
    return h("li", null, h("button", { type: "button", class: "vol-book" + (st === "open" ? " unread" : ""), onClick: () => openStoryBook(w, b, reader) },
      h("span", null, `第 ${b.day} 天`), h("b", null, st === "locked" ? "（還打不開）" : `〈${b.title}〉`), st === "read" ? icon("check") : null));
  });
  const cst = casinoStory(w);
  if (cst) items.push(h("li", null, h("button", { type: "button", class: "vol-book", onClick: () => openCasinoStory(w, cst, reader) }, h("span", null, "賭場"), h("b", null, `〈${cst.title}〉`))));
  reader.replaceChildren(h("div", { class: "book vol-book-list" }, h("h2", { class: "book-title" }, `〈${w.title}〉`),
    h("p", { class: "book-from" }, `${seasonName(seasonOf(w.label))}・${w.label}（${w.start.slice(5).replace("-", () => "/")} 起）`),
    w.summary.map(s => h("p", { class: "vol-sum" }, ptNode(s))), h("ol", { class: "vol-list" }, items)));
}
function seasonVolume(n, weeks, reader) {
  reader.replaceChildren(h("div", { class: "book vol-book-list" }, h("h2", { class: "book-title" }, `${seasonName(n)}合訂本`),
    h("p", { class: "book-from" }, `${weeks.length} 週。點壹週打開。`),
    h("ol", { class: "vol-list" }, weeks.map(w => h("li", null, h("button", { type: "button", class: "vol-book", onClick: () => weekVolume(w, reader) }, h("span", null, w.label), h("b", null, `〈${w.title}〉`)))))));
}
// 書架：主線、每週劇情、季節與節日（館藏、禁書照舊在 ui_rooms_main.js）
export function storyShelf(tab, reader, params = {}) {
  if (tab === "curate" && ADDONS.curateShelf) return ADDONS.curateShelf(reader, params); // 策展手記（決定 0035）
  if (!on()) return h("div", { class: "shelf story-shelf" }, h("span", { class: "shelf-label" }, shelfName(tab)), h("p", { class: "shelf-empty" }, "每週劇情在挑戰模式裡。"));
  const W = curWeek(), weeks = allWeeks();
  if (params.week) { const w = weeks.find(x => x.label === params.week); if (w) later(() => weekVolume(w, reader), 0); }
  if (tab === "weekly") {
    const cur = W ? shownBooks(W).filter(b => tabOfBook(W, b) === "weekly").map(b => spineFor(W, b, reader)) : [];
    const cs = W ? casinoSpine(W, reader) : null; // 賭場集滿的小故事（領過週章才有）
    if (cs) cur.push(cs);
    const rows = [shelfRow("cur", W ? `本週〈${W.title}〉・第 ${W.dayNo} 天` : "本週", cur, "這週的書，每天 05:00 會多 1～2 本。")];
    const past = weeks.filter(w => w !== W);
    const sNow = W ? seasonOf(W.label) : null;
    const same = past.filter(w => seasonOf(w.label) === sNow).reverse();
    if (same.length) rows.push(shelfRow("season", `這壹季（${seasonName(sNow)}）`, same.map(w => {
      const el = h("button", { type: "button", class: "spine story vol", "aria-label": `${w.label}〈${w.title}〉` }, h("span", { class: "spine-t" }, w.title.slice(0, 6)), h("span", { class: "spine-m" }, w.label.slice(5)));
      el.addEventListener("click", () => { $$(".spine.on").forEach(x => x.classList.remove("on")); el.classList.add("on"); weekVolume(w, reader); });
      return el;
    })));
    const seasons = [...new Set(past.map(w => seasonOf(w.label)).filter(s => s !== sNow))].sort((a, b) => b - a);
    if (seasons.length) rows.push(shelfRow("bound", "合訂本", seasons.map(s => {
      const ws = past.filter(w => seasonOf(w.label) === s);
      const el = h("button", { type: "button", class: "spine story vol bound", "aria-label": `${seasonName(s)}合訂本` }, h("span", { class: "spine-t" }, seasonName(s)), h("span", { class: "spine-m" }, "合訂本"));
      el.addEventListener("click", () => { $$(".spine.on").forEach(x => x.classList.remove("on")); el.classList.add("on"); seasonVolume(s, ws, reader); });
      return el;
    })));
    return rows;
  }
  if (tab === "season") { // 季節線：一條線一排，新的在上面；過了那週還是可以補讀（決定 0037）
    const rows = seasonLines(P, weeks).reverse().map(l => shelfRow("season-" + l.id, `${l.name}${l.done ? "（走完了）" : ""}`, l.list.map(o => spineFor(o.w, o.b, reader))));
    const hol = [];
    weeks.forEach(w => shownBooks(w).forEach(b => { if (kindOfBook(w, b) === "holiday") hol.push(spineFor(w, b, reader)); }));
    if (!rows.length) rows.push(shelfRow("season", "季節", [], "壹年四季各壹條線，大約兩週壹本。第壹本寫好就會放在這裡。"));
    rows.push(shelfRow("holiday", "節日", hol, "節日那週的故事會放在這裡。")); // 節日的書排在季節線下面（11-22 翊文：季節和節日整合在壹塊）
    return rows;
  }
  const list = [];
  weeks.forEach(w => shownBooks(w).forEach(b => { if (kindOfBook(w, b) === "main") list.push(spineFor(w, b, reader)); }));
  return [shelfRow(tab, "主線", list, "地下收藏庫的大謎團，壹章壹本。每週劇情走到主線的時候，這裡會多壹本。")];
}

// ---------- 畫廊：今日特展 ----------
const SHOW_FRESH = day => "show:" + day;
// 今天的特展：標題、幾幅、還有幾幅沒看（大廳的總覽、「新」的標記用）。今天沒有特展就是 null
export function showToday() {
  if (!on()) return null;
  const W = curWeek(), d = W ? todayOf(W) : null;
  if (!d || !d.show) return null;
  const S = storyState(P);
  return { title: d.show.title, total: d.show.works.length, unseen: d.show.works.filter(w => !S.works[w.id]).length };
}
export function galleryTabs(active) {
  const W = on() ? curWeek() : null, d = W ? todayOf(W) : null, show = d && d.show ? d.show : null;
  if (!show && !collectOn() && !auctionOn()) return null;
  const S = show ? storyState(P) : null, unseen = show ? show.works.filter(w => !S.works[w.id]).length : 0;
  const tab = (id, ic, label, onClick, ...more) => h("button", { type: "button", class: "seg-btn" + (active === id ? " on" : ""), "aria-pressed": String(active === id), onClick }, icon(ic), h("span", null, label), ...more);
  return h("div", { class: "seg hall-tabs big-tabs gallery-tabs" },
    tab("main", "gallery", "常設展", () => go("gallery", {}, { action: false })),
    show ? tab("show", "star", `今日特展：${show.title}`, () => go("gallery", { show: true }, { action: false }), unseen ? h("span", { class: "tab-c" }, `${unseen} 幅沒看`) : null, unseen && isFresh(P, "gallery", SHOW_FRESH(todayStr())) ? freshTag("show-fresh") : null) : null,
    collectOn() ? tab("collect", "hall", "我收藏的畫", () => go("gallery", { tab: "collect" }, { action: false })) : null,
    auctionOn() ? tab("auction", "medal", "拍賣", () => go("gallery", { tab: "auction" }, { action: false })) : null,
    // 銀行不是這個廳的頁籤：按了直接進銀行（翊文 11-14：「在畫廊拍賣那邊也加一個頁籤連結到銀行」，跟銀行的「拍賣」頁籤對稱）
    auctionOn() ? tab("bank", "bank", "銀行", () => go("bank", {}, { action: false })) : null);
}
// 畫廊的骨架（介面重塑，翊文 11-14：「畫廊要有好的新介面」）：標題壹行｜頁籤｜左邊壹面牆（畫框排成壹排，左右滑）｜右邊側欄（怎麼看、怪癖的治法）。整頁不捲
// 手機（直拿、橫拿）把側欄收成壹條，點開才看。main、side 是要放進去的元素（null 會被略過）
export function galleryShell(root, active, sub, main, side) {
  root.classList.add("onescreen-room", "gallery-onescreen", "gal-tab-" + active);
  const wall = h("div", { class: "gal-wall" }, ...main.filter(Boolean)), aside = h("aside", { class: "onescreen-side gal-side" }, ...(side || []).filter(Boolean));
  root.append(...[roomHead("畫廊", sub), galleryTabs(active), h("div", { class: "onescreen-main gal-main" }, wall, aside)].filter(Boolean));
  wall.querySelectorAll(".gal-corridor").forEach(fitFrames);
}
// 畫框的寬度跟著畫的比例走（翊文 11-14：高螢幕上框被拉得又高又窄，畫只佔中間壹小塊）：框的高度是牆給的，寬度＝畫的內高×畫的寬高比＋框邊。
// 畫的比例看 svg 的 viewBox；牆的大小變了（轉向、縮放視窗）就重算
function fitFrames(corr) {
  const run = () => {
    if (!corr.isConnected) { if (ro) ro.disconnect(); window.removeEventListener("resize", run); return; }
    corr.querySelectorAll(".frame").forEach(f => {
      const svg = f.querySelector("svg"), vb = svg && svg.viewBox && svg.viewBox.baseVal;
      if (!vb || !vb.width || !vb.height) return;
      const cs = getComputedStyle(f), px = k => parseFloat(cs[k]) || 0;
      const padX = px("borderLeftWidth") + px("borderRightWidth") + px("paddingLeft") + px("paddingRight"), padY = px("borderTopWidth") + px("borderBottomWidth") + px("paddingTop") + px("paddingBottom");
      const innerH = f.getBoundingClientRect().height - padY;
      if (innerH > 0) f.style.width = Math.round(innerH * vb.width / vb.height + padX) + "px";
    });
  };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(run) : null;
  if (ro) ro.observe(corr);
  window.addEventListener("resize", run);
  requestAnimationFrame(run);
}
// 側欄的「怎麼看」：電腦展開，手機收起來（點開 ▾）
export function galleryRules(title, ...lines) {
  const phone = window.innerWidth < 761 || window.innerHeight < 501;
  return h("details", { class: "onescreen-card gal-rules", open: phone ? null : "" }, h("summary", null, h("b", null, title), h("span", { class: "gal-open" }, "點開 ▾"), h("span", { class: "gal-close" }, "收起來 ▴")), ...lines);
}
// 我收藏的畫（藝術市場）
export function galleryCollect(root) {
  artMarketOpen();
  galleryShell(root, "collect", "買下的畫收在這裡，隨時可以賣回館方。",
    [artMarketShelf()],
    [galleryRules("怎麼運作", h("p", null, "畫是避險資產：價錢安安靜靜，不閃、不跳。"), h("p", null, "買下、賣回都在「今日特展」每幅畫的下面；收藏的畫在這裡看，回本還要幾天也寫在這裡。"), h("p", null, `「看畫」：壹幅壹天只領壹次靈感（今日特展看過就不再給），珍藏多 +1、孤品多 +2，全部收藏壹天最多 ${NUM.art.viewInspDay} 點；可怕的畫每次都擲理智，靈感拿滿之後就只看畫、不擲。`))]);
}
// 收藏的畫也能看（翊文 11-14，規劃 2.10b）：viewCollectWork——壹幅壹天壹次靈感（跟今日特展共用）、收藏壹天合計 6 點、可怕的畫每次擲理智，上限滿了只剩文字。找不到畫（那週的畫已經收起來了）就說壹聲
ART_HOOKS.view = id => {
  const weeks = allWeeks();
  let found = null;
  weeks.forEach(W => { const w = W.works && W.works.find(x => x.id === id); if (w && !found) found = [W, w]; });
  if (!found && import.meta.env.DEV) { const W = curWeek(), d = W ? todayOf(W) : null; if (d && d.show && d.show.works[0]) found = [W, d.show.works[0]]; } // 開發的示範資料：拿今天的第壹幅頂
  if (!found) { note("這幅畫已經收進庫房，現在看不到。"); return; }
  const own = P && P.art && P.art.own && P.art.own[id];
  focusWork(found[0], found[1], own ? own.tier || 0 : 0);
};
const aucRule = () => CAS_AUC.rule.replace("{days}", NUM.auction.closeDays).replace("{hour}", NUM.auction.closeHour).replace("{lo}", NUM.auction.floorPct).replace("{hi}", NUM.auction.ceilPct).replace("{fee}", NUM.auction.feePct).replace("{age}", NUM.auction.minAge);
// 拍賣的畫架上放這幅畫的縮圖（ui_art.js 沒有畫的內容，這裡登記壹個）
ART_HOOKS.art = id => { let html = null; allWeeks().forEach(W => { const w = W.works && W.works.find(x => x.id === id); if (w && html == null) html = workArt(w); }); return html; };
// 拍賣（封閉式出價，每幅稀有畫壹場 3 天，玩家也能拍自己的畫，只公開得標價）
export function galleryAuction(root) {
  auctionOpen();
  galleryShell(root, "auction", "封閉式出價：沒有人看得到別人出多少。",
    [ADDONS.casinoBankBox ? ADDONS.casinoBankBox() : null, auctionPane()].filter(Boolean), // 簡易銀行（11-14，ui_casino.js）：出價前不用離開就能看錢、借、存、提
    [galleryRules("拍賣規則", h("p", null, CAS_AUC.sub), h("p", null, aucRule()), h("p", null, "你也可以把收藏裡的畫拿來拍：在「我收藏的畫」按「拿去拍」。"))]);
}
let svgSeq = 0;
function workArt(w) {
  if (w.svg != null) { // 排程畫的新畫：畫面再淨化一次（不能只靠檢查程式）；每次畫都換 id 前綴，同一幅畫兩次也不會撞到
    const r = sanitizeSvg(w.svg, `ws${++svgSeq}-`);
    return r.ok ? r.svg : ART.exhibit("none");
  }
  const shadow = (w.fx || []).includes("shadow");
  if (w.art === "frog") return ART.frog(Object.assign({}, w.pick), { silhouette: shadow, noBg: shadow, failed: w.failed === true }); // failed：掛失敗作（決定 0156，W48 d5）
  return ART.exhibit(w.art, { variant: w.variant || 0 });
}
const frameCls = w => `frame st-frame fr-${w.frame || "gold"} art-${w.svg != null ? "svg" : w.art === "frog" ? "frog" : w.art}` + (w.fx || []).map(f => " fx-" + f).join("");
// 畫廊的「今日特展」頁（SCREENS.gallery 的 params.show）。沒有今日特展就回傳 false（畫廊照常畫）
export function storyShow(root) {
  if (!on()) return false;
  const W = curWeek(), d = todayOf(W);
  if (!d || !d.show) return false;
  const S = storyState(P), show = d.show, today = todayStr();
  artMarketOpen(); // 藝術市場：背景問一次報價，回來再把每幅畫下面的價格畫出來
  const corridor = h("div", { class: "corridor show-corridor gal-corridor", tabindex: "0", "aria-label": "今日特展，可以左右滑動" }, show.works.map(w => h("div", { class: "show-cell" }, workItem(W, w), artMarketRow(w.id))));
  corridor.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { corridor.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  const review = weekReview(W);
  const side = [
    galleryRules("今日特展", h("p", null, icon("star"), ptMark(show.intro)),
      h("p", null, icon("sparkle"), h("span", null, "第壹次看壹幅：", h("b", { class: "em good" }, `+${NUM.story.showInsp[0]}～+${NUM.story.showInsp[1]} 靈感`), `（要擲理智的比較多）。今日特展壹天最多拿 ${NUM.story.showInspDay} 靈感，今天拿了 ${S.showInsp[today] || 0}。`)),
      h("p", null, icon("hourglass"), h("span", null, "明天 05:00 換壹個主題。這週前幾天的畫收在「回顧展」：只能看，不給靈感，補做任務用。"))),
    activeQuirks(P).some(q => q.task === "calm") ? quirkHereBox("calm") : null, // 怪癖的治法是「看壹幅不可怕的畫」（決定 0027）
    review.length ? h("details", { class: "onescreen-card gal-review" }, h("summary", null, h("b", null, W.dayNo >= 7 ? "本週回顧展" : "這週前幾天的畫"), h("span", { class: "gal-open" }, "點開 ▾"), h("span", { class: "gal-close" }, "收起來 ▴")),
      h("div", { class: "corridor show-corridor small" }, review.map(w => workItem(W, w)))) : null];
  galleryShell(root, "show", `今日特展：${show.title}`, [corridor, h("p", { class: "hint gal-hint" }, "用滑鼠滾輪或手指左右滑，點壹幅靠近看。")], side);
  return true;
}
function workItem(W, w) {
  const S = storyState(P), seen = !!S.works[w.id];
  const frame = h("div", { class: frameCls(w), html: workArt(w) + (seen ? "" : '<div class="ex-cover" aria-hidden="true"><span>還沒看過</span></div>') });
  if (!seen) frame.classList.add("covered");
  const cap = h("div", { class: "ex-cap" }, ptNode(w.title, "ex-title"),
    w.san ? h("span", { class: "ex-san", title: `看的時候擲 1～100，擲出 ≤ 你的理智就算成功：${sanWords(w.san)}` }, `理智 ${sanShort(w.san)}`) : null,
    seen ? h("span", { class: "ex-insp" }, icon("check"), " 看過了") : h("span", { class: "ex-new" }, "沒看過"));
  const item = h("button", { type: "button", class: "exhibit show-work", "aria-label": w.title + (seen ? "" : "（還沒看過）") }, frame, cap);
  item.addEventListener("click", () => focusWork(W, w));
  return item;
}
async function focusWork(W, w, tier) { // tier 有給 ＝ 從「我收藏的畫」看（viewCollectWork）；沒給 ＝ 今日特展
  if (UI.busy) return;
  UI.busy = true;
  const host = document.getElementById("room");
  const info = h("div", { class: "focus-info" }), gains = h("div", { class: "focus-gains", "aria-live": "polite" });
  const gain = (t, tone) => gains.append(h("span", { class: "gain-chip " + (tone || "") }, t));
  const closeBtn = btn("回特展", () => close(), "ghost");
  const layer = h("div", { class: "focus-layer", role: "dialog", "aria-label": w.title },
    h("div", { class: "focus-inner" }, h("div", { class: frameCls(w) + " focus-art", html: workArt(w) }), info), h("div", { class: "focus-actions" }, closeBtn));
  let closed = false;
  const onKey = e => { if (e.key === "Escape" && !document.querySelector(".fx-overlay")) close(); };
  const close = () => { if (closed) return; closed = true; layer.remove(); document.removeEventListener("keydown", onKey); UI.busy = false; if (UI.screen === "gallery") rerender(); };
  document.addEventListener("keydown", onKey);
  UI.cleanup.push(() => { if (closed) return; closed = true; document.removeEventListener("keydown", onKey); UI.busy = false; });
  host.append(layer);
  requestAnimationFrame(() => layer.classList.add("in"));
  try {
    closeBtn.disabled = true;
    const v = tier != null ? viewCollectWork(P, W, w.id, tier, todayStr()) : viewShowWork(P, W, w.id, todayStr());
    snd("flip");
    info.replaceChildren(placard([w.title].concat(w.lines || []), { cls: "big" }), gains);
    if (v.insp) { gain(`+${v.insp} 靈感`, "good"); snd("coin"); }
    else if (tier != null && v.capped) gain(`收藏的畫今天的靈感拿完了（壹天 ${NUM.art.viewInspDay}），這次只看畫`, "");
    else if (tier != null && v.again) gain("這幅畫今天領過靈感了，明天再來", "");
    else if (tier == null && v.first && v.capped) gain(`今日特展的靈感今天拿完了（壹天 ${NUM.story.showInspDay}）`, "");
    if (v.cured.length) { v.cured.filter(c => !c.step).forEach(() => gain("治好了怪癖", "good")); noteCured(v.cured); }
    updateStatus(); persist();
    if (v.san) {
      snd("eerie");
      const res = await sanFlow(v.san, "show:" + w.id, w.title, { anchor: gains });
      if (res && !closed) gain(res.loss ? `理智 −${res.loss}` : "理智沒有掉", res.loss ? "bad" : "good");
      if (res && res.ev && res.ev.zero) { close(); return; }
      if (res && res.involuntary === "backout") { if (!closed) { close(); go("lobby"); } return; }
    }
    storyTick(); updateStatus(); persist();
  } finally {
    closeBtn.disabled = false;
    if (!closed) closeBtn.focus();
  }
}

// ---------- 地下收藏庫：本週異狀、這週多出來的地方 ----------
export function storyCellarBox() {
  if (!on()) return null;
  const W = curWeek();
  if (!W || (!W.anomaly && !W.rooms.length)) return null;
  const S = storyState(P);
  const team = (UI.cellarTeam || []).filter(Boolean);
  const card = r => {
    const found = !!S.spots[r.id], open = roomOpen(P, r);
    const go_ = () => {
      if (team.length < 3) { snd("error"); note("先在下面放滿 3 隻隊員，再進去。", "bad"); return; }
      const res = startStoryRoom(P, W, r.id, UI.cellarTeam);
      if (!res.ok) { snd("error"); note(res.reason, "bad"); return; }
      snd("whoosh"); persist(); rerender(); window.scrollTo(0, 0);
    };
    return h("li", { class: "sc-room" + (found ? " found" : "") + (open ? "" : " locked") + (r.anomaly ? " anomaly" : "") },
      h("span", { class: "sc-floor" }, `B${r.floor}`),
      h("span", { class: "sc-body" }, h("b", null, found ? r.title : r.hint), h("small", null, found ? markText(`找到了${spotClaimed(P, W, r.id) && rewardText(r.reward) ? `（${rewardText(r.reward)}）` : ""}`) : !open ? `要先走到 B${r.floor}` : r.anomaly ? "本週異狀" : `第 ${r.day} 天多出來的地方`)),
      open ? btn([icon("stairs"), found ? " 再去壹次" : " 帶隊伍進去"], go_, found ? "ghost small" : "primary small") : h("span", { class: "sc-lock" }, icon("lock")));
  };
  // 收得起來（地下收藏庫壹個畫面看得完，11-13）：預設收著，點了從上面展開（翊文 11-14：展開的本週異狀很長，把下面的試煉房間擠到看不到）。打開過就記著
  const openN = W.rooms.filter(r => roomOpen(P, r) && !S.spots[r.id]).length;
  return h("details", { class: "story-cellar", "aria-label": "本週異狀", open: UI.storyCellarOpen == null ? false : UI.storyCellarOpen, onToggle: e => { UI.storyCellarOpen = e.target.open; } },
    h("summary", { class: "story-cellar-sum" }, icon("eye"), W.anomaly ? " 本週異狀" : " 這週多出來的地方", h("small", { class: openN ? "has-go" : "" }, openN ? [h("b", { class: "n" }, String(openN)), h("span", { class: "t" }, " 間可以去")] : "都找過了"), h("span", { class: "story-cellar-more", "aria-hidden": "true" }, "▾")),
    W.anomaly ? h("div", { class: "sc-anomaly" }, h("b", null, W.anomaly.title), W.anomaly.text.map(t => h("p", null, ptMark(t)))) : null,
    W.rooms.length ? h("ul", { class: "sc-rooms" }, W.rooms.map(card)) : null,
    h("p", { class: "sc-hint" }, markText("用下面挑好的 **3 隻**進去，只走那壹間；**過了就算找到**。已經走過的樓層，也可能多出新的地方。")));
}

// ---------- 登記進 ui_core、公佈欄 ----------
PANELS.story = openStory;
HOOKS.status = storyTick;
NOTICE_EXTRA.push((p, today) => {
  if (!p || isFree(p)) return null;
  const W = p === P ? weekFor(today) : storyWeek(STORY_LIB, today, p);
  return storyNotice(W, today, nowMs());
});
