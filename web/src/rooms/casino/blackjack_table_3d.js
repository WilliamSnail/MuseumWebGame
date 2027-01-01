// ================================================================
//  21 點的立體牌桌（three.js，12-23，翊文：「整個牌桌都可以更有立體感，不一定要平面」）：坐在位子上斜斜看下去的壹張真的賭桌。
//    桌布、皮革扶手、銅釘、木頭桌面、發牌盒、莊家和你的籌碼、牌，全部是立體的；字和按鈕還是網頁元件，疊在上面。
//    每樣東西放哪裡都照網頁元件的位置換算到桌面上（at），所以版面、畫面大小改了，這裡不用跟著改。
//    多人的桌子（.seats，同桌 21 點）也是這壹支：桌子換成橢圓的，每個位子（.cas-seat）自己的牌、下注圈照各自的位置和大小放。
//    tableDrawn(桌子, 跳過)：桌子每次重畫完叫壹次，比對多了哪張牌、哪張掀開；桌子不在就給 null，整個收掉
//    tableChip(從, 到, 第幾色, 晚幾秒)：壹枚籌碼飛過去；tableWin(從, 到, 大獎)：贏了，籌碼噴出來再收進下注圈
//    德州也是這壹支：籌碼堆、拉桿、莊家鈕照網頁的標記放；下注、收進底池、贏家收走，是比重畫前後差在哪自己演的（casino_chip_moves.js，要標什麼寫在那裡）
//    tableWarm()：進館以後先把畫法編好、圖傳好（fx/gl_warm.js 叫），打開牌桌那壹下才不會等
//  材質從材料庫拿（fx/gl_mats.js），籌碼從 casino_chip_3d.js。要動才畫，停著不耗電。只能用 import() 載入；由 ui_casino_felt.js 的 flyCards 叫。只管演，不算規則。
// ================================================================
import { BackSide, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, ExtrudeGeometry, FrontSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, RingGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { canvasOf, easeOut, freeAll, glTable, hop, linear, seeded, texOf } from "../../fx/gl_stage.js";
import { mat } from "../../fx/gl_mats.js";
import { glow, sparks } from "../../fx/gl_props.js";
import { compare, readTable, smooth } from "./casino_cards_3d.js";
import { chipSet, THICK } from "./casino_chip_3d.js";
import { fallAt, fallSec, slot } from "./casino_chip_fall.js";
import { chipMoves, heapKey, parseChips, readChips, seatKey } from "./casino_chip_moves.js";
import { MARK, TALL, drawMark } from "./casino_mark.js";
import { rig } from "./casino_rig_3d.js";

const TILT = 0.66, FLY = 0.5, TURN = 0.62, GAP = 0.08, LEDGE = -8, RATIO = 1.4; // 斜多少（弧度）；飛壹張、掀壹張幾秒；同時好幾張差多少；木頭桌面比桌布低多少；牌的高是寬的幾倍
const SIN = Math.sin(TILT), COS = Math.cos(TILT), COLS = 10;
let T = null; // 現在這張桌子的場景

// ---------- 圖 ----------
const rugTex = () => { const t = texOf(canvasOf(128, 128, g => { g.fillStyle = "#2a0f12"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "#4a1d1c"; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 6); g.lineTo(122, 64); g.lineTo(64, 122); g.lineTo(6, 64); g.closePath(); g.stroke(); g.fillStyle = "#5a2a1f"; g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill(); }), true); t.repeat.set(12, 12); return t; };
// 牌背：酒紅底、菱格、中間壹顆徽章（圖只畫壹次）
let backPic = null;
export const backArt = () => backPic || (backPic = canvasOf(240, 336, g => {
  g.beginPath(); g.roundRect(0, 0, 240, 336, 20); g.clip(); g.fillStyle = "#fbf7ea"; g.fillRect(0, 0, 240, 336); g.save(); g.beginPath(); g.roundRect(14, 14, 212, 308, 10); g.clip(); g.fillStyle = "#7a1f28"; g.fillRect(0, 0, 240, 336);
  g.strokeStyle = "#c98a5a66"; g.lineWidth = 2; for (let i = -336; i < 576; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 336, 336); g.moveTo(i + 336, 0); g.lineTo(i, 336); g.stroke(); } g.fillStyle = "#e9c87766"; for (let y = 0; y <= 336; y += 24) for (let x = 0; x <= 240; x += 24) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); } g.restore();
  g.strokeStyle = "#e9c877"; g.lineWidth = 3; g.beginPath(); g.roundRect(22, 22, 196, 292, 7); g.stroke(); g.fillStyle = "#5c141c"; g.beginPath(); g.ellipse(120, 168, 48, 60, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#e9c877"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 64px Georgia, serif"; g.fillText("H", 120, 172);
}));
const backTex = () => texOf(backArt());
const slotTex = () => texOf(canvasOf(160, 224, g => { g.strokeStyle = "#fff3cf80"; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.roundRect(5, 5, 150, 214, 14); g.stroke(); g.fillStyle = "#00000018"; g.fill(); }));
const faceTex = (rank, suit, red, font) => texOf(canvasOf(240, 336, g => {
  g.beginPath(); g.roundRect(0, 0, 240, 336, 20); g.clip(); g.fillStyle = "#fbf7ea"; g.fillRect(0, 0, 240, 336); g.strokeStyle = "#c9bfa2"; g.lineWidth = 5; g.beginPath(); g.roundRect(0, 0, 240, 336, 20); g.stroke();
  g.fillStyle = red ? "#b3261e" : "#1b1b1b"; g.textBaseline = "middle"; g.textAlign = "center"; g.font = `800 ${rank.length > 1 ? 88 : 104}px Georgia, ${font}`; g.fillText(rank, 56, 60); g.font = `400 72px ${font}`; g.fillText(suit, 52, 142); g.font = `400 158px ${font}`; g.fillText(suit, 162, 246); // 左邊的小花色：牌疊起來也看得到
}));
const printTex = (font, tall) => { const [w, h] = tall ? TALL : MARK; return texOf(canvasOf(w, h, g => drawMark(g, font, tall))); }; // 桌布上印的標誌

// ---------- 座標 ----------
// 網頁上的壹點（桌子左上角算起）落在桌面的哪裡；z：離桌布多高。桌面座標：x 往右、y 往荷官那邊、z 往上，畫面正中間 1 單位＝1 像素
const at = (px, py, z = 0) => { const dx = px - T.W / 2, dy = T.H / 2 - py, vy = dy * COS + T.D * SIN, vz = dy * SIN - T.D * COS, t = (z - COS * T.D) / vz; return { x: dx * t, y: -SIN * T.D + vy * t, z }; };
const near = p => (T.D + p.y * SIN - p.z * COS) / T.D; // 這壹點的 1 像素是桌面的幾單位（遠的大）
const boxOf = el => { const a = T.canvas.getBoundingClientRect(), k = a.width ? T.canvas.clientWidth / a.width : 1, r = el.getBoundingClientRect(), x = (r.left - a.left) * k, y = (r.top - a.top) * k, w = r.width * k, h = r.height * k; return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 }; }; // k：視窗打開的動畫會整個縮放，量到的要還原
const spotOf = (el, z = 0) => { const b = boxOf(el); return at(b.cx, b.cy, z); };

