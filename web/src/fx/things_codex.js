// ================================================================
//  圖鑑收滿送的裝飾，立體的（three.js，12-24，翊文選「丙 混搭」）：展台和畫的框，造型和牠自己的動作。
//    makeDeco(id)  沒有就回 null。回傳 { g 造型, layers 分幾層（展台：back 佩佩後面、front 佩佩前面；框只有壹層）, w、h 小圖多大, cam 從哪裡看, r、sec、act(0～1)、still() 跟 things_3d.js 壹樣 }
//    mood-happy 開心＝馬戲團的鼓（展台）；mood-angry 生氣＝黑色的火山石（展台）；mood-sad 傷心＝下雨天的窗戶（框）；mood-gopnik 俄國8+9＝拉開的運動外套（框）
//  展廳平常只放照這裡拍下來的小圖（tools/dev/shot/props_bake.cjs），不開立體。改了造型要重拍。
//  每個都有同壹塊牌子：蛙臉加四顆星。展台右邊會被圓鈕蓋住、手機只露出上半，東西放左邊和上面；框的上緣中間會被「拍賣中」蓋住。
// ================================================================
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DodecahedronGeometry, DoubleSide, Group, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, ExtrudeGeometry } from "three";
import { canvasOf, seeded, texOf } from "./gl_stage.js";
import { mat } from "./gl_mats.js";
import { kit } from "./things_3d.js";

const { add, lathe, box } = kit, Q = Math.PI / 2, tube = (pts, r, n = 40, m = 10) => new TubeGeometry(new CatmullRomCurve3(pts.map(p => new Vector3(...p))), n, r, m);
const push = (s, depth, bevel = 0.04, seg = 4) => { const e = new ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 24 }); e.translate(0, 0, bevel); return e; };
const poly = pts => { const s = new Shape(); pts.forEach(([x, y], i) => s[i ? "lineTo" : "moveTo"](x, y)); s.closePath(); return s; };

// ---------- 牌子：綠底、金邊，圓圓的蛙臉，下面四顆星 ----------
const markTex = () => texOf(canvasOf(344, 192, (c, w, h) => {
  const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "#ffe9a6"); v.addColorStop(0.55, "#e2ae4c"); v.addColorStop(1, "#b07a2a"); c.fillStyle = v; c.fillRect(0, 0, w, h);
  c.translate(w / 2, h / 2); c.scale(4, 4); const dot = (x, y, a, b, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
  dot(-11, -13, 8.4, 8.4, "#46290d"); dot(11, -13, 8.4, 8.4, "#46290d"); dot(0, -3.5, 22, 12, "#46290d"); dot(-11, -13, 3.6, 3.6, "#fff0b8"); dot(11, -13, 3.6, 3.6, "#fff0b8"); c.strokeStyle = "#fff0b8"; c.lineWidth = 2.8; c.lineCap = "round"; c.beginPath(); c.moveTo(-9, -2); c.quadraticCurveTo(0, 5, 9, -2); c.stroke();
  [-28, -9.5, 9.5, 28].forEach(x => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI * (i / 5 - 0.5), r = i % 2 ? 3.4 : 7.4; c.lineTo(x + r * Math.cos(a), 16 + r * Math.sin(a)); } c.closePath(); c.fillStyle = "#fff6d0"; c.strokeStyle = "#5b3b12"; c.lineWidth = 1.8; c.fill(); c.stroke(); });
}));
function mark(w = 0.72) { // w：多寬。原點在正中間，背面貼著東西
  const g = new Group(), h = w * 0.62, gold = mat("brass", { color: "#d9a441", rough: 0.3 }); add(g, box(w, h, 0.07, 0.03), mat("enamel", { color: "#23563c", rough: 0.4 }), 0, 0, 0.03); add(g, box(w * 0.9, h * 0.84, 0.05, 0.022), gold, 0, 0, 0.075);
  add(g, new PlaneGeometry(w * 0.82, h * 0.74), new MeshStandardMaterial({ map: markTex(), roughness: 0.5, metalness: 0.15 }), 0, 0, 0.103); return g;
}

