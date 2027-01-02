// ================================================================
//  立體的翻頁（three.js，12-24）。什麼時候翻在 core/ui_pageturn.js。只能用 import() 載入。
//    paperReady(書)  先載紙的圖；readPage(書)  把現在這頁的字和位置記下來；pagePlay(書, 往哪邊, 舊的那頁)  → { done, end }
//    liftPage(書, 往哪邊, 舊的那頁, 新的那頁)  拉得動的紙：手指拉到哪就捲到哪（01-02）
//    攤開左右兩頁的書（.spread，01-02）：翻的是半本寬的紙，繞著中間的書背；正面是拉起來的那頁，背面是另壹邊的新頁。往回翻＝左右反過來，從左頁的角捲起來
//  紙上的字是照網頁上每個字的位置畫的，所以翻起來的那壹刻不會跳。紙不打光，明暗自己算：平的時候顏色跟網頁壹模壹樣。
// ================================================================
import { BackSide, BufferAttribute, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { canvasOf, linear, loadImg, texOf } from "./gl_stage.js";
import { overlayScene } from "./gl_props.js";
import { FAR, PAGE_UP, pageBend } from "./page_bend.js";

export const TURN_SEC = 0.62;
const AIR = 30, ROOM = 56, CELL = 13, FOLLOW = 15, GHOST = 0.07; // 翹起來最多高出書幾像素；斜著捲的角也算進去，透明框上下留多少；紙的格子多大；跟手指多緊（越小越慢半拍）；背面透出來的字多濃

// ---------- 紙：圖書館的書是壹張紙的圖（border-image，css/rooms/origin.css），別的地方是漸層（css/core/theme.css 的 .book） ----------
const sheets = new Map();
const halfOf = book => (book.classList.contains("spread") ? book.querySelector(".book-sheet.r") : null); // 攤開的書：右邊那張紙
const sheetOf = book => { const half = halfOf(book), cs = getComputedStyle(half || book), m = /url\("?([^")]+)"?\)/.exec(half ? cs.backgroundImage : cs.borderImageSource); return m ? { src: m[1], cut: parseFloat(cs.borderImageSlice) || 0 } : null; };
const INSIDE = "/ui_skin/og-book-in.webp"; // 封面裡：第 1 頁放右邊的書，左邊那壹面（origin.css 的 .lead）
export async function paperReady(book) { const p = sheetOf(book); for (const src of [p && p.src, halfOf(book) && INSIDE]) if (src && !sheets.has(src)) { const im = await loadImg(src); if (im) sheets.set(src, im); } }

