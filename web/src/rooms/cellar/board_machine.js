// ================================================================
//  地下的大機關（立體的）：拉桿、吊著的大空畫框、書架、推車、轉台，還有只是好看的擺設（規劃 docs/規劃/玩法/地下大機關.md）
//    每個 make…() → Group，原點在地上；.userData.m 是操作它的東西（set 直接擺成某個樣子，0～1）
//      makeLever()   set(k)   0 還沒拉（靠左）、1 拉下去了（靠右）
//      makeHang()    set(k)   0 吊著、1 掉在地上。影子另外畫在地上：.userData.m.shade
//      makeShelf()   set(k)   0 站著（兩塊紅木楔壓著）、1 往指定的方向倒平，底座留在原地；makeBooks() 倒出來的書，高壹階
//      makeCart()   空的平板車；推的時候整台移動，輪子 spin(弧度)
//      makeDeck()    2×2 的方木台，轉的時候整個 rotation.y
//    認得出能不能動：會動的都有黃銅邊、紅色的把手，外圈描亮的線；只是擺設的顏色暗、描黑線，沒有紅也沒有亮的銅。
// ================================================================
import { AdditiveBlending, BackSide, BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { canvasOf, plane, seeded, texOf } from "./gl_kit.js";
import { LV } from "./board_turn.js";

// ---------- 貼圖（畫壹次，大家共用） ----------
const pics = new Map(), pic = (id, w, h, draw) => { if (!pics.has(id)) { const t = texOf(canvasOf(w, h, draw)); t.userData = { keep: true }; pics.set(id, t); } return pics.get(id); };
const wood = (id, base, dark, light, rows = 4) => pic(id, 256, 256, g => { // 木板：幾片、木紋、板縫
  const r = seeded([...id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)), p = 256 / rows; g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < rows; i++) { g.globalAlpha = r() * 0.28; g.fillStyle = r() < 0.5 ? dark : light; g.fillRect(0, i * p, 256, p); for (let j = 0; j < 12; j++) { g.globalAlpha = 0.12 + r() * 0.22; g.strokeStyle = r() < 0.6 ? dark : light; g.lineWidth = 0.7 + r() * 1.6; const y = i * p + 4 + r() * (p - 8), x = r() * 160; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 3, x + 80, y + 4, x + 60 + r() * 120, y + 1); g.stroke(); } g.globalAlpha = 1; g.fillStyle = dark; g.fillRect(0, i * p, 256, 3); g.globalAlpha = 0.45; g.fillStyle = light; g.fillRect(0, i * p + 3, 256, 2); g.globalAlpha = 1; }
});
const metal = (id, a, b, c) => pic(id, 64, 64, g => { const l = g.createLinearGradient(0, 0, 20, 64); l.addColorStop(0, a); l.addColorStop(0.5, b); l.addColorStop(1, c); g.fillStyle = l; g.fillRect(0, 0, 64, 64); });
const T = { oak: () => wood("oak", "#8a5c36", "#3b2212", "#c08d5a"), old: () => wood("old", "#5e4936", "#2a1d14", "#86705a"), deck: () => wood("deck", "#a87342", "#4a2b14", "#dba871", 4), gilt: () => wood("gilt", "#a5752c", "#4a2c0c", "#e9c069", 2), ebony: () => wood("ebony", "#5a3a22", "#1e1009", "#8a6038", 2), brass: () => metal("brass", "#ffe2a0", "#d09b42", "#7a5220"), iron: () => metal("iron", "#8b8f97", "#565a63", "#2b2d33"), red: () => metal("red", "#ff8a6a", "#d3372a", "#7d140f"), grey: () => metal("grey", "#6f6a62", "#4d4943", "#2c2a27") };
const lamb = (map, more) => new MeshLambertMaterial(Object.assign({ map, emissiveMap: map, emissive: new Color("#ffffff"), emissiveIntensity: 0.26 }, more));
const HOT = "#ffd978", INK = "#120a06"; // 會動的描亮線，擺設描黑線

