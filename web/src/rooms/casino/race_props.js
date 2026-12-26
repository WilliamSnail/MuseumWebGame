// ================================================================
//  佩佩賽跑的走廊和小東西（three.js，12-26）：race_3d.js 用。大小：壹格是 1，佩佩高 1。
//    makeHall(L)     走廊：木地板、地毯跑道（0～L 格，寫號碼）、牆、畫、壁燈、終點的旗子
//    makeRibbon()    衝線的彩帶；.userData.cut(0～1) 斷開多少
//    makeCushion(圖, 好了)、makeBanana()   抱枕、香蕉皮；.userData.d 是 1、-1，跟規則的 things 壹樣。圖是館友那個抱枕的 svg，沒給就是粉紅的
//    makeConfetti(n) 紙片；.at(x) 從哪裡撒（往左右兩邊噴，在佩佩後面）、.set(秒) 撒到第幾秒，0 是收起來
// ================================================================
import { AdditiveBlending, BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { loadImg } from "../cellar/gl_kit.js";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, seeded, texOf } from "../../fx/gl_stage.js";

const WALL = -1.75, FONT = "'Noto Serif TC', serif";
const box = (w, h, d, m, x, y, z) => { const o = new Mesh(new BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }, flat = (w, h, m, x, y, z) => { const o = new Mesh(new PlaneGeometry(w, h), m); o.position.set(x, y, z); return o; };

// 跑道的字：壹張長條，壹格 96 點
const laneTex = L => texOf(canvasOf((L + 1) * 96, 144, (g, w, h) => {
  g.fillStyle = "#8e2f36"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle";
  for (let i = 0; i <= L; i++) { const x = i * 96; if (i === L) { for (let a = 0; a < 6; a++) for (let b = 0; b < 9; b++) { g.fillStyle = (a + b) % 2 ? "#2b1712" : "#f7ead0"; g.fillRect(x + a * 16, b * 16, 16, 16); } continue; } if (i % 2) { g.fillStyle = "#9c3a3f"; g.fillRect(x, 0, 96, h); } g.fillStyle = "#e9c57a"; g.fillRect(x - 1, 8, 2, h - 16); g.font = `700 30px ${FONT}`; if (i) g.fillText(String(i), x + 48, 122); }
}));
// 牆上的畫：遠山、月亮、花瓶，三種輪流
const artTex = k => texOf(canvasOf(192, 144, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); [["#e8c99a", "#b9735a"], ["#3f5570", "#8aa0a8"], ["#cfd8c0", "#8fa58c"]][k].forEach((c, i) => sky.addColorStop(i, c)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (k < 2) { g.fillStyle = k ? "#f3ecd0" : "#f7e2b0"; g.beginPath(); g.arc(k ? 142 : 58, 42, 17, 0, 7); g.fill(); ["#6d5a5e", "#4b4550", "#33303a"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 12) g.lineTo(x, 84 + i * 19 - 20 * Math.abs(Math.sin(x / (40 - i * 7) + i + k))); g.lineTo(w, h); g.fill(); }); }
  else { g.fillStyle = "#7a5a40"; g.fillRect(0, 112, w, 32); g.fillStyle = "#3f6f86"; g.beginPath(); g.ellipse(96, 98, 22, 27, 0, 0, 7); g.fill(); g.fillRect(86, 62, 20, 16); [[70, 44, "#d9606a"], [96, 30, "#f0c04c"], [122, 46, "#e88a5a"]].forEach(([x, y, c]) => { g.strokeStyle = "#4b6b3c"; g.lineWidth = 4; g.beginPath(); g.moveTo(96, 66); g.lineTo(x, y); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); }); }
}));
const flagTex = () => texOf(canvasOf(160, 256, (g, w, h) => { g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w / 2, h - 44); g.lineTo(0, h); g.closePath(); g.clip(); g.fillStyle = "#a02c34"; g.fillRect(0, 0, w, h); g.strokeStyle = "#f0cf86"; g.lineWidth = 8; g.strokeRect(12, 8, w - 24, h * 2); g.fillStyle = "#fff0cf"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 82px ${FONT}`; g.fillText("終", w / 2, 66); g.fillText("點", w / 2, 156); }));
const paperTex = () => texOf(canvasOf(64, 64, g => { g.fillStyle = "#b98d70"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#c29879"; g.fillRect(0, 0, 32, 64); }), true);
const glowTex = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, "#ffe2a8c0"); r.addColorStop(0.4, "#ffcf8040"); r.addColorStop(1, "#ffcf8000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));

export function makeHall(L) {
  const g = new Group(), x0 = -9, x1 = L + 9, W = x1 - x0, cx = (x0 + x1) / 2, brass = mat("brass"), wood = mat("wood", { color: "#a9713f", repeat: [W / 3, 0.6] });
  const floor = new Mesh(new PlaneGeometry(W, 12), mat("wood", { color: "#8a5a38", repeat: [W / 4, 3] })); floor.rotation.x = -Math.PI / 2; floor.position.set(cx, -0.03, WALL + 6); floor.receiveShadow = true;
  const lane = new Mesh(new PlaneGeometry(L + 1, 1.7), new MeshLambertMaterial({ map: laneTex(L) })); lane.rotation.x = -Math.PI / 2; lane.position.set(L / 2, 0, 0.05); lane.receiveShadow = true;
  const paper = paperTex(); paper.repeat.set(W * 1.6, 1); const wall = flat(W, 9, new MeshLambertMaterial({ map: paper }), cx, 4.4, WALL); wall.receiveShadow = true;
  g.add(floor, lane, wall, box(W, 0.86, 0.08, wood, cx, 0.4, WALL + 0.05), box(W, 0.07, 0.16, brass, cx, 0.86, WALL + 0.06), box(L + 1, 0.035, 0.05, brass, L / 2, 0, -0.82), box(L + 1, 0.035, 0.05, brass, L / 2, 0, 0.92));
  const arts = [0, 1, 2].map(k => new MeshLambertMaterial({ map: artTex(k), emissive: "#ffffff", emissiveIntensity: 0.05 })), shade = new MeshBasicMaterial({ color: "#ffe9bd" }), glow = new MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: AdditiveBlending });
  for (let x = -6.6, i = 0; x < L + 8; x += 3.3, i++) { if (Math.abs(x - L - 1.8) > 1.5) g.add(box(1.72, 1.34, 0.1, brass, x, 2.2, WALL + 0.06), flat(1.5, 1.12, arts[i % 3], x, 2.2, WALL + 0.12)); const lx = x + 1.65; if (Math.abs(lx - L - 1.8) < 0.7) continue; const bulb = new Mesh(new CylinderGeometry(0.1, 0.16, 0.24, 14), shade); bulb.position.set(lx, 2.45, WALL + 0.22); g.add(bulb, box(0.06, 0.34, 0.12, brass, lx, 2.2, WALL + 0.1), flat(2.2, 2.2, glow, lx, 2.45, WALL + 0.14)); }
  g.add(flat(0.78, 1.25, new MeshLambertMaterial({ map: flagTex(), transparent: true, side: DoubleSide }), L + 1.8, 1.72, WALL + 0.16), box(0.95, 0.06, 0.06, brass, L + 1.8, 2.36, WALL + 0.16)); // 掛在終點右邊：贏的那隻疊再高也不會擋到
  return g;
}

// 金白相間的彩帶斜斜拉過終點：後面那根在左、前面那根在右邊外面，都不擋佩佩。斷掉以後兩截往左右兩邊飄起來
export function makeRibbon() {
  const g = new Group(), brass = mat("brass"), A = new Vector3(-0.7, 0.95, -1.02), B = new Vector3(1.0, 0.95, 1.12), long = A.distanceTo(B) / 2, way = Math.atan2(-(B.z - A.z), B.x - A.x);
  const cloth = texOf(canvasOf(256, 32, (c, w, hi) => { c.fillStyle = "#fffaf0"; c.fillRect(0, 0, w, hi); c.fillStyle = "#f2b632"; for (let x = -32; x < w; x += 64) { c.beginPath(); c.moveTo(x, hi); c.lineTo(x + 32, hi); c.lineTo(x + 56, 0); c.lineTo(x + 24, 0); c.fill(); } })), m0 = new MeshLambertMaterial({ map: cloth, emissiveMap: cloth, emissive: "#ffffff", emissiveIntensity: 0.35, side: DoubleSide });
  for (const at of [A, B]) { const p = new Mesh(new CylinderGeometry(0.045, 0.045, 1.15, 14), brass), b = new Mesh(new SphereGeometry(0.09, 16, 12), brass), f = new Mesh(new CylinderGeometry(0.2, 0.24, 0.06, 20), brass); p.position.set(at.x, 0.57, at.z); b.position.set(at.x, 1.18, at.z); f.position.set(at.x, 0.03, at.z); p.castShadow = true; g.add(p, b, f); }
  const half = [[A, way, Math.PI * 0.93], [B, way + Math.PI, 0.08 + Math.PI * 2]].map(([at, from, to]) => { const pin = new Group(), geo = new PlaneGeometry(long, 0.3, 14, 1); geo.translate(long / 2, 0, 0); const m = new Mesh(geo, m0); m.castShadow = true; pin.position.copy(at); pin.rotation.order = "YZX"; pin.add(m); g.add(pin); return [pin, m, from, to]; });
  g.userData.cut = k => half.forEach(([pin, m, from, to]) => { const e = 1 - (1 - k) ** 2; pin.rotation.y = from + (to - from) * e; pin.rotation.z = 0.75 * Math.sin(k * Math.PI * 0.8) + 0.05 * k; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / long, y0 = i <= 14 ? 0.15 : -0.15; p.setY(i, y0 + 0.16 * k * u * Math.sin(u * 7 - k * 6)); p.setZ(i, 0.12 * k * u * Math.cos(u * 6 - k * 5)); } p.needsUpdate = true; });
  g.userData.cut(0); return g;
}

export function makeCushion(svg, ready) {
  const g = new Group(), geo = new SphereGeometry(1, 28, 18), p = geo.attributes.position, v = new Vector3(), q = (n, e) => Math.sign(n) * Math.abs(n) ** e;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const x = q(v.x, 0.42), z = q(v.z, 0.42), fat = 1 - 0.62 * Math.max(Math.abs(x), Math.abs(z)) ** 4; p.setXYZ(i, x * 0.36, 0.13 + q(v.y, 0.8) * 0.13 * fat, z * 0.32); } geo.computeVertexNormals();
  const m = new Mesh(geo, mat("velvet", { color: "#e58aa0" })), b = new Mesh(new SphereGeometry(0.035, 10, 8), new MeshLambertMaterial({ color: "#fff1d8" })); b.position.y = 0.255; m.castShadow = true; g.add(m, b); g.userData.d = 1;
  if (svg) loadImg(svg).then(im => { if (!im) return; const t = texOf(canvasOf(256, 256, c => c.drawImage(im, 0, 0, 256, 256))), top = new Mesh(new PlaneGeometry(1.05, 1.05), new MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.3, side: DoubleSide, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.3 })); top.rotation.x = -0.62; top.position.set(0, 0.36, -0.04); top.castShadow = true; m.visible = b.visible = false; g.add(top); ready(); }); // 館友自己的抱枕：靠著放，看得到上面印的
  return g;
}

export function makeBanana() {
  const g = new Group(), skin = new MeshLambertMaterial({ color: "#f6c92f", emissive: "#f6c92f", emissiveIntensity: 0.18 }), tip = new MeshLambertMaterial({ color: "#6b4a22" });
  for (let i = 0; i < 4; i++) { const arm = new Group(), c = new CatmullRomCurve3([[0.02, 0.25, 0], [0.13, 0.24, 0], [0.26, 0.11, 0], [0.4, 0.04, 0]].map(a => new Vector3(...a))), m = new Mesh(new TubeGeometry(c, 14, 0.075, 8), skin), e = new Mesh(new SphereGeometry(0.06, 8, 6), tip); m.scale.z = 1.25; m.castShadow = true; e.position.set(0.41, 0.045, 0); arm.add(m, e); arm.rotation.y = i * Math.PI / 2 + 0.5; g.add(arm); }
  const stem = new Mesh(new CylinderGeometry(0.035, 0.06, 0.16, 8), tip); stem.position.y = 0.34; stem.rotation.z = 0.25; g.add(stem); g.userData.d = -1; return g;
}

export function makeConfetti(n) {
  const mesh = new InstancedMesh(new PlaneGeometry(0.1, 0.15), new MeshBasicMaterial({ side: DoubleSide }), n), o = new Object3D(), r = seeded(77), c = new Color();
  const l = Array.from({ length: n }, (_, i) => { mesh.setColorAt(i, c.set(["#f3c33d", "#fff3d6", "#4fa86b", "#6aa8d8", "#f08a5a"][i % 5])); const s = i % 2 ? 1 : -1; return [s, s > 0 ? 0.7 + r() * 0.9 : 0.8 + r() * 1.6, s > 0 ? 1.4 + r() * 0.9 : 2 + r() * 1.7, r() * 9, r() * 0.3, -0.55 - r() * 0.7]; });
  mesh.frustumCulled = false; mesh.count = 0; let from = 0;
  return { mesh, at(x) { from = x; }, set(s) { mesh.count = s > 0 && s < 3 ? n : 0; if (!mesh.count) return; l.forEach(([way, v, up, w, late, z], i) => { const t = Math.max(0, s - late), air = Math.min(t, 0.5 + t * 0.6); o.position.set(from + way * (0.55 + v * air), Math.max(0.03, 0.3 + up * t - 2.2 * t * t), z); o.rotation.set(w + t * 7, w * 2 + t * 5, w); o.scale.setScalar(t > 0 ? Math.min(1, t * 8) * (1 - Math.max(0, (s - 2.4) / 0.6)) : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; } };
}
