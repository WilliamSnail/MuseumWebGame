// ================================================================
//  布包裡展廳用的東西，立體的（three.js，12-25）：寶箱展台、雕花的框、帽子的料。造型和牠自己的動作。
//    prizeReady(id)  要用的圖先讀好（框的雕花照平面圖浮出來）；讀不到也能畫，只是沒有雕花
//    makePrize(id)   沒有就回 null。回傳的跟 things_3d.js 的 makeThing 壹樣，多 tilt 往前斜多少（從稍微上面看得到箱子裡面）
//      chest-gold／silver／copper  寶箱展台：蓋子打開，金幣跳壹下。還有 layers、w、h、cam：展廳的小圖照這裡拍（tools/dev/shot/props_bake.cjs），改了造型要重拍
//      orn-gold／silver／copper    雕花的框：壹道光斜斜掃過去
//      mats                        兩塊帽布、壹顆帽扣：帽扣彈起來翻兩圈
//  金、銀、舊銅只換材質，造型和動作是同壹份。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Path, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { canvasOf, hop, seeded, texOf } from "./gl_stage.js";
import { mat } from "./gl_mats.js";
import { puffTex } from "./gl_props.js";
import { c01, kit, span } from "./things_3d.js";

const { add, lathe, box } = kit, Q = Math.PI / 2, smooth = t => t * t * (3 - 2 * t);
const slab = (s, d, b = 0.02) => { const e = new ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 24 }); e.translate(0, 0, -(d - b * 2) / 2); return e; };
const shine = (color, w, h = w) => { const o = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: puffTex(), color, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, blending: AdditiveBlending })); o.renderOrder = 5; return o; };
// 不會各自動的零件，同壹種材質的併成壹個：零件七八十個，壹個壹個畫手機會慢
function fuse(g) {
  const by = new Map(); g.updateMatrixWorld(true); const back = new Matrix4().copy(g.matrixWorld).invert(), at = new Matrix4(), list = [];
  g.traverse(o => { if (o.isMesh && !o.isInstancedMesh) list.push(o); });
  for (const o of list) { const k = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); k.applyMatrix4(at.multiplyMatrices(back, o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(k); o.removeFromParent(); }
  for (const [m, all] of by) {
    const n = all.reduce((s, k) => s + k.attributes.position.count, 0), out = new BufferGeometry(); for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]]) { const a = new Float32Array(n * size); let i = 0; for (const k of all) { a.set(k.attributes[name].array, i); i += k.attributes[name].array.length; } out.setAttribute(name, new BufferAttribute(a, size)); }
    const o = new Mesh(out, m); o.castShadow = o.receiveShadow = true; g.add(o);
  }
  return g;
}

// ---------- 三種金屬：只有這裡不壹樣 ----------
const METAL = {
  gold: { color: "#f3bd48", rough: 0.24, wood: "#7d5638", cloth: "#7a1c2a", side: "#a87a34", light: "#fff0c0" },
  silver: { color: "#c6cbd2", rough: 0.24, wood: "#54453c", cloth: "#22365e", side: "#7f8a9c", light: "#eef5ff" },
  copper: { color: "#9c6c4c", rough: 0.48, wood: "#5f4a3a", cloth: "#2e4a3c", side: "#7a4c34", light: "#ffdcbc" },
};

// 銀的：房間的窗是藍的、燈是黃的，照上去會變粉藍或米色；畫完再把顏色收成灰白，亮暗不動
const pale = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", () => "outgoingLight = mix(outgoingLight, dot(outgoingLight, vec3(0.3, 0.5, 0.2)) * vec3(0.97, 0.995, 1.04), 0.88);\n#include <opaque_fragment>"); }; return m; };

