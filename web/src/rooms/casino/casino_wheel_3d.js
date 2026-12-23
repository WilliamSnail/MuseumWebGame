// ================================================================
//  轉盤的立體演出（three.js，12-23）：按「轉！」以後鏡頭斜下去，木頭輪盤轉起來，白球逆著跑、跳幾下、落進格子，再轉回正面。
//    wheelSpin({ stage, svg, slots, slot, from, to, onHop }) → { done, ms, end, rush }；不能用 WebGL 回 null，畫面照舊轉平面的盤。
//    slots：[{ color, mark }]；slot：落在第幾格（伺服器擲好的，這裡只演）；from、to：盤從幾度轉到幾度（順時針，跟平面的盤同壹個角度，開頭結尾才對得上）
//  只能用 import() 載入。
// ================================================================
import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhongMaterial, Object3D, RingGeometry, SphereGeometry, TorusGeometry } from "three";
import { canvasOf, easeOut, hop, linear, seeded, texOf, webglOk } from "../../fx/gl_stage.js";
import { glow, overlayScene, sparks } from "../../fx/gl_props.js";

const SEC = 4.6, STOP = 0.8, DROP = 0.4, LOCK = 0.62, TILT = 0.92; // 整段幾秒；盤停、球開始往裡掉、球卡進格子在第幾成；斜多少
const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const RIM = 150, HUB = 54; // 跟平面的盤（SVG 320×320）同樣的半徑

function face(slots) {
  const N = slots.length, step = Math.PI * 2 / N;
  return canvasOf(1024, 1024, g => {
    const k = 512 / RIM; g.translate(512, 512); g.textAlign = "center"; g.textBaseline = "middle";
    slots.forEach((s, i) => {
      const a = i * step - Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 512, a, a + step); g.closePath(); g.fillStyle = s.color; g.fill();
      const sh = g.createRadialGradient(0, 0, HUB * k, 0, 0, 512); sh.addColorStop(0, "#0007"); sh.addColorStop(0.35, "#0000"); sh.addColorStop(0.9, "#0000"); sh.addColorStop(1, "#0005"); g.fillStyle = sh; g.fill();
      g.save(); g.rotate((i + 0.5) * step); g.fillStyle = "#fff3cf"; g.font = `700 ${11 * k}px serif`; g.fillText(s.mark || "", 0, -((RIM + HUB) / 2 - 12) * k); g.font = `700 ${10 * k}px Georgia, serif`; g.fillText(String(i + 1), 0, -(RIM - 12) * k); g.restore();
    });
  });
}

