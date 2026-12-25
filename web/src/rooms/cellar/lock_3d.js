// ================================================================
//  立體的星盤（three.js，12-25）：黃銅外框裡三層環，越裡面越高；轉外圈，中圈真的被帶著轉。
//    locksReady()  材質和三隻的臉讀好、畫法先編好；開不了就丟錯，畫面檔用平面的（lock_art.js）
//    dialStage(框)  → { set(三環角度, 打開了嗎) 直接擺好　turn(角度, 哪幾環) 轉過去　hot(哪環, 亮不亮)　bad() 卡住彈回來　won() 打開的演出　end() }
//  畫面和規則在 lock_ui.js；銅門在 door_3d.js；共用的底在 lock_stage.js。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, TorusGeometry, Vector2 } from "three";
import { canvasOf, easeOut, loadImg, seeded, texOf } from "../../fx/gl_stage.js";
import { mat, matsReady } from "../../fx/gl_mats.js";
import { glow, puffTex, sparks } from "../../fx/gl_props.js";
import { RING_GEO, faceSvg } from "./lock_art.js";
import { c01, span } from "../../fx/things_3d.js";
import { lockStage, put, slab, soft, stone } from "./lock_stage.js";
import { doorWarm, makeDoor } from "./door_3d.js";

const TAU = Math.PI * 2, RAD = Math.PI / 180, GEO = RING_GEO.map(g => ({ out: g.out / 100, inn: g.inn / 100, tok: g.tok / 100 })), TOP = [0.16, 0.28, 0.4], COIN = 0.245;
const RING_COLOR = [["#1c3266", "#0a1230"], ["#12503f", "#052219"], ["#7c1220", "#340409"]], GOLD = "#e6bd62";

// ---------- 三隻的臉：沿用平面圖那壹張 ----------
const faces = new Map(), key = (r, look, glad) => `${r}${look}${glad ? 1 : 0}`;
const facesReady = () => Promise.all([0, 1, 2].flatMap(r => [0, 1, 2, 3].flatMap(k => [false, true].map(async glad => {
  const id = key(r, k, glad); if (faces.has(id)) return; const im = await loadImg(faceSvg(r, k, glad).replace("<svg ", () => '<svg xmlns="http://www.w3.org/2000/svg" ')); /* 當圖片讀的要寫 xmlns */ if (!im) throw new Error("臉沒讀到");
  faces.set(id, texOf(canvasOf(192, 192, (c, n) => { const g = c.createRadialGradient(70, 60, 10, 96, 96, 100); g.addColorStop(0, "#b98f45"); g.addColorStop(1, "#5e3f16"); c.fillStyle = g; c.fillRect(0, 0, n, n); c.drawImage(im, 14, 20, 164, 152); })));
}))));

// ---------- 環面：琺瑯底、金線嵌的刻度和星星。gold 那張告訴材質哪裡是金屬 ----------
function ringFace(r) {
  const { out, inn } = GEO[r], N = 768, px = N / 2 / out, wide = out - (inn || 0.24), mid = (out + (inn || 0.24)) / 2;
  const paint = gold => canvasOf(N, N, c => {
    const rnd = seeded(31 + r), ink = gold ? "#00ffff" : GOLD; // 金屬在藍色那格，粗糙在綠色那格
    if (gold) { c.fillStyle = "#00ff00"; c.fillRect(0, 0, N, N); } else { const g = c.createRadialGradient(N * 0.38, N * 0.3, 10, N / 2, N / 2, N * 0.56); g.addColorStop(0, RING_COLOR[r][0]); g.addColorStop(1, RING_COLOR[r][1]); c.fillStyle = g; c.fillRect(0, 0, N, N); }
    c.translate(N / 2, N / 2); c.strokeStyle = c.fillStyle = ink; c.lineCap = "round";
    const circle = (R, w, dash = []) => { c.lineWidth = w; c.setLineDash(dash); c.beginPath(); c.arc(0, 0, R * px, 0, TAU); c.stroke(); c.setLineDash([]); };
    circle(out - 0.075, 2.5); if (inn) circle(inn + 0.07, 2.5);
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, main = i % 12 === 0, long = main ? 0.15 : i % 4 === 0 ? 0.1 : 0.055; c.lineWidth = main ? 8 : 3; c.beginPath(); c.moveTo(Math.sin(a) * (out - 0.045) * px, -Math.cos(a) * (out - 0.045) * px); c.lineTo(Math.sin(a) * (out - 0.045 - long) * px, -Math.cos(a) * (out - 0.045 - long) * px); c.stroke(); }
    const star = (x, y, s) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? s * 0.34 : s; c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); };
    if (inn) for (let g = 0; g < 4; g++) { let was = null; for (let i = 0; i < 4; i++) { // 四組小星座，避開四個正方向（那裡會站人）
      const a = (g + 0.24 + i * 0.17) * TAU / 4, R = (mid + (rnd() - 0.5) * wide * 0.42) * px, x = Math.sin(a) * R, y = -Math.cos(a) * R; if (was) { c.lineWidth = 1.6; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(...was); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; } star(x, y, 9 + rnd() * 8); was = [x, y]; } }
  });
  const own = t => { t.repeat.set(1 / (out * 2), 1 / (out * 2)); t.offset.set(0.5, 0.5); return t; }; // ExtrudeGeometry 的貼圖座標就是 x、y
  const m = new MeshStandardMaterial({ map: own(texOf(paint(false))), roughness: 0.5, metalness: 1, envMapIntensity: 0.75 }), k = own(texOf(paint(true))); k.colorSpace = ""; m.metalnessMap = m.roughnessMap = k; return m;
}
const band = (out, inn, d, b) => { const s = new Shape(); s.absarc(0, 0, out, 0, TAU); if (inn) { const h = new Path(); h.absarc(0, 0, inn, 0, TAU, true); s.holes.push(h); } return slab(s, d, b, 72); };
const lathe = pts => { const g = new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 72); g.rotateX(Math.PI / 2); return g; }; // 轉軸朝著人
const rimMat = () => mat("brass", { color: "#d9a441", emissive: "#ffcf70", emissiveIntensity: 0 });

