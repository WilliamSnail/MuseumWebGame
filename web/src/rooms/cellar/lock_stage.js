// ================================================================
//  星盤鎖和銅門立體畫面共用的底（three.js，12-25）：借牌桌那張畫布（glTable）、石牆、燈、把框放滿。
//    lockStage({ see, tilt, at })  回傳 { scene, st, add…, move(框), end(), act(秒, fn) }。see：畫面最少要裝下多寬多高（東西的座標）；tilt：鏡頭往下看多少；at：看著哪壹點的高度
//  星盤在 lock_3d.js，銅門在 door_3d.js。只有用 import() 載入的檔可以 import 它。
// ================================================================
import { ACESFilmicToneMapping, DirectionalLight, ExtrudeGeometry, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from "three";
import { canvasOf, glTable, linear, seeded, texOf } from "../../fx/gl_stage.js";
import { roomLight } from "../../fx/gl_mats.js";
import { stillMotion } from "../../core/ui_dom.js";

const FAR = 15;
export const soft = t => t * t * (3 - 2 * t);
export const put = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
export const slab = (s, d, b = 0.02, seg = 48) => { const e = new ExtrudeGeometry(s, { depth: Math.max(0.001, d - b * 2), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: seg }); e.translate(0, 0, b); return e; }; // 背面在 z=0、往外長 d

// 舊石牆：大塊的石頭，壹排錯開半塊。兩張圖：顏色、凹凸
let wall = null;
export function stone(more = {}) {
  if (!wall) {
    const paint = bump => canvasOf(512, 512, (c, n) => {
      const r = seeded(77); c.fillStyle = bump ? "#222" : "#1b1512"; c.fillRect(0, 0, n, n);
      for (let row = 0; row < 4; row++) for (let i = -1; i < 3; i++) {
        const w = 256, x = i * w + (row % 2) * 128, y = row * 128, v = (row * 5 + ((i + 2) % 2) * 3 + row % 2) % 7, l = bump ? 140 + v * 9 : 52 + v * 4; c.fillStyle = bump ? `rgb(${l},${l},${l})` : `rgb(${l + 14},${l + 3},${l - 6})`; c.beginPath(); c.roundRect(x + 4, y + 4, w - 8, 120, 14); c.fill();
      }
      for (let i = 0; i < 3200; i++) { const s = 0.6 + r() * r() * 3.4; c.fillStyle = r() < 0.5 ? "#0000001c" : "#ffe8c80e"; c.beginPath(); c.arc(r() * n, r() * n, s, 0, 7); c.fill(); }
    });
    wall = { map: texOf(paint(false), true), bump: texOf(paint(true), true) };
  }
  const own = (t, k) => { const o = t.clone(); o.repeat.set(k, k); return o; };
  return new MeshStandardMaterial({ map: own(wall.map, 0.36), bumpMap: own(wall.bump, 0.36), bumpScale: 1.8, roughness: 0.95, envMapIntensity: 0.3, ...more });
}

export function lockStage({ see, tilt = 0, at = 0, exposure = 1.1 }) {
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(10, 1, 1, 60), sun = new DirectionalLight("#ffe6bf", 3.2), sky = new HemisphereLight("#ffeeda", "#3a2418", 0.9);
  scene.environment = roomLight(); scene.environmentIntensity = 0.7; scene.add(sky, sun, sun.target); sun.position.set(-3.4, 4.6, 6.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 });
  let host = null, W = 0, H = 0, turn = 0;
  const view = { draw(ren) { const old = ren.toneMapping, ex = ren.toneMappingExposure; ren.toneMapping = ACESFilmicToneMapping; ren.toneMappingExposure = me.exposure; ren.render(scene, cam); ren.toneMapping = old; ren.toneMappingExposure = ex; } }; // 別張桌子不用這個調色，畫完還回去
  const lay = () => {
    const a = W / H, hi = Math.max(see[1], see[0] / a); cam.fov = Math.atan(hi / 2 / FAR) * 360 / Math.PI; cam.aspect = a;
    cam.position.set(0, at - FAR * Math.sin(tilt), FAR * Math.cos(tilt)); cam.lookAt(0, at, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };
  const fit = () => { if (!host || st.view !== view) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; if (w !== W || h !== H || st.w !== w || st.h !== h) { W = w; H = h; lay(); st.size(w, h); } else st.kick(); };
  const eye = new ResizeObserver(fit), mine = () => st.view === view && !st.lost && st.canvas.isConnected;
  const drop = () => { turn++; if (host) { eye.unobserve(host); host.classList.remove("gl"); host = null; } };
  const me = {
    st, scene, cam, sun, sky, exposure, mine, onLost: null,
    move(el) { // 整張卡重畫時換到新的框；畫布還是同壹張，不會閃
      if (host !== el) { if (host) { eye.unobserve(host); host.classList.remove("gl"); } host = el; eye.observe(el); }
      if (st.view !== view) { st.stopJobs(); st.view = view; st.onLost = () => { drop(); st.canvas.remove(); if (me.onLost) me.onLost(); }; }
      if (st.canvas.parentNode !== el) el.prepend(st.canvas); el.classList.add("gl"); fit();
    },
    end() { drop(); if (st.view === view) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } },
    // 先準備好：畫法照真的在畫時的調色編（不壹樣的話等於沒編，第壹次動會頓 0.2 秒）、圖先傳給顯示卡
    async warm(more = []) {
      const { ren } = st, old = ren.toneMapping, pics = new Set(more); scene.traverse(o => [].concat(o.material || []).forEach(m => ["map", "bumpMap", "emissiveMap", "metalnessMap"].forEach(k => m[k] && pics.add(m[k]))));
      ren.toneMapping = ACESFilmicToneMapping; const p = ren.compileAsync(scene, cam); ren.toneMapping = old; await p; pics.forEach(t => ren.initTexture(t));
    },
    still() { turn++; }, // 直接擺好之前叫：還在演的那段不要再動
    // 演壹段。同時只有壹段算數：後來的開始，前面的就不再動。動畫減量、分頁藏著：直接到最後
    act(sec, f) { const my = ++turn; if (stillMotion() || document.hidden || !mine()) { f(1); st.kick(); return Promise.resolve(); } const from = performance.now(); return st.run(sec, t => { if (my !== turn) return; if (performance.now() - from > sec * 1500 + 300) { turn++; t = 1; } f(t); }, linear); }, // 慢的電腦超時：直接到最後的樣子
  };
  return me;
}