// ---------- 開心：馬戲團的鼓 ----------
const stripes = () => texOf(canvasOf(1024, 256, (c, w, h) => { // 奶油白和藍綠，壹圈各八條；舊舊的，邊上壹點點髒
  const n = 16, r = seeded(8); for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? "#2a8f98" : "#f6ead0"; c.fillRect(i * w / n, 0, w / n + 1, h); c.fillStyle = "#1c3f3c30"; c.fillRect(i * w / n, 0, 3, h); }
  const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "#3a1c0a70"); v.addColorStop(0.3, "#3a1c0a00"); v.addColorStop(0.75, "#3a1c0a00"); v.addColorStop(1, "#3a1c0a60"); c.fillStyle = v; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.1; for (let i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? "#5a3a1c" : "#fff"; c.fillRect(r() * w, r() * h, 2 + r() * 30, 1 + r() * 2); }
}));
function waves(R, top, low, dip, n) { // 鼓邊垂下來的波浪布：圓圓的壹片壹片
  const M = n * 14, pos = [], uv = [], idx = []; for (let i = 0; i <= M; i++) { const a = i / M * Math.PI * 2, f = Math.abs(Math.sin(i / 14 * Math.PI)), y = low - dip * f ** 0.62; [[R, top], [R + 0.03, (top + y) / 2], [R + 0.055, y]].forEach(([q, h], j) => { pos.push(Math.sin(a) * q, h, Math.cos(a) * q); uv.push(i / 14, j / 2); }); }
  for (let i = 0; i < M; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function balloon(color, k) {
  const g = new Group(), m = new MeshStandardMaterial({ color, roughness: 0.22, emissive: color, emissiveIntensity: 0.12 }), b = add(g, lathe(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI, y = -Math.cos(a); return [0.27 * Math.sin(a) * (1 + 0.1 * y) ** 1.2, y < 0 ? y * 0.37 + 0.02 : y * 0.31 + 0.02]; })), m); b.scale.setScalar(k);
  add(g, new CylinderGeometry(0.012, 0.05, 0.07, 12), m, 0, -0.37 * k, 0); return g;
}
function drum() {
  const back = new Group(), front = new Group(), R = 1.09, H = 1.2, low = 0.2, gold = mat("brass", { color: "#e8b13e", rough: 0.34 }), yellow = mat("velvet", { color: "#e9b02f", repeat: [1, 0.5], side: DoubleSide }), side = stripes();
  const body = add(back, new CylinderGeometry(R, R + 0.02, H - low, 72, 1, true), mat("clay", { color: "#ffffff", map: side, rough: 0.6 }), 0, (H + low) / 2, 0); body.rotation.y = Math.PI / 16;
  add(back, new CylinderGeometry(R - 0.02, R - 0.02, 0.05, 72), mat("velvet", { color: "#c4483c", repeat: [0.9, 0.9] }), 0, H - 0.02, 0); add(back, new TorusGeometry(R, 0.055, 14, 90), gold, 0, H, 0, Q); add(back, new TorusGeometry(R - 0.1, 0.018, 10, 90), gold, 0, H + 0.008, 0, Q); add(back, new TorusGeometry(R + 0.02, 0.06, 14, 90), gold, 0, low, 0, Q);
  const N = 14; add(back, waves(R + 0.035, H - 0.02, H - 0.2, 0.17, N), yellow); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; add(back, new SphereGeometry(0.045, 18, 12), mat("clay", { color: "#fff4d2", rough: 0.3 }), Math.sin(a) * (R + 0.09), H - 0.215, Math.cos(a) * (R + 0.09)); }
  const plate = mark(0.8); plate.position.set(0, 0.93, R + 0.09); plate.rotation.x = -0.12; back.add(plate);
  // 氣球綁在左後面，兩個，跟佩佩錯開
  const tie = new Vector3(-0.86, H - 0.02, -0.42), all = [["#ef6a58", -0.93, 2.16, -0.35, 1.12], ["#69b8e0", -1.17, 1.62, -0.2, 1.02]].map(([color, x, y, z, k]) => { const p = new Group(), top = new Vector3(x, y - 0.4 * k, z).sub(tie), b = balloon(color, k); p.position.copy(tie); b.position.set(x, y, z).sub(tie); p.add(b); add(p, tube([[0, 0, 0], [top.x * 0.2 + 0.05, top.y * 0.45, top.z * 0.5], top.toArray()], 0.011, 24, 6), mat("linen", { color: "#e9dcbc" })); back.add(p); return p; });
  const pose = v => all.forEach((p, i) => { p.rotation.z = v * (i ? 0.13 : 0.1); p.rotation.x = v * 0.03; }), g = new Group(); g.add(back, front);
  return { g, layers: { back, front }, w: 420, h: 460, cam: { at: [0, 1.35, 0], from: [0, 3.1, 8.2], see: 2.9 }, r: 1.6, sec: 1.4, act(t) { pose(Math.sin(t * Math.PI * 4) * (1 - t) ** 1.3); }, still() { pose(0); } };
}

