// ================================================================
//  開大禮包的立體演出（three.js，12-23）：五輪停好以後，壹個綁緞帶的禮盒掉在機器前面，蓋子彈開，籌碼和金幣噴出來。
//    giftOpen(機器, 幾顆星)  →  { done, end }；星星越多盒子越漂亮、噴得越多：3 星有金幣，4 星有光束和光圈，5 星再下壹陣金幣雨
//  開到什麼是伺服器決定的，這裡只演；疊在機器上面，不擋按鈕。材質從 fx/gl_mats.js、籌碼從 casino_chip_3d.js。只能用 import() 載入。
// ================================================================
import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, RingGeometry, TorusGeometry } from "three";
import { canvasOf, easeOut, hop, linear, seeded, texOf, gpuOk } from "../../fx/gl_stage.js";
import { mat, roomLight } from "../../fx/gl_mats.js";
import { beamTex, glow, overlayScene, sparks } from "../../fx/gl_props.js";
import { chipSet, THICK } from "./casino_chip_3d.js";

const LOOK = [null, { box: "#7a4a2c", sec: 1.9, chips: 8, coins: 0 }, { box: "#24508f", sec: 2.1, chips: 16, coins: 0 }, { box: "#5f348a", sec: 2.5, chips: 22, coins: 14 }, { box: "#9a1f2c", sec: 2.9, chips: 32, coins: 34, rings: 2 }, { box: "#c8952f", tie: "#a01c2a", sec: 3.7, chips: 44, coins: 90, rings: 3, rain: true }];
const holeTex = () => texOf(canvasOf(128, 128, g => { const v = g.createRadialGradient(64, 64, 4, 64, 64, 88); v.addColorStop(0, "#fff6cc"); v.addColorStop(0.35, "#ffcf5a"); v.addColorStop(0.75, "#a8620f"); v.addColorStop(1, "#3a1c08"); g.fillStyle = v; g.fillRect(0, 0, 128, 128); }));
const LAND = 0.34, OPEN = 0.62, G = 900; // 盒子落地、蓋子彈開在第幾秒；掉下來多快

