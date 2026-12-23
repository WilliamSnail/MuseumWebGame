// ================================================================
//  立體的骰子（three.js，12-23；翊文：「Three.js 的動畫可以多做」）
//  只換長相：點數、物理、按法都還是 fx_dice.js 算的，這裡照它給的位置把骰子滾到那裡，最後把擲到的那壹面轉到上面。
//  diceSkin({ floor, dice, kind, d100 }) → { move(d), rest(d), end() }；不能用 WebGL 就回 null，fx_dice.js 繼續畫平面的。
//    diceWarm()：進館以後先把畫法編好、骰子的圖畫好（gl_warm.js 叫）
//  只有 fx_dice.js 用 import() 載入（three.js 不能跟著首頁壹起下載）。
// ================================================================
import { AmbientLight, BufferAttribute, BufferGeometry, DirectionalLight, Matrix4, Mesh, MeshPhongMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShadowMaterial, Vector3 } from "three";
import { canvasOf, freeAll, glOverlay, texOf, webglOk } from "./gl_stage.js";

const CELL = 256, COLS = 4, DIST = 760; // 每壹面的圖多大、排幾欄、鏡頭多遠（像素）
// 兩顆分得出來：十位酒紅底金字，個位象牙底深字
const LOOK = { tens: { base: "#7d2234", dark: "#541322", ink: "#ffe3a0", edge: "#d9ac55" }, unit: { base: "#fbf3df", dark: "#e2d0a6", ink: "#24120a", edge: "#b98f45" } };

// ---------- 形狀：每壹面是壹圈點，第壹個字的上方朝 up ----------
function d10() { // 五角偏方面體：上下兩個尖、腰上十個點壹高壹低
  const H = 1.08, c = Math.cos(Math.PI / 5), z = H * (1 - c) / (1 + c), at = i => { const a = i * Math.PI / 5; return new Vector3(Math.cos(a), Math.sin(a), i % 2 ? -z : z); };
  const top = new Vector3(0, 0, H), bot = new Vector3(0, 0, -H), out = [];
  for (let i = 0; i < 10; i++) { const tip = i % 2 ? top : bot, l = at(i + 9), m = at(i), r = at(i + 1); out.push({ loop: i % 2 ? [tip, l, m, r] : [tip, r, m, l], up: tip }); }
  return out;
}
function d6() {
  const out = [];
  for (const [n, u] of [[[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, 1]]]) {
    const N = new Vector3(...n), U = new Vector3(...u), R = U.clone().cross(N), k = 0.78, p = (a, b) => N.clone().add(R.clone().multiplyScalar(a)).add(U.clone().multiplyScalar(b)).multiplyScalar(k);
    out.push({ loop: [p(-1, 1), p(-1, -1), p(1, -1), p(1, 1)], up: N.clone().add(U).multiplyScalar(k) });
  }
  return out;
}
const SHAPES = { d10, d6 };

