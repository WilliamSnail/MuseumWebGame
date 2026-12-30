// ================================================================
//  立體的轉盤（three.js，12-23，翊文：「我剛剛手機看轉盤還沒有」）：停著也是立體的，木頭的盆、黃銅的格子、白球。
//    wheelDrawn(框, 樣子)：轉盤頁每次重畫完叫壹次；框給 null 就收掉。樣子：{ svg, slots, rot 盤轉到幾度, slot 球停在第幾格（null＝還沒轉過）}
//    wheelSpin({ slot, from, to, onHop })：轉壹次 → { done, ms, rush, end }；沒有立體的盤回 null，畫面照舊轉平面的
//    wheelWarm()：進館以後先把圖畫好（fx/gl_warm.js 叫）；畫法跟 21 點壹樣，牌桌準備過就不用再編
//  平面的盤（SVG）還在，只是看不見：點格子押單格、鍵盤、報讀都靠它，所以它要用同樣的角度斜著（--wh-tilt、--wh-far，css 的 .gl .wh-svg）。
//  停著不畫。只能用 import() 載入；只管演，落在哪壹格是伺服器擲的。
// ================================================================
import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshLambertMaterial, Object3D, RingGeometry, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { canvasOf, easeOut, freeAll, glTable, hop, linear, seeded, texOf } from "../../fx/gl_stage.js";
import { mat } from "../../fx/gl_mats.js";
import { glow, sparks } from "../../fx/gl_props.js";
import { rig } from "./casino_rig_3d.js";

const SEC = 4.6, STOP = 0.8, DROP = 0.4, LOCK = 0.62; // 整段幾秒；盤停、球開始往裡掉、球卡進格子在第幾成
const REST = 0.62, LEAN = 0.92; // 停著斜多少、轉的時候斜多少（弧度）
const RIM = 150, HUB = 54, OUT = RIM + 5, IN = (RIM + HUB) / 2 + 10; // 盤面、中間的半徑跟平面的盤（SVG 320×320）壹樣；OUT、IN：球在外圈跑、停在格子裡的半徑
const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); }, rad = d => d * Math.PI / 180;