function makeRing(r) {
  const g = new Group(), { out, inn, tok } = GEO[r], top = TOP[r], rim = rimMat(), edge = mat("brass", { color: "#a87a30" });
  const body = put(g, band(out, inn, top, 0.02), [ringFace(r), edge]); body.castShadow = true;
  [out - 0.022, inn && inn + 0.022].filter(Boolean).forEach(R => put(g, new TorusGeometry(R, 0.024, 10, 96), rim, 0, 0, top));
  // 圓章和尖角：尖角跟著環轉，臉永遠是正的
  const seat = new Group(); seat.position.set(0, tok, top); g.add(seat); put(seat, lathe([[0, 0], [COIN, 0], [COIN, 0.05], [COIN - 0.02, 0.075], [COIN - 0.045, 0.075], [COIN - 0.05, 0.05], [0, 0.05]]), mat("brass"));
  const face = new LatheGeometry([[0, 0.1], [0.07, 0.096], [0.13, 0.082], [0.18, 0.062], [COIN - 0.045, 0.045]].reverse().map(([x, y]) => new Vector2(x, y)), 40); face.rotateX(Math.PI / 2);
  { const p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.42, 0.5 + p.getY(i) / 0.42); }
  const skin = new MeshStandardMaterial({ color: "#f4f4f4", roughness: 0.55, envMapIntensity: 0.35 }), coin = put(seat, face, skin);
  const tip = new Shape(); tip.moveTo(-0.1, 0); tip.lineTo(0.1, 0); tip.lineTo(0, 0.095); tip.closePath(); put(seat, slab(tip, 0.06, 0.012), mat("brass", { color: "#ffe2a0" }), 0, COIN - 0.012, 0.01);
  return { g, rim, coin, skin };
}
const words = () => texOf(canvasOf(1024, 1024, c => { // 外框上刻的「上右下左」
  c.font = '700 68px "Noto Serif TC", "Source Han Serif TC", serif'; c.textAlign = "center"; c.textBaseline = "middle"; const R = 512 * 1.945 / 2.2;
  [["上", 0, -R], ["右", R, 0], ["下", 0, R], ["左", -R, 0]].forEach(([t, x, y]) => { c.fillStyle = "#fff0c0"; c.fillText(t, 512 + x + 1.5, 514 + y + 1.5); c.fillStyle = "#2a1504"; c.fillText(t, 512 + x, 512 + y); });
}));
const slipTex = () => texOf(canvasOf(128, 160, c => { const r = seeded(5); c.beginPath(); for (let i = 0; i <= 10; i++) c.lineTo(6 + i * 11.6, 6 + r() * 7); for (let i = 0; i <= 12; i++) c.lineTo(122 - r() * 5, 10 + i * 11.6); for (let i = 10; i >= 0; i--) c.lineTo(6 + i * 11.6, 154 - r() * 9); c.closePath(); c.fillStyle = "#f6e9c6"; c.fill(); c.strokeStyle = "#8a7658"; c.lineWidth = 4; [44, 66, 88, 110].forEach((y, i) => { c.beginPath(); c.moveTo(24, y); c.lineTo([104, 88, 98, 70][i], y + 2); c.stroke(); }); }));

