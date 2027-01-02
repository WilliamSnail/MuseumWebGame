// ================================================================
//  畫面 1–4：開場、大廳、畫廊、圖書館（手作坊、揭曉在 workshop/）
// ================================================================
// ---------- 第 4 版：從別的檔拿的（從第 3 版轉成模組時自動產生；之後新增用到的名字就手動加） ----------
import { CAS_TEXT } from "../../../shared/casino/text.js";
import { EXHIBITS, GEN_TEXT, LEGACY, NUM, ORIGIN, UPGRADES } from "../../../shared/core/config.js";
import { FIND_DIFF_TEXT, FREE_MODE_TEXT, MOOD_RECOVER_TEXT, ROOM_HINTS, SAN_ASIDES, TITLE_TAGLINE, TUTORIAL_TEXT } from "../../../shared/core/content.js";
import { LEGACY_TEXT, ROOM_HINTS3, UNDERSTAND_TEXT, VISITOR_TEXT } from "../../../shared/core/systems_text.js";
import { ART } from "../core/art.js";
import { FX } from "../fx/fx.js";
import { CATS, addMyth, understandTarget, allChapters, allOpts, asList, bookMyth, chapterOpen, dailyCommissions, exhibitById, exhibitOpen, fill, finishChapter, galleryInsp, isFree, maxSan, miniReward, moodRecovery, newProfile, num, possibilities, progressEvents, quirkName, moodNoteOf, readOrigin, reviewsLeft, unlockState, viewExhibit } from "../../../shared/core/logic.js";
import { bookMark, bookSequels, sequelAppendixOpen, sequelEvents, sequelOpen, unlockSequel } from "../../../shared/core/logic_base.js";
import { cellarFloors, fusionLeft, hasTalent, understandList, rereadTry, rereadReady, roomProgress, skillCheck, upgradeState } from "../../../shared/core/systems.js";
import { jobInfo } from "../../../shared/core/legacy.js";
import { freshRooms } from "../../../shared/core/fresh.js";
import { nextStep } from "../../../shared/core/guide.js";
import { addVisitor, cleanName, freeSlots, renameVisitor, switchVisitor, visitorSlots } from "../../../shared/social/visitors.js";
import { traitDesc, traitName } from "../../../shared/core/legacy.js";
import { ADDONS, choiceBox, understandFlow, IMG, P, PANELS, ROOM_NAMES, SAVE, SCREENS, actionTick, applySettings, ask, checkEnding, collectionItems, frogHTML, go, itemHTML, miniPill, navTo, noteCured, pepePlacard, persist, placard, ptNode, rerender, sanFlow, sanWords, showEvents, updateStatus, useProfile } from "../core/ui_core.js"; import { $, planPortrait, $$, UI, btn, h, icon, later, note, snd, wait } from "../core/ui_dom.js";
import { BOOK_ACTIONS, bookGain, bookRead, bookReader, roomHead } from "../core/ui_room.js";
import { zoomIn, zoomOut } from "../core/ui_swap.js";
import { askVisitorName, growthFlow, legacyFill, pickJob, visitorLabel } from "./ui_rooms_play.js";
import { enliven } from "./ui_curio.js";
import { lobbyFriends, loginArea, refreshLogin } from "../panels/ui_login.js";
import { storyLobby, weekUnderstood } from "../panels/ui_story.js"; // 每週劇情（11-09）
// ---------- 1 開場 ----------
// 多人版 M1（翊文 11-08：「首頁可以改成登入」）：標題中間那一塊是 ui_login.js 的 loginArea()。
// 還沒登入只有登入的框；登入、讀到伺服器的存檔之後，才放下面這些按鈕（titleActions 每次重新做，因為存檔換了）
SCREENS.title = root => {
  // 新參觀者的教學還沒走完就回到門口（選單「換參觀者」、登出、別的分頁先存了）：把教學的對話框收掉（11-08 修）
  if (FX.spotlightEnd) FX.spotlightEnd("gone");
  root.append(h("div", { class: "t-wrap" },
    h("h1", { class: "t-name" }, GEN_TEXT.museum),
    h("div", { class: "t-orn", "aria-hidden": "true" }),
    h("div", { class: "t-en" }, "PEPE MUSEUM"),
    h("div", { class: "t-est" }, "EST. MMXXI"),
    h("p", { class: "t-tag" }, TITLE_TAGLINE),
    loginArea(titleActions)), titleMusicBtn());
};
// 按鈕的名字（翊文 11-08：「進館跟繼續這兩個鈕名稱不太對，繼續參觀應該才要是主要的，進館應該改稱新參觀者」）。
// 多位參觀者（翊文 11-08：「玩家可以選擇和命名多個參觀者」，決定 0018；規則在 shared/social/visitors.js）：
//   - 挑戰模式有進度：三個位子的卡片（visitorSlotsBox）。有人的位子「繼續參觀」（上次玩的那位是主要的金色按鈕）、可以改名字；空位子「新參觀者」。
//   - 沒有進度：「新參觀者」（主要）＋自由模式，跟以前一樣。
//   - 「新參觀者」先取名字再擲心情、選職業：每一位都從 6 個職業選，再抽一個小優點、一個小缺點（pickJob；決定 0028，以前空位子加的是從 3 位候選人挑）。
//   - 「新參觀者」不會再清掉博物館（以前按兩次會整個重新開始）。
function titleActions() {
  const C = SAVE.profiles.challenge;
  const first = C ? null : btn(VISITOR_TEXT.add, () => firstVisitor(), "primary");
  const free = btn("自由模式", () => {
    if (!SAVE.profiles.free) SAVE.profiles.free = newProfile("free");
    useProfile("free"); go("lobby"); afterEnter();
  }, "ghost");
  const mig = UI.migrated ? h("p", { class: "t-note" }, `第 2 代的 ${UI.migrated} 件收藏搬進了自由模式。`)
    : UI.fromAdv ? h("p", { class: "t-note" }, "進階版的存檔搬過來了（進階版的檔案照樣能玩，兩邊的存檔分開）。") : null;
  // 自由模式的說明：滑鼠移到「自由模式」按鈕上（或用鍵盤選到它）才出現
  const freeNote = h("p", { class: "t-free", id: "tFreeNote" }, h("b", null, "自由模式："), FREE_MODE_TEXT);
  free.setAttribute("aria-describedby", "tFreeNote");
  const showNote = on => freeNote.classList.toggle("show", on);
  free.addEventListener("mouseenter", () => showNote(true));
  free.addEventListener("mouseleave", () => showNote(false));
  free.addEventListener("focus", () => showNote(true));
  free.addEventListener("blur", () => showNote(false));
  return [C ? visitorSlotsBox(C) : null, h("div", { class: "t-actions" + (C ? " vs-free" : "") }, first, free), freeNote, mig];
}
// 三個位子：有人的一張卡（名字、第幾位、職業、理智、心情），空的「新參觀者」。
// 名字是玩家打的字：一律用 h() 的字串（純文字），不用 html:
export function visitorSlotsBox(C) {
  const slots = visitorSlots(C);
  return h("section", { class: "vs-wrap", "aria-label": VISITOR_TEXT.slotsTitle },
    h("p", { class: "vs-head" }, h("b", null, VISITOR_TEXT.slotsTitle), h("span", null, legacyFill(VISITOR_TEXT.slotsSub, { x: LEGACY.slots }))),
    h("div", { class: "vs-slots" }, slots.map((s, i) => (s ? slotCard(s) : emptySlot(i)))));
}
function slotCard(s) {
  const j = s.job ? jobInfo(s.job) : null;
  const stat = (k, v) => h("span", { class: "vs-stat" }, h("small", null, k), h("b", null, v));
  const play = btn(VISITOR_TEXT.cont, () => playVisitor(s.vid), s.current ? "primary" : "");
  const ren = h("button", { type: "button", class: "t-link vs-rename", "aria-label": `${VISITOR_TEXT.rename}：${s.name}` }, VISITOR_TEXT.rename);
  ren.addEventListener("click", () => renameFlow(s));
  return h("article", { class: "vs-card" + (s.current ? " cur" : "") + (s.dark ? " dark" : "") + (s.work ? " working" : ""), "aria-label": `${s.name}・第 ${s.visitor} 位參觀者` },
    s.current ? h("span", { class: "vs-last" }, VISITOR_TEXT.last) : null,
    h("div", { class: "vs-top" }, h("span", { class: "vs-badge", html: j && ART.jobBadge ? ART.jobBadge(s.job) : ART.icon("frog") }),
      h("div", { class: "vs-id" }, h("b", { class: "vs-name" }, s.name), h("span", { class: "vs-no" }, [s.vname ? `第 ${s.visitor} 位參觀者` : null, j ? j.name : "還沒選職業"].filter(Boolean).join("・")))),
    h("div", { class: "vs-stats" }, stat("理智", `${s.sanity}／${s.maxSan}`), stat("心情", String(s.mood))),
    // 小優點、小缺點（決定 0028：每一位選職業時抽；0028 以前的第一位沒有，就不放）。效果寫在 title，館長室的名片上有完整的
    s.perk || s.flaw ? h("div", { class: "vs-traits" }, [["perk", s.perk], ["flaw", s.flaw]].filter(x => x[1]).map(([k, id]) =>
      h("span", { class: "vw-tag " + k, title: traitDesc(id) }, `${k === "perk" ? LEGACY_TEXT.perk : LEGACY_TEXT.flaw}・${traitName(id)}`))) : null,
    s.work ? h("p", { class: "vs-warn vs-work" }, (ADDONS.workLine && ADDONS.workLine()) || CAS_TEXT.workSlot)
      : s.dark ? h("p", { class: "vs-warn" }, VISITOR_TEXT.dark) : s.picking ? h("p", { class: "vs-warn" }, VISITOR_TEXT.picking) : null,
    // 在地下室工作的（決定 0064）：不能上場，改成「花靈感幫他」
    h("div", { class: "vs-acts" }, s.work ? (ADDONS.workCheer && UI.work ? btn(CAS_TEXT.workCheer, () => ADDONS.workCheer(), "") : null) : play, ren));
}
function emptySlot(i) {
  const add = btn([icon("plus"), " ", VISITOR_TEXT.add], () => addVisitorFlow(i), "");
  return h("article", { class: "vs-card empty", "aria-label": VISITOR_TEXT.empty },
    h("div", { class: "vs-top" }, h("span", { class: "vs-badge empty", html: ART.icon("user") }), h("div", { class: "vs-id" }, h("b", { class: "vs-name" }, VISITOR_TEXT.empty), h("span", { class: "vs-no" }, VISITOR_TEXT.emptySub))),
    h("div", { class: "vs-acts" }, add));
}
// 繼續參觀：換到這位（現在這位收進 P.visitors），再進館
function playVisitor(vid) {
  const C = SAVE.profiles.challenge;
  if (!C || !switchVisitor(C, vid)) return;
  useProfile("challenge"); go("lobby"); afterEnter();
}
async function renameFlow(s) {
  const C = SAVE.profiles.challenge;
  const name = await askVisitorName({ title: VISITOR_TEXT.rename, sub: legacyFill(VISITOR_TEXT.renameSub, { max: LEGACY.nameMax }), value: s.vname || "", ok: VISITOR_TEXT.save });
  if (!name || !C) return;
  if (!renameVisitor(C, s.vid, name)) return;
  persist(); snd("click");
  note(legacyFill(VISITOR_TEXT.renamed, { name }), "good");
  refreshLogin();
}
// 整個帳號的第一位：取名字 → 擲心情 → 選職業（6 個職業）、抽小優缺點（決定 0028：第一位也抽）
async function firstVisitor() {
  if (SAVE.profiles.challenge) { refreshLogin(); return; }
  const name = await askVisitorName({ sub: legacyFill(VISITOR_TEXT.firstSub, { max: LEGACY.nameMax }) });
  if (name) await startChallenge(name);
}
// 在空位子加一位：取名字 → 擲心情 → 選職業、抽小優缺點（跟第一位一樣，不用留遺物；決定 0028）
export async function addVisitorFlow(slot) {
  const C = SAVE.profiles.challenge;
  if (!C) { firstVisitor(); return; }
  if (!freeSlots(C).length) { note(VISITOR_TEXT.full, "bad"); refreshLogin(); return; }
  const name = await askVisitorName({ sub: legacyFill(VISITOR_TEXT.addSub, { max: LEGACY.nameMax }) });
  if (!name) return;
  const r = addVisitor(C, name, slot);
  if (!r) { note(VISITOR_TEXT.full, "bad"); refreshLogin(); return; }
  useProfile("challenge");
  go("lobby", {}, { action: false });
  await FX.rollOverlay({ title: "擲心情", sub: MOOD_ROLL_SUB, spec: "3D6", result: { total: r.total, faces: r.faces }, outcome: { text: `${visitorLabel(P)}：心情 ${P.mood}　理智 ${P.sanity}`, tone: "neutral" } });
  updateStatus();
  await pickJob(); // 從 6 個職業選，再抽小優點、小缺點
  afterEnter();
}
const MOOD_ROLL_SUB = "像克蘇魯建角色：擲 3 顆 6 面骰加起來，再 × 5。心情就是你的幸運，之後可以花掉來改骰子。";
// 標題畫面右下角：瀏覽器要先點壹下才准出聲，所以給壹顆「開啟音樂」（點畫面任何地方也會開）
export function titleMusicBtn() {
  const on = () => FX.sound.state && FX.sound.state().running && FX.sound.state().amb === "title" && !SAVE.settings.muted; // 聲音真的在播才算
  const b = h("button", { type: "button", class: "t-music" + (on() ? " on" : ""), title: "瀏覽器要先點壹下畫面，才會出聲" }, on() ? "♪ 音樂開著" : "♪ 點壹下開啟音樂");
  const refresh = () => { b.classList.toggle("on", on()); b.textContent = on() ? "♪ 音樂開著" : SAVE.settings.muted ? "♪ 現在是靜音（點壹下打開）" : "♪ 點壹下開啟音樂"; };
  b.addEventListener("click", () => { if (SAVE.settings.muted) { SAVE.settings.muted = false; applySettings(); persist(); } FX.sound.sync(); setTimeout(refresh, 80); setTimeout(refresh, 500); });
  const iv = setInterval(() => { if (!b.isConnected) { clearInterval(iv); return; } refresh(); }, 700); // 點畫面別的地方開了聲音，按鈕也跟著變
  return b;
}
// 整個帳號的第一位參觀者（name ＝玩家取的名字）。已經有博物館就不做：不會清掉收藏（決定 0018）
export async function startChallenge(name) {
  if (SAVE.profiles.challenge) return;
  SAVE.profiles.challenge = newProfile("challenge");
  SAVE.profiles.challenge.vname = cleanName(name);
  useProfile("challenge");
  go("lobby", {}, { action: false });
  const f = P.moodRoll;
  await FX.rollOverlay({ title: "擲心情", sub: MOOD_ROLL_SUB, spec: "3D6",
    result: { total: f.reduce((a, b) => a + b, 0), faces: f }, outcome: { text: `心情 ${P.mood}　理智 ${P.sanity}`, tone: "neutral" } });
  updateStatus();
  await pickJob();
  afterEnter();
}
export async function afterEnter() {
  if (!P) return;
  const tablePid = PANELS.casinoResume ? await PANELS.casinoResume() : null; // 賭場同桌坐到壹半：不直接打開，公告和簽到處理完再問（11-16，ui_casino_table.js 的 casinoOffer）
  if (PANELS.coopResume && await PANELS.coopResume()) return; // 合作地下走到一半（重新整理過、斷線回來）：接回去，關掉之後會再叫一次（ui_coop.js）
  if (!isFree(P) && P.dark) { await checkEnding(); return; } // 燈熄了的那位（換人時留著的）：直接回黑房間找那扇門
  if (!isFree(P) && ADDONS.workCheck) ADDONS.workCheck(); // 欠款中要送人去地下工作、在工作的還清了回來（決定 0064，ui_work.js）。不等它
  if (!isFree(P) && ADDONS.lostSync) ADDONS.lostSync(); // 招領單：把自己館裡最近理智歸零的參觀者寫上去（翊文 11-13，ui_lost.js）。不等它
  if (!isFree(P) && !P.job) await pickJob(); // 進階版搬過來的存檔、下一位參觀者：先選職業
  if (!isFree(P) && !SAVE.tutorialDone) { await wait(500); await tutorial(); }
  if (UI.screen === "title" || !P) return; // 教學走到一半回到門口了：今天的心情、公告等進館再說（11-08 修）
  await dailyRecovery();
  if (PANELS.autoMail) await PANELS.autoMail(); // 館友寄來的信、請你去看展廳：大提示卡，排在公佈欄、簽到卡前面，關了才跳下一張（11-09，ui_visit.js）
  if (UI.screen === "title" || !P) return;
  if (PANELS.autoHats) await PANELS.autoHats(); // 帽子打開那天的說明卡：舊玩家只跳壹次（12-24，ui_hat_news.js）
  if (UI.screen === "title" || !P) return;
  if (PANELS.autoBoard) PANELS.autoBoard(); // 公佈欄：只有緊急公告會自己打開（決定 0286）
  if (PANELS.autoSignin) PANELS.autoSignin(); // 簽到卡：公佈欄關了才跳；今天簽過就不跳（11-09，ui_signin.js）
  if (PANELS.autoWeekCards) PANELS.autoWeekCards(); // 本週主打圖卡：排在最後（決定 0286，ui_weekcard.js）
  if (tablePid && PANELS.casinoOffer) setTimeout(() => PANELS.casinoOffer(tablePid), 2500); // 公佈欄、簽到卡先跳（它們自己也會等），之後才問要不要回牌桌
}
export async function dailyRecovery() {
  if (!UI.pendingRecovery || isFree(P)) return;
  UI.pendingRecovery = false;
  const before = P.mood;
  const r = moodRecovery(P);
  await FX.rollOverlay({ title: "今天的心情", sub: `每天第一次進館：擲 1～100，擲出比心情 ${before} 大，心情就 +1～10`, spec: "d100", result: r.roll,
    outcome: r.up ? { text: `${MOOD_RECOVER_TEXT}：心情 +${r.gain.total}`, tone: "good" } : { text: "心情普普通通。", tone: "neutral" } });
  if (P.day && P.day.sanBack > 0) note(`睡了一覺，理智 +${P.day.sanBack}`, "good");
  updateStatus(); persist();
  await growthFlow();
}
export async function tutorial() {
  const steps = [() => $('.fp-room[data-room="gallery"]'), () => $("#status .st-row"), () => $('.fp-room[data-room="workshop"]')];
  for (let i = 0; i < steps.length; i++) {
    if (UI.screen !== "lobby") return; // 已經離開大廳（例如回到門口）：不在別的畫面上放教學，下次進館再從頭（11-08 修）
    const el = steps[i]();
    if (!el) continue;
    const r = await FX.spotlight(el, { text: TUTORIAL_TEXT[i], step: i + 1, total: steps.length });
    if (r === "gone") return; // 被收掉的（回到門口）：不算看完
    if (r === "skip") break;
  }
  SAVE.tutorialDone = true; persist();
}