// ---------- 開場、收場 ----------
let kept = null; // 先準備好的那壹組，留著不收：收掉的話顯示卡裡編好的畫法、傳好的圖也會跟著收
export async function* tableWarm() {
  if (kept) return; const st = glTable(), { scene, cam, lamp } = rig(), flat = new PlaneGeometry(10, 10), paper = side => mat("linen", { map: backTex(), side, alphaTest: 0.5 }), many = m => { const x = new InstancedMesh(flat, m, 1); x.setMatrixAt(0, new Object3D().matrix); return x; }, one = m => new Mesh(flat, m), chip = chipSet(); kept = scene; yield;
  cam.position.set(0, 0, 100); cam.lookAt(0, 0, 0); lamp.position.set(0, 0, 90);
  // 畫布上有人在用（st.view：21 點、德州、轉盤）也要繼續編，只是不畫。只看 T（21 點）的話，開轉盤時輪盤會被這裡擦掉（12-24）。
  // 以前壹打開就停，剩下的畫法等打到那裡才編，每種停 0.3～0.5 秒（12-24）
  // 桌上有的每壹種畫法各壹個；加了新的畫法要在這裡加（tools/dev/perf_gl.cjs 看打開時「編畫法」有沒有變多）
  for (const make of [() => one(mat("suits")), () => one(mat("leather")), () => one(mat("wood")), () => one(mat("velvet")), () => one(mat("brass")), () => many(mat("brass")), () => many(mat("linen")), () => one(mat("enamel")), () => one(mat("dark")), () => new Mesh(chip.disc, chip.mats(0)), () => new InstancedMesh(chip.disc, chip.mats(0), 1), () => one(paper(FrontSide)), () => one(paper(BackSide)), () => one(new MeshLambertMaterial({ map: slotTex(), transparent: true, depthWrite: false })), () => glow(flat, null, "#ffd768"), () => sparks(1).mesh]) {
    while (st.view && st.busy()) yield; // 發牌、按牌在演：先等它演完，不搶
    const m = make(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; yield; await st.ren.compileAsync(m, cam, scene); yield; if (st.view) { m.visible = false; scene.add(m); continue; } scene.children.forEach(x => { if (x.isMesh) x.visible = false; }); scene.add(m); st.ren.clear(); st.ren.render(scene, cam); yield;
  }
}
function open() {
  const st = glTable(), { scene, cam, lamp } = rig(), me = { st, canvas: st.canvas, scene, cam, lamp, W: 0, H: 0, D: 1, key: "", root: null, cards: new Map(), names: null, pile: [], landing: 0, mine: 0, busy: new Set(), chip: chipSet(), heaps: new Map(), slides: new Map(), spots: new Map(), held: new Map(), heldBets: new Map(), falling: new Map(), snap: null };
  for (const k of ["fixed", "props", "deck", "chips"]) scene.add(me[k] = new Group()); // fixed：桌子本身；props：圈、籌碼堆、發牌盒（每次重畫重放）；deck：牌；chips：在飛的籌碼
  me.view = { draw(ren) { cam.position.set(0, -SIN * me.D, COS * me.D); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); ren.render(scene, cam); } };
  me.watch = new ResizeObserver(() => { if (T === me && me.root && me.root.isConnected && (me.root.clientWidth !== me.W || me.root.clientHeight !== me.H)) { settle(); if (lay() !== false) paint(); } });
  me.pileWatch = new MutationObserver(list => { if (T !== me || !me.root.isConnected) return; list.forEach(x => { if (x.type === "attributes") (x.attributeName === "data-at" ? pullTo : showHeap)(x.target, true); }); if (list.some(x => x.type !== "attributes")) putPile(); st.kick(); });
  return me;
}
function close() {
  if (!T) return; const me = T; T = null; me.watch.disconnect(); me.pileWatch.disconnect(); if (me.st.view === me.view) { me.st.stopJobs(); me.st.view = null; me.canvas.remove(); } if (me.root) me.root.classList.remove("gl", "gl-wait");
  freeAll(me.scene); freeKeys(); me.chip.free(); if (me.print) me.print.dispose(); if (me.back) me.back.dispose();
}
const paint = () => { T.st.ren.clear(); T.view.draw(T.st.ren); }; // 馬上畫（畫布換到新的桌子上，等下壹格才畫會閃壹下）
const mark = () => { T.canvas.dataset.fly = String(T.busy.size); T.canvas.dataset.cards = String([...T.cards.values()].reduce((n, l) => n + l.length, 0)); }; // 檢查用：還有幾樣在動、桌上幾張牌
// 演壹段：fn(t 0～1)；收掉、跳過的時候 stop。done：落地
function play(sec, wait, fn, done) {
  const me = T, j = { dead: false, finish() { if (j.dead) return; j.dead = true; me.busy.delete(j); if (T === me) { done(); mark(); me.st.kick(); } } }; me.busy.add(j); mark(); // kick：落地才收的東西，要再畫壹次才會真的不見
  me.st.run(sec + wait, (_, k) => { if (j.dead || T !== me) return; const s = k * (sec + wait) - wait; if (s >= 0) fn(Math.min(1, s / sec)); }, linear).then(() => j.finish()); return j;
}
const settle = () => [...T.busy].forEach(j => j.finish()); // 全部馬上演完