// ---------- 寶箱展台：蓋子往後翻，佩佩蹲在裡面。後面那層＝蓋子、內襯、金幣；前面那層＝前面的板子 ----------
const OPEN = -2.12;
function chest(k) {
  const c = METAL[k], back = new Group(), front = new Group(), rear = new Group(), W = 2.5, H = 1.26, D = 1.36, t = 0.1;
  const wood = mat("wood", { color: c.wood, repeat: [0.5, 1.1] }), woodV = mat("wood", { color: c.wood, repeat: [0.8, 1] }), brass = mat("brass", { color: c.color, rough: c.rough, metalness: 0.8, bumpMap: null }), metal = k === "silver" ? pale(brass) : brass, cloth = mat("velvet", { color: c.cloth, repeat: [0.23, 0.23], side: DoubleSide }), hole = mat("dark", { color: "#140a06" });
  const nail = (g, x, y, z, r = 0.034) => add(g, new SphereGeometry(r, 12, 8), metal, x, y, z);
  // 箱身
  add(front, box(W, H, t), wood, 0, H / 2, D / 2);
  add(rear, box(W, H, t), wood, 0, H / 2, -D / 2); [-1, 1].forEach(s => add(rear, box(D, H, t), woodV, s * (W / 2 - t / 2), H / 2, 0, 0, Q));
  add(rear, box(W - t, t, D), cloth, 0, 0.64, 0); add(rear, box(W - t * 2, H, 0.02, 0.004), cloth, 0, H / 2, -D / 2 + t * 0.7); [-1, 1].forEach(s => add(rear, box(D - t, H, 0.02, 0.004), cloth, s * (W / 2 - t * 1.2), H / 2, 0, 0, Q));
  // 前面的銅條：上下兩條、左右兩條、四個包角、鎖
  const zf = D / 2 + t / 2 + 0.012;
  add(front, box(W + 0.05, 0.15, 0.17), metal, 0, H - 0.06, D / 2 + 0.01); add(front, box(W + 0.05, 0.13, 0.17), metal, 0, 0.065, D / 2 + 0.01);
  [-1, 1].forEach(s => {
    add(front, box(0.17, H - 0.1, 0.05), metal, s * (W / 2 - 0.07), H / 2, zf); add(front, box(0.14, H - 0.1, 0.045), metal, s * 0.72, H / 2, zf);
    [0.36, 0.62, 0.9].forEach(y => { nail(front, s * (W / 2 - 0.07), y, zf + 0.03); nail(front, s * 0.72, y, zf + 0.03); });
    const e = new Shape(); e.moveTo(0, 0); e.lineTo(0.42, 0); e.quadraticCurveTo(0.36, 0.34, 0, 0.42); e.closePath(); add(front, slab(e, 0.07), metal, s * (W / 2 + 0.03), 0, zf + 0.02, 0, s > 0 ? Math.PI : 0); nail(front, s * (W / 2 - 0.1), 0.13, zf + 0.07, 0.042);
    add(rear, box(D + 0.1, 0.15, 0.05), metal, s * (W / 2 + 0.005), H - 0.06, 0, 0, Q); add(rear, box(D + 0.1, 0.13, 0.05), metal, s * (W / 2 + 0.005), 0.065, 0, 0, Q);
    [1, -1].forEach(d => { add(rear, slab(e, 0.05), metal, s * (W / 2 + 0.02), 0, d * (D / 2 + 0.05), 0, d * Q); nail(rear, s * (W / 2 + 0.05), 0.13, d * (D / 2 - 0.07), 0.042); }); // 包角繞到側面
  });
  [-1.0, -0.46, 0.46, 1.0].forEach(x => nail(front, x, H - 0.06, zf + 0.055));
  const p = new Shape(); p.moveTo(-0.23, 0.22); p.lineTo(0.23, 0.22); p.lineTo(0.23, -0.1); p.quadraticCurveTo(0.21, -0.31, 0, -0.38); p.quadraticCurveTo(-0.21, -0.31, -0.23, -0.1); p.closePath();
  add(front, slab(p, 0.1, 0.03), metal, 0, 0.88, zf + 0.06); add(front, new CylinderGeometry(0.062, 0.062, 0.03, 24), hole, 0, 0.88, zf + 0.12, Q); add(front, box(0.055, 0.17, 0.03, 0.006), hole, 0, 0.79, zf + 0.12); [[-0.16, 1.02], [0.16, 1.02]].forEach(([x, y]) => nail(front, x, y, zf + 0.12, 0.026));
  // 蓋子：半圓的筒，往後翻
  const lid = new Group(), R = D / 2 + t / 2, half = (r0, r1) => { const s = new Shape(); s.absarc(0, 0, r1, 0, Math.PI, false); s.lineTo(-r0, 0); const q = 30; for (let i = 0; i <= q; i++) { const a = Math.PI * (1 - i / q); s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); } s.closePath(); return s; };
  const ring = (r0, r1, w, x, m) => add(lid, slab(half(r0, r1), w, 0.012), m, x, m === metal ? -0.014 : 0, R, 0, Q); // 銅的低壹點點：跟木頭的切面同壹個高度會閃
  { const o = ring(R - 0.08, R, W, 0, wood), a = o.geometry.attributes, p = a.position; for (let i = 0; i < p.count; i++) a.uv.setXY(i, p.getZ(i), Math.atan2(p.getY(i), p.getX(i)) * R); } /* 木紋順著箱子的長邊，不然圓的那面會變成密密的直條 */ ring(R - 0.1, R - 0.075, W - 0.1, 0, cloth); [-1, 1].forEach(s => { ring(0.01, R - 0.03, 0.05, s * (W / 2 - 0.035), wood); ring(0.01, R - 0.05, 0.03, s * (W / 2 - 0.08), cloth); /* 兩邊的半圓：外面木頭、裡面布 */ ring(R - 0.13, R + 0.045, 0.17, s * (W / 2 - 0.06), metal); ring(R - 0.075, R + 0.03, 0.14, s * 0.72, metal); for (let i = 1; i < 6; i++) { const a = Math.PI * i / 6; nail(lid, s * (W / 2 + 0.03), Math.sin(a) * (R - 0.04), R + Math.cos(a) * (R - 0.04)); } });
  add(lid, box(W + 0.05, 0.11, 0.1), metal, 0, 0.02, R * 2 - 0.03); [rear, front, lid].forEach(fuse); lid.position.set(0, H + 0.02, -D / 2 - t / 2); back.add(rear, lid);
  // 金幣：兩邊各壹小堆，壹兩枚靠在前面的板子上。壹次畫完
  const N = 64, coin = new InstancedMesh(new CylinderGeometry(0.15, 0.15, 0.035, 32), metal, N), edge = new InstancedMesh(new TorusGeometry(0.15, 0.018, 8, 32).rotateX(Q), metal, N), o = new Object3D(); let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const lay = Array.from({ length: N }, (_, i) => { const s = i % 2 ? 1 : -1, h = 1 - rnd(); return { x: s * (0.5 + 0.55 * rnd()), y: H - 0.22 + 0.32 * h * rnd(), z: (rnd() - 0.5) * 0.95, a: (rnd() - 0.5) * 1.2 + 0.35, b: (rnd() - 0.5) * 1.1, up: i % 5 < 2 ? 0.35 + 0.55 * ((i * 7) % 11) / 11 : 0, late: ((i * 5) % 9) / 9 }; });
  [coin, edge].forEach(m => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; back.add(m); });
  const heap = f => { lay.forEach((q, i) => { const u = q.up ? span(f, 0.18 * q.late, 0.72 + 0.18 * q.late) : 0, v = u >= 1 ? 0 : u; o.position.set(q.x * (1 - 0.12 * hop(v)), q.y + q.up * hop(v), q.z); o.rotation.set(q.a + v * Math.PI * 4, 0, q.b); o.updateMatrix(); coin.setMatrixAt(i, o.matrix); edge.setMatrixAt(i, o.matrix); }); coin.instanceMatrix.needsUpdate = edge.instanceMatrix.needsUpdate = true; }; // f 0～1：蓋子打開，有幾枚跟著跳起來再掉回去
  const obj = new Group(), g = new Group(), gleam = shine(c.light, 3.4, 2.4); obj.add(back, front); obj.position.y = -1.42; gleam.position.set(0, 0.05, -0.1); g.add(obj, gleam); g.rotation.y = -0.34; // 斜斜站著，看得到旁邊
  const pose = (a, shake, f, l) => { lid.rotation.x = a; obj.rotation.z = shake; heap(f); gleam.material.opacity = l; };
  return { g, obj, layers: { back, front }, w: 420, h: 460, cam: { at: [0, 1.35, 0], from: [0, 3.1, 8.2], see: 2.9 }, r: 1.7, tilt: 0.36, sec: 1.8, file: "chest-open",
    act(t) { // 先頂兩下，蓋子翻開（翻過頭壹點再回來），金幣跳壹下
      const w = span(t, 0, 0.26), knock = Math.abs(Math.sin(w * Q * 4)) * (w < 1 ? 1 : 0), u = span(t, 0.26, 0.8), s = 1 - Math.exp(-5.2 * u) * Math.cos(u * 8.4), k = u >= 1 ? 1 : s;
      pose(u > 0 ? OPEN * k : -0.11 * knock, 0.022 * Math.sin(w * Math.PI * 8) * (1 - w), span(t, 0.32, 0.94), 0.25 * knock + 0.75 * hop(span(t, 0.26, 0.95)));
    },
    still() { pose(OPEN, 0, 1, 0); } };
}