// ---------- 俄國8+9：拉開的深藍運動外套，畫在中間 ----------
// 單位：100 像素＝1。整張 4×4.4，中間的洞 2.4×2.8（跟寶箱那套的框壹樣）
function jacket() {
  const g = new Group(), W = 1.94, H = 2.13, a = 1.2, b = 1.4, blue = mat("felt", { color: "#2c4a86", repeat: [0.9, 0.9] }), deep = mat("felt", { color: "#1d3262", repeat: [0.9, 0.9] }), white = mat("linen", { color: "#f7f2e4", repeat: [2, 2] }), brass = mat("brass", { color: "#e6b34a", rough: 0.26 });
  const s = new Shape(), q = 0.34; s.moveTo(-W + q, -H); s.lineTo(W - q, -H); s.quadraticCurveTo(W, -H, W, -H + q); s.lineTo(W, H - q); s.quadraticCurveTo(W, H, W - q, H); s.lineTo(-W + q, H); s.quadraticCurveTo(-W, H, -W, H - q); s.lineTo(-W, -H + q); s.quadraticCurveTo(-W, -H, -W + q, -H);
  const o = new Path(); [[-a - 0.1, -b - 0.1], [-a - 0.1, b + 0.1], [a + 0.1, b + 0.1], [a + 0.1, -b - 0.1]].forEach(([x, y], i) => o[i ? "lineTo" : "moveTo"](x, y)); o.closePath(); s.holes.push(o); const cloth = push(s, 0.34, 0.1, 6); add(g, cloth, blue); // 厚厚的，邊邊是圓的（圓邊會往洞裡長 0.1，所以洞先挖大一點）
  [-1, 1].forEach(k => { [1.56, 1.74].forEach(x => add(g, box(0.085, H * 2 - 0.42, 0.05, 0.02), white, k * x, -0.02, 0.35)); }); // 兩條白線
  // 下緣：鬆緊的壹圈，直直的壹條壹條
  for (let i = 0; i < 37; i++) add(g, box(0.085, 0.36, 0.11, 0.03), deep, -1.8 + i * 0.1, -1.92, 0.34);
  // 拉鍊：拉開了，齒貼著畫的兩邊
  [-1, 1].forEach(k => { add(g, box(0.09, b * 2 + 0.1, 0.05, 0.015), deep, k * (a + 0.055), 0, 0.33); for (let i = 0; i < 34; i++) add(g, box(0.085, 0.045, 0.05, 0.012), brass, k * (a + 0.01), -b + 0.05 + i * 0.0825, 0.37); });
  // 領子：上面開得最寬，往下收成倒過來的三角形，尖端停在畫的上緣中間；兩片領子貼著開口往中間靠
  add(g, push(poly([[-0.84, 2.17], [0.84, 2.17], [0, 1.44]]), 0.06, 0.02), mat("felt", { color: "#e6dfca", repeat: [0.9, 0.9] }), 0, 0, 0.33); // 領口裡面
  [-1, 1].forEach(k => { const f = pts => pts.map(([x, y]) => [k * x, y]); add(g, push(poly(f([[0.76, 2.17], [0.02, 1.52], [0.05, 1.27], [0.3, 1.2], [1.38, 2.05], [1.38, 2.17]])), 0.14, 0.04), blue, 0, 0, 0.37);
    const line = f([[1.27, 2.09], [0.28, 1.31], [0.1, 1.36]]).map(p => [...p, 0.52]); line.slice(1).forEach((p, i) => add(g, tube([line[i], p], 0.03, 4, 8), white)); line.slice(1).forEach(p => add(g, new SphereGeometry(0.03, 10, 8), white, ...p)); });
  // 金鍊：垂在下緣，中間掛牌子
  const link = new TorusGeometry(0.062, 0.021, 8, 18), chain = x => -1.6 - 0.2 * (1 - (x / 1.5) ** 2); for (let i = 0; i <= 30; i++) { const x = -1.5 + i * 0.1, m = add(g, link, brass, x, chain(x), 0.47); m.rotation.set(i % 2 ? 1.1 : 0.25, 0, Math.atan(0.27 * x)); m.scale.set(1.15, 0.85, 1); }
  const plate = mark(0.92); plate.position.set(0, -1.77, 0.5); g.add(plate);
  // 拉鍊頭：掛在右邊拉鍊下面，會晃
  const pull = new Group(); add(g, box(0.17, 0.2, 0.12, 0.03), brass, a - 0.01, -0.98, 0.42); add(pull, new TorusGeometry(0.045, 0.016, 8, 18), brass, 0, -0.03, 0); add(pull, box(0.11, 0.3, 0.045, 0.018), brass, 0, -0.21, 0); pull.position.set(a - 0.01, -1.0, 0.5); g.add(pull);
  const pose = v => { pull.rotation.z = v; }; return { g, layers: { "": g }, w: 400, h: 440, cam: { at: [0, 0, 0], from: [0, 0, 44], see: 4 }, r: 2.3, sec: 1.2, act(t) { pose(0.75 * Math.sin(t * Math.PI * 5) * (1 - t) ** 1.2); }, still() { pose(0); } };
}

