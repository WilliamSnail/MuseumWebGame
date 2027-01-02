// ================================================================
//  德州賭神版：用道具的時候，座位前演壹小段（three.js，翊文 12-26）。東西從頭像冒出來、動壹下、縮回去，SEC 秒；自己戴眼鏡只演 QUICK 秒，後面還有顯影要看。不畫手和臉。
//    大小和位置（翊文 12-26 交代的美術統籌看過）：停在那個人的名牌上，不往桌子中間掉，不蓋到公共牌、自己的牌和籌碼
//    playItem(host, { k, from, mine, done })  host 牌桌的框（.nb-surface）；k 哪壹樣；from 那個人的座位；mine 是不是自己用的。回 { stop() }
//      戒指 k 是 "ring-款式"。手錶是抬手看錶：袖子從名牌邊伸出來、停壹下、收回去，演 LOOK_SEC 秒。手往桌子中間伸；自己的往沒有牌的那邊伸，不蓋到牌
//      also 還戴著的另壹樣（跟 k 壹樣的寫法），沒有就不給：戒指和手錶都戴著，兩樣都在同壹隻手上。看錶的時候手指上有戒指；轉戒指的時候戒指從手指上飄起來轉三圈、再套回去，演 RING_SEC 秒
//      元宇宙眼鏡 k 是 "meta"：打開鏡腳、戴上、整副亮起來、鏡片上的聲音條跳兩下。全桌看到的都壹樣，看不出問了什麼，所以問哪壹樣不要傳進來
//    bothWorn(k, also)  兩樣都戴的那隻手叫什麼名字，給 prepItems 用；不是壹個戒指壹個手錶就是 ""
//    prepItems([還要準備的：戴著的戒指、開了才有的收音機 "radio"、元宇宙眼鏡 "meta"])  賭神版的桌子打開以後叫壹次：趁空檔把每壹樣都準備好（包括全下的信封 letter），第壹次用才不會頓壹下
//  不能洩底，這裡先擋：隱形眼鏡、後悔眼鏡只演給自己看，不是自己用的直接 done()，什麼都不畫。
//    有框眼鏡不管看到的是不是真的，都是同壹段；變牌只有兩張牌背搓壹下，左右壹樣，看不出換哪壹張。所以真假、換哪張都不要傳進來。
//  不擋按鍵、不擋倒數。畫布正在演別的（發牌、搓牌、顯影）就等，等太久就不演了。沒有顯示卡：直接 done()。只能用 import() 載入。
// ================================================================
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { easeOut, glOverlay, gpuOk } from "../../fx/gl_stage.js";
import { overlayLights, overlayScene, puffTex } from "../../fx/gl_props.js";
import { isWatch } from "./holdem_rings_3d.js";
import { makeItem, makeRub, watchArm } from "./holdem_things_3d.js";

