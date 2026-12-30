// ================================================================
//  德州賭神版的六款戒指、四款手錶，立體的（three.js，翊文 12-27 看過樣圖）。款式和價錢在 NUM.casino.rings，這裡只有樣子，名字用款式那個字。
//    ringMakers(零件)  holdem_things_3d.js 把這些接在自己的 MAKE 後面，名字前面多 "ring-"（makeItem("ring-ruby")）。回 { g, parts }
//      戒指 parts.spin 會轉的那圈；手錶 parts.time(時, 分) 撥指針、parts.gears 會轉的齒輪
//      parts.wait  還要等的圖（佩佩戒的臉）；沒等也看得到，圖好了自己補上
//    makeArm(款式, 零件)  抬手看錶：深色袖口、白手套，錶戴在手腕上。parts.turn(左右) 手往哪邊伸（1 往右、-1 往左，錶面不會左右相反）、parts.cut 袖口從哪裡切掉、parts.gears
//      第三個給戒指的造型（makeItem 回的那包）：食指上多戴壹個。parts.ring(飄起來多少 0～1, 轉幾度)，0 是套在手指上；只戴手錶的時候是 null
//  樣子自己畫，不照任何真的錶和首飾，不寫字、不畫牌子。只能用 import() 載入。
// ================================================================
import { BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Path, Plane, PlaneGeometry, Quaternion, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { DEFAULT_PICK } from "../../../../shared/core/logic_base.js";
import { ART } from "../../core/art.js";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, loadImg, seeded, texOf } from "../../fx/gl_stage.js";

const PI = Math.PI, Q = PI / 2, v3 = a => new Vector3(...a);
const gold = o => mat("brass", { color: "#e6b64c", rough: 0.22, ...o }), silver = o => mat("brass", { color: "#d9dee4", rough: 0.2, ...o });
const plain = (color, more) => new MeshStandardMaterial({ color, roughness: 0.4, ...more }), lit = (color, k, more) => plain(color, { emissive: color, emissiveIntensity: k, ...more });
const tube = (pts, r, seg = 24, side = 12) => new TubeGeometry(new CatmullRomCurve3(pts.map(v3)), seg, r, side);

