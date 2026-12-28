// ================================================================
//  德州賭神版的九樣道具，立體的（three.js，翊文 12-26：「做道具的立體版」）：巧克力、玉尾戒、有框眼鏡、隱形眼鏡、變牌、後悔眼鏡、隱形藥水、口袋收音機、元宇宙眼鏡。
//    makeItem(k)  k 跟 holdem_items_ui.js 的 ITEMS 同壹個；沒有這樣回 null。回 { g 造型, parts 會動的零件 }。中心在原點、正面朝 +z，大約 2 寬
//    makeIcon(k)  縮成桌邊小圖用的角度：眼鏡轉正、鏡腳和手把收短。拍成 web/public/casino/item-*.webp（tools/dev/shot/props.page.js），造型改了要重拍
//    makeItem("letter")  全下時放的信封。不是道具，沒有小圖
//    makeItem("ring-款式")  六款戒指、四款手錶（holdem_rings_3d.js）；watchArm(款式, 戒指) 抬手看錶的那隻手，兩樣都戴的時候手指上有戒指
//    makeItem("meta") 沒戴的元宇宙眼鏡、makeItem("meta-on") 戴著發亮的。parts：arms 鏡腳、light(k) 亮幾成（0～1）、talk(t) 鏡片上的聲音條跳（t 秒，沒給就停著）
//    makeRub()    兩張牌背（用變牌的動作 holdem_act_3d.js 演的）
//  不寫字、不畫品牌。四副眼鏡光看外形就要分得出來：厚方框、開著的小盒子、有握把的圓框、壹整片包到旁邊的鏡片。
//  只能用 import() 載入。材質用 fx/gl_mats.js 那壹套，要先等 matsReady()。
// ================================================================
import { BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, seeded, texOf } from "../../fx/gl_stage.js";
import { backArt } from "./blackjack_table_3d.js";
import { LOOK, faceArt } from "./holdem_reveal.js";
import { makeArm, ringMakers } from "./holdem_rings_3d.js";

const PI = Math.PI, Q = PI / 2;
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = !m.transparent; g.add(o); return o; };
const round = (s, w, h, r, x = 0, y = 0) => { const a = w / 2, b = h / 2; s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -Q, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, Q); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, Q, PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, PI, PI * 1.5); return s; };
const push = (s, d, b = 0.02) => { const e = new ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 20 }); e.translate(0, 0, -(d - 2 * b) / 2); return e; };
const box = (w, h, d, b = 0.02, r = 0.03) => push(round(new Shape(), w - 2 * b, h - 2 * b, r), d, b);
const lens = (color, opacity, more = {}) => new MeshPhysicalMaterial({ color, roughness: 0.05, transparent: true, opacity, side: DoubleSide, depthWrite: false, clearcoat: 1, ...more });
const gold = () => mat("brass", { color: "#e6b64c", rough: 0.22 });

// 元宇宙眼鏡的鏡片：外形左右對稱，鼻子的地方凹進去，兩邊往後彎
const VISOR = [[0, 0.36], [0.45, 0.41], [0.86, 0.4], [1.08, 0.3], [1.16, 0.08], [1.1, -0.18], [0.9, -0.38], [0.62, -0.43], [0.36, -0.36], [0.2, -0.18], [0.1, -0.06], [0, -0.03]], bend = x => -0.3 * x * x;
const visorRing = s => new CatmullRomCurve3([...VISOR, ...VISOR.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new Vector3(x * (1 - s), 0.03 + (y - 0.03) * (1 - s * 1.9), 0)), true, "centripetal");
const visorTube = (s, z, r, n) => new TubeGeometry(new CatmullRomCurve3(visorRing(s).getSpacedPoints(120).map(p => new Vector3(p.x, p.y, bend(p.x) + z)), true), 220, r, n, true);
function visorSheet() { // 照著輪廓切成壹格壹格，才彎得起來
  const edge = visorRing(0.02).getSpacedPoints(140), n = edge.length, R = 12, pos = [], uv = [], idx = [], geo = new BufferGeometry();
  for (let r = 0; r <= R; r++) for (const p of edge) { const k = r / R, mid = p.x * 0.72, x = mid + (p.x - mid) * k, y = 0.1 + (p.y - 0.1) * k; pos.push(x, y, bend(x)); uv.push(x / 2.32 + 0.5, (y + 0.45) / 0.9); }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
const visorArt = (colors, shine) => texOf(canvasOf(512, 200, g => { const l = g.createLinearGradient(0, 0, 512, 130); colors.forEach((c, i) => l.addColorStop([0, 0.45, 0.75, 1][i], c)); g.fillStyle = l; g.fillRect(0, 0, 512, 200); g.globalAlpha = shine; g.fillStyle = "#fff"; [[85, 150], [165, 181]].forEach(([a, b]) => { g.beginPath(); g.moveTo(a, 0); g.lineTo(b, 0); g.lineTo(b - 65, 200); g.lineTo(a - 65, 200); g.fill(); }); }));

const CW = 1.08, CH = CW * 1.4;
function cardAt(g, map, x, y, z, rz) { const c = new Group(), paper = mat("linen", { map: texOf(map), rough: 0.7 }), geo = new ShapeGeometry(round(new Shape(), CW, CH, 0.08), 10), p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / CW + 0.5, p.getY(i) / CH + 0.5); add(c, box(CW, CH, 0.045, 0.012, 0.07), mat("linen", { color: "#f6eeda" })); add(c, geo, paper, 0, 0, 0.0245); c.position.set(x, y, z); c.rotation.z = rz; g.add(c); return c; }