// ---------- 雕花的框：平面的那張圖，亮的地方浮出來 ----------
const PIC = [400, 440], RIM = 80, pics = new Map(); // 圖多大、框多寬（tools/assets/orn_frame.py）；1 ＝ 100 點
const grab = k => { if (!pics.has(k)) pics.set(k, new Promise(ok => { const i = new Image(); i.onload = () => { const [w, h] = PIC, cv = canvasOf(w, h, c => c.drawImage(i, 0, 0, w, h)), soft = canvasOf(w, h, c => { c.filter = "blur(1.6px)"; c.drawImage(i, 0, 0, w, h); }); pics.get(k).got = { cv, px: soft.getContext("2d").getImageData(0, 0, w, h).data }; ok(); }; i.onerror = () => { pics.delete(k); ok(); }; i.src = `${import.meta.env.BASE_URL}gallery/frame-orn-${k}.webp`; })); return pics.get(k); };
const SIDE = [[0, 0], [3, 0.17], [8, 0.24], [14, 0.19], [18, 0.22], [23, 0.17], [28, 0.05], [70, 0.09], [73, 0.17], [77, 0.18], [80, 0.08]]; // 從外邊往洞：離邊多遠 → 多高
const side = d => { let i = 0; while (i < SIDE.length - 2 && d > SIDE[i + 1][0]) i++; const [a, p] = SIDE[i], [b, q] = SIDE[i + 1]; return p + (q - p) * smooth(c01((d - a) / (b - a))); };
function relief(px) { // 每 2 點壹格的網，照圖的亮暗推高
  const [W, H] = PIC, S = 2, nx = W / S + 1, ny = H / S + 1, pos = [], uv = [], idx = [], id = new Int32Array(nx * ny).fill(-1), dist = (x, y) => Math.min(x, y, W - x, H - y);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * S, y = j * S, d = dist(x, y); if (d > RIM) continue; let z = side(d);
    if (px && d > 20 && d < 74) { const q = (Math.min(H - 1, y) * W + Math.min(W - 1, x)) * 4, l = (px[q] * 0.4 + px[q + 1] * 0.45 + px[q + 2] * 0.15) / 255, corner = c01((172 - Math.min(x, W - x)) / 12) * c01((172 - Math.min(y, H - y)) / 12); z += 0.24 * smooth(c01((l - 0.34) / 0.4)) * corner * c01((d - 20) / 6) * c01((74 - d) / 4); }
    id[j * nx + i] = pos.length / 3; pos.push((x - W / 2) / 100, (H / 2 - y) / 100, z); uv.push(x / W, 1 - y / H);
  }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { if (dist((i + 0.5) * S, (j + 0.5) * S) > RIM) continue; const a = id[j * nx + i], b = id[j * nx + i + 1], c = id[(j + 1) * nx + i], d = id[(j + 1) * nx + i + 1]; idx.push(a, c, b, b, c, d); }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function sweep(m, light) { // 壹條長長的燈，貼著框斜斜掃過去：雕花迎光的那邊亮、背光的那邊暗。燈只有這個東西看得到，不用多壹盞燈
  const uS = { value: new Vector2(-9, 0) }, uC = { value: m.color.clone().set(light) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uS, uC }); s.vertexShader = "varying vec2 vAt; varying vec3 vAx; varying vec3 vUp;\n" + s.vertexShader.replace("#include <begin_vertex>", () => "#include <begin_vertex>\n vAt = position.xy; vAx = normalMatrix * vec3(0.86, 0.51, 0.0); vUp = normalMatrix * vec3(0.0, 0.0, 1.0);");
    s.fragmentShader = "uniform vec2 uS; uniform vec3 uC; varying vec2 vAt; varying vec3 vAx; varying vec3 vUp;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", () => "#include <emissivemap_fragment>\n float far = dot(vAt, vec2(0.86, 0.51)) - uS.x, band = exp(-far * far * 5.0) * uS.y; vec3 toL = normalize(normalize(vUp) * 0.5 - normalize(vAx) * far), mid = normalize(toL + normalize(vViewPosition)); totalEmissiveRadiance += band * (diffuseColor.rgb * 1.5 * max(dot(normal, toL), 0.0) + uC * 1.2 * pow(max(dot(normal, mid), 0.0), 22.0));");
  };
  return uS;
}
function frame(k) {
  const c = METAL[k], g = new Group(), body = new Group(), got = (pics.get(k) || {}).got, map = got ? texOf(got.cv) : null, [W, H] = PIC.map(v => v / 100), B = RIM / 100, T = 0.2;
  const face = mat("brass", { color: map ? "#ffffff" : c.color, map, rough: c.rough + 0.14, metalness: 0.2, bumpMap: null, side: DoubleSide }); const run = sweep(face, c.light); add(body, relief(got && got.px), face);
  const edge = mat("brass", { color: c.side, rough: 0.5, metalness: 0.6 }), rect = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new Vector2(x / 2, y / 2)), wall = new Shape(rect(W, H)); wall.holes.push(new Path(rect(W - B * 2, H - B * 2))); add(body, slab(wall, T, 0), edge, 0, 0, -T / 2); // 邊和背面：整片壹塊，沒有接縫
  const star = new Group(), rays = [0, 1].map(i => { const o = shine(c.light, 2.2, 0.2); o.rotation.z = i * Q; star.add(o); return o; }); star.position.set(W / 2 - 0.13, H / 2 - 0.13, 0.36); g.add(body, star);
  const pose = (s, a, turn, tw) => { run.value.set(s, a); body.rotation.y = turn; rays.forEach(o => { o.material.opacity = Math.min(1, tw * 1.4); }); star.rotation.z = 0.5 * tw; star.scale.setScalar(0.4 + 0.8 * tw); };
  return { g, r: 2.3, sec: 1.8, sound: "shimmer", act(t) { const q = span(t, 0.04, 0.8), w = hop(span(t, 0, 1)); pose(-3.4 + 6.8 * q, Math.min(1, hop(q) * 3), -0.42 * w, hop(span(t, 0.68, 0.98))); }, still() { pose(-9, 0, 0, 0); } };
}

