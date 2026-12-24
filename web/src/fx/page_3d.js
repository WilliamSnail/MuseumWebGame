// ================================================================
//  立體的翻頁（three.js，12-24）。什麼時候翻在 core/ui_pageturn.js。只能用 import() 載入。
//    paperReady(書)  先載紙的圖；readPage(書)  把現在這頁的字和位置記下來；pagePlay(書, 往哪邊, 舊的那頁)  → { done, end }
//  紙上的字是照網頁上每個字的位置畫的，所以翻起來的那壹刻不會跳。紙不打光，明暗自己算：平的時候顏色跟網頁壹模壹樣。
// ================================================================
import { BackSide, BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { canvasOf, linear, loadImg, texOf } from "./gl_stage.js";
import { overlayScene } from "./gl_props.js";

export const TURN_SEC = 0.62;
const AIR = 30, CUTS = 40, LAG = 0.55; // 紙分幾段；書背那邊比紙邊慢多少（越大越彎）

// ---------- 紙：圖書館的書是壹張紙的圖（border-image，css/rooms/origin.css），別的地方是漸層（css/core/theme.css 的 .book） ----------
const sheets = new Map();
const sheetOf = book => { const cs = getComputedStyle(book), m = /url\("?([^")]+)"?\)/.exec(cs.borderImageSource); return m ? { src: m[1], cut: parseFloat(cs.borderImageSlice) || 0 } : null; };
export async function paperReady(book) { const p = sheetOf(book); if (p && !sheets.has(p.src)) { const im = await loadImg(p.src); if (im) sheets.set(p.src, im); } }

