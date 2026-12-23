// ================================================================
//  手作坊揭曉的立體演出（three.js，12-23）：壹束光打下來、展台上壹圈光盪開、照稀有度飛出不同的東西。
//    普通：木屑和紙片｜稀有：藍寶石｜超稀有：紫寶石、兩圈光｜傳說：金幣從上面掉下來，在展台上彈｜不可名狀：黑珠子繞著往裡收｜失敗作：煙和木片
//  revealShow(展台, 等級, { perfect })：演完自己收掉。不能用 WebGL 就什麼都不做（畫面本來的燈亮還在）。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, AmbientLight, BoxGeometry, CylinderGeometry, DirectionalLight, DoubleSide, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhongMaterial, Object3D, OctahedronGeometry, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, Color, SphereGeometry } from "three";
import { canvasOf, easeOut, freeAll, linear, glOverlay, seeded, texOf, webglOk } from "../../fx/gl_stage.js";

const SHOW = {
  普通: { color: "#ffe2a4", rings: 1, sec: 2.2, bits: [["paper", 26, ["#f3e2bd", "#d9b26a", "#a8683f"]]] },
  稀有: { color: "#8fc0ff", rings: 1, sec: 2.6, bits: [["gem", 34, ["#3f74d6", "#7fb0ff", "#dbe9ff"]]] },
  超稀有: { color: "#d3a0ff", rings: 2, sec: 3, bits: [["gem", 44, ["#7a3fc4", "#b98cff", "#f0ddff"]], ["star", 16, ["#ffe7a8"]]] },
  傳說級稀有: { color: "#ffd768", rings: 3, sec: 4.2, bits: [["coin", 76, ["#e9b73c", "#ffd768", "#c98f24"]], ["star", 26, ["#fff0b8", "#ffd768"]]] },
  不可名狀: { color: "#7f5fb8", rings: 2, sec: 4.2, bits: [["orb", 60, ["#1d1230", "#3a2260", "#6b45a8"]]] },
  失敗作: { color: "#8d8578", rings: 0, sec: 2.4, bits: [["smoke", 16, ["#8d8578", "#6e665c"]], ["paper", 14, ["#6b4a30", "#94683f"]]] },
};
const SHAPE = { paper: () => new BoxGeometry(11, 8, 0.8), gem: () => new OctahedronGeometry(7), star: () => new IcosahedronGeometry(4.4), coin: () => new CylinderGeometry(9.5, 9.5, 2.4, 20), orb: () => new SphereGeometry(6, 12, 8), smoke: () => new PlaneGeometry(90, 90) };
const puff = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "#ffffffb0"); r.addColorStop(0.5, "#ffffff50"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
const beamTex = () => texOf(canvasOf(256, 256, g => { const v = g.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, "#fff"); v.addColorStop(1, "#fff3"); g.fillStyle = v; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = "destination-in"; const s = g.createLinearGradient(0, 0, 256, 0); s.addColorStop(0, "#0000"); s.addColorStop(0.5, "#000"); s.addColorStop(1, "#0000"); g.fillStyle = s; g.fillRect(0, 0, 256, 256); }));