const SEC = 1.5, LOOK_SEC = 1.7, RING_SEC = 2.1, QUICK = 0.6, WAIT = 2500, SECRET = ["west", "regret"], TAU = Math.PI * 2;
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
  letter({ parts: { note, flap, seal, mark } }, g, t) { // 全下：紙滑進信封、蓋子蓋下、蓋上蠟封，往桌上壹拍、蓋出「全下」兩個字，停到收走
    const down = soft(span(t, 0.08, 0.26)), shut = soft(span(t, 0.24, 0.36)), stamp = span(t, 0.34, 0.42), pat = span(t, 0.42, 0.54), word = span(t, 0.46, 0.56); note.position.y = 0.62 * (1 - down); flap.rotation.x = Math.PI * 0.94 * (1 - shut);
    seal.visible = stamp > 0; seal.scale.setScalar(1 + 0.9 * (1 - stamp)); g.rotation.set(-0.12 - 0.42 * soft(pat), 0.28 * (1 - soft(pat)), -0.09); g.position.y = 0.16 * hop(pat); g.scale.setScalar(1 + 0.1 * hop(pat));
    mark.visible = word > 0; mark.scale.setScalar(1 + 0.4 * (1 - soft(word))); mark.quaternion.copy(g.quaternion).invert(); mark.rotateZ(0.07); // 字轉回來正對玩家
  },
  radio({ parts: { cone, needle, notes } }, g, t) { // 針轉過去、喇叭震兩下，每震壹下冒音符
    const a = hop(span(t, 0.24, 0.42)), b = hop(span(t, 0.46, 0.64)), beat = a + b; needle.rotation.z = 0.5 - 1 * soft(span(t, 0.1, 0.28)); cone.scale.set(1 + 0.1 * beat, 1 + 0.1 * beat, 1 + 1.6 * beat); g.scale.set(1 + 0.06 * beat, 1 - 0.03 * a + 0.06 * b, 1); g.rotation.z = 0.07 * (a - b);
    notes.forEach((n, i) => { const k = span(t, [0.28, 0.42, 0.52][i], [0.74, 0.86, 0.92][i]), up = easeOut(k); n.position.set(-0.38 + [-0.75, 0.1, 0.95][i] * up + 0.08 * Math.sin(k * 9 + i), 0.1 + [1, 1.35, 1.05][i] * up, 0.4 + 0.3 * up); n.rotation.z = 0.25 * Math.sin(k * 7 + i * 2); n.scale.setScalar(Math.max(0.0001, 1.15 * Math.min(1, k * 5) * (1 - soft(span(k, 0.75, 1))))); });
  },
  meta({ parts: { arms, light, talk } }, g, t) { // 折著的鏡腳打開、轉正往前推＝戴上，接著整副亮起來
    const open = soft(span(t, 0.1, 0.32)), on = soft(span(t, 0.3, 0.48)), lit = span(t, 0.46, 0.6); arms.forEach((a, i) => { a.rotation.y = (i ? 1 : -1) * 1.5 * (1 - open); });
    g.rotation.set(-0.1 * on, 0.36 * on, 0); g.position.y = 0.22 * on; g.scale.setScalar(1 + 0.1 * hop(span(t, 0.46, 0.68))); light(soft(lit)); talk(lit < 1 ? null : t * SEC);
  },
  regret({ parts: { eyes } }, g, t) { // 拿起來看壹眼
    const up = soft(span(t, 0.12, 0.45)), look = hop(span(t, 0.45, 0.85)); g.rotation.set(-0.1 * up, 0.3 * up, 0.5 - 0.5 * up); eyes.forEach(e => { e.material.emissiveIntensity = 0.25 + 1.2 * look; });
  },
};
const watchOf = k => (k.startsWith("ring-") && isWatch(k.slice(5)) ? k.slice(5) : ""), actOf = k => ACT[k] || (k.startsWith("ring-") ? ACT.ring : null);
const isRing = k => k === "ring" || (k.startsWith("ring-") && !watchOf(k));
export const bothWorn = (k, also) => (!also ? "" : watchOf(k) && isRing(also) ? k + "+" + also : isRing(k) && watchOf(also) ? also + "+" + k : "");
export const settle = (k, m) => { if (ACT[k]) ACT[k](m, new Group(), { us: 1, west: 0.4, letter: 1, meta: 1 }[k] || 0); }; // 零件放回拿著看的樣子：朱古力上次掰掉的那塊要接回去、鏡腳和盒子打開
export const LIGHT = { ambient: 0.75, sun: 2.4 }, GLOW = 0.75;
export const ITEM_FIT = { ring: 0.63, choco: 0.51, us: 0.7, swap: 0.73, west: 0.66, letter: 0.66, regret: 0.7, radio: 0.62, meta: 0.68 }; // 有的看起來比較大，調成差不多

// 做好的留著，下次直接用。準備的時候分好幾段，中間讓畫面動，不會頓在那裡
const kept = new Map(), rest = () => new Promise(ok => setTimeout(ok, 16));
export const ready = k => { if (!kept.has(k)) kept.set(k, make(k).catch(e => { kept.delete(k); throw e; })); return kept.get(k); };
async function make(k) {
  const [one, ring] = k.split("+"), arm = watchOf(one); await matsReady(); if (arm) glOverlay().ren.localClippingEnabled = true; const m = k === "swap" ? makeRub() : arm ? watchArm(arm, ring) : makeItem(k), { ren } = glOverlay(), scene = new Scene(), cam = new PerspectiveCamera(30, 1, 10, 3000), maps = new Set(); if (!m) throw new Error("沒有這款 " + k); if (m.parts.wait) await m.parts.wait; await rest();
  scene.add(...overlayLights(LIGHT.ambient, LIGHT.sun), m.g); scene.environment = roomLight(); scene.environmentIntensity = GLOW; await ren.compileAsync(scene, cam); await rest();
  m.g.traverse(o => { if (o.material) [o.material.map, o.material.bumpMap].forEach(t => t && maps.add(t)); }); for (const t of maps) { ren.initTexture(t); await rest(); }
  scene.remove(m.g); return m;
}
export async function prepItems(more = []) { const both = more.map(k => bothWorn(k, more.find(x => bothWorn(k, x)))).find(Boolean); if (both) more = [both, ...more.filter(k => !both.split("+").includes(k))]; /* 兩樣都戴：只準備那壹隻手 */ if (gpuOk()) for (const k of new Set([...Object.keys(ACT).filter(x => x !== "radio" && x !== "meta" && !(both && x === "ring")), ...more])) { try { await ready(k); } catch (e) { return; } await new Promise(ok => setTimeout(ok, 250)); } }

