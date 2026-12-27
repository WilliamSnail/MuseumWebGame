// ================================================================
//  餐車的東西，立體的（three.js，12-25，翊文挑的「甲」：立體檯面在上、菜單在下）：八樣食物、托盤、刷卡機、昱佩嵐卡、棚子、燈串、牆和檯面。
//    makeFood(id)  id 跟菜單（CAS_MENU）同壹個；沒有這樣回 null。底是 y＝0、正面朝 +z，大約 1 寬
//    makeTray()    makeReader() → { g, o 斜的那塊機身, say(上面那行, 下面那行, 顏色), lamps(幾顆亮, 顏色) }
//    cardFace()    只要卡面的圖（還沒讀到是 null）
//    makeCard()    卡面用銀行的圖畫（web/public/bank/），先等 cardReady()；標誌改了這裡跟著改
//    makeStall()   棚子、燈串、牆、檯面，固定 STALL_W 寬，看得到多少由鏡頭決定
//  誰在用：檯面和刷卡（rooms/casino/casino_diner_3d.js）、菜單的小圖（tools/dev/shot/props.page.js 拍的 web/public/diner/m-*.webp）。
//  不畫品牌：瓶身的標籤是空白的。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { canvasOf, loadImg, texOf } from "./gl_stage.js";
import { mat } from "./gl_mats.js";

