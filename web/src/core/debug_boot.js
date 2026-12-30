// 開發用：網址後面加 #畫面 就直接打開那個畫面，並放好假的收藏。只在 npm run dev 時載入（main.js），不會進正式打包。
// ---------- 第 4 版：從別的檔拿的（從第 3 版轉成模組時自動產生；之後新增用到的名字就手動加） ----------
import { homeDemo } from "../rooms/bank/bank_home_demo.js";
import { STORY_CHAPTERS } from "../../../shared/core/content.js";
import { NUM, RECIPES, CELLAR_FOES, LIMITED_ITEMS } from "../../../shared/core/config.js";
import { BASE_TOTAL, CATS, RNG, SAVE_KEY, codexPick, dailyCommissions, exhibitById, finishMake, mulberry32, newProfile, newSave, nowMs, addDays, partOf, pepeKey, pillowKeyOf, placeInHall, setRng, todayStr, visitorArrive } from "../../../shared/core/logic.js";
import { CROWD_KINDS } from "../../../shared/npc/spend.js";
import { assignJob } from "../../../shared/core/legacy.js";
import { hallSize } from "../../../shared/core/systems.js";
import { storyState } from "../../../shared/story/state.js";
import { PASS_BLANK_AFTER } from "../../../shared/social/pass.js";
import { capItems } from "../../../shared/social/caps.js";
import { grantLimited, limitedBox, wearDeco } from "../../../shared/social/signin.js";
import { hatAdd } from "../../../shared/social/hatcraft.js";
import { showEvents, ADDONS, P, PANELS, SAVE, applyBodyState, collectionItems, go, setP, setSave, useProfile } from "./ui_core.js"; import { $, UI, celebrate, h, note } from "./ui_dom.js"; import { hitShow } from "../rooms/gallery/auction_hit.js"; import { ART_HOOKS, fakeHit } from "../rooms/ui_art.js";
import { focusExhibit, openBook } from "../rooms/ui_rooms_main.js";
import { pickJob } from "../rooms/ui_rooms_play.js";
import { showCodexCell } from "../rooms/ui_rooms_collect.js";
import { overlay } from "../panels/ui_board.js";
import "./lyrics_tap.js"; // 歌詞對時工具（?lyrics-tap 加 #lobby，只在開發載入）
import { TASK_ICON, ptsPanel, taskCard } from "../panels/ui_tasks.js";

