// ================================================================
//  地下重造（決定 0207）：不能用 WebGL 的手機用的平面版。規則、按鈕、字都壹樣，只是地圖換成壹格壹格的網頁元件。
//    flatStage()      跟 gl_kit.js 的 stage() 同樣的用法（canvas 其實是壹個 div）
//    makeFlatView()   跟 board_view.js 的 makeBoardView() 同樣的用法
//    makeFlatCrate()  跟 crate_view.js 的 makeCrateView() 同樣的用法
//  網址加 &flat 可以在電腦上看。
// ================================================================
import { bdCover, bdDanger, bdHigh, bdLit, bdReach, bdTile, bdTouch } from "../../../../shared/cellar/board.js";
import { SCENE_ART } from "../../../../shared/cellar/scene.js";
import { h } from "../../core/ui_dom.js";
import { npcBust } from "../../panels/npc_bust.js";
import { bdGuestOf } from "./board_guest.js";

const HOLD = ms => new Promise(r => setTimeout(r, ms));
export function flatStage() {
  const st = { canvas: h("div", { class: "crate-canvas crate-flat", "aria-hidden": "true" }), frames: 0, calls: 0, flat: true, onLost: null, view: null, kick() {}, stopJobs() {}, busy: () => false, size() {}, run: async (sec, fn) => { await HOLD(sec * 1000); fn(1, 1); }, ren: { info: { memory: { geometries: 0, textures: 0 } } } };
  return st;
}
export function makeFlatView({ st, s: first, art, on = {}, floor = 1, me = null, tint = null }) {
  let s = first, ui = { sel: null, focus: null, reach: true, preview: null }; const H = s.map.length, W = s.map[0].length, grid = h("div", { class: `crate-grid f${floor}`, style: { "--w": W, "--h": H } }), cells = [], faces = new Map(); st.canvas.replaceChildren(grid);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = h("div", { class: "crate-cell" }); cells.push(c); grid.append(c); }
  const cell = (x, y) => cells[y * W + x], pieces = new Map(), frame = u => (faces.has(u.id) ? faces.get(u.id) : u.quiet ? 2 : u.intent && u.intent.cells ? 1 : 0);
  function pieceOf(u) { return u.kind === "pepe" ? h("span", { class: "crate-fp", html: art.svg(u.id) }) : bdGuestOf(u) ? npcBust(bdGuestOf(u), "", "crate-fp crate-ring") : u.kind === "you" ? h("img", { class: "crate-fp", src: "/cellar/lantern.webp", alt: "" }) : h("span", { class: "crate-fp foe" + (u.big ? " big" : ""), style: { backgroundImage: `url(${art.foeUrl(u.foe)})`, backgroundPosition: frame(u) * 50 + "% 100%" } }); }
  function sync(next) {
    if (next) ui = Object.assign(ui, next); const u = s.units.find(v => v.id === ui.sel && !v.gone), go = new Map(u && s.mode === "turn" && !u.moved && !u.down && ui.reach ? bdReach(s, u).map(p => [p.x + "," + p.y, 1]) : []), hit = new Map(); if (s.mode === "turn" && !s.over) (ui.preview && ui.preview.danger ? ui.preview.danger : bdDanger(s)).forEach(d => { const k = d.x + "," + d.y, o = hit.get(k) || { n: 0, san: 0 }; o.n += d.n || 0; o.san += d.san || 0; o.q = o.q || d.n == null; hit.set(k, o); });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = x + "," + y, t = bdTile(s, x, y), hi = bdHigh(s, x, y), v = s.units.find(z => !z.gone && z.x === x && z.y === y), th = s.things.find(z => !z.held && !z.gone && !z.low && z.x === x && z.y === y), d = hit.get(k), c = cell(x, y), lit = bdLit(s, x, y);
      c.className = "crate-cell" + (t === "#" ? " wall" : t === "~" ? " water" : t === "=" ? " wax" : t === "%" ? " cloth" : bdCover(s, x, y) ? " front" : "") + (hi ? " h" + hi : "") + (lit ? "" : " dark") + (d ? (d.n || d.q ? " hit" : " stare") : "") + (v && v.id === ui.sel ? " sel" : "") + (v && v.id === ui.focus ? " focus" : "") + ((ui.aim || []).some(q => q[0] === x && q[1] === y) ? " aim" : "");
      c.replaceChildren(...[hi ? h("i", { class: "crate-up" }, "▲".repeat(hi)) : "", s.lamps.filter(l => l[0] === x && l[1] === y).map(l => h("img", { class: "crate-ft lamp", src: l[2] === "night" ? "/cellar_board/prop-nightlight.webp" : "/cellar/lantern.webp", alt: "" })), s.shade && s.shade.x === x && s.shade.y === y ? h("i", { class: "crate-shade" }) : "", th ? h("img", { class: "crate-ft", src: "/" + SCENE_ART[th.art || "note"], alt: "" }) : "", v ? h("span", { class: "crate-fu" + (v.down ? " down" : "") + (v.side === "us" && s.mode === "turn" && ((ui.state || {})[v.id] ? /none|fin/.test(ui.state[v.id]) : v.acted) ? " spent" : "") + (me && v.side === "us" && v.owner !== me ? " other" : ""), style: me && v.side === "us" ? { "--who": tint(v.owner) } : null }, pieceOf(v)) : "", go.has(k) ? h("i", { class: "crate-dot" + (u && !u.acted && bdTouch(s, u, x, y) ? " touch" : lit ? "" : " hollow") }) : "", d ? h("b", { class: "crate-n" }, d.q ? "？" : "−" + (d.n || d.san)) : ""].flat());
    }
    pieces.clear(); s.units.filter(v => !v.gone).forEach(v => pieces.set(v.id, { x: v.x, y: v.y, userData: { pic: { material: {} } } }));
  }
  const at = (x, y, up = 0) => { const r = cell(x, y).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * (0.5 - up * 0.6)]; }, where = id => { const u = s.units.find(v => v.id === id); return u ? at(u.x, u.y, 0.8) : [0, 0]; }, pop = (id, t, c) => on.pop && on.pop(t, where(id), c);
  const SAY = { calm: ["安靜了", "gold"], known: ["看懂了", "gold"], hush: ["慢下來了", "good"], heard: ["牠在聽", "gold"], deaf: ["沒聽進去", "us"], block: ["擋住了", "good"], drape: ["蓋住了", "good"], frame: ["框住了", "good"], squat: ["撐住了", "good"], down: ["蹲著不動了", "us"], got: ["拿到了", "gold"], drop: ["掉在地上", "us"], up: ["站起來了", "good"], item: ["用掉了", "gold"], spawn: ["又多了壹個", "foe"], mark: ["被記了壹筆", "san"], lure: ["看著影子", "good"] };
  async function play(ev, next, gap) {
    s = next; for (const e of ev.slice(0, gap ? 200 : 60)) { if (gap) await gap(e); if (on.snd) on.snd({ hurt: "hit", push: "push", shove: "shove", wet: "wet", fall: "fall", calm: "calm", known: "see", hit: "swing", got: "got", san: "san", down: "down", up: "up" }[e.t] || "");
      if (e.t === "roll" && on.roll) await on.roll(e); else if (e.t === "mode" && e.mode === "turn") { if (on.banner) on.banner(e.byUs ? "先動手，牠還沒反應過來" : "牠發現你們了", "turn"); await HOLD(500); } else if (e.t === "hurt") { pop(e.id, "−" + e.n, (s.units.find(u => u.id === e.id) || {}).side === "us" ? "us" : "foe"); await HOLD(220); } else if (e.t === "san") { if (on.san) on.san(e); pop("you", "理智 −" + e.n, "san"); await HOLD(260); } else if (SAY[e.t] && !e.off) { pop(e.to || e.id, ...SAY[e.t]); await HOLD(200); } }
    faces.clear(); sync();
  }
  const view = { flat: true, pieces, at, play, sync, light() {}, hush() {}, async warn() { grid.classList.remove("warn"); void grid.offsetWidth; grid.classList.add("warn"); }, set(v) { s = v; }, fit() {}, async arrive() { sync(); }, setFrame() {}, dice: async () => { if (on.snd) on.snd("dice"); await HOLD(350); return async () => {}; },
    pick(px, py) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = cell(x, y).getBoundingClientRect(); if (px >= r.left && px < r.right && py >= r.top && py < r.bottom) { if (bdTile(s, x, y) === "#") return null; const u = s.units.find(v => v.id === ui.sel); return { cell: { x, y }, unit: s.units.find(v => !v.gone && v.x === x && v.y === y) || null, thing: s.things.find(t => !t.held && !t.gone && !t.low && t.x === x && t.y === y) || null, can: !!u && !u.down && (s.mode === "walk" || !u.moved) && bdReach(s, u).some(p => p.x === x && p.y === y) }; } } return null; },
    free() { st.canvas.replaceChildren(); art.free(); st.view = null; } };
  Object.defineProperty(view, "s", { get: () => s }); view.setFace = (id, k) => { faces.set(id, k); }; st.view = view; sync(); return view;
}
export function makeFlatCrate({ st, floors, part, sel: first = 0, wide: big = true }) {
  let sel = first; const rows = floors.map(f => h("div", { class: `crate-row-flat f${f.n} ${f.st}` }, f.foes.slice(0, 3).map(k => h("span", { class: "crate-fp foe", style: { backgroundImage: `url(/cellar_fight/foe-${k}.webp)`, backgroundPosition: (f.st === "done" ? 100 : 0) + "% 100%" } })))); st.canvas.replaceChildren(h("div", { class: "crate-rows", style: { gridTemplateRows: part.map(x => x + "fr").join(" ") } }, rows));
  const view = { get sel() { return sel; }, fit(w, h, wide, i) { st.canvas.style.padding = i ? `${i.t}px ${i.r}px ${i.b}px ${i.l}px` : ""; }, async select(i) { sel = i; }, async enter() {}, async back() {}, box(i) { const a = rows[i].getBoundingClientRect(), b = st.canvas.getBoundingClientRect(); return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height }; }, npc() { const b = view.box(0); const t = Math.min(120, Math.max(44, b.height * 0.7)); return { left: b.left + (big ? 34 : 98), top: b.top + b.height - t, width: Math.max(44, t * 0.63), height: t }; }, free() { st.canvas.replaceChildren(); } }; st.view = view; return view;
}