const PI = Math.PI, Q = PI / 2;
const std = (color, roughness = 0.6, more = {}) => new MeshStandardMaterial({ color, roughness, ...more });
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = !m.transparent; g.add(o); return o; };
const rect = (w, h, r) => { const s = new Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Q, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Q); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Q, PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, PI, PI * 1.5); return s; };
const push = (s, d, b = 0.02) => { const e = new ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 16 }); e.translate(0, 0, -(d - 2 * b) / 2); return e; };
const box = (w, h, d, b = 0.02, r = 0.03) => push(rect(w - 2 * b, h - 2 * b, r), d, b);
const lathe = (p, n = 48) => new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), n);
const cyl = (a, b, h, n = 40) => new CylinderGeometry(a, b, h, n), ball = (r, a = 20, b = 14) => new SphereGeometry(r, a, b);
const glass = (color = "#dfeef0", opacity = 0.28) => new MeshPhysicalMaterial({ color, roughness: 0.06, transparent: true, opacity, side: DoubleSide, depthWrite: false, clearcoat: 1, specularIntensity: 1 });
// 貼圖的那壹面：圓角的平面，整張圖剛好貼滿
const face = (w, h, r) => { const g = new ShapeGeometry(rect(w, h, r), 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
// 壹樣的東西排很多個，只畫壹次。at：[[x, y, z, 轉 x]…]
function many(g, geo, m, at) { const o = new InstancedMesh(geo, m, at.length), d = new Object3D(); at.forEach(([x, y, z, rx = 0], i) => { d.position.set(x, y, z); d.rotation.x = rx; d.updateMatrix(); o.setMatrixAt(i, d.matrix); }); o.castShadow = o.receiveShadow = !m.isMeshBasicMaterial; o.frustumCulled = false; g.add(o); return o; }

// ---------- 食物 ----------
// 表面不平的壹球（雞肉、炸物、菜葉）
const lump = (r, s) => { const g = ball(r, 28, 20), p = g.attributes.position, v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 6.3 / r + s) * Math.cos(v.y * 5.1 / r + s * 2) + 0.06 * Math.sin(v.z * 9 / r + s * 3)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
function bow(g, x, y, z, k = 1) { const m = std("#a3202f", 0.45), b = new Group(); [-1, 1].forEach(s => { add(b, new TorusGeometry(0.085, 0.03, 10, 28), m, s * 0.095, 0.02, 0, 0, 0, s * 0.35).scale.set(1.15, 0.72, 1); add(b, box(0.055, 0.2, 0.02, 0.006, 0.01), m, s * 0.06, -0.12, 0, 0, 0, s * 0.4); }); add(b, ball(0.045), m); b.position.set(x, y, z); b.scale.setScalar(k); g.add(b); }
const ticketTex = () => texOf(canvasOf(512, 280, g => { g.fillStyle = "#efdcae"; g.fillRect(0, 0, 512, 280); g.strokeStyle = "#a8782c"; g.lineWidth = 8; g.strokeRect(26, 26, 460, 228); g.lineWidth = 3; g.strokeRect(40, 40, 432, 200); g.fillStyle = "#a8782c"; g.translate(256, 140); for (let i = 0; i < 8; i++) { g.rotate(PI / 4); g.beginPath(); g.ellipse(0, -46, 12, 34, 0, 0, 7); g.fill(); } }));
const ticket = (w, map) => { const g = new Group(), h = w * 0.55; add(g, box(w, h, 0.03, 0.008, 0.03), std("#d8c08a", 0.8)); add(g, face(w - 0.02, h - 0.02, 0.03), std("#ffffff", 0.8, { map }), 0, 0, 0.017); return g; };
function wine(g, x, z, c) { const n = new Group(); add(n, lathe([[0, 0], [0.13, 0], [0.13, 0.012], [0.02, 0.03], [0.016, 0.3], [0.08, 0.35], [0.145, 0.47], [0.14, 0.6], [0.115, 0.72]]), glass("#ffffff", 0.3)); add(n, lathe([[0, 0.33], [0.07, 0.355], [0.13, 0.46], [0.135, 0.52], [0, 0.522]]), std(c, 0.1, { emissive: c, emissiveIntensity: 0.4 })); n.position.set(x, 0, z); g.add(n); }
const FOOD = {
  chicken(g) { // 紙盒裡三串烤雞肉
    const k = std("#c79b5c", 0.85); add(g, box(0.86, 0.5, 0.05, 0.01, 0.04), k, 0, 0.03, 0, -Q); [0.25, -0.25].forEach(z => add(g, box(0.86, 0.15, 0.03, 0.008, 0.02), k, 0, 0.1, z, z > 0 ? 0.25 : -0.25)); [-0.42, 0.42].forEach(x => add(g, box(0.5, 0.15, 0.03, 0.008, 0.02), k, x, 0.1, 0, 0, Q));
    [-0.14, 0.02, 0.17].forEach((z, i) => { const s = new Group(); add(s, cyl(0.012, 0.012, 1.05, 10), std("#d9bb82", 0.7), 0.1, 0, 0, 0, 0, Q); for (let j = 0; j < 4; j++) add(s, lump(0.088, i * 4 + j), std(["#8a4316", "#9c5120", "#7a3812"][(i + j) % 3], 0.28), -0.3 + j * 0.17, 0, 0).scale.set(1, 0.92, 0.95); s.position.set(0, 0.16 + i * 0.035, z); s.rotation.set(0, 0.05 * (i - 1), 0.05); g.add(s); });
  },
  tea(g) { // 壹大杯啤酒，泡沫滿出來
    add(g, cyl(0.235, 0.22, 0.56), std("#c96a00", 0.3, { emissive: "#8a3c00", emissiveIntensity: 0.5 }), 0, 0.32, 0); add(g, lathe([[0, 0], [0.27, 0], [0.28, 0.04], [0.275, 0.74], [0.255, 0.74], [0.25, 0.05], [0, 0.05]]), glass("#ffe9c0", 0.14));
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.17 * Math.sqrt((i % 7) / 7); add(g, ball(0.07 + (i % 3) * 0.012, 18, 12), std("#fff8e6", 0.9), Math.cos(a) * r, 0.68 + (i % 4) * 0.012, Math.sin(a) * r); }
    add(g, cyl(0.245, 0.24, 0.1), std("#fff4da", 0.9), 0, 0.62, 0); add(g, new TorusGeometry(0.19, 0.042, 14, 32, PI), glass("#fff3d8", 0.55), 0.27, 0.36, 0, 0, 0, -Q).scale.set(1, 0.85, 1); add(g, cyl(0.34, 0.34, 0.03), mat("dark"), 0, 0.015, 0);
  },
  sushi(g) { // 木台上三貫：鮭魚、鮪魚、鮭魚
    const w = mat("wood", { color: "#c08a4e" }), rice = std("#fdf8ec", 0.9), fish = texOf(canvasOf(256, 128, c => { c.fillStyle = "#ef7434"; c.fillRect(0, 0, 256, 128); c.strokeStyle = "#ffd6b0"; c.lineWidth = 9; for (let i = -2; i < 8; i++) { c.beginPath(); c.moveTo(i * 38, 0); c.quadraticCurveTo(i * 38 + 40, 60, i * 38 + 16, 128); c.stroke(); } }));
    add(g, box(1, 0.5, 0.06, 0.012, 0.03), w, 0, 0.13, 0, -Q); [-0.32, 0.32].forEach(x => add(g, box(0.08, 0.42, 0.1, 0.01, 0.01), w, x, 0.05, 0, -Q));
    [-0.3, 0, 0.3].forEach(x => { add(g, ball(0.13, 28, 18), rice, x, 0.235, 0).scale.set(0.92, 0.62, 1.5); add(g, ball(0.14, 32, 20), x ? std("#ffffff", 0.35, { map: fish }) : std("#d8344a", 0.35), x, 0.305, 0).scale.set(1, 0.42, 1.62); });
    add(g, box(0.27, 0.05, 0.19, 0.008, 0.02), std("#1c2620", 0.7), 0, 0.29, 0).scale.set(1.02, 3.2, 0.3);
  },
  feast(g) { // 壹盤飯糰、炸物、青菜、小番茄
    add(g, lathe([[0, 0.03], [0.3, 0.03], [0.52, 0.1], [0.54, 0.09], [0.32, 0], [0, 0]], 64), std("#dfe4ea", 0.25)); const tri = new Shape(); tri.moveTo(-0.15, 0); tri.quadraticCurveTo(-0.17, 0.03, 0, 0.28); tri.quadraticCurveTo(0.17, 0.03, 0.15, 0); tri.closePath();
    [[-0.24, 0.2, 0.35], [0, 0.27, 0], [0.24, 0.2, -0.3]].forEach(([x, z, r]) => { const o = new Group(); add(o, push(tri, 0.15, 0.03), std("#fbf7ea", 0.92)); add(o, box(0.12, 0.12, 0.19, 0.008, 0.01), std("#1b241e", 0.75), 0, 0.05, 0); o.position.set(x, 0.09, z); o.rotation.set(-0.12, r, 0); g.add(o); });
    [[-0.3, -0.06], [-0.12, -0.16], [0.08, -0.12], [0.28, -0.1], [-0.02, -0.02], [0.17, 0.02]].forEach(([x, z], i) => add(g, lump(0.12, i * 5), std(["#b8691c", "#c97a26", "#a85c16"][i % 3], 0.5), x, 0.17 + (i > 3 ? 0.13 : 0), z)); for (let i = 0; i < 7; i++) add(g, lump(0.075, i), std(i % 2 ? "#4f8a34" : "#6aa640", 0.7), -0.38 + i * 0.125, 0.12, -0.27);
    [[0.4, 0.08], [-0.42, 0.06]].forEach(([x, z]) => add(g, ball(0.06), std("#cf2f22", 0.25), x, 0.16, z));
  },
  juice(g) { // 葡萄酒：壹瓶、壹杯
    add(g, lathe([[0, 0], [0.16, 0], [0.17, 0.02], [0.17, 0.55], [0.14, 0.66], [0.062, 0.76], [0.058, 1.02], [0.07, 1.02], [0.07, 1.07], [0, 1.07]]), std("#16261a", 0.12, { metalness: 0.1 }), -0.2, 0, -0.05); add(g, cyl(0.173, 0.173, 0.26, 48), std("#efe2c0", 0.85), -0.2, 0.32, -0.05); add(g, cyl(0.074, 0.074, 0.17), std("#6d1726", 0.4), -0.2, 1, -0.05); wine(g, 0.22, 0.1, "#7a0f24");
  },
  admiral(g) { // 白蘭地：藍布上壹瓶、壹個矮杯
    add(g, box(1, 0.72, 0.02, 0.006, 0.02), mat("velvet", { color: "#27406e", repeat: [2, 2] }), 0, 0.005, 0, -Q, 0, 0.12); add(g, lathe([[0, 0.02], [0.22, 0.02], [0.25, 0.06], [0.25, 0.36], [0.2, 0.47], [0.075, 0.55], [0.07, 0.68], [0.09, 0.69], [0.09, 0.72], [0, 0.72]]), std("#a4500e", 0.1, { emissive: "#7a3004", emissiveIntensity: 0.35 }), -0.2, 0, -0.06);
    add(g, cyl(0.254, 0.254, 0.17, 48), std("#f1e4c4", 0.85), -0.2, 0.2, -0.06); add(g, cyl(0.085, 0.085, 0.14), mat("brass"), -0.2, 0.76, -0.06);
    const n = new Group(); add(n, lathe([[0, 0], [0.13, 0], [0.13, 0.012], [0.02, 0.03], [0.018, 0.12], [0.1, 0.17], [0.17, 0.28], [0.16, 0.38], [0.115, 0.48]]), glass("#ffffff", 0.3)); add(n, lathe([[0, 0.145], [0.09, 0.175], [0.15, 0.26], [0, 0.262]]), std("#c86a12", 0.1, { emissive: "#a04c06", emissiveIntensity: 0.5 })); n.position.set(0.27, 0.02, 0.13); g.add(n);
  },
  ticket1(g) { // 壹張券，綁緞帶
    const t = ticket(0.86, ticketTex()), red = std("#a3202f", 0.45), r = new Group(); t.position.set(0, 0.3, 0); t.rotation.set(-0.35, 0, 0.05); g.add(t); add(r, box(0.07, 0.49, 0.045, 0.006, 0.01), red); add(r, box(0.88, 0.07, 0.045, 0.006, 0.01), red); bow(r, 0, 0.02, 0.07, 1.1); t.add(r); add(g, box(0.5, 0.06, 0.24, 0.012, 0.02), mat("wood", { color: "#8d5a2e" }), 0, 0.04, 0.02);
  },
  ticket11(g) { // 十壹張券排成扇子
    const f = new Group(), map = ticketTex(); for (let i = 0; i < 11; i++) { const t = ticket(0.62, map), p = new Group(); t.rotation.z = Q; t.position.y = 0.42; p.add(t); p.rotation.z = (5 - i) * 0.165; p.position.z = i * 0.018; f.add(p); } f.position.set(0, 0.1, -0.05); f.rotation.x = -0.18; g.add(f); bow(g, 0, 0.2, 0.2, 1.35); add(g, box(0.5, 0.08, 0.26, 0.012, 0.02), mat("wood", { color: "#8d5a2e" }), 0, 0.04, 0.02);
  },
};
export const FOODS = Object.keys(FOOD);
export function makeFood(id) { if (!FOOD[id]) return null; const g = new Group(); FOOD[id](g); return g; }

// ---------- 托盤 ----------
export function makeTray() {
  const g = new Group(), b = mat("brass"), rim = rect(1.52, 0.88, 0.12); rim.holes.push(rect(1.4, 0.76, 0.1));
  add(g, box(1.5, 0.86, 0.05, 0.015, 0.1), mat("wood", { color: "#8a5426", repeat: [1.4, 1] }), 0, 0.03, 0, -Q); add(g, push(rim, 0.1, 0.015), mat("dark", { color: "#5d3518" }), 0, 0.075, 0, -Q);
  [-1, 1].forEach(s => add(g, new TorusGeometry(0.13, 0.022, 10, 24, PI), b, s * 0.75, 0.08, 0, -Q, 0, -s * Q)); return g;
}

// ---------- 刷卡機：斜斜的機身，螢幕在上、按鍵在下。卡是用感應的（翊文 12-25：「刷卡應該用感應的就好了」），靠在按鍵上面，不擋螢幕 ----------
const TONE = { idle: ["#143246", "#0c202e", "#d9ecf7"], wait: ["#143a55", "#0b2234", "#ffe6a8"], ok: ["#0f4a2f", "#0a2f1f", "#b4ffd0"], no: ["#4a1c1c", "#2c1010", "#ffd0c4"] };
const FONT = "'Noto Serif TC', serif";
export const LEAN = -0.5; // 機身往後靠多少；卡靠上去也是這個斜度
export function makeReader() {
  const g = new Group(), o = new Group(), body = std("#333b43", 0.42), W = 0.96, H = 1.2;
  add(o, box(W, H, 0.2, 0.035, 0.1), body, 0, 0, 0); add(o, box(W - 0.08, 0.56, 0.03, 0.008, 0.05), std("#0c1114", 0.2), 0, 0.25, 0.1);
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 304; const c = cv.getContext("2d"), map = texOf(cv);
  add(o, face(W - 0.14, 0.487, 0.03), new MeshBasicMaterial({ map, toneMapped: false }), 0, 0.25, 0.118);
  const keys = { "#dfe3e6": [], "#c4453f": [], "#d2a838": [], "#2f9a5c": [] }; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) keys[r === 2 ? ["#c4453f", "#d2a838", "#2f9a5c"][k] : "#dfe3e6"].push([-0.24 + k * 0.24, -0.15 - r * 0.145, 0.11]);
  for (const t in keys) many(o, box(0.18, 0.1, 0.04, 0.01, 0.02), std(t, 0.5), keys[t]);
  const leds = Array.from({ length: 4 }, (_, i) => add(o, box(0.13, 0.032, 0.02, 0.006, 0.01), new MeshBasicMaterial({ color: "#33424a", toneMapped: false }), -0.27 + i * 0.18, 0.558, 0.1));
  o.rotation.x = LEAN; o.position.set(0, 0.57, 0); g.add(o); add(g, box(0.76, 0.4, 0.5, 0.03, 0.06), std("#1a1f24", 0.5), 0, 0.2, -0.16);
  const line = (t, y, px, color, bold) => { do { c.font = `${bold} ${px}px ${FONT}`; px -= 4; } while (c.measureText(t).width > 470 && px > 40); c.fillStyle = color; c.fillText(t, 256, y); };
  let now = "";
  const it = {
    g, o,
    say(top, low = "", tone = "idle") { const key = [top, low, tone].join("|"); if (key === now) return; now = key; const [a, b, ink] = TONE[tone], q = c.createLinearGradient(0, 0, 0, 304); q.addColorStop(0, a); q.addColorStop(1, b); c.fillStyle = q; c.fillRect(0, 0, 512, 304); c.textAlign = "center"; c.textBaseline = "middle"; line(top, low ? 92 : 156, 104, ink, 700); if (low) line(low, 214, 118, "#ffffff", 700); map.needsUpdate = true; },
    lamps(n, color = "#5dff9b") { leds.forEach((l, i) => l.material.color.set(i < n ? color : "#33424a")); },
  };
  it.say("歡迎"); it.lamps(1, "#7fd0ff"); return it;
}