function build() {
  const S = lockStage({ see: [4.6, 4.6], tilt: 0.22, at: 0.02 }), { scene, st } = S, all = new Group(); scene.add(all);
  put(scene, new PlaneGeometry(16, 9), stone(), 0, 0, -0.12).castShadow = false; { const uv = scene.children[scene.children.length - 1].geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 9); }
  put(all, new CylinderGeometry(1.8, 1.8, 0.1, 72).rotateX(Math.PI / 2), mat("dark", { color: "#1d120c" }), 0, 0, -0.05);
  put(all, lathe([[2.17, -0.12], [2.17, 0], [2.15, 0.09], [2.1, 0.13], [1.75, 0.13], [1.725, 0.1], [1.725, 0]]), mat("brass", { color: "#ad8036", rough: 0.36 }));
  const label = new Mesh(new PlaneGeometry(4.4, 4.4), new MeshBasicMaterial({ map: words(), transparent: true, depthWrite: false })); label.position.z = 0.134; all.add(label);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; put(all, lathe([[0.05, 0], [0.045, 0.012], [0.03, 0.03], [0, 0.035]]), mat("brass", { color: "#f0cd80" }), Math.sin(a) * 1.94, Math.cos(a) * 1.94, 0.13); }
  // 縫裡的光：平常看不到，打開了才亮
  const shine = [[1.72, 1.22], [1.22, 0.72], [0.76, 0.0]].map(([a, b]) => { const m = new Mesh(band(a, b, 0.004, 0), new MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })); all.add(m); return m; });
  const rings = [0, 1, 2].map(makeRing); rings.forEach(o => all.add(o.g));
  // 中心的鎖頭：圓頂、鑰匙孔
  const hub = new Group(), dark = new MeshStandardMaterial({ color: "#1a0d06", roughness: 0.8 }); all.add(hub); put(hub, lathe([[0, 0.12], [0.1, 0.115], [0.165, 0.09], [0.195, 0.05], [0.2, 0], [0.2, -0.3]].reverse()), mat("brass", { color: "#f0c869" }));
  { const h = new Shape(); h.absarc(0, 0.035, 0.05, -0.35, Math.PI + 0.35); h.lineTo(-0.055, -0.1); h.lineTo(0.055, -0.1); h.closePath(); put(hub, slab(h, 0.02, 0), dark, 0, 0, 0.108).castShadow = false; }
  const halo = glow(new PlaneGeometry(1, 1), puffTex(), "#ffc964"), wave = new Mesh(band(1, 0.93, 0.002, 0), new MeshBasicMaterial({ color: "#ffe6a8", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })), dust = sparks(36), slip = new Mesh(new PlaneGeometry(0.62, 0.78), new MeshBasicMaterial({ map: slipTex(), transparent: true, side: 2 }));
  halo.position.z = 0.9; wave.position.z = 0.75; slip.renderOrder = 6; slip.visible = wave.visible = halo.visible = dust.mesh.visible = false; all.add(halo, wave, dust.mesh, slip);

  const ang = [0, 0, 0], hotAt = [0, 0, 0], push = [0, 0, 0]; let glad = false, open = 0;
  const pose = () => rings.forEach((o, r) => { // 角度照平面圖：順時針是正的
    const a = -(ang[r] + push[r]) * RAD, look = ((Math.round(ang[r] / 90) % 4) + 4) % 4; o.g.rotation.z = a; o.coin.rotation.z = -a; o.g.position.z = open * r * 0.2 + open * 0.08;
    const t = faces.get(key(r, look, glad)); if (o.skin.map !== t) { const first = !o.skin.map; o.skin.map = t; if (first) o.skin.needsUpdate = true; } o.rim.emissiveIntensity = Math.max(hotAt[r], open * 0.35);
  });
  const lift = k => { open = k; hub.position.z = TOP[2] + k * 0.62; hub.rotation.z = -k * Math.PI / 2; shine.forEach((m, i) => { m.visible = k > 0.01; m.material.opacity = 0.75 * k; m.position.z = 0.05 + i * (0.14 + k * 0.18); }); pose(); };
  const quiet = () => { push.fill(0); hotAt.fill(0); slip.visible = wave.visible = halo.visible = dust.mesh.visible = false; };
  const it = {
    S, move: el => S.move(el), end: () => S.end(),
    set(a, won) { S.still(); quiet(); a.forEach((v, r) => { ang[r] = v; }); glad = !!won; lift(won ? 1 : 0); st.kick(); },
    // moved：[轉的那環, 被帶的那環]。從現在畫的角度轉過去（連按不會跳）；到了多過去壹點再咬住，被帶的慢半拍
    turn(to, moved) {
      quiet(); const from = ang.slice(); return S.act(0.62, t => {
        to.forEach((v, r) => { const k = Math.max(0, moved.indexOf(r)), q = span(t, k * 0.13, 0.72 + k * 0.13), d = Math.sign(v - from[r]); ang[r] = from[r] + (v - from[r]) * soft(q) + d * 3.2 * Math.sin(span(t, 0.66 + k * 0.13, 0.86 + k * 0.13) * Math.PI); hotAt[r] = moved.includes(r) ? (k ? 1.1 : 0.6) * (1 - span(t, 0.55, 1)) * span(t, 0, 0.1) : 0; }); pose();
      });
    },
    hot(r, on, pulled) { hotAt.fill(0); if (on) { hotAt[r] = 0.75; pulled.forEach(x => { hotAt[x] = 0.35; }); } pose(); st.kick(); },
    // 沒對上：三環想轉，卡住彈回來，中間的鎖跟著震
    bad() { quiet(); return S.act(0.62, t => { const k = Math.sin(t * Math.PI * 5) * (1 - t) * (1 - t); push[0] = 7 * k; push[1] = -6 * k; push[2] = 5 * k; hub.rotation.z = 0.5 * k; pose(); if (t === 1) { quiet(); lift(0); } }); },
    // 打開：三層往上升、縫裡透光、鎖頭轉開升起來，紙片從中間浮出來
    won() {
      quiet(); lift(0); const r = seeded(9), bits = Array.from({ length: dust.n }, () => [r() * TAU, 0.4 + r() * 1.5, 0.5 + r() * 1.3, r() * 0.25]);
      return S.act(2.3, t => {
        const up = span(t, 0.08, 0.36), k = soft(up) + Math.sin(up * Math.PI) * 0.12, b = span(t, 0.2, 0.55), p = span(t, 0.34, 1); glad = t > 0.2; rings.forEach((o, i) => { push[i] = [4, -4, 4][i] * Math.sin(span(t, 0, 0.1) * Math.PI); }); lift(k);
        halo.visible = wave.visible = dust.mesh.visible = t < 1; halo.scale.setScalar(2 + 3.4 * easeOut(b)); halo.material.opacity = 0.85 * Math.sin(c01(span(t, 0.12, 0.85)) * Math.PI); wave.scale.setScalar(0.3 + 1.9 * easeOut(b)); wave.material.opacity = b > 0 ? 0.8 * (1 - b) : 0;
        bits.forEach(([a, R, h, late], i) => { const q = span(t, 0.2 + late, 0.8 + late * 0.8); dust.put(i, Math.sin(a) * R * easeOut(q), Math.cos(a) * R * easeOut(q), 0.6 + h * q, 0.09, "#ffdc8c", q > 0 ? 1 - q : 0); }); dust.done();
        slip.visible = p > 0 && t < 1; const s = easeOut(span(p, 0, 0.4)); slip.position.set(0, 0.95 * easeOut(p), 1.1 + s * 0.9); slip.rotation.set(-0.2, 0.55 * Math.sin(p * 7) * (1 - p), -0.12 + 0.2 * p); slip.scale.setScalar(0.2 + 1.05 * s); slip.material.opacity = 1 - span(p, 0.8, 1);
        if (t === 1) quiet(), lift(1);
      });
    },
    peek: () => ({ ang: ang.slice(), open, glad, calls: st.calls, mem: { ...st.ren.info.memory } }), // 檢查用
  };
  it.set([0, 0, 0], false); return it;
}

let dial = null, door = null;
const lost = () => { dial = door = null; };
export async function locksReady() {
  await Promise.all([matsReady(), facesReady(), document.fonts ? document.fonts.load('700 40px "Noto Serif TC"', "上右下左").catch(() => {}) : null]); doorWarm();
  dial = dial || build(); door = door || makeDoor(); dial.S.onLost = door.S.onLost = lost;
  await dial.S.warm(faces.values()); await door.S.warm();
}
export const dialStage = el => { if (!dial) return null; dial.move(el); return dial; };
export const doorStage = el => { if (!door) return null; door.move(el); return door; };