// ---------- 桌子本身 ----------
const FELT = ".blackjack-felt, .seats-felt";
const KEY_COLORS = [[/取消|先不要/, "#3a241a"], [/停|蓋牌/, "#a32430"], [/半池|底池/, "#7a5a2a"], [/加注/, "#a8701a"], [/全下/, "#5e3386"]]; // 其他的（要牌、跟注、過牌）是綠的
const KEYS = ".blackjack-acts .btn, .blackjack-go .btn";
const pill = (w, h, r) => { const s = new Shape(), x = w / 2, y = h / 2; r = Math.max(1, r); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false); return s; }; // 圓角的長方形
function outline(a, top, side, front, r) { // 半圓的桌子：後面是直的、兩個圓角，前面是弧
  const s = new Shape(); s.moveTo(-a + r, top); s.absarc(-a + r, top - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-a, side); s.absellipse(0, side, a, side - front, Math.PI, Math.PI * 2, false); s.lineTo(a, top - r); s.absarc(a - r, top - r, r, 0, Math.PI / 2, false); s.closePath(); return s;
}
const oval = (a, top, front, r) => { const s = pill(a * 2, top - front, Math.min((top - front) / 2, r)), out = new Shape(); out.setFromPoints(s.getPoints(40).map(p => p.clone().setY(p.y + (top + front) / 2))); return out; }; // 多人的桌子：四個角都圓的長桌
function build() {
  const { W, H, D } = T, felt = boxOf(T.root.querySelector(FELT)), small = W < 500, r = small ? 8 : 14, g = T.fixed; while (g.children.length) freeAll(g.children[0]); freeKeys();
  const top = at(W / 2, felt.y + 14).y, front = at(W / 2, felt.y + felt.h + (small ? 1 : -r)).y, low = T.many ? at(felt.x + r, felt.y + felt.h * 0.5) : at(small ? 14 : 42, felt.y + felt.h * (small ? 0.86 : 0.74)), a = -low.x, side = T.many ? front + (top - front) * 0.35 : Math.min(low.y, front + a * 0.42), edge = d => T.many ? oval(a + d, top + d, front - d, (small ? 60 : 130) + d) : outline(a + d, top + d, side, front - d, 26 + d); T.felt = { a, top, front, side, r };
  const shade = (m, cast) => { m.receiveShadow = true; m.castShadow = !!cast; g.add(m); return m; };
  shade(new Mesh(new ShapeGeometry(edge(0), 48), mat("suits", { repeat: [1 / 300, 1 / 300] })));
  const ring = (d, z) => new CatmullRomCurve3(edge(d).getSpacedPoints(150).slice(0, -1).map(p => new Vector3(p.x, p.y, z)), true);
  const line = shade(new Mesh(new TubeGeometry(ring(small ? -5 : -8, 0), 260, small ? 0.9 : 1.4, 5, true), mat("brass", { repeat: [60, 1] }))); line.scale.z = 0.4;
  const pad = ring(r - 2, r * 0.35), long = pad.getLength(); shade(new Mesh(new TubeGeometry(pad, 300, r, 22, true), mat("leather", { repeat: [Math.round(long / 80), Math.max(1, Math.round(r * 6.28 / 80))] })), true); // 皮革扶手
  const sew = ring(r - 2 - r * 0.6, r * 0.35 + r * 0.8), many = Math.round(sew.getLength() / (small ? 6 : 9)), thread = shade(new InstancedMesh(new CapsuleGeometry(small ? 0.45 : 0.75, small ? 2.4 : 4, 2, 5), mat("linen", { color: "#e8c99a" }), many)), pin = new Object3D(); // 縫線
  for (let i = 0; i < many; i++) { const p = sew.getPointAt(i / many), d = sew.getTangentAt(i / many); pin.position.copy(p); pin.rotation.z = Math.atan2(d.y, d.x) - Math.PI / 2; pin.updateMatrix(); thread.setMatrixAt(i, pin.matrix); } thread.frustumCulled = false;
  const wide = a + r * 2 + (small ? 14 : 34), deep = at(W / 2, H + 80).y, slab = new Shape(); slab.moveTo(-wide + 30, top + r * 2 + 24); slab.absarc(-wide + 30, top + r * 2 - 6, 30, Math.PI / 2, Math.PI, false); slab.lineTo(-wide, deep); slab.lineTo(wide, deep); slab.absarc(wide - 30, top + r * 2 - 6, 30, 0, Math.PI / 2, false);
  const body = shade(new Mesh(new ExtrudeGeometry(slab, { depth: 40, bevelSize: 6, bevelThickness: 6, bevelSegments: 4, curveSegments: 16 }), mat("wood", { repeat: [1 / 460, 1 / 460] }))); body.position.z = LEDGE - 46;
  const nails = ring(r * 2 + (small ? 3 : 7), 0), n = Math.round(nails.getLength() / (small ? 16 : 24)), studs = shade(new InstancedMesh(new SphereGeometry(small ? 1.7 : 2.8, 8, 6), mat("brass"), n)), o = new Object3D(); nails.getSpacedPoints(n).slice(0, n).forEach((p, i) => { o.position.set(p.x, p.y, LEDGE + 0.5); o.updateMatrix(); studs.setMatrixAt(i, o.matrix); }); studs.frustumCulled = false;
  const rug = shade(new Mesh(new PlaneGeometry(W * 4, W * 4), mat("velvet", { map: rugTex(), color: "#a08a80", repeat: [30, 30] }))); rug.position.z = -340;
  T.lamp.position.set(-W * 0.22, top * 0.35, D * 0.95); T.lamp.target.position.set(0, (top + front) / 2 - 20, 0); T.lamp.angle = Math.atan(Math.max(W, H * 1.1) * 0.72 / (D * 0.95)); T.lamp.shadow.camera.near = D * 0.3; T.lamp.shadow.camera.far = D * 1.6;
}

// ---------- 籌碼 ----------
const stack = (...a) => T.chip.stack(...a);
const stand = (m, x, y, z) => { m.position.set(x, y, z + m.userData.lift); return m; };
const drop = m => { if (m.parent) m.parent.remove(m); if (m.userData.chips) m.children.forEach(x => x.dispose()); }; // 籌碼的形狀和顏色大家共用，拿掉就好，不要收掉

