// ================================================================
//  立體的銅門（three.js，12-25）：石牆裡壹扇有厚度的銅門，三個真的會滾的數字輪、門把、門閂。
//    makeDoor() → { set({ notes, digits, state }) 直接擺好（state：dark｜locked｜open）　pin(哪幾張) 紙片貼上去　roll(哪個, 轉幾格)　bad() 門把轉不下去　open() 往裡推開　end() }
//  畫面和規則在 lock_ui.js；共用的底在 lock_stage.js。只能用 import() 載入（lock_3d.js 會帶進來）。
// ================================================================
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, PlaneGeometry, PointLight, Shape, SphereGeometry } from "three";
import { canvasOf, easeOut, seeded, texOf } from "../../fx/gl_stage.js";
import { mat } from "../../fx/gl_mats.js";
import { glow, puffTex, sparks } from "../../fx/gl_props.js";
import { span } from "../../fx/things_3d.js";
import { lockStage, put, slab, soft, stone } from "./lock_stage.js";

const HALF = 0.96, LOW = -1.4, HIGH = 1.26, THICK = 0.14, R = 0.57, STEP = Math.PI / 5; // 門板半寬、底、頂、多厚；數字輪的半徑、壹格轉多少
const arch = (P, h, low, high) => { P.moveTo(-h, low); P.lineTo(h, low); P.lineTo(h, high - h); P.absarc(0, high - h, h, 0, Math.PI, false); P.lineTo(-h, low); return P; };
const hoop = (a, b, d, bevel) => { const s = arch(new Shape(), ...a); s.holes.push(arch(new Path(), ...b)); return slab(s, d, bevel, 32); };
const rect = (P, x, y, w, h) => { P.moveTo(x - w / 2, y - h / 2); P.lineTo(x + w / 2, y - h / 2); P.lineTo(x + w / 2, y + h / 2); P.lineTo(x - w / 2, y + h / 2); P.closePath(); return P; };