// ---------- 昱佩嵐卡：跟銀行首頁的卡面同壹套圖（css/rooms/bank/bank_mark.css 的 bank-plate） ----------
const BANK = name => `${import.meta.env.BASE_URL}bank/${name}`;
let cardMap = null, asked = null;
const svg = async name => { const r = await fetch(BANK(name)); return r.ok ? loadImg(await r.text()) : null; }; // 圖上沒有寫大小，要先補上，不然有的瀏覽器畫不出來。補的是正方形，圖會在正中間
export const cardReady = () => asked || (asked = Promise.all([loadImg(BANK("brush.webp")), svg("card-y.svg"), svg("chip.svg"), svg("icon.svg"), svg("word.svg")].map(p => p.catch(() => null))).then(([brush, y, chip, icon, word]) => {
  const W = 1000, H = 630, cv = canvasOf(W, H, g => {
    const v = g.createLinearGradient(0, H * 0.2, W, H * 0.8); [[0, "#263748"], [0.4, "#32475C"], [0.74, "#48617A"], [1, "#3A5167"]].forEach(a => v.addColorStop(...a)); g.fillStyle = v; g.fillRect(0, 0, W, H);
    if (brush) { g.globalCompositeOperation = "soft-light"; g.fillStyle = g.createPattern(brush, "repeat"); g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }
    if (y) g.drawImage(y, W * 0.84 - H * 0.775, H * 0.75 - H * 0.775, H * 1.55, H * 1.55);
    if (icon) { g.save(); g.beginPath(); g.arc(112, 110, 50, 0, 7); g.clip(); g.drawImage(icon, 112 - 66, 110 - 66, 132, 132); g.restore(); }
    if (word) g.drawImage(word, 190, 110 - 216, 432, 432); if (chip) g.drawImage(chip, 58, 240, 104, 104);
    g.fillStyle = "#EEF2F5"; g.textBaseline = "middle"; g.font = "700 40px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif"; g.fillText("簽帳金融卡", 58, 556); g.textAlign = "right"; g.fillText("• • • •  1224", 942, 556);
  });
  cardMap = texOf(cv); cardMap.anisotropy = 8; cardMap.userData.keep = true;
}));
export const cardFace = () => cardMap && cardMap.image; // 只要卡面那張圖的用這個，不用整張卡做出來再拿
export const CARD_W = 0.98;
export function makeCard() { const g = new Group(), h = CARD_W * 0.63; add(g, box(CARD_W, h, 0.024, 0.005, 0.045), std("#2b3e52", 0.4, { metalness: 0.4 })); add(g, face(CARD_W - 0.004, h - 0.004, 0.046), std("#f4f8ff", 0.7, { map: cardMap, envMapIntensity: 0.25 }), 0, 0, 0.0135); return g; }