// 抬手看錶。平的那壹面朝鏡頭，袖口貼著名牌的邊切掉，像從名牌後面伸出來
const ARM = 3.2, HALF = 1; // 從切掉的地方到指尖、手的上下壹半，都是造型的單位
// 手機很擠：在名牌附近找壹個不蓋到字和牌的地方。不能蓋：要跟多少那行、底池、名牌的籌碼、所有的牌、下注的鍵；名字、這輪下的籌碼盡量不蓋（美術統籌 12-27）
const TALL = [1.55, 0.7], KEEP = ".hd-pot > span, .seats-line, .cas-card, .btn, .hd-left", RATHER = ".seats-face, .seats-name, .blackjack-spot, .hd-last, .seats-bub";
export function clearSpot(p, full, wide, keep, rather) { // p 名牌、keep 和 rather 是壹塊塊 { l, r, t, b }，都從桌子的左上角算。回手往哪邊、多大、袖口切在哪、手腕多高
  const over = (l, a, b, c, d) => l.reduce((n, q) => n + Math.max(0, Math.min(b, q.r + 2) - Math.max(a, q.l - 2)) * Math.max(0, Math.min(d, q.b + 1) - Math.max(c, q.t - 1)), 0); let best = null;
  for (const k of [1, 0.88, 0.76]) for (const side of [1, -1]) for (let back = 0; back <= p.r - p.l - 8; back += 8) for (let off = -110; off <= 78; off += 3) {
    const s = full * k, x0 = side > 0 ? p.r - 2 - back : p.l + 2 + back, a = side > 0 ? x0 : x0 - ARM * s, b = a + ARM * s, y = p.y + off, c = y - TALL[0] * s, d = y + TALL[1] * s; if (a < 4 || b > wide - 4 || c < 4 || c > p.b + 6 || d < p.t - 6) continue; /* 要貼著自己的名牌，才看得出是誰的手 */
    const cost = over(keep, a, b, c, d) * 100 + over(rather, a, b, c, d) * 2 + Math.abs(off) * 6 + back * 3 + (1 - k) * 1500 + (side > 0 === (p.l + p.r) / 2 < wide / 2 ? 0 : 450); if (!best || cost < best.cost) best = { cost, side, s, x0, y }; // 最後那項：往桌子中間伸比較好看
  }
  return best;
}
// 手伸著的時候翻了新的公共牌：cards 是桌上每張公共牌的框，had 是手伸出來的時候幾張，hand 是手佔的地方。新的那張被手蓋到就要先收手
export const inTheWay = (cards, had, hand) => cards.slice(had).some(q => q.r > hand.l && q.l < hand.r && q.b > hand.t && q.t < hand.b);
const AWAY = 0.15; // 先收手的時候幾秒收完
async function lookAtWatch(S, m, { host, from, mine, box, spin }, over) { // spin：轉的是戒指，不是看錶
  const { scene, st } = S, name = (from.querySelector(".seats-plate") || from).getBoundingClientRect(), p = { l: name.left - box.left, r: name.right - box.left, y: name.top - box.top + name.height * 0.55, t: name.top - box.top, b: name.bottom - box.top };
  // 往桌子中間伸；自己的看哪邊沒有自己的牌
  const cards = mine ? [...from.querySelectorAll(".cas-card")].map(c => c.getBoundingClientRect()) : [], block = cards.length ? { l: Math.min(...cards.map(c => c.left)) - box.left, r: Math.max(...cards.map(c => c.right)) - box.left } : null, mid = (p.l + p.r) / 2;
  let side = block ? ((block.l + block.r) / 2 > mid ? -1 : 1) : mid < box.width / 2 ? 1 : -1, edge = side > 0 ? p.r - 2 : p.l + 2, room = side > 0 ? box.width - edge - 6 : edge - 6, size = Math.min(150, box.width * 0.3, box.height * 0.26), full = size / 2.3 * (box.width < 700 ? 0.66 : 0.74) * (mine ? 1 : 0.85), s = Math.min(full, Math.max(full * 0.72, room / ARM));
  const tight = block && ARM * s > room + 4; if (tight) side = 1; // 手機上自己的名牌旁邊沒有位子：改從名牌上方往右伸，走在自己的牌上面
  const back = Math.max(0, ARM * s - room); let x0 = tight ? p.l + 6 : edge - side * back, y = tight ? Math.min(name.top, ...cards.map(c => c.top)) - box.top - 0.74 * s : Math.max(HALF * s + 4, Math.min(box.height - HALF * s - 4, p.y)); // 位子不夠：袖口往名牌裡面縮，指尖不會出畫面
  if (box.width < 700) { const at = q => [...host.querySelectorAll(q)].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => ({ l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top })), hint = at(".hd-hint > *"), spot = clearSpot(p, full, box.width, [...(hint.length ? hint : at(".hd-hint")), ...at(KEEP)], at(RATHER)); if (spot) ({ side, s, x0, y } = spot); }
  const all = new Group(), dark = new Mesh(new PlaneGeometry(4.4, 3), new MeshBasicMaterial({ map: puffTex(), color: "#000000", transparent: true, opacity: 0, depthWrite: false })); dark.position.set(side * 0.5, 0, -2); dark.renderOrder = -1; all.add(dark, m.g); all.scale.setScalar(s); scene.add(all); scene.environment = roomLight(); scene.environmentIntensity = GLOW;
  const now = new Date(Date.now() + 8 * 3600000); m.parts.turn(side); m.parts.time(now.getUTCHours(), now.getUTCMinutes()); m.parts.cut.normal.set(side, 0, 0); m.parts.cut.constant = -side * x0; dark.material.clippingPlanes = [m.parts.cut]; // 指針是台灣現在的時間
  const pose = t => { const on = easeOut(span(t, 0, 0.2)) * (1 - soft(span(t, 0.8, 1))); all.position.set(x0 + side * s * (0.95 - ARM * (1 - on)), -y, 60); m.g.rotation.z = side * (0.16 - 0.1 * soft(span(t, 0.16, 0.34))); m.g.rotation.x = -0.25 * (1 - soft(span(t, 0.14, 0.32))); m.parts.gears.forEach(g => { g.rotation.z = t * g.userData.speed; }); dark.material.opacity = 0.55 * on; if (m.parts.ring && spin) m.parts.ring(soft(span(t, 0.12, 0.3)) * (1 - soft(span(t, 0.68, 0.82))), TAU * 3 * soft(span(t, 0.18, 0.8))); };
  pose(0); S.show(); const watch = new MutationObserver(() => { if (!S.gone() && host.isConnected && !st.canvas.isConnected && st.view) S.show(); }); watch.observe(host, { childList: true });
  const sec = spin ? RING_SEC : LOOK_SEC, board = () => [...host.querySelectorAll(".hd-board .cas-card")].map(e => e.getBoundingClientRect()).map(q => ({ l: q.left - box.left, r: q.right - box.left, t: q.top - box.top, b: q.bottom - box.top })), had = board().length, hand = { l: side > 0 ? x0 : x0 - ARM * s, r: side > 0 ? x0 + ARM * s : x0, t: y - TALL[0] * s, b: y + TALL[1] * s }; host.dataset.armBox = [hand.l, hand.t, hand.r, hand.b].map(Math.round).join(","); let off = null; /* armBox：手佔哪裡，照相檢查（fx_shot.cjs）拿去對新翻的牌 */ // off：從第幾成開始收
  await new Promise(gone => { st.run(sec, t => {
    if (over() || S.gone()) return; if (off == null && t < 0.8 && inTheWay(board(), had, hand)) off = t;
    if (off == null) { pose(t); return; } const k = (t - off) * sec / AWAY; if (k >= 1) gone(); else pose(0.8 + 0.2 * k);
  }, t => t).then(gone); }); watch.disconnect();
}