// ---------- 生氣：黑色的火山石 ----------
function volcano() {
  const back = new Group(), front = new Group(), H = 1.2, low = 0.16, r = seeded(31), cuts = [[9, 0.05, 0.16, 1.03, 0.05], [13, 0.34, 0.3, 1.0, 0.06], [11, -0.22, 0.14, 1.17, 0.07]].flatMap(([n, p, q, d, e]) => Array.from({ length: n }, () => 0).map((_, i) => ({ a: (i + 0.75 * r()) / n * Math.PI * 2, p: p + q * r(), d: d + e * r() }))); // 石頭是拿平面壹刀壹刀切出來的，邊角才會利
  const wide = (a, y) => cuts.reduce((m, c) => { const k = Math.cos(a - c.a); return k < 0.2 ? m : Math.min(m, (c.d + (H - y) * Math.sin(c.p) * 1.1) / k); }, 1.32), at = (a, y, up = 0) => { const q = wide(a, y) + up; return new Vector3(Math.sin(a) * q, y, Math.cos(a) * q); };
  const grid = (M, N, point) => { const pos = [], uv = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { pos.push(...point(i / M, j / N).toArray()); uv.push(i / M * 5, j / N * 1.4); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  add(back, grid(220, 26, (u, v) => at(u * Math.PI * 2, low + v * (H - low))), mat("leather", { color: "#3f3c46", rough: 0.9, repeat: [1.6, 1.2], flatShading: true, metalness: 0 }));
  add(back, grid(220, 5, (u, v) => { const a = u * Math.PI * 2, p = at(a, H); return new Vector3(p.x * (1 - v * 0.999), H + Math.min(v * 0.22, 0.03), p.z * (1 - v * 0.999)); }), mat("leather", { color: "#817f8b", rough: 0.95, repeat: [1, 1] })); // 上面淺壹點：黑佩佩站上去才分得開
  [[-1.02, 0.3, 0.72, 0.24], [1.06, 0.29, 0.6, 0.22], [-0.52, 0.27, 1.16, 0.2], [0.62, 0.26, 1.12, 0.17], [1.24, 0.24, 0.1, 0.15]].forEach(([x, y, z, s], i) => add(back, new DodecahedronGeometry(s), mat("leather", { color: "#4a4751", rough: 0.92, flatShading: true }), x, y, z, i, i * 2, i * 0.7)); // 腳邊幾塊碎石
  // 裂縫：從上面的邊緣往下，越往下越細；外圈橘紅、中間亮黃
  const hot = [["#c8330c", 1.9, 0.008], ["#ff7a1c", 1.15, 0.014], ["#ffe08a", 0.45, 0.02]].map(([color, k, up]) => ({ m: new MeshBasicMaterial({ color, side: DoubleSide }), base: new Color(color), k, up })), crack = (a0, y1, w, sway) => { const L = 9, r2 = seeded(Math.round(a0 * 100) + 700), pts = Array.from({ length: L + 1 }, (_, i) => [a0 + (i % 2 ? 1 : -1) * sway * (0.55 + 0.6 * r2()) * Math.min(1, i), H + 0.004 - (H - y1) * (i / L), w * (1 - 0.8 * i / L)]);
    hot.forEach(h => add(back, grid(L * 6, 1, (u, v) => { const x = u * L, i = Math.min(L - 1, Math.floor(x)), q = x - i, [a, y, n] = pts[i].map((s, j) => s + (pts[i + 1][j] - s) * q); return at(a + (v - 0.5) * n * h.k, y, h.up); }), h.m));
    hot.forEach(h => add(back, grid(8, 1, (u, v) => { const p = at(a0 - sway * 0.3 * u * 3 + (v - 0.5) * w * h.k * (1 - 0.7 * u), H), s = 1 - 0.3 * u; return new Vector3(p.x * s, H + 0.035 + h.up, p.z * s); }), h.m)); };
  crack(-0.66, 0.3, 0.1, 0.075); crack(0.68, 0.26, 0.11, 0.085); crack(-1.32, 0.5, 0.08, 0.07); crack(1.36, 0.45, 0.08, 0.07); crack(-0.33, 0.24, 0.05, 0.05);
  const plate = mark(0.8); plate.position.set(0.02, 0.8, wide(0, 0.8) + 0.03); plate.rotation.x = -0.16; back.add(plate);
  // 小火：左邊壹大壹小、右後面壹個，都在石頭的寬度裡；煙只在左邊
  const tongue = (s, lift) => { const q = new Shape(), P = (x, y) => [x * s, y * s + lift]; q.moveTo(...P(0, 0)); q.bezierCurveTo(...P(0.3, 0), ...P(0.34, 0.24), ...P(0.24, 0.42)); q.bezierCurveTo(...P(0.22, 0.34), ...P(0.17, 0.32), ...P(0.14, 0.34)); q.bezierCurveTo(...P(0.17, 0.52), ...P(0.05, 0.62), ...P(-0.02, 0.8)); q.bezierCurveTo(...P(-0.02, 0.62), ...P(-0.12, 0.52), ...P(-0.13, 0.36)); q.bezierCurveTo(...P(-0.17, 0.38), ...P(-0.2, 0.44), ...P(-0.2, 0.5)); q.bezierCurveTo(...P(-0.32, 0.28), ...P(-0.3, 0), ...P(0, 0)); return q; };
  const flame = (x, z, k, side) => { const f = new Group(); [["#e23a14", 1, 0, 0], ["#ff9122", 0.7, 0.03, 0.05], ["#ffe58c", 0.4, 0.05, 0.1]].forEach(([color, s, lift, z1]) => add(f, push(tongue(s, lift), 0.1, 0.03), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.7, side: DoubleSide }), 0, 0, z1).castShadow = false); f.position.set(x, H - 0.02, z); f.scale.set(k * side, k, k); f.rotation.x = -0.12; back.add(f); return f; };
  const fires = [flame(-0.82, -0.34, 0.95, 1), flame(-0.5, -0.66, 0.66, -1), flame(0.8, -0.46, 0.7, -1)], fog = new MeshStandardMaterial({ color: "#b9b3b4", roughness: 1, emissive: "#8d8688", emissiveIntensity: 0.25 });
  const puffs = new Group(); [[-1.12, 2.2, 0.15], [-0.94, 2.27, 0.19], [-0.78, 2.19, 0.13], [-1.2, 1.88, 0.1], [-1.07, 1.91, 0.12]].forEach(([x, y, s]) => add(puffs, new SphereGeometry(s, 24, 16), fog, x, y, -0.5).scale.set(1.15, 0.86, 0.8)); back.add(puffs);
  const g = new Group(); g.add(back, front); const pose = v => { hot.forEach(h => h.m.color.copy(h.base).multiplyScalar(1 + v)); fires.forEach((f, i) => { f.scale.y = Math.abs(f.scale.x) * (1 + v * 0.35 * (i % 2 ? 0.7 : 1)); }); };
  return { g, layers: { back, front }, w: 420, h: 460, cam: { at: [0, 1.35, 0], from: [0, 3.1, 8.2], see: 2.9 }, r: 1.6, sec: 1.3, act(t) { pose(t < 0.35 ? 0.9 * Math.sin(t / 0.35 * Q) : t < 0.7 ? 0.9 - 1.4 * (t - 0.35) / 0.35 : -0.5 + 0.5 * (t - 0.7) / 0.3); }, still() { pose(0); } };
}