// 感應的圈：跟卡壹樣形狀的亮框
export function makeWave() { const s = rect(1, 0.68, 0.12); s.holes.push(rect(0.95, 0.63, 0.1)); return new Mesh(new ShapeGeometry(s, 12), new MeshBasicMaterial({ color: "#9fe8ff", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false })); }

// ---------- 攤子 ----------
export const STALL_W = 13;
const haloTex = () => texOf(canvasOf(128, 128, c => { const r = c.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, "#ffd98acc"); r.addColorStop(0.3, "#ffb84a55"); r.addColorStop(1, "#0000"); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }));
// 棚子：壹條紅壹條白的布，下面圓圓的邊，前面壹根銅桿；燈串掛在下面
function awning(sw) {
  const g = new Group(), n = Math.ceil(STALL_W / sw / 2) * 2 + 1, at = [[], []], cut = new Shape(), r = sw / 2 - 0.002; for (let i = 0; i < n; i++) at[i % 2].push((i - (n - 1) / 2) * sw);
  cut.moveTo(-r, 0); cut.lineTo(-r, -0.06); cut.absarc(0, -0.06, r, PI, PI * 2); cut.lineTo(r, 0);
  ["#f1e4c6", "#8f1f2c"].forEach((t, i) => { const m = std(t, 0.85); many(g, box(sw - 0.004, 0.62, 0.03, 0.004, 0.004), m, at[i].map(x => [x, 0.2, -0.2, -0.95])); many(g, push(cut, 0.03, 0.004), m, at[i].map(x => [x, 0.02, 0.05])); });
  add(g, cyl(0.03, 0.03, STALL_W, 12), mat("brass"), 0, 0.03, 0.05, 0, 0, Q); g.traverse(o => { o.castShadow = false; }); return g; // 影子不投下來，不然牆和檯面太暗
}
function bulbs(halo) {
  const g = new Group(), n = Math.round(STALL_W / 0.42), wire = [], at = []; for (let i = 0; i <= n * 8; i++) { const t = i / 8; wire.push(new Vector3((t - n / 2) * 0.42, -0.1 * Math.sin(Q * (t % 2)), 0)); if (i % 8 === 0) at.push([wire[i].x, wire[i].y - 0.06, 0.03]); }
  add(g, new TubeGeometry(new CatmullRomCurve3(wire), n * 8, 0.008, 6), std("#2c2016", 0.8)).castShadow = false; many(g, ball(0.045, 16, 12), new MeshBasicMaterial({ color: "#ffdf93" }), at.map(([x, y]) => [x, y, 0])); const glow = many(g, new PlaneGeometry(0.5, 0.5), new MeshBasicMaterial({ map: halo, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }), at); glow.renderOrder = 2; g.userData.glow = glow.material; return g;
}
export function makeStall() {
  const g = new Group(), halo = haloTex(), roof = awning(0.32), lights = bulbs(halo), planks = [[], []]; for (let i = -12; i <= 12; i++) planks[Math.abs(i) % 2].push([i * 0.55, 2.5, -1.5]);
  ["#52301a", "#5a351c"].forEach((c, i) => many(g, box(0.545, 10, 0.08, 0.015, 0.01), mat("wood", { color: c, repeat: [0.3, 2] }), planks[i])); // 牆
  add(g, box(STALL_W, 2.4, 0.1, 0.02, 0.02), mat("wood", { color: "#9a6234", repeat: [0.35, 0.35] }), 0, -0.05, -0.2, -Q); add(g, box(STALL_W, 0.035, 0.03, 0.008, 0.01), mat("brass"), 0, -0.12, 1.005); add(g, box(STALL_W, 1.4, 0.08, 0.01, 0.01), mat("wood", { color: "#5b341a", repeat: [0.6, 0.6] }), 0, -0.84, 0.94); // 檯面、銅邊、前面的木板
  g.add(roof, lights);
  const spot = (s, opacity) => { const p = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, opacity })); p.scale.set(s, s * 0.8, 1); g.add(p); return p; }; // 牆上壹團燈光
  return { g, roof, lights, spot };
}