let turn = Promise.resolve(); // 壹個演完再下壹個
export const inTurn = (job, fail) => { turn = turn.then(job).catch(fail); };
export function playItem(host, { k, also, from, mine = false, done = () => {} }) {
  let S = null, m = null, over = false, start = performance.now();
  const end = () => { if (over) return; over = true; if (m) m.g.removeFromParent(); if (S) S.end(); // 造型先拿下來，才不會跟著丟掉
    done(); };
  if (!host || !from || !actOf(k) || (SECRET.includes(k) && !mine) || document.hidden || !gpuOk()) { end(); return { stop: end }; }
  const box = host.getBoundingClientRect(), r = (from.querySelector(".seats-face") || from).getBoundingClientRect(), at = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; // 從頭像出來，才看得出是誰用的。先記位置：桌子重畫會把座位換掉
  const late = () => over || document.hidden || !host.isConnected || performance.now() - start > WAIT;
  turn = turn.then(async () => {
    const both = bothWorn(k, also); m = await ready(both || k); while (!late() && glOverlay().view) await new Promise(ok => setTimeout(ok, 120)); if (late() || !(S = overlayScene(host, 0, 0, LIGHT))) { end(); return; }
    if (both || watchOf(k)) { await lookAtWatch(S, m, { host, from, mine, box, spin: isRing(k) }, () => over); end(); return; }
    const { scene, st } = S, size = Math.min(150, box.width * 0.3, box.height * 0.26), inner = new Group(), all = new Group(), dark = new Mesh(new PlaneGeometry(3.4, 3.4), new MeshBasicMaterial({ map: puffTex(), color: "#000000", transparent: true, opacity: 0, depthWrite: false }));
    scene.environment = roomLight(); scene.environmentIntensity = GLOW; dark.position.set(0.08, -0.2, -2); dark.renderOrder = -1; inner.add(m.g); all.add(dark, inner); scene.add(all);
    const small = mine && box.width < 700 ? 0.8 : 1, side = k === "meta" ? (mine ? [0, 0.02] : [at.x > box.width / 2 ? -0.14 : 0.14, box.width < 700 ? -0.14 : 0.06]) /* 比別的寬：自己的戴在頭像上，不碰到隔壁的牌；別人的往桌邊挪，手機再往下，不蓋到底池和下注的字 */ : mine ? [0.2, k === "radio" ? 0.42 : 0.22] : k === "letter" ? (box.width < 700 ? [at.x > box.width / 2 ? -0.22 : 0.22, at.y < size * 0.8 ? 0 : 0.42] /* 手機：往桌邊、往上蓋，不蓋到底池；最上面那家沒地方往上，只往旁邊 */ : [0.36, 0.2]) : k === "radio" ? [0.36, 0.42] : [0, 0], edge = size * (k === "radio" ? 0.52 : k === "meta" ? (mine ? (box.width < 700 ? 0.31 : 0.4) : 0.46) : (mine && !k.startsWith("ring-")) || k === "letter" ? 0.26 : 0.4), inside = (v, max, e = edge) => Math.max(e, Math.min(max - e, v)), to = { x: inside(at.x - side[0] * size, box.width, k === "letter" ? size * 0.56 : edge) /* 「全下」的章比信封寬，放大那下也留在畫面裡 */, y: Math.max(k === "letter" ? size * 0.7 : 0, inside(at.y - side[1] * size, box.height, k === "letter" ? size * 0.46 : edge)) }; /* 章畫出來比信封中心高：最上面那家往下放 */ // 自己的往左上挪，手機再小壹點：看得到剩多少籌碼。別人的信封、收音機也往左上挪：看得到是誰
    const pose = t => { const on = easeOut(span(t, 0, 0.16)) * (1 - soft(span(t, 0.88, 1))); actOf(k)(m, inner, t); all.position.set(at.x + (to.x - at.x) * on, -(at.y + (to.y - at.y) * on), 60); all.scale.setScalar(Math.max(0.001, size / 2.3 * (ITEM_FIT[k] || (k.startsWith("ring-") ? ITEM_FIT.ring : 1)) * small * on)); dark.material.opacity = 0.6 * on; };
    pose(0); S.show(); const look = new MutationObserver(() => { if (!S.gone() && host.isConnected && !st.canvas.isConnected && st.view) S.show(); }); look.observe(host, { childList: true }); // 桌子重畫：畫布放回去
    await st.run(mine && (k === "us" || k === "west") ? QUICK : SEC, t => { if (!over && !S.gone()) pose(t); }, t => t); look.disconnect(); end();
  }).catch(end);
  return { stop: end };
}