// ---------- 2 大廳：館內平面圖 ----------
export function roomHasNew(id) {
  if (!P) return false;
  if (P.news[id]) return true;
  if (id === "gallery") return EXHIBITS.some(e => { const ex = exhibitById(e.id); return exhibitOpen(P, ex) && !P.seen[e.id]; });
  if (id === "origin") return !P.chaptersRead[0] || allChapters().some(c => chapterOpen(P, c.id) && !P.chaptersRead[c.id]);
  if (id === "workshop") return !isFree(P) && CATS.some(c => allOpts(c).some(n => { const s = unlockState(P, c, n); return s.state === "buy" && s.ok; }));
  if (id === "commission") return dailyCommissions(P, P.day.date).some(c => !c.done);
  if (id === "fusion") return !isFree(P) && fusionLeft(P) > 0 && Object.keys(P.pepes).length >= 2 && !P.stats.fused;
  if (id === "cellar") return !isFree(P) && Object.keys(P.pepes).length >= 1 && !((P.cellar.walk || {}).best > 0);
  if (id === "office") return !isFree(P) && UPGRADES.some(u => { const s = upgradeState(P, u.id); return s.state === "buy" && s.ok; });
  return false;
}
SCREENS.lobby = root => {
  // 新的大廳（決定 0066，ui_lobby.js）：總開關 NUM.ui.newLobby、玩家在設定頁選「舊的大廳」就走下面原本的
  if (ADDONS.useLobby2 && ADDONS.useLobby2() && ADDONS.lobby2) { const jobs2 = dailyCommissions(P, P.day.date).filter(c => !c.done).length;
    const rh = roomHead("大廳", isFree(P) ? FREE_MODE_TEXT : `今天有 ${jobs2} 張委託　你已經打開的可能性 ${num(possibilities(P))}`);
    rh.classList.add("l2-sr"); // 標題留給朗讀，畫面上收起來：高度留給導覽圖
    root.append(rh); ADDONS.lobby2(root); return; }
  const portrait = planPortrait();
  const jobs = dailyCommissions(P, P.day.date).filter(c => !c.done).length;
  const sub = isFree(P) ? FREE_MODE_TEXT : `今天有 ${jobs} 張委託　你已經打開的可能性 ${num(possibilities(P))}`;
  const progress = roomProgress(P);
  const imgs = Object.values(IMG).reduce((n, v) => n + asList(v).filter(Boolean).length, 0);
  progress.library = { text: imgs ? `你的圖 ${imgs} 張` : "還沒放圖", pct: null };
  const plan = h("div", { class: "plan" + (portrait ? " portrait" : ""), html: ART.floorPlan({ portrait, names: ROOM_NAMES, progress, fresh: freshRooms(P, ADDONS.freshExtra && ADDONS.freshExtra()) }) }); // fresh：有新解開的東西的房間標「新」（11-08）
  if (ADDONS.planMates) ADDONS.planMates(plan); // 導覽圖上的館友（ui_mates.js）
  const hint = h("p", { class: "lobby-hint", "aria-live": "polite" }, portrait ? "點一間房走進去。" : "把滑鼠移到房間上看看。");
  // 新玩家的下壹步（翊文 11-08「先改前三個」，介面檢查第 2 項）：大廳標題下面壹條，電腦和手機都看得到；導覽圖上那間房發光
  const step = nextStep(P);
  const stepBar = step ? h("div", { class: "next-step", role: "status" },
    h("span", { class: "ns-tag" }, icon("sparkle"), " 下壹步"),
    h("div", { class: "ns-body" }, h("b", { class: "ns-text" }, step.text), h("span", { class: "ns-why" }, step.why)),
    btn(["走過去 ", h("span", { "aria-hidden": "true" }, "→")], () => navTo(step.room), "primary small")) : null;
  $$(".fp-room", plan).forEach(g => {
    const id = g.dataset.room;
    g.classList.toggle("has-new", roomHasNew(id));
    g.classList.toggle("is-goal", !!step && step.room === id);
    g.addEventListener("click", () => navTo(id));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navTo(id); } });
    const show = () => { hint.textContent = ROOM_HINTS[id] || (typeof ROOM_HINTS3 !== "undefined" && ROOM_HINTS3[id]) || ROOM_NAMES[id] || id; };
    g.addEventListener("mouseenter", show); g.addEventListener("focus", show);
  });
  const mine = collectionItems("pepe");
  const feature = mine.length ? mine[Math.floor(Math.random() * Math.min(mine.length, 12))] : null;
  const side = h("aside", { class: "lobby-side" },
    feature ? (() => { const fb = h("div", { class: "frog live", html: itemHTML(feature) }); const wrap = h("div", { class: "lobby-feature" }, fb, pepePlacard(feature.pick, { perfect: feature.perfect })); enliven(fb, feature.pick); return wrap; })()
      : h("div", { class: "lobby-feature empty" }, placard(["還沒有作品", "先去畫廊找靈感，再到手作坊做你的第一隻佩佩。"])),
    !isFree(P) && (P.vname || P.visitor > 1) ? h("p", { class: "sub lobby-who" }, visitorLabel(P)) : null); // 多位參觀者（11-08）：有名字寫名字
  // 總覽（ui_hub.js，決定 0061）：下壹步、今天的事、簽到、本週劇情、館友證收成壹塊。自由模式沒有總覽，照舊排
  const hub = ADDONS.lobbyHub ? ADDONS.lobbyHub() : null;
  root.append(roomHead("大廳", sub), hub || stepBar, hub || !ADDONS.lobbyToday ? null : ADDONS.lobbyToday(), ADDONS.lobbyEvent ? ADDONS.lobbyEvent() : null, ADDONS.weekPlaque ? ADDONS.weekPlaque() : null, ADDONS.lobbyLive ? ADDONS.lobbyLive() : null, ADDONS.lobbyLyrics ? ADDONS.lobbyLyrics() : null, hub || !ADDONS.lobby ? null : ADDONS.lobby(), hub ? null : storyLobby(), lobbyFriends(), ADDONS.lobbyGuests ? ADDONS.lobbyGuests() : null, h("div", { class: "lobby-wrap" }, plan, side), hint); // lobbyFriends：在線的館友（多人版 M1）；lobbyGuests：你不在時誰來過（多人版 M2，ui_visit.js）；storyLobby：本週地下收藏庫（每週劇情，11-09）
};

