// ================================================================
//  地下重造（決定 0207）：壹個場景的介面（按鈕、隊員、字）。規則在 shared/cellar/board.js，立體的地圖在 board_view.js。
//    openCrateBoard(host, o)  o：{ resume 接著走的那場、keep(s) 每走一步存一次（結算了給 null）：crate_keep.js, want 任務要找的東西 id（標金色）, scene, crew: [收藏的佩佩], san, skills, seed, trial, onEnd(結果, 要去哪) }；回傳 { close }
//  手機由上到下：目標和下壹招 → 地圖 → 四個隊員 → 六格動作 → 復原、結束回合。電腦地圖在左、其他在右。
//  壹起玩（o.net，crate_people.js 給的）：同壹個畫面。每壹步送伺服器算，照 run.log 的順序演；沒有骰子的（走路、推）先在這裡演，不用等。
//    只動得到自己的；別人的寫在隊員上面那壹排，腳下的圈是他的顏色。
//  規矩（規劃第五節）：六格的位置固定；不能按的變虛線、直接寫原因；走路點壹下、可以復原；做事不能復原，所以先寫結果。
// ================================================================
import { BD_TEXT, CELLAR_HOW, bdMachTip, bdPlain, bdCardRows, bdTip } from "../../../../shared/cellar/board_text.js";
import { machIn, machLeft } from "../../../../shared/cellar/machine.js";
import { bdAct, bdCanHat, bdCanSwap, bdHatPals, bdHatStuck, bdCopy, bdCover, bdDanger, bdTurnLook, bdDist, bdEnd, bdFlank, bdFoes, bdFollow, bdFrameOn, bdGet, bdHigh, bdItems, bdKnowGain, bdLasting, bdLeave, bdLeverId, bdLevers, bdLit, bdMachHit, bdMain, bdOptions, bdRallyN, bdReach, bdRoam, bdShelfWays, bdShoveIn, bdTension, bdThing, bdTile, bdTouch, bdUnder, bdUs } from "../../../../shared/cellar/board.js";
import { crewCall, crewBoost, crewUnit, crewPartFx, hatOut, hatPassive } from "../../../../shared/cellar/crew.js";
import { scMate, scOpen } from "../../../../shared/cellar/scene.js";
import { NUM } from "../../../../shared/core/config.js";
import { describePepe, fromKey, nowMs } from "../../../../shared/core/logic.js";
import { bpLine } from "../../../../shared/cellar/board_party.js";
import { chatMoments, chatNew, chatPick, chatSay } from "../../../../shared/cellar/chatter.js";
import { makeRest, paceList, paceSteps } from "./board_pace.js";
import { NPC_ROSTER } from "../../../../shared/npc/roster.js";
import { statView } from "../../../../shared/world/stat_view.js";
import { setCellarSnd } from "../../core/ui_core.js";
import { h, snd, sndFile } from "../../core/ui_dom.js";
import { npcBust, npcShort } from "../../panels/npc_bust.js";
import { bdGuestOf } from "./board_guest.js";
import { makeArt } from "./board_art.js";
import { flatStage, makeFlatView } from "./board_flat.js";
import { stage, webglOk } from "./gl_kit.js";
import { makeBoardView } from "./board_view.js";
import { openBag } from "./board_bag.js";
import { hatBox, hatFace, openHats } from "./board_hat.js";
import { napCap } from "./board_caps.js"; import { hpKeep, hpMini, hpTag } from "./board_hp.js";
import { crateIcon, hatMark, hitIcon, itemIcon } from "./board_icons.js";
import { crateMine } from "../../../../shared/cellar/pay.js";
import { brokeSay, gotView, leftNote } from "./crate_got.js"; import { giftView } from "./crate_gift.js"; import { parcelOpen, parcelView } from "./crate_parcel.js";
import { CRATE_NPC, crateNpc, npcOpen } from "./crate_npc.js";
import { marksAfter, marksIn } from "./crate_marks.js";
import { makeSpin } from "./board_spin.js";

const X = BD_TEXT, WAIT_MS = 9000, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t);
const SFX = { push: () => snd("crack"), shove: () => sndFile("bench-thud", 0.5), hit: null, ouch: () => snd("hurt"), wet: () => sndFile("water-splash", 0.45), fall: () => sndFile("bench-thud", 0.6), calm: () => snd("hug"), down: () => snd("defeat"), up: () => snd("sanUp"), see: () => sndFile("skill-reveal", 0.4), hush: () => snd("shimmer"), cheer: () => sndFile("war-drums-hit", 0.35), block: () => snd("block"), san: () => snd("sanDrop"), swing: () => snd("whoosh"), spawn: () => snd("puff"), got: () => snd("sparkle"), give: () => snd("flip"), stamp: () => snd("stamp"), dice: () => snd("dice"), item: () => snd("flip"), cocoa: () => snd("sanUp"), lampOn: () => snd("shimmer"), ok: () => snd("sanOk"), no: () => snd("sanBad"), step: () => snd("click"), wade: () => sndFile("water-splash", 0.16), "box-lock": () => snd("block"), "box-lid-good": () => snd("whoosh"), "box-lid-odd": () => snd("hush"), "box-lid-bad": () => sndFile("bench-thud", 0.6), "box-rise": () => snd("shimmer"), bell: () => sndFile("bell-ring", 0.4) };