// ---------- 把這壹頁拍下來 ----------
const PARTS = ".book-title, .book-hint, .page";
export function readPage(book) {
  const b = book.getBoundingClientRect(), k = book.offsetWidth / b.width, x0 = b.left, y0 = b.top;
  const p = sheetOf(book), im = p && sheets.get(p.src); if (p && !im) return null; // 紙的圖還沒來：這次不演
  const chars = [], range = document.createRange();
  for (const part of book.querySelectorAll(PARTS)) {
    const f = part.getBoundingClientRect(); // 內文自己會捲：捲出去的字不畫
    const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const cs = getComputedStyle(n.parentElement); if (cs.visibility === "hidden") continue;
      const font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize)}px ${cs.fontFamily}`; let i = 0;
      for (const c of n.data) { const j = i; i += c.length; if (!c.trim()) continue; range.setStart(n, j); range.setEnd(n, i); const r = range.getBoundingClientRect(); if (r.width && r.top >= f.top - 4 && r.bottom <= f.bottom + 4) chars.push({ c, x: (r.left - x0) * k, y: (r.top - y0) * k, h: r.height * k, font, color: cs.color }); }
    }
  }
  return { chars, W: book.offsetWidth, H: book.offsetHeight, im, cut: p ? p.cut : 0, rim: book.clientLeft };
}
// 畫成整張紙，連毛邊壹起：跟 border-image 壹樣切九塊，四角照原樣、中間拉滿
function nine(g, im, cut, rim, W, H) {
  const X = [[0, cut, 0, rim], [cut, im.width - 2 * cut, rim, W - 2 * rim], [im.width - cut, cut, W - rim, rim]], Y = [[0, cut, 0, rim], [cut, im.height - 2 * cut, rim, H - 2 * rim], [im.height - cut, cut, H - rim, rim]];
  for (const [sx, sw, x, w] of X) for (const [sy, sh, y, h] of Y) g.drawImage(im, sx, sy, sw, sh, x, y, w, h);
}
function paper(chars, { W, H, im, cut, rim }) {
  const s = Math.min(2, window.devicePixelRatio || 1);
  return texOf(canvasOf(Math.round(W * s), Math.round(H * s), g => {
    g.scale(s, s); if (im) nine(g, im, cut, rim, W, H); else {
    g.save(); g.translate(W / 2, H * 0.3); g.scale(W / 2, H * 0.7); const v = g.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2); v.addColorStop(0, "#FBF4E2"); v.addColorStop(0.9, "#EEDFBF"); g.fillStyle = v; g.fillRect(-1.1, -3, 2.2, 6); g.restore(); }
    g.textBaseline = "alphabetic"; let font = "", up = 0, all = 0;
    for (const t of chars) { if (t.font !== font) { g.font = font = t.font; const m = g.measureText("國"); up = m.fontBoundingBoxAscent; all = up + m.fontBoundingBoxDescent; } g.fillStyle = t.color; g.fillText(t.c, t.x, t.y + (t.h - all) / 2 + up); }
  }));
}

// ---------- 翻 ----------
let shadeTex = null;
const shadeOf = () => shadeTex || (shadeTex = canvasOf(64, 64, g => { const v = g.createLinearGradient(0, 0, 64, 0); v.addColorStop(0, "#2a160a70"); v.addColorStop(0.35, "#2a160a30"); v.addColorStop(1, "#2a160a00"); g.fillStyle = v; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = "destination-in"; const u = g.createLinearGradient(0, 0, 0, 64); u.addColorStop(0, "#0000"); u.addColorStop(0.12, "#000"); u.addColorStop(0.88, "#000"); u.addColorStop(1, "#0000"); g.fillStyle = u; g.fillRect(0, 0, 64, 64); }));
const c01 = v => Math.max(0, Math.min(1, v)), soft = v => v * v * (3 - 2 * v);
export function pagePlay(book, d, old) {
  const back = d < 0, cur = readPage(book); if (!cur) return null;
  const at = cur, W = at.W, h = at.H; if (W < 80 || h < 60) return null;
  const air = document.createElement("div"); air.className = "page-air"; air.setAttribute("aria-hidden", "true"); air.style.inset = `${-book.clientTop - AIR}px ${-book.clientLeft}px`; book.append(air); // 比書高壹點：紙翹起來才不會被切掉
  const S = overlayScene(air, 0, AIR + h / 2, { ambient: 0, sun: 0 }); if (!S) { air.remove(); return null; }
  const { scene, st } = S, plain = o => new MeshBasicMaterial({ toneMapped: false, transparent: true, alphaTest: 0.04, ...o }), all = new Group(); scene.add(all);
  const geo = new PlaneGeometry(W, h, CUTS, 1), pos = geo.attributes.position, tone = new BufferAttribute(new Float32Array(pos.count * 3), 3); geo.setAttribute("color", tone); // 上壹排、下壹排，各 CUTS + 1 個點
  const front = new Mesh(geo, plain({ map: paper((back ? cur : old).chars, at), vertexColors: true, side: FrontSide })), rear = new Mesh(geo, plain({ map: paper([], at), vertexColors: true, side: BackSide })); front.frustumCulled = rear.frustumCulled = false; all.add(front, rear);
  const shade = new Mesh(new PlaneGeometry(1, h), plain({ map: texOf(shadeOf()), alphaTest: 0, depthWrite: false })); shade.position.z = 0.4; shade.renderOrder = 1; all.add(shade); front.renderOrder = rear.renderOrder = 2;
  if (back) { const under = new Mesh(new PlaneGeometry(W, h), plain({ map: paper(old.chars, at) })); under.position.set(W / 2, 0, 0); all.add(under); } // 往回翻：還沒蓋到的地方要看到剛剛那壹頁
  // t：0 平放在右邊，1 整張翻到左邊外面。紙邊先走，書背那邊慢慢跟上
  const lift = Math.min(1, 900 * AIR / (h / 2 + AIR) / (W * 0.64)); // 翹起來最高剛好到框的邊，不會被切平（900：鏡頭多遠，gl_props.js）
  const pose = t => {
    let x = 0, z = 0.8, far = 0; const ds = W / CUTS;
    for (let i = 0; i <= CUTS; i++) {
      const s = i / CUTS, a = Math.PI * soft(c01(t * (1 + LAG) - LAG * (1 - s))); if (i) { x += Math.cos(a) * ds; z += Math.sin(a) * ds * lift; } far = Math.max(far, x);
      const dim = 0.2 * Math.sin(a) + (a > Math.PI / 2 ? 0.05 : 0); for (const r of [i, i + CUTS + 1]) { pos.setX(r, x); pos.setZ(r, z); tone.setXYZ(r, 1 - dim, 1 - dim * 1.12, 1 - dim * 1.4); }
    }
    pos.needsUpdate = tone.needsUpdate = true;
    const w = W * 0.34; shade.scale.x = w; shade.position.x = far + w / 2 - 2; shade.material.opacity = Math.sin(Math.PI * c01(t)); shade.visible = t > 0.02 && t < 0.98;
  };
  let over = false; const end = () => { if (over) return; over = true; S.end(); air.remove(); };
  pose(back ? 1 : 0); S.show(air); const view = st.view;
  const done = st.run(TURN_SEC, (e, t) => { if (over) return; if (S.gone() || st.view !== view || !book.isConnected) { end(); return; } const u = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); pose(back ? 1 - u : u); }, linear).then(end, end);
  return { done, end };
}