// ---------- 3 畫廊：靠近看壹件（牆和看板在 gallery/gallery_ui.js） ----------
export async function focusExhibit(ex) {
  if (UI.busy) return;
  UI.busy = true;
  const host = $("#room");
  const artBox = h("div", { class: `frame focus-art art-${ex.art}`, html: ART.exhibit(ex.art, { hol: ex.look }) }); // look：節日特展的小裝飾（11-09）
  const info = h("div", { class: "focus-info" });
  // 得到、失去的東西：放在說明卡下面（畫的旁邊），一直留到回走廊
  const gains = h("div", { class: "focus-gains", "aria-live": "polite" });
  const gain = (text, tone) => { gains.append(h("span", { class: "gain-chip " + (tone || "") }, text)); };
  const closeBtn = btn("回走廊", () => close(), "ghost");
  const layer = h("div", { class: "focus-layer", role: "dialog", "aria-label": ex.title },
    h("div", { class: "focus-inner" }, artBox, info), h("div", { class: "focus-actions" }, closeBtn));
  let closed = false;
  const close = () => { if (closed) return; closed = true; document.removeEventListener("keydown", onKey); UI.busy = false; zoomOut("ex:" + ex.id, artBox, () => { layer.remove(); if (UI.screen === "gallery") rerender(); }); };
  const onKey = e => { if (e.key === "Escape" && !$(".fx-overlay")) close(); };
  document.addEventListener("keydown", onKey);
  // 被換畫面拿掉時（發作把人拉走）：一樣收乾淨（go() 會跑 UI.cleanup）
  UI.cleanup.push(() => { if (closed) return; closed = true; document.removeEventListener("keydown", onKey); UI.busy = false; });
  try {
    closeBtn.disabled = true;
    await zoomIn("ex:" + ex.id, layer, artBox, () => { if (!closed) host.append(layer); });
    if (closed) return;
    const before = P.seen[ex.id] || 0;
    if (!isFree(P) && P.sanity < 50 && before > 0 && !ex.holiday && !P.day.diff[ex.id] && ART.exhibitDiffs && ART.exhibitDiffs[ex.art] && Math.random() < 0.6) {
      P.day.diff[ex.id] = true;
      await diffGame(ex, artBox, info);
    }
    if (ex.art === "russia8") { await wait(600); snd("whoosh"); artBox.innerHTML = ART.exhibit("russia8", { open: true }); artBox.classList.add("opened"); }
    const v = viewExhibit(P, ex);
    if (v.san || ex.myth || ex.art === "russia8") later(() => snd("eerie"), 300);
    snd("flip");
    const pl = placard([ex.title].concat(ex.lines), { cls: "big" });
    if (ex.aside) pl.append(h("div", { class: "pl-aside" }, ptNode(v.moodNote || ex.aside)));
    info.replaceChildren(pl, gains);
    await wait(250);
    if (v.insp) { gain(`+${v.insp} 靈感`, "good"); snd("coin"); }
    else if (v.capped) gain(`今天這件的靈感拿完了（壹天 ${galleryInsp(ex).perDay} 次），明天再來`, "");
    if (v.insp && !v.first) gain(reviewsLeft(P, ex) ? `今天這件還能拿 ${reviewsLeft(P, ex)} 次` : "今天這件的靈感拿完了", "");
    if (v.mood) { await wait(300); gain(`心情 ${v.mood > 0 ? "+" : "−"}${Math.abs(v.mood)}`, v.mood > 0 ? "good" : "bad"); }
    if (v.cured.length) { v.cured.filter(c => !c.step).forEach(c => gain(`治好了「${quirkName(c.quirk)}」`, "good")); noteCured(v.cured); if (v.cured.some(c => !c.step)) snd("unlock"); } // 看了不可怕的畫（決定 0027）
    updateStatus(); persist();
    if (v.san) {
      await wait(700);
      const res = await sanFlow(v.san, ex.id, ex.title, { anchor: gains, occult: !!ex.myth });
      // 框被發作拉走（closed）時：框上的字不用寫了，但神話一定要給（viewExhibit 已經記了 mythFrom，這次不給就再也拿不到）
      if (res) {
        if (!closed) {
          gain(res.loss ? `理智 −${res.loss}` : "理智沒有掉", res.loss ? "bad" : "good");
          const sa = SAN_ASIDES[ex.id] || {};
          const aside = res.r.habituated || v.san === "0/1" ? SAN_ASIDES.habituated : res.r.success ? (ex.successAside || sa.success) : (ex.failAside || sa.fail);
          if (aside) pl.append(h("div", { class: "pl-aside" }, ptNode(aside)));
        }
        if (res.ev.zero) { close(); return; }
        if (v.myth) {
          const ev = addMyth(P, v.myth);
          note(`佩佩神話 +${v.myth}：理智上限變成 ${maxSan(P)}`, "bad");
          if (!closed) gain(`佩佩神話 +${v.myth}`, "bad");
          updateStatus(); persist();
          await showEvents(ev);
        }
        if (res.involuntary === "backout") { if (!closed) { await wait(1200); close(); go("lobby"); } return; }
      }
    } else if (v.myth) { const ev = addMyth(P, v.myth); await showEvents(ev); }
    await showEvents(progressEvents(P));
    actionTick();
  } finally {
    closeBtn.disabled = false;
    if (!closed) closeBtn.focus();
  }
}
// 小遊戲：畫廊找不同（理智低時）
export function diffGame(ex, artBox, info) {
  return new Promise(async res => {
    const diffs = ART.exhibitDiffs[ex.art];
    const vi = 1 + Math.floor(Math.random() * (diffs.length - 1));
    const target = diffs[vi];
    info.replaceChildren(placard([FIND_DIFF_TEXT.prompt, "先記住它的樣子……"]), miniPill("diff"));
    await wait(2000);
    artBox.classList.add("blink-out"); await wait(280);
    artBox.innerHTML = ART.exhibit(ex.art, { variant: vi });
    artBox.classList.remove("blink-out");
    const bar = h("div", { class: "timer" }, h("i"));
    let finished = false;
    const end = ok => {
      if (finished) return; finished = true;
      clearTimeout(t); artBox.removeEventListener("click", onClick);
      const svg = artBox.querySelector("svg");
      if (ok !== null && svg) svg.insertAdjacentHTML("beforeend", `<circle cx="${target.x}" cy="${target.y}" r="${target.r + 4}" fill="none" stroke="${ok ? "#3F8F4A" : "#B33A2E"}" stroke-width="3" stroke-dasharray="6 4"/>`);
      if (ok) { const g = miniReward(P, "diff", 2); snd("coin"); note(FIND_DIFF_TEXT.success + (g ? `　+${g} 靈感` : ""), "good"); updateStatus(); }
      else if (ok === false) note(FIND_DIFF_TEXT.fail);
      setTimeout(() => { artBox.innerHTML = ART.exhibit(ex.art); res(); }, ok === null ? 0 : 1400);
    };
    const onClick = e => {
      const svg = artBox.querySelector("svg");
      if (!svg) return;
      const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      end(Math.hypot(q.x - target.x, q.y - target.y) <= target.r * 1.6);
    };
    artBox.addEventListener("click", onClick);
    let secs = 20;
    if (hasTalent(P, "偵查")) {
      const sc = skillCheck(P, "偵查");
      if (sc.success) { secs = 30; note(`偵查 ${sc.roll.total} ≤ ${sc.target} 成功：多 10 秒`, "good"); }
    }
    bar.firstChild.style.animationDuration = secs + "s";
    const t = setTimeout(() => end(false), secs * 1000);
    info.replaceChildren(placard(["哪裡變了？", `點畫上不一樣的地方，${secs} 秒。`]), bar, btn("略過", () => end(null), "ghost"));
  });
}