// 做壹顆：回傳網格，和每壹面轉到上面要用的角度。形狀和圖每種只做壹次，留著下次用
const made = new Map();
function solid(kind, faces, look, underline) {
  const key = [kind, look.base, underline, ...faces].join(); if (!made.has(key)) made.set(key, shapeOf(kind, faces, look, underline)); const { geo, map, turn } = made.get(key);
  const mesh = new Mesh(geo, new MeshPhongMaterial({ map, shininess: 30, specular: "#2a2116" })); mesh.castShadow = true; return { mesh, turn };
}
function shapeOf(kind, faces, look, underline) {
  const list = SHAPES[kind](), pos = [], uv = [], nor = [], turn = new Map(), rows = Math.ceil(list.length / COLS);
  const sheet = canvasOf(CELL * COLS, CELL * rows, () => {}), g = sheet.getContext("2d");
  list.forEach((f, i) => {
    const mid = f.loop.reduce((a, p) => a.add(p), new Vector3()).divideScalar(f.loop.length), n = f.loop[1].clone().sub(f.loop[0]).cross(f.loop[2].clone().sub(f.loop[0])).normalize();
    if (n.dot(mid) < 0) { n.negate(); f.loop.reverse(); }
    const up = f.up.clone().sub(mid); up.addScaledVector(n, -up.dot(n)).normalize(); const right = up.clone().cross(n);
    const flat = f.loop.map(p => { const v = p.clone().sub(mid); return [v.dot(right), v.dot(up)]; }), k = 0.47 / Math.max(...flat.flat().map(Math.abs));
    const cx = (i % COLS) * CELL, cy = Math.floor(i / COLS) * CELL, px = ([x, y]) => [cx + (0.5 + x * k) * CELL, cy + (0.5 - y * k) * CELL];
    for (let t = 1; t < f.loop.length - 1; t++) for (const j of [0, t, t + 1]) { pos.push(...f.loop[j].toArray()); nor.push(...n.toArray()); const [x, y] = px(flat[j]); uv.push(x / sheet.width, 1 - y / sheet.height); }
    g.save(); g.beginPath(); flat.forEach((p, j) => { const q = px(p); if (j) g.lineTo(...q); else g.moveTo(...q); }); g.closePath(); g.clip();
    const sh = g.createLinearGradient(cx, cy, cx + CELL, cy + CELL); sh.addColorStop(0, look.base); sh.addColorStop(1, look.dark); g.fillStyle = sh; g.fillRect(cx, cy, CELL, CELL);
    g.strokeStyle = look.edge; g.lineWidth = 13; g.lineJoin = "round"; g.stroke(); g.restore();
    const v = faces[i], ty = kind === "d10" ? cy + CELL * 0.53 : cy + CELL * 0.52; g.fillStyle = look.ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 ${kind === "d10" ? (v.length > 1 ? 80 : 104) : 140}px Georgia, "Noto Serif TC", serif`; g.fillText(v, cx + CELL / 2, ty);
    if (underline && (v === "6" || v === "9")) g.fillRect(cx + CELL / 2 - 26, ty + 48, 52, 7);
    turn.set(v, new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, n)).invert());
  });
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  const map = texOf(sheet); geo.userData.keep = map.userData.keep = true; return { geo, map, turn };
}

const Z = new Vector3(0, 0, 1), LEAN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.3); // 停下來時稍微往後仰，看得到側面，才像立體的
const soft = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

function rig() { // 燈、影子、鏡頭。先準備（diceWarm）也用這壹份：燈不壹樣，編好的畫法就用不到
  const scene = new Scene(), cam = new PerspectiveCamera(30, 1, 10, 4000), sun = new DirectionalLight("#fff3d8", 1.75), felt = new Mesh(new PlaneGeometry(4000, 4000), new ShadowMaterial({ opacity: 0.42 }));
  felt.receiveShadow = true; sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; scene.add(new AmbientLight("#fff0dc", 1.35), sun, sun.target, felt); return { scene, cam, sun, felt };
}
let kept = null; // 先準備好的那壹組，留著不收：收掉的話顯示卡裡編好的畫法也會跟著收
export async function* diceWarm() {
  if (kept) return; const st = glOverlay(), nums = (n, f) => Array.from({ length: n }, (_, i) => f(i)), { scene, cam, felt } = rig(); kept = scene; yield; if (st.view) return;
  cam.position.set(0, 0, 100); await st.ren.compileAsync(felt, cam, scene); yield;
  for (const [kind, faces, look, ul] of [["d10", nums(10, i => i + "0"), LOOK.tens, false], ["d10", nums(10, String), LOOK.unit, true], ["d6", nums(6, i => String(i + 1)), LOOK.unit, false]]) { // 跟 fx_dice.js 的 TENS、UNITS、六面骰同樣的字
    const { mesh } = solid(kind, faces, look, ul); yield; if (st.view) return; await st.ren.compileAsync(mesh, cam, scene); yield; if (st.view) return; scene.add(mesh); st.ren.clear(); st.ren.render(scene, cam); yield;
  }
}

let owner = null; // 畫布只有壹張：後開的骰盤先用，前壹個暫時變回平面的
export function diceSkin({ floor, dice, kind, d100, onShow }) {
  if (!SHAPES[kind] || !webglOk()) return null;
  const before = owner; if (before) before.show(false); // 例：孤注壹擲變差，上面又開理智檢定的骰盤；它收掉以後畫布還回來
  const st = glOverlay(), { scene, cam, sun } = rig(), bits = new Map(); let W = 0, H = 0, dead = false, up = false;
  dice.forEach((d, i) => { const s = solid(kind, d.faces, d100 && i === 0 ? LOOK.tens : LOOK.unit, d.ul); scene.add(s.mesh); bits.set(d, Object.assign(s, { roll: new Quaternion().random(), x: null, y: null })); });
  const fit = () => {
    const w = floor.clientWidth, h = floor.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; st.size(w, h);
    cam.aspect = w / h; cam.fov = 2 * Math.atan(h / 2 / DIST) * 180 / Math.PI; cam.position.set(w / 2, -h / 2, DIST); cam.updateProjectionMatrix();
    const r = Math.max(w, h) * 0.7, s = sun.shadow.camera; sun.target.position.set(w / 2, -h / 2, 0); sun.position.set(w / 2 - 190, -h / 2 + 260, 520); s.left = s.bottom = -r; s.right = s.top = r; s.near = 50; s.far = 1200; s.updateProjectionMatrix();
  };
  const view = { draw(ren) { fit(); ren.render(scene, cam); } }, step = new Quaternion(), axis = new Vector3(), aim = new Quaternion(), tilt = new Quaternion();
  const face = d => { const q = bits.get(d).turn.get(d.final != null && d.u != null ? d.final : d.face); return aim.copy(LEAN).multiply(tilt.setFromAxisAngle(Z, -(((d.a % 360) + 540) % 360 - 180) * Math.PI / 180 * 0.8)).multiply(q || step.identity()); };
  const me = {
    // 每動壹下叫壹次：d.u 是這壹擲演到哪（0～1），沒在擲是 null
    move(d) {
      if (dead) return; const b = bits.get(d), r = d.size * 0.5 * (d.r / (d.size * 0.46)), y = -d.y;
      if (b.x != null) { const vx = d.x - b.x, vy = y - b.y, len = Math.hypot(vx, vy); if (len > 0.01) b.roll.premultiply(step.setFromAxisAngle(axis.set(-vy / len, vx / len, 0), len / r * 1.15)); }
      b.x = d.x; b.y = y; b.mesh.scale.setScalar(r); const m = r * 1.16, keep = (v, n) => n > m * 2 ? Math.min(n - m, Math.max(m, v)) : n / 2; // 骰子整顆留在盤子裡：尖角比圓的碰撞大，小盤子會切到角
      b.mesh.position.set(keep(d.x, W), -keep(d.y, H), r * 0.8 + d.z * 1.5);
      const k = d.u == null ? 1 : soft((d.u - 0.5) / 0.4); b.mesh.quaternion.copy(b.roll).slerp(face(d), k); if (k === 1) b.roll.copy(b.mesh.quaternion);
      if (up) st.kick();
    },
    // 停著的時候換壹面（花心情壓低）：翻過去；拉桿拉很快時只演最後壹次
    turn(d) { if (dead || !up) return; const b = bits.get(d), from = b.mesh.quaternion.clone(), id = b.id = (b.id || 0) + 1; st.run(0.26, k => { if (dead || b.id !== id || d.u != null) return; b.mesh.quaternion.copy(from).slerp(face(d), k); b.roll.copy(b.mesh.quaternion); b.mesh.position.z = b.mesh.scale.x * 0.8 + 16 * Math.sin(Math.PI * k); }); },
    // 拿到或讓出畫布
    show(on) { if (dead || on === up) return; up = on; if (on) { W = 0; st.view = view; st.onLost = me.end; floor.prepend(st.canvas); fit(); dice.forEach(d => me.move(d)); } else { st.live(null); if (st.view === view) { st.view = null; st.canvas.remove(); } } onShow(on); },
    end() { if (dead) return; me.show(false); dead = true; freeAll(scene); if (owner === me) { owner = before && before.alive() ? before : null; if (owner) owner.show(true); } },
    alive: () => !dead,
  };
  // 等人擲的時候輕輕浮著、慢慢轉；停手 8 秒就停（gl_stage.js 的 LIVE_SEC）
  me.idle = on => { if (!up) return; st.live(on ? (t, amt) => dice.forEach((d, i) => { const b = bits.get(d); if (d.z > 0) return; b.mesh.position.z = b.mesh.scale.x * 0.8 + (7 + 7 * Math.sin(t * 2.4 + i * 1.3)) * amt; b.mesh.quaternion.copy(face(d)).premultiply(step.setFromAxisAngle(axis.set(Math.cos(t * 1.3 + i), Math.sin(t * 1.1 + i), 0), 0.24 * Math.sin(t * 1.7 + i * 2) * amt)); }) : null); if (on) st.wake(); else dice.forEach(d => me.move(d)); };
  owner = me; me.show(true);
  return me;
}
