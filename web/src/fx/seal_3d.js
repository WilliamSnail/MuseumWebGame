// ================================================================
//  簽到的印章（three.js，12-24）：木頭印章從你面前按下來，抬起來才看到紅印。
//    sealPlay(框, 印子的元件, 按到的那壹下叫誰)  演完（或中途收掉）回來
//  什麼時候演在 panels/sign_seal.js。材質從 gl_mats.js。只能用 import() 載入。
// ================================================================
import { CircleGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, Vector2 } from "three";
import { canvasOf, easeOut, freeAll, glOverlay, linear, texOf } from "./gl_stage.js";
import { mat, matsReady, roomLight } from "./gl_mats.js";
import { overlayLights, overlayScene } from "./gl_props.js";

export const SEAL_SEC = 0.95, HIT = 0.3, LIFT = 0.46; // 30% 按到，46% 以後抬起來
const DROPS = 14, c01 = v => Math.max(0, Math.min(1, v)), spot = new Object3D();

// 印章：底面的半徑當 1。底在 y=0，把手往上
function seal() {
  const g = new Group(), put = (geo, m, y) => { const o = new Mesh(geo, m); o.position.y = y; g.add(o); };
  put(new CylinderGeometry(0.97, 0.97, 0.16, 48), new MeshBasicMaterial({ color: "#8f2b22" }), 0.08);
  const base = [[0, 0.16], [1.02, 0.16], [1.06, 0.22], [1.06, 0.42], [0.98, 0.52], [0.5, 0.6]].map(([x, y]) => new Vector2(x, y)); g.add(new Mesh(new LatheGeometry(base, 48), mat("wood")));
  put(new CylinderGeometry(0.42, 0.5, 0.16, 40), mat("brass"), 0.66);
  const grip = [[0.34, 0.7], [0.27, 0.9], [0.26, 1.25], [0.4, 1.6], [0.52, 1.95], [0.5, 2.25], [0.34, 2.46], [0.12, 2.54], [0, 2.55]].map(([x, y]) => new Vector2(x, y)); g.add(new Mesh(new LatheGeometry(grip, 40), mat("wood")));
  return g;
}
// 先準備好：編畫法、把圖傳給顯示卡。不先做的話，第壹次按下去要等將近壹秒才蓋到（12-24 量的）
export async function sealReady() {
  await matsReady(); const st = glOverlay(), scene = new Scene(), body = seal(), dot = new InstancedMesh(new CircleGeometry(1, 3), new MeshBasicMaterial({ transparent: true }), 1), flat = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shadeTex(), transparent: true })); scene.environment = roomLight(); scene.add(...overlayLights(), body, dot, flat);
  await st.ren.compileAsync(scene, new PerspectiveCamera()); body.traverse(o => { if (o.material) [o.material.map, o.material.bumpMap].forEach(t => t && st.ren.initTexture(t)); }); freeAll(scene);
}
const shadeTex = () => texOf(canvasOf(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, "#1c0d05c0"); r.addColorStop(0.55, "#1c0d0570"); r.addColorStop(1, "#1c0d0500"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));

export async function sealPlay(host, el, onHit) {
  const mid = () => { const r = el.getBoundingClientRect(), b = host.getBoundingClientRect(); return [r.left + r.width / 2 - b.left, b.top - r.top - r.height / 2, r.width]; }, S = overlayScene(host, 0, 0, { ambient: 0.9, sun: 2.6 }); if (!S) return;
  const { scene, st } = S, R = Math.max(22, el.offsetWidth * 0.45), all = new Group(), body = seal(); scene.environment = roomLight(); scene.environmentIntensity = 1; scene.add(all); body.scale.setScalar(R);
  const shade = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shadeTex(), transparent: true, depthWrite: false })), ink = new InstancedMesh(new CircleGeometry(1, 10), new MeshBasicMaterial({ color: "#b33a2e", transparent: true }), DROPS); ink.frustumCulled = false; shade.renderOrder = -1; all.add(shade, ink, body);
  let hit = false, where = mid(), n = 0; // 畫布剛放進去的前幾格不重量（會逼整頁重排），之後才跟著捲動
  const pose = t => {
    if (n++ > 3) where = mid(); const [x, y] = where; all.position.set(x, y, 0);
    const d = c01(t / HIT), down = d * d * d, u = c01((t - LIFT) / (1 - LIFT)), up = u * u, press = t < HIT ? 0 : Math.sin(c01((t - HIT) / (LIFT - HIT)) * Math.PI), high = (1 - down) + up * 1.25;
    // 把手朝著你、斜斜往上：軸從畫面往外，按到的時候幾乎正對
    body.rotation.set(Math.PI / 2 - 0.42 - 0.35 * high, 0, -0.22 - 0.25 * up, "ZXY"); body.scale.set(R * (1 + 0.03 * press), R * (1 - 0.07 * press), R * (1 + 0.03 * press)); body.position.set(R * 1.6 * up, R * (1.1 * (1 - down) + 2.6 * up), R * 5.2 * high); body.visible = u < 0.98;
    if (t >= HIT && !hit) { hit = true; onHit(); }
    shade.scale.setScalar(R * (2.5 + 2.4 * high)); shade.position.set(R * (0.12 + 0.5 * high), -R * (0.14 + 0.5 * high), 0.5); shade.material.opacity = 0.75 * (1 - 0.75 * c01(high)) * easeOut(c01(t / 0.12)) * (1 - u);
    const q = c01((t - HIT) / 0.3); ink.material.opacity = 1 - q * q;
    for (let i = 0; i < DROPS; i++) { const a = i / DROPS * Math.PI * 2 + (i % 3) * 0.2, far = R * (1.02 + 0.34 * easeOut(q) * (0.4 + ((i * 5) % 7) / 7)); spot.position.set(Math.cos(a) * far, Math.sin(a) * far, 1); spot.scale.setScalar(q > 0 && q < 1 ? R * (0.02 + 0.018 * (i % 3)) : 0); spot.updateMatrix(); ink.setMatrixAt(i, spot.matrix); } ink.instanceMatrix.needsUpdate = true;
  };
  pose(0); S.show(host); const view = st.view;
  await st.run(SEAL_SEC, (e, t) => { if (S.gone() || st.view !== view || !el.isConnected) { S.end(); return; } pose(t); }, linear); S.end();
}