// ---------- 戒指：軸是 z，跟玉尾戒壹樣大、同壹個位置 ----------
const hoop = (r, thick, wide, m) => { const a = wide / 2, b = 0.04, p = [[r - thick, -a + b], [r - thick + b, -a], [r - b, -a], [r, -a + b], [r + 0.015, 0], [r, a - b], [r - b, a], [r - thick + b, a], [r - thick, a - b], [r - thick, -a + b]].map(x => new Vector2(...x)), o = new Mesh(new LatheGeometry(p, 96), m); o.rotation.x = Q; o.position.y = -0.28; o.castShadow = o.receiveShadow = true; return o; };
const RINGS = {
  // 寬銀圈，輕輕敲過：壹小片壹小片的平面
  silver(s) {
    const r = seeded(7), N = 15, K = 3, pos = [], P = Array.from({ length: N }, (_, i) => Array.from({ length: K + 1 }, (_, j) => { const d = j === 0 || j === K ? 0.87 : 0.9, a = (i + (j % 2) * 0.5) / N * PI * 2 + (r() - 0.5) * 0.03; return [Math.cos(a) * d, Math.sin(a) * d - 0.28, (j / K - 0.5) * 0.62]; }));
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const n = (i + 1) % N, a = P[i][j], b = P[n][j], c = P[n][j + 1], d = P[i][j + 1]; pos.push(...(j % 2 ? [a, b, d, b, c, d] : [a, b, c, a, c, d]).flat()); }
    const geo = new BufferGeometry(), o = new Mesh(geo, new MeshStandardMaterial({ color: "#dfe4ea", metalness: 0.92, roughness: 0.3, flatShading: true, side: DoubleSide })); geo.setAttribute("position", new Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); o.castShadow = o.receiveShadow = true; s.add(o, hoop(0.82, 0.08, 0.6, silver({ rough: 0.18 })));
  },
  // 深木色寬圈，中間壹條亮的銅線
  wood(s, { add }) { s.add(hoop(0.9, 0.16, 0.66, mat("wood", { color: "#8a4f2a", repeat: [2.4, 0.5], rough: 0.4 }))); add(s, new TorusGeometry(0.905, 0.052, 14, 96), lit("#e8853c", 0.3, { metalness: 0.45, roughness: 0.28 }), 0, -0.28); },
  // 方形平台，刻壹個小畫框
  seal(s, { add, box, round }) {
    const m = gold(), cut = plain("#2e1a05", { roughness: 0.8, metalness: 0.3 }), flat = (shape, y) => add(s, new ShapeGeometry(shape), cut, 0, y, 0, -Q); s.add(hoop(0.85, 0.12, 0.34, m)); add(s, new CylinderGeometry(0.68, 0.36, 0.3, 4, 1), m, 0, 0.55, 0, 0, PI / 4); add(s, box(1.06, 1.06, 0.16, 0.04), m, 0, 0.76, 0, -Q);
    const frame = round(new Shape(), 0.84, 0.84, 0.03), hill = new Shape(); frame.holes.push(round(new Path(), 0.71, 0.71, 0.02)); flat(frame, 0.845); [[-0.27, -0.24], [-0.08, 0.1], [0.04, -0.08], [0.13, 0.02], [0.27, -0.24]].forEach(([x, y], i) => (i ? hill.lineTo(x, y) : hill.moveTo(x, y))); flat(hill, 0.846); add(s, new CircleGeometry(0.065, 24), cut, 0.14, 0.847, -0.17, -Q);
  },
  // 細金圈、方形切面、四個爪
  ruby(s, { add }) {
    const m = gold(), st = new MeshPhysicalMaterial({ color: "#a80a22", roughness: 0.05, metalness: 0.35, clearcoat: 1, flatShading: true, emissive: "#6a0010", emissiveIntensity: 0.5 }); add(s, new TorusGeometry(0.8, 0.065, 20, 90), m, 0, -0.28);
    [[0.36, 0.5, 0.09, 1.015], [0.5, 0.64, 0.07, 0.935], [0.64, 0.64, 0.05, 0.875], [0.64, 0.16, 0.44, 0.63]].forEach(([a, b, h, y]) => add(s, new CylinderGeometry(a, b, h, 4, 1), st, 0, y, 0, 0, PI / 4));
    add(s, new PlaneGeometry(0.5, 0.5), new MeshPhysicalMaterial({ color: "#d81a38", roughness: 0.02, metalness: 0.3, clearcoat: 1, emissive: "#a00820", emissiveIntensity: 0.6 }), 0, 1.062, 0, -Q);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => { add(s, tube([[x * 0.1, 0.46, z * 0.08], [x * 0.38, 0.66, z * 0.38], [x * 0.47, 0.88, z * 0.47], [x * 0.4, 1, z * 0.4]], 0.045, 24, 10), m); add(s, new SphereGeometry(0.065, 14, 10), m, x * 0.4, 1, z * 0.4); });
  },
  // 銀圈、壹大顆黑石。外圈那道亮邊：縮成小圖才看得出形狀
  black(s, { add }) {
    const m = silver(); s.add(hoop(0.85, 0.11, 0.3, lit("#b9c0c8", 0.05, { metalness: 0.85, roughness: 0.22 }))); const cup = add(s, new CylinderGeometry(0.6, 0.34, 0.26, 56), m, 0, 0.58), rim = add(s, new TorusGeometry(0.63, 0.075, 16, 64), lit("#dfe5ea", 0.12, { metalness: 0.7, roughness: 0.18 }), 0, 0.72, 0, Q); cup.scale.z = rim.scale.y = 0.72;
    const o = add(s, new SphereGeometry(0.6, 56, 24, 0, PI * 2, 0, Q), new MeshPhysicalMaterial({ color: "#08080b", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }), 0, 0.71); o.scale.set(1, 0.5, 0.72);
    add(s, tube([[-0.36, 0.9, 0.22], [-0.16, 0.975, 0.235], [0.1, 0.985, 0.235]], 0.024, 24, 8), lit("#ffffff", 0.7, { transparent: true, opacity: 0.8 }));
  },
  // 圓琺瑯面，佩佩的臉（畫的是遊戲自己的佩佩）
  pepe(s, { add }) {
    const m = gold(); s.add(hoop(0.85, 0.12, 0.3, m)); add(s, new CylinderGeometry(0.66, 0.36, 0.26, 56), m, 0, 0.58); add(s, new CylinderGeometry(0.7, 0.7, 0.12, 64), m, 0, 0.74); add(s, new TorusGeometry(0.64, 0.05, 14, 64), m, 0, 0.8, 0, Q);
    let pen = null; const map = texOf(canvasOf(512, 512, g => { pen = g; g.fillStyle = "#2f8a72"; g.fillRect(0, 0, 512, 512); })); add(s, new CircleGeometry(0.61, 64), new MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }), 0, 0.805, 0, -Q);
    return { wait: loadImg(ART.frog({ ...DEFAULT_PICK, 顏色: "黃", 心情: "開心" }, {})).then(im => { if (!im) return; pen.drawImage(im, 48, 19, 160, 160, 10, 10, 492, 492); map.needsUpdate = true; }) };
  },
};
const TILT = { silver: [0.5, -0.5, 0.1], wood: [0.5, -0.62, 0.12], seal: [0.85, -0.35, 0.08], ruby: [0.62, -0.42, 0.1], black: [0.6, -0.4, 0.1], pepe: [1, -0.12, 0.03] };

