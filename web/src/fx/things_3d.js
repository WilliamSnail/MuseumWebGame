// ================================================================
//  拿到的東西，立體的（three.js，12-24）：每樣東西的造型和牠自己的動作。拆布包的演出（bundle_3d.js）用，以後點開來看也用這份。
//    makeThing(id)  沒有這樣東西回 null。回傳 { g 造型, r 半徑多大, sec 動作幾秒, act(0～1) 演到哪, still() 停著的樣子, sound 動的時候響壹聲 }
//  id 跟道具（shared/cellar/items.js）、限定品（LIMITED_ITEMS）同壹個。大小隨便，用的人照 r 縮放。
//  造型跟平面小圖同壹份：小圖是照立體的東西拍下來的（美術輔助2 12-24 的造型）。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { canvasOf, easeOut, hop, seeded, texOf } from "./gl_stage.js";
import { mat } from "./gl_mats.js";
import { puffTex } from "./gl_props.js";

export const c01 = v => Math.max(0, Math.min(1, v)), span = (t, a, b) => c01((t - a) / (b - a));
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const lathe = pts => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 48), Q = Math.PI / 2;
function box(w, h, d, b = 0.02) { // 邊邊磨圓的方塊
  const r = 0.02, s = new Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const e = new ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 6 }); e.translate(0, 0, -(d - b * 2) / 2); return e;
}
export const kit = { add, lathe, box }; // 圖鑑的裝飾（things_codex.js）也用
const lit = (map, color) => { const m = new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }); return m; };