const ringsOf = () => [...T.root.querySelectorAll(".blackjack-ring")].filter(el => el.offsetWidth), myRing = () => T.root.querySelector(".me .blackjack-ring") || T.root.querySelector(".blackjack-ring");
// 每個下注圈裡的：照網頁那疊（.blackjack-disc）
function putPile() {
  T.pile.forEach(drop); T.pile = [];
  for (const ring of ringsOf()) { const b = boxOf(ring), p = at(b.cx, b.cy), r = b.w * 0.31 * near(p), mine = ring === myRing(), who = T.many ? seatKey(ring) : "", keep = T.heldBets.has(who) ? T.heldBets.get(who) : 99; T.spots.set("bet " + who, { x: p.x, y: p.y, z: 0, r });
  const discs = [...ring.querySelectorAll(".blackjack-disc")]; if (mine) T.mine = discs.length;
  discs.forEach((el, i, all) => { const [dx, dy, turn] = slot(i), m = stand(stack(+(/\bc(\d)/.exec(el.className) || [0, 0])[1], 1, r), p.x + dx * r, p.y + dy * r, i * r * THICK); m.rotation.z = turn; m.visible = i < keep && !(mine && i >= all.length - T.landing); T.props.add(m); T.pile.push(m); }); }
}
// 選到的那疊：底下壹圈亮的（.seats-heap.on）
const litTex = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 26, 64, 64, 63); r.addColorStop(0, "#ffe9a0"); r.addColorStop(0.45, "#ffd66ab0"); r.addColorStop(1, "#ffd66a00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
function lit(b, add) {
  const p = at(b.cx, b.y + b.h - b.w * 0.4), r = b.w / 2 * near(p), halo = add(new Mesh(new PlaneGeometry(r * 4.4, r * 4.4), new MeshBasicMaterial({ map: litTex(), transparent: true, depthWrite: false }))), ring = add(new Mesh(new TorusGeometry(r * 1.28, r * 0.07, 8, 56), mat("brass", { rough: 0.3 })));
  halo.position.set(p.x, p.y, 0.5); ring.position.set(p.x, p.y, 1);
}
// 拉桿：木頭上挖壹條溝、黃銅邊，拉的是壹枚籌碼（.seats-slide，data-at 0～1；是 <input type="range"> 就自己讀拉到哪）
const atOf = el => { const k = el.dataset.at != null ? +el.dataset.at : (el.value - el.min) / (el.max - el.min); return Math.min(1, Math.max(0, k || 0)); };
function slider(el, b, add) {
  const p = at(b.cx, b.cy, LEDGE), u = near(p), w = b.w * u, r = b.h * 0.5 * u, bar = (ww, hh, m, z) => { const x = add(new Mesh(new ShapeGeometry(pill(ww, hh, hh / 2), 12), m)); x.position.set(p.x, p.y, LEDGE + z); return x; };
  bar(w, r * 0.86, mat("brass", { rough: 0.34 }), 1.2); bar(w - r * 0.2, r * 0.62, mat("dark"), 1.5); const fill = bar(r, r * 0.4, mat("enamel", { color: "#c8962e", rough: 0.6 }), 1.8), knob = stand(stack(2, 2, r), p.x, p.y, LEDGE + 2); T.props.add(knob);
  T.slides.set(el, k => { const long = Math.max(r * 0.6, (w - r * 2) * k + r * 0.5); fill.geometry.dispose(); fill.geometry = new ShapeGeometry(pill(long, r * 0.4, r * 0.2), 12); fill.position.x = p.x - w / 2 + r * 0.12 + long / 2; knob.position.x = p.x - w / 2 + r + (w - r * 2) * k; }); pullTo(el);
}
function pullTo(el) { const go = T.slides.get(el); if (go) go(atOf(el)); } // 拉的時候只動那壹枚，桌子不用重畫
// 壹堆籌碼：三疊以內排壹列，多的往後再排壹列。more：比剛剛多出來的從上面掉下來
function heap(g, b, list, off, more, least) { // least：至少照幾疊的寬度算大小，只剩壹疊的時候才不會變超大
  const front = Math.ceil(list.length / 2), cols = list.length <= 3 ? list.length : front, r0 = b.w / Math.max(least, cols) / 2, rnd = seeded(list.length * 7 + list[0][0]), fall = [], pin = new Object3D();
  list.forEach(([c, n], i) => { const back = cols < list.length && i >= front, row = back ? i - front : i, inRow = back ? list.length - front : cols, p = at(b.cx + (row - (inRow - 1) / 2) * r0 * 2, b.y + b.h - r0 * (back ? 2.1 : 0.8)), r = r0 * 0.94 * near(p), had = more && more[i] && more[i][0] === c ? more[i][1] : more ? 0 : n; // 壹枚壹枚放，邊緣才不會壹樣齊
    const m = new InstancedMesh(T.chip.disc, T.chip.mats(c, 1, off), n), put = (k, x, y, z, a) => { pin.position.set(x, y, z); pin.rotation.z = a; pin.scale.set(r, r, r * THICK); pin.updateMatrix(); m.setMatrixAt(k, pin.matrix); }; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); // 壹疊壹次畫完：壹枚壹枚畫，壹格要畫六百多次（12-23）
    for (let k = 0; k < n; k++) { const spot = [p.x + (rnd() - 0.5) * r * 0.1, p.y + (rnd() - 0.5) * r * 0.1, (k + 0.5) * r * THICK, rnd() * 6]; put(k, ...spot); if (k >= had) fall.push(up => { const [x, y, z, a] = spot; put(k, x, y, z + up, a); m.instanceMatrix.needsUpdate = true; }); } });
  if (fall.length) play(0.18, 0, t => fall.forEach(fn => fn((1 - t * t) * 26)), () => fall.forEach(fn => fn(0)));
}
// 重放壹堆：T.held 裡有的，先照那個樣子放（籌碼還在半路，等落地才變多）
function showHeap(el, grow) {
  const key = heapKey(el) || el, b = boxOf(el), old = T.heaps.get(key); if (old) drop(old.g); T.heaps.delete(key); if (!el.isConnected || !b.w) return;
  const list = T.held.get(key) || (key === "pot" && T.snap && T.snap.win.length ? [] : parseChips(el.dataset.chips)), g = new Group(), p = at(b.cx, b.y + b.h - b.w * 0.3); g.userData.chips = true; T.props.add(g); T.heaps.set(key, { el, g, list });
  T.spots.set(key, { x: p.x, y: p.y, z: 0, r: Math.min(b.w / 4, 16) * near(p) }); if (list.length) heap(g, b, list, el.classList.contains("off"), grow && old ? old.list : null, /^lv/.test(key) ? 1 : 2);
}
const freshHeap = key => { const h = T.heaps.get(key); if (h) showHeap(h.el); };
const buttonTex = text => texOf(canvasOf(128, 128, g => { g.fillStyle = "#f6ecd2"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "#7a1f28"; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); g.fillStyle = "#7a1f28"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 66px Georgia, serif"; g.fillText(text, 64, 68); }));
function dealerButton(b, text, add) {
  const p = at(b.cx, b.cy), r = b.w / 2 * near(p), tall = r * 0.34, body = new CylinderGeometry(r, r, tall, 40), face = new CircleGeometry(r * 0.9, 40), m = add(new Mesh(body, mat("enamel", { color: "#f2e6c8", rough: 0.7 }))), top = add(new Mesh(face, new MeshLambertMaterial({ map: buttonTex(text) }))), rim = add(new Mesh(new TorusGeometry(r * 0.95, r * 0.07, 8, 40), mat("brass", { rough: 0.38 })));
  body.rotateX(Math.PI / 2); m.position.set(p.x, p.y, tall / 2); m.castShadow = true; top.position.set(p.x, p.y, tall + 0.3); rim.position.set(p.x, p.y, tall);
}
// 按鍵的形狀：桌子每次重畫都會重放，同樣大小的就用做過的（手機上重做壹次要幾十毫秒，12-24）；桌子大小變了、離開牌桌才收
const keyShapes = new Map(), freeKeys = () => { keyShapes.forEach(x => x.dispose()); keyShapes.clear(); };
function keyShape(w, h, r, deep, bev) {
  const id = [w, h, r, deep, bev].map(x => x.toFixed(1)).join(); if (!keyShapes.has(id)) { const x = new ExtrudeGeometry(pill(w, h, r), { depth: deep, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 10 }); x.userData.keep = true; keyShapes.set(id, x); } return keyShapes.get(id);
}
function putProps() {
  T.pile = []; [...T.props.children].forEach(m => m.geometry === T.chip.disc || m.userData.chips ? drop(m) : freeAll(m)); T.heaps.clear(); T.slides.clear(); T.spots.clear(); const root = T.root, q = s => root.querySelector(s), gold = () => mat("brass", { rough: 0.38 });
  const add = m => { m.receiveShadow = true; T.props.add(m); return m; };
  ringsOf().forEach(el => { const rb = boxOf(el), rp = at(rb.cx, rb.cy), R = rb.w / 2 * near(rp); [[0.92, 1], [0.8, 0.83]].forEach(([i, o]) => { const m = add(new Mesh(new RingGeometry(R * i, R * o, 64), gold())); m.position.set(rp.x, rp.y, 0.6); }); }); putPile();
  // 德州：手邊的籌碼、底池、四疊盲注（.seats-heap），拉桿（.seats-slide），莊家鈕（.seats-btn）。每個人的名牌記下來：手機上別人手邊沒有籌碼堆，籌碼就從名牌進出
  if (T.many) root.querySelectorAll(".seats-plate").forEach(el => { const b = boxOf(el), p = at(b.cx, b.cy); if (b.w) T.spots.set(seatKey(el), { x: p.x, y: p.y, z: 0, r: 12 * near(p) }); });
  root.querySelectorAll(".seats-heap").forEach(el => { const b = boxOf(el); if (b.w && el.classList.contains("on")) lit(b, add); showHeap(el); });
  root.querySelectorAll(".seats-slide").forEach(el => { const b = boxOf(el); if (b.w) slider(el, b, add); });
  root.querySelectorAll(".seats-btn").forEach(el => { const b = boxOf(el); if (b.w) dealerButton(b, el.textContent, add); });
  // 莊家的三疊
  const rack = q(".blackjack-rack"), kb = rack && boxOf(rack), kr = kb ? kb.w * 0.2 : 0; if (kr) [[1, 6, -1.12, 0.1], [2, 5, 1.12, 0.1], [0, 8, 0, 0.6]].forEach(([c, n, dx, dy]) => { const p = at(kb.cx, kb.y + kb.h - kr * 0.9), s = near(p), r = kr * s; T.props.add(stand(stack(c, n, r), p.x + dx * r * 1.02, p.y + dy * r, 0)); });
  // 你的籌碼（桌緣的按鈕）：按鈕中心對到最上面那枚的正面
  T.tray = [...root.querySelectorAll(".blackjack-chip")].map(el => { const c = +(/\bc(\d)/.exec(el.className) || [0, 0])[1], b = boxOf(el); let r = b.w / 2, p; for (let i = 0; i < 2; i++) { p = at(b.cx, b.cy, LEDGE + r * THICK * 4); r = b.w / 2 * near(p); } const low = stand(stack(c, 3, r, el.disabled), p.x, p.y, LEDGE), cap = stand(stack(c, 1, r * 0.985, el.disabled, true), p.x, p.y, LEDGE + r * THICK * 3); cap.rotation.z = 0.3; T.props.add(low, cap); return { el, cap, z: cap.position.z, r }; });
  // 桌緣的按鍵：黃銅框、琺瑯面、裡面壹圈細銅線。字和圖示還是網頁的，疊在上面
  root.querySelectorAll(KEYS).forEach(el => {
    const b = boxOf(el), hi = Math.min(9, b.h * 0.16), top = LEDGE + hi, p = at(b.cx, b.cy, top), w = b.w * near(p), h = b.h * near(p) / COS, key = new Group(), dim = el.disabled, kind = el.matches(".ghost, .yield-off .btn") ? "#3a241a" : (KEY_COLORS.find(([re]) => re.test(el.textContent)) || [0, "#1f8a52"])[1];
    const plate = (cut, deep, bev, m, z) => { const x = new Mesh(keyShape(w - cut * 2, h - cut * 2, Math.min(h / 2, 12) - cut * 0.6, deep, bev), m); x.position.z = z; x.castShadow = x.receiveShadow = true; key.add(x); };
    plate(2, hi - 2, 2, mat("brass", { rough: 0.34, color: dim ? "#8a7448" : undefined, repeat: [1 / 60, 1 / 60] }), LEDGE); plate(6, 1, 1.6, mat("enamel", { rough: 0.62, color: dim ? "#4a4a44" : kind, repeat: [1 / 200, 1 / 200] }), top - 1.5);
    if (b.w > 110 && !(innerWidth <= 760 && el.closest(".hd-felt"))) { const line = pill(w - 20, h - 20, 7); line.holes.push(pill(w - 23, h - 23, 6)); const thin = new Mesh(new ShapeGeometry(line, 10), gold()); thin.position.z = top + 1.4; key.add(thin); } // 小顆的不畫，會壓到字；德州手機的鍵有圖示和兩行字，寬的也不畫
    key.position.set(p.x, p.y, 0); T.props.add(key); T.tray.push({ el, cap: key, z: 0, r: 12, sink: hi * 0.6 });
  });
  // 空的牌位
  const slots = [...root.querySelectorAll(".blackjack-slots")]; if (slots.length) { const t = slotTex(); slots.forEach(hand => { const all = [...hand.children]; all.forEach((_, i) => { const p = cardSpot(hand, i, all.length), m = add(new Mesh(new PlaneGeometry(T.cw * p.s, T.cw * p.s * RATIO), new MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }))); m.position.set(p.x, p.y, 0.5); }); }); }
  // 桌布上的標誌
  const print = [...root.querySelectorAll(T.many ? ".seats-print" : ".blackjack-print")].find(x => x.offsetWidth), where = T.many ? print : q(".blackjack-mid"); if (where) { const tall = !!print && print.classList.contains("tall"), mb = boxOf(where), c = at(mb.cx, mb.cy), [mw, mh] = tall ? TALL : MARK, wide = T.many ? mb.w : Math.min(T.W * 0.86, T.H * 0.72), high = wide * mh / mw / COS * 0.92; // 直的、橫的看網頁現在露出哪壹個
  if (!T.print || T.printTall !== tall) { if (T.print) T.print.dispose(); T.print = printTex(getComputedStyle(root).fontFamily, tall); T.printTall = tall; T.print.userData.keep = true; }
  const pm = add(new Mesh(new PlaneGeometry(wide * near(c), high * near(c)), new MeshLambertMaterial({ map: T.print, transparent: true, opacity: 0.85, depthWrite: false }))); pm.position.set(c.x, c.y + 5, 0.4); }
  // 發牌盒：斜的盒子，前面露出下壹張
  const sh = q(".blackjack-shoe"); T.from = null; if (sh && sh.offsetWidth) {
    const p = spotOf(sh), k = boxOf(sh).w / 78 * near(p), L = 84 * k, Hh = 34 * k, w = 58 * k, box = new Group(), side = new Shape(); side.moveTo(0, 0); side.lineTo(L, 0); side.lineTo(L, Hh); side.lineTo(L * 0.42, Hh * 0.94); side.lineTo(0, Hh * 0.3); side.closePath();
    const shell = new ExtrudeGeometry(side, { depth: w, bevelSize: 2 * k, bevelThickness: 2 * k, bevelSegments: 2 }); shell.rotateX(Math.PI / 2); shell.translate(-L / 2, w / 2, 0); const b = new Mesh(shell, mat("dark", { repeat: [1 / 90, 1 / 90] })); b.castShadow = b.receiveShadow = true;
    const slope = Math.atan2(Hh * 0.64, L * 0.42), next = new Mesh(new PlaneGeometry(L * 0.5, w * 0.8), mat("linen", { map: backTex(), repeat: [2, 3] })); next.position.set(-L / 2 + L * 0.16, 0, Hh * 0.56 + 5 * k); next.rotation.y = -slope; const lip = new Mesh(new CylinderGeometry(2 * k, 2 * k, w * 0.96, 10), gold()); lip.position.set(-L * 0.08, 0, Hh * 0.96 + 2 * k);
    box.add(b, next, lip); box.position.set(p.x, p.y, 0); box.rotation.z = 0.5; T.props.add(box); T.from = { x: p.x - L * 0.45, y: p.y - L * 0.25, z: Hh * 0.4 };
  }
  if (!T.from) { const p = at(T.W * 0.92, boxOf(q(FELT)).y + 6); T.from = { x: p.x, y: p.y, z: 24 }; }
}

