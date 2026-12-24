// ================================================================
//  立體演出的共用零件（three.js，12-23）：疊在畫面上的場景、光束、煙、光圈、光點。手作坊的揭曉、融合室的融合都用這份。
//    overlayScene(host, x, y)  座標 1 ＝ 1 像素，原點在 host 左上角（含框線）往右 x、往下 y，x 往右、y 往上、z 往外；.show() 放上畫布（換框、變大小再叫壹次），.end() 收掉
//    glow()  會發光的面；sparks(n)  壹堆光點，壹次畫完（.put 放壹顆）
//  只有用 import() 載入的檔可以 import 它（three.js 不能跟著首頁壹起下載）。
// ================================================================
import { AdditiveBlending, AmbientLight, Color, DirectionalLight, DoubleSide, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { canvasOf, dotTex, freeAll, glOverlay, texOf } from "./gl_stage.js";

const DIST = 900; // 鏡頭離原點那壹面多遠（像素）
export const puffTex = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "#ffffffb0"); r.addColorStop(0.5, "#ffffff50"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
export const beamTex = () => texOf(canvasOf(256, 256, g => { const v = g.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, "#fff"); v.addColorStop(1, "#fff3"); g.fillStyle = v; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = "destination-in"; const s = g.createLinearGradient(0, 0, 256, 0); s.addColorStop(0, "#0000"); s.addColorStop(0.5, "#000"); s.addColorStop(1, "#0000"); g.fillStyle = s; g.fillRect(0, 0, 256, 256); }));
export const glow = (geo, map, color) => new Mesh(geo, new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: DoubleSide, blending: AdditiveBlending }));

export const overlayLights = (ambient = 1.5, sun = 2.6) => { const lamp = new DirectionalLight("#fff6e0", sun); lamp.position.set(-200, 400, 500); return [new AmbientLight("#ffe9cf", ambient), lamp]; }; // 先準備畫法的時候也要放這兩盞：燈的種類不壹樣，編出來的畫法就不壹樣
export function overlayScene(host, x, y, { ambient = 1.5, sun = 2.6 } = {}) {
  if (host.clientWidth < 40 || host.clientHeight < 40) return null;
  const st = glOverlay(), scene = new Scene(), cam = new PerspectiveCamera(30, 1, 10, 3000);
  scene.add(...overlayLights(ambient, sun));
  const view = { draw(ren) { ren.render(scene, cam); } }; let gone = false;
  const me = {
    st, scene, cam, W: 0, H: 0, gone: () => gone,
    // 換到哪個框（桌子重畫會換成新的元件）、框變大變小，再叫壹次就好
    show(to = host) {
      host = to; const W = me.W = host.clientWidth, H = me.H = host.clientHeight, ox = x - host.clientLeft, oy = y - host.clientTop; // 畫布貼在框線裡面
      cam.fov = 2 * Math.atan(H / 2 / DIST) * 180 / Math.PI; cam.aspect = W / H; cam.position.set(W / 2 - ox, oy - H / 2, DIST); cam.updateProjectionMatrix();
      st.live(null); if (st.w !== W || st.h !== H || !st.canvas.isConnected) st.size(W, H); st.view = view; st.onLost = me.end; host.append(st.canvas);
    },
    end() { if (gone) return; gone = true; if (st.view === view) { st.view = null; st.canvas.remove(); } freeAll(scene); },
  };
  return me;
}

const spot = new Object3D(), tint = new Color(), black = new Color("#000");
// 光點：每顆自己的位置、大小、顏色、亮度（0～1）
export function sparks(n) {
  const m = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: dotTex(), transparent: true, depthWrite: false, blending: AdditiveBlending }), n); m.frustumCulled = false; m.renderOrder = 5;
  for (let i = 0; i < n; i++) m.setColorAt(i, black);
  return {
    mesh: m, n,
    put(i, x, y, z, size, color, bright = 1) { spot.position.set(x, y, z); spot.scale.setScalar(Math.max(0, size)); spot.updateMatrix(); m.setMatrixAt(i, spot.matrix); m.setColorAt(i, tint.set(color).multiplyScalar(Math.max(0, bright))); },
    done() { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; },
  };
}