// ---------- 手錶：錶面朝 +z，錶帶往後繞壹圈 ----------
function hands(g, { add, box }, z, m, L, fat = 1, edge = null) {
  const [hr, mi] = [[L * 0.6, 0.085 * fat], [L * 0.95, 0.055 * fat]].map(([l, w], i) => { const o = new Group(); if (edge) add(o, box(w + 0.1, l + 0.1, 0.012, 0.003), edge, 0, l / 2 - 0.05, -0.012); add(o, box(w, l, 0.025, 0.006), m, 0, l / 2 - 0.05); o.position.z = z + i * 0.03; g.add(o); return o; });
  add(g, new CylinderGeometry(0.05, 0.05, 0.06, 20), m, 0, 0, z + 0.03, Q); const time = (h, n) => { hr.rotation.z = -(h % 12 + n / 60) / 12 * PI * 2; mi.rotation.z = -n / 60 * PI * 2; }; time(10, 9); return time; // 小圖停在 10 點 9 分：兩根針分得開
}
const ticks = (g, { add, box }, z, m, at) => { for (let i = 0; i < 12; i++) { const a = i * PI / 6, [x, y] = at(Math.sin(a), Math.cos(a)), big = i % 3 === 0; add(g, box(big ? 0.045 : 0.025, big ? 0.13 : 0.08, 0.015, 0.003), m, x, y, z).rotation.z = -a; } };
const strap = (g, { add }, w, m) => { const s = new Shape(), hole = new Path(); s.absellipse(0, 0, 0.66, 0.86, 0, PI * 2); hole.absellipse(0, 0, 0.57, 0.77, 0, PI * 2); s.holes.push(hole); const e = new ExtrudeGeometry(s, { depth: w - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 60 }); e.translate(0, 0, -(w - 0.04) / 2); add(g, e, m, 0, 0, -0.66, 0, -Q); };
const cog = (r, n) => { const s = new Shape(), d = PI * 2 / n; for (let i = 0; i < n; i++) [[0, 0.84], [0.22, 0.84], [0.32, 1], [0.62, 1], [0.72, 0.84]].forEach(([k, q], j) => { const a = (i + k) * d, x = Math.cos(a) * r * q, y = Math.sin(a) * r * q; if (i || j) s.lineTo(x, y); else s.moveTo(x, y); }); for (let i = 0; i < 4; i++) { const p = new Path(), a = i * Q + 0.4; p.absarc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.19, 0, PI * 2); s.holes.push(p); } return s; };
const WATCH = {
  gold(g, kit) {
    const { add, box } = kit, m = gold(), d = plain("#4a3012"); add(g, new CylinderGeometry(0.68, 0.64, 0.12, 72), m, 0, 0, 0, Q); add(g, new CircleGeometry(0.6, 64), plain("#f4ead2", { roughness: 0.6 }), 0, 0, 0.066); add(g, new TorusGeometry(0.64, 0.035, 14, 80), m, 0, 0, 0.07); ticks(g, kit, 0.075, d, (x, y) => [x * 0.5, y * 0.5]);
    add(g, new CylinderGeometry(0.05, 0.05, 0.1, 16), m, 0.72, 0, 0, 0, 0, Q); strap(g, kit, 0.52, mat("leather", { color: "#8a5230", rough: 0.6 })); [-1, 1].forEach(k => add(g, box(0.6, 0.08, 0.1, 0.02), m, 0, k * 0.68, -0.02)); return { time: hands(g, kit, 0.09, d, 0.46) };
  },
  square(g, kit) {
    const { add, box, push, round } = kit, m = silver(), f = round(new Shape(), 1.12, 1.12, 0.08); add(g, box(1.2, 1.2, 0.24, 0.05), m); add(g, box(1, 1, 0.03, 0.005), new MeshPhysicalMaterial({ color: "#16305e", roughness: 0.3, clearcoat: 0.8 }), 0, 0, 0.12); f.holes.push(round(new Path(), 0.98, 0.98, 0.05)); add(g, push(f, 0.08, 0.02), m, 0, 0, 0.14);
    ticks(g, kit, 0.145, m, (x, y) => { const k = 0.4 / Math.max(Math.abs(x), Math.abs(y)); return [x * k, y * k]; }); add(g, box(0.1, 0.16, 0.12, 0.02), m, 0.64); strap(g, kit, 0.7, mat("leather", { color: "#1b1b20", rough: 0.5 })); return { time: hands(g, kit, 0.16, plain("#f2f5f8", { roughness: 0.35 }), 0.42, 1.1) };
  },
  chain(g, kit) {
    const { add } = kit, m = gold(), w = plain("#fff1c4", { roughness: 0.35 }), body = add(g, new CylinderGeometry(0.56, 0.52, 0.16, 72), m, 0, 0, 0, Q), dial = add(g, new CircleGeometry(0.48, 72), new MeshPhysicalMaterial({ color: "#2c9468", roughness: 0.25, clearcoat: 0.9 }), 0, 0, 0.085), rim = add(g, new TorusGeometry(0.52, 0.045, 14, 80), m, 0, 0, 0.09); body.scale.x = rim.scale.x = 1.5; dial.scale.x = 1.56; ticks(g, kit, 0.095, w, (x, y) => [x * 0.62, y * 0.38]);
    const link = new TorusGeometry(0.115, 0.042, 10, 28), bead = new SphereGeometry(0.06, 14, 10); for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, y = Math.sin(a) * 0.86, z = (Math.cos(a) - 1) * 0.66; if (z > -0.1) continue; [-0.15, 0.15].forEach(x => { add(g, link, m, x, y, z, -Math.atan2(y / 0.86 ** 2, (z + 0.66) / 0.66 ** 2)).scale.y = 1.2; }); add(g, bead, m, 0, y, z); }
    return { time: hands(g, kit, 0.11, w, 0.36, 1.1) };
  },
  // 錶面是空的，看得到齒輪。齒輪壓暗、指針加深色的邊：先看到時間，再看到齒輪
  gear(g, kit) {
    const { add, push } = kit, m = gold(), part = c => plain(c, { metalness: 0.45 }), [y1, cu, sv] = ["#a67c2a", "#96532c", "#8a929a"].map(part), ringShape = new Shape(), hole = new Path(); ringShape.absarc(0, 0, 0.76, 0, PI * 2); hole.absarc(0, 0, 0.6, 0, PI * 2); ringShape.holes.push(hole);
    add(g, push(ringShape, 0.36, 0.05), new MeshPhysicalMaterial({ color: "#1a1a1f", roughness: 0.28, clearcoat: 0.8, metalness: 0.4 }), 0, 0, 0.02); add(g, new TorusGeometry(0.785, 0.038, 12, 80), lit("#d9a94a", 0.22, { metalness: 0.7, roughness: 0.25 }), 0, 0, 0.17); add(g, new CircleGeometry(0.62, 64), plain("#2b1f18", { roughness: 0.9 }), 0, 0, -0.1); add(g, new TorusGeometry(0.61, 0.026, 10, 72), m, 0, 0, 0.19);
    const gears = [[-0.2, 0.14, 0.36, 18, y1, 0.02], [0.27, -0.12, 0.27, 14, cu, 0.05], [-0.1, -0.33, 0.21, 11, sv, 0], [0.24, 0.33, 0.18, 10, cu, -0.02]].map(([x, y, r, n, c, z], i) => { const o = add(g, push(cog(r, n), 0.05, 0.008), c, x, y, z); o.userData.speed = (i === 0 ? 1 : -1) * 18 / n; add(g, new SphereGeometry(0.04, 12, 8), sv, x, y, z + 0.03); return o; });
    ticks(g, kit, 0.15, plain("#f6e6b8"), (x, y) => [x * 0.53, y * 0.53]); add(g, new CylinderGeometry(0.08, 0.08, 0.14, 12), m, 0.84, 0, 0.02, 0, 0, Q); strap(g, kit, 0.62, mat("leather", { color: "#4a362b", rough: 0.6 }));
    return { gears, time: hands(g, kit, 0.15, lit("#fff6dc", 0.4), 0.5, 1.3, plain("#0d0906", { roughness: 0.8 })) };
  },
};
export const isWatch = k => Object.prototype.hasOwnProperty.call(WATCH, k);