// 銅板：舊的，邊邊有銅綠
const copperTex = () => { const t = texOf(canvasOf(512, 512, (c, n) => {
  const r = seeded(18), g = c.createLinearGradient(0, 0, n, n); g.addColorStop(0, "#e2a273"); g.addColorStop(0.5, "#c98556"); g.addColorStop(1, "#a2643c"); c.fillStyle = g; c.fillRect(0, 0, n, n);
  const blot = (x, y, s, color, a) => { const q = c.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, color); q.addColorStop(1, color + "00"); c.globalAlpha = a; c.fillStyle = q; c.fillRect(x - s, y - s, s * 2, s * 2); };
  for (let i = 0; i < 90; i++) blot(r() * n, r() * n, 12 + r() * 50, r() < 0.6 ? "#7c4322" : "#f0ae78", 0.12 + r() * 0.16);
  for (let i = 0; i < 70; i++) { const e = r() < 0.5; blot(e ? (r() < 0.5 ? r() * 46 : n - r() * 46) : r() * n, e ? r() * n : n - r() * 60, 10 + r() * 30, "#5fa08a", 0.12 + r() * 0.24); }
  c.globalAlpha = 1;
})); t.repeat.set(1 / 2, 1 / 2.8); t.offset.set(0.5, 0.52); return t; };
const digitTex = () => texOf(canvasOf(128, 1280, (c, w, h) => { // 由下往上 0～9
  c.fillStyle = "#1c120b"; c.fillRect(0, 0, w, h); c.font = '700 104px "Noto Serif TC", Georgia, serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#ffe9ae"; for (let i = 0; i < 10; i++) { c.fillText(String(i), w / 2, h - (i + 0.5) * 128 + 6); c.fillRect(10, h - i * 128 - 1, w - 20, 2); }
}), true); // 要接成壹圈：0 的下半在圖的另壹頭
function drumGeo(w) { // 躺著的圓筒，貼圖順著往上捲
  const N = 60, pos = [], nor = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; for (const s of [0, 1]) { pos.push((s - 0.5) * w, Math.sin(a) * R, Math.cos(a) * R); nor.push(0, Math.sin(a), Math.cos(a)); uv.push(s, i / N + 0.05); } if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const noteTex = k => texOf(canvasOf(160, 144, c => { const r = seeded(40 + k); c.fillStyle = "#f5e9c8"; c.fillRect(0, 0, 160, 144); for (let i = 0; i < 60; i++) { c.fillStyle = "#b08a5018"; c.beginPath(); c.arc(r() * 160, r() * 144, 4 + r() * 14, 0, 7); c.fill(); } c.strokeStyle = "#6e5c46"; c.lineWidth = 5; c.lineCap = "round"; [56, 82, 108].forEach((y, i) => { c.beginPath(); c.moveTo(26, y); for (let x = 26; x < [134, 104, 120][(i + k) % 3]; x += 9) c.lineTo(x, y + (r() - 0.5) * 6); c.stroke(); }); }));
const slotTex = () => texOf(canvasOf(160, 144, c => { c.fillStyle = "#00000050"; c.fillRect(6, 6, 148, 132); c.strokeStyle = "#ffe3a8b0"; c.lineWidth = 5; c.setLineDash([14, 12]); c.strokeRect(6, 6, 148, 132); }));
let digits = null; export const doorWarm = () => { digits = digits || digitTex(); };

export function makeDoor() {
  const S = lockStage({ see: [2.7, 3.24], tilt: 0.06, at: -0.02, exposure: 1.12 }), { scene, st, sun, sky } = S;
  // 牆（挖掉門洞）、門洞裡的通道、門框
  { const s = new Shape(); rect(s, 0, 0, 14, 6); s.holes.push(arch(new Path(), HALF + 0.02, LOW - 0.02, HIGH + 0.02)); put(scene, slab(s, 0.1, 0, 32), stone(), 0, 0, -0.1).castShadow = false; }
  { const o = put(scene, hoop([HALF + 0.3, LOW - 0.3, HIGH + 0.3], [HALF + 0.02, LOW - 0.02, HIGH + 0.02], 2.6, 0), stone({ color: "#b9a48c" }), 0, 0, -2.7); o.castShadow = false; }
  put(scene, hoop([HALF + 0.2, LOW - 0.14, HIGH + 0.2], [HALF + 0.01, LOW - 0.01, HIGH + 0.01], 0.16, 0.03), mat("dark", { color: "#4b3323", rough: 0.6 }), 0, 0, 0);
  put(scene, hoop([HALF + 0.235, LOW - 0.17, HIGH + 0.235], [HALF + 0.19, LOW - 0.13, HIGH + 0.19], 0.18, 0.01), mat("brass", { color: "#b98a38" }), 0, 0, 0);
  const back = new Mesh(new PlaneGeometry(2.6, 3.2), new MeshBasicMaterial({ map: texOf(canvasOf(128, 160, (c, w, h) => { const g = c.createRadialGradient(64, 100, 4, 64, 90, 104); g.addColorStop(0, "#ffd98c"); g.addColorStop(0.45, "#f0a043"); g.addColorStop(1, "#6b3410"); c.fillStyle = g; c.fillRect(0, 0, w, h); })) })); back.position.set(0, 0, -2.6); scene.add(back);
  const lamp = new PointLight("#ffc872", 0, 7, 1.4), halo = glow(new PlaneGeometry(4.4, 4.4), puffTex(), "#ffbf5c"), dust = sparks(26); lamp.position.set(0.1, -0.1, -1.5); halo.position.set(0.05, -0.1, 0.4); halo.visible = dust.mesh.visible = false; scene.add(lamp, halo, dust.mesh);

  // 門板：轉軸在左邊
  const leaf = new Group(), on = new Group(); leaf.position.set(-HALF, 0, -THICK + 0.03); on.position.x = HALF; leaf.add(on); scene.add(leaf);
  const plate = mat("brass", { color: "#dcc5b4", rough: 0.42, map: copperTex(), bumpScale: 0.05 }), bronze = mat("brass", { color: "#7a4724", rough: 0.42 }), gold = mat("brass", { color: "#e8bd62" }), F = THICK;
  put(on, slab(arch(new Shape(), HALF, LOW, HIGH), THICK, 0.02, 32), plate);
  put(on, hoop([HALF - 0.07, LOW + 0.07, HIGH - 0.07], [HALF - 0.115, LOW + 0.115, HIGH - 0.115], 0.03, 0.01), plate, 0, 0, F - 0.005);
  const at = [0.42, -0.94], nail = new InstancedMesh(new SphereGeometry(0.034, 14, 8), mat("brass", { color: "#e6a566" }), 14), spot = new Object3D(); nail.castShadow = true; on.add(nail);
  at.forEach((y, k) => { put(on, slab(rect(new Shape(), 0, 0, HALF * 2, 0.14), 0.045, 0.012), bronze, 0, y, F); for (let i = 0; i < 7; i++) { spot.position.set(-0.84 + i * 0.28, y, F + 0.045); spot.scale.set(1, 1, 0.7); spot.updateMatrix(); nail.setMatrixAt(k * 7 + i, spot.matrix); } put(on, new CylinderGeometry(0.06, 0.06, 0.26, 20), bronze, -HALF + 0.01, y, F + 0.03); });
  // 數字牌：銅框三個窗，後面是會滾的輪
  const deck = rect(new Shape(), 0, 0, 1.3, 0.56), X = [-0.38, 0, 0.38], Y = -0.02; X.forEach(x => deck.holes.push(rect(new Path(), x, 0, 0.3, 0.36))); put(on, slab(deck, 0.13, 0.02), gold, 0, Y, F);
  const skin = [0, 1, 2].map(() => new MeshStandardMaterial({ map: digits, roughness: 0.5, emissive: "#ffe2a0", emissiveMap: digits, emissiveIntensity: 0.55 })), blank = new MeshStandardMaterial({ color: "#120b07", roughness: 0.7 }), geo = drumGeo(0.3), drums = X.map((x, i) => { const o = put(on, geo, skin[i], x, Y, F + 0.07 - R); o.castShadow = false; return o; });
  [[-0.58, 0.21], [0.58, 0.21], [-0.58, -0.21], [0.58, -0.21]].forEach(([x, y]) => put(on, new SphereGeometry(0.024, 12, 8), bronze, x, Y + y, F + 0.13));
  // 門把、門閂
  const grip = new Group(); grip.position.set(0.72, -0.56, F); on.add(grip); put(grip, new CylinderGeometry(0.11, 0.12, 0.05, 32).rotateX(Math.PI / 2), gold, 0, 0, 0.025); put(grip, new CylinderGeometry(0.045, 0.045, 0.14, 20).rotateX(Math.PI / 2), gold, 0, 0, 0.1); put(grip, new CylinderGeometry(0.034, 0.045, 0.36, 18).rotateZ(Math.PI / 2), gold, -0.17, 0, 0.16); put(grip, new SphereGeometry(0.055, 18, 12), gold, -0.36, 0, 0.16);
  const bolts = new Group(); on.add(bolts); [0.14, -0.72].forEach(y => { put(bolts, new CylinderGeometry(0.045, 0.045, 0.34, 18).rotateZ(Math.PI / 2), gold, HALF, y, F + 0.06); put(on, slab(rect(new Shape(), 0, 0, 0.1, 0.17), 0.12, 0.02), bronze, HALF - 0.09, y, F); }); [0.14, -0.72].forEach(y => put(scene, slab(rect(new Shape(), 0, 0, 0.12, 0.19), 0.1, 0.02), bronze, HALF + 0.12, y, 0.14));
  // 三張紙片和圖釘
  const paper = [0, 1, 2].map(i => { const g = new Group(), x = [-0.47, 0, 0.47][i], sheet = new PlaneGeometry(0.4, 0.36, 1, 8), p = sheet.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, 0.05 * ((0.18 - y) / 0.36) ** 2); p.setY(k, y - 0.14); } sheet.computeVertexNormals(); put(g, sheet, new MeshStandardMaterial({ map: noteTex(i), roughness: 0.95, side: 2 }), 0, 0, 0.012); put(g, new SphereGeometry(0.032, 16, 10), mat("enamel", { color: "#b0302a" }), 0, -0.012, 0.035); g.position.set(x, [0.87, 0.95, 0.87][i], F); g.rotation.z = [0.09, -0.05, 0.04][i]; on.add(g);
    const slot = new Mesh(new PlaneGeometry(0.4, 0.36), new MeshBasicMaterial({ map: slotTex(), transparent: true })); slot.position.set(x, g.position.y - 0.14, F + 0.004); on.add(slot); return { g, slot, z: g.rotation.z }; });

  let now = "locked"; const face = [0, 0, 0];
  const swing = k => { leaf.rotation.y = k * 1.32; back.visible = k > 0.001; lamp.intensity = 12 * k; back.material.color.setScalar(0.25 + 0.75 * k); };
  const hold = k => { grip.rotation.z = k * Math.PI / 2; }, slide = k => { bolts.position.x = -0.2 * k; }, red = k => skin.forEach(m => { m.emissive.set(k > 0.01 ? "#ff5a3c" : "#ffe2a0"); m.emissiveIntensity = 0.55 + 1.6 * k; });
  const calm = () => { halo.visible = dust.mesh.visible = false; red(0); paper.forEach(p => { p.g.scale.setScalar(1); p.g.position.z = F; p.g.rotation.z = p.z; }); };
  const it = {
    S, move: el => S.move(el), end: () => S.end(),
    set({ notes, digits: d, state }) {
      S.still(); calm(); now = state; const dim = state === "dark"; sun.intensity = dim ? 0.7 : 3.2; sky.intensity = dim ? 0.35 : 0.9; scene.environmentIntensity = dim ? 0.22 : 0.7;
      notes.forEach((has, i) => { paper[i].g.visible = has; paper[i].slot.visible = !has; }); drums.forEach((o, i) => { o.material = dim ? blank : skin[i]; face[i] = d[i]; o.rotation.x = d[i] * STEP; }); const k = state === "open" ? 1 : 0; hold(k); slide(k); swing(k); st.kick();
    },
    pin(which) { calm(); const list = which.filter(i => paper[i].g.visible); return S.act(0.42 + 0.16 * list.length, t => { list.forEach((i, k) => { const q = easeOut(span(t, k * 0.22, k * 0.22 + 0.5)), p = paper[i]; p.g.scale.setScalar(q > 0 ? 1 + 0.5 * (1 - q) : 0.001); p.g.position.z = F + 0.9 * (1 - q); p.g.rotation.z = p.z - 0.4 * (1 - q); }); }); },
    roll(i, to, d) { calm(); const from = drums.map(o => o.rotation.x), end = from.map((v, k) => { const want = (k === i ? to : face[k]) * STEP, lap = Math.PI * 2; let x = want + Math.round((v - want) / lap) * lap; if (k === i && Math.sign(x - v) !== d && Math.abs(x - v) > 0.01) x += d * lap; return x; }); face[i] = to; return S.act(0.34, t => { const k = soft(span(t, 0, 0.8)) + 0.07 * Math.sin(span(t, 0.7, 1) * Math.PI); drums.forEach((o, n) => { o.rotation.x = t === 1 ? end[n] : from[n] + (end[n] - from[n]) * k; }); }); },
    bad() { calm(); return S.act(0.75, t => { const k = t < 0.3 ? soft(t / 0.3) : Math.cos((t - 0.3) * 26) * (1 - span(t, 0.3, 0.9)) ** 2; hold(0.24 * k); leaf.rotation.y = 0.012 * Math.sin(t * 40) * (1 - t); red(Math.sin(t * Math.PI)); if (t === 1) { hold(0); calm(); } }); },
    // 門把轉下去、門閂退開、門往裡推開，光和灰塵從裡面出來
    open() {
      calm(); const r = seeded(3), bits = Array.from({ length: dust.n }, () => [(r() - 0.4) * 1.5, -1.2 + r() * 1.9, r() * 0.3, 0.3 + r() * 0.7]); hold(0); slide(0); swing(0); now = "open";
      return S.act(2.1, t => {
        hold(soft(span(t, 0, 0.18))); slide(soft(span(t, 0.16, 0.3))); const q = span(t, 0.32, 0.92), k = q < 0.12 ? q * 0.35 : 0.042 + 0.958 * soft((q - 0.12) / 0.88); swing(k); // 先卡壹下才推得動
        halo.visible = dust.mesh.visible = t > 0.32 && t < 1; halo.material.opacity = 0.5 * Math.sin(span(t, 0.32, 1) * Math.PI); bits.forEach(([x, y, late, s], i) => { const p = span(t, 0.38 + late, 1); dust.put(i, x * (1 + 0.5 * p), y + 0.35 * p, -0.6 + 1.6 * p, 0.03 + 0.04 * s, "#ffdf9c", 0.8 * Math.sin(p * Math.PI)); }); dust.done(); if (t === 1) { calm(); swing(1); }
      });
    },
    peek: () => ({ state: now, face: face.slice(), swing: leaf.rotation.y, calls: st.calls, mem: { ...st.ren.info.memory } }), // 檢查用
  };
  it.set({ notes: [false, false, false], digits: [0, 0, 0], state: "locked" }); return it;
}