// ---------- 傷心：下雨天的窗戶 ----------
function rainy() {
  const g = new Group(), a = 1.2, b = 1.4, wood = mat("clay", { color: "#8fb0da", rough: 0.5 }), dark = mat("clay", { color: "#24344f", rough: 0.7 }), curtain = mat("felt", { color: "#5f86dc", repeat: [0.6, 0.6], side: DoubleSide });
  const ring = (x1, y0, y1, x2, y2, y3, z, m, d) => { const s = poly([[-x1, y0], [x1, y0], [x1, y1], [-x1, y1]]), o = new Path(); [[-x2, y2], [-x2, y3], [x2, y3], [x2, y2]].forEach(([x, y], i) => o[i ? "lineTo" : "moveTo"](x, y)); o.closePath(); s.holes.push(o); return add(g, push(s, d, 0.02), m, 0, 0, z); };
  ring(1.9, -2.08, 2.1, a + 0.02, -b - 0.02, b + 0.02, 0, dark, 0.12); ring(1.85, -1.7, 2.02, 1.7, -1.55, 1.9, 0.1, wood, 0.16); ring(a + 0.16, -b - 0.16, b + 0.16, a + 0.02, -b - 0.02, b + 0.02, 0.1, wood, 0.16); // 深色的底、外面壹圈、貼著畫的壹圈
  const glass = texOf(canvasOf(64, 512, (c, w, h) => { const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "#5f7ea3"); v.addColorStop(1, "#33506f"); c.fillStyle = v; c.fillRect(0, 0, w, h); const r = seeded(4); c.strokeStyle = "#cfe6ff55"; c.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 22 + r() * 26); c.stroke(); } }));
  [-1, 1].forEach(k => add(g, new PlaneGeometry(0.36, 3.5), new MeshStandardMaterial({ map: glass, roughness: 0.25, emissive: "#ffffff", emissiveMap: glass, emissiveIntensity: 0.35 }), k * 1.53, 0.1, 0.135));
  // 窗台：寬寬的壹塊，往前凸
  add(g, box(3.94, 0.2, 0.62, 0.05), wood, 0, -1.6, 0.34); add(g, box(3.72, 0.3, 0.36, 0.04), mat("clay", { color: "#6385b4", rough: 0.6 }), 0, -1.86, 0.24);
  // 窗簾：上面壹條短的、兩邊各壹片，綁起來往外收
  const cloth = (point, M = 60, N = 40) => { const pos = [], uv = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { pos.push(...point(i / M, j / N)); uv.push(i / M * 2, j / N * 2); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const p = i * (N + 1) + j, q = p + N + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); } const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(idx); geo.computeVertexNormals(); return add(g, geo, curtain); };
  [-1, 1].forEach(k => { const span1 = v => (v < 0.68 ? 0.74 - 0.44 * (v / 0.68) ** 1.6 : 0.3 + 0.2 * ((v - 0.68) / 0.32) ** 0.7); cloth((u, v) => [k * (1.96 - (k > 0 ? u : 1 - u) * span1(v)), 2.0 - v * 2.05 - 0.05 * Math.sin(u * 9) * v, 0.44 + 0.055 * Math.sin(u * Math.PI * 7) * (1 - 0.3 * v)]); add(g, new TorusGeometry(0.17, 0.035, 10, 30), mat("brass", { color: "#e2b04a" }), k * 1.81, 0.6, 0.46, Q).scale.set(1, 0.65, 1); });
  cloth((u, v) => { const x = (u - 0.5) * 3.94; return [x, 2.14 - v * (0.36 + 0.07 * Math.abs(Math.sin(u * Math.PI * 7))), 0.56 + 0.05 * Math.sin(u * Math.PI * 21) * (0.3 + v)]; }, 160, 10).castShadow = false; add(g, new CylinderGeometry(0.05, 0.05, 3.9, 16), mat("brass", { color: "#c99a45" }), 0, 2.12, 0.6, 0, 0, Q);
  // 水滴：大大的，左邊玻璃上四顆、右邊壹顆；最下面那顆會滑下去
  const wet = new MeshStandardMaterial({ color: "#bfe6ff", roughness: 0.06, emissive: "#5fb4ee", emissiveIntensity: 0.55 }), drop = (x, y, k) => { const d = add(g, lathe(Array.from({ length: 25 }, (_, i) => { const u = i / 24; return [0.13 * Math.sin(Math.PI * u ** 0.6) * (1 - 0.35 * u), 0.36 * u - 0.12]; })), wet, x, y, 0.3); d.scale.set(k, k, k * 0.6); add(d, new SphereGeometry(0.03, 10, 8), new MeshBasicMaterial({ color: "#ffffff" }), -0.05, 0.02, 0.11); return d; };
  drop(-1.52, -0.25, 1.15); drop(-1.24, 0.35, 0.95); drop(-1.63, -1.12, 1); drop(1.24, 0.1, 0.95); const slip = drop(-1.33, -0.72, 1.3);
  // 收起來的紅傘：靠在右邊，尖的朝上，勾勾在窗台下面
  const um = new Group(), red = mat("velvet", { color: "#e0455a", repeat: [1, 1], rough: 0.7 }), fold = lathe(Array.from({ length: 41 }, (_, i) => { const u = i / 40; return [0.02 + 0.21 * u ** 0.8 * (u > 0.93 ? 1 - (u - 0.93) * 6 : 1), 1.0 - 1.9 * u]; })), p = fold.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), s = 1 + 0.2 * Math.cos(Math.atan2(x, z) * 7 + y * 1.6); p.setX(i, x * s); p.setZ(i, z * s); } fold.computeVertexNormals();
  add(um, fold, red); add(um, new CylinderGeometry(0.022, 0.03, 0.2, 10), mat("brass"), 0, 1.06, 0); add(um, new TorusGeometry(0.175, 0.028, 8, 30), mat("velvet", { color: "#a32338" }), 0, -0.32, 0, Q); add(um, new CylinderGeometry(0.032, 0.032, 0.62, 12), mat("dark", { color: "#7a4a2c" }), 0, -1.1, 0); add(um, new TorusGeometry(0.1, 0.034, 10, 24, Math.PI), mat("dark", { color: "#7a4a2c" }), 0.1, -1.4, 0, Math.PI); um.position.set(1.6, -0.42, 0.72); um.rotation.z = 0.045; g.add(um);
  const plate = mark(0.92); plate.position.set(0, -1.74, 0.68); g.add(plate);
  const pose = v => { slip.position.y = -0.72 - v * 0.72; slip.scale.setScalar(1.3 * (v > 0.8 ? 1 - (v - 0.8) * 5 : 1) + 0.001); slip.scale.z *= 0.6; };
  return { g, layers: { "": g }, w: 400, h: 440, cam: { at: [0, 0, 0], from: [0, 0, 44], see: 4 }, r: 2.3, sec: 1.4, act(t) { pose(t < 0.7 ? (t / 0.7) ** 2 : 0); if (t >= 0.7) { slip.scale.multiplyScalar(Math.min(1, (t - 0.7) / 0.25) + 0.001); } }, still() { pose(0); } };
}

const MAKE = { "mood-angry": volcano, "mood-sad": rainy,  "mood-happy": drum, "mood-gopnik": jacket };
export const DECOS = Object.keys(MAKE), makeDeco = id => (MAKE[id] ? MAKE[id]() : null);