// 壹個零件：外面描壹圈線（同樣的形狀放大壹點，只畫背面）
function kit(line, e = 0.016) {
  const mats = {}, out = new MeshBasicMaterial({ color: line, side: BackSide }), g = new Group();
  const mat = k => mats[k] || (mats[k] = lamb(T[k]()));
  const put = (geo, big, k, [x, y, z], parent = g) => { const m = new Mesh(geo, typeof k === "string" ? mat(k) : k); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.cap3d = true; if (big) m.add(new Mesh(big, out)); parent.add(m); return m; };
  const box = ([w, h, d], k, at, parent, edge = e) => put(new BoxGeometry(w, h, d), edge ? new BoxGeometry(w + edge * 2, h + edge * 2, d + edge * 2) : null, k, at, parent);
  const rod = (r, h, k, at, parent, r2 = r, n = 14, edge = e) => put(new CylinderGeometry(r2, r, h, n), edge ? new CylinderGeometry(r2 + edge, r + edge, h + edge * 2, n) : null, k, at, parent);
  const ball = (r, k, at, parent) => put(new SphereGeometry(r, 16, 12), new SphereGeometry(r + e, 16, 12), k, at, parent);
  return { g, box, rod, ball, mat };
}
const flat = (map, w, d, y, more) => { const m = new Mesh(plane, new MeshBasicMaterial(Object.assign({ map, transparent: true, depthWrite: false }, more))); m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.y = y; return m; };

