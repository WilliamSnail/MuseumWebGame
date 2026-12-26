// ================================================================
//  德州賭神版：用道具的時候，座位前演壹小段（three.js，翊文 12-26）。東西從頭像冒出來、動壹下、縮回去，SEC 秒；自己戴眼鏡只演 QUICK 秒，後面還有顯影要看。不畫手和臉。
//    大小和位置（翊文 12-26 交代的美術統籌看過）：停在那個人的名牌上，不往桌子中間掉，不蓋到公共牌、自己的牌和籌碼
//    playItem(host, { k, from, mine, done })  host 牌桌的框（.nb-surface）；k 哪壹樣；from 那個人的座位；mine 是不是自己用的。回 { stop() }
//    prepItems()  賭神版的桌子打開以後叫壹次：趁空檔把每壹樣都準備好（包括全下的信封 letter），第壹次用才不會頓壹下
//  不能洩底，這裡先擋：隱形眼鏡、後悔眼鏡只演給自己看，不是自己用的直接 done()，什麼都不畫。
//    有框眼鏡不管看到的是不是真的，都是同壹段；變牌只有兩張牌背搓壹下，左右壹樣，看不出換哪壹張。所以真假、換哪張都不要傳進來。
//  不擋按鍵、不擋倒數。畫布正在演別的（發牌、搓牌、顯影）就等，等太久就不演了。沒有顯示卡：直接 done()。只能用 import() 載入。
// ================================================================
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { easeOut, glOverlay, gpuOk } from "../../fx/gl_stage.js";
import { overlayLights, overlayScene, puffTex } from "../../fx/gl_props.js";
import { makeItem, makeRub } from "./holdem_things_3d.js";

const SEC = 1.5, QUICK = 0.6, WAIT = 2500, SECRET = ["west", "regret"], TAU = Math.PI * 2;
const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), soft = x => x * x * (3 - 2 * x), hop = x => Math.sin(Math.PI * x);

// 每壹樣自己的動作：m 是造型（makeItem 回的那包），g 是外面那層，t 0～1
const ACT = {
  ring(m, g, t) { g.rotation.y = TAU * 3 * soft(span(t, 0.12, 0.86)); }, // 轉三圈
  choco({ parts: { bite } }, g, t) { // 往後扳、啪壹下掰斷，那壹塊往上被吃掉
    const bend = soft(span(t, 0.16, 0.36)), snap = span(t, 0.36, 0.44), off = soft(span(t, 0.38, 0.8)); g.rotation.z = 0.12 * bend - 0.3 * hop(snap); g.rotation.x = -0.25 * bend * (1 - snap);
    bite.position.set(0.55 * off, 0.75 * off, 0.7 * off); bite.rotation.set(0.5 * off, 0.7 * off, -0.9 * off); bite.scale.setScalar(1 - span(t, 0.62, 0.8));
  },
  us({ parts: { arms } }, g, t) { // 折著的鏡腳打開，轉正，往前推壹下＝戴上
    const open = soft(span(t, 0.14, 0.42)), on = soft(span(t, 0.4, 0.62)); arms.forEach((a, i) => { a.rotation.y = (i ? 1 : -1) * 1.5 * (1 - open); }); g.rotation.set(-0.2 * on, 0.45 * on, 0); g.position.y = 0.3 * on; g.scale.setScalar(1 + 0.16 * hop(span(t, 0.6, 0.84)));
  },
  swap({ parts: { cards: [a, b] } }, g, t) { // 兩張疊著來回搓：左右對稱
    const on = soft(span(t, 0.1, 0.24)) * (1 - soft(span(t, 0.76, 0.9))), rub = Math.sin(TAU * 2 * span(t, 0.2, 0.8)) * on; a.position.set(-0.42 + 0.34 * on, 0.26 * rub, -0.04); b.position.set(0.42 - 0.34 * on, -0.26 * rub, 0.04); a.rotation.z = 0.14 - 0.1 * on; b.rotation.z = -a.rotation.z;
  },
  west({ parts: { lid, discs } }, g, t) { // 盒子打開，兩片鏡片浮起來
    lid.rotation.x = -1.85 * soft(span(t, 0.12, 0.42)); const up = soft(span(t, 0.4, 0.78)); discs.forEach(d => { d.position.y = -0.17 + 0.8 * up; d.material.emissiveIntensity = 0.7 + 0.9 * up; });
  },
  letter({ parts: { note, flap, seal } }, g, t) { // 全下：紙滑進信封、蓋子蓋下、蓋上蠟封，往桌上壹拍
    const down = soft(span(t, 0.12, 0.34)), shut = soft(span(t, 0.32, 0.46)), stamp = span(t, 0.46, 0.56), pat = span(t, 0.6, 0.72); note.position.y = 0.62 * (1 - down); flap.rotation.x = Math.PI * 0.94 * (1 - shut);
    seal.visible = stamp > 0; seal.scale.setScalar(1 + 0.9 * (1 - stamp)); g.rotation.set(-0.12 - 0.42 * soft(pat), 0.28 * (1 - soft(pat)), -0.09); g.position.y = 0.16 * hop(pat); g.scale.setScalar(1 + 0.1 * hop(pat));
  },
  regret({ parts: { eyes } }, g, t) { // 拿起來看壹眼
    const up = soft(span(t, 0.12, 0.45)), look = hop(span(t, 0.45, 0.85)); g.rotation.set(-0.1 * up, 0.3 * up, 0.5 - 0.5 * up); eyes.forEach(e => { e.material.emissiveIntensity = 0.25 + 1.2 * look; });
  },
};
export const settle = (k, m) => { if (ACT[k]) ACT[k](m, new Group(), { us: 1, west: 0.4, letter: 1 }[k] || 0); }; // 零件放回拿著看的樣子：巧克力上次掰掉的那塊要接回去、鏡腳和盒子打開
export const LIGHT = { ambient: 0.75, sun: 2.4 }, GLOW = 0.75;
export const ITEM_FIT = { ring: 0.63, choco: 0.51, us: 0.7, swap: 0.73, west: 0.66, letter: 0.66, regret: 0.7 }; // 有的看起來比較大，調成差不多