// ---------- 牌 ----------
// 壹排牌的第 i 張放哪：排的中心照網頁，間隔照網頁再換算（莊家的牌遠，看起來小壹點）
function cardSpot(hand, i, n) {
  const b = boxOf(hand), c = at(b.cx, b.cy), els = hand.children, unit = T.many ? near(c) : T.unit, own = T.many || !!hand.closest(".blackjack-two"), // 拆牌的兩手牌比較小：照網頁上的大小畫
  gap = els.length > 1 ? (boxOf(els[1]).x - boxOf(els[0]).x) * unit : T.cw; return { x: c.x + (i - (n - 1) / 2) * gap, y: c.y, z: 1 + i * 0.9, s: own && els[0] ? boxOf(els[0]).w * unit / T.cw : 1 }; // s：這個位子的牌是大張（你的）的幾倍
}
const faceOf = el => { const t = s => (el.querySelector(s) || {}).textContent || ""; return faceTex(t("b"), t("i"), el.classList.contains("red"), getComputedStyle(el).fontFamily); };
const backOf = () => { if (!T.back) { T.back = backTex(); T.back.userData.keep = true; } return T.back; }, freeMap = t => { if (!t.userData.keep) t.dispose(); }; // 牌背大家共用壹張圖：每張牌各傳壹次，發十張會卡半秒（12-23）
function newCard(zone, el, name) {
  const g = new Group(), geo = new PlaneGeometry(T.cw, T.cw * RATIO, COLS, 1), paper = (map, side) => mat("linen", { map, side, alphaTest: 0.5, repeat: [2, 3] }), front = new Mesh(geo, paper(name ? faceOf(el) : backOf(), FrontSide)), back = new Mesh(geo, paper(backOf(), BackSide)); [front, back].forEach(m => { m.castShadow = m.receiveShadow = true; g.add(m); });
  T.deck.add(g); return { g, geo, front, zone, name, to: null, job: null };
}
const lean = (zone, i) => Math.sin(i * 2.3 + (zone === "me" ? 1 : 3)) * 0.028; // 人放的牌不會完全正
function bend(c, amt) { const pos = c.geo.attributes.position; for (let n = 0; n < pos.count; n++) { const x = pos.getX(n) / (T.cw / 2); pos.setZ(n, amt * T.cw * (x * x - 0.33)); } pos.needsUpdate = true; c.geo.computeVertexNormals(); }
function rest(c) { c.job = null; c.g.visible = true; c.g.scale.setScalar(c.to.s); c.g.position.set(c.to.x, c.to.y, c.to.z); c.g.rotation.set(0, 0, c.to.a); bend(c, 0); }
// 比牌（德州攤牌）：用到的五張亮金框、抬起來，沒用到的壓暗。網頁那張有 .lit、.off
//   眼鏡看到的牌（.hdi-west、.hdi-us）：只加壹圈細邊，不抬起來，顏色跟顯影的光壹樣
const LIFT = 0.16, litOf = el => (el.classList.contains("lit") ? 1 : el.classList.contains("off") ? -1 : el.classList.contains("hdi-west") ? 2 : el.classList.contains("hdi-us") ? 3 : 0), RIM = { 1: "#ffd34d", 2: "#5ff5e6", 3: "#d3ee9c" };
function light(c, on) {
  if (c.lit === on) return; c.lit = on; c.front.material.color.setScalar(on < 0 ? 0.46 : 1);
  if (on > 0 && !c.rim) { c.rim = new Mesh(new PlaneGeometry(T.cw * 1.13, T.cw * (RATIO + 0.13)), new MeshBasicMaterial({ color: "#ffd34d", toneMapped: false })); c.rim.position.z = -0.6; c.g.add(c.rim); }
  if (c.rim) { c.rim.visible = on > 0; if (on > 0) c.rim.material.color.set(RIM[on]); }
}
function dealIn(c, wait) {
  const a = T.from, up = !!c.name; c.g.visible = false; c.g.scale.setScalar(c.to.s);
  c.job = play(FLY, wait, t => { const e = 1 - (1 - t) ** 2.4, z = a.z + (c.to.z - a.z) * e + hop(e) * T.cw * 0.95; c.g.visible = true; c.g.position.set(a.x + (c.to.x - a.x) * e, a.y + (c.to.y - a.y) * e, z); c.g.rotation.set(-0.5 * hop(e), up ? Math.PI * (1 - smooth((t - 0.18) / 0.58)) : 0, c.to.a + (1 - e) * 2.4); bend(c, hop(Math.min(1, t / 0.92)) * 0.22); }, () => rest(c));
}
function turnUp(c, el, wait) {
  const old = c.front.material.map; c.front.material.map = faceOf(el); freeMap(old);
  c.g.rotation.y = Math.PI; c.job = play(TURN, wait, t => { c.g.position.set(c.to.x, c.to.y, c.to.z + hop(t) * T.cw * 0.95); c.g.rotation.set(0.3 * hop(t), Math.PI * (1 - smooth((t - 0.1) / 0.74)), c.to.a); bend(c, -hop(Math.min(1, t / 0.88)) * 0.3); }, () => rest(c));
}
function slide(c) { const x = c.g.position.x, y = c.g.position.y, z = c.g.position.z, s = c.g.scale.x, a = c.g.rotation.z; c.job = play(0.2, 0, t => { const e = easeOut(t); c.g.position.set(x + (c.to.x - x) * e, y + (c.to.y - y) * e, z + (c.to.z - z) * e); c.g.scale.setScalar(s + (c.to.s - s) * e); c.g.rotation.set(0, 0, a + (c.to.a - a) * e); }, () => rest(c)); }
function sweep(c, n) { if (c.job) c.job.finish(); const p = c.g.position.clone(), a = c.g.rotation.z, x = T.many ? T.from.x : -T.felt.a * 0.86, y = T.many ? T.from.y : T.felt.top * 0.72; play(0.36, n * 0.03, t => { const e = t * t; c.g.position.set(p.x + (x - p.x) * e, p.y + (y - p.y) * e, p.z + hop(t) * 26); c.g.rotation.z = a + e * 1.6; c.g.scale.setScalar((1 - 0.4 * e) * c.to.s); }, () => freeAll(c.g)); } // 收牌：掃到荷官左手邊；多人的那裡有人坐，收回發牌盒