// ---------- 會動的 ----------
export function makeLever() { // 放在矮柱子上面，左右扳
  const k = kit(HOT), arm = new Group(); k.box([0.62, 0.09, 0.4], "iron", [0, 0.045, 0]); [-0.24, 0.24].forEach(x => [-0.13, 0.13].forEach(z => k.ball(0.026, "brass", [x, 0.1, z]))); // 底座和螺絲
  [-0.085, 0.085].forEach(z => { const d = k.rod(0.19, 0.045, "brass", [0, 0.1, z]); d.rotation.x = Math.PI / 2; }); // 兩片圓的齒座
  arm.position.y = 0.13; k.g.add(arm); k.rod(0.032, 0.52, "iron", [0, 0.27, 0], arm); k.rod(0.055, 0.16, "red", [0, 0.56, 0], arm); k.ball(0.082, "red", [0, 0.68, 0], arm);
  const red = k.mat("red"), rim = arm.children[0].children[0].material, lit = new Color(HOT), off = new Color("#5a4526"); // 扳到底以後把手和外框變暗：用過了
  k.g.userData.m = { set(v) { arm.rotation.z = 0.72 - 1.44 * v; const d = Math.max(0, Math.min(1, (v - 0.7) / 0.3)); red.color.setScalar(1 - 0.6 * d); red.emissiveIntensity = 0.26 * (1 - 0.7 * d); rim.color.lerpColors(lit, off, d); } }; k.g.userData.m.set(0); return k.g;
}
export function makeHang(high = 0.72) { // 2×2 的大空畫框，平平地吊在上面。原點在四格的正中間。吊高了，畫面上會往上偏壹整排，套住影子後面那格的牠，看起來像在框裡（好不好玩審查 12-25，原本 1.42）
  const k = kit(HOT, 0.02), f = new Group(), W = 1.92, B = 0.25, rope = new MeshLambertMaterial({ color: "#d8b67c", emissive: "#6b5028" }), ropes = new Group(); k.g.add(f, ropes);
  const bar = (w, h, d, m, off, y, edge) => [-1, 1].forEach(q => { k.box([w, h, d], m, [0, y, q * off], f, edge); const v = k.box([w - d * 2, h, d], m, [q * off, y, 0], f, edge); v.rotation.y = Math.PI / 2; }); // 壹圈四條
  bar(W, 0.12, B, "ebony", (W - B) / 2, 0, 0.02); bar(W - 0.07, 0.08, 0.1, "gilt", (W - 0.17) / 2, 0.075, 0); bar(W - 0.33, 0.045, 0.05, "brass", (W - 0.38) / 2, 0.07, 0); // 深木的底、金的凸條、裡面壹條細銅
  [-1, 1].forEach(x => [-1, 1].forEach(z => { const c = k.box([0.3, 0.12, 0.3], "gilt", [x * (W / 2 - 0.13), 0.06, z * (W / 2 - 0.13)], f, 0.012); c.rotation.y = Math.PI / 4; k.ball(0.055, "red", [x * (W / 2 - 0.13), 0.14, z * (W / 2 - 0.13)], f); })); // 四個角的花，紅的是繩扣
  [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([x, z]) => { const o = k.ball(0.1, "gilt", [x * (W / 2 - 0.1), 0.06, z * (W / 2 - 0.1)], f); o.scale.set(z ? 1.9 : 0.9, 0.7, x ? 1.9 : 0.9); }); // 每邊中間壹顆
  const line = (a, b, r = 0.022) => { const d = new Vector3().subVectors(b, a), m = new Mesh(new CylinderGeometry(r, r, d.length(), 6), rope); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); ropes.add(m); };
  const top = new Vector3(0, 1.15, 0); [-1, 1].forEach(x => [-1, 1].forEach(z => line(new Vector3(x * (W / 2 - 0.15), 0.1, z * (W / 2 - 0.15)), top))); { // 正上方直直往上，越高越淡，看不到綁在哪裡，也不會蓋住後面那幅畫
    const long = 4.6, up = new Mesh(new CylinderGeometry(0.034, 0.034, long, 8, 1, true), new MeshLambertMaterial({ color: "#d8b67c", emissive: "#6b5028", transparent: true, depthWrite: false, map: pic("rope-up", 8, 256, g => { const l = g.createLinearGradient(0, 256, 0, 0); [[0, 1], [0.12, 0.95], [0.3, 0.42], [0.6, 0.16], [1, 0]].forEach(([at, a]) => l.addColorStop(at, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, 8, 256); }) })); up.position.set(0, top.y + long / 2, 0); ropes.add(up);
  } const ring = new Mesh(new SphereGeometry(0.075, 12, 10), k.mat("iron")); ring.position.copy(top); ropes.add(ring);
  // 地上的影子：框的形狀，四個角有黃色的角標，沒有燈也看得到
  const shade = flat(pic("hang-shade", 256, 256, g => { g.filter = "blur(5px)"; g.fillStyle = "#08040ab8"; g.fillRect(12, 12, 232, 232); g.filter = "blur(3px)"; g.strokeStyle = "#050206e6"; g.lineWidth = 30; g.strokeRect(27, 27, 202, 202); g.filter = "none"; g.lineWidth = 9; g.lineCap = "round"; const L = (x, y, a, b) => { g.beginPath(); g.moveTo(x + a * 34, y); g.lineTo(x, y); g.lineTo(x, y + b * 34); g.stroke(); }; [["#1a0f06", 13], ["#ffd257", 6]].forEach(([c, w]) => { g.strokeStyle = c; g.lineWidth = w; L(11, 11, 1, 1); L(245, 11, -1, 1); L(11, 245, 1, -1); L(245, 245, -1, -1); }); }), 2, 2, 0.026); shade.renderOrder = 1; k.g.add(shade);
  k.g.userData.m = { shade, frame: f, ropes, high, lean: 0 /* 繩子往上壹格、往右幾格：直的 */, /* 動畫分開動框和繩子（machine_play.js） */ set(v) { f.position.y = ropes.position.y = high * (1 - v) + 0.075; ropes.visible = v < 0.05; shade.visible = v < 0.98; f.rotation.y = v * 0.05; } }; k.g.userData.m.set(0); return k.g;
}
const spines = (id, seed, rows) => pic(id, 256, 256, g => { // 書架的正面：壹格壹格的書背和檔案盒
  const r = seeded(seed), h = 256 / rows, C = ["#7c2f2a", "#2f4a63", "#4c5a34", "#a5742f", "#5a3a58", "#8b7a5a", "#364240"]; g.fillStyle = "#1d120b"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < rows; i++) { let x = 5; while (x < 246) { const w = 11 + r() * 17, t = h * (0.6 + r() * 0.24), y = (i + 1) * h - 7 - t; if (r() < 0.07) { x += w; continue; } g.fillStyle = C[Math.floor(r() * C.length)]; g.fillRect(x, y, w - 2, t); g.fillStyle = "#ffffff26"; g.fillRect(x + 1, y, 3, t); g.fillStyle = "#e6c98a"; g.fillRect(x + 2, y + t * 0.2, w - 6, 4); g.fillRect(x + 2, y + t * 0.72, w - 6, 3); x += w; } g.fillStyle = "#a1713f"; g.fillRect(0, (i + 1) * h - 7, 256, 7); g.fillStyle = "#e0b070"; g.fillRect(0, (i + 1) * h - 7, 256, 2); }
});
export function makeShelf(seed = 5) { // 兩面都有書。底座留在原地（倒了以後那格還是過不去），上半身往四個方向倒
  const k = kit(HOT), b = new Group(), c = new Group(), W = 0.86, D = LV, H = 0.74, UP = 0.14, face = lamb(spines("spine" + seed, seed, 3)); k.g.add(b); b.add(c);
  k.box([W + 0.06, UP, D + 0.2], "ebony", [0, UP / 2, 0]); [-1, 1].forEach(x => k.box([0.12, UP + 0.02, D + 0.23], "brass", [x * (W / 2 - 0.02), UP / 2, 0], k.g, 0.006)); // 底座
  [-1, 1].forEach(x => k.box([0.07, H, D], "oak", [x * (W / 2 - 0.035), H / 2, 0], c)); k.box([W, 0.07, D + 0.03], "oak", [0, H - 0.02, 0], c); k.box([W, 0.05, D], "oak", [0, 0.025, 0], c);
  const core = new Mesh(new BoxGeometry(W - 0.13, H - 0.1, D - 0.05), [k.mat("oak"), k.mat("oak"), k.mat("oak"), k.mat("oak"), face, face]); core.position.set(0, H / 2, 0); core.castShadow = true; c.add(core);
  [-1, 1].forEach(x => k.box([0.12, 0.1, D + 0.05], "brass", [x * (W / 2 - 0.03), H - 0.03, 0], c, 0.008)); // 上面兩個角包銅
  const wedge = new Group(); k.g.add(wedge); [-1, 1].forEach(x => k.box([0.2, 0.1, 0.12], "red", [x * 0.27, UP + 0.02, D / 2 + 0.05], wedge)); // 壓著它的兩塊紅木楔：拿掉就會倒
  // 倒了以後，底座上剩斷掉的木板：壹眼看得出那格還是站不上去
  const stump = new Group(); k.g.add(stump); k.box([W - 0.04, 0.03, D + 0.06], "iron", [0, UP + 0.01, 0], stump); [[-0.31, 0.4, -0.08, 0.1], [-0.11, 0.22, 0.09, -0.22], [0.08, 0.34, -0.1, 0.16], [0.3, 0.46, 0.06, -0.12]].forEach(([x, h, z, a]) => { k.box([0.15, h, 0.07], "oak", [x, UP + h / 2, z], stump).rotation.z = a; });
  // set(v, [x, z])：0 站著、1 倒平；方向 [1,0] 右、[-1,0] 左、[0,1] 前、[0,-1] 後
  k.g.userData.m = { wedge, set(v, [x, z] = [1, 0]) { stump.visible = v > 0.9; const px = x * W / 2, pz = z * D / 2, lean = 0.07 * (1 - v), a = v * Math.PI / 2; /* 站著的時候都往右歪壹點點 */ b.position.set(px * (1 - v) + x * 0.5 * v, UP * (1 - v) + 0.02 * v, pz * (1 - v) + z * 0.5 * v); c.position.set(-px, 0, -pz); b.rotation.set(z * a, 0, -x * a - lean); if (x) b.position.y -= v * (W - D); /* 橫著倒比較厚，多的沉到地板下，上面剛好高壹階 */ wedge.visible = v < 0.05; } }; k.g.userData.m.set(0); return k.g;
}
export function makeBooks(seed = 3) { // 倒出來的書：剛好高壹階，上面平的站得上去
  const k = kit(INK, 0.01), r = seeded(seed * 77), C = ["#8a3530", "#36546f", "#58683c", "#b07f36", "#684468", "#9a8865"], cover = C.map(c => new MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.2 })), page = new MeshLambertMaterial({ color: "#efe2c2", emissive: "#6b5f45" });
  for (let i = 0; i < 6; i++) { const n = i === 5 ? 6 : 5, h = LV / 6; for (let j = 0; j < n; j++) { const x = (j % 3 - 1) * 0.31 + (r() - 0.5) * 0.05, z = (j < 3 ? -0.24 : 0.24) + (r() - 0.5) * 0.05, y = h * (i + 0.5), m = k.box([0.3, h * 0.9, 0.44], cover[Math.floor(r() * 6)], [x, y, z]); m.rotation.y = (r() - 0.5) * 0.24; const p = new Mesh(new BoxGeometry(0.27, h * 0.6, 0.452), page); m.add(p); } }
  return k.g;
}
export function makeCart() { // 四個輪子的平板推車，把手在後面
  const k = kit(HOT), wheels = []; k.box([0.92, 0.09, 0.62], "oak", [0, 0.27, 0]); [-1, 1].forEach(s => { k.box([0.96, 0.1, 0.05], "brass", [0, 0.27, s * 0.32], k.g, 0.008); k.box([0.05, 0.1, 0.66], "brass", [s * 0.47, 0.27, 0], k.g, 0.008); });
  [-1, 1].forEach(x => [-1, 1].forEach(z => { const w = k.rod(0.125, 0.07, "iron", [x * 0.31, 0.125, z * 0.27]); w.rotation.x = Math.PI / 2; const hub = k.rod(0.05, 0.09, "brass", [x * 0.31, 0.125, z * 0.27], k.g, 0.05, 10, 0); hub.rotation.x = Math.PI / 2; wheels.push(w); }));
  [-1, 1].forEach(x => k.rod(0.028, 0.66, "iron", [x * 0.36, 0.62, -0.29])); const bar = k.rod(0.052, 0.8, "red", [0, 0.95, -0.29]); bar.rotation.z = Math.PI / 2; // 把手橫在後面
  k.g.userData.m = { spin(a) { wheels.forEach(w => { w.rotation.y = a; }); } }; return k.g;
}
export function makeDeck() { // 四格的方木台，三個角包鐵、壹個角包銅。原點在四格的正中間
  const g = new Group(), ring = flat(pic("deck-ring", 512, 512, c => { c.strokeStyle = "#08040a80"; c.lineWidth = 8; c.beginPath(); c.arc(256, 256, 236, 0, 7); c.stroke(); c.strokeStyle = "#ffd25755"; c.lineWidth = 4; c.setLineDash([26, 20]); c.beginPath(); c.arc(256, 256, 247, 0, 7); c.stroke(); }), 3, 3, 0.012); g.add(ring); // 地上磨出來的圓：轉的時候四個角會掃過這裡
  const top = lit => pic(lit ? "deck-top" : "deck-top-off", 512, 512, c => { // lit：箭頭亮不亮，用完兩次就變暗
    const im = T.deck().image; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) c.drawImage(im, x * 256, y * 256); c.strokeStyle = "#1c0f06"; c.lineWidth = 16; c.strokeRect(0, 0, 512, 512); c.strokeStyle = "#e6b45a"; c.lineWidth = 7; c.strokeRect(12, 12, 488, 488);
    c.lineCap = "round"; [["#241208", 27], [lit ? "#ffd257" : "#7d5c34", 14]].forEach(([k, w]) => { c.strokeStyle = c.fillStyle = k; c.lineWidth = w; for (let i = 0; i < 4; i++) { c.save(); c.translate(256, 256); c.rotate(i * Math.PI / 2); c.beginPath(); c.arc(0, 0, 178, -0.36, 0.26); c.stroke(); c.translate(Math.cos(0.36) * 178, Math.sin(0.36) * 178); c.rotate(0.36 + Math.PI / 2); const n = w / 2 + 15; c.beginPath(); c.moveTo(-n * 0.7, -n); c.lineTo(n, 0); c.lineTo(-n * 0.7, n); c.closePath(); c.fill(); c.restore(); } }); // 往哪邊轉：四個箭頭，順時針
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([x, y]) => { c.save(); c.translate(x * 512, y * 512); c.scale(x ? -1 : 1, y ? -1 : 1); const gold = x && !y, l = c.createLinearGradient(0, 0, 90, 90); if (gold) c.scale(1.32, 1.32); /* 右後面這角是黃銅的，大壹點、中間壹個圓環：白布留在原地不轉，看這個角就知道轉過了 */ l.addColorStop(0, gold ? "#ffe08a" : "#aeb3bd"); l.addColorStop(1, gold ? "#b9771f" : "#4a4e57"); c.fillStyle = l; c.beginPath(); c.moveTo(0, 0); c.lineTo(118, 0); c.lineTo(118, 30); c.lineTo(30, 118); c.lineTo(0, 118); c.closePath(); c.fill(); c.strokeStyle = "#17181c"; c.lineWidth = 5; c.stroke(); c.fillStyle = "#e9edf4"; [[24, 24], [84, 20], [20, 84]].forEach(([a, b]) => { c.beginPath(); c.arc(a, b, 8, 0, 7); c.fill(); c.stroke(); }); if (gold) { c.strokeStyle = "#5a3208"; c.lineWidth = 7; c.beginPath(); c.arc(52, 52, 17, 0, 7); c.stroke(); } c.restore(); });
  }), deck = new Mesh(new BoxGeometry(1.96, 0.05, 1.96), [0, 1, 2, 3, 4, 5].map(i => lamb(i === 2 ? top(true) : T.iron(), { emissiveIntensity: 0.3 }))); deck.receiveShadow = true; deck.position.y = -0.008; g.add(deck); // 上面在 0.017：地上的記號從 0.0203 開始、白布 0.03，都不能被蓋住
  const k = kit(HOT, 0.01); k.rod(0.11, 0.05, "brass", [0, 0.03, 0]); k.rod(0.05, 0.05, "red", [0, 0.065, 0]); g.add(k.g); g.userData.m = { deck, set(v) { deck.rotation.y = -v * Math.PI / 2; }, dim(on) { deck.material[2].map = deck.material[2].emissiveMap = top(!on); } }; return g;
}