// ---------- 把這壹頁拍下來 ----------
const PARTS = ".book-title, .book-from, .book-hint, .page", TWO = PARTS + ", .page-n, .page-l"; // 攤開的書，頁碼也印在紙上
export function readPage(book) {
  const b = book.getBoundingClientRect(), k = book.offsetWidth / b.width, x0 = b.left, y0 = b.top;
  const p = sheetOf(book), im = p && sheets.get(p.src); if (p && !im) return null; // 紙的圖還沒來：這次不演
  const chars = [], range = document.createRange(), half = halfOf(book), r = half && half.getBoundingClientRect();
  for (const part of book.querySelectorAll(half ? TWO : PARTS)) {
    const f = part.getBoundingClientRect(); // 內文自己會捲：捲出去的字不畫
    const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const cs = getComputedStyle(n.parentElement); if (cs.visibility === "hidden") continue;
      const font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize)}px ${cs.fontFamily}`; let i = 0;
      for (const c of n.data) { const j = i; i += c.length; if (!c.trim()) continue; range.setStart(n, j); range.setEnd(n, i); const r = range.getBoundingClientRect(); if (r.width && r.top >= f.top - 4 && r.bottom <= f.bottom + 4) chars.push({ c, x: (r.left - x0) * k, y: (r.top - y0) * k, h: r.height * k, font, color: cs.color }); }
    }
  }
  const on = c => book.classList.contains(c), inside = half && sheets.get(INSIDE); if ((on("lead") || on("near")) && !inside) return null;
  if (half) return { lead: on("lead"), near: on("near"), inside, skin: getComputedStyle(book).getPropertyValue("--og-c1").trim() || "#3A5B8C", chars, W: Math.round(r.width * k), H: Math.round(r.height * k), im, mid: (r.left - x0) * k, top: (r.top - y0) * k }; // mid：書背在哪
  return { chars, W: book.offsetWidth, H: book.offsetHeight, im, cut: p ? p.cut : 0, rim: book.clientLeft };
}
// 畫成整張紙，連毛邊壹起：跟 border-image 壹樣切九塊，四角照原樣、中間拉滿
function nine(g, im, cut, rim, W, H) {
  const X = [[0, cut, 0, rim], [cut, im.width - 2 * cut, rim, W - 2 * rim], [im.width - cut, cut, W - rim, rim]], Y = [[0, cut, 0, rim], [cut, im.height - 2 * cut, rim, H - 2 * rim], [im.height - cut, cut, H - rim, rim]];
  for (const [sx, sw, x, w] of X) for (const [sy, sh, y, h] of Y) g.drawImage(im, sx, sy, sw, sh, x, y, w, h);
}
// page：攤開的書是哪壹頁（1 右、-1 左；左頁反著畫，因為它在紙的背面）
function paper(chars, { W, H, im, cut, rim, mid, inside, skin }, see = 1, dx = 0, dy = 0, page = 0, cover = false) {
  const s = Math.min(2, window.devicePixelRatio || 1);
  return texOf(canvasOf(Math.round(W * s), Math.round(H * s), g => {
    g.scale(s, s); if (page) { if (page < 0) { g.translate(W, 0); g.scale(-1, 1); dx -= W; } chars = chars.filter(t => (t.x < mid) === page < 0); const w = im.width / 2; if (cover) { g.beginPath(); g.roundRect(0, 0, W + 9, H, 4); g.clip(); g.fillStyle = skin; g.fillRect(0, 0, W, H); g.drawImage(inside, 0, 0, W, H); return; } g.drawImage(im, page < 0 ? 0 : w, 0, w, im.height, 0, 0, W, H); } else if (im) nine(g, im, cut, rim, W, H); else {
    g.save(); g.translate(W / 2, H * 0.3); g.scale(W / 2, H * 0.7); const v = g.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2); v.addColorStop(0, "#FBF4E2"); v.addColorStop(0.9, "#EEDFBF"); g.fillStyle = v; g.fillRect(-1.1, -3, 2.2, 6); g.restore(); }
    g.globalAlpha = see; g.textBaseline = "alphabetic"; let font = "", up = 0, all = 0;
    for (const t of chars) { if (t.font !== font) { g.font = font = t.font; const m = g.measureText("國"); up = m.fontBoundingBoxAscent; all = up + m.fontBoundingBoxDescent; } g.fillStyle = t.color; g.fillText(t.c, t.x - dx, Math.round((t.y - dy + (t.h - all) / 2 + up) * s) / s); }
  }));
}

// ---------- 翻 ----------
// 紙是壹張細格子，照「抓的那點 A 現在到了 F」捲過去：折線在兩點中間、跟拉的方向垂直，折線外面的紙繞過壹根圓柱翻到背面。所以拉角就斜斜捲、拉邊就直直捲
const c01 = v => Math.max(0, Math.min(1, v)), fall = v => { const u = 1 - c01(v); return u * u; }, arc = u => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)), out = u => 1 - (1 - u) ** 2.4;
// 在書上放壹張翹得起來的紙。d：1 往後翻（拿走舊的那頁）、-1 往回翻（前壹頁蓋回來）；cur 沒給：只翹壹角，底下是空白的紙
//   at(x, y)  抓著的點拉到哪（書的像素，左上角是 0）；grab(y)  抓哪個高度；real()  底下換成真的下壹頁；fly(要不要翻過去, 從頭演)  放手 → 演完
//   where()  紙邊現在要去哪；end()  馬上收掉；done 收掉的時候叫壹次（onEnd 換成別的）
export function liftPage(book, d, old, cur, done = () => {}) {
  const size = cur || old, { W, H: h, mid, top = 0 } = size, two = mid != null, back = d < 0 && !two, way = two ? d : 1; if (W < 80 || h < 60) return null;
  const air = document.createElement("div"); air.className = "page-air"; air.setAttribute("aria-hidden", "true"); const at = book.getBoundingClientRect(), px = Math.round(at.left) - at.left, py = Math.round(at.top + top) - at.top, tall = h + 2 * ROOM, phone = window.innerWidth <= 760; // 書的位置常常帶小數，畫布對齊整數的像素、字照差的那壹點點挪過去畫，壹格對壹格才不會糊
  const pad = phone ? Math.max(0, Math.round(at.left)) : 0, ox = two ? Math.round(mid - px) : pad, wide = two ? book.offsetWidth : W + pad, dx = two ? px + ox : px, dy = py; // 書背在框的哪裡；手機往左多留到螢幕邊，斜著拉的角才不會被切直
  air.style.cssText = `left:${px - pad - book.clientLeft}px;top:${py - book.clientTop - ROOM}px;width:${wide}px;height:${tall}px`; book.append(air); // 比書高壹點：紙翹起來才不會被切掉
  const S = overlayScene(air, ox, ROOM + h / 2, { ambient: 0, sun: 0 }); if (!S) { air.remove(); return null; }
  const { scene: world, st } = S, scene = new Group(); scene.scale.x = way; world.add(scene); // 攤開的書往回翻：整個左右反過來
  const plain = o => new MeshBasicMaterial({ toneMapped: false, transparent: true, alphaTest: 0.04, ...o });
  const nx = Math.min(56, Math.ceil(W / CELL)), ny = Math.min(56, Math.ceil(h / CELL)), geo = new PlaneGeometry(W, h, nx, ny).translate(W / 2, 0, 0), pos = geo.attributes.position, flat = pos.array.slice(), n = pos.count, tone = new BufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute("color", tone);
  const say = p => (p ? p.chars : []), draw = (p, page) => paper(say(p), size, 1, dx, dy, page, page < 0 && !!p && !!p.lead); // 攤開：右頁、左頁各是誰的
  const shown = back ? cur : old, front = new Mesh(geo, plain({ map: two ? draw(old, way) : paper(shown.chars, size, 1, dx, dy), vertexColors: true, side: FrontSide })), rear = new Mesh(geo, plain({ map: two ? draw(cur, -way) : paper(shown.chars, size, GHOST, dx, dy), vertexColors: true, side: BackSide })); front.frustumCulled = rear.frustumCulled = false; front.renderOrder = rear.renderOrder = 2; scene.add(front, rear);
  for (const m of [front, rear]) { const q = PAGE_UP / FAR; m.scale.set(1 - q, 1 - q, 1); m.position.set((wide / 2 - ox) * q, 0, 0); } // 紙比底下高壹點點會看起來大壹點點，縮回來：平的時候跟網頁的字疊得剛剛好
  const dark = geo.clone(), ink = new BufferAttribute(new Float32Array(n * 4), 4); dark.setAttribute("position", new BufferAttribute(flat.slice(), 3)); dark.setAttribute("color", ink); // 影子：跟紙壹樣大的格子，只改每個點多黑；照紙的圖裁，不會畫到毛邊外面
  const mask = two ? draw(null, -1) : rear.material.map, shade = new Mesh(dark, new MeshBasicMaterial({ map: mask, toneMapped: false, transparent: true, vertexColors: true, depthWrite: false })); shade.position.z = 0.4; shade.renderOrder = 1; scene.add(shade);
  const lay = (map, k) => { const m = new Mesh(new PlaneGeometry(W, h), plain({ map, side: DoubleSide })); m.position.set(k * W / 2, 0, 0); m.scale.x = k; scene.add(m); return m; }; // 攤開：平放在對面（-1）或拉的這邊（1）的紙
  let blank = null, far = null; if (two) {
    lay(draw(old, -way), -1); if (!cur) blank = lay(way < 0 && old.near ? draw({ chars: [], lead: true }, -1) : draw(null, way), 1); // 紙要蓋過去的那邊，蓋到以前還是剛剛那壹頁
    const g2 = dark.clone(); far = new BufferAttribute(new Float32Array(n * 4), 4); g2.setAttribute("color", far); const m = new Mesh(g2, new MeshBasicMaterial({ map: mask, toneMapped: false, transparent: true, vertexColors: true, depthWrite: false, side: DoubleSide })); m.scale.x = -1; m.position.z = 0.4; m.renderOrder = 1; scene.add(m); // 對面那頁上的影子
  }
  const under = two ? null : back || !cur ? new Mesh(new PlaneGeometry(W, h), plain({ map: paper(back ? old.chars : [], size, 1, dx, dy) })) : null; if (under) { under.position.set(W / 2, 0, 0); scene.add(under); } // 往回翻：還沒蓋到的地方要看到剛剛那壹頁
  const fat = Math.max(20, Math.min(62, W * 0.1)), lift = Math.min(1, FAR * AIR / (h / 2 + AIR) / (2 * fat)); // 圓柱多粗；翹起來最高剛好到框的邊，不會被切平
  let ay = -h / 2, F = back ? [-W, ay] : [W, ay], T = [...F], fly = null, over = false, was = performance.now();
  // 紙黏在書背上：離書背的兩個角都不能比原來遠，拉過頭紙就繃住
  const hold = ([x, y]) => { for (const cy of [ay, h / 2, -h / 2]) { const r = Math.hypot(W, ay - cy), l = Math.hypot(x, y - cy); if (l > r) { x *= r / l; y = cy + (y - cy) * r / l; } } return [x, y]; };
  const { bend, roll, tame } = pageBend(W, h, { fat, lift, room: phone ? 0 : ROOM }); // 手機：書的上下緊貼著狀態列和選單，超出去的本來就看不到
  const pose = () => {
    const B = bend(tame(F, ay), ay), { D, R, ux, uy, half, edge } = B, soft = 20 + R * 1.9, land = two ? c01((2 * W - D) / 90) : 1, deep = D < 1 ? 0 : (0.66 - 0.22 * R / fat) * land; // land：攤開的書，紙快貼平的時候影子要淡掉
    const cast = (x, y, s) => { const m = half - 2 * Math.min(0, s), qx = x + ux * m, qy = y + uy * m; return 0.7 * deep * fall(Math.hypot(Math.max(0, qx - W, -qx), Math.max(0, qy - h / 2, -qy - h / 2)) / soft); }; // 翻過來那片的影子落在平著的紙上
    const p = pos.array, c = tone.array, k = ink.array;
    for (let i = 0; i < n; i++) {
      const x = flat[i * 3], y = flat[i * 3 + 1], s = (x - W) * ux + (y - ay) * uy + edge, [to, z] = D >= 1 ? roll(s, B) : [s, 0]; let dim = 0;
      if (D >= 1 && s < half / 2) dim = cast(x, y, s) * (s > 0 ? 1 - 2 * s / half : 1);
      if (s > 0 && D >= 1) { const a = Math.min(Math.PI, s / R); dim = Math.max(dim, 0.3 * Math.sin(a) ** 1.5 + (a > Math.PI / 2 ? 0.07 * land : 0)); }
      p[i * 3] = x + (to - s) * ux; p[i * 3 + 1] = y + (to - s) * uy; p[i * 3 + 2] = PAGE_UP + z * lift;
      c[i * 3] = 1 - dim; c[i * 3 + 1] = 1 - dim * 1.12; c[i * 3 + 2] = 1 - dim * 1.4;
      k[i * 4] = 0.16; k[i * 4 + 1] = 0.08; k[i * 4 + 2] = 0.03; k[i * 4 + 3] = s > 0 ? deep * fall((s - R) / soft) : 0; // 底下那頁：靠折線的地方最黑，往外淡掉
      if (far) { const j = far.array; j[i * 4] = 0.16; j[i * 4 + 1] = 0.08; j[i * 4 + 2] = 0.03; j[i * 4 + 3] = D < 1 ? 0 : cast(-x, y, (-x - W) * ux + (y - ay) * uy + edge); }
    }
    pos.needsUpdate = tone.needsUpdate = ink.needsUpdate = true; if (far) far.needsUpdate = true;
  };
  const end = () => { if (over) return; over = true; S.end(); air.remove(); if (fly) fly.ok(); done(); };
  const step = () => {
    if (over) return; if (S.gone() || st.view !== view || !book.isConnected) { end(); return; }
    const t = performance.now(), dt = Math.min(0.05, (t - was) / 1000); was = t;
    if (fly) { fly.t += dt; const u = c01(fly.t / fly.sec), e = fly.ease(u); F = [fly.from[0] + (fly.to[0] - fly.from[0]) * e, fly.from[1] + (fly.to[1] - fly.from[1]) * e + fly.up * Math.sin(Math.PI * e)]; pose(); if (u >= 1) end(); return; }
    const e = 1 - Math.exp(-dt * FOLLOW); F = [F[0] + (T[0] - F[0]) * e, F[1] + (T[1] - F[1]) * e]; pose(); // 慢半拍跟上手指
  };
  pose(); S.show(air); const view = st.view; st.onLost = end;
  (async () => { while (!over) await st.run(1, step, linear); })();
  return {
    W, H: h, end, where: () => way * T[0], live: () => !over, onEnd(f) { done = f; },
    grab(y) { const from = ay; ay = Math.max(-h / 2, Math.min(h / 2, h / 2 - y + top)); if (ay !== from && Math.abs(F[0]) > W - 1) F[1] = T[1] = ay; },
    at(x, y) { T = hold([Math.max(-W, Math.min(W, way * x)), Math.max(-h / 2 - AIR, Math.min(h / 2 + AIR, h / 2 - y + top))]); },
    real(now) { // 翹著的角真的拉起來了：底下換成真的下壹頁，攤開的書紙的另壹面也要有字
      if (under && !back) under.visible = false; if (!two) return; blank.visible = false; const m = rear.material; m.map.dispose(); m.map = draw(now, -way);
    },
    fly(go, whole) {
      const to = [go === !back ? -W : W, ay], far = Math.hypot(to[0] - F[0], to[1] - F[1]) / (2 * W);
      return new Promise(ok => { fly = { t: 0, ok, from: [...F], to, sec: whole ? TURN_SEC : Math.max(0.2, TURN_SEC * Math.min(1, far * 1.15)), ease: whole ? arc : out, up: whole ? h * 0.13 : 0 }; });
    },
  };
}
// 按鈕、鍵盤：從下面那個角整張翻過去
export function pagePlay(book, d, old) {
  const cur = readPage(book), S = cur && liftPage(book, d, old, cur); if (!S) return null;
  return { done: S.fly(true, true), end: S.end };
}