// ---------- 光照出去，那裡有壹小團影子；光晃開再照回來就沒有了 ----------
const coneTex = () => { const t = new CanvasTexture(canvasOf(8, 128, (c, w, h) => { const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "#fff0"); v.addColorStop(0.5, "#ffffff30"); v.addColorStop(1, "#ffffffb0"); c.fillStyle = v; c.fillRect(0, 0, w, h); })); return t; };
const roundTex = () => texOf(canvasOf(256, 256, c => { const v = c.createRadialGradient(128, 128, 8, 128, 128, 126); v.addColorStop(0, "#fff"); v.addColorStop(0.62, "#ffffffd8"); v.addColorStop(0.82, "#ffffff70"); v.addColorStop(1, "#fff0"); c.fillStyle = v; c.fillRect(0, 0, 256, 256); }));
const tinyTex = () => texOf(canvasOf(128, 128, c => { c.filter = "blur(9px)"; c.fillStyle = "#1a0f0a"; c.beginPath(); c.moveTo(32, 80); c.bezierCurveTo(30, 48, 46, 34, 64, 34); c.bezierCurveTo(84, 34, 98, 52, 96, 78); c.bezierCurveTo(94, 100, 36, 104, 32, 80); c.fill(); })); // 沒有形狀的壹小團，上面圓壹點、邊邊糊。不要畫別的
function torch() {
  const g = new Group(), tube = new Group(), body = mat("enamel", { color: "#4c7a66", rough: 0.35 }), metal = mat("brass", { color: "#d9b25a", rough: 0.25 }), rubber = mat("leather", { color: "#33302c", repeat: [6, 2] });
  add(tube, lathe([[0, -1.5], [0.2, -1.5], [0.27, -1.44], [0.27, -1.24], [0.25, -1.2]]), metal); add(tube, lathe([[0.25, -1.2], [0.25, 0.42]]), body); for (let i = 0; i < 9; i++) add(tube, new TorusGeometry(0.25, 0.026, 8, 36), rubber, 0, -1.02 + i * 0.1, 0, Q);
  add(tube, lathe([[0.25, 0.4], [0.3, 0.44], [0.3, 0.54], [0.26, 0.58], [0.34, 0.74], [0.5, 1.02], [0.5, 1.1]]), body); add(tube, lathe([[0.49, 1.06], [0.57, 1.08], [0.58, 1.3], [0.54, 1.34], [0.47, 1.34], [0.45, 1.24]]), metal); add(tube, new TorusGeometry(0.3, 0.03, 8, 36), metal, 0, 0.49, 0, Q);
  const cup = new MeshStandardMaterial({ color: "#ffe9a8", emissive: "#ffcf6a", emissiveIntensity: 0, metalness: 0.4, roughness: 0.3, side: DoubleSide }), bulb = new MeshBasicMaterial({ color: "#6b5a3a" });
  add(tube, lathe([[0.02, 1.02], [0.2, 1.06], [0.38, 1.17], [0.46, 1.28]]), cup); add(tube, new SphereGeometry(0.11, 20, 14), bulb, 0, 1.13, 0);
  const face = new MeshBasicMaterial({ color: "#6b5a3a" }), glass = add(tube, new SphereGeometry(0.62, 32, 10, 0, Math.PI * 2, 0, 0.86), face, 0, 0.9, 0); glass.castShadow = glass.receiveShadow = false; // 鏡面：微微凸出來，亮的時候從旁邊也看得到
  const shine = new Mesh(new PlaneGeometry(2.6, 2.6), lit(puffTex(), "#ffc860")); shine.position.set(0, 1.42, 0); shine.renderOrder = 5; tube.add(shine);
  const key = add(tube, box(0.13, 0.32, 0.08, 0.03), metal, 0, 0.18, 0.26), dot = add(tube, new SphereGeometry(0.05, 14, 10), new MeshStandardMaterial({ color: "#b3262e", roughness: 0.3 }), 0, 0.23, 0.31); add(tube, new TorusGeometry(0.1, 0.022, 8, 28), metal, 0, -1.58, 0);
  const cone = new Mesh(new CylinderGeometry(1.02, 0.46, 1.9, 40, 1, true), lit(coneTex(), "#ffe2a0")); cone.position.y = 2.2; cone.renderOrder = 4; tube.add(cone);
  const AIM = -1.02; tube.rotation.set(0.42, 0, AIM, "ZXY"); shine.quaternion.copy(tube.quaternion).invert(); g.add(tube);
  // 照到的那壹圈：不跟著東西轉，放在旁邊
  const side = new Group(), spot = new Mesh(new PlaneGeometry(2.1, 2.1), lit(roundTex(), "#ffdf9a")), tiny = new Mesh(new PlaneGeometry(0.86, 0.86), new MeshBasicMaterial({ map: tinyTex(), transparent: true, opacity: 0, depthWrite: false })); spot.renderOrder = 3; tiny.renderOrder = 6; tiny.position.z = 0.02;
  side.add(spot, tiny); side.position.set(2.02, 1.24, 0.2);
  const on = (v, beam) => { cup.emissiveIntensity = 0.85 * v; bulb.color.set("#6b5a3a").lerp(WHITE, v); face.color.set("#6b5a3a").lerp(LENS, v); shine.material.opacity = 0.6 * v; cone.material.opacity = 0.5 * beam; spot.material.opacity = 0.85 * beam; key.position.y = 0.18 + 0.04 * v; dot.position.y = 0.23 + 0.04 * v; };
  return { g, side, shift: -0.5, r: 1.72, sec: 2.2, // shift：演的時候往旁邊讓多少（幾個 R），光才照得下
    act(t) {
      const f = t < 0.06 ? 0 : t < 0.1 ? 0.8 : t < 0.15 ? 0.1 : 1, off = 1 - span(t, 0.86, 1), beam = f * off; on(f, beam); // 先閃壹下才亮
      const away = hop(span(t, 0.34, 0.7)), a = 0.46 * away; tube.rotation.z = AIM + a; spot.position.set(-0.35 * away, 0.95 * away, 0); // 光自己晃開，再照回來
      tiny.material.opacity = t < 0.52 ? 0.8 * f * (1 - span(away, 0.35, 0.9)) : 0; tiny.position.set(0.08, -0.12, 0.02); // 影子不動。照回來就沒有了
    },
    still() { on(0.8, 0); tube.rotation.z = AIM; tiny.material.opacity = 0; } };
}
const WHITE = new Color("#fffdf0"), LENS = new Color("#ffe6a6");

