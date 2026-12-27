// ================================================================
//  地下的寶箱（立體的）。地圖轉，箱子就跟著轉；打開以後蓋子壹直開著。照原本那張圖做：深棕的舊木頭、舊銅的邊條、正面壹個掛鎖
//    makeChest() → Group；.userData.chest 是操作它的東西：
//      face(弧度)          地圖轉了多少
//      rest(開了沒, 哪種)   直接擺成關著或開著（重整回來、別人開過的）
//      seep(要不要)         還沒打開，縫裡就透光，灑壹點在四周的地上。breathe(秒, 0～1) 讓它慢慢壹明壹暗（地圖每格叫）
//      open({ st, kind, gold, pic, snd, burst, then })  演打開；then：蓋子掀好的那壹刻叫壹次；gold：箱底亮壹圈金光、露出布包的角；pic：從箱子裡浮起來的東西
//  kind：good 暖的光、東西浮起來；odd 沒有光，蓋子自己慢慢開；bad 蓋子彈開，噴壹陣灰
//  打開以前（連掛鎖怎麼掉）三種壹模壹樣：這裡只有 open 會看 kind，別的地方不准看，不然看得出好壞（test/web/board_chest.test.cjs）
//  不加新的燈：多壹盞燈，全部的材質都要重編，會卡壹下。光都是畫出來的
// ================================================================
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { canvasOf, easeIn, linear, plane, seeded, texOf } from "./gl_kit.js";

const W = 0.68, D = 0.46, H = 0.31, T = 0.035, R = D / 2, UP = 0.86; // 寬、深、箱身高、木板厚、蓋子的半徑；UP：蓋子壓扁壹點
export const YAW = 0.38, WIDE = -1.92; // 平常斜斜地擺，看得到正面和側面；WIDE：蓋子開到哪（弧度）
export const LOCK = 0.42; // 掛鎖掉下來要多久，三種都壹樣
export const LID = { good: 0.62, odd: 1.2, bad: 0.34 }; // 蓋子掀起來要多久

// ---------- 蓋子、掛鎖在第幾成的時候在哪（純算的，測試直接跑） ----------
const clamp = v => Math.max(0, Math.min(1, v)), soft = v => { v = clamp(v); return v * v * (3 - 2 * v); }, span = (t, a, b) => clamp((t - a) / (b - a));
// 掀開幾成：0 關著、1 開好了。會超過 1 壹點點再回來
export function lidAt(kind, t) {
  t = clamp(t); if (t === 0 || t === 1) return t;
  if (kind === "odd") return 0.16 * soft(span(t, 0, 0.26)) + 0.84 * soft(span(t, 0.42, 1)); // 開壹條縫，停壹下，再自己慢慢開完
  if (kind === "bad") return t < 0.42 ? (t / 0.42) ** 0.7 * 1.09 : 1 + 0.09 * Math.cos((t - 0.42) / 0.58 * Math.PI * 2.5) * (1 - t) / 0.58; // 彈開，撞到底再晃兩下
  const c = 1.5, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; // 好的：掀過頭壹點，再放好
}
// 掛鎖：先抖兩下，彈起來，掉在箱子前面的地上。回傳 [往右, 往上, 往前, 歪多少, 鎖環開多少]
export function lockAt(t) {
  t = clamp(t); const go = span(t, 0.4, 1), shake = t < 0.4 ? Math.sin(t / 0.4 * Math.PI * 4) * 0.16 : 0;
  return [0.13 * go, go < 1 ? 0.62 * go * (0.62 - go) + LOCK_Y * (1 - go) : 0, 0.2 * go, shake + 1.35 * soft(go), soft(span(t, 0.3, 0.5))];
}
const LOCK_Y = 0.2;