// 座標：x 往右、y 往上，1 ＝ 1 像素，原點在展台面的中心；z 往外
export function revealShow(host, rank, { perfect = false } = {}) {
  const conf = SHOW[rank], ped = host.querySelector(".wb-ped"); if (!conf || !ped || !webglOk()) return null;
  const st = glOverlay(), box = host.getBoundingClientRect(), pr = ped.getBoundingClientRect(), W = box.width, H = box.height; if (W < 40 || H < 40) return null;
  const ox = pr.left + pr.width / 2 - box.left, oy = pr.top + pr.height * 0.2 - box.top, R = pr.width * 0.42, K = Math.min(1, Math.max(0.55, H / 420)), DIST = 900;
  const scene = new Scene(), cam = new PerspectiveCamera(2 * Math.atan(H / 2 / DIST) * 180 / Math.PI, W / H, 10, 3000); cam.position.set(W / 2 - ox, oy - H / 2, DIST); cam.updateProjectionMatrix();
  const sun = new DirectionalLight("#fff6e0", 2.6); sun.position.set(-200, 400, 500); scene.add(new AmbientLight("#ffe9cf", 1.5), sun);
  const glow = (geo, map, color) => new Mesh(geo, new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: DoubleSide, blending: AdditiveBlending }));
  const beam = glow(new PlaneGeometry(1, 1), beamTex(), conf.color); beam.position.set(0, oy / 2, -60); scene.add(beam);
  const rings = Array.from({ length: conf.rings }, () => { const m = glow(new RingGeometry(0.86, 1, 64), null, conf.color); m.rotation.x = -1.28; scene.add(m); return m; });
  const rnd = seeded(Math.floor(performance.now())), sets = (perfect && rank !== "失敗作" ? conf.bits.concat([["star", 30, ["#fffbe0", "#ffe7a8"]]]) : conf.bits).map(([kind, n, colors]) => {
    const flat = kind === "smoke", m = new InstancedMesh(SHAPE[kind](), flat ? new MeshBasicMaterial({ map: puff(), transparent: true, depthWrite: false, opacity: 0.5 }) : new MeshPhongMaterial({ shininess: 80, specular: kind === "coin" ? "#fff2c0" : "#8a8a9a", transparent: true, emissive: kind === "star" ? "#c89a3a" : "#000000" }), n);
    m.frustumCulled = false; m.renderOrder = flat ? 1 : 2; scene.add(m);
    const list = Array.from({ length: n }, (_, i) => {
      m.setColorAt(i, new Color(colors[Math.floor(rnd() * colors.length)])); const a = rnd() * Math.PI * 2, s = rnd();
      const p = { kind, a, spin: [rnd() * 6 - 3, rnd() * 6 - 3, rnd() * 6 - 3], rot: [rnd() * 6, rnd() * 6, rnd() * 6], size: (0.7 + rnd() * 0.6) * K, wait: 0 };
      if (kind === "coin") Object.assign(p, { x: (rnd() - 0.5) * W * 0.8, y: oy + 30 + rnd() * 200, z: (rnd() - 0.5) * R, vx: (rnd() - 0.5) * 60, vy: -80 - rnd() * 160, vz: 0, wait: s * 1.3, floor: true });
      else if (kind === "orb") Object.assign(p, { r: R * (1.4 + s), y: rnd() * oy * 0.75 });
      else if (flat) Object.assign(p, { x: Math.cos(a) * R * 0.5, y: 10, z: 40 * s, vx: Math.cos(a) * 60, vy: 40 + s * 70, vz: 0, size: 0.6 + s * 0.7 });
      else Object.assign(p, { x: Math.cos(a) * R * 0.3, y: 20, z: Math.sin(a) * R * 0.3 + 20, vx: Math.cos(a) * (70 + s * 210) * K, vy: (260 + rnd() * 330) * K, vz: Math.sin(a) * 120, wait: rnd() * 0.12 });
      return p;
    });
    return { m, list, flat };
  });
  const dummy = new Object3D(), view = { draw(ren) { ren.render(scene, cam); } }; let was = 0, gone = false;
  const place = (t, dt, k) => {
    const open = easeOut(Math.min(1, t / 0.45)), out = Math.min(1, (1 - k) / 0.35);
    beam.scale.set((R * 1.1 + R * 1.3 * open), oy + 40, 1); beam.material.opacity = (rank === "失敗作" ? 0.1 : rank === "傳說級稀有" ? 0.46 : 0.34) * open * out;
    rings.forEach((m, i) => { const q = Math.min(1, Math.max(0, (t - i * 0.28) / 0.95)); m.scale.setScalar(R * (0.35 + 2 * easeOut(q))); m.material.opacity = q > 0 && q < 1 ? 0.85 * (1 - q) : 0; });
    for (const { m, list, flat } of sets) {
      list.forEach((p, i) => {
        const on = t > p.wait;
        if (on && p.kind === "orb") { const c = 1 - easeOut(Math.min(1, t / (conf.sec * 0.9))); p.a += dt * (1.2 + 3 * (1 - c)); dummy.position.set(Math.cos(p.a) * p.r * c, p.y * (0.4 + 0.6 * c) + 20, Math.sin(p.a) * p.r * c); }
        else if (on) {
          p.vy -= flat ? 0 : (p.kind === "paper" ? 420 : 760) * K * dt; if (p.kind === "paper") { p.vx *= 1 - 1.4 * dt; p.vy = Math.max(p.vy, -120); }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.floor && p.y < 4 && p.vy < 0 && Math.abs(p.x) < R) { p.y = 4; p.vy *= -0.42; p.vx += (p.x > 0 ? 1 : -1) * 26; if (Math.abs(p.vy) < 24) { p.vy = 0; p.floor = false; p.rest = true; p.vx = 0; } }
          if (p.rest) { p.vy = 0; p.y = 4; } dummy.position.set(p.x, p.y, p.z);
        }
        if (flat) dummy.rotation.set(0, 0, p.rot[2] + t * 0.3); else if (p.rest) dummy.rotation.set(0.25, 0, 0); else dummy.rotation.set(p.rot[0] + p.spin[0] * t, p.rot[1] + p.spin[1] * t, p.rot[2] + p.spin[2] * t);
        dummy.scale.setScalar(on ? p.size * (flat ? 0.6 + t * 0.7 : 1) : 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      });
      m.instanceMatrix.needsUpdate = true; m.material.opacity = (flat ? 0.5 : 1) * out;
    }
  };
  const end = () => { if (gone) return; gone = true; if (st.view === view) { st.view = null; st.canvas.remove(); } freeAll(scene); };
  st.live(null); st.size(W, H); st.view = view; st.onLost = end; host.append(st.canvas);
  const done = st.run(conf.sec, (_, k) => { if (gone) return; if (!host.isConnected) { end(); return; } const t = k * conf.sec; place(t, Math.min(0.05, t - was), k); was = t; }, linear).then(end);
  return { done, end };
}