// ---------- 皮的那樣：會彎起來再張開 ----------
// 手掌、手指、袖口先用「離表面多遠」算成連在壹起的形狀，再切成三角形（12-24：分開的零件接起來看得出接縫）；彎的時候每個點照自己在哪根手指的哪壹段轉
const seg = (x, y, z, f) => { const px = x - f.x, py = y - f.y, s = Math.max(0, Math.min(f.len, px * f.dx + py * f.dy)), a = px - f.dx * s, b = py - f.dy * s; return Math.hypot(a, b, z) - (f.r + (f.tip - f.r) * s / f.len); };
const blend = (a, b, k) => { const q = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - q * q * k / 4; };
const FINGER = [[-0.4, 0.4, -0.16, 0.92, 0.186, 0.148], [-0.13, 0.5, -0.02, 1.02, 0.19, 0.15], [0.15, 0.46, 0.14, 0.92, 0.182, 0.143], [0.4, 0.3, 0.34, 0.74, 0.165, 0.128], [-0.42, -0.38, -0.62, 0.86, 0.2, 0.15]].map(([x, y, a, len, r, tip]) => ({ x, y, len, r, tip, dx: Math.sin(a), dy: Math.cos(a) })); // 食指、中指、無名指、小指、拇指
const skin = (x, y, z) => {
  let d = 9; for (const f of FINGER) d = Math.min(d, seg(x, y, z, f));
  const a = Math.hypot(x * 1.02 + 0.02, (y + 0.02) * 0.92, z * 2.7) - 0.6, palm = blend(Math.max(a * 0.62, -9), seg(x, y, z * 0.95, { x: -0.3, y: -0.62, dx: 0, dy: 1, len: 0.4, r: 0.2, tip: 0.2 }), 0.2); d = blend(d, palm, 0.16);
  const w = 0.44 + 0.2 * c01((-0.72 - y) / 0.75), cuff = (Math.hypot(x / w, z / (w * 0.56)) - 1) * w * 0.62; d = blend(d, Math.max(cuff, -1.46 - y, y + 0.55), 0.2); // 袖口：往下張開
  d = blend(d, Math.max(Math.abs(y + 1.37) - 0.04, cuff - 0.018), 0.04); return Math.max(d, -Math.max(cuff + 0.1, y + 1.22)); // 收邊那壹圈；裡面是空的
};
function shell(fn, lo, n, step) { // 把形狀切成三角形：每個有表面經過的小方塊放壹個點，跟旁邊的連起來
  const [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = new Int32Array(D.length).fill(-1), pos = [], idx = [], X = 1, Y = nx, Z = nx * ny; for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) D[i] = fn(lo[0] + l * step, lo[1] + j * step, lo[2] + k * step);
  const C = [0, X, Y, X + Y, Z, X + Z, Y + Z, X + Y + Z], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) { const i = l + j * Y + k * Z; let c = 0, sx = 0, sy = 0, sz = 0; for (const [a, b] of E) { const u = D[i + C[a]], v = D[i + C[b]]; if ((u < 0) === (v < 0)) continue; const t = u / (u - v), p = q => [(q & 1), (q >> 1) & 1, q >> 2], A = p(a), B = p(b); c++; sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; } if (c) { id[i] = pos.length / 3; pos.push(lo[0] + (l + sx / c) * step, lo[1] + (j + sy / c) * step, lo[2] + (k + sz / c) * step); } }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) { const i = l + j * Y + k * Z, s = D[i] < 0; if (s !== D[i + X] < 0) quad(id[i - Y - Z], id[i - Z], id[i], id[i - Y], !s); if (s !== D[i + Y] < 0) quad(id[i - X - Z], id[i - X], id[i], id[i - Z], !s); if (s !== D[i + Z] < 0) quad(id[i - X - Y], id[i - Y], id[i], id[i - X], !s); }
  return { pos: new Float32Array(pos), idx };
}
const hideTex = () => texOf(canvasOf(512, 768, (c, w, h) => { // 正面照著貼：x、y 對到圖上的位置
  const X = x => (x + 1.1) / 2.2 * w, Y = y => (1.65 - y) / 3.3 * h, line = (pts, color, wd, dash = []) => { c.strokeStyle = color; c.lineWidth = wd; c.setLineDash(dash); c.beginPath(); pts.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](X(x), Y(y))); c.stroke(); }, r = seeded(31);
  c.fillStyle = "#6f4541"; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, q = 24 + r() * 70, v = c.createRadialGradient(x, y, 0, x, y, q), k = r() < 0.5 ? "#93625a" : "#3f2321"; v.addColorStop(0, k); v.addColorStop(1, k + "00"); c.globalAlpha = 0.2 + r() * 0.2; c.fillStyle = v; c.fillRect(x - q, y - q, q * 2, q * 2); }
  c.globalAlpha = 1; c.lineCap = "round"; [[-0.27, 0.3, -0.2, -0.36], [0.01, 0.36, 0.0, -0.4], [0.28, 0.28, 0.19, -0.36]].forEach(([a, b, d, e]) => { line([[a, b], [d, e]], "#321816", 7); line([[a + 0.028, b], [d + 0.028, e]], "#a3726a", 3); }); // 手背三道縫線
  c.globalAlpha = 0.7; line([[-0.8, -1.25], [0.8, -1.25]], "#321816", 5); line([[-0.8, -1.3], [0.8, -1.3]], "#b58a7e", 2.5, [9, 7]); line([[-0.6, -0.8], [0.1, -0.9], [0.55, -0.78]], "#43221f", 5); line([[-0.5, -0.95], [-0.05, -1.0]], "#43221f", 4);
}));
function glove() {
  const g = new Group(), hand = new Group(), step = 0.05, S = shell(skin, [-1.25, -1.6, -0.45], [46, 68, 19], step), N = S.pos.length / 3, rest = S.pos, geo = new BufferGeometry(), pos = new Float32Array(rest), uv = new Float32Array(N * 2), who = new Int8Array(N), on = new Float32Array(N), far = new Float32Array(N);
  for (let n = 0; n < N; n++) { const x = rest[n * 3], y = rest[n * 3 + 1], z = rest[n * 3 + 2]; uv[n * 2] = (x + 1.1) / 2.2; uv[n * 2 + 1] = (y + 1.65) / 3.3; let best = 9; FINGER.forEach((f, i) => { const d = seg(x, y, z, f); if (d < best) { best = d; who[n] = i; } }); const f = FINGER[who[n]]; on[n] = 1 - c01((best - 0.03) / 0.15); far[n] = ((x - f.x) * f.dx + (y - f.y) * f.dy) / f.len; }
  geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(S.idx);
  const m = mat("leather", { color: "#ffffff", map: hideTex(), rough: 0.44, repeat: [3, 4.5], side: DoubleSide }); m.bumpScale = 0.7; add(hand, geo, m); hand.rotation.set(-0.1, -0.12, -0.5, "YXZ"); g.add(hand); let was = -1;
  const curl = q => { // 0 張開、1 握起來。由指尖那節往手掌轉回來，圓圓地彎
    if (q === was) return; was = q; for (let n = 0; n < N; n++) { const f = FINGER[who[n]], thumb = who[n] === 4, i = n * 3; let s = far[n] * f.len, u = 0; if (s < -0.12 || !on[n]) { pos[i] = rest[i]; pos[i + 1] = rest[i + 1]; pos[i + 2] = rest[i + 2]; continue; }
      const dx = rest[i] - f.x, dy = rest[i + 1] - f.y; let z = rest[i + 2]; u = dx * f.dy - dy * f.dx; const late = thumb ? c01(q * 1.3 - 0.3) : q; for (const [at, turn] of thumb ? [[0.72, 0.8], [0.34, 0.75], [0.02, 0.5]] : [[0.68, 1.05], [0.38, 1.45], [0.03, 1.25]]) { const J = at * f.len, k = c01((far[n] * f.len - J + 0.11) / 0.22), a = turn * late * on[n] * k * k * (3 - 2 * k), co = Math.cos(a), si = Math.sin(a), d = s - J; s = J + d * co + z * si; z = -d * si + z * co; }
      const pull = thumb ? 0.75 * late * on[n] * c01(far[n] * 1.6) : 0, bx = f.dx + (0.95 - f.dx) * pull, by = f.dy + (0.32 - f.dy) * pull, bl = Math.hypot(bx, by) || 1; pos[i] = f.x + s * bx / bl + u * by / bl; pos[i + 1] = f.y + s * by / bl - u * bx / bl; pos[i + 2] = z; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
  curl(0);
  return { g, r: 1.62, sec: 1.7, act(t) { const q = span(t, 0.1, 0.4), b = span(t, 0.58, 0.92), k = q * q * (3 - 2 * q) * (1 - b * b * (3 - 2 * b)); curl(k * (1 + 0.04 * hop(span(t, 0.4, 0.54)))); hand.rotation.y = -0.12 - 0.75 * k; hand.rotation.z = -0.5 + 0.3 * k; }, still() { curl(0); hand.rotation.set(-0.1, -0.12, -0.5, "YXZ"); } };
}

// ---------- 銅的那樣：搖幾下，裡面那顆慢半拍 ----------
const ringTex = () => texOf(canvasOf(256, 256, c => { const v = c.createRadialGradient(128, 128, 84, 128, 128, 126); v.addColorStop(0, "#fff0"); v.addColorStop(0.72, "#ffffffc0"); v.addColorStop(1, "#fff0"); c.fillStyle = v; c.fillRect(0, 0, 256, 256); }));
function bell() {
  const g = new Group(), body = new Group(), brass = mat("brass", { color: "#c2a24e", rough: 0.27 }), inside = mat("brass", { color: "#5d4a26", rough: 0.5, side: DoubleSide }), dim = mat("brass", { color: "#a08040", rough: 0.36 }), wood = mat("dark", { color: "#5e3d28", rough: 0.36, repeat: [2, 1] });
  add(body, lathe([[0.02, 0.36], [0.28, 0.35], [0.46, 0.29], [0.55, 0.18], [0.58, 0.02], [0.61, -0.3], [0.69, -0.6], [0.81, -0.82], [0.93, -0.93], [0.95, -0.98], [0.9, -1.0]].reverse()), brass); add(body, lathe([[0.9, -1.0], [0.82, -0.93], [0.7, -0.76], [0.6, -0.5], [0.53, -0.2], [0.5, 0.1], [0.3, 0.26], [0.02, 0.29]]), inside);
  [[0.583, 0.0, 0.018], [0.59, -0.08, 0.012], [0.72, -0.66, 0.02], [0.765, -0.74, 0.014]].forEach(([r, y, w]) => add(body, new TorusGeometry(r, w, 8, 56), brass, 0, y, 0, Q)); // 身上的幾道線
  add(body, lathe([[0, 0.34], [0.2, 0.35], [0.21, 0.42], [0.15, 0.46], [0.15, 0.56], [0.19, 0.58]]), dim); add(body, lathe([[0.17, 0.55], [0.22, 0.6], [0.21, 0.66], [0.15, 0.72], [0.15, 0.86], [0.2, 1.06], [0.27, 1.32], [0.28, 1.5], [0.23, 1.68], [0.12, 1.78], [0, 1.79]]), wood); add(body, lathe([[0, 1.76], [0.09, 1.77], [0.1, 1.83], [0.05, 1.87], [0, 1.88]]), dim);
  const tongue = new Group(); tongue.position.y = 0.2; add(tongue, new CylinderGeometry(0.028, 0.028, 0.95, 10), dim, 0, -0.48, 0); add(tongue, new SphereGeometry(0.16, 24, 18), dim, 0, -1.02, 0); body.add(tongue);
  const X0 = -0.34, Z0 = -0.72, hub = new Group(); hub.add(body); const pose = (sw, lag) => { body.rotation.set(X0, 0, Z0 + sw, "ZXY"); const a = Z0 + sw, c = Math.cos(X0); body.position.set(1.2 * Math.sin(a), -1.2 * Math.cos(a) * c, -1.2 * Math.sin(X0)); tongue.rotation.z = lag; }; g.add(hub); hub.position.set(0.74, 0.86, 0);
  const side = new Group(), waves = [0, 1].map(() => { const o = new Mesh(new PlaneGeometry(1, 1), lit(ringTex(), "#ffd98a")); o.renderOrder = 3; o.position.set(-0.35, -0.15, -0.9); side.add(o); return o; }); pose(0, 0);
  return { g, side, sound: "bell", r: 1.6, sec: 1.8, act(t) { const s = span(t, 0.04, 0.98), k = Math.sin(Math.PI * Math.min(1, s * 1.02)) ** 0.6 * (1 - s) ** 0.7, w = s * Math.PI * 6; pose(0.42 * k * Math.sin(w), -0.62 * k * Math.sin(w - 1.1)); waves.forEach((o, i) => { const q = span(t, 0.12 + i * 0.26, 0.52 + i * 0.26); o.scale.setScalar(1.5 + 2.6 * easeOut(q)); o.material.opacity = 0.3 * hop(q); }); }, still() { pose(0, 0); waves.forEach(o => { o.material.opacity = 0; }); } };
}

const MAKE = { torch, glove, bell };
export const THINGS = Object.keys(MAKE), hasThing = id => !!MAKE[id];
export const makeThing = id => (MAKE[id] ? MAKE[id]() : null);