// ---------- 只是好看的（不能動） ----------
export function makeCase() { // 空的玻璃展示櫃
  const k = kit(INK), g = new MeshLambertMaterial({ color: "#9fb4c4", transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }); k.box([0.78, 0.34, 0.36], "old", [0, 0.17, 0]); k.box([0.84, 0.05, 0.42], "grey", [0, 0.36, 0]); const glass = new Mesh(new BoxGeometry(0.74, 0.46, 0.32), g); glass.position.y = 0.62; k.g.add(glass);
  [-1, 1].forEach(x => [-1, 1].forEach(z => k.box([0.03, 0.46, 0.03], "grey", [x * 0.37, 0.62, z * 0.16], k.g, 0.006))); k.box([0.8, 0.04, 0.38], "grey", [0, 0.87, 0]); k.box([0.4, 0.07, 0.2], new MeshLambertMaterial({ color: "#4a4258", emissive: "#1c1826" }), [0, 0.42, 0], k.g, 0.008); // 裡面只剩壹塊軟墊
  const shine = new Mesh(plane, new MeshBasicMaterial({ color: "#dfeaf5", transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false })); shine.position.set(-0.14, 0.62, 0.165); shine.scale.set(0.12, 0.44, 1); shine.rotation.z = -0.3; k.g.add(shine); return k.g;
}
export function makeRail(w = 1.6) { // 矮欄杆：兩根柱子、壹條垂下來的繩
  const k = kit(INK, 0.012), rope = new MeshLambertMaterial({ color: "#5d3a40", emissive: "#241418" }); [-1, 1].forEach(s => { k.rod(0.13, 0.05, "grey", [s * w / 2, 0.025, 0]); k.rod(0.032, 0.5, "grey", [s * w / 2, 0.28, 0]); k.ball(0.055, "grey", [s * w / 2, 0.56, 0]); });
  let was = null; for (let i = 0; i <= 10; i++) { const t = i / 10, p = new Vector3((t - 0.5) * w, 0.48 - Math.sin(t * Math.PI) * 0.17, 0); if (was) { const d = p.clone().sub(was), m = new Mesh(new CylinderGeometry(0.03, 0.03, d.length() + 0.01, 7), rope); m.position.copy(was).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); k.g.add(m); } was = p; } return k.g;
}
export function makeCurtain(w = 1.5, h = 1.42, a = "#3f3350", b = "#1f1829") { // 掛在後牆上的布簾
  const k = kit(INK, 0.012), t = pic(`curtain${a}${w}`, 256, 256, g => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); const n = Math.round(w * 6); for (let i = 0; i < n; i++) { const x = i * 256 / n, l = g.createLinearGradient(x, 0, x + 256 / n, 0); l.addColorStop(0, b); l.addColorStop(0.45, "#ffffff20"); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(x, 0, 256 / n, 256); } const v = g.createLinearGradient(0, 190, 0, 256); v.addColorStop(0, "#0000"); v.addColorStop(1, "#000a"); g.fillStyle = v; g.fillRect(0, 0, 256, 256); });
  k.box([w, h, 0.05], lamb(t), [0, h / 2 + 0.02, 0]); const bar = k.rod(0.03, w + 0.2, "grey", [0, h + 0.02, 0.05]); bar.rotation.z = Math.PI / 2; return k.g;
}
export function makeLadder(h = 1.5) { // 掛在牆上的梯子，不佔格子
  const k = kit(INK, 0.014), pale = new MeshLambertMaterial({ color: "#a37a4c", emissive: "#3a2817" }); [-1, 1].forEach(s => k.box([0.06, h, 0.06], pale, [s * 0.19, h / 2, 0])); for (let i = 0; i < 6; i++) k.box([0.36, 0.05, 0.045], pale, [0, 0.14 + i * h / 6, 0.01], k.g, 0.006); return k.g;
}
export function makeCubby(w = 2.6) { // 靠牆的格子櫃，每格壹張號碼牌
  const k = kit(INK), t = pic("cubby", 512, 256, g => { const r = seeded(41), C = ["#6a5140", "#4b5660", "#5d5a3c", "#6b3f3a", "#7a6a52"]; g.fillStyle = "#4d3a2a"; g.fillRect(0, 0, 512, 256); for (let y = 0; y < 3; y++) for (let x = 0; x < 7; x++) { const a = x * 73 + 4, b = y * 84 + 5; g.fillStyle = "#17100b"; g.fillRect(a, b, 66, 74); if (r() < 0.72) { g.fillStyle = C[Math.floor(r() * 5)]; const w1 = 26 + r() * 28, h1 = 20 + r() * 30; g.fillRect(a + 33 - w1 / 2, b + 70 - h1, w1, h1); g.fillStyle = "#ffffff22"; g.fillRect(a + 33 - w1 / 2, b + 70 - h1, w1, 4); } g.fillStyle = "#cdbd98"; g.fillRect(a + 23, b - 3, 20, 12); g.fillStyle = "#3a2c1c"; g.fillRect(a + 28, b + 1, 10, 3); } });
  k.box([w, 1.24, 0.26], lamb(t), [0, 0.62, 0]); k.box([w + 0.08, 0.06, 0.32], "old", [0, 1.26, 0]); return k.g;
}
export function makeTrack(len = 3.6) { // 推車磨亮的壹條線，右邊那頭停在牆前面
  const t = pic("track", 512, 64, c => { const l = c.createLinearGradient(0, 0, 512, 0); l.addColorStop(0, "#ffdca000"); l.addColorStop(0.2, "#e9bf7c50"); l.addColorStop(1, "#ffdf9f90"); c.fillStyle = "#1a0d0670"; c.fillRect(40, 41, 472, 6); c.fillStyle = l; c.fillRect(0, 27, 512, 14); c.fillStyle = "#fff3d060"; c.fillRect(110, 30, 402, 2); });
  const g = new Group(); g.add(flat(t, len, 0.34, 0.014)); return g;
}
export function makeCoil() { // 捲起來的麻繩：壹圈壹圈疊著，中間綁壹道，繩頭垂到檯子邊
  const k = kit(INK, 0.01), m = new MeshLambertMaterial({ color: "#b39a6a", emissive: "#3d301c" }), dark = new MeshLambertMaterial({ color: "#8a7146", emissive: "#2c2112" }), out = new MeshBasicMaterial({ color: INK, side: BackSide }), r0 = 0.036;
  const ring = (r, x, y, z, mm) => { const a = new Mesh(new TorusGeometry(r, r0, 8, 30), mm), b = new Mesh(new TorusGeometry(r, r0 + 0.011, 8, 30), out); a.rotation.x = Math.PI / 2; a.position.set(x, y, z); a.castShadow = true; a.add(b); k.g.add(a); };
  for (let l = 0; l < 4; l++) for (let i = 0; i < 3; i++) ring(0.31 - i * 0.064 - l * 0.012, Math.sin(l * 2.1) * 0.018, r0 + l * 0.062, Math.cos(l * 1.7) * 0.016, (l + i) % 2 ? dark : m); // 四層、每層三圈，深淺錯開
  [0.6, 3.6].forEach(a => { const b = k.box([0.2, 0.27, 0.06], dark, [Math.cos(a) * 0.235, 0.135, Math.sin(a) * 0.235]); b.rotation.y = -a; }); // 綁住的兩道
  const pts = [[0.29, 0.21, 0.1], [0.37, 0.16, 0.2], [0.4, 0.05, 0.3], [0.3, 0.036, 0.4], [0.16, 0.036, 0.42]].map(p => new Vector3(...p)); pts.slice(1).forEach((q, i) => { const d = q.clone().sub(pts[i]), c = k.rod(r0, d.length() + 0.03, m, [0, 0, 0]); c.position.copy(pts[i]).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); }); k.ball(0.05, dark, [0.13, 0.04, 0.42]); return k.g; // 繩頭
}
export function makePegs(w = 2.3) { // 釘在牆上的掛鉤板：舊大衣、圍巾、空的牌子（不寫字），中間留壹根空的勾子
  const k = kit(INK, 0.01), n = 6, on = ["tag", "", "tag", "coat", "scarf", "tag"], lam = (c, e) => new MeshLambertMaterial({ color: c, emissive: e }), wool = lam("#4f4a58", "#1f1c26"), edge = lam("#3b3744", "#17151c"), knit = lam("#7c5a3f", "#33241a"), card = lam("#cdbd98", "#4a4230");
  k.box([w, 0.16, 0.05], "old", [0, 1.08, 0]);
  on.forEach((o, i) => {
    const x = (i - (n - 1) / 2) * w / n; k.box([0.035, 0.035, 0.12], "grey", [x, 1.06, 0.07], k.g, 0.006);
    if (o === "tag") k.box([0.11, 0.15, 0.02], card, [x, 0.92, 0.08]);
    if (o === "coat") { k.rod(0.1, 0.62, wool, [x, 0.7, 0.07], k.g, 0.19, 10).scale.z = 0.42; [-1, 1].forEach(q => { const a = k.rod(0.05, 0.46, wool, [x + q * 0.17, 0.74, 0.08], k.g, 0.06, 8); a.rotation.z = q * 0.16; a.scale.z = 0.7; }); k.box([0.17, 0.07, 0.09], edge, [x, 1, 0.08]); k.box([0.012, 0.56, 0.012], edge, [x, 0.69, 0.15], k.g, 0); } // 大衣：身體、兩隻袖子、領子、前面那條縫
    if (o === "scarf") { k.box([0.09, 0.62, 0.03], knit, [x - 0.045, 0.76, 0.07]); k.box([0.09, 0.44, 0.03], knit, [x + 0.05, 0.85, 0.1]); }
  }); return k.g;
}
