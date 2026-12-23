// ================================================================
//  融合室的立體演出（three.js，12-23）：兩隻從石台飛起來，繞著魔法陣愈轉愈快、愈轉愈近，撞進光球，光爆開，剩下壹顆亮著的球。
//    fusePrep([爸爸的 svg, 媽媽的 svg]) 先把圖載好，回傳 play(altar) → { done, ms, end, rush }；圖載不到、不能用 WebGL 回 null，畫面改用原本的縮小動畫。
//  只演出，小孩是什麼在 startFusion 就算好了，這裡不透露。只能用 import() 載入。
// ================================================================
import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from "three";
import { canvasOf, easeOut, hop, linear, loadImg, seeded, texOf, webglOk } from "../../fx/gl_stage.js";
import { beamTex, glow, overlayScene, puffTex, sparks } from "../../fx/gl_props.js";

const SEC = 3, JOIN = 0.66; // 整段幾秒；第幾成的時候撞在壹起
const GOLD = "#ffd98a", smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

// 佩佩身上最多的顏色（光點用）。愈鮮豔算愈重；讀不到就用金色
function mainColor(img) {
  try {
    const d = canvasOf(32, 32, g => g.drawImage(img, 0, 0, 32, 32)).getContext("2d").getImageData(0, 0, 32, 32).data, sum = [0, 0, 0]; let w = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const k = 0.05 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255; w += k; for (let j = 0; j < 3; j++) sum[j] += d[i + j] * k; }
    if (!w) return GOLD; const top = Math.max(...sum) / w || 1; return `rgb(${sum.map(v => Math.round(v / w / top * 255)).join(",")})`; // 拉亮：暗的顏色疊成光才看得到
  } catch (e) { return GOLD; }
}

export async function fusePrep(svgs) {
  if (!webglOk()) return null;
  const [a, b, circle, orb, stone] = await Promise.all([...svgs, "/ui_skin/ui2-magic-circle.webp", "/ui_skin/ui2-orb.webp", "/ui_skin/ui2-pedestal-lit.webp"].map(loadImg));
  return a && b && circle && orb && stone ? altar => play(altar, [a, b], circle, orb, stone) : null;
}