function putCards(quick, late = 0) { // late：晚幾秒才開始發（先把籌碼收進底池）；回傳發完、掀完要幾秒
  const now = readTable(T.root), was = T.cards, next = new Map(), first = !T.names; let n = 0; T.names = true;
  for (const [zone, list] of now) {
    const old = was.get(zone) || [], used = new Set(), hand = list.hand;
    next.set(zone, compare(old.map(c => c.name), list).map((r, i) => {
      const el = list[i].el, to = Object.assign(cardSpot(hand, i, list.length), { a: lean(zone, i) }), lit = litOf(el); if (lit === 1) { to.z += T.cw * LIFT; to.s *= 1.05; } let c = r.from >= 0 ? old[r.from] : null, moved = false; if (c) { used.add(c); moved = Math.hypot(c.to.x - to.x, c.to.y - to.y, c.to.z - to.z) > 0.5; } else c = newCard(zone, el, list[i].name);
      c.to = to; c.name = list[i].name; light(c, lit);
      if (r.kind === "deal") { if (quick || first) rest(c); else dealIn(c, late + n++ * GAP); } else if (r.kind === "turn") { if (c.job) c.job.finish(); if (quick) { freeMap(c.front.material.map); c.front.material.map = faceOf(el); rest(c); } else turnUp(c, el, late + n++ * GAP); } else if (quick || !c.job) { if (moved && !quick) slide(c); else if (!c.job) rest(c); } // 還在飛的不用管：它自己會落到新的位子
      return c;
    }));
    old.filter(c => !used.has(c)).forEach((c, i) => { if (quick) freeAll(c.g); else sweep(c, i); });
  }
  for (const [zone, old] of was) if (!now.has(zone)) old.forEach((c, i) => { if (quick) freeAll(c.g); else sweep(c, i); }); // 有人離桌：他的牌也要收
  T.cards = next; const shaky = !!T.root.querySelector(".cas-hand.shaky"); T.st.live(shaky ? (t, k) => (T.cards.get("me") || []).forEach((c, i) => { if (!c.job) { c.g.rotation.z = c.to.a + Math.sin(t * 9 + i * 2) * 0.05 * k; c.g.position.x = c.to.x + Math.sin(t * 13 + i) * 1.6 * k; } }) : null); if (shaky) T.st.wake(); // 理智低：你的牌會抖
  return n ? late + n * GAP + TURN : late;
}