export function wheelSpin({ stage, svg, slots, slot, from, to, onHop }) {
  if (!webglOk()) return null;
  const a = stage.getBoundingClientRect(), b = svg.getBoundingClientRect(), u = b.width / 320, S = overlayScene(stage, b.left + b.width / 2 - a.left, b.top + b.height / 2 - a.top, { ambient: 1.7, sun: 2.4 }); if (!S) return null;
  const { scene, st } = S, step = Math.PI * 2 / slots.length, rad = d => d * Math.PI / 180;
  const table = new Group(), rotor = new Group(); table.add(rotor); scene.add(table);
  const gold = () => new MeshPhongMaterial({ color: "#d9ac55", specular: "#fff2c0", shininess: 90 }), wood = () => new MeshPhongMaterial({ color: "#7b4a22", specular: "#8a6a40", shininess: 40 });
  const put = (to, geo, mat, z = 0, flat = false) => { const m = new Mesh(geo, mat); if (flat) m.rotation.x = Math.PI / 2; m.position.z = z; to.add(m); return m; }; // flat：圓柱本來站著，放平
  // 木頭的盆：外圈壹條圓的邊，下面壹個厚底
  put(table, new CylinderGeometry(RIM + 15, RIM - 6, 34, 72), wood(), -21, true); put(table, new TorusGeometry(RIM + 9, 8, 16, 96), wood(), 3); put(table, new TorusGeometry(RIM + 1.5, 1.6, 8, 96), gold(), 5);
  // 盤面、格子中間的金條、中間的金頂
  put(rotor, new CircleGeometry(RIM, 96), new MeshPhongMaterial({ map: texOf(face(slots)), specular: "#000000" }), 0); // 盤面不反光：正面看會整片發白
  const bars = new InstancedMesh(new BoxGeometry(1.6, RIM - HUB, 5), gold(), slots.length), spot = new Object3D();
  slots.forEach((_, i) => { const t = -i * step; spot.position.set(-Math.sin(t) * (RIM + HUB) / 2, Math.cos(t) * (RIM + HUB) / 2, 2.5); spot.rotation.z = t; spot.updateMatrix(); bars.setMatrixAt(i, spot.matrix); }); rotor.add(bars);
  put(rotor, new CylinderGeometry(HUB - 4, HUB, 9, 48), new MeshPhongMaterial({ color: "#1c5238", specular: "#0a1a10" }), 4, true); put(rotor, new TorusGeometry(HUB - 3, 2.4, 10, 64), gold(), 8.5);
  put(rotor, new ConeGeometry(15, 24, 24), gold(), 20, true); put(rotor, new SphereGeometry(6.5, 20, 14), gold(), 35);
  for (let i = 0; i < 4; i++) { const arm = new Group(); arm.rotation.z = i * Math.PI / 2; const rod = put(arm, new CylinderGeometry(1.8, 1.8, 30, 10), gold(), 15); rod.position.y = 18; const tip = put(arm, new SphereGeometry(4, 14, 10), gold(), 15); tip.position.y = 34; rotor.add(arm); }
  const pin = put(table, new ConeGeometry(9, 18, 4), new MeshPhongMaterial({ color: "#f3e3a8", specular: "#ffffff", shininess: 60 }), 14); pin.rotation.z = Math.PI; pin.position.y = RIM + 5;
  // 球和它的影子；中的那壹格亮起來
  const ball = put(table, new SphereGeometry(6.4, 24, 16), new MeshPhongMaterial({ color: "#fdfaf0", specular: "#ffffff", shininess: 110 })), shade = put(table, new CircleGeometry(7, 20), new MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.4, depthWrite: false }), 0.8);
  const win = glow(new RingGeometry(HUB, RIM, 12, 1, Math.PI / 2 - (slot + 1) * step, step), null, "#fff0b0"); win.position.z = 1.5; rotor.add(win);
  const dots = sparks(48), rnd = seeded(slot + 3), bits = Array.from({ length: 48 }, () => ({ a: rnd() * Math.PI * 2, v: 30 + rnd() * 70, up: 40 + rnd() * 90, s: 4 + rnd() * 5, w: rnd() * 0.25 })); table.add(dots.mesh);

  const IN = (RIM + HUB) / 2 + 10, OUT = RIM - 5, home = (slot + 0.5) * step, HOPS = 4, grow = Math.min(0.1, Math.max(0, stage.clientWidth / 2 / ((RIM + 24) * u) - 1)); let heard = 0; // grow：斜下去時放大壹點，手機放不下就不放
  const draw = k => {
    const turn = smooth(k / 0.13) * (1 - smooth((k - STOP - 0.02) / 0.15)), spin = 1 - (1 - Math.min(1, k / STOP)) ** 3, rot = rad(from + (to - from) * spin);
    table.rotation.x = -TILT * turn; table.scale.setScalar(u * (1 + grow * turn)); rotor.rotation.z = -rot;
    // 球：跟盤的相對角度最後變成 0。先沿著外圈跑，再壹跳壹跳掉進去
    const q = Math.min(1, k / LOCK), d = Math.min(1, Math.max(0, (k - DROP) / (LOCK - DROP))), n = Math.min(HOPS, Math.floor(d * HOPS)), jump = d > 0 && d < 1 ? hop(d * HOPS % 1) * 15 * (1 - d * 0.75) : 0;
    if (n > heard) { heard = n; if (onHop) onHop(n / HOPS); }
    const ang = rot + home - (1 - q) ** 2 * Math.PI * 2 * 5.5 - (d < 1 ? (1 - d) * step * 1.4 * smooth(d / 0.2) : 0), r = OUT + (IN - OUT) * easeOut(d);
    ball.position.set(Math.sin(ang) * r, Math.cos(ang) * r, 6.5 + (1 - d) * 4 + jump); shade.position.set(Math.sin(ang) * r + 2, Math.cos(ang) * r - 2, 0.8); shade.scale.setScalar(1 - jump / 40);
    const g = Math.max(0, (k - STOP) / (1 - STOP)); win.material.opacity = g > 0 ? 0.2 + 0.25 * Math.sin(g * Math.PI * 5) ** 2 : 0;
    bits.forEach((p, i) => { const t = (g - p.w) / 0.75; if (t <= 0 || t >= 1) { dots.put(i, 0, 0, 0, 0, "#fff", 0); return; } dots.put(i, Math.cos(p.a) * p.v * t, IN + Math.sin(p.a) * p.v * t, 8 + hop(t) * p.up, p.s, i % 3 ? "#ffd768" : "#fff6d0", 1 - t); }); dots.done();
    st.canvas.style.opacity = k > 0.95 ? String((1 - k) / 0.05) : ""; svg.style.visibility = k > 0.95 ? "" : "hidden"; // 最後疊回平面的盤
  };
  const end = () => { st.rush = false; st.canvas.style.opacity = ""; svg.style.visibility = ""; S.end(); };
  S.show();
  const done = st.run(SEC, (_, k) => { if (S.gone()) return; if (!stage.isConnected) { end(); return; } draw(k); }, linear).then(end);
  return { done, ms: SEC * 1000, end, rush: () => { st.rush = true; } };
}