// ---------- 4 圖書館：翻開館藏和禁書（畫面在 rooms/origin/ui_origin.js） ----------
// 《佩佩起源考・補遺》：讀過上壹本之後，在圖書館什麼都不做 NUM.idleBook 秒（點滑鼠、按鍵盤、滾輪會重來；移動滑鼠沒關係）
// 等的時候：蓋著的那本（書桌上是「禁書」那格）越來越亮、快好時會抖，下面浮出壹行字，壹半時有低語（翊文 11-08：等了看起來沒作用）
export function armIdleSequel(root) {
  const s1 = bookSequels().find(x => x.need === "idleOrigin");
  if (!s1 || isFree(P) || !P.mythFrom[s1.after] || sequelOpen(P, s1)) return;
  const token = UI.idleToken = {};
  UI.lastInput = Date.now();
  let whispered = false;
  $$(".idle-sign", root).forEach(x => x.remove());
  const sign = h("p", { class: "idle-sign", "aria-live": "polite" });
  root.append(sign);
  const LINES = ["……書架那邊，好像有什麼在動。", "……有誰在翻書。不是你。", "……"];
  const watch = () => {
    if (UI.idleToken !== token || UI.screen !== "origin" || !sign.isConnected || sequelOpen(P, s1)) return;
    const idle = Date.now() - UI.lastInput, k = Math.min(1, idle / (NUM.idleBook * 1000));
    $$(`[data-seq="${s1.id}"]`, root).forEach(x => { x.style.setProperty("--idle", k.toFixed(2)); x.classList.toggle("stir", k > 0.8); });
    if (idle < 1500) { whispered = false; sign.classList.remove("on"); }
    else if (k > 0.25) { sign.textContent = LINES[k < 0.55 ? 0 : k < 0.85 ? 1 : 2]; sign.classList.add("on"); }
    if (k >= 0.5 && !whispered) { whispered = true; snd("whisper"); }
    if (k >= 1) { const ev = unlockSequel(P, s1.id); persist(); rerender(); showEvents(ev); return; }
    later(watch, 400);
  };
  later(watch, 400);
}
// 《看懂的事》：看懂檢定看懂過的，照故事的順序排（翊文 11-08：故事線）
export function understoodPage() {
  const list = understandList(P), got = list.filter(x => x.got).length;
  return h("div", { class: "book uk-book" },
    h("h2", { class: "book-title" }, "看懂的事"),
    h("p", { class: "uk-count" }, `看懂了 ${got}／${UNDERSTAND_TEXT.length} 件。照發生的順序排，拼起來就是這間博物館的祕密。`),
    h("p", { class: "uk-how" }, "怎麼看懂：被嚇到壹次掉 5 點以上的理智，再擲過看懂檢定。讀過的禁書，隔天再翻開可以直接擲看懂檢定。還沒看懂的，下面寫了去哪裡看。"),
    h("ol", { class: "uk-list" }, list.map(x => x.got
      ? h("li", null, h("span", { class: "uk-from" }, x.from), h("span", { class: "uk-line" }, ptNode(x.text)))
      : h("li", { class: "unknown" + (x.again ? " again" : "") }, h("span", { class: "uk-line" }, "？？？（還沒看懂）"), x.again ? h("span", { class: "uk-again" }, "再看壹次") : null,
        x.hint ? h("span", { class: "uk-hint" }, "提示：" + x.hint) : null))),
    weekUnderstoodBox());
}
// 每週劇情裡看懂的（線索集齊才會多壹件，shared/story/clues.js）。快看懂的只說還差幾條和提示，不給答案
function weekUnderstoodBox() {
  const v = weekUnderstood();
  if (!v.done.length && !v.near.length && !v.keeps.length) return null;
  return h("div", { class: "uk-weeks" },
    h("h3", { class: "uk-sub" }, "這些週看懂的"),
    v.done.length ? h("ol", { class: "uk-list" }, v.done.map(x => h("li", null, h("span", { class: "uk-from" }, x.from || "館裡"), h("span", { class: "uk-line" }, ptNode(x.text)), x.choice ? choiceBox(x) : null))) : null,
    v.near.map(x => h("p", { class: "uk-near" }, `有件事快看懂了：還差 ${x.left} 條。`, x.hint ? h("span", { class: "uk-hint" }, ptNode(x.hint)) : null)),
    v.keeps.length ? [h("h3", { class: "uk-sub" }, "口袋裡的"), h("ul", { class: "uk-list" }, v.keeps.map(k => h("li", null, h("span", { class: "uk-from" }, k.name), h("span", { class: "uk-line" }, ptNode(k.text)))))] : null); // 劇情遺物（讀懂時擲理智失敗拿到的，11-28）
}


