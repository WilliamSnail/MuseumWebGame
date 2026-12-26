// ================================================================
//  德州賭神版的立體搓牌（three.js，翊文 12-26）：兩張底牌放大蓋著，手指往上拖，左下的牌角跟著捲起來，先露出壹點點。
//    squeeze(牌那壹排的元件, { cards, done, host, grab }) → { stop(), open() }。holdem_squeeze.js 叫的；host 沒給就用最近的 .nb-surface
//      grab：手指已經在拖了 { id 哪根手指, y 從哪開始, i 哪張, on 還按著 }，接過來繼續捲。open()：沒翻的都翻開再縮回去；stop()：馬上收掉
//      放在公共牌下面、倒數上面，兩個都不蓋到。點桌上其他地方＝open()，那壹下不會按到底下的東西
//      拖過壹半：整張翻開；沒到就放開：蓋回去；點壹下或按 Enter：直接翻。兩張都翻開就縮回手邊、叫 done()
//      桌子重畫沒關係，照樣搓下去；沒有顯示卡、或畫布被發牌的動畫拿走：直接 done()，牌照原本的樣子出來，不會卡住
//  牌是真的捲：每個點沿著拖的方向繞著壹根圓柱走，過了圓柱就平貼在上面。牌面的圖跟顯影特效同壹張（holdem_reveal.js）。
//  只演自己的牌。叫之前，桌上那兩張要先畫成蓋著的（hole 給 -1），「你有三條 K」也才不會先寫出來；done() 以後再換回真的。只能用 import() 載入。樣式在 holdem_reveal.css（前綴 hdq）。
// ================================================================
import { BackSide, BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { h } from "../../core/ui_dom.js";
import { easeOut, glOverlay, gpuOk, texOf } from "../../fx/gl_stage.js";
import { overlayScene, puffTex } from "../../fx/gl_props.js";
import { backArt } from "./blackjack_table_3d.js";
import { LOOK, faceArt } from "./holdem_reveal.js";

const NX = 22, NY = 30, RATIO = 1.4, LEAN = 0.42; // LEAN：斜著捲，才是「角」先起來
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;

const faces = new Map(), faceOf = c => { if (!faces.has(c)) faces.set(c, faceArt(c, LOOK.west).real); return faces.get(c); };
const shadeOf = (w, H) => { const m = new Mesh(new PlaneGeometry(w * 1.7, H * 1.5), new MeshBasicMaterial({ map: puffTex(), color: "#000000", transparent: true, depthWrite: false })); m.renderOrder = -1; return m; };
function makeSheet(card, w) {
  const H = w * RATIO, geo = new PlaneGeometry(w, H, NX, NY), pos = geo.attributes.position, base = pos.array.slice(), n = pos.count, col = new Float32Array(n * 3).fill(1), g = new Group();
  geo.setAttribute("color", new BufferAttribute(col, 3));
  const under = geo.clone(); under.setAttribute("position", pos); under.setAttribute("color", geo.attributes.color); const uv = under.attributes.uv; for (let i = 0; i < n; i++) uv.setY(i, 1 - uv.getY(i)); // 從下往上翻過去，牌面才是正的
  const paper = (geometry, art, side) => { const m = new Mesh(geometry, new MeshBasicMaterial({ map: texOf(art), side, vertexColors: true, alphaTest: 0.5 })); m.frustumCulled = false; return m; };
  g.add(paper(geo, backArt(), FrontSide), paper(under, faceOf(card), BackSide));
  // p 捲到離角多遠；up 0～1：從斜的轉成直的，最後才會剛好蓋在原來的位子
  const curl = (p, up) => {
    const R = w * 0.15, a = mix(LEAN, 0, up), dx = Math.sin(a), dy = Math.cos(a);
    for (let i = 0; i < n; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], s = (x + w / 2) * dx + (y + H / 2) * dy, over = p - s; let to = s, z = 0, lit = 1;
      if (over > 0) { const t = over / R; if (t < Math.PI) { to = p - R * Math.sin(t); z = R * (1 - Math.cos(t)); lit = 0.7 + 0.3 * Math.abs(Math.cos(t)); } else { to = p + (t - Math.PI) * R; z = 2 * R; } }
      else lit = 1 - 0.28 * Math.exp(over / (R * 0.7)) * Math.min(1, p / R); // 捲起來的底下有影子
      pos.setXYZ(i, x + dx * (to - s), y + dy * (to - s), z); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = lit;
    }
    pos.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
  const far = H + Math.PI * w * 0.15; curl(0, 0);
  return { g, w, H, far, curl, p: 0, open: false, busy: false };
}

// 發牌後趁空檔先準備好：牌面的圖、顯示卡要編的東西（留壹份不丟，下次就不用再編）。不準備的話，第壹次拖會停半秒
let warm = null;
export async function prepSqueeze(cards) {
  if (!gpuOk()) return; faces.clear(); for (const c of cards) { faceOf(c); await new Promise(ok => setTimeout(ok, 30)); }
  if (!warm) { warm = new Scene(); warm.add(makeSheet(cards[0], 80).g, shadeOf(80, 112)); await glOverlay().ren.compileAsync(warm, new PerspectiveCamera(30, 1, 10, 3000)); }
}

export function squeeze(el, { cards, done = () => {}, host = el.closest(".nb-surface"), grab = null }) {
  const none = { stop() {}, open() {}, lost: () => true }, list = [...el.querySelectorAll(".cas-card")]; if (!host || !list.length || list.length !== cards.length || document.hidden || !gpuOk()) { done(); return none; }
  const S = overlayScene(host, 0, 0); if (!S) { done(); return none; }
  const box = host.getBoundingClientRect(), W = box.width, rel = x => { const r = x.getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width }; }, home = list.map(rel), top = x => x && x.getBoundingClientRect(), clock = top(host.querySelector(".hd-clock")), board = top(host.querySelector(".hd-board")), floor = clock ? clock.top - box.top - 6 : box.height * 0.7, say = top(host.querySelector(".seats-area .hdi-hint")), roof = (board ? Math.max(board.bottom, say && say.top > board.top && say.bottom < floor + box.top ? say.bottom : 0) - box.top : 52) + 6;
  const w = Math.min(170, W * 0.33, Math.max(home[0].w * 1.25, (floor - roof) / RATIO)), H = w * RATIO, gap = w * 0.16, wide = w * cards.length + gap * (cards.length - 1), midY = floor - H / 2, left = clamp(home.reduce((a, r) => a + r.x, 0) / home.length - wide / 2, 12, W - wide - 12), goal = cards.map((_, i) => ({ x: left + w / 2 + i * (w + gap), y: midY })); // 在自己的牌那邊放大，不擋名牌
  let ended = false; const sheets = cards.map(c => makeSheet(c, w)), shade = sheets.map(() => shadeOf(w, H));
  const pads = sheets.map((_, i) => h("button", { type: "button", class: "hdq-pad", "aria-label": `翻開第${"壹貳"[i] || i + 1}張底牌`, style: `left:${goal[i].x - w / 2}px;top:${goal[i].y - H / 2}px;width:${w}px;height:${H}px` })), layer = h("div", { class: "hdq" }, pads), area = host.querySelector(".seats-area");
  const lost = () => ended || S.gone() || S.st.lost;
  const end = () => { if (ended) return; ended = true; watch.disconnect(); document.removeEventListener("visibilitychange", end); if (area) area.removeEventListener("click", aside, true); el.style.visibility = ""; layer.remove(); S.end(); done(); };
  // 桌子重畫會換掉元件、也會把畫布和這壹層清掉：放回去，新的那排照樣藏起來
  const keep = () => { if (lost()) return; const now = host.querySelector(".at-me .cas-hand"); if (now && now !== el) { el = now; el.style.visibility = "hidden"; } if (!S.st.canvas.isConnected) S.show(); if (!layer.isConnected) host.append(layer); }, watch = new MutationObserver(keep);
  const place = k => sheets.forEach((s, i) => { const a = home[i], b = goal[i], x = mix(a.x, b.x, k), y = mix(a.y, b.y, k), z = mix(a.w / w, 1, k); s.g.position.set(x, -y - (s.open ? s.far : 0) * z, s.open ? -0.3 * s.w * z : 0); s.g.scale.setScalar(z); shade[i].position.set(x + 4 * k, -y - 8 * k, -2); shade[i].scale.setScalar(z); shade[i].material.opacity = 0.7 * k; });
  const back = s => { const from = s.p; s.busy = true; S.st.run(0.22, k => { if (lost() || s.turning) return; s.p = from * (1 - k); s.curl(s.p, 0); }).then(() => { s.busy = false; }); };
  // 翻過去：捲的線壹路走到牌的外面，整張同時往下退，最後剛好停在原來的位子
  const turn = s => { if (s.turning || s.open) return; s.busy = s.turning = true; const from = s.p, y = s.g.position.y; S.st.run(0.5, k => { if (lost()) return; const p = mix(from, s.far, k); s.p = p; s.curl(p, k); s.g.position.y = y - s.far * k; s.g.position.z = -0.3 * s.w * k; }, t => t * t * (3 - 2 * t)).then(() => { s.open = true; s.busy = false; if (lost()) { end(); return; } if (sheets.every(q => q.open)) setTimeout(leave, 420); }); };
  const leave = () => { if (lost()) { end(); return; } layer.classList.add("out"); S.st.run(0.3, k => { if (!lost()) place(1 - k); }, easeOut).then(end); };
  const catches = [], open = () => shown.then(() => { if (lost()) end(); else sheets.forEach(turn); }), aside = e => { e.stopPropagation(); e.preventDefault(); open(); }; if (area) area.addEventListener("click", aside, true);
  pads.forEach((pad, i) => {
    const s = sheets[i]; let y0 = grab && grab.i === i ? grab.y : null, moved = y0 != null; if (moved) catches.push(() => { try { pad.setPointerCapture(grab.id); } catch (e) { y0 = null; moved = false; } }); // 手指已經放開了：等下壹次拖
    pad.addEventListener("pointerdown", e => { if (s.busy || s.open) return; y0 = e.clientY; moved = false; pad.setPointerCapture(e.pointerId); });
    pad.addEventListener("pointermove", e => { if (y0 == null || s.busy || s.open) return; if (lost()) { end(); return; } const d = y0 - e.clientY; if (Math.abs(d) > 6) moved = true; if (!moved) return; s.p = clamp(d * 0.95, 0, s.H * 1.05); s.curl(s.p, 0); S.st.kick(); });
    const up = e => { if (y0 == null) return; y0 = null; if (!moved || s.turning) return; if (e.type === "pointerup" && s.p > s.H * 0.62) turn(s); else back(s); };
    pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);
    pad.addEventListener("click", () => { if (lost()) { end(); return; } if (moved) { moved = false; return; } shown.then(() => { if (!lost()) turn(s); }); }); // 鍵盤的 Enter 也走這裡
  });
  watch.observe(host, { childList: true, subtree: true });
  S.scene.add(...shade, ...sheets.map(s => s.g)); S.show(); host.append(layer); catches.forEach(f => f()); el.style.visibility = "hidden"; document.addEventListener("visibilitychange", end); place(0);
  const shown = S.st.run(0.28, k => { if (!lost()) place(k); }, easeOut).then(() => { if (lost()) end(); });
  return { stop: end, open, lost };
}
