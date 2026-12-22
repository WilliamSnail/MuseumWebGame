// ================================================================
//  地下重造（決定 0207）：壹個場景的介面（按鈕、隊員、字）。規則在 shared/cellar/board.js，立體的地圖在 board_view.js。
//    openCrateBoard(host, o)  o：{ scene, crew: [收藏的佩佩], san, skills, seed, trial, onEnd(結果, 要去哪) }；回傳 { close }
//  手機由上到下：目標和下壹招 → 地圖 → 四個隊員 → 六格動作 → 復原、結束回合。電腦地圖在左、其他在右。
//  規矩（規劃第五節）：六格的位置固定；不能按的變虛線、直接寫原因；走路點壹下、可以復原；做事不能復原，所以先寫結果。
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { bdAct, bdCopy, bdDanger, bdDist, bdEnd, bdFoes, bdFollow, bdGet, bdHigh, bdItems, bdLeave, bdLit, bdMain, bdOptions, bdReach, bdTension, bdThing, bdTile, bdUs } from "../../../../shared/cellar/board.js";
import { crewCall, crewUnit } from "../../../../shared/cellar/crew.js";
import { scOpen } from "../../../../shared/cellar/scene.js";
import { NUM } from "../../../../shared/core/config.js";
import { setCellarSnd } from "../../core/ui_core.js";
import { h, snd, sndFile } from "../../core/ui_dom.js";
import { makeArt } from "./board_art.js";
import { flatStage, makeFlatView } from "./board_flat.js";
import { stage, webglOk } from "./gl_kit.js";
import { makeBoardView } from "./board_view.js";
import { crateIcon, hitIcon, itemIcon } from "./board_icons.js";

const ME = "me", X = BD_TEXT, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t);
const SFX = { push: () => snd("crack"), shove: () => sndFile("bench-thud", 0.5), hit: null, ouch: () => snd("hurt"), wet: () => sndFile("water-splash", 0.45), fall: () => sndFile("bench-thud", 0.6), calm: () => snd("hug"), down: () => snd("defeat"), up: () => snd("sanUp"), see: () => sndFile("skill-reveal", 0.4), hush: () => snd("shimmer"), cheer: () => sndFile("war-drums-hit", 0.35), block: () => snd("block"), san: () => snd("sanDrop"), swing: () => snd("whoosh"), spawn: () => snd("puff"), got: () => snd("sparkle"), give: () => snd("flip"), stamp: () => snd("stamp"), dice: () => snd("dice"), item: () => snd("flip"), cocoa: () => snd("sanUp"), lampOn: () => snd("shimmer"), ok: () => snd("sanOk"), no: () => snd("sanBad"), step: () => snd("click"), wade: () => sndFile("water-splash", 0.16) };