export function openBook(b, reader) {
  if (b.gen1) {
    const m = readOrigin(P);
    bookReader(reader, "起源", [ORIGIN.lines.join("\n")], { aside: moodNoteOf(P, ORIGIN, m) || ORIGIN.aside, onEnd: () => { P.chaptersRead[0] = true; persist(); } });
    if (m) { bookGain(reader, `心情 +${m}`, "good"); updateStatus(); }
    return;
  }
  bookReader(reader, b.title, b.pages, { onePage: b.onePage, onEnd: () => { const g = finishChapter(P, b.id); if (g) { bookGain(reader, `+${g} 靈感`, "good"); snd("coin"); updateStatus(); } persist(); } });
}
// 禁書的頁：本文壹頁；書有附頁（b.appendix）就多壹頁，有那件掉落才亮，沒有就灰著（11-22 延伸世界）
const fbPages = b => [[(bookMark(b) || {}).line, ...b.lines].filter(Boolean).join("\n")].concat(b.appendix ? [sequelAppendixOpen(P, b) ? b.appendix.text : { locked: true, text: "最後壹頁黏住了，現在還翻不開。" }] : []);
export async function openForbidden(b, reader) {
  if (UI.busy) return;
  if (isFree(P)) { bookReader(reader, b.title, fbPages(b)); return; }
  const first = !P.mythFrom[b.id];
  // 翊文 11-08：「禁書看過的再看一次應該不需要再減定san值一次，因為已經看過了」
  // 這位參觀者讀過的（P.mythFrom 記著），再翻開就直接讀，不用再擲理智。換下壹位參觀者時 mythFrom 會清掉：新的人第壹次讀還是要擲。
  // 翊文 11-10（決定 0063）：這樣讀過的書就沒機會看懂了。隔天以後再翻開：只擲看懂檢定；看懂了才再擲壹次理智。沒看懂就沒事，明天再試
  if (!first && rereadReady(P, b)) {
    const T = understandTarget(P);
    if (await ask(`再翻開《${b.title}》？你讀過它，還沒看懂。這次只擲看懂檢定（擲出 ≤ ${T} 就是看懂）：看懂了要再擲壹次理智（${sanWords(b.san)}）；沒看懂就沒事，明天可以再試。`, "翻開", "只是翻翻")) {
      UI.busy = true;
      try {
        snd("eerie");
        const u = rereadTry(P, b);
        persist();
        if (!u) return;
        await FX.rollOverlay({ title: "看懂檢定", sub: `《${b.title}》：你讀過了，這次看你「看懂了沒」。擲出 ≤ ${u.target} 就是看懂了。（50＋佩佩神話，懂得越多越容易看懂）`, spec: "d100", result: u.roll,
          outcome: { text: u.success ? "你看懂了。" : "你沒看懂。明天再翻開壹次。", tone: u.success ? "bad" : "good" } });
        bookReader(reader, b.title, fbPages(b), { asideAt: 0, aside: u.success ? "(字還是那些字。只是這次，你看懂了)" : "(字還在。你還是不知道它們要說什麼)" });
        if (!u.success) { bookGain(reader, "還沒看懂：明天可以再翻開壹次", "neutral"); return; }
        await understandFlow("book:" + b.id);
        const res = await sanFlow(b.san, "book:" + b.id, `《${b.title}》`, { anchor: reader, occult: true, noUk: true });
        if (!res || P.dark) return;
        bookGain(reader, res.loss ? `理智 −${res.loss}` : "理智沒有掉", res.loss ? "bad" : "good");
        updateStatus(); persist();
        if (res.involuntary === "backout") { await wait(1400); go("lobby"); }
      } finally { UI.busy = false; }
      return;
    }
  }
  if (!first) {
    bookReader(reader, b.title, fbPages(b), { asideAt: 0, aside: "(你讀過了。字還在，只是這次你知道它們要說什麼)" });
    bookGain(reader, "讀過了：這次不用擲理智", "good");
    return;
  }
  const ok = await ask(`翻開《${b.title}》？要擲理智（${sanWords(b.san)}）${first ? `，會得到佩佩神話 +${b.myth}（理智上限 ${maxSan(P)} → ${maxSan(P) - b.myth}）` : ""}。`, "翻開", "算了");
  if (!ok) return;
  snd("eerie");
  UI.busy = true;
  try {
    const res = await sanFlow(b.san, "book:" + b.id, `《${b.title}》`, { anchor: reader, occult: true });
    if (!res || P.dark) return;
    bookReader(reader, b.title, fbPages(b), { asideAt: 0, aside: res.r.success ? b.successAside : b.failAside });
    bookGain(reader, res.loss ? `理智 −${res.loss}` : "理智沒有掉", res.loss ? "bad" : "good");
    let m = bookMyth(P, b);
    if (m && hasTalent(P, "神秘學")) m += 1; // 神秘學家讀得更懂
    if (m) { const ev = addMyth(P, m); bookGain(reader, `佩佩神話 +${m}`, "bad"); note(`佩佩神話 +${m}：理智上限變成 ${maxSan(P)}`, "bad", 7000); await showEvents(ev); }
    updateStatus(); persist(); bookRead(reader); // 讀過了才記神話，書櫃要再對壹次
    const sev = sequelEvents(P); if (sev.length) await showEvents(sev);
    if (first && UI.screen === "origin") armIdleSequel($(".scr-origin") || $("#room"));
    if (res.involuntary === "backout") { await wait(1400); go("lobby"); }
  } finally { UI.busy = false; }
}