// ---------- 籌碼飛 ----------
// 下注的籌碼：從手邊拋到那疊上面，再照算好的樣子掉下去、彈壹下、停平（casino_chip_fall.js）。to：停在那疊的第幾枚（i）
const CAST = 0.2, UPZ = new Vector3(0, 0, 1), qa = new Quaternion(), qb = new Quaternion(), side = new Vector3(); let casts = 0;
function cast(m, a, to, i) { // 回傳 { sec, at(第幾秒) }
  const n = casts++, r = to.r, [dx, dy, turn] = slot(i), x = to.x + dx * r, y = to.y + dy * r, z = to.z + (i + 0.5) * r * THICK, way = Math.atan2(y - a.y, x - a.x), c = Math.cos(way), s = Math.sin(way), sec = CAST + fallSec(n);
  const pose = (t, spin) => { const [px, py, pz, ...q] = fallAt(n, t); m.quaternion.setFromAxisAngle(UPZ, way).multiply(qa.set(...q)).multiply(qa.setFromAxisAngle(UPZ, turn - way)); if (spin) m.quaternion.premultiply(qb.setFromAxisAngle(side.set(-s, c, 0), spin)); return [x + (px * c - py * s) * r, y + (px * s + py * c) * r, z + pz * r]; };
  return { sec, at(t) {
    const k = Math.min(1, t / CAST), e = 1 - (1 - k) ** 2, p = pose(Math.max(0, t - CAST), (e - 1) * Math.PI * 2), size = a.r + (r - a.r) * e; m.visible = t >= 0; m.scale.set(size, size, size * THICK); m.position.set(a.x + (p[0] - a.x) * e, a.y + (p[1] - a.y) * e, a.z + (p[2] - a.z) * e);
  } };
}
export function tableChip(from, to, c, wait, onPile) {
  if (!T || document.hidden || !T.root.contains(from)) return; const a = spotOf(from, 6), ring = spotOf(to), r1 = Math.min(26, boxOf(from).w / 2) * near(a), me = T, r2 = onPile ? boxOf(to).w * 0.31 * near(ring) : r1 * 0.9, z2 = 10;
  if (onPile) { // 多了幾枚就掉幾枚（全下會壹次多好幾枚，最多演八枚）；顏色照那疊上的，停下來才不會變色
    const discs = [...to.querySelectorAll(".blackjack-disc")], more = Math.min(8, discs.length, Math.max(1, discs.length - me.mine)); me.mine = discs.length;
    discs.slice(discs.length - more).forEach((el, j) => { const m = stack(+(/\bc(\d)/.exec(el.className) || [0, c])[1], 1, r1), go = cast(m, { ...a, r: r1 }, { x: ring.x, y: ring.y, z: 0, r: r2 }, discs.length - more + j); m.visible = false; T.chips.add(m); me.landing++; play(go.sec, wait + j * 0.07, t => go.at(t * go.sec), () => { drop(m); me.landing--; putPile(); }); });
    return;
  }
  const m = stack(c, 1, r1), n = T.busy.size; m.visible = false; T.chips.add(m);
  play(0.44, wait, t => { const e = smooth(t), r = r1 + (r2 - r1) * e; m.visible = true; m.scale.set(r, r, r * THICK); m.position.set(a.x + (ring.x - a.x) * e, a.y + (ring.y - a.y) * e, a.z + (z2 + r * THICK / 2 - a.z) * e + hop(t) * 74); m.rotation.set(t * Math.PI * 2 * (n % 2 ? 1 : -1), hop(t) * 0.5, t * 2); }, () => drop(m));
}
// ---------- 德州的籌碼：下注、收進底池、贏家收走、離桌（要演哪幾段是 casino_chip_moves.js 比出來的） ----------
const TOSS = 0.42, COLLECT = 0.5;
// 壹疊從 a 到 b，最上面的先走。begin：真的開始動的那壹下；gone：越走越小（收走、離桌）
function toss(list, a, b, wait, { begin, end, gone } = {}) {
  const l = list.slice(0, 20), gap = Math.min(0.045, 0.36 / l.length), all = TOSS + gap * (l.length - 1), rnd = seeded(l.length + 3), ms = l.map((c, i) => { const m = stack(c, 1, a.r); m.visible = !wait; m.position.set(a.x, a.y, a.z + (i + 0.5) * a.r * THICK); T.chips.add(m); return { m, dx: (rnd() - 0.5) * b.r, dy: (rnd() - 0.5) * b.r, z: a.z + (i + 0.5) * a.r * THICK, late: (l.length - 1 - i) * gap }; });
  let on = false; const go = () => { if (!on) { on = true; if (begin) begin(); } };
  play(all, wait, k => { go(); ms.forEach(({ m, dx, dy, z, late }) => { const t = Math.min(1, Math.max(0, (k * all - late) / TOSS)), e = smooth(t), r = (a.r + (b.r - a.r) * e) * (gone ? 1 - 0.7 * e : 1); m.visible = !(gone && t >= 1); m.scale.set(r, r, r * THICK); m.position.set(a.x + (b.x + dx - a.x) * e, a.y + (b.y + dy - a.y) * e, z + (b.z + r * THICK - z) * e + hop(t) * 46); m.rotation.set(hop(t) * 0.7, hop(t) * 0.4, t * 2); }); }, () => { go(); ms.forEach(x => drop(x.m)); if (end) end(); });
}
function castAll(list, a, b, keep, end) {
  const l = list.slice(0, 20), gap = Math.min(0.07, 0.5 / l.length), all = l.map((c, i) => { const m = stack(c, 1, a.r), go = cast(m, { ...a, z: a.z + (l.length - i - 0.5) * a.r * THICK }, b, keep + i); T.chips.add(m); go.at(0); return { m, go, late: i * gap }; }), sec = Math.max(...all.map(x => x.go.sec + x.late));
  play(sec, 0, k => all.forEach(x => x.go.at(Math.max(0, k * sec - x.late))), () => { all.forEach(x => drop(x.m)); end(); }); return sec;
}
const flat = list => list.flatMap(([c, n]) => Array(n).fill(c));
// 先把還沒到的藏好，桌子才不會先變多
function holdChips(moves) {
  for (const x of moves) { if (x.kind === "pot") T.held.set("pot", x.before); else if (x.kind === "win") { if (!T.held.has("pot")) T.held.set("pot", x.chips); x.to.forEach(who => { const h = T.heaps.get(who); if (h) T.held.set(who, h.list); }); } else if (x.kind === "bet") T.heldBets.set(x.who, x.keep); }
}
// 離桌：從他的位子往外，飛出扶手
const outOf = a => { const F = T.felt, cy = (F.top + F.front) / 2, x = a.x, y = a.y - cy, k = Math.min((F.a + 60) / Math.max(1, Math.abs(x)), ((F.top - F.front) / 2 + 60) / Math.max(1, Math.abs(y))); return { x: x * k, y: cy + y * k, z: 0, r: a.r }; };
const letGo = key => { T.held.delete(key); freshHeap(key); };
function moveChips(moves, old, wait) { // old：重畫前每樣東西在哪（人走了，新的桌子上就沒有他的位子）
  const spot = key => T.spots.get(key) || old.get(key), win = moves.some(x => x.kind === "win");
  for (const x of moves) {
    if (x.kind === "pot") { const to = spot("pot"), end = () => { if (win) { if (T.held.has("pot")) { T.held.set("pot", x.after); freshHeap("pot"); } } else letGo("pot"); }; let left = x.from.length; x.from.forEach(f => { const a = old.get("bet " + f.who), done = () => { if (--left === 0) end(); }; if (a && to) toss(f.chips, a, to, 0, { end: done }); else done(); }); }
    else if (x.kind === "win") { const a = spot("pot"), all = flat(x.chips), n = x.to.length; x.to.forEach((who, i) => { const b = spot(who), mine = all.filter((_, k) => k % n === i), begin = () => { T.held.set("pot", []); freshHeap("pot"); }, end = () => { letGo(who); if (i === n - 1) letGo("pot"); }; if (a && b && mine.length) toss(mine, a, b, wait, { begin, end }); else end(); }); }
    else if (x.kind === "bet") { const a = spot(x.who), b = spot("bet " + x.who), end = () => { T.heldBets.delete(x.who); putPile(); }; if (!a || !b) end(); else if ((T.falling.get(x.who) || 0) > performance.now()) toss(x.chips, a, { ...b, z: x.keep * b.r * THICK }, 0, { end }); else T.falling.set(x.who, performance.now() + castAll(x.chips, a, b, x.keep, end) * 1000); } // 上壹把還在掉（壹直拉滑桿）：直接飛過去，不疊好幾把，慢的手機才不會卡
    else { const a = old.get(x.key); if (a) toss(flat(x.chips), a, x.kind === "tidy" ? { ...T.from, r: a.r } : outOf(a), 0, { gone: true }); }
  }
}
const RAIN = 2.3, dummy = new Object3D();
export function tableWin(from, to, big) {
  if (!T || document.hidden || !T.root.contains(from)) return; const F = T.felt, a = spotOf(from), b = spotOf(to), R = boxOf(to).w * 0.3 * near(b), rnd = seeded(Math.floor(performance.now())), per = big ? 13 : 4, g = new Group(), keep = Math.min(F.a * 0.5, 190); T.chips.add(g);
  const sets = [0, 1, 2, 3, 4].map(c => { const m = new InstancedMesh(T.chip.disc, T.chip.mats(c), per); m.frustumCulled = false; m.castShadow = true; g.add(m); return m; });
  // 每枚落在哪：避開正中間，牌和結果章才看得到
  const list = Array.from({ length: per * 5 }, () => { const s = rnd() < 0.5 ? -1 : 1; return { wait: rnd() * (big ? 0.45 : 0.15), fly: 0.45 + rnd() * 0.25, high: 90 + rnd() * 170, x: s * (keep + rnd() * Math.max(6, F.a * 0.86 - keep)), y: F.side + (F.top - F.side) * rnd() * 0.72, dx: s * (4 + rnd() * 16), turn: 2 + Math.floor(rnd() * 3), tilt: rnd() * 6, go: 1.42 + rnd() * 0.35 }; });
  const stars = big ? sparks(70) : null, sp = Array.from({ length: 70 }, () => ({ a: rnd() * 6.28, s: 120 + rnd() * 330, z: rnd() * 200, w: rnd() * 0.25 })), rings = big ? [0, 1].map(() => { const m = glow(new RingGeometry(0.88, 1, 72), null, "#ffd768"); g.add(m); return m; }) : [], cy = (F.top + F.front) / 2; if (stars) g.add(stars.mesh);
  play(RAIN, 0, k => {
    const t = k * RAIN;
    list.forEach((p, i) => {
      const u = Math.min(1, Math.max(0, (t - p.wait) / p.fly)), v = Math.min(1, Math.max(0, (t - p.wait - p.fly) / 0.26)), q = Math.min(1, Math.max(0, (t - p.go) / 0.45)), e = q * q; // u 飛過去、v 彈壹下、q 收回來
      let x = a.x + (p.x - a.x) * u + p.dx * v, y = a.y + (p.y - a.y) * u, z = R * 0.14 + hop(u) * p.high + hop(v) * 24; x += (b.x - x) * e; y += (b.y - y) * e; z += hop(q) * 40;
      const r = t > p.wait && q < 1 ? R * (1 - 0.2 * e) : 0, wob = (1 - v) * (u < 1 ? 1 : 0.35); dummy.position.set(x, y, z); dummy.rotation.set((u < 1 ? u * p.turn * Math.PI : 0) + Math.sin(v * 9) * 0.3 * (1 - v), wob * 0.5, p.tilt + t * (1 - q)); dummy.scale.set(r, r, r * THICK); dummy.updateMatrix(); sets[i % 5].setMatrixAt(Math.floor(i / 5), dummy.matrix);
    });
    sets.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    rings.forEach((m, i) => { const q = Math.min(1, Math.max(0, (t - i * 0.22) / 0.9)); m.position.set(0, cy, 3); m.scale.setScalar(30 + F.a * easeOut(q)); m.material.opacity = q > 0 && q < 1 ? 0.8 * (1 - q) : 0; });
    if (stars) { sp.forEach((p, i) => { const q = Math.min(1, Math.max(0, (t - p.w) / 1.5)), r = p.s * easeOut(q); stars.put(i, Math.cos(p.a) * r, cy + Math.sin(p.a) * r * 0.62, 10 + p.z * easeOut(q), 13, i % 3 ? "#ffd768" : "#fff3c4", q > 0 ? (1 - q) * (0.7 + 0.3 * Math.sin(t * 20 + i)) : 0); }); stars.done(); }
  }, () => { sets.forEach(m => { g.remove(m); m.dispose(); }); freeAll(g); });
}