export async function openCrateBoard(host, o) {
  const net = o.net || null, ME = net ? net.me : "me", clone = x => JSON.parse(JSON.stringify(x)), items = {}, crew = net ? [] : o.crew.map((it, i) => { const id = "p" + (i + 1); items[id] = it; return Object.assign(crewUnit(it), { id, owner: ME, name: it.name || "" }, it.lent ? { lent: true } : {}); }); crewBoost(crew, o.power || 0);
  let s = net ? clone(net.run.s) : o.resume ? clone(o.resume) : scOpen(o.scene, { players: [{ id: ME, name: "", san: o.san, skills: o.skills || {}, bag: o.bag || [], pocket: (o.items || []).filter(x => x.ready).map(x => x.id), rack: (o.hats || []).filter(x => !x.used).map(x => x.hat) }], crew, seed: o.seed, box: o.box }); if (net) s.units.filter(u => u.kind === "pepe").forEach(u => { items[u.id] = { kind: "pepe", key: u.key, pick: u.look, name: describePepe(u.look).title, label: u.nm || "" }; });
  if (!net) s.units.forEach(u => { if (u.own && items[u.id]) items[u.id] = Object.assign({}, items[u.id], { pick: u.look }); }); // 接著走的那場，戴著盒子的帽子：照場上的樣子畫
  const YOU = (s.units.find(u => u.kind === "you" && u.owner === ME) || {}).id || "you", pl = () => s.players.find(p => p.id === ME) || s.players[0], own = () => bdUs(s).filter(u => u.owner === ME), pal = ((o.crew || []).find(it => it.lent) || {}).lent || null, /* 借來的那隻（決定 0224）：不會受傷、不算自己的 */ palSay = k => fill(X.lend[k][fromKey(pal.key).心情] || "", { nick: pal.nick }), crowd = net ? net.people() : [], personOf = id => crowd.find(x => x.id === id) || {};
  const DARE_MS = 6000; // 「再按壹次」等多久：那句有二十個字，要讀得完
  let sel = YOU, focus = null, undo = [], busy = true, dead = false, preview = null, tense = 0, sure = 0, dare = {}, lines = null, side = {}, // lines：點了不在旁邊的書架，先畫出站哪格推、會倒到哪（bdShelfWays 的壹邊），做別的事就收；side：看到那座的第幾邊，再點就換
     lastTip = "", teach = "", tray = false, aim = null, pick = null; // pick：按了「推倒」、有兩邊以上，等你點往哪邊 { id, ways }。aim 那行的說明 // tray：六格換成帶的道具；aim：選了道具、等你點要給誰或丟哪裡 { item, tos, cells, land 選好誰以後再點哪幾格, to 選好的那隻 }　teach：第壹次遇到的記號，寫在隊員下面那壹行，做下壹件事才換掉
  const $ = {}, el = (k, tag, cls, more = {}, ...kids) => ($[k] = h(tag, Object.assign({ class: cls }, more), ...kids)), seenTips = (() => { try { return new Set(JSON.parse(localStorage.getItem("pm4_crate_tips") || "[]")); } catch (e) { return new Set(); } })();
  host.replaceChildren(el("root", "div", "crate-scene", {},
    h("div", { class: "crate-top" }, el("back", "button", "crate-back", { type: "button", "aria-label": "離開，回到地面", onClick: () => leave() }, h("span", { "aria-hidden": "true" }, "↑"), X.ui.leave), h("div", { class: "crate-goal" }, el("title", "b", "crate-title" + (o.scene.title.length > 9 ? " long" : ""), {}, o.scene.title), el("round", "span", "crate-round"), el("ways", "button", "crate-waysb", { type: "button", hidden: true, onClick: () => { if (busy) return; snd("flip"); if (waysOn()) say(""); else waysCard(); } }), el("last", "span", "crate-last", { role: "status" }), el("san", "span", "crate-san")), el("foe", "div", "crate-foe", { role: "status" })),
    el("stage", "div", "crate-stage", {}, el("labels", "div", "crate-labels", { "aria-hidden": "true" }), el("npcs", "div", "crate-npcs"), el("tip", "div", "crate-tip", { "aria-hidden": "true", hidden: true }), el("glow", "div", "crate-glow", { "aria-hidden": "true" }), el("focus", "div", "crate-focus", { "aria-hidden": "true" }), el("pops", "div", "crate-pops", { "aria-hidden": "true" }), el("say", "div", "crate-say", { role: "status", "aria-live": "polite", hidden: true }), el("banner", "div", "crate-banner", { role: "status", hidden: true }), el("roll", "div", "crate-roll", { role: "status", hidden: true }), el("talk", "div", "crate-talk", { hidden: true })),
    h("div", { class: "crate-panel" }, el("mates", "div", "crate-mates", { hidden: !net }), el("team", "div", "crate-team"), el("hint", "p", "crate-hint", { "aria-live": "polite" }), el("acts", "div", "crate-acts"), el("hatl", "p", "crate-hatl", { hidden: true }), el("info", "div", "crate-info"), h("div", { class: "crate-swaps" }, el("swap", "button", "crate-swapbag", { type: "button", hidden: true, onClick: () => swapBag() }), el("hat", "button", "crate-swapbag crate-hatb", { type: "button", hidden: true, onClick: () => swapHat() })),
      h("div", { class: "crate-row" }, el("undo", "button", "crate-undo", { type: "button", onClick: () => back() }, X.ui.undo), el("end", "button", "crate-end", { type: "button", onClick: () => endTurn() }, X.ui.end))),
    el("card", "div", "crate-veil", { hidden: true })));
  const flat = !webglOk(), st = flat ? flatStage() : stage(); $.stage.prepend(st.canvas); // 不能用 WebGL：平面的格子，規則和按鈕壹樣
  const art = await makeArt(s, items); if (dead) return { close() {} };
  const view = await (flat ? makeFlatView : makeBoardView)({ st, s, art, me: net ? ME : null, tint: net ? id => personOf(id).tint : null, floor: o.scene.floor || 1, on: { snd: k => { if (SFX[k]) SFX[k](); if (k === "ouch") glow("hurt"); }, pop, focus: at => { $.focus.classList.toggle("on", !!at); if (at) { const r = $.stage.getBoundingClientRect(); $.focus.style.setProperty("--x", at[0] - r.left + "px"); $.focus.style.setProperty("--y", at[1] - r.top + "px"); } }, banner: (t, c) => { banner(t, c); if (c === "turn") glow("found"); }, turn: () => { labels(); if (spin) spin.paint(); }, roll, san: () => { glow("san"); $.root.classList.remove("crate-shiver"); void $.root.offsetWidth; $.root.classList.add("crate-shiver"); } } });
  view.face = flat ? view.setFace : (id, k) => { art.setFrame(id, k); const u = bdGet(s, id), g = view.pieces.get(id); if (u && g) { const t = art.tex(u); g.userData.pic.material.map = t; g.userData.pic.material.emissiveMap = t; g.userData.face = art.face(u); st.kick(); } };

  const cellW = () => (view.cellW ? view.cellW() : view.at(1, 0)[0] - view.at(0, 0)[0]), saveTips = () => { try { localStorage.setItem("pm4_crate_tips", JSON.stringify([...seenTips])); } catch (e) { /* 只留在這次 */ } }; // 壹格在畫面上多寬
  const spin = flat ? null : makeSpin({ stage: $.stage, view, seen: seenTips }); // 電腦按住右鍵轉地圖
  view.unface = () => art.clearFrames && art.clearFrames();

  // 電腦版右邊空的地方：這場的三種過法、地上的記號是什麼（手機太窄，改成第壹次遇到時教）
  function info() { const w = o.scene.ways, M = [["dot", "走得到"], ["touch", "走到就推得到"], ["hollow", "走得到，但是暗"], ["hit", "等壹下會被打到"], ["stare", "會掉理智"], ["high", "高處，推多 1"]].concat(s.map.some(r => r.includes("~")) ? [["wave", "水，推牠下去"]] : [], s.map.some(r => r.includes("=")) ? [["wax", "打蠟，撞牠滑到底"]] : [], s.map.some(r => r.includes("%")) ? [["cloth", "白布，躲著牠找不到"]] : [], s.front ? [["front", "空畫框前面，牠找不到"]] : [], machOn() ? [isShelf() ? ["fall", "書架會倒在這裡"] : ["shade", "大畫框會掉在這裡"]] : []); $.info.replaceChildren(h("div", null, h("b", null, "怎麼讓牠安靜"), w.map((x, i) => (x.hide && !s.ways[i].shut ? null : h("p", { class: s.ways[i].shut ? "shut" : "" }, crateIcon(x.kind === "find" ? "use" : x.kind), x.do)))), h("div", null, h("b", null, "地上的記號"), M.map(([k, t]) => h("p", null, h("i", { class: "crate-key " + k }, k === "high" ? "▲" : k === "hit" || k === "stare" ? "−1" : ""), t)))); }

  // ---------- 大小 ----------
  const fit = () => { const w = $.stage.clientWidth, t = $.stage.clientHeight; if (w && t) { view.fit(w, t); labels(); waysBtn(); } };
  const ro = new ResizeObserver(fit); ro.observe($.stage);

  // ---------- 浮在地圖上的字 ----------
  // 地圖四邊閃壹下：受傷紅、掉理智紫、被發現橘。只閃壹次
  function glow(k) { $.glow.className = "crate-glow"; void $.glow.offsetWidth; $.glow.className = "crate-glow " + k; }
  // 怪物的跳字往旁邊讓：頭上那塊牌子也有數字
  function pop(text, [x, y], cls = "") { const r = $.stage.getBoundingClientRect(), e = h("span", { class: "crate-pop " + cls }, text); e.style.left = Math.max(34, Math.min(r.width - 34, x - r.left + (cls === "foe" ? 38 : 0))) + "px"; e.style.top = Math.max(26, y - r.top) + "px"; $.pops.append(e); setTimeout(() => e.remove(), 1300); }
  let bannerT = 0; function banner(text, cls = "", ms = 1500) { clearTimeout(bannerT); $.banner.className = "crate-banner " + cls; $.banner.textContent = text; $.banner.hidden = false; bannerT = setTimeout(() => { $.banner.hidden = true; }, ms); }
  // 有人寫的字：紙的顏色。點壹下收起來；做下壹件事也會收
  // enter：剛進場的那幾句。手機貼在上緣（下緣站著自己），走第壹步就收（act）；點在字上照樣走得過去（crate.css）
  function say(text, who = "", enter = false) { $.say.classList.remove("know", "ways"); $.say.classList.toggle("enter", enter); if (!text) { $.say.hidden = true; waysMark(); return; } $.say.replaceChildren(who ? h("b", null, who) : "", h("span", null, text), h("button", { type: "button", class: "crate-say-x", "aria-label": "收起來", onClick: () => { say(""); waysFirst(); } }, "✕")); $.say.hidden = false; waysMark(); }
  // 看懂牠以後多了什麼：看懂的那壹刻打開，之後點牠的名字可以再看
  // note：開怪的寶箱看懂的，箱子裡還有什麼接在下面（不然會被這張卡蓋掉）
  let boxNote = ""; function knowCard(f, mad, note) {
    const K = X.know, ic = { push: "push", shell: "big", veil: "see", blur: "see", talk: "talk" }; say(" ", fill(K.head, { t: foeName(f) }));
    $.say.classList.add("know"); $.say.children[1].replaceChildren(...bdKnowGain(s, ME, f).map(([k, n]) => h("span", { class: "crate-knowr" }, crateIcon(ic[k]), fill(K[k], { n }))), mad ? h("span", { class: "crate-knowr mad" }, h("i", { class: "crate-ico", "aria-hidden": "true" }, "！"), K.mad) : "", note ? h("span", { class: "crate-know-box" }, note) : "");
  }
  // 這場現在知道的過法：藏著的那種，看過要用的東西才列
  // 還東西現在還差什麼（試玩 12-25：小卡寫走到旁邊就能還，其實大的要先降不安、拿到的下回合才行）。條件跟 board.js 的 use 同壹套，數字讀規則
  const useCalmAt = f => (f && (f.big || f.wild) && !f.calmed ? Math.floor(f.hpMax * NUM.cellarBoard.useCalm) : 0);
  const useSay = (t, by) => {
    const W = X.what, w = s.ways.find(q => q.kind === "find" && !q.shut && q.need === t.id), f = w && (w.to ? bdGet(s, w.to) : bdMain(s).find(q => !q.gone && !q.quiet)), turn = s.mode === "turn", n = useCalmAt(f), calm = turn && n && f.intent && f.hp > n;
    if (!by) return !turn ? (n ? W.takeBig : W.take) : calm ? fill(W.takeCalm, { n }) : W.takeTurn;
    const u = bdGet(s, by), nick = { t: nameOf(u), n }, wait = turn && t.since >= s.round;
    return fill(!turn || !f ? W.held : calm ? (wait ? W.heldBoth : W.heldCalm) : wait ? W.heldWait : bdDist(u, f) === 1 ? W.heldNow : W.held, nick);
  };
  const waysNow = () => o.scene.ways.map((w, i) => ({ w, k: w.kind === "find" ? "use" : w.kind, shut: s.ways[i].shut })).filter(({ w, shut }) => !w.hide || (bdThing(s, w.need) || {}).seen || shut);
  // 牠動起來以後，最上面換成牠的下壹步，三種過法收進壹顆鈕：按了打開紙條。第壹次輪到你的時候自己打開壹次，走壹步就收
  const waysOn = () => !$.say.hidden && $.say.classList.contains("ways"), waysUse = () => s.mode === "turn" && !s.over && !s.settled && !s.roam && waysNow().length > 1;
  const both = () => $.swap.parentElement.classList.toggle("both", !$.swap.hidden && !$.hat.hidden); // 兩顆都在才縮小；不用 :has()（改壹個地方整頁重算）
  const waysMark = () => $.ways.setAttribute("aria-expanded", String(waysOn())), waysList = () => $.info.offsetHeight > 0 || (innerWidth >= 900 && innerHeight > 630 && !($.swap.hidden && $.hat.hidden)); // 電腦右邊壹直列著怎麼讓牠安靜（crate-info）：不放鈕、不自己打開，同樣的字不出現兩次。還能換道具的時候清單先讓位，牠壹動就回來，也算有（630 跟 crate.css 收掉清單的高度壹樣）
  function waysBtn() { if (waysOn() && waysList()) say(""); /* 開著的時候把視窗拉大，清單出來了 */ $.ways.hidden = !waysUse() || waysList(); $.ways.textContent = fill(X.ways.btn, { n: waysNow().length }); }
  function waysCard() {
    const how = k => CELLAR_HOW.ways.find(x => x[0] === k)[2]; const u = bdGet(s, YOU), r = $.stage.getBoundingClientRect(), low = !u || view.at(u.x, u.y)[1] > r.top + r.height / 2; say(" ", X.ways.head, low); $.say.classList.add("know", "ways"); // 手機：你站在下半邊就貼上緣，站在上半邊就貼下緣，不蓋到你和你旁邊的牠
    $.say.children[1].replaceChildren(...waysNow().map(({ w, k, shut }) => h("span", { class: "crate-knowr" + (shut ? " shut" : "") }, crateIcon(k), h("span", null, w.do, h("small", null, shut ? X.ways.shut : how(k) + (k === "talk" && bdMain(s).some(f => f.big) ? X.ways.twice : "") + (k === "use" ? X.ways.useWait + (bdMain(s).map(useCalmAt).find(n => n) ? fill(X.ways.useCalm, { n: bdMain(s).map(useCalmAt).find(n => n) }) : "") : "")))))); waysMark();
  }
  // 開場那張、牠說的話還在，或牠們還在動：不搶，等收掉以後（按 ✕、走下壹步）再打開
  function waysFirst() { if (dead || busy || !waysUse() || waysList() || seenTips.has("ways") || !$.say.hidden) return false; seenTips.add("ways"); saveTips(); waysCard(); return true; }
  function learn() { if (!waysFirst()) tips(); }
  async function roll(e) {
    $.roll.className = "crate-roll"; $.roll.replaceChildren(h("b", null, e.skill), h("span", null, fill(X.ui.need, { n: e.chance }))); $.roll.hidden = false;
    const close = await view.dice(e.roll, e.ok); $.roll.classList.add(e.ok ? "ok" : "no"); $.roll.replaceChildren(h("b", null, `${e.roll}　${e.skill === "偵查" ? (e.ok ? X.know.ok : X.know.no) : e.ok ? X.ui.ok : X.ui.no}`), h("span", null, fill(X.ui.need, { n: e.chance }) + (e.again ? "。" : "")), e.again ? h("em", { class: "crate-roll-hat" }, hatMark(), X.ui.again, h("i", null, `（原本 ${e.again}）`)) : "");
    await new Promise(r => { const t = setTimeout(done, e.hold || 1100); function done() { clearTimeout(t); $.stage.removeEventListener("pointerdown", done); r(); } $.stage.addEventListener("pointerdown", done); }); await close(); $.roll.hidden = true;
  }
  // 逛的時候：東西和怪物旁邊寫名字，知道能點什麼
  let sign = null; const you0 = s.units.find(u => u.id === YOU), signAt = you0 && you0.x > s.map[0].length / 2 ? 1 : s.map[0].length - 2;
  const npcAt = (s.decor || []).find(d => d[0] === CRATE_NPC.art) || null, npc = npcAt ? crateNpc({ img: !!view.flat }) : null; if (npc) $.npcs.append(npc.el); // 底圖上擺著號碼機：點他說說話，不算動作
  // 腳邊的體力：受傷的、選到的、等壹下會被打到的、剛變的才寫，沒事的不寫。名字、看懂了那張接在後面，不疊成兩張
  const seen = hpKeep(() => { if (!dead && !busy) { draw(); labels(); } }), hpOf = u => seen.of(u.id, u.down ? 0 : u.hp, busy);
  const hpLabels = out => { if (busy || s.over) return; bdUs(s).filter(u => !u.gone).forEach(u => { const v = hpOf(u); if (!(u.down || v.n < u.hpMax || v.from != null || (s.mode === "turn" && (u.id === sel || threat(u).hit)))) return; const o = out.find(q => q[1] === u.x && q[2] === u.y && /^(knew|nm)/.test(q[3])), tag = hpTag(u, v); if (o) { o[0] = [tag, h("span", { class: "crate-hp-t" }, o[0])]; o[3] += " hpl"; } else out.push([tag, u.x, u.y, "hpl", -0.06]); }); };
  // 「對這隻」掛哪裡（美術統籌 12-25）：畫面上牠後面那格有人或東西，掛高會像對他、貼下面會像他的名牌還蓋住牠：改放牠右邊，不行放左邊（小尖角指著牠），兩邊都不行才貼下緣
  const aimSide = q => {
    const c = cellW(), [ax, ay] = view.at(q.x, q.y), r = $.stage.getBoundingClientRect(), others = s.units.concat(s.things).filter(o => o !== q && !o.gone && !o.held && !o.low).map(o => view.at(o.x, o.y));
    if (!others.some(([x, y]) => Math.abs(x - ax) < c * 0.8 && y < ay - 2 && ay - y < c * 2.4)) return "";
    const free = d => ax - r.left + d * (c / 2 + 76) > 0 && ax - r.left + d * (c / 2 + 76) < r.width && !others.some(([x, y]) => Math.abs(y - ay) < c * 0.6 && d * (x - ax) > 2 && d * (x - ax) < c * 1.6);
    return free(1) ? "toR" : free(-1) ? "toL" : "low";
  };
  // 轉之前的預告：只寫看得出「轉完會怎樣」的幾張
  function deckLabels(out) {
    const L = preview.deck, U = X.ui, [ax, ay] = s.machine.at; out.push([U.deckNotYet, ax + 0.5, ay - 1, "crate-notyet", 0.05]);
    L.moves.forEach(m => { if (m.lamp != null) return out.push([U.deckLamp, m.to[0], m.to[1], "knew", 0.1]); const q = bdGet(s, m.id); if (!q) return out.push([U.deckThing, m.to[0], m.to[1], "knew", 0.1]); });
    L.hit.forEach(id => { const q = bdGet(s, id), m = L.moves.find(o => o.id === id); if (q && q.side === "foe") out.push([U.deckFoe, ...(m ? m.to : [q.x, q.y]), "knew", 1.3]); }); // 站在台子旁邊、沒跟著轉的也要寫
    L.hurt.forEach(id => { const q = bdGet(s, id), m = L.moves.find(o => o.id === id); if (q) out.push([U.deckUs, ...(m ? m.to : [q.x, q.y]), "warn", 1.0]); });
  }
  function labels() {
    if (npc) { const r = $.stage.getBoundingClientRect(), c = cellW(), [x, y] = view.at(npcAt[1], npcAt[2]), w = Math.max(44, c * 0.8), hh = Math.max(48, c * 1.15); npc.el.hidden = !!s.over || busy || s.mode !== "walk"; /* 打起來就讓開：那格也是走得到的 */ npc.put({ left: x - r.left - w / 2, top: Math.max(4, y - r.top - hh * 0.94), width: w, height: hh }); }
    const r = $.stage.getBoundingClientRect(), out = []; if (preview && preview.deck) { deckLabels(out); } else { if (sign && s.mode === "walk" && !s.over && !busy) out.push([`「${sign.text}」${sign.nick}`, signAt, s.map.length - 1, "sign", 0.32]); // 館友留的牌子：釘在樓梯口旁邊
    if (s.mode === "walk" && !s.over && !busy) {
      s.things.filter(t => !t.held && !t.gone && !t.low).forEach(t => out.push([want(t) ? X.ui.job + t.name : t.name, t.x, t.y, want(t) ? "want" : t.seen ? "seen" : "", !(t.chest || t.deck) ? 0.75 : t.opened ? 1.3 : 0.9])); /* 寶箱：蓋子開著比較高 */ bdMain(s).filter(f => !f.gone).forEach(f => out.push([f.quiet ? f.name : f.name || "？", f.x, f.y, f.quiet ? "seen" : "foe", f.big ? 1.9 : 1.2])); }
    if (s.mode === "turn" && !s.over && !busy) s.things.filter(t => (want(t) || t.take) && !t.held && !t.gone && !t.low).forEach(t => out.push([want(t) ? X.ui.job + t.name : t.name, t.x, t.y, want(t) ? "want" : "", 0.75])); // 要還給牠的，打起來也寫著名字（翊文 12-24）
    if (s.mode === "turn" && !s.over && !busy) {
      if (leverOn()) (isCart() ? s.machine.now : isShelf() ? shelfTag() : s.machine.levers).forEach(([x, y]) => out.push([X.what[isCart() ? "cart" : isShelf() ? "shelf" : "lever"][0], x, y, "", 1.28])); if (leverOn() && isCart()) bdFoes(s).filter(f => !f.gone && !f.quiet).forEach(f => out.push([bdMain(s).includes(f) ? "牠" : "小的", f.x, f.y, "foe", 0.95])); /* 推車只走直線：撞哪一隻要先分得出來（按鈕寫的就是這兩個字） */ if (leverOn() && isHang() && !s.units.concat(bdDanger(s)).some(q => !q.gone && machIn(s.machine, q.x, q.y))) out.push([X.machine.here, s.machine.at[0] + 0.5, s.machine.at[1] + 0.5, "", 0.1]); if (leverOn() && isHang()) bdFoes(s).filter(f => !f.quiet && !bdLasting(f).length && machIn(s.machine, f.x, f.y)).forEach(f => { const x = s.machine.at[0] + (f.x === s.machine.at[0] ? 1 : 0), free = !bdUs(s).concat(bdFoes(s)).some(q => q.x === x && q.y === f.y); out.push([X.machine.inside, free ? x : f.x, f.y, "knew", free ? 0.16 : -0.06]); }); /* 寫在影子裡旁邊那格：寫在腳下會蓋住下面那格的數字 */ /* 吊著的框會偏壹點，用看的分不出牠在影子裡，還是後面那格 */ /* 影子空著才寫：有人站著、有紅線的數字，都不要蓋住 */
      const squash = new Set(((lines ? null : pullAt()) || {}).squash || []); // 書架會壓到的自己人：頭上也寫，跟牠要打到的壹樣
      bdFoes(s).filter(f => f.intent && !f.quiet && !(preview && preview.stops && preview.foe === f.id)).forEach(f => { if (bdUnder(s, f.x, f.y)) { out.push([fill(X.note.push, { n: bdMachHit(s) }), f.x, f.y, "next drop under", f.big ? 1.78 : 1.12]); return; } /* 框會先壓到牠，那招出不來 */ const it = f.intent, hide = bdDanger(s).some(d => d.by === f.id && d.n == null); out.push([!it.cells ? "＋1" : hide ? "？" : it.n ? `−${it.n}` : `理智 −${it.san}`, f.x, f.y, "next" + (leverOn() && isHang() && machIn(s.machine, f.x, f.y) ? " under" : "") + (it.cells && !it.n && !hide ? " san" : ""), f.big ? 1.78 : 1.12]); }); // 牠頭上：下壹招多重
      s.units.forEach(q => { const l = bdLasting(q); if (l.length) out.push([l.map(k => fill(X.last[k], { n: NUM.cellarBoard.machine.pin, d: NUM.cellarBoard.machine.dizzy })).join("・"), q.x, q.y, "knew" + (q.side === "us" ? " us" : ""), -0.06]); });
      own().forEach(u => { const w = threat(u); if (w.hit) out.push([w.q ? "？" : "−" + w.n, u.x, u.y, "warn", 1.0]); else if (squash.has(u.id)) return; else if (w.san) out.push(["理智 −" + w.san, u.x, u.y, "warn san", 1.0]); }); bdUs(s).filter(u => squash.has(u.id)).forEach(u => { if (u.owner !== ME || !threat(u).hit) out.push(["−" + NUM.cellarBoard.machine.us, u.x, u.y, "warn", 1.0]); });
    }
    const hit = !busy && aimFoe(); if (hit) { const q = bdGet(s, hit), side = aimSide(q); out.push([X.ui.aimAt, q.x, q.y, "aimat " + side, side === "low" ? 0.05 : side ? 0.45 : q.big ? 2.2 : 1.6]); }
    if (aim && !busy) aim.tos.map(id => bdGet(s, id)).forEach(u => out.push(["▼", u.x, u.y, "here", u.down ? 0.7 : 1.12])); // 道具要給誰：能點的頭上壹個箭頭，不只靠圈的顏色
    if (net && !s.over) bdUs(s).filter(u => u.kind === "you" && u.owner !== ME).forEach(u => out.push([tight(personOf(u.owner)), u.x, u.y, "who", 1.02, personOf(u.owner).tint]));
    if (!s.over && !busy) s.units.filter(u => u.kind === "pepe" && u.side === "us" && !u.gone && !bdLasting(u).length && footOf(u)).forEach(u => out.push([footOf(u), u.x, u.y, noOf(u) ? "nm no" : "nm", -0.06, net ? personOf(u.owner).tint : ""])); // 玩家取過名字的佩佩：腳邊寫名字，自己和壹起下來的人都看得到（翊文 12-24）
    if (pal && !s.over && !s.roam) s.units.filter(u => u.lent && !u.gone).forEach(u => out.push([fill(X.lend.owner, { nick: pal.nick }), u.x, u.y, "who", 1.02, "#7cc4ff"])); // 借來的：頭上寫誰的，長得跟自己的一樣也認得出
    }
    if (pick) { out.length = 0; const N = NUM.cellarBoard.machine; pick.ways.forEach(w => w.cells.forEach(([x, y, k]) => s.units.filter(v => !v.gone && !v.quiet && v.x === x && v.y === y).forEach(v => { const mine = v.side === "us", hurt = mine && v.owner !== (cur() || {}).owner ? Math.min(N.us, v.hp - 1) : N.us, move = !mine && (v.intent || v.mark) ? (k ? "・招沒了" : "・招還在") : ""; if (mine && hurt <= 0) return; out.push([mine ? (w.drop.includes(v.id) ? "⚠ 會蹲下" : "體力 −" + hurt) : "扣" + (N.shelf + k * N.row) + move, x, y, mine ? "warn" : "next", mine ? 1.0 : w.ours || pick.ways.some(q => q.ours) ? 2.1 : v.big ? 1.78 : 1.12] /* 自己人的寫在頭上（腳邊會蓋住箭頭）；有自己人會被壓到時，牠的那張往上讓，兩張不疊 */); }))); pick.ways.forEach(w => { if (w.row > 1 && !w.hits) out.push(["連倒" + (w.row > 2 ? "三" : "兩") + "座", w.cells[0][0], w.cells[0][1], "warn", 0.9]); }); } // 選方向的時候：名牌都先收起來，只寫誰會被壓到、扣幾
    if (!(preview && preview.deck)) hpLabels(out); $.labels.classList.toggle("tiny", cellW() < 46); $.labels.replaceChildren(...out.map(([t, x, y, cls, up, color]) => { const [px, py] = view.at(x, y, up), e = h("span", { class: "crate-label " + cls }, t); if (color) e.style.setProperty("--who", color); e.dataset.x = px - r.left + (/warn/.test(cls) ? cellW() * 0.42 : 0); e.style.top = Math.max(26, py - r.top) + "px"; e.dataset.at = x + "," + y; const d = / toR/.test(cls) ? 1 : / toL/.test(cls) ? -1 : 0; if (d) e.style.marginLeft = d * (cellW() / 2 + 6) + "px"; return e; })); notYetClear(r);
    const mates = view.angle ? bdUs(s).filter(u => !u.gone).map(u => [u.x + "," + u.y, ...view.at(u.x, u.y), view.at(u.x, u.y, 0.75)[1]]) : [], wide = mates.length ? cellW() * 0.25 : 0; // 地圖轉開以後，別的名牌蓋到自己人就變淡，才找得到自己
    const seat = []; // 隊友的名牌疊到別張就往上讓
    for (const e of $.labels.children) {
      const w = e.offsetWidth / 2 + 4, x = Math.max(w, Math.min(r.width - w, +e.dataset.x)), hh = e.offsetHeight; let y = parseFloat(e.style.top); e.style.left = x + "px";
      if (e.classList.contains("who")) { y = climb(seat, x, y, w, hh); e.style.top = Math.max(26, y) + "px"; }
      seat.push({ x, y, w, h: hh }); e.classList.toggle("dim", mates.some(([c, mx, foot, head]) => c !== e.dataset.at && Math.abs(mx - r.left - x) < w + wide && foot - r.top > y - hh && head - r.top < y));
    }
    hover();
  }
  // 滑鼠移過去：寫這是什麼、能做什麼（翊文 12-24）。手機沒有滑鼠：點走不到的東西，下面那行會寫同壹句（tap）
  let mouse = null, hush = null; // hush：剛點過的地方。停在那裡不動就不再跳說明卡，才看得到、按得到旁邊的格子
  const mateAt = (px, py) => { const q = view.pick(px, py), u = q && q.cell && !q.near && s.units.find(v => (v.kind === "pepe" || bdGuestOf(v)) && v.side === "us" && !v.gone && v.x === q.cell.x && v.y === q.cell.y); return u ? { mate: u } : null; };
  // 這座書架推得倒的每壹邊，壹次只看壹邊（四邊壹起畫，要站的格子和會倒到的疊在壹起，看不出站哪）。壓得到牠的排前面，再來是連著倒的
  const waysOf = lev => { const at = w => (w.cells.find(c => bdFoes(s).some(f => !f.quiet && f.x === c[0] && f.y === c[1])) || [0, 0, -1])[2] * 10 + w.cells[w.cells.length - 1][2]; return bdShelfWays(s, s.machine.at.findIndex(q => bdLeverId(q) === bdLeverId(lev))).sort((a, b) => at(b) - at(a)); };
  // 推下去會怎樣，壹句話：會壓到蹲下、壓到自己人、連著倒、單獨推的好處和壞處、壓不到
  const shelfSay = x => { if (x.ways && x.ways.length > 1) return ""; /* 每邊結果不一樣：不挑一邊講 */ const Y = X.shelf, N = NUM.cellarBoard.machine; return x.drop.length ? fill(Y.drop, { t: x.drop.map(i => nameOf(bdGet(s, i))).join("、") }) : x.ours && !x.cuts ? fill(Y.us, { m: N.us }) /* 鈕上的紅字、頭上的 −1 已經寫了：會連不起來的先講那個 */ : x.heavy && !x.cuts ? fill(x.stops ? Y.row : Y.heavy, { n: x.dmg }) : cutSay(x) || (x.hits ? fill(Y.hit, { a: N.pin, n: x.dmg }) : Y.none); };
  // 走到書架旁邊，還不到能推的回合：先說壹聲（兩人實測 12-25：第 1 回合看不出書架推得動）
  const soonSay = u => (isShelf() && machOn() && s.round < NUM.cellarBoard.machine.from && s.machine.at.some((p, i) => !s.machine.fell[i] && Math.abs(p[0] - u.x) + Math.abs(p[1] - u.y) === 1) ? X.shelf.soon : "");
  // 「書架」牌子只寫壹塊：點了哪座、鈕要推哪座就哪座，沒有就離選到的那隻最近、還沒倒的（美術統籌 12-25：三塊會蓋到書架頂和數字）
  const shelfTag = () => { const m = s.machine, l = m.at.filter((p, i) => !m.fell[i]), u = cur(), x = lines ? null : fallNow(), hot = lines ? lines[0].at : x && x.x != null ? [x.x, x.y] : null, far = p => (u ? Math.abs(p[0] - u.x) + Math.abs(p[1] - u.y) : 0); return (hot ? [hot] : l.filter(p => bdLeverId(p) === focus)).concat(l.sort((a, b) => far(a) - far(b))).slice(0, 1); };
  const cutSay = x => (!x.cuts ? "" : x.small ? X.shelf.burnSmall : x.row > 1 && !(x.hits && x.now) ? fill(x.hits ? X.shelf.burn : X.shelf.burnNone, { n: x.dmg }) : x.hits ? fill(!x.now ? X.shelf.cut : x.now.mate ? X.shelf.cutMate : X.shelf.cutNow, { n: x.dmg, m: NUM.cellarBoard.machine.shelf + NUM.cellarBoard.machine.row }) : X.shelf.cutNone); // 單獨推掉這座，本來連得起來的就少了：現在推還是留著，講清楚
  const INTO = () => (isShelf() ? X.shelf.into : X.ui.into); // 撞開會把牠撞到機關底下：下面那行說接著怎麼做
  const isShelf = () => !!s.machine && s.machine.kind === "shelf";
  const isCart = () => !!s.machine && s.machine.kind === "cart", isHang = () => !!s.machine && s.machine.kind === "hang", isDeck = () => !!s.machine && s.machine.kind === "deck";
  const machOn = () => !!s.machine && !s.machine.down && !s.settled && !s.roam && !s.over; // 影子還要不要教：牠安靜了、回頭逛的時候不教
  const fallAt = c => { const p = isShelf() ? fallNow() : null; return !!p && p.cells.some(q => q[0] === c.x && q[1] === c.y); }; // 現在推倒，會倒到這壹格
  const shadeAt = (px, py) => { const q = machOn() ? view.pick(px, py) : null; if (q && q.cell && !q.near && !q.unit && fallAt(q.cell)) return { fall: true }; return q && q.cell && !q.near && !q.unit && machIn(s.machine, q.cell.x, q.cell.y) ? { shade: true } : null; };
  const early = () => s.round < NUM.cellarBoard.machine.from;
  const line = a => a.filter(Boolean).map(bdPlain).join("："); // 卡片的內文放到下面那行：拿掉圖示代號
  // 一行一件事的說明卡：小圖示、標籤、字，數字標色
  const rows = l => h("div", { class: "crate-tiprows" }, l.map(([k, t, v]) => h("p", null, crateIcon(k, s.machine && s.machine.kind), h("b", null, t), h("span", null, v.split(/([−+]?\d+)/).map((x, i) => (i % 2 ? h("em", null, x) : x))))));
  const about = q => { const W = X.what; if (q.lever && isCart()) return machOn() ? bdMachTip("cart", undefined, early()) : [W.cart[0], W.calmShelf]; if (q.lever && isShelf()) return machOn() ? bdMachTip("shelf", undefined, early()) : [W.shelf[0], W.calmShelf]; if (q.lever && isDeck()) return machOn() && machLeft(s.machine) ? bdMachTip("deck", undefined, early()) : [W.deck[0], W.pulled]; if (q.lever) return s.machine.used ? [W.lever[0], W.pulled] : machOn() ? bdMachTip("lever", bdMachHit(s), early()) : [W.lever[0], W.calm]; if (q.fall) return bdMachTip("fall"); if (q.shade) return bdMachTip(s.machine.armed ? "armed" : "machine", bdMachHit(s)); if (q.mate) return [nameOf(q.mate), q.mate.lent ? fill(X.lend.owner, { nick: pal ? pal.nick : "" }) : q.mate.owner === ME ? W.mine : ""]; if (q.foe) return [foeName(q.foe), q.foe.quiet ? X.ui.quiet : q.foe.minion ? X.ui.minionGo : X.ui.foeGo]; if (q.lamp) return [W.lampName[q.lamp], fill(W.lamp, { n: NUM.cellarBoard.lampLight })]; if (q.decor) return W.decor[q.decor] ? [W.decor[q.decor], q.at && bdFrameOn(s, q.decor, ...q.at) ? W.frame : W.only] : null; const t = q.thing, use = t.take && s.ways.some(w => w.kind === "find" && !w.shut && w.need === t.id) && !s.settled; return [t.name, q.by ? (use ? useSay(t, q.by) : fill(W.hold, { t: nameOf(bdGet(s, q.by)) })) : use ? useSay(t) : s.goalAt === t.id && s.mode === "turn" ? "" : s.mode === "walk" ? W.go : W.see]; };
  // 說明卡放在滑鼠旁邊，不蓋住正在看的那樣東西；牠在哪一邊就放另一邊
  function beside(r, w, hh) {
    const x = mouse[0] - r.left, y = mouse[1] - r.top, gap = 48, wide = 2 * w - 8, foes = bdFoes(s).filter(f => !f.quiet).map(f => view.at(f.x, f.y)).map(([fx, fy]) => [fx - r.left, fy - r.top]);
    const hitCells = touched().map(c => view.at(c[0], c[1])).map(([px, py]) => [px - r.left, py - r.top]); // 會被波及的格子：框的影子、書架倒下的地方、空畫框前面
    const clampX = v => Math.max(4, Math.min(r.width - wide - 4, v)), clampY = v => Math.max(4, Math.min(r.height - hh - 4, v)), mid = clampY(y - hh / 2);
    const at = u => { const [px, py] = view.at(u.x, u.y); return [px - r.left, py - r.top]; }, us = s.units.filter(u => u.side === "us" && !u.gone), mine = us.filter(u => u.id === sel).map(at), mates = us.filter(u => u.id !== sel).map(at);
    // 挑一個位置：最不蓋到指著的東西、牠、正在行動的那隻（圖往上長，上面多讓一點），再來是別的自己人和會被波及的格子。四邊都不行再試斜角
    const spots = [[x + gap, mid], [x - gap - wide, mid], [clampX(x - wide / 2), y - gap - 24 - hh], [clampX(x - wide / 2), y + gap], [x + gap, y - gap - hh], [x - gap - wide, y - gap - hh], [x + gap, y + gap], [x - gap - wide, y + gap]].map(([l, t]) => [clampX(l), clampY(t)]);
    const over = ([l, t], [px, py], side, up, down) => px + side > l && px - side < l + wide && py + down > t && py - up < t + hh, count = (p, l, side, up, down) => l.filter(q => over(p, q, side, up, down)).length, bad = p => (over(p, [x, y], 30, 50, 30) ? 64 : 0) + count(p, foes, 36, 80, 16) * 24 + count(p, mine, 30, 70, 14) * 24 + count(p, mates, 26, 60, 12) * 6 + count(p, hitCells, 16, 16, 16);
    const best = spots.reduce((m, p) => (bad(p) < bad(m) ? p : m));
    $.tip.style.left = best[0] + wide / 2 + "px"; $.tip.style.top = best[1] + "px";
  }
  function touched() {
    const m = s.machine, out = (s.front || []).slice(); if (machOn() && isShelf()) m.at.forEach((p, i) => bdShelfWays(s, i).forEach(w => w.cells.forEach(c => out.push([c[0], c[1]])))); // 三個方向都算：卡片盡量別蓋住
    if (machOn()) for (let y = 0; y < s.map.length; y++) for (let x = 0; x < s.map[0].length; x++) if (machIn(m, x, y) || fallAt({ x, y })) out.push([x, y]);
    return out;
  }
  function hover() {
    if (hush && mouse && Math.hypot(mouse[0] - hush[0], mouse[1] - hush[1]) < cellW() / 2) { $.tip.hidden = true; return; } hush = null;
    const q = mouse && !busy && !s.over && view.under ? view.under(...mouse) || mateAt(...mouse) || shadeAt(...mouse) : null, a = q && about(q); $.tip.hidden = !a; if (!a) return; $.tip.replaceChildren(...(bdGuestOf(q.mate) ? [npcBust(bdGuestOf(q.mate), a[0], "crate-ring crate-tipf")] : []), h("b", null, a[0]), !a[1] ? null : bdCardRows(a[1]) ? rows(bdCardRows(a[1])) : h("span", null, a[1])); const side = !!(a[1] && bdCardRows(a[1])); $.tip.classList.toggle("rows", side);
    const r = $.stage.getBoundingClientRect(), w = $.tip.offsetWidth / 2 + 4, hh = $.tip.offsetHeight, y = mouse[1] - r.top; if (side) return beside(r, w, hh); $.tip.style.left = Math.max(w, Math.min(r.width - w, mouse[0] - r.left)) + "px"; $.tip.style.top = (y - hh - 14 < 4 ? y + 24 : y - hh - 14) + "px"; // 上面放不下就放在滑鼠下面
  }
  const onMove = e => { if (e.pointerType !== "mouse" || (spin && spin.on)) return; const was = mouse; mouse = [e.clientX, e.clientY]; if (!was || was[0] !== mouse[0] || was[1] !== mouse[1]) hover(); }, offMove = () => { mouse = null; hover(); };

  // 這隻現在站的地方有什麼危險：會被打幾格、會掉幾點理智、是不是暗處
  function threat(u) { if (s.mode !== "turn" || s.over || u.down) return {}; const d = bdDanger(s).filter(q => q.x === u.x && q.y === u.y), n = u.guard ? 0 : d.reduce((a, q) => a + (q.n || 0), 0), q = d.some(z => z.n == null), san = d.reduce((a, z) => a + (z.san || 0), 0); return { hit: n > 0 || (q && !u.guard), n, q, san, dark: u.color !== "dark" && !bdLit(s, u.x, u.y) }; }
  // ---------- 畫 ----------
  // 上面那條：逛的時候寫三種過法，開始以後寫牠的不安和下壹招
  // 逛的時候上面那塊：牠安靜了、看過幾樣、還沒看的壹樣壹顆，按了就走過去看（翊文 12-23：「這個也不夠好吧」）
  function roamBar() {
    const all = s.things.filter(t => !t.gone || t.seen), l = left0(), seen = all.length - l.length;
    $.foe.replaceChildren(h("div", { class: "crate-roam" }, h("b", { class: "crate-roam-h" }, X.ui.calmed), h("span", { class: "crate-roam-n" }, l.length ? fill(X.ui.roamSeen, { n: seen, m: all.length }) : X.ui.roamAll), l.length ? h("small", { class: "crate-roam-t" }, X.ui.roamTap) : null,
      l.length ? h("div", { class: "crate-roam-l" }, ...l.map(t => h("button", { type: "button", class: "crate-roam-b" + (t.chest || t.deck ? " box" : ""), "aria-label": fill(X.ui.roamTo, { t: t.name }), onClick: () => { if (!busy) goSee(t); } }, t.name))) : null));
  }
  function foeBar() {
    if (s.roam) { roamBar(); return; }
    const turn = s.mode === "turn", foe = bdGet(s, (preview && preview.foe) || aimFoe(true) || focus), f = foe && !foe.gone && foe.side === "foe" ? foe : bdMain(s).find(x => !x.gone) || bdFoes(s)[0];
    if (!turn) $.foe.replaceChildren(h("div", { class: "crate-ways" }, o.room && (s.settled || !o.scene.ways.length) ? h("p", null, X.room.goto.split("{t}").join(o.scene.title)) : s.settled ? h("p", null, X.ui.settled) : waysNow().map(({ w, k, shut }) => h(innerWidth < 900 ? "button" : "span", { class: "crate-way k-" + w.kind + (shut ? " shut" : ""), type: innerWidth < 900 ? "button" : null, onClick: () => { if (busy || innerWidth >= 900) return; /* 電腦寫整句，不是鈕 */ snd("flip"); if (waysOn()) say(""); else waysCard(); } }, crateIcon(k), h("span", { class: "crate-way-full" }, w.do), h("span", { class: "crate-way-short" }, X.ways.short[k])))));
    else if (f) {
      const drop = !f.quiet && (preview && preview.machine ? machIn(s.machine, f.x, f.y) : bdUnder(s, f.x, f.y)), gone = !!preview && preview.stops && preview.foe === f.id, it = drop || gone ? null : f.intent, p = preview && preview.foe === f.id ? preview.hp : drop ? Math.max(0, f.hp - bdMachHit(s)) : null, next = drop ? X.machine.next : gone ? X.shelf.next : f.quiet ? X.ui.quiet : !it ? X.hits.none : [it.cells ? X.hits[it.k] : "", it.spawn ? X.hits.spawn : ""].filter(Boolean).join("、"), hide = bdDanger(s).some(d => d.by === f.id && d.n == null);
      $.foe.replaceChildren(f.known && !f.quiet ? h("button", { type: "button", class: "crate-foe-n known", "aria-label": `${foeName(f)}，${X.know.tag}，看多了什麼`, onClick: () => { if (!busy) { snd("flip"); knowCard(f, f.angry || f.mad); } } }, crateIcon("look"), h("b", null, foeName(f))) : h("b", { class: "crate-foe-n" }, foeName(f)), h("div", { class: "crate-bar", role: "img", "aria-label": `${X.ui.hp} ${f.hp}／${f.hpMax}` }, h("i", { style: { width: 100 * f.hp / f.hpMax + "%" } }), p != null ? h("u", { style: { left: 100 * p / f.hpMax + "%", width: 100 * (f.hp - p) / f.hpMax + "%" } }) : null, h("span", null, `${X.ui.hp} ${f.hp}` + (p != null && p < f.hp ? ` → ${p}` : ""))),
        h("p", { class: "crate-next" + (it ? "" : " calm") + (it && it.cells && !it.n && !hide ? " san" : "") }, h("span", null, it && it.cells ? hitIcon(it.k) : null, next), it && it.cells ? h("em", null, hide ? "？" : [it.n ? `體力 −${it.n}` : "", it.san ? `理智 −${it.san}` : ""].filter(Boolean).join("　")) : null));
    }
  }
  const cur = () => { const u = bdGet(s, sel); return u && !u.gone ? u : null; }, nameOf = u => (u.side === "foe" ? foeName(u) : (net && u.owner !== ME && u.kind !== "you" ? (personOf(u.owner).name || "") + "的" : "") + (u.kind === "you" ? (u.owner === ME ? X.you : personOf(u.owner).name || X.you) : callOf(u)));
  const foeName = f => f.name || (f.minion ? "小的" : "牠"); // 場上多出來的小的沒有名字
  // 同壹個人帶的兩隻叫起來壹樣（同色、或取了同壹個名字）：照上場的順序加號碼，卡片和腳邊都寫
  const baseOf = u => crewCall((items[u.id] || {}).name, (items[u.id] || {}).label) || u.mood, twins = u => s.units.filter(v => v.kind === "pepe" && v.side === "us" && v.owner === u.owner && baseOf(v) === baseOf(u));
  const noOf = u => { const l = twins(u); return l.length > 1 ? String(l.findIndex(v => v.id === u.id) + 1) : ""; }, callOf = u => baseOf(u) + noOf(u), footOf = u => noOf(u) || (items[u.id] || {}).label; // 腳邊只掛號碼圓牌：寫整個名字會蓋到後面那格（美術統籌 01-01）
  // 道具只有你能用：換到別隻、打完了就收起來。要在畫地上的圈（refresh 的 sync）之前收，不然圈會留著
  const tidy = () => { const u = cur(); if (pick) { const o = u && u.id === pick.id && !s.over ? bdOptions(s, ME, u.id, bdLeverId(pick.at)).find(q => q.shelf) : null; if (o && o.ok && o.x === pick.at[0] && o.y === pick.at[1] && o.ways && o.ways.length > 1) pick.ways = o.ways; else pick = null; } $.stage.classList.toggle("picking", !!pick); if (!u || u.kind !== "you" || s.over) { tray = false; aim = null; } };
  const putBack = () => { if (tray || aim) { tray = false; aim = null; refresh(); } };
  function draw() {
    if (dead) return; const u = cur(), turn = s.mode === "turn", me = pl();
    const last = s.max - s.round + 1; $.round.textContent = turn ? (last <= 2 ? fill(X.ui.last, { n: last }) : fill(X.ui.round, { n: s.round, m: s.max })) : ""; $.round.classList.toggle("hot", turn && last <= 2); $.last.replaceChildren(...[turn && s.rallyN ? fill(X.last.rally, { n: s.rallyN }) : "", turn && me.crib ? fill(X.last.crib, { n: me.crib }) : ""].filter(Boolean).map(t => h("em", null, t))); $.san.classList.toggle("low", me.san <= 10); { const v = seen.of("san", me.san, busy); $.san.replaceChildren(h("i", null, X.ui.san), h("b", { class: v.from != null ? "moved" : "" }, v.from != null ? `${v.from}→${v.n}` : String(v.n))); }
    $.root.dataset.mode = s.over ? "over" : s.roam ? "roam" : s.settled ? "settled" : s.mode; foeBar(); info(); 
    if (net) $.mates.replaceChildren(...crowd.filter(x => !x.me).map(mateChip)); $.team.style.setProperty("--n", String(Math.max(3, own().length)));
    $.team.replaceChildren(...own().map(x => { const state = stateOf(x), w = threat(x), sign = w.hit ? (w.q ? "？" : "−" + w.n) : w.san ? "理智" : w.dark ? X.ui.dim : ""; return h("button", { type: "button", class: "crate-mate" + (x.id === sel ? " on" : "") + (w.hit ? " hit" : "") + (x.down ? " down st-none" : "") + (state ? " st-" + state : ""), "aria-pressed": String(x.id === sel), "aria-label": `${nameOf(x)}，體力 ${x.hp}／${x.hpMax}` + inHand(x).map(t => "，拿著" + t.name).join("") + (x.down ? "，蹲著不動" : state ? "，" + X.ui[state] : "") + (w.hit ? "，站在會被打到的地方" : w.dark ? "，站在暗處" : ""), onClick: () => { if (busy) return; sel = x.id; preview = null; refresh(); } },
      h("span", { class: "crate-face" }, x.kind === "you" ? h("img", { src: "/cellar/lantern.webp", alt: "" }) : h("span", { html: art.svg(x.id) }), x.lent ? h("i", { class: "crate-lent", title: fill(X.lend.plate, { nick: pal.nick }) }, "借") : null, x.guard ? h("i", { class: "crate-guard", title: X.last.guard }, crateIcon("cap")) : null),
      ...inHand(x).slice(0, 2).map(t => h("i", { class: "crate-hold", title: "拿著" + t.name }, h("img", { src: art.thingUrl(t), alt: "" }))),
      sign ? h("em", { class: "crate-sign" + (w.hit ? "" : " san") }, sign) : null, h("span", { class: "crate-mate-n" }, x.kind === "pepe" ? baseOf(x) : nameOf(x)), x.kind === "pepe" && noOf(x) ? h("i", { class: "crate-twin", "aria-hidden": "true" }, noOf(x)) : null, hpTag(x, hpOf(x)),
      h("span", { class: "crate-can" }, x.down ? "蹲著" : state ? (state === "fin" ? "✓ " : "") + (state === "todo" && x.went ? X.ui.stepMore : X.ui[state]) : "")); }));
    const os = u && !s.over ? bdOptions(s, ME, u.id, focus) : []; tidy();
    if (s.roam) os.splice(0, os.length, ...os.filter(x => x.ok)); /* 逛的時候：做不了的不擺出來 */ $.acts.classList.toggle("tray", tray); $.acts.classList.toggle("aiming", tray && !!aim); $.acts.replaceChildren(...(tray ? trayBtns() : turn && u && !u.down && (u.acted || u.moved) && !os.some(x => x.ok && x.k !== "see") && waiting().length ? nextBtns(u) : os.map((x, i) => actBtn(u, x, i))));
    drawHatl(u); drawSwap(); const red = turn && s.machine && s.machine.armed && u ? own().filter(v => !v.gone && !v.down && !v.moved && machIn(s.machine, v.x, v.y)) : [], under = !red.length ? (turn && s.machine && s.machine.armed ? X.ui.fallSoon : "") : !red.includes(u) ? fill(X.machine.outOther, { t: nameOf(red[0]) }) : u.went ? X.machine.outFree : X.machine.out, /* 拉了以後，自己還有走得開的站在影子裡：先說這個 */ pull = pullAt(), tell = pull && pull.shelf && (pull.hits || pull.ours || pull.cuts) ? shelfSay(pull) : "", /* 書架馬上倒、不能復原，手機又不能先指著看：站到旁邊就先說會怎樣（好不好玩審查 12-25：走過去以後那行就不見了） */ many = os.some(x => (x.ok || x.alt) && x.many && x.k !== "see"), into = os.some(x => x.ok && x.shade === "in") && !s.machine.armed, lv = os.find(x => (x.ok || x.alt) && x.many && (x.k === "machine" || (x.k === "shove" && bdLevers(s, u).length))), swap = !lv ? X.ui.foe : lv.k !== "machine" ? (isShelf() ? X.ui.tipTo : X.ui.lever) : lv.shelf && !bdFoes(s).some(f => !f.quiet && bdDist(u, f) === 1) ? X.ui.tipOther : X.ui.unlever; /* 旁邊有牠也有拉桿：說點哪個換哪個 */ $.hint.classList.toggle("teach", (!!teach || !!aim) && !lastTip && (!!aim || !talkNo)); $.hint.textContent = lastTip || (aim ? fill(X.items[aim.item][aim.to ? 3 : 2], { n: NUM.cellarBoard.lampLight, t: aim.to ? nameOf(bdGet(s, aim.to)) : "" }) : "") || talkNo || teach || (tray ? (turn ? X.ui.locked : bdCanSwap(s, ME) ? X.ui.swapNow : "") : "") || (s.over ? "" : !turn ? (s.settled ? "" : X.ui.walk) : !u || u.down ? X.ui.down : under ? under : !u.moved ? tell || soonSay(u) || (nearAt() || {}).say || (pull && pull.cart && !into && !many ? (pull.hits ? X.ui.cartHit : X.ui.cartMove) : "") || (pull && !pull.shelf && !pull.cart && !pull.deck && !into && !many ? (pull.hits ? hangSay(pull) : emptySay()) : "") || (!pull && !into && !many ? goSay() : "") || (pull && !pull.shelf && !pull.cart && !pull.deck && pull.hits && !into && lv && lv.k === "machine" ? fill(X.ui.pullSwap, { n: pull.dmg }) : "") || /* 旁邊同時有小的和拉桿：鈕是推，要講牠在影子裡、換成拉壓多少 */ X.ui.pick + (into ? "；" + INTO() : many ? "；" + swap : pull && !pull.deck ? "；" + (pull.cart ? X.ui.cartPick : pull.shelf ? X.ui.tip : X.ui.pull) : "") : u.acted && u.bumped ? X.ui.done : tell || soonSay(u) || (into ? INTO() : many ? swap : pull && pull.shelf ? shelfSay(pull) : pull && pull.cart ? (pull.hits ? X.ui.cartHit : X.ui.cartMove) : pull && pull.deck ? deckSay(pull) : pull ? (pull.hits ? hangSay(pull) : emptySay()) : ""));
    drawEnd(); waysBtn();
    const t = bdTension(s); tense = s.mode === "turn" ? Math.max(tense, t) : 1; setCellarSnd(dead ? null : { floor: o.scene.floor || 1, mode: "board", stage: tense }, "room");
  }
  // 換帶的道具：牠還沒動以前，最下面那排（那時候還沒有復原、結束回合）放壹顆大的，寫現在可以換、帶了什麼。牠壹動就收掉，並且說壹聲
  let sheet = null, couldSwap = false; const shutBag = () => { if (!sheet) return false; sheet.close(); sheet = null; return true; };
  function drawSwap() {
    drawHat();
    const can = bdCanSwap(s, ME), me = pl(), n = NUM.cellarBoard.item.carry - me.used.length; $.swap.hidden = !can; both(); $.swap.disabled = busy; if (!can && bdCanHat(s, ME)) { couldSwap = true; return; } if (!can) { const open = shutBag(); if (couldSwap && s.mode === "turn" && s.round <= 1) teach = open ? X.ui.swapLate : X.ui.swapGone; couldSwap = false; return; } couldSwap = true; const say2 = me.pocket.every(k => me.bag.includes(k) || me.used.includes(k)) ? X.ui.swapAll : X.ui.swapNow;
    $.swap.setAttribute("aria-label", `${X.ui.swap}。${say2}。帶的：${me.bag.map(k => X.items[k][0]).join("、") || "沒有"}`);
    $.swap.replaceChildren(h("span", null, h("b", null, X.ui.swap), h("small", null, say2)), h("span", { class: "crate-swapbag-l", "aria-hidden": "true" }, Array.from({ length: Math.max(0, n) }, (_, i) => (me.bag[i] ? itemIcon(me.bag[i]) : h("i", { class: "none" })))));
  }
  function swapBag() {
    if (busy || sheet || !bdCanSwap(s, ME)) return; const me = pl(); snd("flip"); putBack(); draw();
    sheet = openBag($.root, { items: me.pocket.map(id => (o.items || []).find(x => x.id === id) || { id, n: 1, ready: true }).concat((o.items || []).filter(x => !x.ready && !me.pocket.includes(x.id))), bag: me.bag, used: me.used, carry: NUM.cellarBoard.item.carry, mates: s.players.filter(p => p.id !== ME && !p.npc && !p.away && p.bag.length).map(p => fill(X.ui.swapMate, { t: p.name, l: p.bag.map(k => X.items[k][0]).join("、") })), onDone: list => { sheet = null; if (list) { snd("submit"); act(YOU, { k: "bag", list }); } } });
  }
  // 樓梯口的帽盒（shared/cellar/hatbox.js）：跟換道具同壹排、同壹段時間
  function drawHat() {
    const can = bdCanHat(s, ME), T = X.hat, me = pl(), on = can && me.wear && own().find(u => u.own), n = can ? me.rack.length : 0; $.hat.hidden = !can; both(); $.hat.disabled = busy; if (!can) return;
    $.hat.replaceChildren(h("span", null, h("b", null, T.btn), h("small", null, on ? fill(T.on, { t: nameOf(on) }) : fill(T.now, { n }))), on ? hatFace(items[on.id], me.wear) : hatBox()); $.hat.setAttribute("aria-label", `${T.name}。${T.btn}。${on ? fill(T.did, { t: nameOf(on), h: me.wear }) : fill(T.now, { n })}`);
  }
  function swapHat() {
    if (busy || sheet || !bdCanHat(s, ME)) return; const me = pl(), T = X.hat, on = own().find(u => u.own), ready = bdHatPals(s, ME); if (bdHatStuck(s, ME)) { snd("error"); lastTip = T.spent; draw(); lastTip = ""; return; } snd("flip"); putBack(); draw(); const day = o.hats || [], list = me.rack.map(hat => ({ hat })).concat(day.filter(x => x.used && !me.rack.includes(x.hat)));
    sheet = openHats($.root, { hats: list, wear: me.wear, on: on ? on.id : "", pals: own().filter(u => u.kind === "pepe" && !u.lent).map(u => ({ id: u.id, it: items[u.id], name: nameOf(u), hat: u.own ? u.own.hat : u.look.帽子, out: !!u.out, stuck: !ready.includes(u) })), onDone: async r => { sheet = null; if (!r) return; await act(r.id, { k: "hat", hat: r.hat }); if (dead) return; snd("submit"); const u = bdGet(s, r.id); banner(r.hat ? fill(T.did, { t: u ? nameOf(u) : "", h: r.hat }) : T.undid, "good"); } });
  }
  // 誰的帽子換了（自己的、隊友的）：圖重畫壹張。用到了：這頂今天算戴過，馬上存
  const dressed = {}; let wore = false; s.units.filter(u => u.kind === "pepe").forEach(u => { dressed[u.id] = u.look.帽子; });
  function dress() {
    for (const u of s.units) if (u.kind === "pepe" && u.id in dressed && dressed[u.id] !== u.look.帽子) { dressed[u.id] = u.look.帽子; const it = items[u.id] = Object.assign({}, items[u.id], { pick: u.look }); art.redo(u.id, it).then(() => { if (!dead && items[u.id] === it) { view.sync(null); draw(); labels(); } }); }
    if (!wore && pl().wear && pl().worn) { wore = true; if (o.wore) o.wore(pl().wear); }
  }
  // 復原、結束回合。壹起玩：按過了寫在等誰、還有幾秒，再按壹次可以取消
  const asking = () => Date.now() - sure < 2500;
  function drawEnd() {
    const turn = s.mode === "turn", wait = waiting(), left = wait.length; $.undo.hidden = $.end.hidden = !turn; if (s.roam) { $.end.hidden = !!s.over; $.end.disabled = busy; $.end.className = "crate-end ready"; $.end.replaceChildren(X.ui.roamUp, h("small", null, roamSay())); return; } $.undo.disabled = busy || !(net ? top.undo && top.undo.by === ME : undo.length);
    if (net && turn && pl().done) { const l = s.players.filter(p => !p.npc && !p.away && !p.done), sec = top.due ? Math.max(0, Math.ceil((top.due - nowMs()) / 1000)) : null; $.end.disabled = busy; $.end.className = "crate-end plain"; const off = l.length && l.every(p => net.gone(p.id)); $.end.replaceChildren(fill(X.ui.waitFor, { t: l.map(p => p.name).join("、") || "牠們" }) + (sec != null ? `　${sec} 秒` : ""), h("small", null, off ? fill(X.ui.offWait, { t: l[0].name }) : X.ui.unend)); return; }
    if (asking() && left && !busy && !s.over) return; // 正在問「再按壹次就結束」：倒數每半秒重畫，不要把它洗掉
    $.end.disabled = busy || !!s.over; $.end.className = "crate-end" + (left ? "" : " ready"); const bump = turn && !left && !s.over ? own().find(x => !x.down && x.acted && !x.bumped && bdOptions(s, ME, x.id).some(q => q.ok && q.k === "shove")) : null; const inHit = turn ? own().filter(x => threat(x).hit).length : 0; $.end.replaceChildren(X.ui.end, h("small", { class: inHit ? "hot" : "" }, [!left ? (bump ? fill(X.ui.bump, { t: nameOf(bump) }) : X.ui.all) : left <= 2 ? fill(X.ui.who, { t: wait.map(nameOf).join("、") }) : fill(X.ui.left, { n: left }), inHit ? fill(X.ui.danger, { n: inHit }) : "", net && top.due ? fill(X.ui.hurry, { n: Math.max(0, Math.ceil((top.due - nowMs()) / 1000)) }) : ""].filter(Boolean).join("・")));
  }
  const tight = x => (x.npc && crowd.length > 3 ? npcShort(x.name) : x.name || ""); // 滿四個人時旅客用短名，不然三張牌放不下
  // 別人現在怎樣：做完了、還有幾個沒動、上去了
  function mateChip(x) {
    const p = s.players.find(q => q.id === x.id), l = bdUs(s).filter(u => u.owner === x.id), n = l.filter(u => !u.down && !u.acted).length, down = l.some(u => u.down), sv = x.npc && p ? statView("npcSan", null, p.san) : null, low = sv && sv.band !== "steady" ? sv : null; // 旅客的理智只寫分級（決定 0096），穩定就不寫
    const st = !p || p.away || !l.length ? X.ui.gone : low ? low.label : s.mode !== "turn" ? (x.npc ? (crowd.length > 3 ? X.ui.along2 : X.ui.along) : X.ui.roam) : p.done ? X.ui.fin : x.npc ? (crowd.length > 3 ? X.ui.after2 : X.ui.after) : fill(crowd.length > 3 ? X.ui.rest2 : X.ui.rest, { n });
    return h("span", { class: "crate-matec" + (p && p.done ? " fin" : "") + (down ? " hurt" : low && p.san < NUM.cellarBoard.party.sayLow ? " low" : ""), style: { "--who": x.tint } }, p && p.npc ? npcBust(p.npc, x.name, "crate-ring crate-matef") : null, h("b", null, tight(x)), h("small", null, st), l.length ? hpMini(l) : null);
  }
  const dareKey = (u, x) => [u.id, u.x, u.y, x.x, x.y, x.way].join(); // 「再按一次」認的是哪一下
  const noteOf = (u, x) => { if (x.k === "machine" && x.shelf && x.ways && x.ways.length > 1) { const most = Math.max(0, ...x.ways.filter(w => w.hits).map(w => w.dmg)); return { say: most ? fill(X.shelf.chooseHit, { n: most }) : X.shelf.choose, good: !!pick || x.ways.some(w => w.hits && !w.ours), warn: false }; } /* 正在選：這顆一定框起來，不然不知道再按哪顆是取消 */ // 每邊結果不一樣：鈕上不寫某一邊的數字
    const N = X.note, t = x.to ? bdGet(s, x.to) : null; if (x.info) return { say: TRAIT(u) }; if (!x.ok) return { say: x.why };
    if (x.k === "machine" && x.deck) return { say: x.ours ? N.deckHurt : x.gain === "own" ? N.deckOwn : x.gain === "safe" ? N.deckSafe : x.gain === "fewer" ? N.deckFewer : x.gain === "cloth" ? N.deckCloth : x.dizzy ? N.deckDizzy : N.deckNone, good: x.hits > 0 && !x.ours, warn: x.ours > 0 || !x.hits }; if (x.k === "machine" && x.cart) return { say: x.hits ? fill(x.ours ? N.cartBoth : x.stops ? N.cartStop : N.cartHit, { n: x.dmg, m: NUM.cellarBoard.machine.cart, t: x.small ? "小的" : "牠" }) : x.ours ? N.cartUs : N.cart, good: x.hits > 0 && !x.ours, warn: x.ours > 0 }; if (x.k === "machine") return dare.k === dareKey(u, x) && Date.now() - dare.t < DARE_MS ? { say: x.shelf ? N.dareTip : N.dare, warn: true } : { say: x.hits ? fill(x.ours ? (x.small ? N.smallBoth : N.machineBoth) : x.small ? N.smallHit : x.done ? N.done : x.shelf && x.stops ? N.tipStop : x.root ? N.tipRoot : N.push, { n: x.dmg, m: NUM.cellarBoard.machine.us, a: NUM.cellarBoard.machine.pin }) : x.ours ? N.machineUs : x.shelf ? N.tip : N.machine, good: x.hits > 0 && !x.ours && !x.small && !(x.cuts && x.row > 1), /* 白白用掉兩座的不亮綠框 */ warn: x.ours > 0 || (!x.shelf && (!x.hits || x.small)) };
    if (x.k === "push" || x.k === "big") return { say: x.done ? N.done : fill(N.push, { n: x.dmg }), good: x.done }; if (x.k === "shove") return x.mates ? { say: N.bumpUs, warn: true } : { say: x.done ? N.done : x.wet ? fill(N.wet, { n: x.dmg }) : x.frame === "on" ? N.frame : x.frame === "off" ? N.frameOff : x.draped ? N.drape : x.shade ? (isShelf() ? N.rowIn : x.shade === "in" ? N.shadeIn : N.shadeOut) : x.dmg ? fill(N.bump, { n: x.dmg }) : x.frame ? N.frameUsed : N.slide, good: x.wet || x.draped || x.shade === "in", warn: x.shade === "out" && !!s.machine.armed };
    if (x.k === "look") return { say: fill(N.look, { n: NUM.cellarBoard.knownBonus }) }; if (x.k === "talk") { const f = t || bdMain(s)[0]; return { say: fill(f && f.big && NUM.cellarBoard.talkBig > 1 ? (f.heard ? N.talkAgain : N.talkTwice) : N.chance, { n: x.chance }) }; } if (x.k === "use") return { say: x.chance < 100 ? fill(N.chance, { n: x.chance }) : N.use, good: true }; if (x.k === "cheer") return { say: t && t.down ? N.up : N.cheer }; if (x.k === "help") return { say: N.up };
    if (x.k === "rally") return { say: fill(N.rally, { n: bdRallyN(s, u) }) }; if (x.k === "cap" && u.hat.knock) return { say: N.capKnock }; if (x.k === "seeds" && t && t.big) return { say: N.seedsBig }; if (x.k === "give") return { say: t ? "給" + nameOf(t) : "" }; if (x.k === "item") return { say: fill(N.item, { n: x.n }) }; if (x.k === "see") { const th = bdThing(s, x.to); return { say: th ? th.name : N.see }; } return { say: N[x.k] || "" };
  };
  // 這回合還沒做事的
  // 走過了、附近什麼都做不了的（推不到、沒有招可以放）：不算「還沒做事」，不催他（翊文 12-22：「我什麼粉色還有動作，介面上看不出來」）
  const idle = x => s.mode === "turn" && !x.down && !x.acted && x.moved && !bdOptions(s, ME, x.id).some(q => q.ok && q.k !== "see");
  // 隊員現在怎樣：隊員那排的牌子和地圖上的圈、明暗都看這一份，兩邊才不會說不一樣的話
  const stateOf = x => (s.mode !== "turn" || x.down ? "" : !x.acted ? (idle(x) ? "none" : x.moved ? "walked" : "todo") : !x.moved ? "go" : "fin");
  const waiting = () => (s.mode === "turn" && !s.over ? own().filter(x => !x.down && !x.acted && !idle(x)) : []);
  // 選到的這隻做完了：不要給六顆灰的，直接給還沒做事的那幾隻
  function nextBtns(u) { return [h("p", { class: "crate-nextp" }, u.acted ? fill(X.ui.spare, { t: nameOf(u) }) + (u.moved ? "" : "，" + X.ui.go) : fill(X.ui.noact, { t: nameOf(u) }))].concat(waiting().map(x => h("button", { type: "button", class: "crate-act crate-nextb", onClick: () => { if (busy) return; sel = x.id; preview = null; snd("click"); refresh(); } }, x.kind === "you" ? h("img", { src: "/cellar/lantern.webp", alt: "" }) : h("span", { html: art.svg(x.id) }), h("span", { class: "crate-act-t" }, h("b", null, fill(X.ui.next, { t: nameOf(x) })), h("small", null, X.ui.why))))); }
  // 帶的道具：壹樣壹顆大按鈕，寫會怎樣；不能用的寫原因。選好要丟哪裡的時候只留那壹樣，場地才放得大
  function trayBtns() {
    return bdItems(s, ME, YOU).filter(x => !aim || (x.item === aim.item && !!x.got === aim.got)).map(x => { const [name, what] = X.items[x.item]; return h("button", { type: "button", class: "crate-act crate-item" + (x.got ? " got" : "") + (x.ok ? "" : " no") + (aim && aim.item === x.item && aim.got === !!x.got ? " on" : ""), "aria-disabled": x.ok ? null : "true", onClick: () => pickItem(x) }, itemIcon(x.item), h("b", null, name), h("small", null, x.ok ? what : x.why), x.got ? h("em", null, X.found[x.got]) : null); })
      .concat(h("button", { type: "button", class: "crate-act crate-traybk", onClick: () => { tray = false; aim = null; snd("click"); refresh(); } }, X.ui.back));
  }
  function pickItem(x) {
    if (busy) return; if (!x.ok) { snd("error"); lastTip = `${X.items[x.item][0]}：${x.why}`; draw(); lastTip = ""; return; }
    if (!x.tos.length && !x.cells.length) { useItem(x.item, {}, !!x.got); return; } if (x.tos.length === 1 && !x.cells.length) { aimTo(x, x.tos[0]); return; }
    say(""); aim = { item: x.item, got: !!x.got, tos: x.tos, cells: x.cells, land: x.land }; snd("click"); refresh();
  }
  // 選好誰了：要拉到哪壹格的（land）再點壹格，其他的直接用
  function aimTo(x, to) {
    if (!x.land || !x.land.length) { useItem(x.item, { to }, !!x.got); return; } if (x.land.length === 1) { useItem(x.item, { to, x: x.land[0][0], y: x.land[0][1] }, !!x.got); return; }
    say(""); aim = { item: x.item, got: !!x.got, to, tos: [], cells: x.land }; snd("click"); refresh();
  }
  // 按下去：不能復原的先問一次，再做（鈕和點箭頭共用）
  // 上面被劇情紙條擋到：「還沒轉」改放圓圈正下方
  function notYetClear(r) { const e = $.labels.querySelector(".crate-notyet"); if (!e || !preview || !preview.deck || $.say.hidden) return; if (e.getBoundingClientRect().top >= $.say.getBoundingClientRect().bottom) return; const [ax, ay] = s.machine.at; e.style.top = view.at(ax + 0.5, ay + 2, 0.05)[1] - r.top + "px"; e.classList.add("under"); }
  // 轉台按過第壹下以後，點別的地方就取消
  const unarm = e => { if (!dare.deck || busy || dead || (e.target.closest && e.target.closest(".k-machine"))) return; dare = {}; refresh(); };
  document.addEventListener("click", unarm, true);
  const fire = (u, x) => { const key = dareKey(u, x); const waste = x.k === "machine" && !x.shelf && !x.cart && (!x.hits || x.small || (x.deck && (x.ours || matchMedia("(pointer: coarse)").matches))); /* 推車可以一直推，只換位置也不算浪費 */ const wasteRow = x.shelf && x.row > 1 && !x.hits; /* 兩座以上一起倒卻壓不到牠：倒了不能復原，再問一次 */ if ((waste || wasteRow || (x.shelf && x.ours)) && !(dare.k === key && Date.now() - dare.t < DARE_MS)) { dare = { k: key, t: Date.now(), deck: !!x.deck }; setTimeout(() => { if (!dead && !busy && dare.k === key && Date.now() - dare.t >= DARE_MS) { dare = {}; if (x.deck) refresh(); else draw(); } }, DARE_MS + 50); snd("error"); lastTip = waste ? (x.deck ? (x.ours ? X.ui.deckSureHurt : x.hits ? deckSay(x) + "，" + X.ui.deckTouch : X.ui.deckSure) : x.hits ? X.machine.sureSmall : X.machine.sure) : x.drop.length ? fill(X.shelf.dropSure, { t: x.drop.map(i => nameOf(bdGet(s, i))).join("、") }) : x.mates ? X.shelf.mate : x.ours ? X.shelf.sure : X.shelf.sureRow; draw(); lastTip = ""; if (x.deck) { const L = bdTurnLook(s, sel); preview = { deck: L, danger: L.red }; if (view.machine) view.machine.look(L); view.sync({ sel, focus, preview }); labels(); } /* 手指按的第壹下：演給你看會轉成怎樣 */ return; } /* 不能復原的才再問壹次：書架會壓到自己人、影子裡沒有牠、只有小的就拉（整場只有壹次）。別的照舊按壹下就做 */ dare = {}; act(u.id, Object.assign({ k: x.k, to: x.to || undefined, way: x.way }, x.k === "machine" ? { x: x.x, y: x.y } : {})); };
  const useItem = (item, a, got = aim ? aim.got : false) => { tray = false; aim = null; act(YOU, Object.assign({ k: "item", item, got }, a)); };
  const TRAIT = u => ({ heavy: "生氣：推多 1", sway: "微醺：多走壹格", steady: "站得穩：少痛 1" })[u.gift] || "";
  // 誰拿著什麼；「還給牠」要的那樣在別隻手上時，是哪一樣、誰拿著（翊文 12-24：「目前誰握有這個東西不明顯」）
  const inHand = u => s.things.filter(t => t.held === u.id && !t.gone);
  const heldElse = u => { const t = s.things.find(y => y.held && y.held !== u.id && !y.gone && s.ways.some(w => w.kind === "find" && !w.shut && w.need === y.id)), v = t && bdGet(s, t.held); return v && !v.gone ? { t, v } : null; };
  // 鈕上的 ＋：看懂、全隊鼓勁讓這下推多幾點；小抄讓這次多幾 %
  // 帽子幫忙的那份另外壹顆，貼著帽子的記號（翊文 12-24：「哪些是帽子提供的能力應該要按鈕特別標記」）
  const aidSay = a => [a.n ? (a.n > 0 ? "＋" : "−") + Math.abs(a.n) : "", a.p ? `${a.p > 0 ? "＋" : "−"}${Math.abs(a.p)}%` : "", a.re ? X.byHat.re : ""].filter(Boolean).join(" ");
  // 這隻的帽子不用按就有的：動作下面寫壹行，重擲寫還剩幾次。選到你的時候，寫隊員的帽子怎麼幫你的檢定（鈕上的小帽子是誰給的）
  function drawHatl(u) {
    const off = !u || u.down || s.over || s.roam || tray, all = u && u.kind !== "pepe", l = off ? [] : (u.kind === "pepe" ? [u] : own().filter(v => v.kind === "pepe" && !v.down)).map(v => ({ u: v, l: v === u && hatOut(v) && crewPartFx("帽子", v.look.帽子).length ? [{ say: X.byHat.broke, cost: true }] : hatPassive(v).filter(t => v === u || t.k) })).filter(x => x.l.length); $.hatl.hidden = !l.length;
    $.hatl.replaceChildren(...l.flatMap(({ u, l }) => [hatMark(), h("b", null, u.look.帽子), ...l.map(t => h("span", { class: t.cost ? "cost" : null }, (t.k === "reroll" && all ? X.byHat.re : t.say) + (t.k === "reroll" ? `（${u.left.reroll > 0 ? fill(X.byHat.left, { n: u.left.reroll }) : X.byHat.out}）` : "")))]));
  }
  const aidOf = x => (x.aid ? h("em", { class: "crate-aid" }, hatMark()) : null); // 只貼記號：鈕上的數字已經是加完的
  const plusOf = (x, t) => { if (!x.ok || !t) return null; const n = ["push", "big"].includes(x.k) && t.side === "foe" ? (t.known ? NUM.cellarBoard.knownBonus : 0) + (t.pinned ? NUM.cellarBoard.machine.pin : 0) + (t.dizzy ? NUM.cellarBoard.machine.dizzy : 0) + (s.rallyN || 0) : 0, p = ["look", "talk"].includes(x.k) ? pl().crib || 0 : 0; return n || p ? h("em", { class: "crate-plus" }, n ? "+" + n : `+${p}%`) : null; };
  function actBtn(u, x, i) {
    const far = x.k === "use" && !x.ok && !inHand(u).length ? heldElse(u) : null, hand = far ? far.t : x.ok && (x.k === "give" || x.k === "use") ? inHand(u)[0] : null;
    if (far) x = Object.assign({}, x, { why: fill(X.note.heldBy, { t: nameOf(far.v) }) });
    const n = noteOf(u, x), t = x.to && !x.thing ? bdGet(s, x.to) : null, near = x.k === "give" && hand && t && nameOf(t).length < 3, armed = x.deck && dare.k === dareKey(u, x) && Date.now() - dare.t < DARE_MS, name = armed ? X.ui.deckAgain : x.k === "trait" ? "" : (X.acts[x.cart ? "cart" : x.deck ? (x.used ? "deck1" : "deck") : x.shelf ? "tip" : x.k] || "") + (near ? nameOf(t) : ""); if (near) n.say = hand.name; const need = x.k === "give" && x.ok && hand && s.mode === "turn" && s.ways.find(w => w.kind === "find" && !w.shut && w.need === hand.id), owed = need && (need.to ? bdGet(s, need.to) : bdMain(s).find(q => !q.gone && !q.quiet)), high = owed && owed.intent && owed.hp > useCalmAt(owed) ? useCalmAt(owed) : 0; if (need) n.say = high ? fill(BD_TEXT.why.wild, { n: high }) : X.note.later; /* 接過去的那回合還不了、大的不安太高也還不了：遞以前就寫（試玩 12-25） */ const who = x.ok && x.many && t && t !== u ? nameOf(t).slice(0, 5) : "";
    if (x.info) return h("div", { class: "crate-act trait" }, h("small", null, n.say));
    const b = h("button", { type: "button", class: "crate-act k-" + x.k + (x.ok ? "" : " no") + (far && far.v.owner === ME ? " far" : "") + (n.good ? " good" : n.warn ? " heed" : "") + (x.hat ? " byhat" : "") + (x.broke ? " broke" : ""), "aria-disabled": x.ok ? null : "true", "aria-label": `${name}${x.hat ? "（" + X.byHat.act + "）" : ""}${who ? "，對象 " + who : ""}，${x.ok ? "" : "不能用："}${n.say}${x.aid ? "，" + X.byHat.aid + aidSay(x.aid) : ""}`, onClick: () => { if (busy) return; if (far && far.v.owner === ME) { sel = far.v.id; preview = null; snd("click"); refresh(); return; } if (!x.ok && x.k === "item") { tray = true; snd("flip"); draw(); return; } if (!x.ok) { snd("error"); lastTip = x.alt ? X.ui.tipTo : `${name}：${x.why}`; draw(); lastTip = ""; return; } if (x.k === "item") { tray = true; snd("flip"); draw(); return; } if (x.shelf && x.ways && x.ways.length > 1) { pick = pick ? null : { id: u.id, at: [x.x, x.y], ways: x.ways }; snd("click"); refresh(); if (pick) { lastTip = X.shelf.pick; draw(); lastTip = ""; } return; }
      fire(u, x); } }, x.k === "item" ? itemIcon(((pl().found || [])[0] || {}).id || pl().bag[0]) : hand ? h("span", { class: "crate-ico crate-inhand" }, h("img", { src: art.thingUrl(hand), alt: "" })) : crateIcon(x.k, s.machine && s.machine.kind), x.hat ? hatMark() : null, plusOf(x, t), aidOf(x), h("span", { class: "crate-act-t" }, h("b", null, name), h("small", null, n.say)), h("kbd", null, String(i + 1)));
    // 先演結果：滑鼠指著、手機長按
    let hintWas = null; const show = () => { unpeek();
      if (!busy && x.ok && x.k === "machine" && !(x.ways && x.ways.length > 1)) { const c = bdCopy(s), f = x.foe && bdGet(s, x.foe), Y = x.shelf ? X.shelf : X.machine; bdAct(c, ME, u.id, { k: "machine", x: x.x, y: x.y, way: x.way }); if (x.deck) { const L = bdTurnLook(s, sel); preview = { deck: L, danger: L.red }; if (view.machine) view.machine.look(L); view.sync({ sel, focus, preview }); foeBar(); labels(); hintWas = $.hint.textContent; $.hint.textContent = deckSay(x); return; } if (x.cart) { preview = { stops: x.stops, foe: f ? f.id : null, hp: !f ? 0 : bdGet(c, f.id).gone ? 0 : bdGet(c, f.id).hp, danger: bdDanger(c), arrow: x.stop ? { x: x.stop[0], y: x.stop[1], dir: x.dir[0] > 0 ? 0 : x.dir[1] > 0 ? 1 : x.dir[0] < 0 ? 2 : 3 } : null }; view.sync({ sel, focus, preview }); foeBar(); hintWas = $.hint.textContent; $.hint.textContent = x.hits ? X.ui.cartHit : X.ui.cartMove; return; } preview = { machine: true, stops: !!x.shelf && x.stops, foe: f ? f.id : null, hp: !f ? 0 : !x.shelf ? Math.max(0, f.hp - x.dmg) : bdGet(c, f.id).gone ? 0 : bdGet(c, f.id).hp, danger: bdDanger(c) }; if (view.machine) view.machine.hint(true); view.sync({ sel, focus, preview }); foeBar(); if (preview.stops) labels(); hintWas = $.hint.textContent; $.hint.textContent = x.shelf ? shelfSay(x) : x.ours ? fill(Y.us, { m: NUM.cellarBoard.machine.us }) : x.hits ? Y.hit : Y.none; return; }
      if (busy || !x.ok || !["push", "big", "shove", "calm"].includes(x.k)) return; const c = bdCopy(s), a = bdGet(s, x.to); bdAct(c, ME, u.id, { k: x.k, to: x.to }); const z = bdGet(c, x.to), dx = Math.sign(a.x - u.x), dy = Math.sign(a.y - u.y); preview = { foe: a.id, hp: z.gone ? 0 : z.hp, danger: s.mode === "turn" ? bdDanger(c) : null, arrow: x.k === "shove" ? { x: a.x + dx, y: a.y + dy, dir: dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3 } : null }; focus = a.id; view.sync({ sel, focus, preview }); foeBar(); if (x.frame && !x.done && !x.wet) { hintWas = $.hint.textContent; $.hint.textContent = X.framed[x.frame]; } }, hide = () => { if (!preview) return; if (preview.machine && view.machine) view.machine.hint(false); if (preview.deck && view.machine) view.machine.look(null); const back = preview.stops || preview.deck; preview = null; if (back) labels(); if (hintWas != null) { $.hint.textContent = hintWas; hintWas = null; } view.sync({ sel, focus, preview: null }); foeBar(); };
    b.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(); }); b.addEventListener("pointerleave", hide);
    // 長按看完放開，那壹下不算按。只管手指：滑鼠指著也會先看結果，按壹下就要做（翊文 12-22：「電腦版的攻擊等等的要點兩下才會執行，有點不直覺」）
    let lp = 0, held = false; b.addEventListener("pointerdown", e => { held = false; if (e.pointerType !== "mouse") lp = setTimeout(() => { show(); held = !!preview; }, 350); }); ["pointerup", "pointercancel"].forEach(k => b.addEventListener(k, () => { clearTimeout(lp); if (!held) return; if (k === "pointercancel") held = false; setTimeout(() => { held = false; hide(); }, 500); })); b.addEventListener("click", ev => { if (held) { held = false; ev.stopImmediatePropagation(); } }, { capture: true }); b.addEventListener("contextmenu", e => e.preventDefault());
    return b;
  }
  const aimCells = () => (aim ? aim.cells.concat(aim.tos.map(id => { const u = bdGet(s, id); return [u.x, u.y]; })) : null);
  const keep = () => { if (o.keep && !s.roam && !shown) o.keep(s); }; // 做了事才存（剛走進來什麼都沒做的不用問）。骰完馬上存，不等演完：重新整理也是同一個結果
  const snagAt = () => { const u = s.front && s.mode === "turn" && !s.over && !aim ? cur() : null, x = u && u.owner === ME ? bdOptions(s, ME, u.id, focus).find(o => o.k === "shove") : null; return (x && x.ok && x.at) || null; }; // 現在這隻壹撞，牠就會進到哪個框前面：那格的框印亮起來
  // 牠旁邊是哪幾格（試玩 12-25：「還給牠」寫要站旁邊，看不出哪格算旁邊、輸了）：手上拿著牠要的東西、或點了牠，就亮出來。ok：這回合站得到
  const nearAt = () => {
    const u = s.mode === "turn" && !s.over && !aim ? cur() : null; if (!u || u.owner !== ME || u.down) return null;
    const w = s.ways.find(q => q.kind === "find" && !q.shut && s.things.some(t => t.id === q.need && t.held === u.id)), f = w ? (w.to ? bdGet(s, w.to) : bdMain(s).find(q => !q.gone && !q.quiet)) : bdGet(s, focus);
    if (!f || f.side !== "foe" || f.gone || f.quiet) return null;
    const by = p => bdDist(p, f) === 1, c = bdCopy(s), far = bdGet(c, u.id); far.mv = 99; const all = bdReach(c, far).filter(by), now = (u.moved ? [] : bdReach(s, u).filter(by)).concat(by(u) ? [u] : []), can = new Set(now.map(p => p.x + "," + p.y));
    const cells = all.concat(by(u) ? [u] : []).map(p => [p.x, p.y, can.has(p.x + "," + p.y)]);
    const say = !w || can.size ? "" : !all.length ? X.ui.nearNo : u.moved ? X.ui.nearGone : fill(X.ui.nearFar, { n: Math.max(1, Math.min(...all.map(p => p.c)) - Math.min(...all.map(p => p.c), bdReach(s, u).length ? u.mv : 0)) });
    return { cells, foe: [f.x, f.y], say };
  };
  // 旁邊不只壹隻：「推」「撞開」沒點牠的時候打的是哪壹隻（跟鈕用同壹份 bdOptions）。棋盤上標出來、上面的血條換成牠
  const aimFoe = only => {
    const u = s.mode === "turn" && !s.over && !aim ? cur() : null; if (!u || u.owner !== ME || u.down || u.acted) return null;
    const x = bdOptions(s, ME, u.id, focus).find(q => (q.k === "push" || q.k === "shove") && q.ok && (only || q.many) && q.to), f = x && bdGet(s, x.to); return f && f.side === "foe" ? f.id : null;
  };
  const leverOn = () => !!s.machine && machLeft(s.machine) && s.mode === "turn" && !s.over && s.round >= NUM.cellarBoard.machine.from; // 拉桿現在用得了（站過去就能拉）
  // 拉得到、會壓到牠：現在拉擋得掉什麼，等壹回合重多少。寫在壹起才有得想（好不好玩審查 12-25：看到就拉，沒得想）
  const deckSay = x => (x.ours ? X.ui.deckHurt : x.gain === "own" ? X.ui.deckOwn : x.gain === "safe" ? X.ui.deckSafe : x.gain === "fewer" ? X.ui.deckFewer : x.gain === "cloth" ? X.ui.deckCloth : x.dizzy ? X.ui.deckDizzy : X.ui.deckNone); // 轉台：先講最值得講的那件
  const hangSay = x => { if (x.small) return X.ui.pullSmall; const N = NUM.cellarBoard.machine, m = Math.min(N.hangMax, x.dmg + N.hangUp); return (x.stops ? X.ui.pullStop : X.ui.pullHit) + (m > x.dmg && s.round < s.max ? fill(X.ui.pullWait, { m, n: s.max - s.round }) : ""); };
  // 站在拉桿旁邊、影子裡沒有牠：撞得進才叫撞（好不好玩審查 12-25：只寫「框會掉在金線裡」，看不出現在拉會白費）。牠下回合在不在，不替人猜（總 session 12-25：讓人自己看、自己判斷）
  const emptySay = () => (bdMain(s).some(f => !f.gone && !f.quiet && bdShoveIn(s, ME, f.id)) ? X.ui.pullNone : X.ui.pullNoWay);
  // 還沒走到拉桿旁邊、牠在影子裡：說該往哪走
  const goSay = () => (leverOn() && isHang() && bdMain(s).some(f => !f.gone && !f.quiet && machIn(s.machine, f.x, f.y)) ? fill(canPull() ? X.ui.pullGo : own().some(v => v !== cur() && canPull(v)) ? X.ui.pullElse : X.ui.pullFar, { n: bdMachHit(s) }) : "");
  // 選的這隻這回合走不走得到某支拉桿旁邊（走過的、走不到的，叫別隻去）
  const canPull = (u = cur()) => { return !!u && u.owner === ME && !u.down && !u.gone && !u.moved && !u.acted && bdReach(s, u).some(p => s.machine.levers.some(l => Math.abs(l[0] - p.x) + Math.abs(l[1] - p.y) === 1)); };
  const pullAt = () => { const u = s.machine && s.mode === "turn" && !s.over && !aim ? cur() : null, x = u && u.owner === ME ? bdOptions(s, ME, u.id, focus).find(o => o.k === "machine") : null; return x && x.ok ? x : null; }; // 「撞開」現在是「拉」：影子亮金框，看得出框會掉在哪
  const fallNow = () => { const p = pullAt(); if (p) return p.shelf ? p : null; const u = isShelf() && s.mode === "turn" && !s.over && !aim ? cur() : null, x = u && u.owner === ME ? bdOptions(s, ME, u.id, focus).find(o => o.alt) : null; return x ? Object.assign({ dim: true }, x.alt) : null; }; // 書架會倒到哪：鈕是「推倒」就照那座；旁邊也有牠、鈕還是「撞開」的，淡淡畫出來，看得出還有書架可以推
  // 指著「拉」「推」時先看結果的那份收起來：真的做了、換回合、重擺，都不能留著（留著會蓋掉牠真正的下壹招）
  const unpeek = () => { if (preview && preview.machine && view.machine) view.machine.hint(false); if (preview && preview.deck && view.machine) view.machine.look(null); preview = null; };
  function refresh() { unpeek(); tidy(); dress(); view.set(s); const pull = pullAt(); view.sync({ lead: YOU, sel, focus: focus || aimFoe(), beside: nearAt(), preview: null, fall: lines || pick ? null : fallNow(), ways: lines, pick: pick && pick.ways, reach: !pick, aim: aimCells(), snag: snagAt(), state: s.over ? {} : Object.fromEntries(own().map(x => [x.id, stateOf(x)])) }); if (view.machine) view.machine.ready(!!pull, leverOn()); draw(); labels(); lines = null; }

  // ---------- 做事 ----------
  const shut = () => !!view.shut && view.shut(); // 寶箱正要打開：先不重畫，不然還沒開就看得出好壞
  let talkNo = ""; // 說話沒成：飄字壹下就過，下面那行留到下壹個動作
  // 旅客和牠們的回合：停多久（board_pace.js，秒數在 NUM.cellarBoard.party）
  const rest = makeRest($.stage), pacing = list => { const steps = paceSteps(list), P = NUM.cellarBoard.party; return async e => { if (dead) return; if (e.t === "who") { const x = e.x; banner(fill(x.off ? (x.id === ME ? X.ui.offMe : X.ui.offs) : x.ask === "hold" ? X.ui.holds : x.ask ? X.ui.obeys : X.ui.helps, { t: personOf(x.id).name || "" })); await rest(x.ev.length ? P.paceWho : P.paceHold); /* 聽你的不動：沒有東西要演，停久壹點那句才讀得到 */ } else if (e.t === "foes") await rest(P.paceFoes); else if (steps.has(e)) await rest(P.paceStep); }; };
  async function run(ev, list) { talkNo = ev.some(e => e.t === "deaf") ? X.ui.talkNo : ""; keep(); if (ev.ended) { tray = false; aim = null; } busy = true; labels(); if (!shut()) draw(); view.hush(); await view.play(list || ev, s, list ? pacing(list) : null); // 先演完再擺成最後的樣子：先 sync 的話，還沒演就跳到結果了
    const t = ev.filter(e => e.t === "text").pop(); if (t && !s.over) say(o.scene.ways[t.way][t.k]); const kn = ev.find(e => e.t === "known"), kf = kn && bdGet(s, kn.id); if (kf && !kf.gone && !kf.quiet && !s.over && (!net || own().some(q => q.id === kn.by))) knowCard(kf, kn.mad, boxNote); boxNote = ""; /* 隊友看懂的不跳卡，免得打斷你；牌子和名字那顆鈕大家都有 */ busy = false; if (dead) return; const u = cur(); if (!u || u.down) sel = (own().find(x => !x.down) || {}).id || sel; else if (s.mode === "turn" && !s.over && u.acted && (u.moved || !threat(u).hit)) { const l = own(), i = l.indexOf(u), n = l.slice(i + 1).concat(l.slice(0, i)).find(x => !x.down && !x.acted && !idle(x)); if (n) sel = n.id; }
    object(ev); if (ev.ended) { const f = waiting()[0]; if (f) sel = f.id; } if (bdGet(s, focus) && bdGet(s, focus).gone) focus = null; if (!s.over && s.machine && s.machine.used === 1 && ev.some(e => e.k === "tip")) teach = fill(X.shelf.after, { a: NUM.cellarBoard.highBonus, b: NUM.cellarBoard.fall }); refresh(); if (s.over) finish(); else if (ev.some(e => e.t === "mode" || e.t === "hit") || (s.mode === "turn" && ev.ended)) view.warn(); }
  // 隊友反對的那句（場景的 mate）：壹場講壹次
  let against = false; const object = ev => { if (against || dead || s.over) return; const m = scMate(o.scene, s, ev); if (!m) return; against = true; say(m.text, personOf(m.id).name || ""); };
  // 任務要找的：還沒看過就標金色；找到的那壹刻說壹聲
  const found = new Set(), want = t => (o.want || []).includes(t.id) && !t.seen && !t.held, res = r => Object.assign({ used: pl().used, seen: s.things.filter(t => t.seen || t.held || t.gone).map(t => t.id) }, r);
  // 看到、撿到的字。壹起玩的時候，別人看到的大家都看得到
  // 開到好的寶箱：說拿到什麼、現在能不能用、帶不帶得回去。隊友開的只說他拿到什麼
  function boxGot(ev, who) {
    const F = X.found, e = ev.find(x => x.t === "found"); if (!e) { banner(o.boxDone ? X.rest.took : s.roam ? X.rest.took2 : X.rest.take, "good"); return; } const t = X.items[e.item][0];
    if (who) { banner(fill(F.mate, { w: who, t }), "good"); return; } const why = o.take ? o.take(e.item, s.roam ? [] : pl().used) : ""; banner(fill(s.roam ? F.roam : F.now, { t }), "good"); snd("sparkle"); teach = (s.roam ? F.end : F.tip)[why] || ""; // 自由模式不記，就不說帶回去
  }
  let boxed = !!(s.things.find(t => t.chest && t.opened)); // 這場的箱子看過了：怪箱子的帽布那句只說壹次
  // 箱底有沒有布包：蓋子打開以前就要知道（亮不亮金光）。當場記進存檔，斷線也不會不見
  function under(ev) { const e = ev.find(x => x.t === "see"), t = e && bdThing(s, e.thing); if (!t || !t.chest || !o.chest) return {}; const b = o.chest(t.chest, s.roam, boxed); boxed = true; return b || {}; } // { say 接在後面的字, found 找到布包 }
  function read(ev, who = "", box = null) { if (box === null) { box = under(ev); if (view.lid && view.lid(ev, () => { if (!dead) { read(ev, who, box); draw(); } }, box.found)) return; } /* 寶箱：蓋子掀起來，才說裡面是什麼、才換上面的回合和理智 */ const e = ev.find(x => x.t === "see") || ev.find(x => x.t === "got"); if (!e) return; const t = bdThing(s, e.thing), must = (o.scene.must || []).filter(m => m.on === t.id).map(m => m.text); snd("flip"); if (t.chest === "good" && e.t === "see") boxGot(ev, who); else if (t.chest === "odd" && ev.some(x => x.t === "known")) banner(X.rest.odd, "good"); if ((o.want || []).includes(t.id) && !found.has(t.id)) { found.add(t.id); banner(fill(X.ui.fetched, { t: t.name }), "good"); snd("sparkle"); } if (!who) boxNote = box.say || ""; /* 隊友開的不留，不然會跑到我下壹張「看懂了」 */ if (box.found) snd("chime"); say([t.text].concat(must, box.say).filter(Boolean).join("　"), (who ? who + "看到　" : "") + t.name + (ev.some(x => x.t === "found") ? "：" + fill(X.found.roam, { t: X.items[ev.find(x => x.t === "found").item][0] }) : "")); }
  async function act(id, a) {
    if (busy || s.over) return; pick = null; unpeek(); say(""); teach = ""; sure = 0; if (net && !s.roam) { const c = bdCopy(s); if (bdAct(c, ME, id, a).ok && !send(id, a, c)) { busy = true; labels(); draw(); return; } } // 有骰子的、會換牠們動的：等伺服器
    const was = JSON.stringify(s), r = bdAct(s, ME, id, a); if (!r.ok) { snd("error"); lastTip = r.why; if (a.k === "item") refresh(); else draw(); lastTip = ""; return; }
    if (a.k === "walk" && s.mode === "turn" && !r.ev.some(e => e.t !== "move")) undo.push(was); else undo = [];
    read(r.ev); if (s.roam && a.k !== "give") keepMore();
    if (a.k === "walk" && id === YOU && s.mode === "walk") { const more = bdFollow(s, ME, YOU); busy = true; draw(); labels(); view.hush(); const all = [view.play(r.ev, s)]; for (const m of more) { const q = bdAct(s, ME, m.id, { k: "walk", x: m.x, y: m.y }); if (q.ok) all.push(view.play(q.ev, s)); if (s.mode !== "walk") break; } keep(); await Promise.all(all); busy = false; if (dead) return; refresh(); if (s.over) finish(); learn(); return; }
    await run(r.ev); learn();
  }
  function back() { pick = null; if (net) { if (!busy && top.undo && top.undo.by === ME) tell("undo"); return; } if (busy || !undo.length) return; s = JSON.parse(undo.pop()); keep(); snd("flip"); refresh(); }
  async function endTurn() { pick = null;
    if (s.roam && !busy) { leave(); return; } if (busy || s.over || s.mode !== "turn") return; unpeek(); putBack(); if (net && pl().done) { pl().done = false; tell("end", { off: true }); return; } const rest = waiting().length;
    if (rest && !asking()) { sure = Date.now(); const f = waiting()[0]; if (f && !waiting().some(x => x.id === sel)) { sel = f.id; refresh(); } $.end.classList.add("sure"); $.end.replaceChildren(X.ui.sure); setTimeout(() => { if (!dead && !busy && !asking()) draw(); }, 2600); return; }
    sure = 0; undo = []; say(""); teach = ""; if (net) { pl().done = true; tell("end"); return; } const r = bdEnd(s, ME); if (r.ok) await run(Object.assign(r.ev, { ended: true })); learn();
  }
  // ---------- 壹起玩：伺服器算好的，照順序演 ----------
  let top = net ? net.run : null, q = [], pumping = false, pend = [], chain = Promise.resolve(), offNet = null, clock = 0, ticked = 0, askedOff = 0;
  // 送壹個動作。回傳能不能先演：沒有骰子、沒有換成回合制、沒有結束，伺服器算出來壹定壹樣
  function send(id, a, c) { const nonce = Math.random().toString(36).slice(2, 12), ok = c.rng === s.rng && !c.over && !c.settled && c.mode === s.mode; pend.push({ nonce, id, a, ok }); post("act", { id, a, nonce }, nonce); if (!ok) setTimeout(() => { if (!dead && pend.some(p => p.nonce === nonce)) lost(nonce, X.ui.slow); }, WAIT_MS); return ok; }
  function tell(act, data = {}) { busy = act === "undo" || (act === "end" && !data.off && !s.players.some(p => p.id !== ME && !p.npc && !p.away && !p.done)); draw(); post(act, data); }
  function post(act, data, nonce) { chain = chain.then(() => (dead ? null : net.send(act, data))).catch(e => lost(nonce, (e && e.message) || X.ui.slow)); }
  function lost(nonce, why) { if (dead) return; pend = pend.filter(p => p.nonce !== nonce); busy = false; adopt(); snd("error"); lastTip = why; refresh(); lastTip = ""; } // 沒送成：回到伺服器現在的樣子
  function adopt() { if (s.roam) return; s = clone(top.s); pend.filter(p => p.ok).forEach(p => bdAct(s, ME, p.id, p.a)); }
  // 旅客自己開口（shared/cellar/chatter.js）：一句接一句冒在頭上，不擋操作
  const chat = net ? chatNew(top.id) : null, team = crowd.filter(x => x.npc).map(x => ({ by: x.id, id: x.id.replace(/^npc:/, ""), cellar: (NPC_ROSTER.find(n => n.id === x.id.replace(/^npc:/, "")) || {}).cellar }));
  let chatAt = 0;
  // 結束那張卡上旅客說的：帶過心意又走贏 → 謝謝；你先上去（不是害怕）→ 先走那句
  const clearLine = id => { const l = ((((team.find(x => x.by === id) || {}).cellar || {}).lines) || {}).clear; return l && l.length && (s.seed || 0) % 2 ? l[((s.seed || 0) >> 1) % l.length] : ""; }; // 過關：一半講「過關」那類、一半照舊
  const endLine = (id, win) => (win ? bpLine(top, id, "thanks") || clearLine(id) || bpLine(top, id, "win") : bpLine(top, id, s.over === "left" || s.over === "away" ? "leave" : "lose"));
  // 旅客回你的話：有自己的字（cellar.hear）就用自己的
  const hearBack = (re, n) => { const l = ((((team.find(x => x.by === re.id) || {}).cellar || {}).hear) || {})[re.k]; return l && l.length ? l[n % l.length] : X.hear[re.k]; };
  const chatShow = l => l.forEach(c => { chatAt = Math.max(Date.now() + 700, chatAt + 1600); setTimeout(() => { if (!dead && !s.over) hear(c.by, c.text); }, chatAt - Date.now()); });
  function take(run) { if (dead || s.roam || !run || run.n <= top.n) return; const l = run.log.filter(b => b.n > top.n); if (l.length < run.n - top.n) q = []; top = run; q.push(...l); pump(); } // 漏太多步：直接擺成最新的
  async function pump() { if (pumping) return; pumping = true; while (q.length && !dead) { const b = q.shift(); await show(b); if (chat) chatShow(chatPick(chat, s.round, chatMoments(b, s, team.map(x => x.by)), team)); } pumping = false; if (dead) return; adopt(); if (!busy) refresh(); if (s.over) finish(); else learn(); }
  async function show(b) {
    const mine = b.by === ME, p = b.nonce ? pend.find(x => x.nonce === b.nonce) : null, who = personOf(b.by).name || ""; pend = pend.filter(x => x !== p); if (b.k === "say" || b.k === "chat") { if (!said.has(b.nonce)) { hear(b.by, b.k === "chat" ? X.mood[b.c] : (b.low && X.sayLow[b.i]) || X.say[b.i], b.x, b.y, b.low); snd("flip"); } if (b.re && X.hear[b.re.k]) setTimeout(() => { if (!dead && !s.over) hear(b.re.id, hearBack(b.re, b.n)); }, 700); return; } adopt(); const side = (b.side || []).map(ev => (p && p.ok ? ev.filter(e => (bdGet(s, e.id) || {}).owner !== ME) : ev)).filter(l => l.length), also = () => side.map(ev => view.play(ev, s));
    if (b.k === "act") { if (p && p.ok) { await Promise.all(also()); return; } read(b.ev, mine ? "" : who); if (!mine && b.ev.some(e => e.t === "machine" && e.k === "pull")) banner(fill(X.machine.by, { t: who }), "good", 2600); if (mine) { await Promise.all([run(b.ev)].concat(also())); return; } if (!busy) { labels(); if (!shut()) draw(); } await Promise.all([view.play(b.ev, s)].concat(also())); object(b.ev); return; } // 別人動的時候我還是可以動
    if (mine) busy = false; const list = b.npc && b.npc.length ? paceList(b.npc, b.ev, b.ended) : null; // 旅客的和牠們的接成壹串，中間停壹下（真人自己的動作不停）
    if (b.ended) await run(Object.assign(b.ev, { ended: true }), list); else if (list) { busy = true; view.hush(); draw(); await view.play(list, s, pacing(list)); } else if (b.ev.length) await view.play(b.ev, s);
    if (b.k === "leave" && !mine) { lastTip = fill(X.ui.left1, { t: who }); draw(); lastTip = ""; } if (b.say) say(bpLine(top, b.say.id, b.say.k), personOf(b.say.id).name || "");
  }
  // 進門：旅客一位接一位開口，第一位在大框，後面的冒在頭上
  const enterTalk = () => crowd.filter(y => y.npc && bpLine(top, y.id, "enter")).forEach((x, i) => setTimeout(() => { if (dead || s.over || (!i && s.mode !== "walk")) return; const text = bpLine(top, x.id, "enter"); if (i) hear(x.id, text); else say(text, x.name, true); chatShow(chatSay(chat, "enter" + i, x.id, text, team)); }, 4200 + i * 2500));
  // 倒數：有人按了結束，其他人剩幾秒；時間到請伺服器往下走（誰先叫都壹樣）
  function beat() { if (dead || !top.due || s.over) return; drawEnd(); const l = s.players.filter(p => !p.npc && !p.away && !p.done), off = net.off(); if (l.length && l.every(p => off.includes(p.id)) && !(nowMs() - askedOff < 4000)) { askedOff = nowMs(); net.send("tick").catch(() => {}); } // 還沒按的都斷線了：不等倒數，請伺服器看
    if (nowMs() > top.due + 600 && ticked !== top.due) { ticked = top.due; net.send("tick").catch(() => { ticked = 0; }); } }
  // 逛的時候點遠處的東西：自己走到旁邊再看（要撿的走上去）
  async function goSee(t) { const u = cur() && !cur().down ? cur() : bdGet(s, YOU); if (t.take) { await act(u.id, { k: "walk", x: t.x, y: t.y }); return; } if (bdDist(u, t) > 1) { const p = bdReach(s, u).filter(q => bdDist(q, t) <= 1).sort((a, b) => bdDist(a, u) - bdDist(b, u))[0]; if (!p) { lastTip = X.tile.far; draw(); lastTip = ""; return; } await act(u.id, { k: "walk", x: p.x, y: p.y }); if (s.mode !== "walk" || s.over || dead) return; } await act(u.id, { k: "see", to: t.id }); }
  const tileTip = c => { if (machOn() && machIn(s.machine, c.x, c.y)) return bdTip(s.machine.armed ? "armed" : "machine"); /* 手機只有壹行，寫短的；整段的在滑鼠移過去的框裡 */ const d = bdDanger(s).find(q => q.x === c.x && q.y === c.y); return !d && machOn() && fallAt(c) ? X.ui.tip : d ? (d.n || d.n == null ? X.tile.hit : X.tile.stare) : bdTile(s, c.x, c.y) === "~" ? fill(X.tile.water, { n: NUM.cellarBoard.wet }) : bdTile(s, c.x, c.y) === "=" ? X.tile.wax : bdCover(s, c.x, c.y) ? X.tile[bdCover(s, c.x, c.y)] : bdHigh(s, c.x, c.y) ? X.tile.high : !bdLit(s, c.x, c.y) ? fill(X.tile.dark, { n: NUM.cellarBoard.darkSan, m: NUM.cellarBoard.darkMax }) : X.tile.far + (s.lamps.some(l => Math.abs(l[0] - c.x) + Math.abs(l[1] - c.y) <= NUM.cellarBoard.lampLight) ? X.tile.lamp : X.tile.carry); };
  // ---------- 說短句、指壹格（有別的館友或旅客才有；旅客聽得懂，會照做） ----------
  let talkOpen = false, point = false, mood = false; const mates = crowd.some(x => !x.me);
  function drawTalk() {
    $.talk.hidden = !mates || !!s.over || !!s.roam; $.talk.classList.toggle("open", talkOpen); $.talk.replaceChildren(...(talkOpen ? (mood ? X.mood : X.say).map((t, i) => h("button", { type: "button", class: "crate-sayb" + (!mood && i === X.say.length - 1 ? " here" : ""), onClick: () => { talkOpen = false; if (mood) cheer(i); else if (i === X.say.length - 1) { point = true; lastTip = X.ui.point; draw(); lastTip = ""; } else speak(i); snd("click"); drawTalk(); } }, t)).concat(h("button", { type: "button", class: "crate-sayb crate-mood", onClick: () => { mood = !mood; snd("click"); drawTalk(); if (crowd.some(x => x.npc)) { lastTip = mood ? X.ui.moods : X.ui.hears; draw(); lastTip = ""; } } }, "⇄ " + X.moodTab[mood ? 1 : 0])) : []), h("button", { type: "button", class: "crate-talkb" + (talkOpen || point ? " on" : ""), "aria-expanded": String(talkOpen), "aria-label": "跟隊友說", onClick: () => { if (point) point = false; else { talkOpen = !talkOpen; if (talkOpen && crowd.some(x => x.npc)) { lastTip = X.ui.hears; draw(); lastTip = ""; } } snd("click"); drawTalk(); } }, point ? "✕" : crateIcon("talk"), h("span", null, point ? "不指了" : X.ui.talk)));
  }
  function speak(i, x, y) { const nonce = Math.random().toString(36).slice(2, 12); said.add(nonce); hear(ME, X.say[i], x, y); net.send("say", { i, x, y, nonce }).catch(e => { lastTip = (e && e.message) || X.ui.slow; draw(); lastTip = ""; }); }
  function cheer(c) { const nonce = Math.random().toString(36).slice(2, 12); said.add(nonce); hear(ME, X.mood[c]); net.send("chat", { c, nonce }).catch(e => { lastTip = (e && e.message) || X.ui.slow; draw(); lastTip = ""; }); }
  const said = new Set();
  // 疊到別張就往上讓（名牌、頭上的話都用）：x 是中間、y 是下緣、w 是半寬
  function climb(seat, x, y, w, hh) { for (let i = 0, hit; i < 6 && (hit = seat.find(q => Math.abs(q.x - x) < q.w + w - 6 && y > q.y - q.h && y - hh < q.y)); i++) y = hit.y - hit.h - 1; return y; }
  // 頭上的話、地上的圈：四秒後不見。同一個人只留最新的一句；站得近的不會疊在一起，也不會被下面那張話卡蓋住
  let heardAt = [];
  function hear(who, text, x, y, odd) {
    const u = bdUs(s).find(v => v.kind === "you" && v.owner === who), r = $.stage.getBoundingClientRect(), color = personOf(who).tint, put = (cx, cy, up, cls, ...kids) => { const [px, py] = view.at(cx, cy, up), e = h("span", { class: "crate-heard " + cls, style: { "--who": color } }, ...kids); e.style.left = Math.max(48, Math.min(r.width - 48, px - r.left)) + "px"; e.style.top = Math.max(34, py - r.top) + "px"; $.pops.append(e); setTimeout(() => e.remove(), 4000); return e; };
    if (x != null) put(x, y, 0, "ring"); const [bx, by, up] = x != null ? [x, y, 0.55] : u ? [u.x, u.y, 1.25] : [3, 6, 0.5]; const e = put(bx, by, up, odd ? "odd" : "", h("b", null, who === ME ? X.you : personOf(who).name || ""), text);
    heardAt = heardAt.filter(q => { if (q.who === who) q.e.remove(); return q.e.isConnected; }); const w = e.offsetWidth / 2 + 4, hh = e.offsetHeight + 3, c = $.say.hidden ? null : $.say.getBoundingClientRect(), left = Math.max(w, Math.min(r.width - w, parseFloat(e.style.left)));
    const high = c && c.height && c.top - r.top < r.height / 3, top = Math.max(hh + (high ? c.bottom - r.top : 0), climb(heardAt.concat(c && c.height && !high ? [{ x: (c.left + c.right) / 2 - r.left, y: c.bottom - r.top, w: c.width / 2, h: c.height }] : []), left, parseFloat(e.style.top), w, hh)); e.style.left = left + "px"; e.style.top = top + "px"; heardAt.push({ who, e, x: left, y: top, w, h: hh });
  }
  function tap(e) {
    if (point) { const p = view.pick(e.clientX, e.clientY); if (!p) return; point = false; drawTalk(); speak(X.say.length - 1, p.cell.x, p.cell.y); return; }
    if (talkOpen) { talkOpen = false; drawTalk(); }
    if (busy || s.over) return; const u = cur();
    if (pick) { const q = view.pick(e.clientX, e.clientY, true), w = q && q.cell && pick.ways.find(o => o.cells.some(c => c[0] === q.cell.x && c[1] === q.cell.y)); if (w) fire(cur(), w); else { pick = null; snd("click"); refresh(); } return; } // 正在選往哪邊倒：點哪邊的影子或箭頭就往哪邊，點別的地方是算了
    const lq = s.machine && view.under ? view.under(e.clientX, e.clientY) : null, lev = lq && lq.lever; // 點到拉桿：站在旁邊就把「撞開」換成「拉」，不在旁邊就說這是什麼
    if (lev && !aim) { let way = ""; const near = s.mode === "turn" && u && u.owner === ME && bdLevers(s, u).some(q => bdLeverId(q) === bdLeverId(lev)); if (near) focus = bdLeverId(lev); else if (isShelf() && machOn()) { const all = waysOf(lev), k = bdLeverId(lev); side = { k, i: side.k === k ? (side.i + 1) % (all.length || 1) : 0 }; if (all.length) { lines = [all[side.i]]; way = all.length > 1 ? X.shelf.ways : X.shelf.way1; } } /* refresh 會把 lines 收掉，字要先算好 */ snd("click"); refresh(); if (near && isShelf() && machOn()) { const p = fallNow(); lastTip = soonSay(u) || fill(X.shelf.tap, { t: p ? shelfSay(p) : "" }); draw(); lastTip = ""; } /* 鈕已經是「推倒」，再點書架也要有回應（兩人實測 12-25） */ if (!near) { lastTip = !machLeft(s.machine) || !machOn() ? line(about(lq)) : way || bdTip(isShelf() ? "shelf" : "machine"); draw(); lastTip = ""; } return; }
    const p = view.pick(e.clientX, e.clientY); if (!p) return;
    if (aim) { const c = p.cell, to = aim.tos.find(id => { const v = bdGet(s, id); return v.x === c.x && v.y === c.y; }); if (to) aimTo(aim, to); else if (aim.cells.some(q => q[0] === c.x && q[1] === c.y)) useItem(aim.item, Object.assign({ x: c.x, y: c.y }, aim.to ? { to: aim.to } : {})); else { aim = null; snd("click"); refresh(); } return; }
    if (p.unit && p.unit.side === "us" && p.unit.owner !== ME) { focus = p.unit.id; snd("click"); refresh(); lastTip = nameOf(p.unit); draw(); lastTip = ""; return; } if (p.unit && p.unit.side === "us") { sel = p.unit.id; snd("click"); refresh(); return; }
    if (p.unit && !(p.thing && p.unit.quiet)) { focus = p.unit.id; snd("click"); refresh(); if (s.mode === "walk") { lastTip = p.unit.quiet ? X.ui.quiet : `${nameOf(p.unit)}：${X.ui.calm}`; draw(); lastTip = ""; } else if (p.unit.side === "foe") { lastTip = about({ foe: p.unit })[1]; /* 名字上面已經寫了，手機只有壹行 */ draw(); lastTip = ""; } /* 手機沒有滑鼠：打的時候點牠，下面那行寫牠會走向誰、小的用不用理 */ return; }
    if (p.thing && s.mode === "walk") { goSee(p.thing); return; } if (p.thing && u && bdDist(u, p.thing) <= 1 && !p.thing.take) { act(u.id, { k: "see", to: p.thing.id }); return; }
    const q = view.under && view.under(e.clientX, e.clientY), on = s.lamps.find(l => !p.near && l[0] === p.cell.x && l[1] === p.cell.y), lamp = q && q.lamp ? q : on ? { lamp: on[2] === "night" ? "night" : "lamp" } : null; // 點到燈，或點到有燈的那壹格
    const fr = q && q.decor && q.at && bdFrameOn(s, q.decor, ...q.at), brief = bdTip("frame"), seat = lamp ? line(about(lamp)) : fr || bdCover(s, p.cell.x, p.cell.y) === "frame" ? brief : ""; // 手機提示只有壹行，框寫短的那句；整段的在滑鼠移過去的框裡
    if (p.can && u) { act(u.id, { k: "walk", x: p.cell.x, y: p.cell.y }).then(() => { if (!seat || busy || dead || s.over || teach) return; lastTip = seat; draw(); lastTip = ""; }); return; } // 走得到就照走，走完再說那是什麼燈、什麼框（手機沒有滑鼠）
    const a = on && (!q || q.decor) && !bdDanger(s).some(d => d.x === on[0] && d.y === on[1]) ? about(lamp) : q && about(q); const say = a ? (fr && a[0] === X.what.decor[q.decor] ? brief : line(a)) : tileTip(p.cell); lastTip = say === X.tile.frame ? brief : say; draw(); lastTip = "";
  }
  // 第壹次遇到的記號，在旁邊教壹次
  function tips() { if (s.over || dead || s.mode !== "turn" || teach) return; /* 剛說了別的（道具鎖住、撿到東西）：先讓人看完，記號下壹步再教 */ const M = s.machine, D = bdDanger(s), all = [["armed", !!M && M.armed], [isShelf() ? "shelf" : isCart() ? "cart" : isDeck() ? "deck" : "machine", !!M && !M.used && s.round >= NUM.cellarBoard.machine.from && (!isDeck() || !!(pullAt() || {}).hits)], ["wait", (p => !!p && !p.shelf && !p.cart && !p.deck && p.hits > 0 && !p.small)(pullAt())], ["touch", own().some(u => !u.moved && !u.acted && !u.down && u.kind !== "you" && bdReach(s, u).some(p => bdTouch(s, u, p.x, p.y)))], ["hit", D.some(d => d.n || d.n == null)], ["stare", D.some(d => d.san)], ["dark", own().some(u => !bdLit(s, u.x, u.y))], ["lamp", s.lamps.length > 0], ["high", s.high.some(r => /[12]/.test(r))], ["water", s.map.some(r => r.includes("~"))], ["wax", s.map.some(r => r.includes("="))], ["cloth", s.map.some(r => r.includes("%"))], ["frame", !!s.front]], t = all.concat(net ? [["flank", own().some(u => bdFoes(s).some(f => bdDist(u, f) === 1 && bdFlank(s, u, f)))]] : []).find(([k, on]) => on && !seenTips.has(k)); if (!t) return; seenTips.add(t[0]); saveTips(); teach = t[0] === "flank" ? fill(X.ui.flank, { n: NUM.cellarBoard.party.flank }) : bdTip(t[0]); draw(); }
  function key(e) {
    if (dead || busy || sheet || npcOpen() || !$.card.hidden || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) return; const n = +e.key;
    if (e.key === "Tab" && !e.shiftKey && !e.target.closest(".crate-top")) { e.preventDefault(); const l = own().filter(x => !x.down), k = l.findIndex(x => x.id === sel); sel = l[(k + 1) % l.length].id; refresh(); } else if (n >= 1 && n <= 6) { const b = $.acts.children[n - 1]; if (b && b.click) b.click(); } else if (e.key === "z" || e.key === "Z") back(); else if (e.key === "Enter" && e.target.tagName !== "BUTTON") endTurn(); else if (e.key === "Escape") { pick = null; focus = null; tray = false; aim = null; say(""); refresh(); }
  }
  let gone = 0; // 打到壹半按「上去」：再按壹次才真的走（測試 12-22：誤觸就整場沒了）
  const leave = () => { if (busy) { lastTip = X.ui.wait; draw(); lastTip = ""; return; } if (s.roam) { roamEnd(); return; } if ((s.mode === "turn" || net) && !s.over && Date.now() - gone > 3000) { gone = Date.now(); snd("error"); lastTip = o.settle ? X.ui.sureUp : X.ui.sureRoom; $.back.classList.add("sure"); draw(); lastTip = ""; setTimeout(() => { if (!dead) { $.back.classList.remove("sure"); if (!busy) draw(); } }, 3000); return; } if (net) { const on = !s.over; settle("left"); close(); leftNote(got); if (on) net.leave(); o.onEnd(res({ over: "left", got }), "crate"); return; } if (!s.over) bdLeave(s, ME); finish(true); };

  // ---------- 結果 ----------
  let shown = false;
  // 上面那張圖。安靜了：大家站在亮的展台上；其他：坐在樓梯口，燈放在旁邊（理智用完的那次，燈是滅的）
  function resPic(good) {
    const l = s.units.filter(u => u.side === "us" && u.kind === "pepe"), who = l.map(u => h("span", { class: u.down ? "low" : "", "data-id": u.id }, h("b", { html: art.svg(u.id) })));
    return h("div", { class: "crate-res-pic" + (s.over === "zero" ? " out" : ""), "aria-hidden": "true" }, h("i"), good ? null : [h("i"), h("i")], h("div", { class: "crate-res-who" }, good ? h("span", null, h("b", null, h("img", { src: "/cellar/lantern.webp", alt: "" }))) : null, who), good ? null : h("span", { class: "crate-res-lamp" }));
  }
  // 結算只做壹次：算出來的寫在結果卡上，演出（扣理智、解鎖）等回到地面再做（crate_ui.js 的 onEnd）
  let got = null;
  const settle = over => { if (!got && o.settle) got = o.settle(Object.assign(crateMine(s, ME), { over })); if (import.meta.env.DEV && got && window.__hatWorn) got.worn = window.__hatWorn; /* #crate:worn 的假資料 */ if (o.keep) o.keep(null); return got; };
  // 走完坐壹下：回理智或照顧壹隻，壹天壹次。選了就換成坐下來的那句（有旅客就他說）
  function restBox() {
    const c = got && got.rest; if (!c) return null; const T = X.rest, name = own().filter(v => !v.lent && c.heal.includes((items[v.id] || {}).key)).map(nameOf).join("、"), who = net ? crowd.find(x => x.npc && bpLine(top, x.id, "rest")) : null, box = h("div", { class: "crate-rest" });
    const sit = pick => { const r = got.sit(pick); if (!r) return; snd("chime"); if (c.nap) own().filter(v => v.hat && v.hat.nap).forEach(v => napCap($.card.querySelector(`.crate-res-who [data-id="${v.id}"]`))); /* 快去睡覺帽：帽子滑下來蓋住眼睛 */ if (r.heal) { own().filter(v => !v.lent && c.heal.includes((items[v.id] || {}).key)).forEach(v => { v.down = false; }); /* 照顧過就站起來：再去逛、第二張卡都照這個 */ const g = $.card.querySelector(".crate-got"), z = $.card.querySelector(".crate-res-hurt"); if (g && !s.roam) g.replaceWith(gotView(r.lines, { chips: got.chips, win: true })); if (z) z.remove(); $.card.querySelectorAll(".crate-res-who .low").forEach(e => e.classList.remove("low")); } const l = T.line[o.scene.floor || 1] || T.line[1]; box.replaceChildren(h("p", null, l[(s.seed || 0) % l.length] || l[0]), who ? h("p", { class: "crate-card-s" }, `${who.name}：「${bpLine(top, who.id, "rest")}」`) : null, h("p", { class: "crate-rest-done" }, [r.heal ? fill(T.healed, { t: name }) : "", r.san ? fill(T.back, { n: r.san }) : ""].join(""))); };
    box.append(h("p", null, h("i", { "aria-hidden": "true" }), c.nap ? T.napHead : T.head), h("div", null, c.both ? h("button", { type: "button", onClick: () => sit("both") }, fill(T.both, { n: c.san, t: name })) : null, /* 快去睡覺帽：兩樣都做 */ c.san && !c.both ? h("button", { type: "button", onClick: () => sit("san") }, fill(T.san, { n: c.san })) : null, c.heal.length && !c.both ? h("button", { type: "button", onClick: () => sit("heal") }, fill(T.heal, { t: name })) : null)); return box;
  }
  // 走完再逛壹下（board.js 的 bdRoam）：在自己這份上走，獎勵已經記進去了；上去的時候補算新翻到的
  let won = null, more = null, fresh = false, lateRows = null; // lateRows：逛的時候問到的那幾行，後面沒新東西的結算不能蓋掉它
  const keepMore = () => { if (!s.roam || !got || !got.more) return; more = got.more(crateMine(s, ME)); fresh = fresh || more.fresh; if (more.chips) lateRows = [...(lateRows || []), ...more.chips]; }; // 每翻到壹樣就記進存檔：逛到壹半關網頁也不會丟
  const left0 = () => s.things.filter(t => !t.seen && !t.held && !t.gone), roamSay = () => { const l = left0(), n = l.filter(t => !t.chest && !t.deck).length, box = l.length > n; return box && n ? fill(X.ui.roamBoth, { n }) : box ? X.ui.roamBox : n ? fill(X.ui.roamN, { n }) : X.ui.roamNone; }; // 還有什麼沒翻到
  function roam() { snd("click"); won = s; s = bdRoam(s); sel = YOU; focus = null; undo = []; shown = false; $.card.hidden = true; $.card.replaceChildren(); busy = false; if (net) drawTalk(); refresh(); banner(X.ui.roamGo); }
  function roamEnd() {
    keepMore(); const m = more, end = Object.assign(s, { over: "win", how: won.how, way: won.way }); if (m) { got.chips = lateRows; got.lines = m.lines; got.rest = m.rest; got.parcel = m.parcel; }
    if (m && (fresh || m.rest)) { finish(); return; } close(); o.onEnd(res({ over: "win", how: end.how, way: end.way, marks: s.marks, san: pl().san, got }), "crate");
  }
  function finish(left) {
    if (shown) return; shown = true;
    document.dispatchEvent(new CustomEvent("pm-did", { detail: "cellar" })); // 下過壹趟（旅客的拜託看這個）
    const w = s.way != null ? o.scene.ways[s.way] : null, win = s.over === "win", good = win || !!s.settled, hurt = own().filter(u => u.kind === "pepe" && u.down && !u.lent).map(nameOf), lentU = pal && good && s.units.find(u => u.lent); if (left && s.over === "left" && !s.settled) { settle("left"); close(); leftNote(got); o.onEnd(res({ over: "left", got }), "crate"); return; }
    settle(s.over); if (win && o.room) { o.room($.card, got, () => { close(); o.onEnd(res({ over: "room", got }), "crate"); }, s.players.filter(p => !p.npc && !p.away).length - 1); return; } // 劇情的房間、試煉：走到了，打開那裡的卡片
    const title = s.roam ? (fresh ? X.ui.more : X.ui.moreNone) : win ? "牠安靜了" : s.over === "zero" ? "燈滅了" : s.over === "left" ? "你先上去了" : s.over === "away" ? "牠退到燈照不到的地方" : "你們先回到樓梯口", text = s.roam ? X.ui.moreSay : win || s.settled ? (w && w.ok) || o.scene.end : (w && (w.follow || w.no)) || "明天再來看看。";
    if (win && !s.roam) { snd("fanfare"); setTimeout(() => sndFile("safe-return", 0.45), 1500); } setCellarSnd({ floor: o.scene.floor || 1, mode: "rest" }, "room");
    $.card.replaceChildren(h("div", { class: "crate-res", style: { "--n": s.units.filter(u => u.side === "us" && u.kind === "pepe").length }, role: "dialog", tabindex: "-1", "aria-modal": "true", "aria-label": title }, resPic(good), h("h2", { class: "crate-plate" }, title), h("div", { class: "crate-card" }, h("p", null, text), win && !s.roam && o.scene.end && text !== o.scene.end ? h("p", null, o.scene.end) : null, brokeSay(got && got.worn), lentU ? h("p", { class: "crate-card-s" }, fill(X.lend.home, { t: nameOf(lentU), nick: pal.nick, line: palSay("bye") })) : null, parcelView(got && got.parcel), giftView(got && got.gift, s.roam), /* 要動手挑的放最上面，不用捲就看得到 */ got && (got.lines.length || (got.worn || []).length || !s.roam || got.chips) ? gotView(got.lines.map(x => (x.k === "hurt" && hurt.length ? Object.assign({}, x, { s: hurt.join("、") + "蹲著不動" }) : x)), { trial: o.trial, late: s.roam && !got.lines.length && !(got.worn || []).length, chips: got.chips, win: got.g.win, worn: got.worn }) : null, hurt.length && !(got && got.lines.some(x => x.k === "hurt")) ? h("p", { class: "crate-card-s crate-res-hurt" }, hurt.join("、") + "蹲著不動，要休息壹下。") : null, pl().rested ? h("p", { class: "crate-card-s" }, fill(X.ui.rested, { n: pl().rested })) : null, net ? crowd.filter(x => x.npc && endLine(x.id, win)).slice(0, 2).map(x => h("p", { class: "crate-card-s" }, `${x.name}：「${endLine(x.id, win)}」`)) : null, o.trial ? h("p", { class: "crate-card-s" }, "這是試玩，不會動到你的存檔。") : marksAfter(o.scene, { win: good, lent: pal && { id: pal.id, key: pal.key, how: s.how }, keys: own().filter(u => u.kind === "pepe" && !u.lent).map(u => (items[u.id] || {}).key) })), win ? restBox() : null, h("div", { class: "crate-res-btns" + (win && !s.roam && !o.room ? " roam" : "") }, win && !s.roam && !o.room ? h("button", { type: "button", class: "crate-go crate-res-roam" + (left0().length ? "" : " plain"), onClick: roam }, crateIcon("see"), h("span", null, X.ui.roamGo, h("small", null, roamSay()))) : null, net ? null : h("button", { type: "button", class: "crate-res-again", onClick: () => { close(); o.onEnd(res({ over: s.over, got }), "again"); } }, "再來壹次"),
      h("button", { type: "button", class: "crate-go" + (win && !s.roam && !o.room && left0().length ? " plain" : ""), onClick: () => { close(); o.onEnd(res({ over: s.over, how: s.how, way: s.way, marks: s.marks, san: pl().san, got }), "crate"); } }, "回到地面")))); $.card.className = "crate-veil " + (good ? "r-win" : "r-cold"); $.card.hidden = false; $.card.firstChild.focus(); const opened = got ? parcelOpen($.card, got.parcel) : null; /* 拆布包是整頁的：收完才聊，不然兩個疊在一起 */ if (win && !s.roam && net && !talked) { talked = true; Promise.resolve(opened).catch(() => {}).then(() => { talkT = setTimeout(restChat, 1200); }); } // 焦點放卡片，不放金鈕：連按 Enter 結束回合的人才不會把結果跳過去
  }
  // 打贏、隊裡有旅客：燈下聊一段（rest_chat.js）。一句一句出來，點一下快一點，可以跳過
  let talked = false, talkT = 0;
  function restChat() {
    if (dead || $.card.hidden || o.trial || o.room || !o.talk) return; const team_ = crowd.filter(x => x.npc && (pl2 => pl2 && !pl2.away)(s.players.find(p => p.id === x.id))), t = (import.meta.env.DEV && window.__talk) /* 照圖指定哪一段 */ || o.talk(team_.map(x => x.id.replace(/^npc:/, "")), s.seed || 0); if (!t) return;
    const T = X.rest, list = h("div", { class: "crate-talkbox-l", "aria-live": "polite" }), skip = h("button", { type: "button", class: "crate-talkbox-b", onClick: e => { e.stopPropagation(); end(); } }, T.talkSkip), box = h("div", { class: "crate-talkbox", role: "dialog", "aria-modal": "true", "aria-label": T.talk, onClick: () => step() }, h("div", null, h("p", { class: "crate-talkbox-h" }, h("img", { src: "/cellar/lantern.webp", alt: "" }), T.talk), list, skip));
    let i = 0; const end = () => { clearTimeout(talkT); box.remove(); }, step = () => { clearTimeout(talkT); if (i >= t.say.length) return; const [id, text] = t.say[i++], who = team_.find(x => x.id.replace(/^npc:/, "") === id); const first = i < 2 || t.say[i - 2][0] !== id; list.append(h("p", { style: { "--who": (who && who.tint) || "" } }, first ? npcBust(id, (who && who.name) || "", "crate-talkbox-f") : h("span", { class: "crate-talkbox-f none" }), h("span", null, h("b", null, (who && who.name) || ""), text))); snd("flip"); list.scrollTop = list.scrollHeight; if (i < t.say.length) talkT = setTimeout(step, 1800); else skip.textContent = T.talkDone; };
    $.card.append(box); step(); skip.focus();
  }
  function close() { if (dead) return; clearTimeout(talkT); dead = true; shutBag(); /* 換道具、換帽子的小窗自己聽著 Esc：不收的話，下一個畫面的第一下 Esc 會被它吃掉 */ if (offNet) offNet(); clearInterval(clock); ro.disconnect(); if (spin) spin.free(); st.stopJobs(); st.onLost = null; clearTimeout(bannerT); document.removeEventListener("keydown", key); document.removeEventListener("click", unarm, true); st.canvas.removeEventListener("click", tap); st.canvas.removeEventListener("pointermove", onMove); st.canvas.removeEventListener("pointerleave", offMove); view.free(); st.canvas.remove(); }

  st.canvas.addEventListener("pointermove", onMove); st.canvas.addEventListener("pointerleave", offMove); st.canvas.addEventListener("click", e => { hush = [e.clientX, e.clientY]; if (mouse) mouse = hush; $.tip.hidden = true; tap(e); }); document.addEventListener("keydown", key); st.onLost = () => { if (!dead) { close(); if (got) o.onEnd(res({ over: "win", got }), "crate"); else o.onEnd({ over: "lost" }, "lost"); } }; if (st.lost) setTimeout(() => st.onLost && st.onLost(), 0); // 還在載圖的時候就掉了
  if (net) { drawTalk(); offNet = net.on(take); clock = setInterval(beat, 500); }
  if (o.resume) try { view.set(s); view.sync({ lead: YOU, sel, focus }); fit(); draw(); labels(); } catch (e) { close(); throw e; } // 舊版存的讀不懂：收乾淨再退回入口（crate_ui.js 會說一聲）
  if (o.glow && view.seep) view.seep(true); // 保底那天：箱子縫裡透光（parcel.js 的 parcelGlow）
  view.sync({ lead: YOU, sel, focus }); fit(); draw(); if (o.walk) await o.walk.open(); if (!dead) await view.arrive(!!o.full && !(net && s.round > 0) && !o.resume); st.rush = false; if (o.walk) o.walk.end(); busy = false; if (dead) return { close }; if (spin && spin.hint()) saveTips(); if (!s.over && s.mode === "walk" && (pl().found || []).some(x => !x.home)) { teach = X.found.chef; draw(); } if (!o.trial) marksIn($.stage, o.scene).then(x => { if (dead || !x) return; sign = x; if (!busy) labels(); }); refresh(); if (net && top.log.slice(-3).some(b => (b.npc || []).some(x => x.off && x.id === ME))) banner(X.ui.offMe); if (o.resume) { const f = waiting()[0]; if (f) { sel = f.id; refresh(); } banner(X.keep.back); } else say([o.scene.open, o.recall].filter(Boolean).join("　"), "", true); /* recall：以前做過的事留下的樣子（scSee） */ if (pal && !o.resume) setTimeout(() => { if (!dead && s.mode === "walk") say(palSay("enter"), fill(X.lend.owner, { nick: pal.nick }) + crewCall(describePepe(fromKey(pal.key)).title), true); }, 4200); if (net) { enterTalk(); if (q.length) pump(); else if (s.over) finish(); } else if (s.over) finish(); // 走完、還沒看到結果就關掉的
  if (import.meta.env.DEV) window.__board = { get s() { return s; }, set s(v) { s = v; refresh(); }, view, st, act, endTurn, trial: (id, a, rng = 0) => { const c = bdCopy(s); c.rng = (c.rng + rng) | 0; bdAct(c, ME, id, a); return c; }, /* 在副本上試，不動這場 */ tap: (x, y, dy = 0) => { const [cx, cy] = view.at(x, y, dy); st.canvas.dispatchEvent(new MouseEvent("click", { clientX: cx, clientY: cy, bubbles: true })); }, get busy() { return busy; }, refresh, finish, roll, pick: id => { sel = id; refresh(); } };
  return { close };
}
