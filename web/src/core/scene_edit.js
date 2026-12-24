// ================================================================
//  開發用：畫地下地圖的頁（#sceneedit、#sceneedit:b1-shelf）。左邊點格子，右邊就是遊戲裡的立體畫面，按「存檔」寫回 content/cellar/maps/。
//    只在 npm run dev 載入（debug_boot.js 用 import() 載入），不會進正式打包；讀檔、存檔在開發伺服器（tools/content/scene/map_edit.cjs）
//    檢查跟 npm test 同壹份（tools/content/scene/map_check.mjs）：有問題就不能存。說明在 content/cellar/README.md
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { bdNew } from "../../../shared/cellar/board.js";
import { BD_FOES } from "../../../shared/cellar/board_foes.js";
import { BD_TEXT } from "../../../shared/cellar/board_text.js";
import { mapErrors, sceneErrors, tapCheck } from "../../../tools/content/scene/map_check.mjs";
import { makeArt } from "../rooms/cellar/board_art.js";
import { makeSpin } from "../rooms/cellar/board_spin.js";
import { makeBoardView } from "../rooms/cellar/board_view.js";
import { stage } from "../rooms/cellar/gl_kit.js";
import { h } from "./ui_dom.js";

const API = "/__sceneedit", KEEP = "pm_sceneedit", { w: W, h: H } = NUM.cellarBoard, copy = x => JSON.parse(JSON.stringify(x));
const TILES = [[".", "地板"], ["~", "水"], ["#", "柱子、牆"], ["=", "打蠟"], ["%", "白布"]], SPOTS = [["starts", "樓梯口", "梯"], ["foes", "怪物", "怪"], ["puts", "東西", "物"], ["entry", "樓梯口旁邊", "旁"], ["goal", "終點", "終"]];
const TIP = { tile: "點或拖過去，換成這種格子", high: "點或拖過去，換成這個高度。壹次只能爬壹階", lamps: "點壹下放燈，再點壹下拿掉", decor: "只能放在柱子上或最裡面那排。再點壹下拿掉", starts: "每天輪流用的樓梯口，第壹個是平常的。再點壹下拿掉", foes: "怪物站的格子，第壹個給大隻的。再點壹下拿掉", puts: "放東西的格子，前面的放比較難拿的。再點壹下拿掉", entry: "帽架、公報放這裡，至少三格。再點壹下拿掉", goal: "沒有怪物的時候，走到這裡算看完。只有壹格" };
const CSS = `.sedit { position: fixed; inset: 0; z-index: 9990; display: grid; grid-template-columns: 470px minmax(0, 1fr); background: #171215; color: #f3e6cf; font-size: 15px; line-height: 1.4; }
.sedit-side { grid-column: 1; grid-row: 1; overflow: auto; padding: 12px; display: grid; gap: 10px; align-content: start; } .sedit-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.sedit button, .sedit select, .sedit input { font: inherit; color: inherit; background: #33262b; border: 1px solid #7a6048; border-radius: 6px; padding: 5px 10px; min-height: 34px; cursor: pointer; } .sedit input { cursor: text; flex: 1; min-width: 0; } .sedit label { display: flex; gap: 6px; align-items: center; } .sedit input[type=checkbox] { flex: none; min-height: 0; }
.sedit button:hover { border-color: #ffd257; } .sedit button.on { background: #ffd257; color: #241208; border-color: #fff; font-weight: 700; } .sedit button:disabled { opacity: .45; cursor: not-allowed; } .sedit-save { background: #2f6b3c !important; font-weight: 700; }
.sedit-grid { display: grid; grid-template-columns: repeat(${W}, 1fr); gap: 3px; user-select: none; touch-action: none; } .sedit .sedit-cell { position: relative; min-height: 0; height: 58px; padding: 2px; border-radius: 3px; border: 2px solid #0006; color: #fff; font-size: 12px; line-height: 1.15; overflow: hidden; text-align: left; text-shadow: 0 1px 2px #000, 0 0 2px #000; }
.sedit-cell.t0 { background: #8a6a48; } .sedit-cell.t1 { background: #2f6f9a; } .sedit-cell.t2 { background: #45403f; } .sedit-cell.t3 { background: #b58a2c; } .sedit-cell.t4 { background: #a9a5a0; } .sedit-cell.h1 { box-shadow: inset 0 0 0 3px #ffe6b0aa; } .sedit-cell.h2 { box-shadow: inset 0 0 0 6px #ffe6b0dd; } .sedit .sedit-cell.bad { border-color: #ff4a35; }
.sedit-cell b { position: absolute; right: 4px; bottom: 2px; font-size: 15px; } .sedit-bad { margin: 0; padding: 8px 10px 8px 28px; background: #4a1d1a; border-radius: 6px; } .sedit-ok { margin: 0; padding: 8px 10px; background: #1f4028; border-radius: 6px; } .sedit-note { margin: 0; color: #cdbb9f; } .sedit .crate-stage { height: 100%; grid-column: 2; grid-row: 1; }`;