// 假伺服器的網址可以用中文頁籤名：#casino:餐車、#bank:財報
const CAS_ALIAS = { 牌桌: "table", 餐車: "diner", 精品部: "diner", 大禮包: "gift", 拚經濟: "econ", 我的: "mine" };
const BANK_ALIAS = { 首頁: "home", 財報: "report", 金流: "cash", 經濟: "flow", 股票: "stock", 存款: "save", 借款: "loan", 館債: "bond", 跟單: "copy", 基金: "copy", 外匯: "fx", 外資帳戶: "fxa" };
const make = (pick, res) => { hatAdd(P, pick.帽子); return finishMake(P, pick, res); }; // 假的收藏：帽子先放一頂在手上，不然做出來沒有戴（決定 0231）
(function () {
  const want = decodeURIComponent((location.hash || "").slice(1));
  if (!want) return;
  window.__PM_NODOOR__ = true; // 截圖直接進畫面，不放開館布幕
  const [screen, arg, extra, big] = want.split(":");
  const start = async () => {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 沒關係 */ }
    setSave(newSave()); SAVE.tutorialDone = true; SAVE.gen2Migrated = true;
    SAVE.profiles.challenge = newProfile("challenge");
    useProfile("challenge");
    setRng(mulberry32(42));
    CATS.forEach(c => partOf(c).options.forEach(o => { if (!o.forbidden && !o.mix && o.limited !== "show" && o.limited !== "week" && !P.unlocked[c].includes(o.name) && o.name !== "皇冠" && o.name !== "斯拉夫蹲") P.unlocked[c].push(o.name); }));
    P.unlockCount = 8;
    capItems().forEach((c, i) => { if (i % 2 === 0) limitedBox(P).stock[c.opt] = 1; }); // 九頂鴨舌帽：壹半有材料，壹半用完了
    for (let i = 0; i < 150; i++) make(codexPick(Math.floor(RNG() * BASE_TOTAL)), { natural: 1 + Math.floor(RNG() * 99) });
    const legend = { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" };
    make(legend, { natural: 2 });
    make({ 稀有度: "普通", 心情: "俄國8+9", 顏色: "黑", 帽子: "棒球帽", 姿勢: "坐著" }, { natural: 9 });
    make({ 稀有度: "普通", 心情: "生氣", 顏色: "黃", 帽子: "沒有", 姿勢: "站著" }, { natural: 100 });
    const its = collectionItems("pepe");
    its.slice(0, 5).forEach((it, i) => placeInHall(P, i, it));
    const pk = pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + its[0].key); P.pillows[pk] = 1;
    P.plPrint = "p:" + its[0].key;
    for (let i = 0; i < 9; i++) visitorArrive(P, undefined, i > 1 ? { kind: "crowd", label: CROWD_KINDS[i - 2].label, n: CROWD_KINDS[i - 2].n[1] } : null); // 沒登入的兩位、七種散客各壹組
    ["portrait", "strange", "rare", "statue"].forEach(id => { P.seen[id] = 1; });
    P.chaptersRead[0] = true; P.chaptersRead[1] = true;
    dailyCommissions(P, P.day.date)[1].done = true;
    P.insp = 37; P.mood = 55; P.sanity = arg === "lowsan" || (screen === "vote" && extra === "lowsan") ? 28 : 64; P.myth = 3;
    if (arg === "bout") P.bout = { i: 3, left: 4 };
    if (arg === "quirk") P.quirks = [{ type: "phobia", cat: "帽子", opt: null, since: P.day.date, until: nowMs() + 5 * 86400000 + 5000, task: "calm", done: [] }, { type: "mania", cat: "顏色", opt: "綠", since: P.day.date, until: nowMs() + 2 * 86400000 + 5000, task: "hug", done: [P.day.date] }]; // 怪癖（決定 0046）
    if (typeof assignJob === "function") { assignJob(P, "historian"); P.skillTicks = { 鑑賞: true }; P.upgrades = { ped7: "2026-11-08", repair: "2026-11-08" }; while (P.hall.length < hallSize(P)) P.hall.push(null); }
    if (screen === "lobby" && /^pool/.test(arg || "")) UI.pool = { low: { lv: 2, dir: -1, band: "low", night: false, trace: [9, 7, 6, 4, 3, 3, 2], hits: 0 }, mid: { lv: 12, dir: 1, band: "mid", night: true, trace: [8, 9, 10, 11, 11, 12, 12], hits: 1 }, edge: { lv: 19, dir: 1, band: "edge", night: false, trace: [14, 15, 17, 18, 19, 19, 19], hits: 2 }, over: { lv: 24, dir: 1, band: "over", night: true, trace: [18, 19, 21, 22, 23, 24, 24], hits: 4 } }[arg.slice(4)] || { lv: 12, dir: 0, band: "mid", night: false, trace: [], hits: 0 };
    if (/^pnm/.test(arg || "")) { const k = its.map(i => i.key); P.nmSeq = 2; P.pepes[k[0]].nm = "小綠"; P.pepes[k[0]].nmSeq = 1; P.pepes[k[1]].tk = { no: 7, day: "2026-11-18", n: 1, stamp: false, was: "舊名" }; P.pepes[k[1]].nm = ""; P.pepes[k[2]].nm = "新名字"; P.pepes[k[2]].nmSeq = 2; P.pepes[k[2]].tk = { no: 12, day: "2026-11-18", n: 1, stamp: true, was: "舊" }; } // 取名的示範（決定 0133）
    setRng(null);
    // 假伺服器（mock_net.js）：賭場、銀行、館友證要登入才看得到，這裡換成假的 NET（不連網路），畫面用錄下來的伺服器回應。網址加 ?mock 任何畫面都用
    if (/^(casino|bank|pass|vote)$/.test(screen) || /[?&]mock\b/.test(location.search)) (await import("./mock_net.js")).installMock();
    // #vote → 全館投票（假伺服器；時間照 ?mock&vote=…）。#vote:history、:write（選寫下名字、打好名字）、:blank、:long（名字太長）、:edit（改票）、:confirm／:editconfirm（確認框）、:send（直接送出，看擋下來的樣子）；後面再加 :lowsan 是理智低
    if (screen === "vote") {
      const o = { history: { tab: "history" }, write: { pick: "write", name: "測試的名字" }, blank: { pick: "blank" }, long: { pick: "write", name: "壹貳參肆伍陸柒捌玖拾壹貳參肆" }, edit: { edit: true, pick: "return" }, confirm: { pick: "write", name: "測試的名字", confirm: true }, editconfirm: { edit: true, pick: "blank", confirm: true }, send: { pick: "write", name: "測試的名字", send: true } }[arg] || {};
      go("lobby", {}, { action: false }); setTimeout(() => PANELS.vote(o), 300); return;
    }
    // #scene（演第壹幕：有「再問壹次」的鈕）、:glass（第二幕的玻璃）、:shelf（圖書館的「幕」，第壹幕演過）、:blank（名牌空了的大廳）。字是假的，不是劇情
    // #walk、:2、:3（黑白格小房間三步，圖在 web/public/walk/，git 不收）、:4（推開以後；沒有檔案用灰塊和假的字）
    if (screen === "walk") { const W = await import("../panels/ui_walk.js"); UI.walkPreview = true; go("lobby", {}, { action: false }); setTimeout(() => W.openWalk(Math.max(0, (Number(arg) || 1) - 1)), 400); return; }
    if (screen === "crate" && /^hat(pick|home)1?$/.test(arg || "")) { const S = await import("./mock/hat_seed.js"); S.seedCrew(P, arg.endsWith("1")); if (arg.startsWith("hatpick")) UI.crateShow = "pick"; go("crate", {}, { action: false }); return; } // #crate:hatpick、:hathome：隊員的帽子有壹頂壞了；後面加 1：有壹頂剩最後壹次
    if (screen === "codex" && /^hats/.test(arg || "")) { const S = await import("./mock/hat_seed.js"), at = await S.seedCodex(P, extra); go("codex", { at }, { action: false }); if (extra === "open") setTimeout(() => { const b = document.querySelector(".hatswap-open"); if (b) b.click(); }, 600); return; } // #codex:hats（:away、:swapped、:stack、:open）：圖鑑換帽子，寫在 hat_seed.js
    if (screen === "workshop" && /^hats/.test(arg || "")) { const S = await import("./mock/hat_seed.js"); S.seedHats(P, arg); if (extra) P.wsPick.帽子 = extra; go("workshop", { tab: "帽子" }, { action: false }); return; } // #workshop:hats（:帽子名）：總開關打開的樣子
    if (screen === "hats" && /^news/.test(arg || "")) { const H = await import("../../../shared/social/hatcraft.js"), L = await import("../../../shared/core/logic.js"), all = L.allOpts("帽子"); P.unlocked.帽子 = arg === "news" ? all : ["沒有", "棒球帽", "毛帽", "皇冠"]; delete P.hats; P.limited.stock = {}; H.hatLoad(P); go("lobby", {}, { action: false }); setTimeout(() => PANELS.hatNews(), 300); return; } // #hats:news 打開那天的說明卡，全部解開；:newsfew 只解開兩頂
    if (screen === "pepe3d") { go("lobby", {}, { action: false }); (await import("./mock/pepe3d_mock.js")).openPepe3d(arg); return; } // #pepe3d、:acts、:five：完全立體的佩佩（試作）
    if (screen === "race3d") { go("lobby", {}, { action: false }); (await import("./mock/race3d_mock.js")).openRace3d(arg, extra); return; } // #race3d、:stack、:finish、:play：佩佩賽跑的立體跑道，只看跑道
    if (screen === "hats") { go("lobby", {}, { action: false }); const D = await import("./mock/hat_demo.js"), L = await import("../../../shared/core/logic.js"); D.showHatDemo(arg, L.allOpts("帽子")); return; } // #hats：帽子的共用零件（ui_hat.js）；#hats:swap 換帽子的視窗、#hats:names 要挑留哪個名字
    if (screen === "scene") {
      const S = await import("../panels/ui_scene.js"), C = await import("../../../shared/story/core.js"), B = await import("../../../shared/core/logic_base.js"), Q = await import("../../../shared/story/scenes.js"), t = todayStr(), wk = C.isoWeek(t), mon = C.weekMonday(t);
      const sc = (id, title, extra) => Object.assign({ id, title, until: B.addDays(t, 3) }, extra);
      const lib = { weeks: { [wk]: { name: wk, week: { title: "測試" }, days: {
        1: { scene: sc("s-dev-one", "測試壹", { plate: "blank", beats: [{ text: "這是測試用的第壹句。" }, { text: "第二句：等壹下會問你。" }, { ask: [{ label: "不要", again: "它又問了壹次。", max: 3 }, { label: "好", after: "（測試）選了「好」，先多出這壹句。" }] }, { text: "演完了。" }] }) },
        2: { scene: sc("s-dev-two", "測試貳", { plate: "back", beats: [{ text: "你抬頭。" }, { text: "上面寫著 {name}。", show: "glass" }] }) },
        3: { scene: sc("s-dev-three", "測試參", { duty: true, beats: [{ text: "最後壹幕。" }, { ask: [{ label: "答應" }, { label: "不答應" }], record: true }, { text: "記下來了。" }] }) } } } }, fallback: {}, spare: {} };
      S.setSceneDevLib(lib); P.scenes = {};
      if (arg === "dream") { // 夢的畫面：:dream（全部壹串）。字是假的；pencil 要 web/public/lookup/clean.webp，沒有就是小玻璃
        const dl = { weeks: { [wk]: { name: wk, week: { title: "測試" }, days: { 1: { scene: sc("s-dev-dream", "測試夢", { dream: true, beats: [{ text: "（測試）地板往上動了壹下。", show: "lift" }, { text: "（測試）玻璃那面，有字壹筆壹筆寫上去。", show: "pencil" }, { text: "（測試）壹個影子落下來。", show: "hat" }, { text: "（測試）已經戴在頭上了。", show: "hatin" }, { text: "（測試）只有頭能動。" }, { ask: [{ label: "點頭" }, { label: "搖頭" }], record: true }, { text: "（測試）結束。" }] }) } } } }, fallback: {}, spare: {} };
        S.setSceneDevLib(dl); go("lobby", {}, { action: false }); setTimeout(() => S.playScene(dl, Q.sceneById(dl, t, "s-dev-dream")), 400); return;
      }
      if (arg === "glass") P.scenes["s-dev-one"] = { day: t, at: mon, plate: "blank" };
      if (arg === "duty") P.scenes["s-dev-three"] = { day: t, at: mon, duty: true };
      if (arg === "shelf" || arg === "blank") P.scenes["s-dev-one"] = { day: t, at: mon, plate: "blank" };
      if (arg === "shelf") { go("origin", { tab: "shelf" }, { action: false }); return; }
      go("lobby", {}, { action: false });
      if (arg !== "blank" && arg !== "duty") setTimeout(() => S.playScene(lib, Q.sceneById(lib, t, arg === "glass" ? "s-dev-two" : "s-dev-one")), 400);
      return;
    }
    // #bundle:torch 拆布包（core/ui_bundle.js）：冒號後面是東西的 id；加 :act 有「活動」的小牌。名字和那句是假的，收起來以後再來壹個
    if (screen === "bundle") { const B = await import("./ui_bundle.js"), again = () => B.playParcel({ id: arg || "torch", name: "東西的名字", line: "這裡寫壹句，大約這麼長。", event: extra === "act" }).then(() => setTimeout(again, 700)); go("lobby", {}, { action: false }); setTimeout(again, 300); return; }
    // #sceneedit 畫地下的地圖（scene_edit.js）、#sceneedit:b1-shelf 直接開那壹張
    if (screen === "sceneedit") { await (await import("./scene_edit.js")).openSceneEdit(arg); return; }
    // #cellarlock（地下收藏庫首頁的鎖和門卡）、:lock 開星盤、:door0／:door1／:door3 開銅門（0、1、3 張紙片）、:solved 解開後的星盤
    if (screen === "cellarlock") { UI.lockPreview = true; const R = await import("../../../shared/cellar/ring_lock.js"), U = await import("../rooms/cellar/lock_ui.js"), L = R.ensureLock(P), n = /^door(\d)$/.exec(arg || ""); if (n) L.papers = +n[1]; if (arg === "solved") { L.st = "solved"; L.papers = 1; } go("cellar", {}, { action: false }); if (arg === "lock" || arg === "solved") setTimeout(() => U.openStarLock(), 300); if (n) setTimeout(() => U.openCopperDoor(), 300); return; }
    // #lobbypaper（細光＋舊圖鈕）、:on 疊圖打開、:fall 掉紙、:copy 換第二張圖；圖在 web/public/lobby/plan-a.webp、plan-b.webp
    if (screen === "lobby" && /^pet/.test(arg || "")) { // 門口打字的畫面：#lobby:pet 還沒打、petask 打字的框、petdone 打好了、petend 打好以後的句子。字都是假的
      const T = await import("../../../shared/story/core.js"), C = await import("../../../shared/story/choice.js"); UI.petLib = T.storyLibrary({ "2026-W49/week.json": { start: "2026-11-30", title: "範例" }, "2026-W49/d1.json": { date: "2026-11-30", petName: { btn: "寫上去", note: "這是範例的小字，壹行", ok: "就這個", back: "等壹下", after: ["{petName}抬起頭，看了你壹眼。", "牌子的邊邊有點鬆。"] } } }); C.setChoiceBook(UI.petLib.choice);
      P.petName = /done|end/.test(arg) ? extra || "壹二三四五六" : ""; go("lobby", {}, { action: false }); if (/ask|end/.test(arg)) setTimeout(() => ADDONS.petCard(), 300); return;
    }
    if (screen === "lobbytrace") { UI.tracePreview = arg; go("lobby", {}, { action: false }); return; } // 大廳的小東西：#lobbytrace:bead
    if (screen === "lobbypaper" && arg === "all") { // 地圖邊邊的小東西都在：小圖的鈕、左下的入口、牌子（最長的名字，#lobbypaper:all:名字 可以換）
      const T = await import("../../../shared/story/core.js"), C = await import("../../../shared/story/choice.js"); UI.petLib = T.storyLibrary({ "2026-W49/week.json": { start: "2026-11-30", title: "範例" }, "2026-W49/d1.json": { date: "2026-11-30", petName: { btn: "寫上去", note: "這是範例的小字，壹行", ok: "就這個", back: "等壹下", after: ["{petName}抬起頭，看了你壹眼。"] } } }); C.setChoiceBook(UI.petLib.choice);
      P.petName = extra || "WWWWWW"; UI.paperPreview = UI.walkPreview = true; go("lobby", {}, { action: false }); return;
    }
    if (screen === "lobbypaper") { UI.paperPreview = arg === "fall" || arg === "copy" ? arg : true; UI.paperOpen = arg === "on"; go("lobby", {}, { action: false }); return; }
    // #origin:map:who 晚上點開「館」（三位常客晚上改列在館裡）；後面加地點看別的地方（#origin:map:who:m-nightmarket）；:in 是有幾位來了館裡的樣子（#origin:map:in:m-nightmarket，名單是假的）
    if (screen === "origin" && arg === "map" && ["who", "in"].includes(extra)) { UI.mapHour = big ? 14 : 20; const spot = big || "m-hall"; P.story.spots = Object.assign({}, P.story.spots, { [`m:${spot}/dev`]: todayStr() }); /* 還看不清的地方也打開 */ if (extra === "in") UI.mapHouse = await (await import("./mock/map_house.js")).fakeHouse(); go("origin", { tab: "map" }, { action: false }); setTimeout(() => { const b = $(`.map-spot[data-id="${spot}"]`); if (b) b.click(); const m = $(".map-more"); if (m && m.offsetParent) { m.click(); $(".map-side").setAttribute("data-only", "1"); /* 手機的抽屜拉開本來就蓋住後面的地圖：點擊檢查只量抽屜 */ } }, 600); return; }
    // #origin:map:job（任務「哪裡變了」還沒找到）、:miss 點錯、:hit 找到、:clip 要找的在夾頁；後面再加 :two 就有兩題
    if (screen === "origin" && arg === "map" && ["job", "miss", "hit", "clip"].includes(extra)) { const W = (await import("../panels/ui_story.js")).curWeek(), D = W && W.days[W.days.length - 1]; if (D) { D.daily.push({ id: "dev-map", kind: "map", daily: true, day: D.n, date: todayStr(), at: extra === "clip" ? "m-seals" : "m-sluice", reward: { mood: 1 }, giver: "postman", says: "（測試）水邊有人來說，門停的地方跟昨天不壹樣。你去看看。", done: "（測試）就是那裡。我記下來了。" }); } if (big === "two" && D) D.daily.push({ id: "dev-map2", kind: "map", daily: true, day: D.n, date: todayStr(), at: "m-cafe", reward: { mood: 1 }, giver: "postman", says: "（測試）第二題的提示。", done: "（測試）第二題找到了。" }); go("origin", { tab: "map" }, { action: false }); if (extra === "miss" || extra === "hit") setTimeout(() => { const b = $(`.map-spot[data-id="${extra === "hit" ? "m-sluice" : "m-cafe"}"]`); if (b) b.click(); }, 600); return; }
    // #crate（地下重造的木箱）、:board 直接進 B1 那壹場、:pick 選隊員；第三段是理智：#crate:b1-aisle:20
    if (screen === "crate" && +extra) P.sanity = +extra;
    if (screen === "crate" && arg === "been") { CELLAR_FOES.forEach((f, i) => { P.cellar.how = Object.assign(P.cellar.how || {}, { [f.id]: i % 3 === 2 ? { push: todayStr(), find: todayStr(), talk: todayStr() } : i % 3 ? { talk: todayStr() } : { push: todayStr(), talk: todayStr() } }); }); go("crate", {}, { action: false }); for (let i = 0; i < 80 && !document.querySelector(".crate-been"); i++) { await new Promise(r => setTimeout(r, 200)); const l = [...document.querySelectorAll(".crate-place")].pop(); if (l) l.click(); } return; } // 每種牠都過過幾種過法：入口那排印章（選到「隨便走走」）
    // #crate:hold 場上第二隻拿著要還的東西（選到你）：看誰拿著、「還給牠」寫在誰手上
    if (screen === "crate" && arg === "hold") { UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), t = s && s.things.find(x => x.take); if (!t) return; Object.assign(t, { held: s.units.find(u => u.kind === "pepe").id, seen: true, since: 1 }); Object.assign(s, { mode: "turn", round: 2 }); b.s = s; b.pick("you"); return; }
    // #crate:boxgood、:boxodd、:boxbad 寶箱放在你旁邊，點它就打開；第三段 seep 縫裡透光、gold 箱底有布包、open 已經開過
    const boxAt = screen === "crate" && /^box(good|odd|bad)$/.exec(arg || "");
    if (boxAt) { UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), y = s && s.units.find(u => u.id === "you"); if (!y) return; const ok = (x, z) => s.map[z] && s.map[z][x] === "." && !s.units.some(u => u.x === x && u.y === z) && !s.things.some(t => t.x === x && t.y === z), lamp = (x, z) => s.lamps.some(l => Math.abs(l[0] - x) + Math.abs(l[1] - z) < 2), free = s.map.flatMap((r, z) => [...r].map((_, x) => [x, z])).find(([x, z]) => ok(x, z) && !lamp(x, z) && ok(x + 1, z) && ok(x, z + 1) && ok(x, z - 1)) || [y.x, y.y - 1]; Object.assign(y, { x: free[0] + 1, y: free[1] }); s.things = s.things.filter(t => t.id !== "chest").concat({ id: "chest", x: free[0], y: free[1], name: "寶箱", text: "測試用的箱子。", art: "chest", chest: boxAt[1], opened: extra === "open", seen: extra === "open", item: boxAt[1] === "good" ? "cocoa" : null, san: boxAt[1] === "bad" ? 1 : 0 }); b.s = s; if (extra === "seep") b.view.seep(true); if (extra === "gold") { const lid = b.view.lid; b.view.lid = (ev, then) => lid(ev, then, true); } return; }
    // #crate:dark 燈都熄了：站在暗處的隊員，牌子寫「暗處」（選到你）；:dark:long 旁邊那樣東西的名字很長
    if (screen === "crate" && arg === "dark") { UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s); if (!s) return; Object.assign(s, { mode: "turn", round: 2, lamps: [] }); s.units.forEach(u => { if (u.side === "us") u.light = 0; }); if (extra === "long") s.things.forEach(t => { t.name = "還沒寫完的作品牌"; }); b.s = s; b.pick("you"); return; }
    // #crate:know 剛看懂牠（沒過，牠生氣了）：小卡、牠腳邊的牌子、名字變成可以點、推牠的鈕有 ＋1
    if (screen === "crate" && arg === "know") { UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), f = s && s.units.find(u => u.side === "foe" && !u.minion), y = s && s.units.find(u => u.id === "you"), p = s && s.units.find(u => u.kind === "pepe"); if (!f) return; Object.assign(s, { mode: "turn", round: 2 }); Object.assign(y, { x: f.x, y: f.y + 2 }); Object.assign(p, { x: f.x, y: f.y + 1 }); Object.assign(f, { known: true, angry: true }); b.s = s; b.pick(p.id); await new Promise(r => setTimeout(r, 300)); const n = document.querySelector(".crate-foe-n.known"); if (n) n.click(); return; }
    // #crate:frame 空畫框：牠亮了招、站在框前面的旁邊，佩佩壹撞就撞過去，你站在另壹幅前面；後面加 :b3-turn、:b3-long 換底圖（shared/cellar/board.js 的 bdCover）
    if (screen === "crate" && arg === "frame") { UI.crateShow = extra || "b3-gaps"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), f = s && s.units.find(u => u.side === "foe" && !u.minion), y = s && s.units.find(u => u.id === "you"), p = s && s.units.find(u => u.kind === "pepe"); if (!f || !s.front) return; const free = (x, z) => s.map[z] && s.map[z][x] && s.map[z][x] !== "#" && !s.units.some(u => ![f, y, p].includes(u) && u.x === x && u.y === z), hit = s.front.flatMap(([x, z]) => [[1, 0], [-1, 0], [0, 1]].map(([dx, dz]) => [x, z, dx, dz])).find(([x, z, dx, dz]) => free(x, z) && free(x + dx, z + dz) && free(x + dx * 2, z + dz * 2)); if (!hit) return;
      const [x, z, dx, dz] = hit, mine = s.front.find(c => (c[0] !== x || c[1] !== z) && (c[0] !== x + dx * 2 || c[1] !== z + dz * 2)); Object.assign(s, { mode: "turn", round: 2, planned: 1 }); Object.assign(f, { x: x + dx, y: z + dz, big: false, intent: { k: "line", cells: [1, 2, 3].map(i => [dx * i, dz * i]), n: 1, san: 0 } }); Object.assign(p, { x: x + dx * 2, y: z + dz * 2 }); if (mine) Object.assign(y, { x: mine[0], y: mine[1] }); b.s = s; b.pick(p.id); return; }
    // #crate:last 做完還有效的都擺出來：鼓勁、小抄、擋著、看懂、安撫、走不動
    if (screen === "crate" && arg === "hurt") { await (await import("./mock/crate_hurt.js")).openHurt(extra, () => { UI.crateShow = "board"; go("crate", {}, { action: false }); }); return; } // #crate:hurt 滿的、受傷的、剩壹點的、蹲著的各壹隻；#crate:hurt:team 四個人壹起
    if (screen === "crate" && arg === "last") { UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), f = s && s.units.find(u => u.side === "foe" && !u.minion), p = s ? s.units.filter(u => u.kind === "pepe") : []; if (!f || !p[1]) return; Object.assign(s, { mode: "turn", round: 2, rallyN: 2 }); s.players[0].crib = 30; Object.assign(p[0], { x: f.x, y: f.y + 1 }); p[1].guard = true; Object.assign(f, { known: true, calmed: true, rooted: true }); const x = document.querySelector(".crate-say-x"); if (x) x.click(); /* 真的玩到這裡，進場說明早就收起來了 */ b.s = s; b.pick(p[0].id); return; }
    // #crate:finds 帶著收著的那幾樣進場、道具匣打開（:finds:glove 選好要拉誰那壹步、:finds:torch 影子在地上、:finds:bell 用了多走幾步的）；:findpick 選道具那頁
    if (screen === "crate" && /^find(s|pick)$/.test(arg || "")) {
      const own = extra || "glove", bag = P.story.bag; P.cellar = P.cellar || {}; P.cellar.finds = Object.assign({ glove: "2020-01-01", torch: "2020-01-01", bell: "2020-01-01" }, { [own]: todayStr() }); if (arg === "findpick") P.cellar.floorsDone = { 1: 1, 2: 1 }; ["dn:熱可可", "dn:水桶", "dn:小抄", "dn:舊傘"].forEach((k, i) => { if (i < 2 || arg === "findpick") bag[k] = 2; }); UI.crateShow = arg === "finds" ? "board" : "pick"; go("crate", {}, { action: false }); const wait = async ok => { for (let i = 0; i < 100 && !ok(); i++) await new Promise(r => setTimeout(r, 200)); return ok(); };
      if (arg === "findpick") { const t = await wait(() => [...document.querySelectorAll(".crate-pick-tabs button")].pop()); if (t) t.click(); return; } if (!await wait(() => window.__board && !window.__board.busy)) return;
      const b = window.__board, s = structuredClone(b.s), y = s.units.find(u => u.id === "you"), f = s.units.find(u => u.side === "foe" && !u.minion); Object.assign(s, { mode: "turn", round: 2 }); Object.assign(y, { x: 3, y: 6 }); if (extra === "torch") { s.shade = { x: 3, y: 4 }; f.intent = null; } if (extra === "bell") s.units.forEach(u => { if (u.side === "us") u.step = u.mv + 2; }); b.s = s; b.pick("you"); if (extra === "torch" || extra === "bell") return;
      await new Promise(r => setTimeout(r, 300)); [...document.querySelectorAll(".crate-acts .k-item")].forEach(x => x.click()); if (extra === "glove") { await new Promise(r => setTimeout(r, 200)); document.querySelector(".crate-acts .crate-item").click(); } return;
    }
    // #crate:rules 牆上的卷軸打開
    if (screen === "crate" && arg === "rules") { go("crate", {}, { action: false }); for (let i = 0; i < 80 && !document.querySelector(".crate-rules"); i++) await new Promise(r => setTimeout(r, 200)); const b = document.querySelector(".crate-rules"); if (b) b.click(); return; }
    // #crate:worn 走完壹場的結算，磨到三頂；:wornout 有壹頂壞了；:wornlast 鴨舌帽的最後壹次用掉了；:worn0 沒磨到
    if (screen === "crate" && /^worn/.test(arg || "")) { const D = await import("./mock/hat_demo.js"); window.__hatWorn = D.WORN_FAKE[arg].map(([name, from, to, last, noFix]) => ({ name, from, to, last, noFix })); UI.crateShow = "board"; go("crate", {}, { action: false }); for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board; if (!b) return; await new Promise(r => setTimeout(r, 2500)); const s = structuredClone(b.s); s.over = "win"; s.how = "find"; b.s = s; b.finish(); return; }
    // #crate:gift 活動裡三個人走完的結算；:gift2 兩個人、籌碼還沒連上；:giftfull 道具都存滿了；:giftagain 這場活動拿過了；:gifthome 找人出發那頁、:gifthomedone 拿過了（決定 0236）
    if (screen === "crate" && /^gift(2|full|again|home|homedone)?$/.test(arg || "")) {
      const N = NUM.events.coopBoost, ev = "dev/gift", bag = P.story.bag; if (/again|done/.test(arg)) P.cellar.gift = { seen: [ev] }; ["dn:熱可可", "dn:小抄", "dn:水桶", "dn:舊傘"].forEach((k, i) => { bag[k] = arg === "giftfull" ? NUM.cellarBoard.item.keep : [1, 3, 0, 2][i]; }); if (NUM.hats.open) bag["hm:帽布"] = 5;
      window.__gift = { crew: arg === "gift2" ? ["小花"] : ["小花", "八個字的館友名"], boost: { id: ev, kind: "coopBoost", until: nowMs() }, paid: arg === "gift2" ? null : { found: N.chips } };
      UI.crateShow = /home/.test(arg) ? "" : "board"; go("crate", {}, { action: false }); if (/home/.test(arg)) return; for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board; if (!b) return; await new Promise(r => setTimeout(r, 2500)); const s = structuredClone(b.s); s.over = "win"; s.how = "find"; b.s = s; b.finish(); return;
    }
    // #crate:parcel 寶箱箱底的布包：走完拆開（活動那晚；後面加 :orn-gold、:chest-copper、:torch、:mats 指定拆出哪壹樣）；:parcelkeep 沒過先收著；:parcelsee 剛開到箱子；:parcelhome 入口那句、:parcelnight 活動那晚（shared/cellar/parcel.js）
    if (screen === "crate" && /^parcel(keep|see|home|night)?$/.test(arg || "")) {
      const day = todayStr(), at = /home|night/.test(arg); P.cellar.box = { dry: 6, day: "2026-01-01", wk: arg === "parcelnight" ? addDays(day, new Date(day).getUTCDay() === 1 ? 1 : -1) /* 這週開過、不是今天 */ : "2026-01-01", got: "2026-01-01" }; if (/^parcel(keep)?$/.test(arg)) Object.assign(P.cellar.box, { parcel: { day, ev: "dev/box" }, got: day }); if (/^parcel(night)?$/.test(arg)) window.__boxEv = { id: "dev/box", date: day };
      if (extra) NUM.cellarParcel.order.flat().filter(id => id !== extra).forEach(id => (LIMITED_ITEMS.some(x => x.id === id) ? grantLimited(P, id, day) : ((P.cellar.finds = P.cellar.finds || {})[id] = day)));
      UI.crateShow = at ? "" : "board"; go("crate", {}, { action: false }); if (at) { for (let i = 0; i < 80 && !document.querySelector(".crate-place"); i++) await new Promise(r => setTimeout(r, 200)); const l = [...document.querySelectorAll(".crate-place")].pop(); if (l) l.click(); return; }
      for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board; if (!b) return; await new Promise(r => setTimeout(r, 2500)); const s = structuredClone(b.s), box = s.things.find(t => t.chest), y = s.units.find(u => u.id === "you"); if (!box) return; box.chest = "odd"; box.item = null; box.san = 0;
      if (arg === "parcelsee") { Object.assign(y, { x: box.x, y: box.y + (box.y ? -1 : 1) }); b.s = s; await b.act("you", { k: "see", to: box.id }); return; } Object.assign(box, { opened: true, seen: true }); s.over = arg === "parcelkeep" ? "fail" : "win"; s.how = "find"; b.s = s; b.finish(); return;
    }
    // #crate:hats 場上看哪些是帽子給的：:hats 招可以按、:hatsno 招用完了、:hatsyou 你說話有帽子加的、:hatsfirst 同上、第 1 回合（有黃字）、:hatsroll 重擲的骰子牌停著、:hatson 不用按的、:hatsbroke 有招的帽子壞了、:hatsdull 不用按的壞了、:hatspink 帽子讓你推多幾點、:hatspick 選隊員點開說明
    if (screen === "crate" && /^hats(no|you|first|roll|on|pick|pink|broke|dull)?$/.test(arg || "")) {
      const team = [["巫師帽", "傷心"], ["皇冠", "生氣"], [arg === "hatspink" ? "花環" : "紳士帽", "開心"]].map(([帽子, 心情]) => make({ 稀有度: "稀有", 心情, 顏色: arg === "hatspink" ? "粉" : "橘", 帽子, 姿勢: "站著" }, { natural: 60 }).key); localStorage.setItem("pm4_crate_team", JSON.stringify(team));
      UI.crateShow = arg === "hatspick" ? "pick" : "board"; go("crate", {}, { action: false }); if (arg === "hatspick") return; for (let i = 0; i < 100 && (!window.__board || window.__board.busy); i++) await new Promise(r => setTimeout(r, 200)); const b = window.__board, s = b && structuredClone(b.s), f = s && s.units.find(u => u.side === "foe" && !u.minion), y = s && s.units.find(u => u.id === "you"), p = s ? s.units.filter(u => u.kind === "pepe") : []; if (!f || !p[1]) return;
      Object.assign(s, { mode: "turn", round: arg === "hatsfirst" ? 1 : 2 }); f.known = true; const me = /^hats(you|first|roll)$/.test(arg) ? y : arg === "hatson" || arg === "hatsdull" ? p[1] : p[0]; if (arg === "hatsbroke" || arg === "hatsdull") { me.out = true; [me.hat, me.left].forEach(o => Object.keys(o).forEach(k => { o[k] = 0; })); } Object.assign(me, { x: f.x, y: f.y + 1 }); if (arg === "hatsno") p[0].left.rally = 0; if (arg === "hatsyou" || arg === "hatsfirst") s.players[0].crib = 30; b.s = s; b.pick(me.id); if (arg === "hatsroll") document.querySelector(".crate-say-x")?.click(), b.roll({ skill: "偵查", chance: 30, roll: 75, ok: false, again: 70, hold: 6e5 }); return;
    }
    // #crate:caps 選隊員，隊裡戴九頂鴨舌帽的前三頂（:caps3、:caps6 從第幾頂開始）；:capsgo、:capsgo3 直接進場
    const capAt = screen === "crate" && /^caps(go)?(\d?)$/.exec(arg || "");
    if (capAt) { const team = capItems().slice(+capAt[2] || 0).slice(0, 3).map(c => make({ 稀有度: "稀有", 心情: "開心", 顏色: "橘", 帽子: c.opt, 姿勢: "站著" }, { natural: 60 }).key); localStorage.setItem("pm4_crate_team", JSON.stringify(team)); }
    // #crate:asked 首頁有兩個邀請中的位子（還沒回覆）；:asked1 只有壹個
    if (screen === "crate" && /^asked1?$/.test(arg || "")) { UI.crateAsked = arg === "asked1" ? ["乙"] : ["乙", "八個字的館友名"]; go("crate", {}, { action: false }); return; }
    // #crate:lend 找人那張單子有館友的佩佩可以借；:lent 已經借了壹隻站在位子上；:lentgo 帶著牠進場（決定 0224）
    if (screen === "crate" && /^len(d|t|tgo)$/.test(arg || "")) {
      const mk = o => pepeKey(Object.assign({ 稀有度: "稀有", 心情: "傷心", 顏色: "藍", 帽子: "皇冠", 姿勢: "站著" }, o)), at = nowMs(), w = (nick, key, d) => ({ nick, key, at: at - d * 86400000 });
      const ks = [mk({ 帽子: "巫師帽" }), mk({ 稀有度: "傳說級稀有", 心情: "生氣", 顏色: "黑", 姿勢: "倒立" }), mk({ 心情: "開心", 帽子: "礦工帽", 姿勢: "比讚" }), mk({ 心情: "微醺", 顏色: "粉" })];
      UI.crateLend = { 1: { wisps: { a: w("小花", ks[0], 0), b: w("八個字的館友名", ks[1], 1) } }, 2: { wisps: { a: w("小花", ks[2], 2), b: w("八個字的館友名", ks[3], 3) } } };
      UI.crateLoan = arg !== "lend"; UI.crateShow = { lend: "ask", lentgo: "board" }[arg] || ""; go("crate", {}, { action: false }); return;
    }
    // #crate:hang 掛畫間：佩佩站在拉桿旁邊、牠在影子裡；後面加 :armed 拉了還沒掉、:down 掉下來以後、:both 旁邊也有牠（鈕可以換）、:us 你站在影子裡、:out 隊友拉了，影子裡的你可以再走壹次、:far 選的那隻沒站在拉桿旁邊、:empty 影子裡沒有牠
    // #crate:shelf 排架間：佩佩站在書架旁邊；後面加 :us 你站在會倒到的地方、:two 站在兩座中間、:both 旁邊也有牠、:fallen 倒完了、:water 往水那邊倒完、:pin 單獨推了壹座壓住牠、:day 照今天的站法
    // #crate:cart 失物間：佩佩站在推車旁邊；後面加 :hit 牠在路上、:us 你在路上
    // #crate:deck 轉台間；:look 轉之前的預告、:full 木台四格站滿（:lookfull 兩個都要）
    if (screen === "crate") { const R = await import("./mock/machine_rooms.js"); if (arg === "hang") { await R.openHang(extra, () => { UI.crateShow = "r-3h"; go("crate", {}, { action: false }); }); return; } if (arg === "cart") { await R.openCart(extra, () => { UI.crateShow = "r-1h"; go("crate", {}, { action: false }); }); return; } if (arg === "shelf") { await R.openShelf(extra, () => { UI.crateShow = "r-4j"; go("crate", {}, { action: false }); }); return; } if (arg === "deck") { await R.openDeck(extra || "", () => { UI.crateShow = "r-2h"; go("crate", {}, { action: false }); }); return; } }
    if (screen === "crate") { UI.crateShow = capAt ? (capAt[1] ? "board" : "pick") : arg || ""; go("crate", {}, { action: false }); return; }
    if (screen === "fusion" && arg === "pick") { UI.fusion = null; go("fusion", {}, { action: false }); setTimeout(() => $(".altar-pick").click(), 300); return; } // #fusion:pick：挑爸爸
    // #fusion2:hats 帽子打開以後，爸媽都戴帽子；:hatson 開關開著；:hatsnone 手上沒有這頂；:party 兩個人壹起融合的框（不用登入）
    if (screen === "fusion2" && arg) {
      (await import("./mock/hat_seed.js")).seedHats(P, "hats"); if (arg === "hatsnone") { P.hats.list = P.hats.list.filter(x => x.hat !== "皇冠" || x.on); delete P.limited.stock.皇冠; }
      const mk = (c, hat) => { const k = pepeKey({ 稀有度: "稀有", 心情: "開心", 顏色: c, 帽子: hat, 姿勢: "站著" }); P.pepes[k] = P.pepes[k] || { n: 1 }; return k; }, a = mk("綠", "皇冠"), b = mk("紅", arg === "hatsnone" ? "棒球帽" : "巫師帽");
      UI.fuseKeep = arg === "hatson"; UI.fusion = [{ key: a }, { key: b }]; go("fusion", {}, { action: false }); if (arg === "party") (await import("./mock/party_mock.js")).mockParty(a); return;
    }
    if (screen === "fusion2") { const it = collectionItems("pepe"); UI.fusion = [{ key: it[0].key }, { key: it[1].key }]; go("fusion", {}, { action: false }); return; }
    if (screen === "jobpick") { P.job = null; P.perk = null; P.flaw = null; go("lobby", {}, { action: false }); setTimeout(() => pickJob(), 200); return; }
    if (screen === "darkroom") P.dark = true; // 燈真的熄了，門、光圈才在對的位置（12-24）
    applyBodyState();
    if (screen === "title") { setP(null); go("title", {}, { action: false }); return; }
    if (screen === "titlehover") { setP(null); go("title", {}, { action: false }); setTimeout(() => [...document.querySelectorAll(".t-actions .btn")].pop().dispatchEvent(new MouseEvent("mouseenter")), 300); return; }
    // #reveal:hatout 做完，那頂帽子磨到 0%
    if (screen === "reveal" && arg === "hatout") { const pick = { 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子: "皇冠", 姿勢: "比讚" }; go("reveal", { pick, hatTo: 0, res: make(pick, { natural: 50 }) }, { action: false }); return; }
    // #reveal:legend 做到傳說級（有「換帽子」），手上有幾頂可以換
    if (screen === "reveal" && arg === "legend") { (await import("./mock/hat_seed.js")).seedHats(P, "hats"); const pick = { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "棒球帽", 姿勢: "比讚" }; ["超稀有", "傳說級稀有"].forEach(r => { if (!P.unlocked.稀有度.includes(r)) P.unlocked.稀有度.push(r); }); go("reveal", { pick, res: make(pick, { natural: 2 }) }, { action: false }); return; }
    if (screen === "reveal") { go("reveal", { res: make({ 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子: "皇冠", 姿勢: "比讚" }, { natural: 1 }) }, { action: false }); return; }
    if (screen === "roll") { go("reveal", { pick: Object.assign({}, legend), roll: { total: 7, faces: [0, 7] } }, { action: false }); return; }
    if (screen === "focus") { go("gallery", {}, { action: false }); setTimeout(() => focusExhibit(exhibitById(extra || "strange")), 300); return; }
    if (screen === "ending") { go("ending", { id: arg || "curator" }, { action: false }); return; }
    // 簽到卡、簽到日曆（11-09，決定 0030）：#signin、#calendar；兌換所（決定 0032）：#shop，放好 40 枚週章
    if (screen === "shop") storyState(P).stamps = 40;
    // #pass:blank → 館友證「佩佩與書」那頁，已經讀懂 u-m-count（看多出來的那壹格空白，W48 d7）
    if (screen === "pass" && arg === "blank") { P.understood = Object.assign({}, P.understood, { [PASS_BLANK_AFTER]: todayStr() }); go("lobby", {}, { action: false }); setTimeout(() => PANELS.pass({ tab: "pepe" }), 300); return; }
    // #casino:德州 → 直接進德州（假伺服器 ?mock&holdem=play／full／other／over／wait／join；沒帶 holdem 或 holdem=open 就是還沒開桌）
    const CAS_GAME = { 德州: "holdem", holdem: "holdem", 轉盤: "wheel", 賽跑: "race", 賽馬: "race" }[arg]
