// ================================================================
//  打牌拿到道具：這手演完以後，立體的道具從發牌那邊滑到桌子中間、轉壹圈，再飛進自己的道具那壹排（three.js，翊文 12-27）。只演給自己看
//    playGot(host, { kinds, spot, to, land, ok, done })  host 牌桌的框（.nb-surface）；kinds 拿到哪幾樣，壹次壹起演；spot { x, y, size } 停在哪裡轉（host 的座標）；ok() 還可不可以演；to(k) 飛到哪個元件（傳統版＝自己的籌碼）；land(k) 飛到了；回 { stop() }
//    begin() 開始演了；done(演了沒)  沒有顯示卡、畫布壹直在演別的：done(false)，外面只出字
//  隱形眼鏡、隱形藥水很少拿到：後面多壹圈光。造型跟用道具的時候同壹份（holdem_act_3d.js 的 ready），只能用 import() 載入
// ================================================================
import { Group, PlaneGeometry } from "three";
import { easeOut, glOverlay, gpuOk } from "../../fx/gl_stage.js";
import { glow, overlayScene, puffTex } from "../../fx/gl_props.js";
import { roomLight } from "../../fx/gl_mats.js";
import { ITEM_FIT, GLOW, inTurn, LIGHT, ready, settle } from "./holdem_act_3d.js";

const SEC = 1.6, WAIT = 1500, RARE = ["west", "ink"], TAU = Math.PI * 2;
const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), soft = x => x * x * (3 - 2 * x);
const mid = (el, box) => { const r = el.getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; };

export const gotReady = async kinds => { if (gpuOk()) for (const k of kinds) await ready(k); };
export function playGot(host, { kinds, spot, to, land = () => {}, ok = () => true, begin = () => {}, done = () => {} }) {
  let S = null, over = false, shown = false, props = [], start = 0;
  const end = () => { if (over) return; over = true; props.forEach(p => p.m.g.removeFromParent()); if (S) { S.st.canvas.classList.remove("hdi-top"); S.end(); } done(shown); };
  const late = () => over || document.hidden || !host.isConnected || !ok() || performance.now() - start > WAIT;
  if (!host || document.hidden || !gpuOk()) { end(); return { stop: end }; }
  inTurn(async () => {
    const made = []; for (const k of kinds) made.push({ k, m: await ready(k) });
    start = performance.now(); // 第壹次要做造型：做好才開始算等多久
    while (!late() && glOverlay().view) await new Promise(ok => setTimeout(ok, 100));
    if (late() || !(S = overlayScene(host, 0, 0, LIGHT))) { end(); return; }
    const box = host.getBoundingClientRect(), a = { x: box.width * 0.92, y: box.height * 0.05 }, size = spot.size, gap = size * 0.8, { scene, st } = S;
    scene.environment = roomLight(); scene.environmentIntensity = GLOW;
    props = made.map(({ k, m }, i) => { settle(k, m); const g = new Group(), ray = RARE.includes(k) ? glow(new PlaneGeometry(4.6, 4.6), puffTex(), "#ffe08a") : null; if (ray) { ray.position.z = -2; ray.material.depthTest = true; /* 光只在東西後面，不然東西會被洗白 */ ray.renderOrder = -1; g.add(ray); } g.add(m.g); scene.add(g); return { k, m, g, ray, x: spot.x + (i - (made.length - 1) / 2) * gap, y: spot.y, hit: false }; });
    const pose = t => props.forEach(p => {
      const goal = to(p.k), b = goal ? mid(goal, host.getBoundingClientRect()) : { x: p.x, y: p.y }, come = easeOut(span(t, 0, 0.26)), go = soft(span(t, 0.72, 0.97)), big = (0.3 + 0.7 * come) * (1 - 0.78 * go); // 桌子重畫會換元件：每次都重新找
      const x = a.x + (p.x - a.x) * come, y = a.y + (p.y - a.y) * come;
      p.g.position.set(x + (b.x - x) * go, -(y + (b.y - y) * go - Math.sin(Math.PI * go) * size * 0.2), 60); p.g.scale.setScalar(size / 2.3 * (ITEM_FIT[p.k] || 0.7) * big); p.g.rotation.y = TAU * soft(span(t, 0.16, 0.7));
      if (p.ray) { p.ray.rotation.y = -p.g.rotation.y; p.ray.material.opacity = 0.85 * come * (1 - go); }
      if (t >= 0.97 && !p.hit) { p.hit = true; land(p.k); }
    });
    pose(0); S.show(); st.canvas.classList.add("hdi-top"); shown = true; begin();
    const look = new MutationObserver(() => { if (!S.gone() && host.isConnected && !st.canvas.isConnected && st.view) S.show(); }); look.observe(host, { childList: true }); // 桌子重畫：畫布放回去
    await st.run(SEC, t => { if (!over && !S.gone()) pose(t); }, t => t); look.disconnect(); end();
  }, end);
  return { stop: end };
}
