// ================================================================
//  地下重造（決定 0207）：牠們出招的樣子，五種各不壹樣（翊文 12-22：「特效，警告等等的可以再更細緻的做好」）
//    pounce 撲過去　topple 整疊垮下來（真的有小箱子掉在紅格上）　line 往壹個方向衝　ring 轉壹圈　stare 盯著看（紫色的光）
//  每壹種最多 1.1 秒；被打到的格子最後都閃壹下，跟地上的紅線是同樣的格子。
// ================================================================
import { AdditiveBlending, BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3 } from "three";
import { canvasOf, easeIn, easeOut, freeAll, hop, linear, seeded, texOf } from "./gl_kit.js";

export function makeHits({ st, view, plane, burst }) {
  const rnd = seeded(41), tex = {};
  const T = (id, draw, w = 128, h = 128) => tex[id] || (tex[id] = Object.assign(texOf(canvasOf(w, h, draw)), { userData: { keep: true } }));
  const glowTex = c => T("glow" + c, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, c); r.addColorStop(0.55, c + "90"); r.addColorStop(1, c + "00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const beamTex = c => T("beam" + c, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, c + "00"); r.addColorStop(0.5, c + "ff"); r.addColorStop(1, c + "00"); g.fillStyle = r; g.fillRect(0, 0, w, h); }, 16, 64);
  const ringTex = T("ring", g => { g.lineWidth = 12; g.strokeStyle = "#fff"; for (const [a, w, r] of [[0, 13, 54], [2.2, 9, 52], [4.3, 12, 55]]) { g.lineWidth = w; g.beginPath(); g.arc(64, 64, r, a, a + 1.5); g.stroke(); } g.lineWidth = 4; g.strokeStyle = "#ffffff80"; g.beginPath(); g.arc(64, 64, 40, 1, 4); g.stroke(); }); // 有缺口的弧：整圈的話像在補血
  const clawTex = T("claw", g => { g.lineCap = "round"; for (const [x, w] of [[34, 9], [62, 12], [90, 9]]) { g.beginPath(); g.moveTo(x + 16, 14); g.quadraticCurveTo(x + 2, 60, x - 12, 112); g.lineWidth = w + 7; g.strokeStyle = "#3a0c06"; g.stroke(); g.lineWidth = w; g.strokeStyle = "#ffe9d8"; g.stroke(); } });
  const eyeTex = T("eye", g => { g.translate(64, 64); g.beginPath(); g.moveTo(-56, 0); g.quadraticCurveTo(0, -52, 56, 0); g.quadraticCurveTo(0, 52, -56, 0); g.fillStyle = "#efe0ff"; g.fill(); g.lineWidth = 7; g.strokeStyle = "#3b1a63"; g.stroke(); g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fillStyle = "#6a35b0"; g.fill(); g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fillStyle = "#120520"; g.fill(); });
  const add = (map, color, blend = true) => { const m = new Mesh(plane, new MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, blending: blend ? AdditiveBlending : 1 })); m.renderOrder = 7; view.props.add(m); return m; };
  const lie = m => { m.rotation.x = -Math.PI / 2; return m; };
  // 被打到的格子閃壹下
  const flash = (cells, color, wait = 0) => Promise.all(cells.map(async (p, i) => { if (wait) await st.run(0.001 + wait * i, () => {}, linear); const m = lie(add(glowTex(color), "#ffffff")); m.position.copy(p); m.position.y += 0.05; m.scale.set(1.5, 1.5, 1); await st.run(0.36, (e, t) => { m.material.opacity = (1 - t) * 0.95; m.scale.setScalar(1.1 + 0.5 * e); }, easeOut); freeAll(m); }));
  const dash = async (g, to, sec, high) => { const b = g.userData.body, a = g.position, d = to.clone().sub(a); await st.run(sec * 0.55, e => { b.position.set(d.x * e, d.y * e + hop(e) * high, d.z * e); }, easeIn); return () => st.run(sec * 0.45, e => { b.position.set(d.x * (1 - e), d.y * (1 - e) + hop(e) * high * 0.5, d.z * (1 - e)); }); };
  const wind = g => st.run(0.17, (e, t) => { g.userData.body.scale.set(1 + 0.1 * hop(t), 1 - 0.14 * hop(t), 1); }, linear); // 先往下壓壹下：看得出牠要動了

  const MOVES = {
    async pounce(g, cells) { const back = await dash(g, cells[0].clone().lerp(g.position, 0.25), 0.42, 0.75); flash(cells, "#ff5a3c"); const c = add(clawTex, "#ffffff", false); c.rotation.x = -0.9; c.position.copy(cells[0]); c.position.y += 0.4; c.renderOrder = 9; st.run(0.5, (e, t) => { c.scale.setScalar(0.7 + 0.45 * Math.min(1, t * 4)); c.material.opacity = t < 0.5 ? 1 : 2 * (1 - t); }, linear).then(() => freeAll(c)); burst(cells[0], { n: 20, speed: 2.6, up: 1.4, size: 0.15 }); view.shake(0.09, 0.24); await back(); },
    async topple(g, cells) { // 整疊往那邊倒，小箱子掉在每壹個紅格上
      const mid = cells.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / cells.length), side = Math.sign(mid.x - g.position.x) || (rnd() < 0.5 ? 1 : -1), b = g.userData.body, geo = new BoxGeometry(0.34, 0.3, 0.34), mat = new MeshLambertMaterial({ map: T("card", g => { g.fillStyle = "#b58a5c"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#d8bd8e"; g.fillRect(50, 0, 28, 128); g.strokeStyle = "#5e4022"; g.lineWidth = 7; g.strokeRect(3, 3, 122, 122); g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.lineWidth = 3; g.stroke(); }), emissive: "#2a1a0c" }), box = new Group(); view.props.add(box);
      const bits = cells.flatMap(p => [0, 1].map(k => { const m = new Mesh(geo, mat); m.castShadow = true; box.add(m); return { m, p, dx: (rnd() - 0.5) * 0.5, dz: (rnd() - 0.5) * 0.4, late: k * 0.12 + rnd() * 0.08, spin: rnd() * 6 }; })), top = g.position.y + g.userData.k;
      st.run(0.7, (e, t) => { b.rotation.z = -side * 0.42 * hop(t); }, linear);
      await st.run(0.44, (e, t) => bits.forEach(o => { const q = Math.max(0, Math.min(1, (t - o.late) / 0.75)); o.m.visible = q > 0; o.m.position.set(g.position.x + (o.p.x + o.dx - g.position.x) * q, top + (o.p.y + 0.16 - top) * q * q + hop(q) * 0.5, g.position.z + (o.p.z + o.dz - g.position.z) * q); o.m.rotation.set(o.spin * q, o.spin * 0.7 * q, 0); }), linear);
      flash(cells, "#ff5a3c"); cells.forEach((p, i) => { if (i < 3) burst(p, { n: 9, speed: 1.5 }); }); view.shake(0.13, 0.32);
      await st.run(0.42, e => { mat.transparent = true; mat.opacity = 1 - e; }, easeIn); b.rotation.z = 0; geo.dispose(); mat.dispose(); view.props.remove(box);
    },
    async line(g, cells) { const far = cells[cells.length - 1], d = far.clone().sub(g.position), len = Math.hypot(d.x, d.z), s = lie(add(beamTex("#ff8a5c"), "#ffffff")); s.rotation.z = -Math.atan2(d.z, d.x); s.position.copy(g.position).lerp(far, 0.5); s.position.y += 0.35; st.run(0.5, (e, t) => { s.scale.set(len * Math.min(1, t * 2.4), 0.75 * (1 - t * 0.6), 1); s.position.x = g.position.x + d.x * 0.5 * Math.min(1, t * 2.4); s.position.z = g.position.z + d.z * 0.5 * Math.min(1, t * 2.4); s.material.opacity = 1 - t; }, linear).then(() => freeAll(s)); cells.forEach((p, i) => setTimeout(() => { flash([p], "#ff5a3c"); burst(p, { n: 11, speed: 1.3, up: 1.9 }); }, 60 + i * 95)); const back = await dash(g, g.position.clone().lerp(cells[0], 0.8), 0.4, 0.15); view.shake(0.08, 0.22); await back(); },
    async ring(g, cells) { const r = lie(add(ringTex, "#ff7a55")); r.position.copy(g.position); r.position.y += 0.12; const b = g.userData.body; st.run(0.5, (e, t) => { b.rotation.z = Math.sin(t * 19) * 0.32 * (1 - t); b.position.y = 0.16 * hop(t); }, linear).then(() => { b.rotation.z = 0; }); burst(g.position, { n: 16, color: "#efe0bd", speed: 2.8, up: 1.6, size: 0.14 }); await st.run(0.42, (e, t) => { r.scale.setScalar(0.6 + 2.9 * e); r.rotation.z = -3.4 * e; r.material.opacity = 1 - t * t; }); freeAll(r); view.shake(0.09, 0.24); await flash(cells, "#ff5a3c"); },
    async stare(g, cells) { // 不會痛，會掉理智：眼睛睜開，壹道紫色的光
      const eye = add(eyeTex, "#ffffff", false), to = cells[0], from = g.position.clone(); eye.renderOrder = 9; eye.rotation.x = -0.72; eye.position.copy(from); eye.position.y += g.userData.k * 1.12; await st.run(0.24, e => { eye.scale.set(0.95, 0.95 * e, 1); });
      const d = to.clone().sub(from), len = Math.hypot(d.x, d.z) || 1, s = lie(add(beamTex("#b27bff"), "#ffffff")); s.rotation.z = -Math.atan2(d.z, d.x); s.position.copy(from).lerp(to, 0.5); s.position.y += 0.5; flash([to], "#a45cff"); await st.run(0.5, (e, t) => { s.scale.set(len, 0.3 + 0.35 * hop(t), 1); s.material.opacity = Math.min(1, 2.4 * (1 - t)); }, linear); freeAll(s); await st.run(0.16, e => { eye.scale.y = 0.95 * (1 - e); }); freeAll(eye);
    },
  };
  return {
    async play(e, cells) { const g = view.pieces.get(e.id); if (!g || !cells.length) return; await wind(g); await (MOVES[e.k] || MOVES.pounce)(g, cells); g.userData.body.position.set(0, 0, 0); g.userData.body.scale.set(1, 1, 1); },
    free() { Object.values(tex).forEach(t => t.dispose()); },
  };
}