const MAKE = {
  // 米色厚信封、紅色內襯、紅蠟封。parts：note 裡面那張、flap 上面的蓋子、seal 蠟封、mark 「全下」的章
  letter() {
    const g = new Group(), W = 2.1, H = 1.36, paper = mat("linen", { color: "#f3e6c4", rough: 0.75 }), fold = mat("linen", { color: "#e9d8ae", rough: 0.75, side: DoubleSide }), lining = mat("linen", { color: "#8e2430", rough: 0.7, side: DoubleSide }), wax = new MeshPhysicalMaterial({ color: "#a81f2b", roughness: 0.32, clearcoat: 0.8 });
    const tri = (pts, m, z, d = 0.012) => { const s = new Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return add(g, push(s, d, 0.003), m, 0, 0, z); }, a = W / 2, b = H / 2;
    add(g, box(W, H, 0.03, 0.008, 0.03), paper, 0, 0, -0.05); add(g, box(W - 0.06, H - 0.06, 0.01, 0.002, 0.02), lining, 0, 0, -0.028);
    const note = new Group(); g.add(note); add(note, box(W - 0.24, H - 0.2, 0.012, 0.003, 0.02), mat("linen", { color: "#dfeadb", rough: 0.7 })); add(note, box(W - 0.4, 0.035, 0.006, 0, 0.01), gold(), 0, H / 2 - 0.2, 0.01); add(note, box(W - 0.4, 0.012, 0.006, 0, 0.004), gold(), 0, H / 2 - 0.26, 0.01);
    tri([[-a, b], [-a, -b], [-0.02, -0.02]], fold, 0.03); tri([[a, b], [a, -b], [0.02, -0.02]], fold, 0.03); tri([[-a, -b], [a, -b], [0, 0.12]], paper, 0.05);
    const flap = new Group(), s = new Shape(); flap.position.set(0, b, 0.02); g.add(flap); s.moveTo(-a, 0); s.lineTo(0, -0.86); s.lineTo(a, 0); add(flap, push(s, 0.014, 0.003), paper, 0, 0, 0.05); add(flap, push(s, 0.006, 0.001), lining, 0, 0, 0.04);
    [-1, 1].forEach(k => { const e = add(flap, box(Math.hypot(a, 0.86) - 0.04, 0.022, 0.012, 0.002, 0.004), gold(), k * a / 2, -0.43, 0.062); e.rotation.z = k * Math.atan2(0.86, a); });
    const seal = new Group(), r = seeded(5), edge = new Shape(); for (let i = 0; i <= 40; i++) { const q = i / 40 * PI * 2, d = 0.235 + 0.018 * Math.sin(q * 5 + 1) + 0.012 * Math.sin(q * 3) + (i % 40 ? r() * 0.004 : 0); edge[i ? "lineTo" : "moveTo"](Math.cos(q) * d, Math.sin(q) * d); }
    add(seal, push(edge, 0.06, 0.02), wax); add(seal, new TorusGeometry(0.155, 0.014, 10, 40), wax, 0, 0, 0.034); const dia = new Shape(); dia.moveTo(0, 0.1); dia.lineTo(0.07, 0); dia.lineTo(0, -0.1); dia.lineTo(-0.07, 0); add(seal, push(dia, 0.02, 0.005), wax, 0, 0, 0.038); seal.position.set(0, -0.14, 0.12); g.add(seal);
    // 拍到桌上蓋的章「全下」：貼在最前面的壹片，不受光，手機上也讀得到
    const art = canvasOf(512, 300, c => { c.fillStyle = "#fff3da"; c.strokeStyle = "#b3121f"; c.lineWidth = 26; c.beginPath(); c.roundRect(16, 16, 480, 268, 34); c.fill(); c.stroke(); c.fillStyle = "#b3121f"; c.font = '900 200px "Noto Serif TC", "Microsoft JhengHei", sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("全下", 256, 160); });
    const mark = add(g, new PlaneGeometry(2.3, 1.35), new MeshBasicMaterial({ map: texOf(art), transparent: true, depthTest: false, toneMapped: false }), 0, 0, 0.3); mark.renderOrder = 2; mark.visible = false;
    return { g, parts: { note, flap, seal, mark } };
  },
  // 壹排壹排的巧克力，下半截包著金箔和紅紙；右上那塊可以掰下來
  choco() {
    const g = new Group(), dark = new MeshPhysicalMaterial({ color: "#5a2c16", roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.4 }), foil = mat("brass", { color: "#f0cf7a", rough: 0.3 }), paper = mat("linen", { color: "#a3222f", rough: 0.55 }), C = 0.46, bite = new Group();
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { const at = y === 4 && x === 2 ? bite : g, X = (x - 1) * C, Y = (y - 2) * C; add(at, box(C - 0.005, C - 0.005, 0.15, 0.02, 0.02), dark, X, Y); const top = add(at, new CylinderGeometry(C * 0.4, C * 0.6, 0.1, 4, 1), dark, X, Y, 0.115, Q, Q / 2, 0, 0); top.rotation.set(Q, PI / 4, 0); }
    g.add(bite);
    // 金箔撕開的邊：高高低低
    const r = seeded(4), s = new Shape(), W = C * 3 + 0.1, top = -0.02; s.moveTo(-W / 2, -1.24); s.lineTo(W / 2, -1.24); for (let i = 0; i <= 14; i++) s.lineTo(W / 2 - W * i / 14, top + (i % 2 ? 0.12 : 0) + r() * 0.1); add(g, push(s, 0.38, 0.015), foil);
    add(g, box(W + 0.05, 0.98, 0.42, 0.03, 0.04), paper, 0, -0.79); add(g, box(W + 0.06, 0.05, 0.43, 0.01, 0.01), gold(), 0, -0.42); add(g, box(W + 0.06, 0.05, 0.43, 0.01, 0.01), gold(), 0, -1.14);
    const oval = add(g, new CylinderGeometry(0.24, 0.24, 0.03, 40), gold(), 0, -0.78, 0.215, Q); oval.scale.x = 1.5; const red = add(g, new CylinderGeometry(0.19, 0.19, 0.035, 40), paper, 0, -0.78, 0.22, Q); red.scale.x = 1.55;
    g.rotation.set(-0.12, -0.35, -0.2); return { g, parts: { bite } };
  },
  // 金戒台、壹大顆玉。玉裡面有深淺的紋，光滑但不刺眼
  ring() {
    const g = new Group(), spin = new Group(), r = seeded(8), vein = texOf(canvasOf(256, 256, c => { c.fillStyle = "#1f7d4e"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 256, q = 24 + r() * 60, l = c.createRadialGradient(x, y, 1, x, y, q); l.addColorStop(0, ["#6cc08e66", "#0d4f3066", "#a6dcb044"][i % 3]); l.addColorStop(1, "#1f7d4e00"); c.fillStyle = l; c.fillRect(0, 0, 256, 256); } }));
    const jade = new MeshPhysicalMaterial({ map: vein, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.15, emissive: "#0f5a36", emissiveIntensity: 0.25 }), metal = gold();
    const band = add(spin, new TorusGeometry(0.74, 0.12, 24, 72), metal, 0, -0.28); band.scale.z = 1.5;
    const seat = add(spin, new CylinderGeometry(0.56, 0.34, 0.24, 56), metal, 0, 0.56); seat.scale.z = 0.8; const rim = add(spin, new TorusGeometry(0.57, 0.06, 14, 64), metal, 0, 0.68, 0, Q); rim.scale.y = 0.8;
    const stone = add(spin, new SphereGeometry(0.54, 48, 24, 0, PI * 2, 0, Q), jade, 0, 0.68); stone.scale.set(1, 0.78, 0.8);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; add(spin, new SphereGeometry(0.07, 14, 10), metal, Math.cos(a) * 0.56, 0.74, Math.sin(a) * 0.45); }
    spin.rotation.set(0.42, -0.45, 0.12); g.add(spin); return { g, parts: { spin } };
  },
  // 過時款：又厚又方的框
  us() {
    const g = new Group(), body = new MeshPhysicalMaterial({ color: "#8a4a22", roughness: 0.25, clearcoat: 0.8 }), glass = lens("#c6dc9a", 0.42), metal = gold(), arms = [];
    [-0.56, 0.56].forEach(x => { const s = round(new Shape(), 1, 0.84, 0.2); s.holes.push(round(new Path(), 0.78, 0.6, 0.14)); add(g, push(s, 0.16, 0.03), body, x); add(g, new ShapeGeometry(round(new Shape(), 0.8, 0.62, 0.14)), glass, x, 0, 0.02); const glare = add(g, new PlaneGeometry(0.07, 0.5), new MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false }), x - 0.12, 0, 0.05, 0, 0, -0.5); glare.renderOrder = 3; });
    add(g, box(0.34, 0.16, 0.2, 0.04, 0.03), body, 0, 0.14);
    [-1, 1].forEach(k => { const arm = new Group(); arm.position.set(k * 1.02, 0.2, -0.04); add(arm, box(0.1, 0.2, 1.1, 0.03, 0.03), body, 0, 0, -0.56); const tip = add(arm, box(0.1, 0.18, 0.5, 0.03, 0.03), body, 0, -0.13, -1.2); tip.rotation.x = -0.6; add(arm, new SphereGeometry(0.045, 12, 8), metal, -k * 0.04, 0.02, 0.11); add(arm, new SphereGeometry(0.045, 12, 8), metal, -k * 0.04, 0.12, 0.11); g.add(arm); arms.push(arm); });
    g.rotation.set(0.28, -0.5, 0.04); return { g, parts: { arms } };
  },
  // 打開的小盒子，深色絨布上兩片發青光的鏡片
  west() {
    const g = new Group(), lid = new Group(), shell = mat("enamel", { color: "#2b8062", rough: 0.24 }), metal = gold(), cloth = mat("velvet", { color: "#141a22" }), inside = mat("velvet", { color: "#e4d3a4" }), W = 2, D = 1.15;
    const flat = (geo, m, y, to = g) => add(to, geo, m, 0, y, 0, -Q); flat(box(W, D, 0.34, 0.05, 0.2), shell, 0); flat(box(W + 0.03, D + 0.03, 0.05, 0.02, 0.21), metal, 0.17); flat(box(W - 0.16, D - 0.16, 0.03, 0.01, 0.16), cloth, 0.19);
    const discs = [-0.46, 0.46].map(x => { const d = new Group(); d.position.set(x, 0.21, 0); add(d, new TorusGeometry(0.38, 0.035, 12, 56), metal, 0, 0, 0, Q); add(d, new CircleGeometry(0.36, 48), new MeshStandardMaterial({ color: "#062a2e", roughness: 0.4 }), 0, 0.005, 0, -Q); const one = add(d, new SphereGeometry(0.42, 40, 14, 0, PI * 2, 0, 0.92), lens("#4fe6da", 0.5, { emissive: "#0fb3a8", emissiveIntensity: 0.7 }), 0, -0.17); add(d, new TorusGeometry(0.325, 0.018, 8, 56), new MeshStandardMaterial({ color: "#2fd8cb", emissive: "#1fd0c2", emissiveIntensity: 0.8 }), 0, 0.085, 0, Q); g.add(d); return one; });
    lid.position.set(0, 0.2, -D / 2); const top = new Group(); top.position.set(0, 0.03, D / 2); lid.add(top); flat(box(W, D, 0.16, 0.05, 0.2), shell, 0.06, top); flat(box(W - 0.14, D - 0.14, 0.03, 0.01, 0.16), inside, -0.03, top); flat(box(W + 0.03, D + 0.03, 0.04, 0.015, 0.21), metal, -0.01, top); lid.rotation.x = -1.85; g.add(lid);
    [-0.6, 0.6].forEach(x => add(g, new CylinderGeometry(0.05, 0.05, 0.3, 14), metal, x, 0.2, -D / 2 - 0.02, 0, 0, Q)); g.rotation.set(0.3, -0.32, 0); g.position.y = -0.3; const all = new Group(); all.add(g); return { g: all, parts: { lid, discs } };
  },
  // 壹張蓋著、壹張翻開，金色箭頭繞過去
  swap() {
    const g = new Group(), sheet = (...a) => cardAt(g, ...a);
    const back = sheet(backArt(), -0.36, 0.1, -0.12, 0.2), front = sheet(faceArt(13, LOOK.west).real, 0.36, -0.08, 0.12, -0.16), metal = mat("brass", { color: "#ffcf4a", rough: 0.2 });
    const path = new CatmullRomCurve3([[-0.72, 0.98, 0.1], [-0.35, 1.22, 0.24], [0.15, 1.27, 0.3], [0.62, 1.16, 0.32], [0.84, 0.98, 0.34]].map(a => new Vector3(...a))); add(g, new TubeGeometry(path, 40, 0.06, 12), metal); add(g, new SphereGeometry(0.06, 14, 10), metal, -0.72, 0.98, 0.1); add(g, new ConeGeometry(0.17, 0.32, 24), metal, 0.94, 0.84, 0.36, 0, 0, -2.6);
    g.rotation.set(-0.08, -0.22, 0); return { g, parts: { back, front } };
  },
  // 有握把的圓框，拿起來看壹眼的那種
  regret() {
    const g = new Group(), metal = gold(), amber = lens("#e59a3a", 0.5, { emissive: "#8a4a10", emissiveIntensity: 0.25 }), eyes = [-0.5, 0.5].map(x => { add(g, new TorusGeometry(0.42, 0.065, 16, 64), metal, x, 0.35); add(g, new TorusGeometry(0.36, 0.02, 8, 64), mat("dark"), x, 0.35, 0.03); const o = add(g, new SphereGeometry(0.9, 40, 12, 0, PI * 2, 0, 0.47), amber, x, 0.35, -0.76, Q); const glare = add(g, new PlaneGeometry(0.06, 0.4), new MeshStandardMaterial({ color: "#fff6dc", transparent: true, opacity: 0.6, depthWrite: false }), x - 0.13, 0.42, 0.16, 0, 0, -0.6); glare.renderOrder = 3; return o; });
    const bridge = new CatmullRomCurve3([[-0.12, 0.47, 0], [0, 0.58, 0.05], [0.12, 0.47, 0]].map(a => new Vector3(...a))); add(g, new TubeGeometry(bridge, 20, 0.05, 10), metal);
    const grip = new Group(); grip.position.set(0.82, 0.08, 0); grip.rotation.z = 0.5; add(grip, new SphereGeometry(0.1, 20, 14), metal); add(grip, new CylinderGeometry(0.055, 0.07, 0.3, 20), metal, 0, -0.18); add(grip, new CylinderGeometry(0.1, 0.075, 0.95, 28), mat("dark", { color: "#5b2c1c" }), 0, -0.78); [-0.33, -1.25].forEach(y => add(grip, new TorusGeometry(0.095, 0.03, 10, 32), metal, 0, y, 0, Q)); add(grip, new TorusGeometry(0.09, 0.028, 10, 28), metal, 0, -1.38); g.add(grip);
    g.rotation.set(0.1, -0.3, 0.1); return { g, parts: { eyes, grip } };
  },
  // 元宇宙眼鏡：壹整片包到旁邊的鏡片。平常是暗紫色、金邊；戴上以後鏡片變亮、外圈和鏡腳發青光，鏡片上有幾條聲音條
  meta() {
    const g = new Group(), body = new MeshPhysicalMaterial({ color: "#2b2440", roughness: 0.28, clearcoat: 0.9 }), glow = new MeshStandardMaterial({ roughness: 0.35 }), dot = new MeshStandardMaterial({ roughness: 0.3 }), arms = [], sheet = visorSheet();
    const pane = (tex, more) => new MeshPhysicalMaterial({ map: tex, roughness: 0.12, clearcoat: 1, side: DoubleSide, emissive: "#ffffff", emissiveMap: tex, ...more }), bright = pane(visorArt(["#5a35d8", "#a24be6", "#e868c4", "#ffb07a"], 0.5), { transparent: true, depthWrite: false, emissiveIntensity: 0.5 });
    add(g, sheet, pane(visorArt(["#2a2350", "#43306e", "#5a3a70", "#6a4a62"], 0.22), { emissiveIntensity: 0.35 }), 0, 0, 0.01); const lit = add(g, sheet, bright, 0, 0, 0.018); lit.renderOrder = 1;
    add(g, visorTube(0, 0, 0.062, 12), body); add(g, visorTube(0.012, 0.052, 0.024, 8), glow); add(g, new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const x = -0.8 + i * 0.08; return new Vector3(x, 0.455 - 0.03 * Math.abs(x), bend(x) + 0.02); })), 60, 0.035, 10), gold());
    [-1, 1].forEach(k => {
      add(g, new SphereGeometry(0.05, 16, 12), dot, k * 1.15, 0.3, bend(1.15) + 0.03); add(g, new SphereGeometry(0.07, 18, 12), body, k * 0.2, -0.16, -0.05).scale.set(0.7, 1.5, 0.7);
      const arm = new Group(); arm.position.set(k * 1.17, 0.12, bend(1.16)); add(arm, box(0.09, 0.24, 1.25, 0.03), body, 0, 0, -0.575); add(arm, box(0.02, 0.05, 0.75, 0.006, 0.01), glow, k * 0.045, 0.02, -0.525); add(arm, box(0.09, 0.2, 0.42, 0.03), body, 0, -0.11, -1.34, -0.55); g.add(arm); arms.push(arm);
    });
    const white = new MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.6, transparent: true, depthWrite: false }), HIGH = [0.11, 0.2, 0.08, 0.16, 0.1], bars = HIGH.map((high, i) => { const x = 0.24 + i * 0.13, o = add(g, new PlaneGeometry(0.026, 1), white, x, 0.03, bend(x) + 0.035, 0, Math.atan(0.6 * x)); o.scale.y = high; o.renderOrder = 2; return o; });
    const off = new Color("#b9a26a"), ring = new Color("#4fdcf5"), hot = new Color("#d8fbff"), light = k => {
      glow.color.copy(off).lerp(ring, k); glow.emissive.set("#22c8ee"); glow.emissiveIntensity = 0.85 * k; dot.color.copy(off).lerp(hot, k); dot.emissive.set("#37d6f5"); dot.emissiveIntensity = 1.2 * k; glow.metalness = dot.metalness = 0.8 * (1 - k);
      bright.opacity = k; white.opacity = 0.9 * k; lit.visible = k > 0.01; bars.forEach(b => { b.visible = k > 0.01; });
    }, talk = t => bars.forEach((b, i) => { b.scale.y = t == null ? HIGH[i] : 0.06 + 0.2 * Math.abs(Math.sin(t * (9 + i * 1.7) + i * 1.3)); });
    light(0); g.rotation.set(0.14, -0.42, 0.03); return { g, parts: { arms, light, talk } };
  },
  "meta-on": () => { const m = MAKE.meta(); m.parts.light(1); return m; },
  // 深色的扁方小瓶：瓶口金環、軟木塞，正面壹顆金色水滴（不寫字）。上面沒裝滿，看得出是液體
  ink() {
    const g = new Group(), metal = gold(), glass = lens("#8fa0d8", 0.38), ink = new MeshPhysicalMaterial({ color: "#15123a", roughness: 0.2, clearcoat: 0.8, emissive: "#1d1760", emissiveIntensity: 0.22 }), cork = mat("wood", { color: "#c69a62", repeat: [0.5, 0.5] });
    add(g, box(1.34, 1.06, 0.62, 0.09, 0.2), ink, 0, -0.42); add(g, box(1.5, 1.5, 0.78, 0.1, 0.26), glass, 0, -0.28);
    add(g, new CylinderGeometry(0.3, 0.36, 0.34, 40), glass, 0, 0.6); add(g, new TorusGeometry(0.33, 0.07, 14, 48), metal, 0, 0.5, 0, Q); add(g, new TorusGeometry(0.33, 0.05, 14, 48), metal, 0, 0.78, 0, Q);
    add(g, new CylinderGeometry(0.29, 0.24, 0.42, 32), cork, 0, 0.98);
    const d = new Shape(); d.moveTo(0, 0.42); d.bezierCurveTo(0.05, 0.22, 0.27, 0.06, 0.27, -0.12); d.absarc(0, -0.12, 0.27, 0, PI, true); d.bezierCurveTo(-0.27, 0.06, -0.05, 0.22, 0, 0.42); add(g, push(d, 0.09, 0.03), new MeshStandardMaterial({ color: "#e8b94e", metalness: 0.35, roughness: 0.35, emissive: "#8a5a10", emissiveIntensity: 0.5 }), 0, -0.36, 0.42); // 平平的壹片：全金屬會照到暗的地方變黑
    const glare = add(g, new PlaneGeometry(0.07, 0.8), new MeshStandardMaterial({ color: "#fff", emissive: "#fff", emissiveIntensity: 0.6, transparent: true, opacity: 0.5, depthWrite: false }), -0.56, -0.2, 0.41); glare.rotation.z = -0.04;
    g.rotation.set(0.16, -0.42, -0.1); return { g, parts: {} };
  },
  // 口袋收音機：圓角的小盒子，左邊喇叭、右邊半圓的刻度和紅針，上面有提把和天線。不寫字。parts：cone 會震的喇叭、needle 指針、notes 三個音符（平常縮到看不見）
  radio() {
    const g = new Group(), metal = gold(), shell = new MeshPhysicalMaterial({ color: "#b8322c", roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.12 }), cream = new MeshStandardMaterial({ color: "#f3e6c6", roughness: 0.5 }), dark = new MeshStandardMaterial({ color: "#2a1c16", roughness: 0.8 }), cloth = mat("linen", { color: "#5a3d2a", rough: 0.9 }), glow = new MeshStandardMaterial({ color: "#ffd98a", roughness: 0.5, emissive: "#ffb547", emissiveIntensity: 0.55 }), knob = new MeshStandardMaterial({ color: "#d9a640", metalness: 0.35, roughness: 0.35 }), Z = 0.27; shell.userData.shell = true;
    add(g, box(1.86, 1.2, 0.5, 0.09, 0.24), shell); add(g, box(1.62, 0.96, 0.05, 0.02, 0.16), cream, 0, 0, Z - 0.02);
    const cone = new Group(); cone.position.set(-0.38, 0, Z); g.add(cone); add(g, new TorusGeometry(0.37, 0.035, 14, 60), metal, -0.38, 0, Z + 0.015); add(cone, new CylinderGeometry(0.36, 0.36, 0.02, 56), cloth, 0, 0, 0.005, Q); [0.27, 0.18].forEach(r => add(cone, new TorusGeometry(r, 0.014, 10, 48), dark, 0, 0, 0.02)); add(cone, new SphereGeometry(0.1, 28, 14, 0, PI * 2, 0, Q), metal, 0, 0, 0.012, Q).scale.y = 0.5;
    const half = new Shape(); half.absarc(0, 0, 0.32, 0, PI); add(g, push(half, 0.03, 0.008), glow, 0.42, 0.04, Z + 0.012); add(g, new TorusGeometry(0.32, 0.026, 12, 48, PI), metal, 0.42, 0.04, Z + 0.02); add(g, box(0.68, 0.05, 0.05, 0.01, 0.01), metal, 0.42, 0.03, Z + 0.02);
    for (let i = 0; i < 7; i++) { const a = PI * (i + 1) / 8; add(g, box(0.018, i % 3 ? 0.05 : 0.08, 0.01, 0.002, 0.004), dark, 0.42 + Math.cos(a) * 0.25, 0.04 + Math.sin(a) * 0.25, Z + 0.034).rotation.z = a - Q; }
    const needle = new Group(); needle.position.set(0.42, 0.05, Z + 0.045); add(needle, box(0.026, 0.22, 0.012, 0.002, 0.006), new MeshStandardMaterial({ color: "#c8201c", roughness: 0.4, emissive: "#c8201c", emissiveIntensity: 0.3 }), 0, 0.11); needle.rotation.z = 0.5; g.add(needle);
    [0.24, 0.6].forEach(x => { add(g, new CylinderGeometry(0.115, 0.125, 0.12, 32), knob, x, -0.24, Z + 0.05, Q); add(g, box(0.02, 0.09, 0.02, 0.004, 0.006), dark, x, -0.2, Z + 0.112); });
    const bar = new CatmullRomCurve3([[-0.56, 0.52], [-0.54, 0.76], [-0.36, 0.86], [0.2, 0.86], [0.38, 0.76], [0.4, 0.52]].map(([x, y]) => new Vector3(x, y, 0))); add(g, new TubeGeometry(bar, 60, 0.05, 14), metal);
    const rod = new Group(); rod.position.set(0.72, 0.56, -0.12); add(rod, new SphereGeometry(0.075, 18, 12), metal); add(rod, new CylinderGeometry(0.024, 0.03, 0.34, 14), metal, 0, 0.17); add(rod, new CylinderGeometry(0.015, 0.018, 0.22, 12), metal, 0, 0.44); add(rod, new SphereGeometry(0.045, 16, 12), metal, 0, 0.56); rod.rotation.z = -0.42; g.add(rod);
    [-0.6, 0.6].forEach(x => add(g, box(0.26, 0.09, 0.36, 0.02, 0.03), dark, x, -0.62));
    // 音符：兩個單的、壹個連著的
    const ink = new MeshStandardMaterial({ color: "#ffd866", roughness: 0.35, emissive: "#f0a820", emissiveIntensity: 0.55 }), head = (n, x) => { add(n, new SphereGeometry(0.13, 24, 16), ink, x, -0.2, 0, 0, 0, 0.35).scale.set(1.25, 0.9, 0.5); add(n, box(0.04, 0.5, 0.05, 0.008, 0.012), ink, x + 0.13, 0.06); };
    const notes = [0, 1, 2].map(i => { const n = new Group(); if (i === 1) { head(n, -0.22); head(n, 0.18); add(n, box(0.44, 0.1, 0.06, 0.01, 0.02), ink, 0.11, 0.28); } else { head(n, -0.08); const flag = new Shape(); flag.moveTo(0, 0); flag.quadraticCurveTo(0.24, -0.08, 0.2, -0.32); flag.quadraticCurveTo(0.14, -0.16, 0, -0.14); add(n, push(flag, 0.05, 0.008), ink, 0.05, 0.31); } n.position.set(-0.38, 0, Z); n.scale.setScalar(0.0001); g.add(n); return n; });
    g.rotation.set(0.14, -0.36, -0.05); return { g, parts: { cone, needle, notes, rod } };
  },
};
const KIT = { add, box, push, round };
Object.assign(MAKE, ringMakers(KIT));
export const watchArm = (k, ring) => makeArm(k, KIT, ring ? MAKE[ring]() : null); // ring：食指上還戴著哪個戒指
export const ITEM_IDS = Object.keys(MAKE).filter(k => k !== "letter");
export const makeItem = k => (MAKE[k] ? MAKE[k]() : null);
const POSE = {
  radio: ({ g, parts: { rod } }) => { rod.scale.setScalar(0.55); rod.rotation.z = -0.15; g.rotation.set(0.1, -0.16, 0); }, // 天線收短、轉正：位置讓給喇叭和指針
  us({ g, parts }) { g.rotation.set(0.16, -0.26, 0); parts.arms.forEach(a => { a.scale.z = 0.4; }); g.scale.y = 1.2; },
  regret({ g, parts }) { g.rotation.set(0.05, -0.12, 0.32); parts.grip.scale.y = 0.5; parts.grip.position.set(0.66, -0.06, 0); parts.grip.rotation.z = 0.1; },
  west({ g, parts }) { g.children[0].rotation.set(0.62, -0.22, 0); parts.lid.rotation.x = -1.7; },
  ring({ parts }) { parts.spin.rotation.set(0.5, -0.4, 0.1); },
  meta({ g, parts }) { g.rotation.set(0.14, -0.3, 0.02); g.scale.y = 1.12; parts.arms.forEach(a => { a.scale.z = 0.38; }); },
};
POSE["meta-on"] = POSE.meta;
export function makeIcon(k) { const m = makeItem(k); if (m && POSE[k]) POSE[k](m); return m; }
// 用變牌的時候演的：兩張都是牌背，長得壹模壹樣
export function makeRub() { const g = new Group(), cards = [cardAt(g, backArt(), -0.42, 0, -0.04, 0.14), cardAt(g, backArt(), 0.42, 0, 0.04, -0.14)]; g.rotation.x = -0.15; return { g, parts: { cards } }; }