export function giftOpen(host, stars) {
  const L = LOOK[stars], win = host.querySelector(".sl-window"); if (!L || !win || document.hidden || !gpuOk()) return null;
  const hb = host.getBoundingClientRect(), wb = win.getBoundingClientRect(), k = host.offsetWidth / hb.width, W = hb.width * k, ox = (wb.left + wb.width / 2 - hb.left) * k, oy = (wb.bottom - hb.top) * k - 12, S = overlayScene(host, ox, oy, { ambient: 0.9, sun: 2.5 }); if (!S) return null;
  const { scene, st } = S, B = Math.min(104, wb.height * k * 0.52), rnd = seeded(Math.floor(performance.now())), chips = chipSet(), gold = () => mat("brass", { rough: 0.3 }), tie = () => L.tie ? mat("velvet", { color: L.tie }) : gold(); scene.environment = roomLight(st.ren); scene.environmentIntensity = 0.7;
  // 盒子：身體、蓋子、十字緞帶、蝴蝶結。整個往前傾壹點，看得到蓋子的上面
  const box = new Group(), lid = new Group(), cloth = () => mat("velvet", { color: L.box, repeat: [1, 1] }), put = (to, geo, m, x, y, z) => { const o = new Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  put(box, new BoxGeometry(B, B * 0.72, B), cloth(), 0, B * 0.36, 0); put(box, new BoxGeometry(B * 0.17, B * 0.73, B * 1.02), tie(), 0, B * 0.36, 0); put(box, new BoxGeometry(B * 1.02, B * 0.73, B * 0.17), tie(), 0, B * 0.36, 0);
  const hole = put(box, new PlaneGeometry(B * 0.9, B * 0.9), new MeshBasicMaterial({ map: holeTex() }), 0, B * 0.735, 0); hole.rotation.x = -Math.PI / 2; // 盒口：裡面亮著金光
  put(lid, new BoxGeometry(B * 1.1, B * 0.2, B * 1.1), cloth(), 0, 0, 0); put(lid, new BoxGeometry(B * 0.18, B * 0.21, B * 1.12), tie(), 0, 0, 0); put(lid, new BoxGeometry(B * 1.12, B * 0.21, B * 0.18), tie(), 0, 0, 0);
  [-1, 1].forEach(d => { const loop = put(lid, new TorusGeometry(B * 0.15, B * 0.045, 10, 28), tie(), d * B * 0.17, B * 0.2, 0); loop.scale.set(1.25, 0.8, 1); loop.rotation.z = d * 0.5; }); box.add(lid);
  const tilt = new Group(); tilt.rotation.set(0.42, -0.5, 0); tilt.add(box); scene.add(tilt);
  const beam = L.rings ? glow(new PlaneGeometry(1, 1), beamTex(), stars === 5 ? "#ffe9a0" : "#ffd070") : null; if (beam) { beam.position.set(0, oy / 2, -40); scene.add(beam); }
  const rings = Array.from({ length: L.rings || 0 }, () => { const m = glow(new RingGeometry(0.88, 1, 64), null, "#ffd768"); m.position.y = B * 0.8; scene.add(m); return m; }), dots = sparks(20 + stars * 14); scene.add(dots.mesh);
  // 噴出來的：五色籌碼輪流，加金幣。雨是從機器上緣掉下來的
  const sets = [0, 1, 2, 3, 4].map(c => new InstancedMesh(chips.disc, chips.mats(c), Math.ceil(L.chips / 5))), coin = new CylinderGeometry(1, 1, 0.2, 28); coin.rotateX(Math.PI / 2); if (L.coins) sets.push(new InstancedMesh(coin, gold(), L.coins)); sets.forEach(m => { m.frustumCulled = false; scene.add(m); });
  const bits = sets.flatMap((m, s) => Array.from({ length: m.count }, (_, n) => { const rain = s === 5 && L.rain && n % 2, a = (rnd() - 0.5) * 1.5; return { m, n, r: (s === 5 ? 10 : 16) * (0.85 + rnd() * 0.3) * Math.min(1, W / 340), wait: OPEN + (rain ? 0.5 + rnd() * 1.5 : rnd() * (0.15 + stars * 0.09)), x: rain ? (rnd() - 0.5) * W * 0.92 : 0, y: rain ? oy + 20 : B * 0.6, vx: rain ? 0 : Math.sin(a) * (170 + rnd() * 190) * Math.min(1, W / 480), vy: rain ? 0 : 300 + rnd() * 210, z: 20 + rnd() * 90, spin: 3 + rnd() * 8, tip: rnd() * 6 }; }));
  const pts = Array.from({ length: dots.n }, () => ({ a: rnd() * 6.28, v: 60 + rnd() * 190, s: 5 + rnd() * 8, w: rnd() * 0.3 })), o = new Object3D();
  const draw = (t, out) => {
    const f = Math.min(1, t / LAND), on = Math.max(0, t - LAND), hit = on < 0.24 ? hop(on / 0.24) : 0, shake = on > 0 && t < OPEN ? Math.sin(t * 70) * 0.05 : 0, q = Math.max(0, t - OPEN), pop = q > 0 && q < 0.2 ? hop(q / 0.2) : 0;
    tilt.position.y = (1 - f * f) * (oy + B); tilt.scale.setScalar(out); box.scale.set(1 + hit * 0.12 + pop * 0.08, 1 - hit * 0.18 + pop * 0.1, 1 + hit * 0.12 + pop * 0.08); box.rotation.z = shake;
    lid.position.set(q * 130, B * 0.8 + q * 420 - q * q * G * 0.5, -q * 60); lid.rotation.set(-q * 3, 0, -q * 5); lid.visible = lid.position.y > -B;
    if (beam) { beam.scale.set(B * (1 + 1.6 * easeOut(Math.min(1, q / 0.4))), oy + 60, 1); beam.material.opacity = q > 0 ? 0.42 * Math.min(1, q / 0.2) * out : 0; }
    rings.forEach((m, i) => { const u = Math.min(1, Math.max(0, (q - i * 0.25) / 0.8)); m.scale.setScalar(20 + W * 0.45 * easeOut(u)); m.material.opacity = u > 0 && u < 1 ? 0.8 * (1 - u) : 0; });
    for (const p of bits) { const u = t - p.wait; if (u <= 0) o.scale.setScalar(0); else { o.position.set(p.x + p.vx * u, p.y + p.vy * u - G * 0.5 * u * u, p.z); o.rotation.set(p.tip + u * p.spin, u * p.spin * 0.6, 0); o.scale.set(p.r, p.r, p.r * (p.m === sets[5] ? 1 : THICK)); } o.updateMatrix(); p.m.setMatrixAt(p.n, o.matrix); } sets.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    pts.forEach((p, i) => { const u = (q - p.w) / 0.9; if (u <= 0 || u >= 1) dots.put(i, 0, 0, 0, 0, "#fff", 0); else dots.put(i, Math.cos(p.a) * p.v * easeOut(u), B * 0.8 + Math.sin(p.a) * p.v * 0.7 * easeOut(u), 60, p.s, i % 3 ? "#ffd768" : "#fff6d0", 1 - u); }); dots.done();
  };
  let over = false; const end = () => { if (over) return; over = true; sets.slice(0, 5).forEach(m => { scene.remove(m); m.dispose(); }); chips.free(); S.end(); };
  S.show(); const done = st.run(L.sec, (_, v) => { if (over) return; if (S.gone() || !host.isConnected) { end(); return; } draw(v * L.sec, Math.min(1, (1 - v) * L.sec / 0.22)); }, linear).then(end);
  return { done, end };
}