export async function openCrateBoard(host, o) {
  const items = {}, crew = o.crew.map((it, i) => { const id = "p" + (i + 1); items[id] = it; return Object.assign(crewUnit(it), { id, owner: ME, name: it.name || "" }); });
  let s = scOpen(o.scene, { players: [{ id: ME, name: "", san: o.san, skills: o.skills || {}, bag: o.bag || [] }], crew, seed: o.seed }), sel = "you", focus = null, undo = [], busy = true, dead = false, preview = null, tense = 0, sure = 0, lastTip = "", teach = "", tray = false, aim = null; // tray：六格換成帶的道具；aim：選了道具、等你點要給誰或丟哪裡 { item, tos, cells }　teach：第壹次遇到的記號，寫在隊員下面那壹行，做下壹件事才換掉
  const $ = {}, el = (k, tag, cls, more = {}, ...kids) => ($[k] = h(tag, Object.assign({ class: cls }, more), ...kids)), seenTips = (() => { try { return new Set(JSON.parse(localStorage.getItem("pm4_crate_tips") || "[]")); } catch (e) { return new Set(); } })();
  host.replaceChildren(el("root", "div", "crate-scene", {},
    h("div", { class: "crate-top" }, el("back", "button", "crate-back", { type: "button", "aria-label": "離開，回到木箱", onClick: () => leave() }, h("span", { "aria-hidden": "true" }, "↑"), X.ui.leave), h("div", { class: "crate-goal" }, el("title", "b", "crate-title", {}, o.scene.title), el("round", "span", "crate-round"), el("san", "span", "crate-san")), el("foe", "div", "crate-foe", { role: "status" })),
    el("stage", "div", "crate-stage", {}, el("labels", "div", "crate-labels", { "aria-hidden": "true" }), el("glow", "div", "crate-glow", { "aria-hidden": "true" }), el("pops", "div", "crate-pops", { "aria-hidden": "true" }), el("say", "div", "crate-say", { role: "status", "aria-live": "polite", hidden: true }), el("banner", "div", "crate-banner", { role: "status", hidden: true }), el("roll", "div", "crate-roll", { role: "status", hidden: true })),
    h("div", { class: "crate-panel" }, el("team", "div", "crate-team"), el("hint", "p", "crate-hint", { "aria-live": "polite" }), el("acts", "div", "crate-acts"), el("info", "div", "crate-info"),
      h("div", { class: "crate-row" }, el("undo", "button", "crate-undo", { type: "button", onClick: () => back() }, X.ui.undo), el("end", "button", "crate-end", { type: "button", onClick: () => endTurn() }, X.ui.end))),
    el("card", "div", "crate-veil", { hidden: true })));
  const flat = !webglOk(), st = flat ? flatStage() : stage(); $.stage.prepend(st.canvas); // 不能用 WebGL：平面的格子，規則和按鈕壹樣
  const art = await makeArt(s, items); if (dead) return { close() {} };
  const view = await (flat ? makeFlatView : makeBoardView)({ st, s, art, floor: o.scene.floor || 1, on: { snd: k => { if (SFX[k]) SFX[k](); if (k === "ouch") glow("hurt"); }, pop, banner: (t, c) => { banner(t, c); if (c === "turn") glow("found"); }, roll, san: () => { glow("san"); $.root.classList.remove("crate-shiver"); void $.root.offsetWidth; $.root.classList.add("crate-shiver"); } } });
  view.face = flat ? view.setFace : (id, k) => { art.setFrame(id, k); const u = bdGet(s, id), g = view.pieces.get(id); if (u && g) { const t = art.tex(u); g.userData.pic.material.map = t; g.userData.pic.material.emissiveMap = t; g.userData.face = art.face(u); st.kick(); } };

  view.unface = () => art.clearFrames && art.clearFrames();

  // 電腦版右邊空的地方：這場的三種過法、地上的記號是什麼（手機太窄，改成第壹次遇到時教）
  function info() { const w = o.scene.ways, M = [["dot", "走得到"], ["hollow", "走得到，但是暗"], ["hit", "等壹下會被打到"], ["stare", "會掉理智"], ["high", "高處，推多 1"], ["wave", "水，推牠下去"]]; $.info.replaceChildren(h("div", null, h("b", null, "怎麼讓牠安靜"), w.map((x, i) => (x.hide && !s.ways[i].shut ? null : h("p", { class: s.ways[i].shut ? "shut" : "" }, crateIcon(x.kind === "find" ? "use" : x.kind), x.do)))), h("div", null, h("b", null, "地上的記號"), M.map(([k, t]) => h("p", null, h("i", { class: "crate-key " + k }, k === "high" ? "▲" : k === "hit" || k === "stare" ? "−1" : ""), t)))); }

  // ---------- 大小 ----------
  const fit = () => { const w = $.stage.clientWidth, t = $.stage.clientHeight; if (w && t) { view.fit(w, t); labels(); } };
  const ro = new ResizeObserver(fit); ro.observe($.stage);

  // ---------- 浮在地圖上的字 ----------
  // 地圖四邊閃壹下：受傷紅、掉理智紫、被發現橘。只閃壹次
  function glow(k) { $.glow.className = "crate-glow"; void $.glow.offsetWidth; $.glow.className = "crate-glow " + k; }
  // 怪物的跳字往旁邊讓：頭上那塊牌子也有數字
  function pop(text, [x, y], cls = "") { const r = $.stage.getBoundingClientRect(), e = h("span", { class: "crate-pop " + cls }, text); e.style.left = Math.max(34, Math.min(r.width - 34, x - r.left + (cls === "foe" ? 38 : 0))) + "px"; e.style.top = Math.max(26, y - r.top) + "px"; $.pops.append(e); setTimeout(() => e.remove(), 1300); }
  let bannerT = 0; function banner(text, cls = "") { clearTimeout(bannerT); $.banner.className = "crate-banner " + cls; $.banner.textContent = text; $.banner.hidden = false; bannerT = setTimeout(() => { $.banner.hidden = true; }, 1500); }
  // 有人寫的字：紙的顏色。點壹下收起來；做下壹件事也會收
  function say(text, who = "") { if (!text) { $.say.hidden = true; return; } $.say.replaceChildren(who ? h("b", null, who) : "", h("span", null, text), h("button", { type: "button", class: "crate-say-x", "aria-label": "收起來", onClick: () => say("") }, "✕")); $.say.hidden = false; }
  async function roll(e) {
    $.roll.className = "crate-roll"; $.roll.replaceChildren(h("b", null, e.skill), h("span", null, fill(X.ui.need, { n: e.chance }))); $.roll.hidden = false;
    const close = await view.dice(e.roll, e.ok); $.roll.classList.add(e.ok ? "ok" : "no"); $.roll.replaceChildren(h("b", null, `${e.roll}　${e.ok ? X.ui.ok : X.ui.no}`), h("span", null, fill(X.ui.need, { n: e.chance }) + (e.again ? `。${X.ui.again}（原本 ${e.again}）` : "")));
    await new Promise(r => { const t = setTimeout(done, 1100); function done() { clearTimeout(t); $.stage.removeEventListener("pointerdown", done); r(); } $.stage.addEventListener("pointerdown", done); }); await close(); $.roll.hidden = true;
  }
  // 逛的時候：東西和怪物旁邊寫名字，知道能點什麼
  function labels() {
    const r = $.stage.getBoundingClientRect(), out = []; if (s.mode === "walk" && !s.over && !busy) {
      s.things.filter(t => !t.held && !t.gone && !t.low).forEach(t => out.push([t.name, t.x, t.y, t.seen ? "seen" : "", 0.75])); bdMain(s).filter(f => !f.gone).forEach(f => out.push([f.quiet ? f.name : f.name || "？", f.x, f.y, f.quiet ? "seen" : "foe", f.big ? 1.9 : 1.2])); }
    if (s.mode === "turn" && !s.over && !busy) {
      bdFoes(s).filter(f => f.intent && !f.quiet).forEach(f => { const it = f.intent, hide = bdDanger(s).some(d => d.by === f.id && d.n == null); out.push([!it.cells ? "＋1" : hide ? "？" : it.n ? `−${it.n}` : `理智 −${it.san}`, f.x, f.y, "next" + (it.cells && !it.n && !hide ? " san" : ""), f.big ? 1.78 : 1.12]); }); // 牠頭上：下壹招多重
      bdUs(s).forEach(u => { const w = threat(u); if (w.hit) out.push([w.q ? "？" : "−" + w.n, u.x, u.y, "warn", 1.0]); else if (w.san) out.push(["理智 −" + w.san, u.x, u.y, "warn san", 1.0]); });
    }
    $.labels.replaceChildren(...out.map(([t, x, y, cls, up]) => { const [px, py] = view.at(x, y, up), e = h("span", { class: "crate-label " + cls }, t); e.dataset.x = px - r.left + (/warn/.test(cls) ? (view.at(1, 0)[0] - view.at(0, 0)[0]) * 0.42 : 0); e.style.top = Math.max(26, py - r.top) + "px"; return e; }));
    for (const e of $.labels.children) { const w = e.offsetWidth / 2 + 4; e.style.left = Math.max(w, Math.min(r.width - w, +e.dataset.x)) + "px"; }
  }

  // 這隻現在站的地方有什麼危險：會被打幾格、會掉幾點理智、是不是暗處
  function threat(u) { if (s.mode !== "turn" || s.over || u.down) return {}; const d = bdDanger(s).filter(q => q.x === u.x && q.y === u.y), n = u.guard ? 0 : d.reduce((a, q) => a + (q.n || 0), 0), q = d.some(z => z.n == null), san = d.reduce((a, z) => a + (z.san || 0), 0); return { hit: n > 0 || (q && !u.guard), n, q, san, dark: u.color !== "dark" && !bdLit(s, u.x, u.y) }; }
  // ---------- 畫 ----------
  // 上面那條：逛的時候寫三種過法，開始以後寫牠的不安和下壹招
  function foeBar() {
    const turn = s.mode === "turn", foe = bdGet(s, focus), f = foe && !foe.gone && foe.side === "foe" ? foe : bdMain(s).find(x => !x.gone) || bdFoes(s)[0];
    if (!turn) $.foe.replaceChildren(h("div", { class: "crate-ways" }, s.settled ? h("p", null, X.ui.settled) : o.scene.ways.filter((w, i) => !w.hide || (bdThing(s, w.need) || {}).seen || s.ways[i].shut).map(w => { const i = o.scene.ways.indexOf(w); return h("span", { class: "crate-way k-" + w.kind + (s.ways[i].shut ? " shut" : "") }, crateIcon(w.kind === "find" ? "use" : w.kind), h("span", null, w.do)); })));
    else if (f) {
      const it = f.intent, p = preview && preview.foe === f.id ? preview.hp : null, next = f.quiet ? X.ui.quiet : !it ? X.hits.none : [it.cells ? X.hits[it.k] : "", it.spawn ? X.hits.spawn : ""].filter(Boolean).join("、"), hide = bdDanger(s).some(d => d.by === f.id && d.n == null);
      $.foe.replaceChildren(h("b", { class: "crate-foe-n" }, f.name || "牠"), h("div", { class: "crate-bar", role: "img", "aria-label": `${X.ui.hp} ${f.hp}／${f.hpMax}` }, h("i", { style: { width: 100 * f.hp / f.hpMax + "%" } }), p != null ? h("u", { style: { left: 100 * p / f.hpMax + "%", width: 100 * (f.hp - p) / f.hpMax + "%" } }) : null, h("span", null, `${X.ui.hp} ${f.hp}` + (p != null && p < f.hp ? ` → ${p}` : ""))),
        h("p", { class: "crate-next" + (it ? "" : " calm") + (it && it.cells && !it.n && !hide ? " san" : "") }, h("span", null, it && it.cells ? hitIcon(it.k) : null, next), it && it.cells ? h("em", null, hide ? "？" : [it.n ? `體力 −${it.n}` : "", it.san ? `理智 −${it.san}` : ""].filter(Boolean).join("　")) : null));
    }
  }
  const cur = () => { const u = bdGet(s, sel); return u && !u.gone ? u : null; }, nameOf = u => (u.kind === "you" ? X.you : u.kind === "pepe" ? crewCall(u.name, items[u.id].label) || u.mood : u.name || "牠");
  function draw() {
    if (dead) return; const u = cur(), turn = s.mode === "turn", me = s.players[0];
    const last = s.max - s.round + 1; $.round.textContent = turn ? (last <= 2 ? fill(X.ui.last, { n: last }) : fill(X.ui.round, { n: s.round, m: s.max })) : ""; $.round.classList.toggle("hot", turn && last <= 2); $.san.classList.toggle("low", me.san <= 10); $.san.replaceChildren(h("i", null, X.ui.san), h("b", null, String(me.san)));
    $.root.dataset.mode = s.over ? "over" : s.settled ? "settled" : s.mode; foeBar(); info();
    $.team.classList.toggle("few", waiting().length > 0 && waiting().length <= 2); // 剩兩隻以下才填滿金色：四張都亮等於沒有重點
    $.team.replaceChildren(...bdUs(s).map(x => { const state = !turn || x.down ? "" : !x.acted ? (x.moved ? "walked" : "todo") : !x.moved ? "go" : "fin", w = threat(x), sign = w.hit ? (w.q ? "？" : "−" + w.n) : w.san ? "理智" : w.dark ? X.ui.dim : ""; return h("button", { type: "button", class: "crate-mate" + (x.id === sel ? " on" : "") + (w.hit ? " hit" : "") + (x.down ? " down" : "") + (state ? " st-" + state : ""), "aria-pressed": String(x.id === sel), "aria-label": `${nameOf(x)}，體力 ${x.hp}／${x.hpMax}` + (x.down ? "，蹲著不動" : state ? "，" + X.ui[state] : "") + (w.hit ? "，站在會被打到的地方" : w.dark ? "，站在暗處" : ""), onClick: () => { if (busy) return; sel = x.id; preview = null; refresh(); } },
      h("span", { class: "crate-face" }, x.kind === "you" ? h("img", { src: "/cellar/lantern.webp", alt: "" }) : h("span", { html: art.svg(x.id) }), s.things.some(t => t.held === x.id) ? h("i", { class: "crate-hold", title: "手上有東西" }) : null, x.guard ? h("i", { class: "crate-guard" }) : null),
      sign ? h("em", { class: "crate-sign" + (w.hit ? "" : " san") }, sign) : null, h("span", { class: "crate-mate-n" }, nameOf(x)), h("span", { class: "crate-hp" }, ...Array.from({ length: x.hpMax }, (_, i) => h("i", { class: i < x.hp ? "" : "off" }))),
      h("span", { class: "crate-can" }, x.down ? "蹲著" : state ? (state === "fin" ? "✓ " : "") + X.ui[state] : "")); }));
    const os = u && !s.over ? bdOptions(s, ME, u.id, focus) : []; if (!u || u.kind !== "you" || s.over) { tray = false; aim = null; }
    $.acts.classList.toggle("tray", tray); $.acts.replaceChildren(...(tray ? trayBtns() : turn && u && !u.down && u.acted && !os.some(x => x.ok && x.k !== "see") && waiting().length ? nextBtns(u) : os.map((x, i) => actBtn(u, x, i))));
    const many = os.some(x => x.ok && x.many && x.k !== "see"); $.hint.classList.toggle("teach", (!!teach || !!aim) && !lastTip); $.hint.textContent = lastTip || (aim ? X.items[aim.item][2] : "") || teach || (s.over ? "" : !turn ? (s.settled ? "" : X.ui.walk) : !u || u.down ? X.ui.down : !u.moved ? X.ui.pick + (many ? "；" + X.ui.foe : "") : u.acted && u.bumped ? X.ui.done : many ? X.ui.foe : "");
    const wait = waiting(), idle = wait.length; $.undo.hidden = $.end.hidden = !turn; $.undo.disabled = !undo.length || busy; $.end.disabled = busy || !!s.over; $.end.className = "crate-end" + (idle ? "" : " ready"); const inHit = turn ? bdUs(s).filter(x => threat(x).hit).length : 0; $.end.replaceChildren(X.ui.end, h("small", { class: inHit ? "hot" : "" }, [!idle ? X.ui.all : idle <= 2 ? fill(X.ui.who, { t: wait.map(nameOf).join("、") }) : fill(X.ui.left, { n: idle }), inHit ? fill(X.ui.danger, { n: inHit }) : ""].filter(Boolean).join("・")));
    const t = bdTension(s); tense = s.mode === "turn" ? Math.max(tense, t) : 1; setCellarSnd(dead ? null : { floor: o.scene.floor || 1, mode: "board", stage: tense }, "room");
  }
  const noteOf = (u, x) => {
    const N = X.note, t = x.to ? bdGet(s, x.to) : null; if (x.info) return { say: TRAIT(u) }; if (!x.ok) return { say: x.why };
    if (x.k === "push" || x.k === "big") return { say: x.done ? N.done : fill(N.push, { n: x.dmg }), good: x.done }; if (x.k === "shove") return { say: x.done ? N.done : x.wet ? fill(N.wet, { n: x.dmg }) : x.dmg ? fill(N.bump, { n: x.dmg }) : N.slide, good: x.wet };
    if (x.k === "talk" || x.k === "look") return { say: fill(N.chance, { n: x.chance }) }; if (x.k === "use") return { say: x.chance < 100 ? fill(N.chance, { n: x.chance }) : N.use, good: true }; if (x.k === "cheer") return { say: t && t.down ? N.up : N.cheer }; if (x.k === "help") return { say: N.up };
    if (x.k === "rally") return { say: fill(N.rally, { n: u.hat.rallyN }) }; if (x.k === "give") return { say: t ? "給" + nameOf(t) : "" }; if (x.k === "item") return { say: fill(N.item, { n: x.n }) }; if (x.k === "see") { const th = bdThing(s, x.to); return { say: th ? th.name.slice(0, 7) : N.see }; } return { say: N[x.k] || "" };
  };
  // 這回合還沒做事的
  const waiting = () => (s.mode === "turn" && !s.over ? bdUs(s).filter(x => !x.down && !x.acted) : []);
  // 選到的這隻做完了：不要給六顆灰的，直接給還沒做事的那幾隻
  function nextBtns(u) { return [h("p", { class: "crate-nextp" }, fill(X.ui.spare, { t: nameOf(u) }) + (u.moved ? "" : "，" + X.ui.go))].concat(waiting().map(x => h("button", { type: "button", class: "crate-act crate-nextb", onClick: () => { if (busy) return; sel = x.id; preview = null; snd("click"); refresh(); } }, x.kind === "you" ? h("img", { src: "/cellar/lantern.webp", alt: "" }) : h("span", { html: art.svg(x.id) }), h("span", { class: "crate-act-t" }, h("b", null, fill(X.ui.next, { t: nameOf(x) })), h("small", null, X.ui.why))))); }
  // 帶的道具：壹樣壹顆大按鈕，寫會怎樣；不能用的寫原因
  function trayBtns() {
    return bdItems(s, ME).map(x => { const [name, what] = X.items[x.item]; return h("button", { type: "button", class: "crate-act crate-item" + (x.ok ? "" : " no") + (aim && aim.item === x.item ? " on" : ""), "aria-disabled": x.ok ? null : "true", onClick: () => pickItem(x) }, itemIcon(x.item), h("b", null, name), h("small", null, x.ok ? what : x.why)); })
      .concat(h("button", { type: "button", class: "crate-act crate-traybk", onClick: () => { tray = false; aim = null; snd("click"); refresh(); } }, X.ui.back));
  }
  function pickItem(x) {
    if (busy) return; if (!x.ok) { snd("error"); lastTip = `${X.items[x.item][0]}：${x.why}`; draw(); lastTip = ""; return; }
    if (!x.tos.length && !x.cells.length) { useItem(x.item, {}); return; } if (x.tos.length === 1 && !x.cells.length) { useItem(x.item, { to: x.tos[0] }); return; }
    aim = { item: x.item, tos: x.tos, cells: x.cells }; snd("click"); refresh();
  }
  const useItem = (item, a) => { tray = false; aim = null; act("you", Object.assign({ k: "item", item }, a)); };
  const TRAIT = u => ({ heavy: "生氣：推多 1", sway: "微醺：多走壹格", steady: "站得穩：少痛 1" })[u.gift] || "";
  function actBtn(u, x, i) {
    const n = noteOf(u, x), t = x.to && !x.thing ? bdGet(s, x.to) : null, name = x.k === "trait" ? "" : X.acts[x.k] || "", who = x.ok && x.many && t && t !== u ? nameOf(t).slice(0, 5) : "";
    if (x.info) return h("div", { class: "crate-act trait" }, h("small", null, n.say));
    const b = h("button", { type: "button", class: "crate-act k-" + x.k + (x.ok ? "" : " no") + (n.good ? " good" : ""), "aria-disabled": x.ok ? null : "true", "aria-label": `${name}${who ? "，對象 " + who : ""}，${x.ok ? "" : "不能用："}${n.say}`, onClick: () => { if (busy) return; if (!x.ok && x.k === "item") { tray = true; snd("flip"); draw(); return; } if (!x.ok) { snd("error"); lastTip = `${name}：${x.why}`; draw(); lastTip = ""; return; } if (x.k === "item") { tray = true; snd("flip"); draw(); return; } act(u.id, { k: x.k, to: x.to || undefined, way: x.way }); } }, x.k === "item" ? itemIcon(s.players[0].bag[0]) : crateIcon(x.k), h("span", { class: "crate-act-t" }, h("b", null, name, who ? h("em", null, who) : null), h("small", null, n.say)), h("kbd", null, String(i + 1)));
    // 先演結果：滑鼠指著、手機長按
    const show = () => { if (busy || !x.ok || !["push", "big", "shove", "calm"].includes(x.k)) return; const c = bdCopy(s), a = bdGet(s, x.to); bdAct(c, ME, u.id, { k: x.k, to: x.to }); const z = bdGet(c, x.to), dx = Math.sign(a.x - u.x), dy = Math.sign(a.y - u.y); preview = { foe: a.id, hp: z.gone ? 0 : z.hp, danger: s.mode === "turn" ? bdDanger(c) : null, arrow: x.k === "shove" ? { x: a.x + dx, y: a.y + dy, dir: dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3 } : null }; focus = a.id; view.sync({ sel, focus, preview }); foeBar(); }, hide = () => { if (!preview) return; preview = null; view.sync({ sel, focus, preview: null }); foeBar(); };
    b.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(); }); b.addEventListener("pointerleave", hide); let lp = 0; b.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") lp = setTimeout(show, 350); }); ["pointerup", "pointercancel"].forEach(k => b.addEventListener(k, () => { clearTimeout(lp); if (preview) { b.addEventListener("click", ev => { ev.stopImmediatePropagation(); }, { once: true, capture: true }); setTimeout(hide, 500); } })); b.addEventListener("contextmenu", e => e.preventDefault());
    return b;
  }
  const aimCells = () => (aim ? aim.cells.concat(aim.tos.map(id => { const u = bdGet(s, id); return [u.x, u.y]; })) : null);
  function refresh() { view.set(s); view.sync({ sel, focus, preview: null, aim: aimCells() }); draw(); labels(); }

  // ---------- 做事 ----------
  async function run(ev) { busy = true; labels(); draw(); view.hush(); await view.play(ev, s); // 先演完再擺成最後的樣子：先 sync 的話，還沒演就跳到結果了
    const t = ev.filter(e => e.t === "text").pop(); if (t && !s.over) say(o.scene.ways[t.way][t.k]); busy = false; if (dead) return; const u = cur(); if (!u || u.down) sel = (bdUs(s).find(x => !x.down) || {}).id || sel; else if (s.mode === "turn" && !s.over && u.acted && (u.moved || !threat(u).hit)) { const l = bdUs(s), i = l.indexOf(u), n = l.slice(i + 1).concat(l.slice(0, i)).find(x => !x.down && !x.acted); if (n) sel = n.id; }
    if (ev.ended) { const f = waiting()[0]; if (f) sel = f.id; } if (bdGet(s, focus) && bdGet(s, focus).gone) focus = null; refresh(); if (s.over) finish(); else if (ev.some(e => e.t === "mode" || e.t === "hit") || (s.mode === "turn" && ev.ended)) view.warn(); }
  async function act(id, a) {
    if (busy || s.over) return; say(""); teach = ""; const was = JSON.stringify(s), r = bdAct(s, ME, id, a); if (!r.ok) { snd("error"); lastTip = r.why; draw(); lastTip = ""; return; }
    if (a.k === "walk" && s.mode === "turn" && !r.ev.some(e => e.t !== "move")) undo.push(was); else undo = [];
    const see = r.ev.find(e => e.t === "see"), got = r.ev.find(e => e.t === "got"); if (see || got) { const t = bdThing(s, (see || got).thing), must = (o.scene.must || []).filter(m => m.on === t.id).map(m => m.text); snd("flip"); say([t.text].concat(must).filter(Boolean).join("　"), t.name); }
    if (a.k === "walk" && id === "you" && s.mode === "walk") { const more = bdFollow(s, ME); busy = true; draw(); labels(); view.hush(); const all = [view.play(r.ev, s)]; for (const m of more) { const q = bdAct(s, ME, m.id, { k: "walk", x: m.x, y: m.y }); if (q.ok) all.push(view.play(q.ev, s)); if (s.mode !== "walk") break; } await Promise.all(all); busy = false; if (dead) return; refresh(); if (s.over) finish(); tips(); return; }
    await run(r.ev); tips();
  }
  function back() { if (busy || !undo.length) return; s = JSON.parse(undo.pop()); snd("flip"); refresh(); }
  async function endTurn() {
    if (busy || s.over || s.mode !== "turn") return; const idle = bdUs(s).filter(x => !x.down && !x.acted).length;
    if (idle && Date.now() - sure > 2600) { sure = Date.now(); const f = waiting()[0]; if (f && !waiting().some(x => x.id === sel)) { sel = f.id; refresh(); } $.end.classList.add("sure"); $.end.replaceChildren(X.ui.sure); setTimeout(() => { if (!dead && !busy && Date.now() - sure >= 2500) draw(); }, 2600); return; }
    sure = 0; undo = []; say(""); teach = ""; const r = bdEnd(s, ME); if (r.ok) await run(Object.assign(r.ev, { ended: true })); tips();
  }
  // 逛的時候點遠處的東西：自己走到旁邊再看（要撿的走上去）
  async function goSee(t) { const u = cur() && !cur().down ? cur() : bdGet(s, "you"); if (t.take) { await act(u.id, { k: "walk", x: t.x, y: t.y }); return; } if (bdDist(u, t) > 1) { const p = bdReach(s, u).filter(q => bdDist(q, t) <= 1).sort((a, b) => bdDist(a, u) - bdDist(b, u))[0]; if (!p) { lastTip = X.tile.far; draw(); lastTip = ""; return; } await act(u.id, { k: "walk", x: p.x, y: p.y }); if (s.mode !== "walk" || s.over || dead) return; } await act(u.id, { k: "see", to: t.id }); }
  const tileTip = c => { const d = bdDanger(s).find(q => q.x === c.x && q.y === c.y); return d ? (d.n || d.n == null ? X.tile.hit : X.tile.stare) : bdTile(s, c.x, c.y) === "~" ? fill(X.tile.water, { n: NUM.cellarBoard.wet }) : bdHigh(s, c.x, c.y) ? X.tile.high : !bdLit(s, c.x, c.y) ? X.tile.dark : X.tile.far; };
  function tap(e) {
    if (busy || s.over) return; const p = view.pick(e.clientX, e.clientY); if (!p) return; const u = cur();
    if (aim) { const c = p.cell, to = aim.tos.find(id => { const v = bdGet(s, id); return v.x === c.x && v.y === c.y; }); if (to) useItem(aim.item, { to }); else if (aim.cells.some(q => q[0] === c.x && q[1] === c.y)) useItem(aim.item, { x: c.x, y: c.y }); else { aim = null; snd("click"); refresh(); } return; }
    if (p.unit && p.unit.side === "us") { sel = p.unit.id; snd("click"); refresh(); return; }
    if (p.unit && !(p.thing && p.unit.quiet)) { focus = p.unit.id; snd("click"); refresh(); if (s.mode === "walk") { lastTip = p.unit.quiet ? X.ui.quiet : `${nameOf(p.unit)}：${X.ui.calm}`; draw(); lastTip = ""; } return; }
    if (p.thing && s.mode === "walk") { goSee(p.thing); return; } if (p.thing && u && bdDist(u, p.thing) <= 1 && !p.thing.take) { act(u.id, { k: "see", to: p.thing.id }); return; }
    if (p.can && u) { act(u.id, { k: "walk", x: p.cell.x, y: p.cell.y }); return; } lastTip = tileTip(p.cell); draw(); lastTip = "";
  }
  // 第壹次遇到的記號，在旁邊教壹次
  function tips() { if (s.over || dead || s.mode !== "turn") return; const D = bdDanger(s), all = [["hit", D.some(d => d.n || d.n == null)], ["stare", D.some(d => d.san)], ["dark", bdUs(s).some(u => !bdLit(s, u.x, u.y))], ["high", s.high.some(r => /[12]/.test(r))], ["water", s.map.some(r => r.includes("~"))]], t = all.find(([k, on]) => on && !seenTips.has(k)); if (!t) return; seenTips.add(t[0]); try { localStorage.setItem("pm4_crate_tips", JSON.stringify([...seenTips])); } catch (e) { /* 只留在這次 */ } teach = X.tip[t[0]]; draw(); }
  function key(e) {
    if (dead || busy || !$.card.hidden || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) return; const n = +e.key;
    if (e.key === "Tab" && !e.shiftKey && !e.target.closest(".crate-top")) { e.preventDefault(); const l = bdUs(s).filter(x => !x.down), k = l.findIndex(x => x.id === sel); sel = l[(k + 1) % l.length].id; refresh(); } else if (n >= 1 && n <= 6) { const b = $.acts.children[n - 1]; if (b && b.click) b.click(); } else if (e.key === "z" || e.key === "Z") back(); else if (e.key === "Enter" && e.target.tagName !== "BUTTON") endTurn(); else if (e.key === "Escape") { focus = null; tray = false; aim = null; say(""); refresh(); }
  }
  let gone = 0; // 打到壹半按「上去」：再按壹次才真的走（測試 12-22：誤觸就整場沒了）
  const leave = () => { if (busy) { lastTip = X.ui.wait; draw(); lastTip = ""; return; } if (s.mode === "turn" && !s.over && Date.now() - gone > 3000) { gone = Date.now(); snd("error"); lastTip = X.ui.sureUp; $.back.classList.add("sure"); draw(); lastTip = ""; setTimeout(() => { if (!dead) { $.back.classList.remove("sure"); if (!busy) draw(); } }, 3000); return; } if (!s.over) bdLeave(s, ME); finish(true); };

  // ---------- 結果 ----------
  function finish(left) {
    const w = s.way != null ? o.scene.ways[s.way] : null, win = s.over === "win", hurt = bdUs(s).filter(u => u.kind === "pepe" && u.down).map(nameOf); if (left && s.over === "left" && !s.settled) { close(); o.onEnd({ over: "left", used: s.players[0].used }, "crate"); return; }
    const title = win ? "牠安靜了" : s.over === "zero" ? "燈滅了" : s.over === "left" ? "你先上去了" : s.over === "away" ? "牠退到燈照不到的地方" : "你們先回到樓梯口", text = win || s.settled ? (w && w.ok) || o.scene.end : (w && (w.follow || w.no)) || "明天再來看看。";
    if (win) snd("fanfare"); setCellarSnd({ floor: o.scene.floor || 1, mode: "rest" }, "room");
    const btn = (t, cls, fn) => h("button", { type: "button", class: "crate-go " + cls, onClick: () => { close(); fn(); } }, t);
    $.card.replaceChildren(h("div", { class: "crate-card", role: "dialog", "aria-modal": "true", "aria-label": title }, h("h2", null, title), h("p", null, text), win && o.scene.end && text !== o.scene.end ? h("p", null, o.scene.end) : null, hurt.length ? h("p", { class: "crate-card-s" }, hurt.join("、") + "蹲著不動，要休息壹下。") : null, s.players[0].rested ? h("p", { class: "crate-card-s" }, fill(X.ui.rested, { n: s.players[0].rested })) : null, o.trial ? h("p", { class: "crate-card-s" }, "這是試玩，不會動到你的存檔。") : null,
      btn("回到木箱", "", () => o.onEnd({ over: s.over, how: s.how, way: s.way, marks: s.marks, san: s.players[0].san, used: s.players[0].used }, "crate")), btn("再來壹次", "plain", () => o.onEnd({ over: s.over, used: s.players[0].used }, "again")))); $.card.hidden = false; const b = $.card.querySelector("button"); if (b) b.focus();
  }
  function close() { if (dead) return; dead = true; ro.disconnect(); st.stopJobs(); st.onLost = null; clearTimeout(bannerT); document.removeEventListener("keydown", key); st.canvas.removeEventListener("click", tap); view.free(); st.canvas.remove(); }

  st.canvas.addEventListener("click", tap); document.addEventListener("keydown", key); st.onLost = () => { if (!dead) { close(); o.onEnd({ over: "lost" }, "lost"); } };
  view.sync({ sel, focus }); fit(); draw(); await view.arrive(); busy = false; if (dead) return { close }; refresh(); say(o.scene.open);
  if (import.meta.env.DEV) window.__board = { get s() { return s; }, set s(v) { s = v; refresh(); }, view, st, act, endTurn, tap: (x, y, dy = 0) => { const [cx, cy] = view.at(x, y, dy); st.canvas.dispatchEvent(new MouseEvent("click", { clientX: cx, clientY: cy, bubbles: true })); }, get busy() { return busy; }, refresh };
  return { close };
}