// ---------- 書裡的字（翊文 11-08：書可以互動） ----------
// 頁面上的 [[字|動作]] 變成可以點的字；{圖鑑格數} 換成牆上的格數，{組合總數} 換成選項相乘的總數（改選項之後也不會寫錯）


export function bookAside(el, text) {
  const page = el.closest(".page");
  if (!page || [...page.querySelectorAll(".book-react")].some(x => x.textContent === text)) return;
  page.append(h("p", { class: "pl-aside book-react" }, text));
}

Object.assign(BOOK_ACTIONS, {
  void: el => { el.classList.add("faded"); snd("whisper"); bookAside(el, "(什麼都不做，也是壹種考證)"); },
  mirror: el => {
    snd("eerie", 1);
    const page = el.closest(".page");
    if (page && !page.querySelector(".book-mirror")) page.append(h("div", { class: "book-mirror", html: frogHTML({ 稀有度: "普通", 心情: "俄國8+9", 顏色: "綠", 帽子: "沒有", 姿勢: "斯拉夫蹲" }) }));
    bookAside(el, "(鏡子裡蹲著壹隻佩佩。牠也在看你)");
  },
  window: el => { snd("eerie", 3); bookAside(el, "(窗外什麼都沒有。你的腳跟，貼著地)"); },
  beat: el => { snd("gopnik"); bookAside(el, "(你的腳開始跟著打拍子)"); },
  hat: el => { snd("squelch"); bookAside(el, "(你摸了摸頭頂。有東西在動)"); },
  codex: () => { snd("eerie", 0); go("codex", { tab: "pepe", beyond: true }); },
  cellar: () => go("cellar"),
});
PANELS.dailyRecovery = dailyRecovery; PANELS.afterEnter = afterEnter; // ui_rooms_collect 用 PANELS.afterEnter()，不 import 這支（11-20 架構整理）