// ---------- 滑鼠：手邊的籌碼和按鍵抬起來、按下去會沉。桌子不動（翊文 12-24：「滑鼠移動時桌子不需要跟著晃」） ----------
function lift(el, up) { const s = T && (T.tray || []).find(x => x.el === el); if (!s || el.disabled) return; const a = s.cap.position.z, b = s.z + (up === "press" ? -(s.sink || s.r * 0.1) : up ? s.r * 0.3 : 0); T.st.run(0.12, e => { s.cap.position.z = a + (b - a) * e; }); }
function listen(root) {
  root.addEventListener("input", e => { if (T && T.slides.has(e.target)) { pullTo(e.target); T.st.kick(); } });
}
const heard = new WeakSet(); // 按鍵會換新的、也會留著：每顆只接壹次
const hear = () => T.tray.forEach(({ el }) => { if (heard.has(el)) return; heard.add(el); [["pointerenter", true], ["pointerleave", false], ["pointerdown", "press"], ["pointerup", false]].forEach(([on, up]) => el.addEventListener(on, () => lift(el, up))); });

// 量大小、把東西放好。牌以外的每次重放（位置會跟著字的行數動）
function lay() {
  const { root } = T, W = root.clientWidth, H = root.clientHeight, f = boxOf(root.querySelector(FELT)), key = [T.many, W, H, f.y, f.h].map(Math.round).join();
  T.W = W; T.H = H; T.D = Math.max(W * 0.78, H) * (W < 500 ? 2.4 : 1.5); T.cam.aspect = W / H; T.cam.fov = 2 * Math.atan(H / 2 / T.D) * 180 / Math.PI; T.cam.near = T.D * 0.2; T.cam.far = T.D * 4; T.cam.updateProjectionMatrix(); if (T.st.w !== W || T.st.h !== H) T.st.size(W, H);
  const me = root.querySelector(".blackjack-seat.me, .cas-seat.me, .cas-seat.at-me"), big = T.many && me && me.querySelector(".cas-hand > *"), cw = big ? big.offsetWidth : parseFloat(getComputedStyle(root).getPropertyValue("--card-w")) || 70; if (!me) return false; T.unit = near(spotOf(me)); const was = T.cw; T.cw = cw * T.unit;
  if (key !== T.key) { T.key = key; build(); } putProps(); hear(); if (was && Math.abs(was - T.cw) > 0.5) { T.cards.forEach(l => l.forEach(c => { if (c.job) c.job.finish(); freeAll(c.g); })); T.cards = new Map(); T.names = null; } // 畫面大小變了：牌重做
}
export function tableDrawn(root, skip) {
  if (!root || !root.isConnected) { close(); return; }
  if (!T) { if (root.clientWidth < 40) return; T = open(); }
  const quick = skip || document.hidden; if (quick) settle();
  T.canvas.classList.toggle("fresh", !T.root); if (T.root !== root) { T.root = root; T.many = root.classList.contains("seats"); root.classList.add("gl"); root.classList.remove("gl-wait"); root.prepend(T.canvas); T.watch.disconnect(); T.watch.observe(root); T.pileWatch.disconnect(); const p = root.querySelector(T.many ? ".seats-area" : ".blackjack-pile"); if (p) T.pileWatch.observe(p, { childList: true, subtree: T.many }); if (T.many) T.pileWatch.observe(root, { attributes: true, attributeFilter: ["data-chips", "data-at"], subtree: true }); listen(root); }
  if (root.clientWidth < 40) return; // 畫布掛好了才量：先量再掛，版面要排兩次
  T.st.view = T.view; T.st.onLost = close;
  const was = T.snap, now = readChips(root), size = T.key, old = new Map(T.spots), moves = quick ? [] : chipMoves(was, now); if (quick) { T.held.clear(); T.heldBets.clear(); }
  holdChips(moves); T.snap = now; if (lay() === false) { T.held.clear(); T.heldBets.clear(); T.snap = null; return; }
  const collect = moves.some(x => x.kind === "pot"), wait = putCards(quick, collect ? COLLECT * 0.7 : 0);
  if (T.key === size) moveChips(moves, old, Math.max(wait, collect ? COLLECT * 1.6 : 0.1)); else if (moves.length) { T.held.clear(); T.heldBets.clear(); [...T.heaps.values()].forEach(h => showHeap(h.el)); /* 先攤成陣列再走訪：showHeap 會拿掉再放回去，直接走訪永遠走不完 */ putPile(); } // 桌子大小變了：直接放好，不演
  mark(); paint(); T.st.kick();
}