function play(altar, frogs, circleImg, orbImg, stoneImg) {
  const box = altar.getBoundingClientRect(), slots = [...altar.querySelectorAll(".altar-frog")].map(e => e.getBoundingClientRect()); if (slots.length < 2) return null;
  // 原點：魔法陣的中心。位置照 onescreen.css 的 .altar::before（左右各 14%、離底 6%、寬高 9:5）和 ::after（光球：離頂 14%、寬 17%）
  const rx = box.width * 0.36, ry = rx * 5 / 9, ox = box.width / 2, oy = box.height * 0.94 - ry, orbD = box.width * 0.17, orbY = oy - (box.height * 0.14 + orbD / 2);
  const host = altar.parentElement, hb = host.getBoundingClientRect(), S = overlayScene(host, ox + box.left - hb.left, oy + box.top - hb.top); if (!S) return null;
  const { scene, st } = S, tilt = Math.acos(5 / 9), colors = frogs.map(mainColor), rnd = seeded(7);

  // 魔法陣：圖是斜著看的橢圓，攤回正圓再斜放，轉起來才是在地上轉
  const floor = new Group(), disc = glow(new PlaneGeometry(rx * 1.9, rx * 1.9), texOf(canvasOf(512, 512, g => g.drawImage(circleImg, 0, 0, 512, 512))), "#ffffff"); floor.rotation.x = -tilt; floor.add(disc); scene.add(floor);
  const rings = [0, 1].map(() => { const m = glow(new RingGeometry(0.9, 1, 72), null, GOLD); floor.add(m); return m; });
  const cards = frogs.map((img, i) => {
    const r = slots[i], m = new Mesh(new PlaneGeometry(r.width, r.height), new MeshBasicMaterial({ map: texOf(canvasOf(256, 256, g => g.drawImage(img, 0, 0, 256, 256))), transparent: true, alphaTest: 0.05, side: DoubleSide }));
    m.renderOrder = 3; scene.add(m); const x = r.left + r.width / 2 - box.left - ox, y = oy - (r.top + r.height / 2 - box.top); return { m, x, y, a0: Math.atan2(0, x), R: Math.abs(x) };
  });
  altar.querySelectorAll(".altar-slot").forEach(e => { const r = e.getBoundingClientRect(), w = r.width * 0.92, tall = w * 220 / 280, m = new Mesh(new PlaneGeometry(w, tall), new MeshBasicMaterial({ map: texOf(canvasOf(280, 220, g => g.drawImage(stoneImg, 0, 0, 280, 220))), transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 1; m.position.set(r.left + r.width / 2 - box.left - ox, oy - (r.bottom + r.height * 0.08 - box.top) + tall / 2, 0); scene.add(m); }); // 石台再畫壹次，魔法陣才會在它後面
  const beams = cards.map((c, i) => { const m = glow(new PlaneGeometry(1, 1), beamTex(), colors[i]); const foot = c.y - box.height * 0.13, top = oy + box.top - hb.top + 30; m.position.set(c.x, (foot + top) / 2, -20); m.scale.set(c.R * 0.75, top - foot, 1); scene.add(m); return m; });
  const orb = new Mesh(new PlaneGeometry(orbD, orbD), new MeshBasicMaterial({ map: texOf(canvasOf(256, 256, g => { const k = Math.min(256 / orbImg.width, 256 / orbImg.height); g.drawImage(orbImg, 128 - orbImg.width * k / 2, 128 - orbImg.height * k / 2, orbImg.width * k, orbImg.height * k); })), transparent: true, depthWrite: false })); orb.position.set(0, orbY, 0); orb.renderOrder = 2; scene.add(orb);
  const halo = glow(new PlaneGeometry(1, 1), puffTex(), "#ffe6b0"), flash = glow(new PlaneGeometry(1, 1), puffTex(), "#fff6dc"); [halo, flash].forEach((m, i) => { m.position.set(0, orbY, 2 + i); m.renderOrder = 4 + i * 2; scene.add(m); });

  // 光點：前面壹半是兩隻飛的時候拖的尾巴，後面壹半是撞上以後爆開、再被球吸回去
  const TRAIL = 70, POP = 90, dots = sparks(TRAIL * 2 + POP); scene.add(dots.mesh);
  const at = (c, k) => { // 第 k 成（0～1，1 ＝ 撞上）在哪裡
    const lift = smooth(k / 0.24), go = smooth((k - 0.14) / 0.86), a = c.a0 + go * go * Math.PI * 5, R = c.R * (1 - go ** 1.5);
    return { x: Math.cos(a) * R, z: Math.sin(a) * R * 0.75, y: c.y + (box.height * 0.1) * lift + (orbY - c.y - box.height * 0.1) * go ** 1.7, go };
  };
  const trail = Array.from({ length: TRAIL }, (_, i) => ({ lag: 0.015 + 0.17 * (i / TRAIL), dx: rnd() - 0.5, dy: rnd() - 0.5, s: 0.6 + rnd() * 0.8 }));
  const pop = Array.from({ length: POP }, (_, i) => ({ a: rnd() * Math.PI * 2, r: (0.35 + rnd() * 0.65) * box.height * 0.62, s: 0.5 + rnd(), c: i % 5 ? colors[i % 2] : "#fff6d0", late: rnd() * 0.12, z: (rnd() - 0.5) * 160 }));
  const unit = Math.max(5, box.width * 0.02);

  const draw = k => {
    const f = Math.min(1, k / JOIN), g = Math.max(0, (k - JOIN) / (1 - JOIN)), out = 1 - smooth((k - 0.93) / 0.07);
    disc.rotation.z = -Math.PI * 2 * (0.12 * f + 0.7 * f ** 3 + 0.35 * easeOut(g)); disc.material.opacity = (0.75 * smooth(f / 0.15) + 0.35 * f * f) * (1 - 0.6 * smooth(g / 0.7)) * out;
    cards.forEach((c, i) => {
      const p = at(c, f), s = 1 - 0.62 * p.go ** 2.4; c.m.visible = f < 1; c.m.position.set(p.x, p.y, p.z); c.m.scale.setScalar(s); c.m.rotation.set(0, p.go ** 1.6 * Math.PI * 4 * (i ? -1 : 1), 0); c.m.material.color.setScalar(1 + p.go ** 4 * 2.5);
      beams[i].material.opacity = 0.5 * hop(Math.min(1, f / 0.5));
      trail.forEach((t, j) => { const q = f - t.lag, id = i * TRAIL + j; if (q < 0.17 || g > 0.12) { dots.put(id, 0, 0, 0, 0, GOLD, 0); return; } const w = at(c, Math.min(1, q)), wide = c.R * 0.34 * (1 - w.go * 0.6); dots.put(id, w.x + t.dx * wide, w.y + t.dy * wide, w.z, unit * t.s * (1 - t.lag * 4), colors[i], 0.9 - t.lag * 4); });
    });
    const swell = 1 + 0.25 * f ** 4 + 0.75 * hop(Math.min(1, g / 0.42)) + 0.1 * Math.sin(k * 60) * f ** 5 * (g ? 0 : 1); orb.scale.setScalar(swell); orb.material.color.setScalar(1 + 0.4 * hop(Math.min(1, g / 0.6)));
    halo.scale.setScalar(orbD * (2 + 1.6 * f * f + 0.6 * hop(g))); halo.material.opacity = (0.22 + 0.5 * f * f) * (1 - 0.75 * smooth(g / 0.7)) * out;
    flash.scale.setScalar(orbD * (1 + 6 * easeOut(Math.min(1, g / 0.35)))); flash.material.opacity = g > 0 ? 0.95 * (1 - smooth(g / 0.45)) : 0;
    rings.forEach((m, i) => { const q = (g - i * 0.13) / 0.55; m.scale.setScalar(rx * (0.2 + 1.05 * easeOut(Math.min(1, Math.max(0, q))))); m.material.opacity = q > 0 && q < 1 ? 0.8 * (1 - q) : 0; });
    pop.forEach((p, j) => { const q = (g - p.late) / 0.8, id = TRAIL * 2 + j; if (q <= 0 || q >= 1) { dots.put(id, 0, 0, 0, 0, GOLD, 0); return; } const away = q < 0.4 ? easeOut(q / 0.4) : 1 - smooth((q - 0.4) / 0.6), a = p.a + q * 2.2; dots.put(id, Math.cos(a) * p.r * away, orbY + Math.sin(a) * p.r * away * 0.8, p.z * away, unit * p.s * 1.2, p.c, 1); });
    dots.done();
  };
  const end = () => { st.rush = false; altar.classList.remove("live3d"); S.end(); };
  altar.classList.add("live3d"); S.show();
  const done = st.run(SEC, (_, k) => { if (S.gone()) return; if (!host.isConnected) { end(); return; } draw(k); }, linear).then(end);
  return { done, ms: SEC * 1000, end, rush: () => { st.rush = true; } };
}
