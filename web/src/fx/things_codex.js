// ================================================================
//  圖鑑收滿送的裝飾，立體的（three.js，12-24，翊文選「丙 混搭」）：展台和畫的框，造型和牠自己的動作。
//    makeDeco(id)  沒有就回 null。回傳 { g 造型, layers 分幾層（展台：back 佩佩後面、front 佩佩前面；框只有壹層）, w、h 小圖多大, cam 從哪裡看, r、sec、act(0～1)、still() 跟 things_3d.js 壹樣 }
//    mood-happy 開心＝馬戲團的鼓（展台）；mood-gopnik 俄國8+9＝拉開的運動外套（框）
//  展廳平常只放照這裡拍下來的小圖（tools/dev/shot/props_bake.cjs），不開立體。改了造型要重拍。
//  每個都有同壹塊牌子：蛙臉加四顆星。展台右邊會被圓鈕蓋住、手機只露出上半，東西放左邊和上面；框的上緣中間會被「拍賣中」蓋住。
// ================================================================
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, Path, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, ExtrudeGeometry } from "three";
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
  // 領子：往兩個上角翻，中間讓給「拍賣中」
  [-1, 1].forEach(k => { const f = pts => poly(pts.map(([x, y]) => [k * x, y])), under = add(g, push(f([[0.26, 2.16], [1.5, 2.16], [1.86, 1.86], [1.02, 1.16], [0.98, 1.5]]), 0.13, 0.04), blue, 0, 0, 0.36); under.name = "collar"; const line = [[1.76, 1.84], [1.05, 1.27], [1.01, 1.53], [0.42, 2.06]].map(([x, y]) => [k * x, y, 0.5]); line.slice(1).forEach((p, i) => add(g, tube([line[i], p], 0.026, 4, 8), white)); });
  add(g, push(poly([[-0.3, 2.16], [0.3, 2.16], [0.9, 1.52], [-0.9, 1.52]]), 0.06, 0.02), mat("felt", { color: "#d8d0bb", repeat: [0.9, 0.9] }), 0, 0, 0.33); // 領口裡面
  // 金鍊：垂在下緣，中間掛牌子
  const link = new TorusGeometry(0.062, 0.021, 8, 18), chain = x => -1.6 - 0.2 * (1 - (x / 1.5) ** 2); for (let i = 0; i <= 30; i++) { const x = -1.5 + i * 0.1, m = add(g, link, brass, x, chain(x), 0.47); m.rotation.set(i % 2 ? 1.1 : 0.25, 0, Math.atan(0.27 * x)); m.scale.set(1.15, 0.85, 1); }
  const plate = mark(0.92); plate.position.set(0, -1.77, 0.5); g.add(plate);
  // 拉鍊頭：掛在右邊拉鍊下面，會晃
  const pull = new Group(); add(g, box(0.17, 0.2, 0.12, 0.03), brass, a - 0.01, -0.98, 0.42); add(pull, new TorusGeometry(0.045, 0.016, 8, 18), brass, 0, -0.03, 0); add(pull, box(0.11, 0.3, 0.045, 0.018), brass, 0, -0.21, 0); pull.position.set(a - 0.01, -1.0, 0.5); g.add(pull);
  const pose = v => { pull.rotation.z = v; }; return { g, layers: { "": g }, w: 400, h: 440, cam: { at: [0, 0, 0], from: [0, 0, 44], see: 4 }, r: 2.3, sec: 1.2, act(t) { pose(0.75 * Math.sin(t * Math.PI * 5) * (1 - t) ** 1.2); }, still() { pose(0); } };
}

const MAKE = { "mood-happy": drum, "mood-gopnik": jacket };
export const DECOS = Object.keys(MAKE), makeDeco = id => (MAKE[id] ? MAKE[id]() : null);
