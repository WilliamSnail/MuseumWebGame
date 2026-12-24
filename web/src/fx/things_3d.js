// ================================================================
//  拿到的東西，立體的（three.js，12-24）：每樣東西的造型和牠自己的動作。拆布包的演出（bundle_3d.js）用，以後點開來看也用這份。
//    makeThing(id)  沒有這樣東西回 null。回傳 { g 造型, r 半徑多大, sec 動作幾秒, act(0～1) 演到哪, still() 停著的樣子 }
//  id 跟道具（shared/cellar/items.js）、限定品（LIMITED_ITEMS）同壹個。大小隨便，用的人照 r 縮放。
//  造型跟平面小圖同壹份：小圖是照立體的東西拍下來的（美術輔助2 12-24 的造型）。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, CanvasTexture, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { canvasOf, easeOut, hop, texOf } from "./gl_stage.js";
import { mat } from "./gl_mats.js";

export const c01 = v => Math.max(0, Math.min(1, v)), span = (t, a, b) => c01((t - a) / (b - a));
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const lathe = pts => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 48), Q = Math.PI / 2;
function box(w, h, d, b = 0.02) { // 邊邊磨圓的方塊
  const r = 0.02, s = new Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const e = new ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 6 }); e.translate(0, 0, -(d - b * 2) / 2); return e;
}
const lit = (map, color) => { const m = new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }); return m; };

// ---------- 光照出去，旁邊多壹個很小的影子，馬上就不見 ----------
const coneTex = () => { const t = new CanvasTexture(canvasOf(8, 128, (c, w, h) => { const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "#fff0"); v.addColorStop(0.5, "#ffffff30"); v.addColorStop(1, "#ffffffb0"); c.fillStyle = v; c.fillRect(0, 0, w, h); })); return t; };
const roundTex = () => texOf(canvasOf(256, 256, c => { const v = c.createRadialGradient(128, 128, 8, 128, 128, 126); v.addColorStop(0, "#fff"); v.addColorStop(0.62, "#ffffffd8"); v.addColorStop(0.82, "#ffffff70"); v.addColorStop(1, "#fff0"); c.fillStyle = v; c.fillRect(0, 0, 256, 256); }));
const tinyTex = () => texOf(canvasOf(128, 160, c => { c.filter = "blur(2px)"; c.fillStyle = "#1a0f0a"; c.strokeStyle = "#1a0f0a"; c.lineCap = "round"; c.beginPath(); c.ellipse(66, 56, 38, 34, 0.12, 0, 7); c.fill(); c.beginPath(); c.ellipse(62, 100, 29, 34, 0, 0, 7); c.fill(); c.lineWidth = 13; [[50, 122, 44, 150], [74, 122, 80, 150], [38, 92, 18, 112], [88, 88, 108, 66]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }); })); // 頭大大的、短手短腳，壹隻手舉著
function torch() {
  const g = new Group(), tube = new Group(), body = mat("enamel", { color: "#4c7a66", rough: 0.35 }), metal = mat("brass", { color: "#d9b25a", rough: 0.25 }), rubber = mat("leather", { color: "#33302c", repeat: [6, 2] });
  add(tube, lathe([[0, -1.5], [0.2, -1.5], [0.27, -1.44], [0.27, -1.24], [0.25, -1.2]]), metal); add(tube, lathe([[0.25, -1.2], [0.25, 0.42]]), body); for (let i = 0; i < 9; i++) add(tube, new TorusGeometry(0.25, 0.026, 8, 36), rubber, 0, -1.02 + i * 0.1, 0, Q);
  add(tube, lathe([[0.25, 0.4], [0.3, 0.44], [0.3, 0.54], [0.26, 0.58], [0.34, 0.74], [0.5, 1.02], [0.5, 1.1]]), body); add(tube, lathe([[0.49, 1.06], [0.57, 1.08], [0.58, 1.3], [0.54, 1.34], [0.47, 1.34], [0.45, 1.24]]), metal); add(tube, new TorusGeometry(0.3, 0.03, 8, 36), metal, 0, 0.49, 0, Q);
  const cup = new MeshStandardMaterial({ color: "#ffe9a8", emissive: "#ffcf6a", emissiveIntensity: 0, metalness: 0.4, roughness: 0.3, side: DoubleSide }), bulb = new MeshBasicMaterial({ color: "#6b5a3a" });
  add(tube, lathe([[0.02, 1.02], [0.2, 1.06], [0.38, 1.17], [0.46, 1.28]]), cup); add(tube, new SphereGeometry(0.11, 20, 14), bulb, 0, 1.13, 0);
  const key = add(tube, box(0.13, 0.32, 0.08, 0.03), metal, 0, 0.18, 0.26), dot = add(tube, new SphereGeometry(0.05, 14, 10), new MeshStandardMaterial({ color: "#b3262e", roughness: 0.3 }), 0, 0.23, 0.31); add(tube, new TorusGeometry(0.1, 0.022, 8, 28), metal, 0, -1.58, 0);
  const cone = new Mesh(new CylinderGeometry(1.02, 0.46, 1.9, 40, 1, true), lit(coneTex(), "#ffe2a0")); cone.position.y = 2.2; cone.renderOrder = 4; tube.add(cone);
  tube.rotation.set(0.3, 0, -1.02, "ZXY"); g.add(tube);
  // 照到的那壹圈：不跟著東西轉，放在旁邊
  const side = new Group(), spot = new Mesh(new PlaneGeometry(2.1, 2.1), lit(roundTex(), "#ffdf9a")), tiny = new Mesh(new PlaneGeometry(0.72, 0.9), new MeshBasicMaterial({ map: tinyTex(), transparent: true, opacity: 0, depthWrite: false })); spot.renderOrder = 3; tiny.renderOrder = 6; tiny.position.z = 0.02;
  side.add(spot, tiny); side.position.set(2.02, 1.24, 0.2);
  const on = (v, beam) => { cup.emissiveIntensity = 0.85 * v; bulb.color.set("#6b5a3a").lerp(WHITE, v); cone.material.opacity = 0.5 * beam; spot.material.opacity = 0.85 * beam; key.position.y = 0.18 + 0.04 * v; dot.position.y = 0.23 + 0.04 * v; };
  return { g, side, shift: -0.5, r: 1.72, sec: 2.2, // shift：演的時候往旁邊讓多少（幾個 R），光才照得下
    act(t) {
      const f = t < 0.06 ? 0 : t < 0.1 ? 0.8 : t < 0.15 ? 0.1 : 1, off = 1 - span(t, 0.86, 1), beam = f * off; on(f, beam); // 先閃壹下才亮
      const up = easeOut(span(t, 0.34, 0.44)), gone = span(t, 0.7, 0.75); tiny.material.opacity = 0.86 * up * (1 - gone) * f; tiny.scale.set(1 - 0.1 * gone, (0.25 + 0.75 * up) * (1 + 0.05 * hop(span(t, 0.5, 0.58))), 1); tiny.rotation.z = 0.1 * Math.sin(span(t, 0.46, 0.68) * 12.6); // 冒出來、動壹下，被發現就不見
      tiny.position.set(0.1 + 0.5 * gone, -0.2 - 0.45 * (1 - tiny.scale.y), 0.02);
    },
    still() { on(1, 0); tiny.material.opacity = 0; } };
}
const WHITE = new MeshBasicMaterial({ color: "#fffdf0" }).color;

const MAKE = { torch };
export const hasThing = id => !!MAKE[id];
export const makeThing = id => (MAKE[id] ? MAKE[id]() : null);