// ---------- 貼圖：壹張放全部（木板、舊銅、箱子裡面），整個箱子就只要壹種材質 ----------
const TILE = { wood: [0, 0, 1, 0.5], brass: [0, 0.5, 0.25, 0.75], rivet: [0.25, 0.5, 0.5, 0.75], dark: [0.5, 0.5, 1, 1], lock: [0, 0.75, 0.25, 1] };
function skin() {
  return texOf(canvasOf(512, 512, g => {
    const r = seeded(1224), P = 64;
    for (let i = 0; i < 4; i++) { // 四片木板，每片顏色差壹點
      const y = i * P, k = r(); g.fillStyle = `rgb(${50 + k * 17},${39 + k * 13},${32 + k * 10})`; g.fillRect(0, y, 512, P);
      for (let j = 0; j < 26; j++) { g.globalAlpha = 0.1 + r() * 0.24; g.strokeStyle = r() < 0.62 ? "#150c07" : "#8a6a4c"; g.lineWidth = 0.8 + r() * 2; const a = r() * 480, b = y + 5 + r() * (P - 10), n = 60 + r() * 240; g.beginPath(); g.moveTo(a, b); g.bezierCurveTo(a + n * 0.3, b + r() * 6 - 3, a + n * 0.6, b + r() * 6 - 3, a + n, b); g.stroke(); }
      g.globalAlpha = 0.75; g.strokeStyle = "#160c07"; g.lineWidth = 1.6; const cx = r() * 480, cy = y + 14 + r() * 34; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 20, cy + 3); g.lineTo(cx + 46, cy - 1); g.stroke(); // 裂痕
      g.globalAlpha = 1; g.fillStyle = "#150b06"; g.fillRect(0, y, 512, 7); g.globalAlpha = 0.35; g.fillStyle = "#a98660"; g.fillRect(0, y + 7, 512, 3); g.globalAlpha = 1;
    }
    const metal = (x, y, n) => { const l = g.createLinearGradient(x, y, x, y + n); l.addColorStop(0, "#b89a66"); l.addColorStop(0.45, "#8a6d40"); l.addColorStop(1, "#574022"); g.fillStyle = l; g.fillRect(x, y, n, n); for (let i = 0; i < 60; i++) { g.globalAlpha = 0.07 + r() * 0.16; g.fillStyle = r() < 0.6 ? "#38240e" : "#f1d391"; g.beginPath(); g.arc(x + r() * n, y + r() * n, 1 + r() * 6, 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = "#241507"; g.lineWidth = 7; g.strokeRect(x + 2, y + 2, n - 4, n - 4); };
    metal(0, 256, 128); metal(128, 256, 128); metal(0, 384, 128);
    g.fillStyle = "#2c1a09"; g.beginPath(); g.arc(192, 322, 25, 0, 7); g.fill(); const q = g.createRadialGradient(185, 312, 2, 192, 320, 22); q.addColorStop(0, "#ecd8a8"); q.addColorStop(0.5, "#a08150"); q.addColorStop(1, "#584022"); g.fillStyle = q; g.beginPath(); g.arc(192, 320, 20, 0, 7); g.fill(); // 鉚釘
    g.fillStyle = "#1a0e05"; g.beginPath(); g.arc(64, 438, 17, 0, 7); g.fill(); g.beginPath(); g.moveTo(56, 440); g.lineTo(72, 440); g.lineTo(79, 486); g.lineTo(49, 486); g.closePath(); g.fill(); // 鑰匙孔
    const d = g.createLinearGradient(256, 256, 256, 512); d.addColorStop(0, "#3a2216"); d.addColorStop(1, "#1a0e0a"); g.fillStyle = d; g.fillRect(256, 256, 256, 256); g.globalAlpha = 0.5; g.fillStyle = "#0d0604"; for (let i = 1; i < 4; i++) g.fillRect(256, 256 + i * 64, 256, 4); g.globalAlpha = 1;
  }));
}
// 四邊形疊起來的形狀：a 左下、b 右下、c 右上、d 左上（從外面看）
function shape() {
  const pos = [], nor = [], uv = [], idx = [], A = new Vector3(), B = new Vector3();
  const quad = (a, b, c, d, tile, [u0, v0, u1, v1] = [0, 0, 1, 1]) => {
    const [x0, y0, x1, y1] = TILE[tile], m = pos.length / 3, u = k => x0 + (x1 - x0) * k, v = k => 1 - (y1 + (y0 - y1) * k); A.fromArray(b).sub(new Vector3().fromArray(a)); B.fromArray(d).sub(new Vector3().fromArray(a)); if (B.lengthSq() < 1e-9) B.fromArray(c).sub(new Vector3().fromArray(a)); A.cross(B).normalize();
    [a, b, c, d].forEach(p => { pos.push(...p); nor.push(A.x, A.y, A.z); }); uv.push(u(u0), v(v0), u(u1), v(v0), u(u1), v(v1), u(u0), v(v1)); idx.push(m, m + 1, m + 2, m, m + 2, m + 3);
  };
  // 方塊：中心、大小；n 正面和背面切幾段（鉚釘才不會拉長）
  const box = ([x, y, z], [w, h, d], tile, n = 1, uvs) => {
    const [l, r, b, t, k, f] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2], side = tile === "rivet" || tile === "lock" ? "brass" : tile;
    for (let i = 0; i < n; i++) { const p = l + (r - l) * i / n, q = l + (r - l) * (i + 1) / n; quad([p, b, f], [q, b, f], [q, t, f], [p, t, f], tile, uvs); quad([q, b, k], [p, b, k], [p, t, k], [q, t, k], tile, uvs); quad([p, t, f], [q, t, f], [q, t, k], [p, t, k], side, uvs); quad([p, b, k], [q, b, k], [q, b, f], [p, b, f], side, uvs); }
    quad([r, b, f], [r, b, k], [r, t, k], [r, t, f], tile, uvs); quad([l, b, k], [l, b, f], [l, t, f], [l, t, k], tile, uvs);
  };
  // 半圓的板子：半徑 r，從 x0 到 x1。out：面朝外還是朝裡
  const arc = (r, x0, x1, tile, { n = 8, out = true, plank = false } = {}) => { for (let i = 0; i < n; i++) { const p = a => [Math.cos(a) * r, Math.sin(a) * r * UP], [z0, y0] = p(Math.PI * i / n), [z1, y1] = p(Math.PI * (i + 1) / n), uvs = plank ? [0, (i % 4) / 4, 1, (i % 4 + 1) / 4] : undefined; if (out) quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], tile, uvs); else quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], tile, uvs); } };
  // 半圓的側面：從半徑 r0 到 r1（r0 ＝ 0 就是整片）
  const fan = (x, r0, r1, tile, right, n = 8) => { for (let i = 0; i < n; i++) { const p = (r, a) => [x, Math.sin(a) * r * UP, Math.cos(a) * r], a = Math.PI * i / n, b = Math.PI * (i + 1) / n, q = [p(r0, a), p(r1, a), p(r1, b), p(r0, b)], v = k => k[1] / (R * UP), u = k => 0.5 + k[2] / D; const l = right ? [q[0], q[3], q[2], q[1]] : q; const m = pos.length / 3; if (tile === "wood") { quad(...(r0 ? l : right ? [l[0], l[2], l[3], l[3]] : [l[0], l[1], l[2], l[2]]), tile); for (let j = 0; j < 4; j++) { const P = [pos[(m + j) * 3], pos[(m + j) * 3 + 1], pos[(m + j) * 3 + 2]]; uv[(m + j) * 2] = 0.2 + u(P) * 0.5; uv[(m + j) * 2 + 1] = 0.5 + v(P) * 0.5; } } else quad(...l, tile); } };
  const build = () => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g; };
  return { quad, box, arc, fan, build };
}
function bodyShape() {
  const s = shape(), y = H / 2, half = [0, 0.02, 1, 0.98];
  s.box([0, y, R - T / 2], [W, H, T], "wood", 1, half); s.box([0, y, -R + T / 2], [W, H, T], "wood", 1, half); [-1, 1].forEach(k => s.box([k * (W / 2 - T / 2), y, 0], [T, H, D - T * 2], "wood", 1, [0.3, 0.02, 0.8, 0.98])); // 四面
  const a = W / 2 - T, b = R - T; s.quad([-a, 0.03, b], [a, 0.03, b], [a, 0.03, -b], [-a, 0.03, -b], "dark"); // 箱底
  s.quad([a, 0.03, b], [-a, 0.03, b], [-a, H, b], [a, H, b], "dark"); s.quad([-a, 0.031, -b + 0.001], [a, 0.031, -b + 0.001], [a, H, -b + 0.001], [-a, H, -b + 0.001], "dark"); s.quad([-a + 0.001, 0.03, b], [-a + 0.001, 0.03, -b], [-a + 0.001, H, -b], [-a + 0.001, H, b], "dark"); s.quad([a - 0.001, 0.03, -b], [a - 0.001, 0.03, b], [a - 0.001, H, b], [a - 0.001, H, -b], "dark"); // 裡面
  const e = 0.012, n = 0.062; s.box([0, H - n / 2, R], [W + e * 2, n, e * 2], "rivet", 7); s.box([0, H - n / 2, -R], [W + e * 2, n, e * 2], "rivet", 7); [-1, 1].forEach(k => { for (let i = 0; i < 4; i++) s.box([k * W / 2, H - n / 2, (i - 1.5) * D / 4], [e * 2, n, D / 4], "rivet"); }); // 上緣壹圈
  [-1, 1].forEach(x => [-1, 1].forEach(z => { const c = 0.105, p = 0.03; s.box([x * (W / 2 - c / 2 + e), c / 2 - 0.004, z * (R + e / 2)], [c, c, e * 1.6], "rivet"); s.box([x * (W / 2 + e / 2), c / 2 - 0.004, z * (R - c / 2 + e)], [e * 1.6, c, c], "rivet"); s.box([x * (W / 2 - p / 2 + e), H / 2, z * (R - p / 2 + e)], [p, H, p], "brass"); })); // 四個角：包角和直的邊條
  return s.build();
}
function lidShape() { // 原點在後面的鉸鏈，往前是 +z
  const s = shape(), r = R - T, x = W / 2, e = 0.014;
  s.arc(R, -x, x, "wood", { plank: true }); s.arc(r, -x + T, x - T, "dark", { out: false }); s.fan(x, 0, R, "wood", true); s.fan(-x, 0, R, "wood", false); s.fan(x - T, 0, r, "dark", false); s.fan(-x + T, 0, r, "dark", true);
  [[-x, -x + 0.075], [x - 0.075, x]].forEach(([a, b], i) => { s.arc(R + e, a - (i ? 0 : e), b + (i ? e : 0), "rivet"); s.fan(i ? x + e : -x - e, R - 0.06, R + e, "brass", !!i); s.fan(i ? a : b, R - 0.004, R + e, "brass", !i); }); // 兩條弧形的銅條
  const n = 0.05; s.box([0, n / 2, R], [W + e * 2, n, e * 2], "brass", 5); s.box([0, n / 2, -R], [W + e * 2, n, e * 2], "brass", 5); [-1, 1].forEach(k => s.box([k * x, n / 2, 0], [e * 2, n, D], "brass")); // 下緣壹圈
  s.box([0, 0.055, R + 0.012], [0.15, 0.14, 0.03], "rivet"); // 掛鎖的扣板
  return s.build().translate(0, 0, R);
}
function lockShape() { const s = shape(), w = 0.135, h = 0.125, d = 0.05; s.box([0, 0, 0], [w, h, d], "lock"); s.box([0, h / 2 + 0.004, 0], [w * 0.86, 0.016, d * 1.1], "brass"); s.box([0, -h / 2 - 0.004, 0], [w * 0.8, 0.016, d * 1.1], "brass"); return s.build(); }