let faceT = null; // 盤面的圖只畫壹次，留著
const faceTex = slots => { if (faceT) return faceT; faceT = texOf(wheelFace(slots)); faceT.userData.keep = true; return faceT; };
export function wheelFace(slots, size = 1024) { // 只要小張的給 size，畫得快
  const N = slots.length, step = Math.PI * 2 / N;
  return canvasOf(size, size, g => {
    g.scale(size / 1024, size / 1024);
    const k = 512 / RIM; g.translate(512, 512); g.textAlign = "center"; g.textBaseline = "middle";
    slots.forEach((s, i) => {
      const a = i * step - Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 512, a, a + step); g.closePath(); g.fillStyle = s.color; g.fill();
      const sh = g.createRadialGradient(0, 0, HUB * k, 0, 0, 512); sh.addColorStop(0, "#0008"); sh.addColorStop(0.35, "#0000"); sh.addColorStop(0.86, "#0000"); sh.addColorStop(1, "#0006"); g.fillStyle = sh; g.fill();
      g.save(); g.rotate((i + 0.5) * step); g.fillStyle = "#fffaea"; g.strokeStyle = "#1a0d06cc"; g.lineWidth = 2.6 * k; g.lineJoin = "round"; const say = (t, y, font) => { g.font = font; g.strokeText(t, 0, y); g.fillText(t, 0, y); }; say(s.mark || "", -((RIM + HUB) / 2 - 14) * k, `700 ${14 * k}px serif`); say(String(i + 1), -(RIM - 13) * k, `800 ${15 * k}px Georgia, serif`); g.restore();
    });
  });
}
const blobTex = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 40, 64, 64, 63); r.addColorStop(0, "#000c"); r.addColorStop(1, "#0000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));

let T = null; // 現在這個盤
const put = (to, geo, m, z = 0, flat = false) => { const o = new Mesh(geo, m); if (flat) o.rotation.x = Math.PI / 2; o.position.z = z; o.castShadow = o.receiveShadow = true; to.add(o); return o; }; // flat：圓柱、車出來的木頭本來站著，放平
const lathe = pts => new LatheGeometry(pts.map(p => new Vector2(p[0], p[1])), 96);
function open(slots) {
  const st = glTable(), { scene, cam, lamp } = rig(), step = Math.PI * 2 / slots.length, me = { st, canvas: st.canvas, scene, cam, lamp, step, stage: null, look: null, tilt: REST, zoom: 1, spin: null, D: 700 };
  const table = me.table = new Group(), rotor = me.rotor = new Group(); table.add(rotor); scene.add(table); const brass = () => mat("brass"), wood = () => mat("wood", { repeat: [6, 1], color: "#8a4f2a" });
  const blob = put(table, new CircleGeometry(214, 48), new MeshLambertMaterial({ map: blobTex(), transparent: true, depthWrite: false }), -30); blob.castShadow = blob.receiveShadow = false; blob.position.y = -12;
  // 木頭的盆：外面壹圈圓邊，往裡斜下來是球跑的地方
  put(table, lathe([[150, -30], [166, -26], [173, -8], [174, 8], [171, 15], [166, 17], [161, 15], [157, 7], [RIM + 1, 1]]), wood(), 0, true); put(table, new TorusGeometry(174, 1.6, 8, 96), brass(), 2); put(table, new TorusGeometry(RIM + 1, 1.8, 8, 96), brass(), 2.2);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, stud = put(table, new SphereGeometry(3, 14, 10), brass(), 9.5); stud.scale.set(1, 1.9, 0.7); stud.rotation.z = -a; stud.position.x = Math.sin(a) * 159.5; stud.position.y = Math.cos(a) * 159.5; } // 盆壁上的菱形銅塊
  put(rotor, new CircleGeometry(RIM, 96), mat("enamel", { color: "#ffffff", map: faceTex(slots), rough: 0.85, envMapIntensity: 0.12 }), 0);
  const bars = new InstancedMesh(new BoxGeometry(1.8, RIM - HUB, 6), brass(), slots.length), spot = new Object3D(); bars.castShadow = true; bars.frustumCulled = false;
  slots.forEach((_, i) => { const t = -i * step; spot.position.set(-Math.sin(t) * (RIM + HUB) / 2, Math.cos(t) * (RIM + HUB) / 2, 3); spot.rotation.z = t; spot.updateMatrix(); bars.setMatrixAt(i, spot.matrix); }); rotor.add(bars);
  // 中間：綠琺瑯的圓頂、銅的轉把
  put(rotor, lathe([[HUB, 0], [HUB - 2, 6], [HUB - 12, 11], [26, 17], [13, 24], [9, 27]]), mat("enamel", { side: 2 }), 0, true); put(rotor, new TorusGeometry(HUB - 1, 2.6, 10, 72), brass(), 5);
  put(rotor, lathe([[15, 20], [14, 25], [8, 29], [7, 42], [11, 46], [9, 52], [0.1, 55]]), brass(), 0, true);
  for (let i = 0; i < 4; i++) { const arm = new Group(); arm.rotation.z = i * Math.PI / 2 + 0.3; const rod = put(arm, new CylinderGeometry(2, 2, 30, 10), brass(), 35); rod.position.y = 20; put(arm, new SphereGeometry(4.6, 16, 12), brass(), 35).position.y = 36; rotor.add(arm); }
  const pin = put(table, new ConeGeometry(9, 22, 4), brass(), 24); pin.rotation.z = Math.PI; pin.position.y = RIM + 11; // 指針：站在最裡面那壹邊
  me.ball = put(table, new SphereGeometry(7, 28, 18), mat("enamel", { color: "#fffdf4", map: null, rough: 0.18 }));
  me.dots = sparks(48); table.add(me.dots.mesh); me.win = null;
  me.view = { draw(ren) { const d = me.D / me.zoom; cam.position.set(0, -Math.sin(me.tilt) * d, Math.cos(me.tilt) * d); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); ren.render(scene, cam); } };
  me.watch = new ResizeObserver(() => requestAnimationFrame(() => { if (T === me && me.stage && me.stage.isConnected && (me.stage.clientWidth !== me.W || me.stage.clientHeight !== me.H)) { lay(); paint(); } })); // 下壹格才量：在這裡面改樣式，瀏覽器會報錯
  return me;
}
function close() {
  if (!T) return; const me = T; T = null; me.watch.disconnect(); if (me.spin) me.spin.end();
  if (me.st.view === me.view) { me.st.stopJobs(); me.st.view = null; me.canvas.remove(); } // 牌桌已經拿去用了就不要動它
  if (me.stage) me.stage.classList.remove("gl", "gl-wait"); freeAll(me.scene);
}
const paint = () => { if (T.st.view !== T.view) return; T.st.ren.clear(); T.view.draw(T.st.ren); };
// 平面的盤在哪、多大 → 鏡頭正對它的中心；平面的盤也斜成同樣的樣子，點哪壹格才對得上
function lay() {
  const { stage, look: { svg }, st, cam, lamp } = T, W = T.W = stage.clientWidth, H = T.H = stage.clientHeight; svg.style.transform = "none";
  const a = stage.getBoundingClientRect(), b = svg.getBoundingClientRect(), k = a.width ? stage.offsetWidth / a.width : 1, w = b.width * k, x = (b.left - a.left) * k + w / 2 - stage.clientLeft, y = (b.top - a.top) * k + b.height * k / 2 - stage.clientTop; svg.style.transform = "";
  const u = T.u = w / 320, D = T.D = w * 3, fw = 2 * Math.max(x, W - x), fh = 2 * Math.max(y, H - y); stage.style.setProperty("--wh-far", D.toFixed(1) + "px"); stage.style.setProperty("--wh-tilt", REST + "rad");
  T.table.scale.setScalar(u); cam.fov = 2 * Math.atan(fh / 2 / D) * 180 / Math.PI; cam.aspect = fw / fh; cam.near = D * 0.2; cam.far = D * 4; cam.setViewOffset(fw, fh, fw / 2 - x, fh / 2 - y, W, H);
  lamp.position.set(-150 * u, 210 * u, 520 * u); lamp.target.position.set(0, 0, 0); lamp.angle = 0.5; lamp.shadow.camera.near = 200 * u; lamp.shadow.camera.far = 900 * u; if (st.w !== W || st.h !== H) st.size(W, H);
}
const roll = (ang, r, z) => T.ball.position.set(Math.sin(ang) * r, Math.cos(ang) * r, z);
function rest() { // 停著的樣子
  const { rot, slot } = T.look; T.tilt = REST; T.zoom = 1; T.rotor.rotation.z = -rad(rot); if (slot == null) roll(0.7, OUT, 11); else roll(rad(rot) + (slot + 0.5) * T.step, IN, 7);
  shine(slot, slot == null ? 0 : 0.16); for (let i = 0; i < 48; i++) T.dots.put(i, 0, 0, 0, 0, "#fff", 0); T.dots.done();
}
function shine(slot, much) { // 中的那壹格亮起來
  if (slot != null && (!T.win || T.win.userData.slot !== slot)) { if (T.win) freeAll(T.win); T.win = glow(new RingGeometry(HUB, RIM, 12, 1, Math.PI / 2 - (slot + 1) * T.step, T.step), null, "#fff0b0"); T.win.userData.slot = slot; T.win.position.z = 1.5; T.rotor.add(T.win); }
  if (T.win) T.win.material.opacity = slot == null ? 0 : much;
}
export function wheelDrawn(stage, look) {
  if (!stage || !stage.isConnected) { close(); return; }
  if (stage.clientWidth < 40) return; const fresh = !T; if (!T) T = open(look.slots); T.look = look;
  T.canvas.classList.toggle("fresh", fresh);
  if (T.stage !== stage || T.canvas.parentNode !== stage) { T.stage = stage; stage.classList.add("gl"); stage.classList.remove("gl-wait"); stage.prepend(T.canvas); T.watch.disconnect(); T.watch.observe(stage); }
  T.st.view = T.view; T.st.onLost = close; lay(); if (!T.spin) rest(); paint(); T.st.kick();
}
export function wheelSpin({ slot, from, to, onHop }) {
  if (!T || T.spin || T.st.view !== T.view) return null;
  const me = T, { step } = me, rnd = seeded(slot + 3), bits = Array.from({ length: 48 }, () => ({ a: rnd() * Math.PI * 2, v: 30 + rnd() * 70, up: 40 + rnd() * 90, s: 4 + rnd() * 5, w: rnd() * 0.25 })), home = (slot + 0.5) * step, HOPS = 4; let heard = 0; shine(slot, 0);
  const draw = k => {
    const turn = smooth(k / 0.13) * (1 - smooth((k - STOP - 0.02) / 0.17)), spin = 1 - (1 - Math.min(1, k / STOP)) ** 3, rot = rad(from + (to - from) * spin); me.tilt = REST + (LEAN - REST) * turn; me.zoom = 1 + 0.05 * turn; me.rotor.rotation.z = -rot;
    // 球：跟盤的相對角度最後變成 0。先沿著外圈跑，再壹跳壹跳掉進去
    const q = Math.min(1, k / LOCK), d = Math.min(1, Math.max(0, (k - DROP) / (LOCK - DROP))), n = Math.min(HOPS, Math.floor(d * HOPS)), jump = d > 0 && d < 1 ? hop(d * HOPS % 1) * 16 * (1 - d * 0.75) : 0;
    if (n > heard) { heard = n; if (onHop) onHop(n / HOPS); }
    const ang = rot + home - (1 - q) ** 2 * Math.PI * 2 * 5.5 - (d < 1 ? (1 - d) * step * 1.4 * smooth(d / 0.2) : 0); roll(ang, OUT + (IN - OUT) * easeOut(d), 7 + (1 - d) * 4 + jump);
    const g = Math.max(0, (k - STOP) / (1 - STOP)); shine(slot, g > 0 ? 0.16 + 0.3 * Math.sin(g * Math.PI * 5) ** 2 : 0);
    bits.forEach((p, i) => { const t = (g - p.w) / 0.75; if (t <= 0 || t >= 1) { me.dots.put(i, 0, 0, 0, 0, "#fff", 0); return; } me.dots.put(i, Math.cos(p.a) * p.v * t, IN + Math.sin(p.a) * p.v * t, 8 + hop(t) * p.up, p.s, i % 3 ? "#ffd768" : "#fff6d0", 1 - t); }); me.dots.done();
  };
  const end = () => { if (me.spin !== job) return; me.spin = null; me.st.rush = false; me.canvas.dataset.spin = "0"; if (T === me) { me.look = { ...me.look, rot: to, slot }; rest(); me.st.kick(); } };
  const job = me.spin = { ms: SEC * 1000, end, rush: () => { if (me.spin === job) me.st.rush = true; } }; me.canvas.dataset.spin = "1"; // 檢查用
  job.done = me.st.run(SEC, (_, k) => { if (T === me && me.spin === job) draw(k); }, linear).then(end); return job;
}
export async function* wheelWarm(slots) { yield; if (T) return; const t = faceTex(slots); yield; if (T) return; glTable().ren.initTexture(t); }
