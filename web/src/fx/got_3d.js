// ================================================================
//  拿到東西的立體演出（three.js，12-24）：徽章是琺瑯獎章、配方是攤開的紙卷、新材料是裱框的樣子。
//    gotPlay(框, 東西們, 飛去哪個元件, 到了叫誰)  翻出來 → 停壹下讓人看 → 縮小飛走。全部 SEC 秒
//  什麼時候演、排隊在 core/ui_got.js。材質從 gl_mats.js。只能用 import() 載入。
// ================================================================
import { BoxGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, TorusGeometry } from "three";
import { itemHTML } from "../core/ui_core.js";
import { RECIPE_TEXT } from "../../../shared/core/systems_text.js";
import { canvasOf, dotTex, easeOut, freeAll, linear, loadImg, texOf } from "./gl_stage.js";
import { mat, matsReady, roomLight } from "./gl_mats.js";
import { glow, overlayScene, sparks } from "./gl_props.js";

export const SEC = 1.9, OUT = 0.26, GO = 0.66; // 前 26% 翻出來，66% 以後飛走
const INK = ["#1f7a4a", "#24508f", "#8c2430", "#5f348a", "#a8620f"], DOTS = 10;
const put = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
const pickInk = s => INK[[...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % INK.length]; // 同壹個徽章每次同壹個顏色

// ---------- 三種東西，大小都是半徑 1 左右 ----------
function medal(it) {
  const g = new Group(), gold = mat("brass"), face = mat("enamel", { color: pickInk(it.id) }), cloth = mat("velvet", { color: "#8c1f2b" }), s = new Shape();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.2 : 0.47; s[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); } s.closePath();
  const star = new ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
  [-1, 1].forEach(d => { put(g, new BoxGeometry(0.42, 1.05, 0.05), cloth, d * 0.25, -0.98, -0.05).rotation.z = d * 0.26; });
  put(g, new CylinderGeometry(0.86, 0.86, 0.16, 48), gold).rotation.x = Math.PI / 2; put(g, new TorusGeometry(0.84, 0.1, 12, 56), gold);
  [1, -1].forEach(d => { const f = put(g, new CylinderGeometry(0.73, 0.73, 0.03, 48), face, 0, 0, d * 0.085); f.rotation.x = Math.PI / 2; const o = put(g, star, gold, 0, 0, d * 0.1); if (d < 0) o.rotation.y = Math.PI; });
  g.position.y = 0.22; return { g };
}
const paperTex = name => texOf(canvasOf(384, 256, (c, w, h) => { c.fillStyle = "#f3e4c0"; c.fillRect(0, 0, w, h); c.strokeStyle = "#b98a4a"; c.lineWidth = 5; c.strokeRect(20, 18, w - 40, h - 36); c.fillStyle = "#4a2a14"; c.textAlign = "center"; c.textBaseline = "middle"; const n = String(name); c.font = `900 ${Math.min(70, Math.floor(300 / Math.max(1, n.length)))}px "Noto Serif TC", serif`; c.fillText(n, w / 2, h / 2 + 2); }));
function scroll(it) {
  const g = new Group(), t = (RECIPE_TEXT[it.id] || {}).name || it.name, sheet = put(g, new PlaneGeometry(2, 1.33), new MeshStandardMaterial({ map: paperTex(t), roughness: 0.9, side: DoubleSide })), rod = mat("wood"), cap = mat("brass");
  const ends = [-1, 1].map(d => { const r = new Group(); put(r, new CylinderGeometry(0.12, 0.12, 1.5, 20), mat("linen", { color: "#e8d3a2" })); put(r, new CylinderGeometry(0.07, 0.07, 1.8, 14), rod); [-1, 1].forEach(e => put(r, new CylinderGeometry(0.12, 0.12, 0.1, 18), cap, 0, e * 0.86)); g.add(r); return [r, d]; });
  return { g, open(k) { const w = 0.08 + 0.92 * k; sheet.scale.x = w; ends.forEach(([r, d]) => { r.position.set(d * w, 0, 0.05); r.rotation.y = d * (1 - k) * 9; }); } };
}
async function frame(it) {
  const im = await loadImg(itemHTML({ kind: "pepe", pick: Object.assign({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" }, { [it.cat]: it.name }) }, { noBg: it.cat !== "背景" }));
  const g = new Group(), wood = mat("wood"), gold = mat("brass"), tex = texOf(canvasOf(256, 256, c => { c.fillStyle = "#f4ead2"; c.fillRect(0, 0, 256, 256); if (im) c.drawImage(im, 12, 12, 232, 232); }));
  put(g, new BoxGeometry(1.62, 1.62, 0.1), wood); [1, -1].forEach(d => { const f = put(g, new PlaneGeometry(1.42, 1.42), new MeshStandardMaterial({ map: tex, roughness: 0.8 }), 0, 0, d * 0.055); if (d < 0) f.rotation.y = Math.PI; });
  [[0, 0.8, 1.78, 0.18], [0, -0.8, 1.78, 0.18], [0.8, 0, 0.18, 1.5], [-0.8, 0, 0.18, 1.5]].forEach(([x, y, w, h]) => put(g, new BoxGeometry(w, h, 0.22), gold, x, y)); return { g };
}
const MAKE = { badge: medal, recipe: scroll, unlock: frame };

// ---------- 演 ----------
export async function gotPlay(host, list, homeOf, landed) {
  await matsReady(); const things = await Promise.all(list.map(it => MAKE[it.kind](it))); if (!host.isConnected || document.querySelector(".gl-over")) { things.forEach(x => freeAll(x.g)); return; }
  const W = host.clientWidth, H = host.clientHeight, n = things.length, R = Math.min(92, W * (n > 1 ? 0.135 : 0.2), H * 0.14), ox = W / 2, oy = H * 0.36, S = overlayScene(host, ox, oy, { ambient: 0.8, sun: 1.9 }); if (!S) { things.forEach(x => freeAll(x.g)); return; }
  const { scene, st } = S; scene.environment = roomLight(); scene.environmentIntensity = 0.8;
  const dots = sparks(n * DOTS); scene.add(dots.mesh);
  const all = things.map((x, i) => {
    const o = new Group(), light = glow(new PlaneGeometry(1, 1), dotTex(), "#ffcf6a"), el = homeOf(list[i]), r = el && el.getBoundingClientRect(), at = [(i - (n - 1) / 2) * R * 2.5, 0]; light.material.depthTest = true; /* 被東西擋住，不然會把顏色洗淡 */ o.add(x.g); scene.add(light, o);
    return { x, o, light, el, at, to: r ? [r.left + r.width / 2 - ox, oy - r.top - r.height / 2] : [0, oy + R], off: i * 0.07, hit: false };
  });
  const c01 = v => Math.max(0, Math.min(1, v));
  const pose = t => {
    all.forEach((a, i) => {
      const u = c01((t - a.off) / (1 - (n - 1) * 0.07)), k = c01(u / OUT), pop = k < 1 ? easeOut(k) * (1 + 0.16 * Math.sin(k * Math.PI)) : 1, f = c01((u - GO) / (1 - GO)), go = f * f, still = c01((u - OUT) / (GO - OUT)), size = R * pop * (1 - 0.86 * go);
      a.o.visible = u > 0; a.o.scale.setScalar(Math.max(0.001, size));
      a.o.position.set(a.at[0] + (a.to[0] - a.at[0]) * go, a.at[1] + (a.to[1] - a.at[1]) * go + R * 0.9 * Math.sin(f * Math.PI) - R * 0.5 * (1 - easeOut(k)), 0);
      a.o.rotation.set(0.1 + 0.1 * Math.sin(still * 5), (1 - easeOut(k)) * -Math.PI * 3 + 0.42 * Math.sin(still * Math.PI * 2) + go * Math.PI * 2, 0); if (a.x.open) a.x.open(easeOut(c01((u - 0.12) / 0.24)) * (1 - 0.8 * go));
      const lit = c01(k * 1.5) * (1 - f); a.light.position.set(a.o.position.x, a.o.position.y, -R); a.light.scale.setScalar(R * (3.4 + 0.5 * Math.sin(u * 14))); a.light.material.opacity = 0.42 * lit;
      for (let j = 0; j < DOTS; j++) { const q = c01((u - OUT * 0.7) / 0.42), w = j / DOTS * Math.PI * 2 + i, d = R * (0.8 + 1.25 * easeOut(q)); dots.put(i * DOTS + j, a.at[0] + Math.cos(w) * d, a.at[1] + Math.sin(w) * d, 10, R * 0.2 * Math.sin(q * Math.PI), j % 2 ? "#fff1b8" : "#ffc247"); }
      if (u >= 0.985 && !a.hit) { a.hit = true; a.o.visible = false; landed(a.el); }
    });
    dots.done();
  };
  pose(0); S.show(host); const view = st.view, stop = () => S.gone() || st.view !== view; // 別人拿去用了（骰子開了）：馬上讓
  await st.run(SEC + (n - 1) * 0.12, (e, t) => { if (!stop()) pose(t); }, linear); S.end();
}