// 畫出來的光：中間亮、外面淡
const soften = (w, h, draw) => texOf(canvasOf(w, h, draw));
const roundGlow = () => soften(64, 64, g => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, "#fff"); r.addColorStop(0.4, "#ffffff88"); r.addColorStop(1, "#ffffff00"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const beamGlow = () => soften(64, 128, g => { const v = g.createLinearGradient(0, 128, 0, 0); v.addColorStop(0, "#ffffff00"); v.addColorStop(0.24, "#ffffffbb"); v.addColorStop(0.5, "#ffffff55"); v.addColorStop(1, "#ffffff00"); g.fillStyle = v; g.beginPath(); g.moveTo(16, 128); g.lineTo(48, 128); g.lineTo(64, 0); g.lineTo(0, 0); g.fill(); g.globalCompositeOperation = "destination-in"; const u = g.createLinearGradient(0, 0, 64, 0); u.addColorStop(0, "#fff0"); u.addColorStop(0.35, "#ffff"); u.addColorStop(0.65, "#ffff"); u.addColorStop(1, "#fff0"); g.fillStyle = u; g.fillRect(0, 0, 64, 128); });
const spillGlow = () => soften(128, 128, g => { // 貼著箱子最亮，往外半格慢慢沒有：四邊都從箱子的邊開始淡
  const im = g.createImageData(128, 128), a = 0.32, edge = v => Math.max(0, Math.abs(v / 64 - 1) - (1 - 2 * a)) / (2 * a); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const d = Math.min(1, Math.hypot(edge(x + 0.5), edge(y + 0.5))), i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * (1 - d) ** 1.7; } g.putImageData(im, 0, 0);
});
const HALO = 0.3; // 縫前面那團光
const clothTex = () => soften(64, 64, g => { g.fillStyle = "#3f5468"; g.fillRect(0, 0, 64, 64); g.strokeStyle = "#cfc3a2"; g.lineWidth = 2; for (let y = 8; y < 64; y += 16) for (let x = 8 + (y % 32 ? 8 : 0); x < 64; x += 16) { g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke(); } });