// ---------- 帽子的料：兩塊鋸齒邊的厚布，上面壹顆大鈕扣。顏色跟平面的圖示壹樣 ----------
const stitch = () => texOf(canvasOf(512, 512, (c, n) => { // 兩道亮的織紋，左邊和上面壹排米色縫線
  c.fillStyle = "#a24c86"; c.fillRect(0, 0, n, n); const r = seeded(24); c.globalAlpha = 0.16; for (let i = 0; i < 240; i++) { c.fillStyle = r() < 0.5 ? "#d58cc0" : "#642552"; c.fillRect(r() * n, r() * n, 3 + r() * 40, 2); } c.globalAlpha = 1; c.lineCap = "round";
  c.strokeStyle = "#c67bac"; c.lineWidth = 16; [[0.3, 0.2, 0.42, 0.3], [0.62, 0.5, 0.74, 0.58]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(n * 0.1, n * a); c.bezierCurveTo(n * 0.35, n * b, n * 0.55, n * d, n * 0.9, n * e); c.stroke(); });
  c.strokeStyle = "#ffe9c8"; c.lineWidth = 11; c.setLineDash([24, 20]); [[0.12, 0.12, 0.88, 0.12], [0.12, 0.12, 0.12, 0.88]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(n * a, n * b); c.lineTo(n * d, n * e); c.stroke(); });
}));
function patch(top, under, curl, tuck = 0) { // 壹塊布：正面、背面各壹層網，邊剪成鋸齒；curl 的話右下角翻起來
  const N = 56, HALF = 1.12, THICK = 0.07, TEETH = 9, g = new Group(), pts = [], uv = [], zig = v => 0.055 * (1 - 4 * Math.abs(((v * 0.5 + 0.5) * TEETH) % 1 - 0.5)), M = (N + 1) * (N + 1);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = 1 - j / N * 2, ex = c01((Math.abs(u) - 0.86) / 0.14), ey = c01((Math.abs(v) - 0.86) / 0.14); pts.push([u * HALF + Math.sign(u) * ex * zig(v), v * HALF + Math.sign(v) * ey * zig(u)]); uv.push(i / N, 1 - j / N); }
  const sheet = (m, rim) => { const geo = new BufferGeometry(), idx = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (rim) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    geo.setAttribute("position", new BufferAttribute(new Float32Array((rim ? 2 : 1) * M * 3), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(rim ? [...uv.flat(), ...uv.flat()] : uv.flat()), 2));
    if (rim) { const ring = []; for (let i = 0; i < N; i++) ring.push(i); for (let j = 0; j < N; j++) ring.push(j * (N + 1) + N); for (let i = N; i > 0; i--) ring.push(N * (N + 1) + i); for (let j = N; j > 0; j--) ring.push(j * (N + 1)); ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; idx.push(a, a + M, b, b, a + M, b + M); }); }
    geo.setIndex(idx); return add(g, geo, m); };
  const A = sheet(top, false), Z = sheet(under, true), L = HALF * 0.86, R = 0.17, D = Math.SQRT1_2; let was = null;
  return { g, wave(w) { // w 0～1：扣子掉下來，布抖壹下
    if (w === was) return; was = w; const a = A.geometry.attributes.position, z = Z.geometry.attributes.position;
    pts.forEach(([x, y], i) => {
      const r = Math.hypot(x - 0.35, y + 0.3), lift = 0.085 * Math.sin(x * 2.9 + 0.6) * Math.cos(y * 2.4 + tuck) + (w > 0 && w < 1 ? 0.13 * Math.sin(r * 5 - w * 15) * (1 - w) * c01(w * 6) : 0); let s = curl ? (x - y) * D - L : -1, px = x, py = y, pz = lift, nx = 0, nz = 1;
      if (s > 0) { const q = Math.min(s / R, Math.PI * 0.86), more = s - q * R, go = R * Math.sin(q) + more * Math.cos(q); pz = lift + R * (1 - Math.cos(q)) + more * Math.sin(q); px = x + (go - s) * D; py = y - (go - s) * D; nx = -Math.sin(q); nz = Math.cos(q); }
      a.setXYZ(i, px, py, pz); z.setXYZ(i, px, py, pz); z.setXYZ(i + M, px, py, pz); z.setXYZ(i, px - nx * D * THICK, py + nx * D * THICK, pz - nz * THICK);
    });
    a.needsUpdate = z.needsUpdate = true; A.geometry.computeVertexNormals(); Z.geometry.computeVertexNormals();
  } };
}
function stuff() {
  const g = new Group(), map = stitch(), felt = color => { const m = mat("felt", { color, map, repeat: [3, 3], side: DoubleSide }); m.bumpScale = 1.8; return m; }, under = mat("felt", { color: "#d9a0c6", repeat: [3, 3], side: DoubleSide }), low = patch(felt("#8f7484"), under, false, 1), up = patch(felt("#c9adbd"), under, true);
  low.g.position.set(-0.26, 0.24, -0.2); low.g.rotation.z = 0.3; up.g.position.set(0.12, -0.1, 0.06); up.g.rotation.z = -0.12; g.add(low.g, up.g); low.wave(0);
  // 帽扣：四個洞，線打叉
  const key = new Group(), turn = new Group(), teal = mat("enamel", { color: "#2f8a92", rough: 0.24 }), deep = mat("enamel", { color: "#46a4a8", rough: 0.3 }), dark = mat("dark", { color: "#0f2e32" }), thread = mat("linen", { color: "#f6e3b4", repeat: [4, 1] });
  add(turn, lathe([[0, -0.08], [0.5, -0.08], [0.57, -0.05], [0.6, 0], [0.58, 0.06], [0.52, 0.095], [0.45, 0.075], [0.42, 0.04], [0, 0.035]]), teal, 0, 0, 0, Q); add(turn, new CylinderGeometry(0.41, 0.41, 0.02, 40), deep, 0, 0, 0.035, Q); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, y]) => add(turn, new CylinderGeometry(0.075, 0.075, 0.03, 20), dark, x * 0.15, y * 0.15, 0.036, Q));
  [-1, 1].forEach(s => [0.075, -0.085].forEach(z => add(turn, new CylinderGeometry(0.032, 0.032, 0.42, 10), thread, 0, 0, z, 0, 0, s * Math.PI / 4))); fuse(turn); key.add(turn); g.add(key); const glint = shine("#d8fff8", 1.7); glint.position.set(-0.18, 0.2, 0.34); key.add(glint);
  const X = -0.12, Y = -0.3, Z0 = 0.24, pose = (h, spin, w, l) => { key.position.set(X, Y + h, Z0 + 0.55 * h); turn.rotation.set(spin, 0, 0.18); up.wave(w); glint.material.opacity = l; };
  return { g, r: 1.62, tilt: -0.12, sec: 1.6, sound: "tap", act(t) { const a = span(t, 0.06, 0.58), b = span(t, 0.58, 0.76); pose(1.05 * hop(a) + 0.14 * hop(b), a < 1 ? -Math.PI * 4 * a : 0, span(t, 0.56, 1), 0.7 * hop(span(t, 0.58, 0.95))); }, still() { pose(0, 0, 0, 0); } };
}

const MAKE = { mats: stuff }; Object.keys(METAL).forEach(k => { MAKE["chest-" + k] = () => chest(k); MAKE["orn-" + k] = () => frame(k); });
export const PRIZES = Object.keys(MAKE), makePrize = id => (MAKE[id] ? MAKE[id]() : null);
export const prizeReady = id => { const k = /^orn-(\w+)$/.exec(id || ""); return k && METAL[k[1]] ? grab(k[1]) : Promise.resolve(); };