export async function openSceneEdit(want) {
  const got = await fetch(API).then(r => r.json()), root = h("div", { class: "sedit" }), side = h("div", { class: "sedit-side" }), box = h("div", { class: "crate-stage" }), st = stage(); box.append(st.canvas); root.append(h("style", null, CSS), side, box); document.body.append(root);
  let files = got.maps, scenes = got.scenes, map, from, add = false, past = [], tool = ["tile", "#"], pic = "chair", show = true, bad = [], said = "", busy = false;
  const fileOf = id => files.find(m => m.id === id), dirty = () => add || JSON.stringify(map) !== JSON.stringify(from);

  // ---------- 開哪壹張。改到壹半的留在這個分頁，重新整理也還在 ----------
  const keep = () => { try { if (dirty()) sessionStorage.setItem(KEEP, JSON.stringify({ map, from, add })); else sessionStorage.removeItem(KEEP); } catch (e) { /* 只留在這次 */ } };
  function open(id) { from = copy(fileOf(id) || files[0]); map = copy(from); add = false; past = []; said = ""; keep(); after(); }
  const leave = () => !dirty() || confirm("改的還沒存，不要了嗎？");
  // 改壹下：先記住原本的，才能退回去
  function change(f) { const old = JSON.stringify(map); f(); if (JSON.stringify(map) === old) return; past.push(old); if (past.length > 200) past.shift(); said = ""; after(); }
  function undo() { if (!past.length) return; map = JSON.parse(past.pop()); after(); }
  function after() { const at = "#sceneedit:" + map.id; if (location.hash !== at) history.replaceState(null, "", at); keep(); check(); paint(); draw(); }
  function check() { bad = mapErrors(map); if (!bad.length) bad = tapCheck(map).bad.concat(sceneErrors(map, scenes)); }

  // ---------- 點格子 ----------
  const has = (l, x, y) => l.findIndex(p => p[0] === x && p[1] === y), swap = (rows, x, y, c) => rows.map((r, i) => (i === y ? r.slice(0, x) + c + r.slice(x + 1) : r));
  function put(x, y) {
    const [k, v] = tool; change(() => {
      if (k === "tile") map.map = swap(map.map, x, y, v); else if (k === "high") map.high = swap(map.high, x, y, v); else if (k === "goal") map.goal = [x, y];
      else if (k === "decor") { const l = map.decor = map.decor || [], i = l.findIndex(d => d[1] === x && d[2] === y), was = i < 0 ? null : l.splice(i, 1)[0]; if (!was || was[0] !== pic) l.push([pic, x, y]); }
      else { const i = has(map[k], x, y); if (i < 0) map[k].push([x, y]); else map[k].splice(i, 1); if (k === "starts" && map.starts.length) map.start = map.starts[0].slice(); }
    });
  }
  const brush = () => tool[0] === "tile" || tool[0] === "high", cellOf = e => { const c = document.elementFromPoint(e.clientX, e.clientY), d = c && c.closest(".sedit-cell"); return d ? d.dataset.at.split(",").map(Number) : null; };
  let last = null; const grid = h("div", { class: "sedit-grid" });
  grid.addEventListener("pointerdown", e => { const c = e.button === 0 && cellOf(e); if (!c) return; last = c.join(); put(...c); }); // 畫的時候不重做格子以外的東西，拖過去才跟得上
  grid.addEventListener("pointermove", e => { if (!(e.buttons & 1) || !brush() || last === null) return; const c = cellOf(e); if (!c || c.join() === last) return; const [a, b] = last.split(",").map(Number), n = Math.max(Math.abs(c[0] - a), Math.abs(c[1] - b)); last = c.join(); for (let i = 1; i <= n; i++) put(Math.round(a + (c[0] - a) * i / n), Math.round(b + (c[1] - b) * i / n)); }); // 拖得快，中間跳過的格子也補上
  const drop = () => { last = null; }; window.addEventListener("pointerup", drop);
  grid.addEventListener("keydown", e => { if (e.key !== "Enter" && e.key !== " ") return; const d = e.target.closest(".sedit-cell"); if (d) { e.preventDefault(); put(...d.dataset.at.split(",").map(Number)); } });
  window.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "z" && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); undo(); } });

  // ---------- 左邊 ----------
  const names = BD_TEXT.what.decor, btn = (label, onClick, on = false, more = {}) => h("button", Object.assign({ type: "button", class: on ? "on" : "", onClick }, more), label), pick = (k, v, label) => btn(label, () => { tool = [k, v]; paint(); }, tool[0] === k && (v == null || tool[1] === v));
  const field = (k, label) => { const i = h("input", { value: map[k] || "", "aria-label": label }); i.addEventListener("change", () => change(() => { map[k] = i.value.trim(); })); return h("label", null, label, i); };
  const cell = (x, y) => {
    const t = map.map[y][x], hi = map.high[y][x], d = (map.decor || []).filter(q => q[1] === x && q[2] === y).map(q => names[q[0]] || q[0]), on = SPOTS.flatMap(([k, , s]) => (k === "goal" ? (map.goal[0] === x && map.goal[1] === y ? [s] : []) : map[k].flatMap((p, i) => (p[0] === x && p[1] === y ? [s + (i + 1)] : [])))), red = bad.some(b => b.at && b.at[0] === x && b.at[1] === y);
    return h("button", { type: "button", class: `sedit-cell t${TILES.findIndex(q => q[0] === t)} h${hi}${red ? " bad" : ""}`, "data-at": `${x},${y}`, title: `${x},${y} ${TILES.find(q => q[0] === t)[1]}` }, [has(map.lamps, x, y) >= 0 ? "燈" : "", ...d, ...on].filter(Boolean).join(" "), h("b", null, +hi ? "▲".repeat(+hi) : ""));
  };
  function paint() {
    const cells = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells.push(cell(x, y)); grid.replaceChildren(...cells);
    const list = h("select", { "aria-label": "哪壹張地圖" }, files.map(m => h("option", { value: m.id }, `B${m.floor} ${m.name}（${m.id}）`)), add ? h("option", { value: map.id }, `新的：${map.id}`) : null); list.value = map.id; list.addEventListener("change", () => { if (leave()) open(list.value); else list.value = map.id; });
    const pics = h("select", { "aria-label": "哪壹種擺設" }, Object.entries(names).map(([k, n]) => h("option", { value: k }, `${n}（${k}）`))); pics.value = pic; pics.addEventListener("change", () => { pic = pics.value; tool = ["decor", null]; paint(); });
    const see = h("input", { type: "checkbox" }); see.checked = show; see.addEventListener("change", () => { show = see.checked; draw(); }); const use = scenes.filter(s => s.base === map.id && !s.map);
    side.replaceChildren(
      h("div", { class: "sedit-row" }, list, btn("存成新的壹張", fork), btn("退壹步", undo, false, { disabled: !past.length }), btn("重新讀檔", reload)),
      h("div", { class: "sedit-row" }, btn("存檔", save, false, { class: "sedit-save", disabled: busy || !!bad.length || !dirty() }), h("span", { role: "status" }, said || (bad.length ? `有 ${bad.length} 個地方不行，還不能存（寫在格子下面）` : dirty() ? "還沒存" : "跟檔案壹樣"))),
      field("name", "地名"), field("say", "那句話"), field("what", "長什麼樣"),
      h("div", { class: "sedit-row" }, "格子", TILES.map(([k, n]) => pick("tile", k, n))), h("div", { class: "sedit-row" }, "高低", ["0", "1", "2"].map(n => pick("high", n, n === "0" ? "平地" : n + " 階")), "　", pick("lamps", null, "燈")),
      h("div", { class: "sedit-row" }, pick("decor", null, "擺設"), pics), h("div", { class: "sedit-row" }, "位置", SPOTS.map(([k, n]) => pick(k, null, n))), h("p", { class: "sedit-note" }, TIP[tool[0]]), grid,
      bad.length ? h("ul", { class: "sedit-bad" }, bad.slice(0, 12).map(b => h("li", null, b.t)), bad.length > 12 ? h("li", null, `還有 ${bad.length - 12} 個`) : null) : h("p", { class: "sedit-ok" }, "檢查都過：走得到，也點得到"),
      h("label", null, see, "右邊擺上怪物和東西（看位置用）"), h("p", { class: "sedit-note" }, use.length ? `寫在這張圖上的場景：${use.map(s => `〈${s.title}〉`).join("")}` : "還沒有場景寫在這張圖上", "。右邊按住滑鼠右鍵可以轉"));
  }
  function fork() { const id = prompt("新的名字，像 b1-attic（b、第幾層、短線、英文小寫）。那層多壹張，輪的順序會跟著變，這週開的那間可能換掉", `b${map.floor}-`); if (!id) return; if (!/^b[1-5]-[a-z]+$/.test(id) || fileOf(id)) { alert(fileOf(id) ? "這個名字有了" : "名字要像 b1-attic"); return; } map = Object.assign(copy(map), { id, floor: +id[1] }); add = true; from = null; past = []; said = ""; after(); }
  async function reload() { if (!leave()) return; const r = await fetch(API).then(x => x.json()); files = r.maps; scenes = r.scenes; open(map.id); }
  async function save() {
    busy = true; paint(); const sent = copy(map); try { sessionStorage.setItem(KEEP, JSON.stringify({ saved: sent.id })); } catch (e) { /* 存好會重新整理，只是少壹句「存好了」 */ } // 打包好的檔換了，網頁會自己重新整理
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ map: sent, from, add }) }).then(x => x.json(), e => ({ ok: false, bad: [{ t: "連不到開發伺服器：" + e.message }] })); busy = false;
    if (r.ok) { from = sent; add = false; files = files.filter(m => m.id !== sent.id).concat(copy(sent)).sort((a, b) => (a.id < b.id ? -1 : 1)); said = "存好了：" + r.file; } else { said = "沒有存"; bad = r.bad; keep(); }
    paint();
  }

  // ---------- 右邊：遊戲裡的立體畫面，改壹下就重蓋 ----------
  let view = null, drawing = false, again = false, angle = 0;
  const foes = f => { const l = Object.keys(BD_FOES).filter(k => k[1] === String(f)); return l.filter(k => BD_FOES[k].big).slice(0, 1).concat(l.filter(k => !BD_FOES[k].big)); };
  function scene() {
    const l = foes(map.floor), at = (p, i, more) => Object.assign({ id: more.art + i, x: p[0], y: p[1], text: "" }, more);
    return bdNew({ id: map.id, floor: map.floor, map: map.map, high: map.high, lamps: map.lamps, decor: map.decor || [], cut: map.cut, start: map.start, players: [{ id: "me", san: 99, skills: {} }], crew: [], seed: 1,
      foes: show ? map.foes.map((p, i) => ({ id: "f" + i, foe: l[i % l.length], x: p[0], y: p[1] })) : [], things: show ? map.puts.map((p, i) => at(p, i, { art: "note", name: "東西" })).concat(at(map.goal, 0, { art: "medal", name: "終點" })) : [] });
  }
  const fit = () => { if (view && box.clientWidth && box.clientHeight) view.fit(box.clientWidth, box.clientHeight); };
  async function draw() {
    if (drawing) { again = true; return; } drawing = true;
    do { again = false; try { const s = scene(), art = await makeArt(s); if (view) { angle = view.angle; view.free(); view = null; } view = await makeBoardView({ st, s, art, floor: map.floor }); view.sync({ lead: "you", sel: null }); view.hush(); if (angle) view.turn(angle); fit(); spin.paint(); } catch (e) { console.error(e); said = "立體畫面畫不出來：" + e.message; paint(); } } while (again);
    drawing = false;
  }
  const spin = makeSpin({ stage: box, seen: new Set(), view: { turn: (a, sec) => { if (view) view.turn(a, sec).then(() => spin.paint()); }, get angle() { return view ? view.angle : 0; }, cellW: () => (view ? view.cellW() : 60) } });
  new ResizeObserver(fit).observe(box);

  let old = null; try { old = JSON.parse(sessionStorage.getItem(KEEP) || "null"); } catch (e) { /* 沒有就從頭 */ }
  if (old && old.map && (!want || want === old.map.id)) { ({ map, from, add } = old); said = "接著上次改到壹半的"; after(); } else { open(want); if (old && old.saved === map.id) { said = `存好了：content/cellar/maps/${map.id}.json`; paint(); } }
}