// @retired 差壹畫 到期 2027-03-31 換成佩佩賽跑了（決定 0265）
      || { 差壹畫: "miscount" }[arg]
// @retired-end
    ;
    if (screen === "casino" && CAS_GAME) { go("lobby", {}, { action: false }); setTimeout(async () => { const P0 = await import("../panels/ui_party.js"), C0 = await import("../rooms/casino/ui_casino.js"); if (/[?&]holdem=(?!open)/.test(location.search)) { P0.PARTY_HOOKS.holdem.open("mock-pid"); return; } if (PANELS.casino) PANELS.casino({ tab: "table" }); setTimeout(() => { const cs = C0.casinoState(); if (cs) { cs.game = CAS_GAME; C0.casinoRefresh(); } }, 500); }, 300); return; }
    if (screen === "pass" && /^hats/.test(arg || "")) { const D = await import("./mock/hat_demo.js"); go("lobby", {}, { action: false }); setTimeout(() => { D.hatsFake(P, arg); PANELS.pass({ tab: "deco" }); setTimeout(() => { const e = document.querySelector(".ph-sec"); if (e) e.scrollIntoView({ block: "start" }); }, 900); }, 300); return; }
    // #pass:caps → 背包頁的九頂帽子做到一半；#pass:capsall → 都拿到，壹半的材料用掉了；#capcard → 大廳跳拿到帽子的卡（網址要加 ?notice；不用 #pass 開頭：照圖工具會替那些畫面按掉卡片）
    if ((screen === "pass" && /^caps/.test(arg || "")) || screen === "capcard") {
      const day = todayStr(), ago = n => addDays(day, -n);
      P.failed = {}; delete P.badges.failed;
      P.unlocked.帽子 = P.unlocked.帽子.filter(h => !capItems().some(c => c.opt === h)); // 上面那輪把全部帽子打開了：這裡要從沒拿到開始
      limitedBox(P).stock = {};
      if (arg === "capsall") { capItems().forEach((c, i) => { grantLimited(P, c.id, day); if (i % 2 === 0) limitedBox(P).stock[c.opt] = 1; }); if (NUM.hats.open) (await import("./mock/hat_seed.js")).seedCaps(P); P.caps = { talk: ["a", "b"], rest: 1, sea: 2, loss: 1, odd: 0, bad: 0, sold: 0, hold: { flashcar: ago(2), islandforge: ago(1) }, base: {} }; }
      else { P.cellar.how = { a: { talk: day }, b: { talk: day } }; P.caps = { talk: [], rest: 2, sea: 1, loss: 0, odd: screen === "capcard" ? 1 : 0, bad: 0, sold: 0, hold: { flashcar: ago(2), islandforge: ago(1) }, base: {} }; }
      go("lobby", {}, { action: false });
      setTimeout(() => { if (screen === "capcard") ADDONS.capsTick({ stocks: { greeneye: 1 } }); else PANELS.pass({ tab: "deco" }); if (screen !== "capcard") setTimeout(() => { const e = document.querySelector(".cap-i"); if (e) e.closest(".sp-sec").scrollIntoView({ block: "start" }); }, 900); }, 300);
      return;
    }
    if (screen === "signin" || screen === "calendar" || screen === "shop" || screen === "casino" || screen === "pass" || screen === "today") { go("lobby", {}, { action: false }); setTimeout(() => PANELS[screen] && PANELS[screen](screen === "casino" && arg && arg !== "lowsan" ? { tab: CAS_ALIAS[arg] || arg } : undefined), 300); return; } // #casino:餐車 → 賭場開在那一頁（casTabOf 認得的名字：table、diner…）
    if (screen === "bank") { UI.bankTab = arg && arg !== "lowsan" ? BANK_ALIAS[arg] || arg : "home"; if (arg === "載入中") { UI.bankTab = "home"; UI.bankHall = null; UI.bankLoading = true; } /* 停在載入中 */ else if (UI.bankTab === "home") { UI.bankHall = homeDemo(extra); UI.bankAt = Date.now(); } /* 首頁的假資料：#bank:首頁:新帳號／欠錢／保證金／無經濟／無歷史／壹筆／大數字／負淨值 */ if (UI.bankTab === "fx" && extra) { if (extra === "order") UI.fxForm = { side: "long", lev: 20, mode: "order", margin: 100000, stopOn: true, stop: 0.5, takeOn: false, take: 1, days: 3, at: "", atFor: "" }; else if (extra === "spot") UI.bankTab = "fxa"; /* 現貨換匯在外資帳戶那一頁 */ else UI.fxView = extra; } if (UI.bankTab === "stock" && extra === "us") { UI.bankStock = 999; UI.usPay = "twd"; } if (UI.bankTab === "stock" && extra === "sell") { UI.bankStock = 999; UI.bankSide = "sell"; } if (UI.bankTab === "copy" && extra) { UI.copyView = extra; } if (extra === "lead" && UI.bankTab !== "copy") { UI.bankLead = true; UI.fxView = undefined; } go("bank", {}, { action: false }); return; } // #bank:股票 → 銀行開在那一頁（report、flow、stock、save、loan、bond、copy；#bank:跟單:find、:mine、:lead；#bank:外匯:order、:chart、:pos、:orders、:spot（現貨換匯）；#bank:股票:us（最後那支美股、用籌碼付）；#bank:股票:lead、#bank:外匯:lead ＝ 切到帶單帳戶）
    // #tasks：每日任務的畫面零件（11-20，ui_tasks.js），假資料；#tasks:full 是領得到的樣子
    if (screen === "tasks") {
      go("lobby", {}, { action: false });
      setTimeout(() => {
        const m = overlay("nb-story", "每週劇情", "每週劇情和劇情線", "book"), full = arg === "full";
        const ms = [100, 200, 300, 400, 500].map((at, i) => ({ at, state: full ? (i < 2 ? "claimed" : i < 4 ? "ready" : "wait") : (i < 1 ? "claimed" : "wait"), reward: {}, chips: at === 400 ? 200000 : 0, box: at === 300 || at === 500 }));
        const txt = v => ({ 100: "心情 +5", 200: "靈感 +3", 300: "週章 1 枚、籌碼禮盒", 400: "靈感 +4、籌碼 200,000", 500: "週章 1 枚、物品、籌碼禮盒" })[v.at];
        const mk = (kind, text, state, giver, says, done, pts, n, tgt, where) => taskCard({ t: { kind, giver, says, done }, sayText: giver && says ? (state !== "todo" && done ? done : says) : null, text, kindIcon: TASK_ICON[kind], pts, n, tgt, reward: { insp: 1, mood: 1 }, state, where, onGo() {}, onClaim() {} });
        m.surface.replaceChildren(h("div", { class: "sp-body" }, h("section", { class: "sp-sec" }, h("h3", null, "今天的每日任務（第 5 天）"),
          ptsPanel({ td: full ? 120 : 65, cap: 120, wk: full ? 340 : 160, goal: 500, ms, milesText: txt, onClaim() {} }),
          h("ul", { class: "sp-tasks" },
            mk("food", "到餐車吃一樣東西", "todo", "hall", "今天的葡萄酒，我推。", "", 15, 0, 1, true),
            mk("casino", "在賭場打一手 21 點", "done", "yuga", "來一手，輸贏隨你。", "手氣不錯嘛。", 20, 1, 1, true),
            mk("sign", "簽到", "claimed", "clerk", "蓋個章再走。", "章蓋好了，慢走。", 10, 1, 1, true),
            mk("stockLook", "看一支集團股的走勢", "todo", "scale", "多看兩眼，不吃虧。", "", 15, 0, 1, true),
            mk("deliver", "送壹隻佩佩給館友", "todo", "postman", "這封信只寫了名字。你替我送壹隻佩佩過去。", "", 20, 0, 1, true),
            mk("view", "看壹位館友的展廳", "todo", "number", "叫號：七。請到收藏庫小門旁。", "", 15, 0, 1, true),
            mk("make", "做 2 隻佩佩", "todo", null, "", "", 25, 1, 2, true))))); }, 300);
      return;
    }
    // #toast：連發好幾則提示（任務完成合併成壹則、手機最多 2 則，11-20）
    // #auchit:won、:sold（要加 &notice 才有）：拍賣收標，木槌落下
    if (screen === "gallery" && /^day\d$/.test(arg || "")) { go("gallery", { tab: "day", day: +arg[3] }, { action: false }); return; } // #gallery:day1 前幾天的展
    if (screen === "gallery" && arg === "book") { const [cat, who] = (extra || "").split("-"); go("gallery", { tab: "book", cat, who }, { action: false }); return; } // #gallery:book:mem、:npc-n0（哪壹類-誰）
    if (screen === "auchit") { go("gallery", { tab: "auction" }, { action: false }); setTimeout(() => hitShow(fakeHit(arg), ART_HOOKS.art, () => celebrate("gold")), 1200); return; }
    // #got:badge、:recipe、:unlock、:three（要加 &notice 才有）：拿到東西翻出來，飛去房間
    if (screen === "got") { const L = { badge: [{ type: "badge", id: "fourMoods", name: "四種心情", insp: 10 }], recipe: [{ type: "recipe", id: RECIPES[0].id, name: "配方" }], unlock: [{ type: "unlock", cat: "帽子", name: "皇冠", how: "gift", from: 1, to: 2 }] }; L.three = [L.badge[0], L.recipe[0], L.unlock[0]]; go("lobby", {}, { action: false }); setTimeout(() => showEvents(L[arg] || L.badge), 900); return; }
    if (screen === "toast") { go("lobby", {}, { action: false }); setTimeout(() => { for (let i = 1; i <= 5; i++) note(`任務完成：做 ${i} 隻佩佩。到「每週劇情」領獎勵。`, "good"); note("書架多了壹本：〈測試〉", "good"); note("領到了：靈感 +1", "good"); }, 600); return; }
    if (screen === "codex" && arg === "forbidden") { ["稀有", "傳說級稀有", "不可名狀"].forEach(r => { P.pepes[pepeKey({ 稀有度: r, 心情: "開心", 顏色: r === "不可名狀" ? "綠" : "虹彩", 帽子: "巫師帽", 姿勢: "站著" })] = { n: 1 }; }); go("codex", { tab: "forbidden" }, { action: false }); return; } // #codex:forbidden：禁忌・突變
    if (screen === "codex" && arg === "look") { (await import("./mock/codex_seed.js")).seedWall(P, extra); UI.codexFilter = big === "star" ? { star: "傳說級稀有" } : {}; if (big === "last") UI.codexPage = 15; UI.codexView = /^theme/.test(big) ? "theme" : "all"; if (big === "themefree") P.mode = "free"; if (big === "card") delete P.news.wall320; go("codex", {}, { action: false }); return; } // #codex:look:new|some|near[:card|star|last]，12-24
    if (screen === "codex" && arg === "foil") { const p = { 稀有度: extra || "傳說級稀有", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" }; P.pepes[pepeKey(p)] = P.pepes[pepeKey(p)] || { n: 1 }; go("codex", {}, { action: false }); showCodexCell(document.querySelector(".cx-detail"), p); if (big) document.querySelector(".foil-open").click(); return; } // #codex:foil：閃卡；#codex:foil:不可名狀 換稀有度；#codex:foil:稀有:大 打開大的
    if (screen === "hall" && arg === "pick") { go("hall", {}, { action: false }); setTimeout(() => $(".xh-p.none").click(), 300); return; } // #hall:pick：點空展台打開的大格子
    if (screen === "hall" && arg === "gift") { P.injured = { ...P.injured, [Object.keys(P.pepes)[1]]: "2099-01-01" }; go("hall", {}, { action: false }); setTimeout(() => { PANELS.giftTo({ id: "t", nick: "測試館友" }); $(".pg-card .strip-item:not(:has(.used))").click(); }, 300); return; } // #hall:gift：送佩佩，已經選了壹隻；有壹隻受傷的排在最後
    if (screen === "commission" && arg === "pick") { go("commission", {}, { action: false }); setTimeout(() => $(".nc-pick").click(), 300); return; } // #commission:pick：委託單的「挑壹隻交」
    // #hall:wall（牆上最擠的樣子）、#hall:theme（掛起主題、每座都有作品）、:light（同壹間，演主題成立的燈，網址要加 &notice）、:week（本週特展）、:friend（館友的展廳，假資料，不連伺服器）
    // #hall:deco：拿到全部的裝飾，換上寶箱展台和花畫框（:silver、:copper 換顏色；最後加 :open 打開換裝飾的小窗）。#hall:friend:gold：館友的展廳也換上
    if (screen === "hall" && arg === "deco") {
      const c = ["silver", "copper"].includes(extra) ? extra : "gold"; LIMITED_ITEMS.filter(x => x.kind === "deco").forEach(x => grantLimited(P, x.id, "2026-12-24")); [`chest-${c}`, `orn-${c}`].forEach(id => wearDeco(P, id));
      if (extra === "low") { // #hall:deco:low：矮的都擺上去（躺平、斯拉夫蹲、失敗作、抱枕），看前板有沒有蓋到臉
        ["躺平", "斯拉夫蹲"].forEach((s, i) => placeInHall(P, i, { kind: "pepe", key: make({ 稀有度: "稀有", 心情: i ? "俄國8+9" : "開心", 顏色: "綠", 帽子: "無", 姿勢: s }, { natural: 50 }).key }));
        placeInHall(P, 2, { kind: "failed", key: Object.keys(P.failed)[0] }); placeInHall(P, 3, { kind: "pillow", key: Object.keys(P.pillows)[0] });
      }
      if (/^poses2?$/.test(extra || "")) { // #hall:deco:poses：六種姿勢各壹隻；:poses2：戴高帽的、別種的作品（躺平、斯拉夫蹲、倒立戴高帽，失敗作，抱枕，黑的躺平）。看每種身形的臉都露出來
        const one = (s, hat, mood, col) => ({ kind: "pepe", key: make({ 稀有度: "稀有", 心情: mood, 顏色: col, 帽子: hat, 姿勢: s }, { natural: 50 }).key }), none = partOf("帽子").options[0].name;
        (extra === "poses" ? [one("站著", none, "開心", "綠"), one("坐著", none, "傷心", "黃"), one("躺平", none, "開心", "紅"), one("比讚", none, "開心", "黑"), one("斯拉夫蹲", none, "俄國8+9", "綠"), one("倒立", none, "生氣", "紅")]
          : [one("躺平", "巫師帽", "開心", "綠"), one("斯拉夫蹲", "巫師帽", "傷心", "黃"), one("倒立", "紳士帽", "開心", "綠"), { kind: "failed", key: Object.keys(P.failed)[0] }, { kind: "pillow", key: Object.keys(P.pillows)[0] }, one("躺平", none, "傷心", "黑")]).forEach((it, i) => placeInHall(P, i, it));
      }
      go("hall", {}, { action: false }); if (/:open$/.test(location.hash)) setTimeout(() => [...document.querySelectorAll(".xh-own-b, .xh-tiles button")].find(b => b.offsetParent && /館主|裝飾/.test(b.textContent)).click(), 300); return;
    }
    if (screen === "hall" && arg === "report") { // #hall:report：牆上掛著舊探險報告，打開「牆上的東西」（拿下來、換掛）
      P.coopReports = ["舊畫框的那一趟", "積灰的儲藏室"].map((title, i) => ({ id: "dev-r" + i, title, date: "2026-12-0" + (i + 1), floors: [i + 1], members: [{ name: "你", san0: 60, san1: 52, insp: 3 }], lines: [{ k: "ok", t: "走到底了。" }] })); P.hallReport = "dev-r0"; UI.reportPreview = true;
      go("hall", {}, { action: false }); setTimeout(() => [...document.querySelectorAll(".xh-pics-in button, .xh-tiles button")].find(b => b.offsetParent && /探險報告|牆上的畫/.test(b.textContent)).click(), 300); return;
    }
    if (screen === "hall" && /^(theme|light|week|friend|wall)$/.test(arg || "")) {
      const hats = ["漁夫帽", "皇冠", "巫師帽", "毛帽", "高禮帽"].filter(n => partOf("帽子").options.some(o => o.name === n)), moods = ["開心", "傷心", "生氣"], cols = ["綠", "紅", "黃", "黑"];
      if (arg === "light") import("../rooms/hall/hall_lights.js").then(x => { x.themeTurn(null, "demo"); go("hall", {}, { action: false }); });
      if (/^(theme|light|wall)$/.test(arg)) for (let i = 0; i < P.hall.length; i++) { const r = make({ 稀有度: i % 3 ? "稀有" : "超稀有", 心情: moods[i % 3], 顏色: cols[i % 4], 帽子: hats[i % hats.length], 姿勢: "站著" }, { natural: 50 }); placeInHall(P, i, { kind: "pepe", key: r.key }); }
      if (arg === "wall") { // #hall:wall：牆上最擠的樣子：主題旗、名牌、稱號、三幅畫、兩張紙（12-28，翊文的畫面旗子被擠成直的，展台不見）
        P.themeShow = { done: { hats: { tier: 3, score: 76, date: "2026-12-20" }, joy: { tier: 1, score: 50, date: "2026-12-10" } } }; P.casinoTitle = { id: "wk:2026-W51", name: "預算局長" }; UI.reportPreview = true;
        P.coopReports = [{ id: "dev-r0", title: "舊畫框的那一趟", date: "2026-12-01", floors: [1], members: [{ name: "你", san0: 60, san1: 52, insp: 3 }], lines: [{ k: "ok", t: "走到底了。" }] }];
      }
      const slots = P.hall.filter(Boolean).slice(0, 5).map(s => ({ kind: s.kind, key: s.key })).concat([null]);
      if (/^mood/.test(extra || "")) slots[2] = { kind: "pepe", key: make({ 稀有度: "稀有", 心情: "開心", 顏色: "黑", 帽子: "皇冠", 姿勢: "站著" }, { natural: 50 }).key }; // 圖鑑的裝飾：黑佩佩直接站上去看不看得清楚
      const view = { slots, art: ["d1", "d2"].map((id, i) => ({ id, title: ["歪頭的佩佩", "窗邊的黃昏"][i], tier: 2, tierName: "珍藏", auction: /^mood/.test(extra || "") && !i })), score: 58, theme: "hats", deco: /^mood/.test(extra || "") ? (extra === "mood2" ? "mood-angry" : "mood-happy") : extra ? "chest-" + extra : null, artFrame: /^mood/.test(extra || "") ? (extra === "mood2" ? "mood-sad" : "mood-gopnik") : extra ? "orn-" + extra : null, frame: null, posters: [], report: null, souvenirs: [], title: { name: "牌桌常客" }, pass: { gear: [], have: 57, total: 640, best: 3, signins: 12, badges: 9 } };
      const data = { open: true, owner: { id: "dev-a", nick: "小明" }, view, likes: 12, mine: { liked: false, noted: "" }, first: true, gain: 2, notes: [{ text: "帽子展好整齊，偷學壹下。", nick: "小華", day: "2026-12-22" }, { text: "第三隻是怎麼做出來的？", nick: "阿文", day: "2026-12-21" }, { text: "路過，按讚。", nick: "小美", day: "2026-12-20" }] };
      go("hall", arg === "week" ? { week: true } : arg === "friend" ? { friend: { id: "dev-a", nick: "小明", st: { loading: false, data, err: null, draft: "", noteErr: "", busy: false } } } : {}, { action: false }); return;
    }
    if (screen === "book") { go("origin", {}, { action: false }); setTimeout(() => openBook(STORY_CHAPTERS[0], $(".reader")), 300); return; }
    go(screen, arg && !["lowsan", "bout", "quirk"].includes(arg) && !/^pool/.test(arg) && !/^pnm/.test(arg) && screen !== "tasks" ? { tab: arg } : {}, { action: false });
  };
  // 量畫面的工具看這個記號才開始量（ui_reach.cjs）：機器慢的時候等固定幾秒，會量到還沒進去的畫面（12-23）。多等 0.5 秒：有些畫面進去以後 0.3～0.4 秒才打開小視窗
  setTimeout(() => start().finally(() => setTimeout(() => { document.documentElement.dataset.drawn = "1"; }, 500)), 150);
})();