const shell = (make, tilt, kit) => { const g = new Group(), spin = new Group(), parts = make(spin, kit) || {}; spin.rotation.set(...tilt); g.add(spin); return { g, parts: { spin, ...parts } }; };
export const ringMakers = kit => Object.fromEntries([...Object.keys(RINGS).map(k => ["ring-" + k, () => shell(RINGS[k], TILT[k], kit)]), ...Object.keys(WATCH).map(k => ["ring-" + k, () => shell(WATCH[k], [0.12, -0.42, 0.04], kit)])]);

// 抬手看錶：袖口在左、手指往右。原點在手腕（錶的中間）
export function makeArm(k, kit, worn) {
  const { add } = kit, g = new Group(), a = new Group(), cut = new Plane(new Vector3(1, 0, 0), 0), cloth = mat("velvet", { color: "#1d2233", rough: 0.95 }), shirt = plain("#f3efe4", { roughness: 0.8 }), glove = plain("#f4f1ea", { roughness: 0.85 }), seam = plain("#c9c3b4", { roughness: 0.9 });
  const sleeve = (r1, r2, l, m, x, flat = 0.74) => { add(a, new CylinderGeometry(r1, r2, l, 48), m, x, 0, -0.42, 0, 0, -Q).scale.z = flat; }, band = (r, t, m, x, flat) => { add(a, new TorusGeometry(r, t, 12, 56), m, x, 0, -0.42, 0, Q).scale.x = flat; };
  sleeve(0.6, 0.72, 2.6, cloth, -2.05); band(0.585, 0.045, cloth, -0.76, 0.74); sleeve(0.53, 0.55, 0.22, shirt, -0.68); add(a, new SphereGeometry(0.06, 16, 12), gold(), -0.95, -0.28, 0); sleeve(0.46, 0.44, 1, glove, -0.1, 0.8); band(0.47, 0.035, glove, 0.5, 0.8);
  add(a, new SphereGeometry(0.6, 48, 32), glove, 1.02, 0, -0.44).scale.set(1.05, 0.9, 0.46); const finger = (pts, r) => { add(a, tube(pts, r, 30, 18), glove); add(a, new SphereGeometry(r, 20, 16), glove, ...pts[pts.length - 1]); };
  [[0.36, 0.17, 0.5], [0.13, 0.06, 0.6], [-0.1, -0.03, 0.56], [-0.32, -0.13, 0.42]].forEach(([y, an, l]) => finger([[1.2, y * 0.9, -0.4], [1.55, y + an * 0.35, -0.34], [1.55 + l * 0.6, y + an * 0.7, -0.44], [1.5 + l, y + an * 0.9, -0.68]], 0.135)); finger([[0.7, 0.3, -0.42], [0.98, 0.62, -0.36], [1.32, 0.8, -0.34], [1.6, 0.84, -0.42]], 0.145);
  [0.24, 0.02, -0.2].forEach(y => add(a, tube([[0.85, y * 0.8, -0.175], [1.05, y * 0.95, -0.16], [1.3, y * 1.05, -0.2]], 0.014, 16, 8), seam));
  const w = new Group(), { time, gears = [] } = WATCH[k](w, kit), size = k === "gold" || k === "square" ? 0.7 : 0.68; w.position.set(-0.05, 0, 0.02); a.add(w); g.add(a);
  // 戒指：圈繞著食指、寶石朝鏡頭；飄起來的時候放大，蓋住手指沒關係，不蓋到錶
  let ring = null; if (worn) { const o = new Group(), at = new Group(), { spin } = worn.parts, on = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v3([0, 1, 0]), v3([0, 0, 1]), v3([1, 0, 0]))), show = new Quaternion().setFromEuler(new Euler(0.5, -0.45, 0.1)), turned = new Quaternion(), up = v3([0, 1, 0]); if (spin) spin.rotation.set(0, 0, 0); worn.g.rotation.set(0, 0, 0); worn.g.position.y = 0.28; at.add(worn.g); o.add(at); a.add(o);
    ring = (fly, spinBy = 0) => { o.position.set(1.52 + 0.28 * fly, 0.41 - 0.22 * fly, -0.35 + 1.5 * fly); at.quaternion.copy(on).slerp(show, fly).premultiply(turned.setFromAxisAngle(up, spinBy)); o.scale.setScalar(0.27 + 0.48 * fly); o.scale.x *= a.scale.x; }; }
  a.traverse(o => { if (o.material) o.material.clippingPlanes = [cut]; });
  const turn = side => { a.scale.x = side; w.scale.set(size * side, size, size); a.rotation.set(0.1, -0.18 * side, 0.06 * side); if (ring) ring(0); }; turn(1);
  return { g, parts: { cut, turn, time, gears, ring, wait: worn && worn.parts.wait } };
}