// small：小寶箱（只有牌桌道具）：整個縮小、蓋子換成青綠色
export function makeChest(small = false) {
  const g = new Group(), spin = new Group(), lid = new Group(), lock = new Group(), fx = new Group(), tex = skin(), wood = new MeshLambertMaterial({ map: tex, color: "#c6c0bd", emissiveMap: tex, emissive: new Color("#ffffff"), emissiveIntensity: 0.3 });
  const ink = new MeshBasicMaterial({ color: "#120a06", side: BackSide }), solid = geo => { // 外面壹圈深色的線，跟旁邊紙板畫的線搭；暗的木頭在亮的地板上也分得開
    const m = new Mesh(geo, wood), o = geo.clone(), p = o.attributes.position, box = (geo.computeBoundingBox(), geo.boundingBox), mid = box.getCenter(new Vector3()), size = box.getSize(new Vector3()); for (let i = 0; i < p.count; i++) p.setXYZ(i, ...["x", "y", "z"].map((k, j) => mid[k] + (p.array[i * 3 + j] - mid[k]) * (1 + 0.034 / size[k])));
    m.castShadow = m.receiveShadow = true; m.userData.cap3d = true; m.add(new Mesh(o, ink)); return m; }; // cap3d：打蠟的地板要倒映它
  const hoop = new Mesh(new TorusGeometry(0.042, 0.0125, 6, 12, Math.PI), new MeshLambertMaterial({ color: "#a07a40", emissive: "#5a4222", emissiveIntensity: 0.6 })); hoop.castShadow = true;
  const top = solid(lidShape()); if (small) { top.material = wood.clone(); top.material.color.set("#5fc4b0"); spin.scale.setScalar(0.66); fx.scale.setScalar(0.66); /* 不能設在 g 上：進場彈出的動畫會把 g 的大小設回 1 */ } lid.add(top); lid.position.set(0, H, -R); lock.add(solid(lockShape()), hoop); spin.add(solid(bodyShape()), lid, lock); g.add(spin, fx);
  // 光：add 是疊上去變亮的，平常不畫
  const light = (map, color, parent) => { const m = new Mesh(plane, new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })); m.renderOrder = 6; m.onAfterRender = () => { m.userData.drawn = true; if (m.material.opacity <= 0.004) m.visible = false; }; parent.add(m); return m; }, dim = (m, v) => { m.material.opacity = v; m.visible = v > 0.004 || !m.userData.drawn; }; // 進場先畫壹次看不見的：材質那時候就編好，打開才不會卡
  const round = roundGlow(), pool = light(round, "#ffb552", spin), beam = light(beamGlow(), "#ffc565", fx), gold = light(round.clone(), "#ffd24a", spin), halo = light(round.clone(), "#ffb04a", fx), spill = light(spillGlow(), "#ff8a1e", spin); [gold, halo, spill].forEach(m => { m.material.map.needsUpdate = true; });
  pool.rotation.x = gold.rotation.x = -Math.PI / 2; pool.position.y = H * 0.45; pool.scale.set(W * 1.5, D * 1.6, 1); gold.position.y = 0.06; gold.scale.set(W * 1.1, D * 1.2, 1); beam.rotation.x = -0.42; beam.position.set(0, H + 0.36, -0.02); beam.scale.set(0.86, 0.95, 1); halo.rotation.x = -0.72; halo.position.set(0, H, 0.3); halo.scale.set(1.25, 0.8, 1);
  spill.rotation.x = -Math.PI / 2; spill.position.set(0, 0.016, 0.06); spill.scale.set(W + 1.0, D + 1.0, 1); // 漏到地板上的光：箱子四邊往外各半格。箱子擋住中間，看得到的是前面和兩旁
  // 縫裡透出來的光：貼著上緣的壹圈細條
  const slit = new Group(), band = soften(64, 32, g => { const v = g.createLinearGradient(0, 0, 0, 32); v.addColorStop(0, "#fff0"); v.addColorStop(0.5, "#ffff"); v.addColorStop(1, "#fff0"); g.fillStyle = v; g.fillRect(0, 0, 64, 32); g.globalCompositeOperation = "destination-in"; const u = g.createLinearGradient(0, 0, 64, 0); u.addColorStop(0, "#fff0"); u.addColorStop(0.12, "#ffff"); u.addColorStop(0.88, "#ffff"); u.addColorStop(1, "#fff0"); g.fillStyle = u; g.fillRect(0, 0, 64, 32); }); [[0, R + 0.028, W, 0], [-W / 2 - 0.03, 0, D, Math.PI / 2], [W / 2 + 0.03, 0, D, Math.PI / 2]].forEach(([x, z, n, a]) => { [[0.034, "#fff6dc", null], [0.3, "#ffa832", band]].forEach(([h, color, map], i) => { const m = new Mesh(plane, new MeshBasicMaterial({ color, map, transparent: !!map, blending: map ? AdditiveBlending : 1, depthWrite: !map, side: DoubleSide })); m.scale.set(n * (i ? 1.12 : 1), h, 1); m.position.set(x * (1 + i * 0.02), H, z * (1 + i * 0.02)); m.rotation.y = a; m.renderOrder = i ? 6 : 0; slit.add(m); }); }); slit.visible = false; spin.add(slit);
  // 布包露出來的那壹截：圓圓壹包、繩子打結、兩片布角。比光晚畫，不會被光洗白
  let cloth = null; const parcel = on => {
    if (on && !cloth) {
      cloth = new Group(); const print = clothTex(); print.wrapS = print.wrapT = RepeatWrapping; print.repeat.set(2.4, 1.2); const mat = new MeshLambertMaterial({ map: print, side: DoubleSide, emissive: "#22334a", transparent: true }), put = (geo, m, x, y, z) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.renderOrder = 7; cloth.add(o); return o; };
      put(new SphereGeometry(0.17, 14, 10), mat, 0, 0.17, 0).scale.set(1.12, 1, 0.92); [-1, 1].forEach(k => { const o = put(new ConeGeometry(0.075, 0.2, 4, 1, true), mat, k * 0.085, 0.4, 0); o.rotation.z = Math.PI - k * 0.75; o.scale.z = 0.35; });
      put(new TorusGeometry(0.036, 0.016, 6, 12), new MeshLambertMaterial({ color: "#c09552", emissive: "#4a3212", transparent: true }), 0, 0.335, 0).rotation.x = Math.PI / 2; spin.add(cloth);
    }
    if (cloth) { cloth.visible = on; cloth.position.set(0.02, 0.03, 0); cloth.scale.setScalar(1); }
  };

  const c = { opened: false, busy: false, next: null, leak: false };
  const setLid = k => { lid.rotation.x = WIDE * k; }, setLock = t => { const [x, y, z, tilt, ring] = lockAt(t), down = span(t, 0.4, 1); lock.position.set(x, t < 1 ? Math.max(y, 0.035) + (t < 0.4 ? H - 0.045 - LOCK_Y : (H - 0.045 - LOCK_Y) * (1 - down)) : 0.035, R + 0.052 + z); lock.rotation.set(-1.35 * soft(down), 0, tilt); hoop.position.set(0, 0.066 + 0.03 * ring, 0); hoop.rotation.y = 0.9 * ring; };
  const leakOn = () => { const v = c.leak && !c.opened && !c.busy; slit.visible = v; dim(halo, v ? HALO : 0); dim(spill, v ? 1 : 0); };
  c.face = a => { spin.rotation.y = a + YAW; };
  c.seep = on => { c.leak = !!on; leakOn(); };
  c.breathe = (t, k) => { if (!slit.visible) return; const v = 1 - k * 0.6 * (0.5 - 0.5 * Math.cos(t * 1.9)); dim(halo, HALO * v); dim(spill, v); slit.children.forEach(m => { if (m.material.transparent) m.material.opacity = v; else m.material.color.set("#fff6dc").multiplyScalar(0.7 + 0.3 * v); }); }; // 3 秒多壹次
  c.rest = (on, kind) => { c.opened = !!on; setLid(on ? 1 : 0); setLock(on ? 1 : 0); [pool, beam, gold].forEach(m => dim(m, 0)); parcel(false); if (on && kind === "good") dim(pool, 0.22); leakOn(); };
  c.open = async ({ st, kind = "good", gold: has = false, pic = null, snd = () => {}, burst = null, then = null }) => {
    if (c.opened || c.busy) { if (then) then(); return; } c.busy = true; c.opened = true; const p0 = g.position, was = c.leak ? 1 : 0; if (pic) { pic.visible = false; fx.add(pic); }
    let heard = false; await st.run(LOCK, (e, t) => { setLock(t); if (!heard && t > 0.4) { heard = true; snd("lock"); } }, linear); // 到這裡為止，三種都壹樣
    slit.visible = false; dim(halo, 0); dim(spill, 0); if (has) parcel(true); snd("lid-" + kind); const at = y => new Vector3(p0.x, p0.y + y, p0.z);
    if (kind === "bad" && burst) { burst(at(H), { n: 34, color: "#b9ab95", up: 3, speed: 1.9, size: 0.2, sec: 0.95 }); burst(at(H), { n: 18, color: "#7d7264", up: 2, speed: 1.1, size: 0.3, sec: 1.1 }); }
    const warm = kind === "good" ? 1 : 0;
    await st.run(LID[kind], (e, t) => {
      const k = lidAt(kind, t); setLid(k); if (warm) { dim(pool, Math.min(1, k)); dim(beam, (has ? 0.45 : 0.8) * soft(k)); dim(halo, 0.45 * soft(k) + 0.3 * was * (1 - k)); } if (has) dim(gold, soft(k));
      if (kind === "bad") { const j = Math.sin(Math.min(1, t * 2) * Math.PI); spin.position.y = 0.09 * j; spin.rotation.z = Math.sin(t * 22) * 0.05 * (1 - t); } else if (kind === "odd") spin.rotation.z = 0;
    }, linear); if (then) then(); /* 蓋子停好才叫：外面要重畫壹堆字，慢的手機會頓壹下，不要頓在揮到壹半 */ spin.position.y = 0; spin.rotation.z = 0;
    if (warm) { if (burst) burst(at(H + 0.1), { n: 16, color: "#ffdb8a", up: 2.5, speed: 0.6, size: 0.09, sec: 0.9 }); if (pic) snd("rise"); await st.run(pic ? 0.8 : 0.4, (e, t) => { if (pic) { const k = soft(span(t, 0, 0.6)); pic.visible = true; pic.scale.setScalar(0.18 + 0.34 * k); pic.position.set(Math.sin(t * 9) * 0.02, H + 0.05 + 0.52 * k, 0.06); } }, linear); }
    if (has) await st.run(0.55, () => {}, linear); await st.run(has ? 0.5 : 0.32, (e, t) => { const k = 1 - t; if (warm) { dim(pool, 0.22 + 0.78 * k); dim(beam, (has ? 0.45 : 0.8) * k); dim(halo, 0.45 * k); } if (has) { dim(gold, k); const q = easeIn(span(t, 0.25, 1)); cloth.position.y = 0.03 + 0.5 * q; cloth.scale.setScalar(Math.max(0.01, 1 - q)); } }, linear); parcel(false); // 布包被拿起來
    c.busy = false;
  };
  c.rest(false); c.face(0); g.userData.chest = c; return g;
}