// 做好的留著，下次直接用。準備的時候分好幾段，中間讓畫面動，不會頓在那裡
const kept = new Map(), rest = () => new Promise(ok => setTimeout(ok, 16));
export const ready = k => { if (!kept.has(k)) kept.set(k, make(k).catch(e => { kept.delete(k); throw e; })); return kept.get(k); };
async function make(k) {
  await matsReady(); const m = k === "swap" ? makeRub() : makeItem(k), { ren } = glOverlay(), scene = new Scene(), cam = new PerspectiveCamera(30, 1, 10, 3000), maps = new Set(); await rest();
  scene.add(...overlayLights(LIGHT.ambient, LIGHT.sun), m.g); scene.environment = roomLight(); scene.environmentIntensity = GLOW; await ren.compileAsync(scene, cam); await rest();
  m.g.traverse(o => { if (o.material) [o.material.map, o.material.bumpMap].forEach(t => t && maps.add(t)); }); for (const t of maps) { ren.initTexture(t); await rest(); }
  scene.remove(m.g); return m;
}
export async function prepItems() { if (gpuOk()) for (const k of Object.keys(ACT)) { try { await ready(k); } catch (e) { return; } await new Promise(ok => setTimeout(ok, 250)); } }

let turn = Promise.resolve(); // 壹個演完再下壹個
export const inTurn = (job, fail) => { turn = turn.then(job).catch(fail); };
export function playItem(host, { k, from, mine = false, done = () => {} }) {
  let S = null, m = null, over = false, start = performance.now();
  const end = () => { if (over) return; over = true; if (m) m.g.removeFromParent(); if (S) S.end(); // 造型先拿下來，才不會跟著丟掉
    done(); };
  if (!host || !from || !ACT[k] || (SECRET.includes(k) && !mine) || document.hidden || !gpuOk()) { end(); return { stop: end }; }
  const box = host.getBoundingClientRect(), r = (from.querySelector(".seats-face") || from).getBoundingClientRect(), at = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; // 從頭像出來，才看得出是誰用的。先記位置：桌子重畫會把座位換掉
  const late = () => over || document.hidden || !host.isConnected || performance.now() - start > WAIT;
  turn = turn.then(async () => {
    m = await ready(k); while (!late() && glOverlay().view) await new Promise(ok => setTimeout(ok, 120)); if (late() || !(S = overlayScene(host, 0, 0, LIGHT))) { end(); return; }
    const { scene, st } = S, size = Math.min(150, box.width * 0.3, box.height * 0.26), inner = new Group(), all = new Group(), dark = new Mesh(new PlaneGeometry(3.4, 3.4), new MeshBasicMaterial({ map: puffTex(), color: "#000000", transparent: true, opacity: 0, depthWrite: false }));
    scene.environment = roomLight(); scene.environmentIntensity = GLOW; dark.position.set(0.08, -0.2, -2); dark.renderOrder = -1; inner.add(m.g); all.add(dark, inner); scene.add(all);
    const small = mine && box.width < 700 ? 0.8 : 1, side = mine ? [0.2, 0.22] : k === "letter" ? [0.36, 0.2] : [0, 0], edge = size * (mine || k === "letter" ? 0.26 : 0.4), inside = (v, max) => Math.max(edge, Math.min(max - edge, v)), to = { x: inside(at.x - side[0] * size, box.width), y: inside(at.y - side[1] * size, box.height) }; // 自己的往左上挪，手機再小壹點：看得到剩多少籌碼。別人的信封也往左上挪：看得到是誰全下
    const pose = t => { const on = easeOut(span(t, 0, 0.16)) * (1 - soft(span(t, 0.88, 1))); ACT[k](m, inner, t); all.position.set(at.x + (to.x - at.x) * on, -(at.y + (to.y - at.y) * on), 60); all.scale.setScalar(Math.max(0.001, size / 2.3 * (ITEM_FIT[k] || 1) * small * on)); dark.material.opacity = 0.6 * on; };
    pose(0); S.show(); const look = new MutationObserver(() => { if (!S.gone() && host.isConnected && !st.canvas.isConnected && st.view) S.show(); }); look.observe(host, { childList: true }); // 桌子重畫：畫布放回去
    await st.run(mine && (k === "us" || k === "west") ? QUICK : SEC, t => { if (!over && !S.gone()) pose(t); }, t => t); look.disconnect(); end();
  }).catch(end);
  return { stop: end };
}
