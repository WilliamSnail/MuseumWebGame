// ================================================================
//  佩佩賽跑的走廊和小東西（three.js，12-26，決定 0265）：race_3d.js 用。壹格寬 CELL，跑道之間隔 GAP；第 0 條在最裡面。
//    makeHall(L, wax, arts, 好了)  走廊：木地板、五條紅地毯、紅絨繩、格子號碼、牆、壁燈、起跑閘門、終點的格子；.userData.gate(0～1) 閘門開多少。
//                                 arts 是牆上的畫 [{ svg, frame }]：先掛空框，圖好了才放進去；打蠟的地板會反光、立壹塊黃牌子
//    makeTape()                   衝線的彩帶；.userData.cut(0～1, 哪壹條跑道) 從哪裡斷、斷開多少
//    makeCushion(圖, 誰丟的, 好了)、makeBanana()   抱枕、香蕉皮
//    makePodium()                 頒獎台；.userData.names(名次) 換名字、.rise(0～1) 從地上升起來、.spots 五個人站哪 [x, 高, z, 多大]，照名次
//    makeRain(n)                  頒獎的彩帶，從上面撒；.at(x)、.set(秒, 不演)，落地就躺著
//    makeConfetti(n)              紙片；.at(x, z)、.set(秒)，0 是收起來
// ================================================================
import { AdditiveBlending, BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, loadImg, seeded, texOf } from "../../fx/gl_stage.js";

export const CELL = 0.6, GAP = 1.05, laneZ = p => (p - 2) * GAP;
const WALL = laneZ(0) - 1.05, SIDE = GAP * 2.5; export const FONT = "'Noto Serif TC', serif", FRAME = { gold: "#d9a640", wood: "#8a5630", plain: "#e8dcc0", dark: "#3a2620" };
export const box = (w, h, d, m, x, y, z) => { const o = new Mesh(new BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }, flat = (w, h, m, x, y, z) => { const o = new Mesh(new PlaneGeometry(w, h), m); o.position.set(x, y, z); return o; }, floorAt = (w, h, m, x, y, z) => { const o = flat(w, h, m, x, y, z); o.rotation.x = -Math.PI / 2; return o; };

export const LANE = ["#e2604c", "#f2c53a", "#5aa84c", "#4a4a50", "#cfe6ee"], NAME = ["紅", "黃", "綠", "黑", "虹彩"]; // 每條跑道兩邊的線和起點的字，認得出是誰的
export const carpetOf = c => texOf(canvasOf(128, 128, g => { g.fillStyle = "#97303a"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#a63a42"; g.fillRect(0, 0, 64, 128); g.fillStyle = "#2a0f10"; g.fillRect(0, 0, 128, 14); g.fillRect(0, 114, 128, 14); g.fillStyle = c; g.fillRect(0, 2, 128, 9); g.fillRect(0, 117, 128, 9); g.fillStyle = "#e9c57a90"; g.fillRect(0, 10, 2, 108); g.fillRect(64, 10, 2, 108); }), true);
const numberTex = L => texOf(canvasOf((L + 1) * 48, 48, (g, w) => { g.fillStyle = "#4a2418"; g.fillRect(0, 0, w, 48); g.fillStyle = "#f3d592"; g.textAlign = "center"; g.textBaseline = "middle"; for (let i = 1; i <= L; i++) { g.font = `800 ${i % 5 ? 25 : 34}px ${FONT}`; g.fillText(i === L ? "終" : String(i), i * 48 + 24, 26); } }));
export const checkTex = () => texOf(canvasOf(32, 32, g => { g.fillStyle = "#f7ead0"; g.fillRect(0, 0, 32, 32); g.fillStyle = "#2b1712"; g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16); }), true);
const paperTex = () => texOf(canvasOf(64, 64, g => { g.fillStyle = "#b98d70"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#c29879"; g.fillRect(0, 0, 32, 64); }), true);
const glowTex = () => texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, "#ffe2a8c0"); r.addColorStop(0.4, "#ffcf8040"); r.addColorStop(1, "#ffcf8000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
const shineTex = () => texOf(canvasOf(256, 64, g => { g.clearRect(0, 0, 256, 64); [[20, 34], [92, 12], [150, 52], [224, 16]].forEach(([x, w]) => { const l = g.createLinearGradient(x - w, 0, x + w, 0); l.addColorStop(0, "#ffffff00"); l.addColorStop(0.5, "#ffffff8c"); l.addColorStop(1, "#ffffff00"); g.fillStyle = l; g.fillRect(x - w, 0, w * 2, 64); }); }), true);
export const signTex = () => texOf(canvasOf(128, 160, (g, w, h) => { g.fillStyle = "#f7c928"; g.fillRect(0, 0, w, h); g.strokeStyle = "#2b1d08"; g.lineWidth = 7; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = "#2b1d08"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "900 48px sans-serif"; g.fillText("小心", w / 2, 54); g.fillText("地滑", w / 2, 110); }));
// 很多個壹樣的，壹次畫完
export const many = (geo, m, list, set) => { const o = new InstancedMesh(geo, m, list.length), d = new Object3D(); list.forEach((v, i) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); set(d, v); d.updateMatrix(); o.setMatrixAt(i, d.matrix); }); o.frustumCulled = false; return o; };

// 牆上的畫：圖照原本的長寬放進框裡
export async function hang(pic, art, small) {
  const tag = (art.svg.match(/<svg[^>]*>/) || [""])[0], b = ((tag.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 1 1").split(/[\s,]+/).map(Number), a = b[2] / b[3] || 1, im = await loadImg(art.svg.replace(/<svg[^>]*>/, t => t.replace(/\s(width|height)="[^"]*"/g, () => "")));
  if (!im) return; const W = a > 1 ? 256 : 256 * a, H = a > 1 ? 256 / a : 256, s = (small ? 160 : 256) / 256; pic.show(texOf(canvasOf(Math.round(W * s), Math.round(H * s), (g, w, h) => { g.fillStyle = "#efe3c8"; g.fillRect(0, 0, w, h); g.drawImage(im, (256 - W) / 2 * (im.width / 256), (256 - H) / 2 * (im.height / 256), W * (im.width / 256), H * (im.height / 256), 0, 0, w, h); })), a);
}

export function makeHall(L, wax, arts, small, ready) {
  const g = new Group(), end = L * CELL, x0 = -7, x1 = end + 17, W = x1 - x0, cx = (x0 + x1) / 2, brass = mat("brass"), rope = mat("velvet", { color: "#a3222f" }), long = end + CELL * 1.5, mid = end / 2 - CELL * 0.25, runs = [0, 1, 2, 3, 4];
  const wood = floorAt(W, 14, mat("wood", { color: wax ? "#a56a3c" : "#7d5236", rough: wax ? 0.14 : 0.7, repeat: [W / 4, 3.5] }), cx, -0.02, WALL + 7); wood.receiveShadow = true; g.add(wood);
  const red = LANE.map(c => { const t = carpetOf(c); t.repeat.set(long / CELL / 2, 1); t.offset.x = 0.25; return new MeshLambertMaterial({ map: t }); }), check = checkTex(); check.repeat.set(2, 3);
  runs.forEach(p => { const c = floorAt(long, GAP * 0.76, red[p], mid, 0, laneZ(p)); c.receiveShadow = true; g.add(c, floorAt(CELL, GAP * 0.76, new MeshLambertMaterial({ map: check }), end + CELL * 0.5, 0.006, laneZ(p))); });
  runs.forEach(p => g.add(floorAt(0.96, 0.6, new MeshLambertMaterial({ map: texOf(canvasOf(128, 80, (c, w, h) => { c.fillStyle = "#fff3d6"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${p === 4 ? 52 : 66}px ${FONT}`; c.fillText(NAME[p], w / 2, h / 2 + 3); })), transparent: true, depthWrite: false }), 1, 0.008, laneZ(p))));
  g.add(floorAt((L + 1) * CELL, 0.42, new MeshLambertMaterial({ map: numberTex(L) }), end / 2, 0.004, SIDE + 0.12));
  // 打蠟：地板和地毯上壹條壹條的反光，加壹塊黃牌子
  if (wax) { const t = shineTex(); t.repeat.set(W / 5, 1); const s = floorAt(W, SIDE * 2 + 1.4, new MeshBasicMaterial({ map: t, transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending }), cx, 0.012, 0); g.add(s); const m = new MeshLambertMaterial({ map: signTex(), side: DoubleSide }); [3.3, L * CELL * 0.55].forEach(x => { const a = flat(0.5, 0.62, m, x, 0.3, laneZ(0) - 0.72); a.rotation.x = -0.2; g.add(a); }); }
  // 紅絨繩：黃銅柱子＋中間垂下來的繩子
  const post = [], sag = [], step = 2.4; for (let k = 0; k < 4; k++) for (let x = 0.9; x < end - 0.2; x += step) { post.push([x, laneZ(k) + GAP / 2]); if (x + step < end - 0.2) sag.push([x, laneZ(k) + GAP / 2]); }
  g.add(many(new CylinderGeometry(0.022, 0.03, 0.3, 8), brass, post, (o, [x, z]) => o.position.set(x, 0.15, z)), many(new SphereGeometry(0.045, 10, 8), brass, post, (o, [x, z]) => o.position.set(x, 0.32, z)), many(new TubeGeometry(new CatmullRomCurve3([[0, 0.27, 0], [step * 0.25, 0.17, 0], [step * 0.5, 0.13, 0], [step * 0.75, 0.17, 0], [step, 0.27, 0]].map(a => new Vector3(...a))), 12, 0.022, 6), rope, sag, (o, [x, z]) => o.position.set(x, 0, z)));
  // 牆、壁燈、畫
  const paper = paperTex(); paper.repeat.set(W * 1.6, 1); const wall = flat(W, 9, new MeshLambertMaterial({ map: paper }), cx, 4.4, WALL); wall.receiveShadow = true; g.add(wall, box(W, 0.26, 0.08, mat("wood", { color: "#8f5a32", repeat: [W / 3, 0.3] }), cx, 0.13, WALL + 0.05), box(W, 0.04, 0.12, brass, cx, 0.28, WALL + 0.06));
  const shade = new MeshBasicMaterial({ color: "#ffe9bd" }), glow = new MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: AdditiveBlending }), blank = new MeshLambertMaterial({ color: "#e9dcc0" }), spots = []; for (let x = -5; x < end + 15; x += 2.5) spots.push(x);
  const pics = arts.map(() => ({ list: [], show(map, a) { if (!g.parent) { map.dispose(); return; } const m = new MeshLambertMaterial({ map, color: "#b8aca0" }); this.list.forEach(([f, p]) => { const w = Math.min(1.7, 1.06 * a), h = w / a; p.material = m; p.scale.set(w / 1.06, h / 1.06, 1); f.scale.set((w + 0.16) / 1.22, (h + 0.16) / 1.22, 1); }); } })), wood3 = {};
  spots.forEach((x, i) => { const k = arts.length ? i % arts.length : -1, fr = k < 0 ? "gold" : arts[k].frame || "gold", f = box(1.22, 1.22, 0.09, wood3[fr] || (wood3[fr] = new MeshLambertMaterial({ color: FRAME[fr] || FRAME.gold })), x, 1.08, WALL + 0.06), p = flat(1.06, 1.06, blank, x, 1.08, WALL + 0.115); g.add(f, p); if (k >= 0) pics[k].list.push([f, p]); });
  g.add(many(new CylinderGeometry(0.08, 0.13, 0.2, 12), shade, spots, (o, x) => o.position.set(x + 1.25, 1.62, WALL + 0.2)), many(new BoxGeometry(0.05, 0.3, 0.1), brass, spots, (o, x) => o.position.set(x + 1.25, 1.42, WALL + 0.1)), many(new PlaneGeometry(1.7, 1.7), glow, spots, (o, x) => o.position.set(x + 1.25, 1.6, WALL + 0.13)));
  arts.forEach((a, k) => hang(pics[k], a, small).then(ready));
  // 起跑的閘門：每條壹對小門，往前打開
  const doors = [], leaf = mat("enamel", { color: "#2c6b4a" }), pole = []; for (let k = 0; k <= 5; k++) pole.push(laneZ(0) - GAP / 2 + k * GAP); g.add(many(new BoxGeometry(0.07, 0.62, 0.07), brass, pole, (o, z) => o.position.set(0.42, 0.31, z)));
  runs.forEach(p => [-1, 1].forEach(s => { const d = new Group(), b = box(0.04, 0.34, GAP * 0.44, leaf, 0, 0.3, -s * GAP * 0.22); b.castShadow = true; d.add(b); d.position.set(0.42, 0, laneZ(p) + s * GAP * 0.46); g.add(d); doors.push([d, s]); }));
  g.userData.gate = k => doors.forEach(([d, s]) => { d.rotation.y = s * 1.5 * k; }); return g;
}

// 金白相間的彩帶橫過五條跑道，從第壹名那條斷掉，兩截往前飄、垂下來；gone：掉到地上收掉了，不擋臉
export function makeTape() {
  const g = new Group(), brass = mat("brass"), cloth = texOf(canvasOf(128, 32, (c, w, h) => { c.fillStyle = "#fffaf0"; c.fillRect(0, 0, w, h); c.fillStyle = "#f2b632"; for (let x = -32; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 56, 0); c.lineTo(x + 24, 0); c.fill(); } }), true); cloth.repeat.set(3, 1);
  const m0 = new MeshLambertMaterial({ map: cloth, emissiveMap: cloth, emissive: "#ffffff", emissiveIntensity: 0.35, side: DoubleSide }), ends = [-SIDE, SIDE];
  ends.forEach(z => { const p = new Mesh(new CylinderGeometry(0.04, 0.04, 0.42, 14), brass), b = new Mesh(new SphereGeometry(0.075, 16, 12), brass), f = new Mesh(new CylinderGeometry(0.15, 0.19, 0.05, 20), brass); p.position.set(0, 0.21, z); b.position.set(0, 0.44, z); f.position.set(0, 0.03, z); p.castShadow = true; g.add(p, b, f); });
  const half = ends.map(z => { const m = new Mesh(new PlaneGeometry(1, 0.2, 14, 1), m0); m.castShadow = true; g.add(m); return [m, z]; });
  g.userData.cut = (k, lane, gone) => half.forEach(([m, z]) => { m.visible = !gone; const to = k > 0 ? laneZ(lane) : 0, long = to - z, p = m.geometry.attributes.position, e = 1 - (1 - k) ** 2; for (let i = 0; i < p.count; i++) { const u = (i % 15) / 14, up = i < 15 ? 0.1 : -0.1, turn = e * 1.15 * u; p.setXYZ(i, Math.sin(turn) * Math.abs(long) * u + 0.1 * k * Math.sin(u * 9 - k * 5), 0.22 + up + 0.3 * Math.sin(k * Math.PI) * u - 0.15 * e * u * u, z + long * u * Math.cos(turn)); } p.needsUpdate = true; m.geometry.computeVertexNormals(); });
  g.userData.cut(0, 2); half.forEach(([m]) => { m.frustumCulled = false; }); return g;
}

export function makeCushion(svg, by, ready) {
  const g = new Group(), geo = new SphereGeometry(1, 24, 16), p = geo.attributes.position, v = new Vector3(), q = (n, e) => Math.sign(n) * Math.abs(n) ** e;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const x = q(v.x, 0.42), z = q(v.z, 0.42), fat = 1 - 0.62 * Math.max(Math.abs(x), Math.abs(z)) ** 4; p.setXYZ(i, x * 0.3, 0.11 + q(v.y, 0.8) * 0.11 * fat, z * 0.27); } geo.computeVertexNormals();
  const m = new Mesh(geo, mat("velvet", { color: "#e58aa0" })); m.castShadow = true; g.add(m);
  if (by) { const t = canvasOf(192, 48, (c, w, h) => { c.fillStyle = "#fff6dc"; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 14); c.fill(); c.fillStyle = "#4a2a14"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 34px sans-serif"; c.fillText(by, w / 2, h / 2 + 2, w - 16); }), tag = flat(1.02, 0.255, new MeshBasicMaterial({ map: texOf(t), transparent: true }), 0, 0.16, 0.32); tag.rotation.x = -0.5; g.add(tag); g.userData.tag = tag; }
  if (svg) loadImg(svg).then(im => { if (!im || !g.parent) return; const t = texOf(canvasOf(192, 192, c => c.drawImage(im, 0, 0, 192, 192))), top = flat(0.86, 0.86, new MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.3, side: DoubleSide, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.3 }), 0, 0.34, -0.02); top.rotation.x = -0.5; top.castShadow = true; m.visible = false; g.add(top); ready(); }); // 館友自己做的那壹個：靠著放
  return g;
}

export function makeBanana() {
  const g = new Group(), skin = new MeshLambertMaterial({ color: "#f6c92f", emissive: "#f6c92f", emissiveIntensity: 0.18 }), tip = new MeshLambertMaterial({ color: "#6b4a22" });
  for (let i = 0; i < 4; i++) { const arm = new Group(), c = new CatmullRomCurve3([[0.02, 0.25, 0], [0.13, 0.24, 0], [0.26, 0.11, 0], [0.4, 0.04, 0]].map(a => new Vector3(...a))), m = new Mesh(new TubeGeometry(c, 12, 0.075, 8), skin), e = new Mesh(new SphereGeometry(0.06, 8, 6), tip); m.scale.z = 1.25; m.castShadow = true; e.position.set(0.41, 0.045, 0); arm.add(m, e); arm.rotation.y = i * Math.PI / 2 + 0.5; g.add(arm); }
  const stem = new Mesh(new CylinderGeometry(0.035, 0.06, 0.16, 8), tip); stem.position.y = 0.34; stem.rotation.z = 0.25; g.add(stem); g.scale.setScalar(0.74); const o = new Group(); o.add(g); return o;
}

export function makeConfetti(n) {
  const mesh = new InstancedMesh(new PlaneGeometry(0.08, 0.12), new MeshBasicMaterial({ side: DoubleSide }), n), o = new Object3D(), r = seeded(77), c = new Color(), from = [0, 0];
  const l = Array.from({ length: n }, (_, i) => { mesh.setColorAt(i, c.set(["#f3c33d", "#fff3d6", "#4fa86b", "#6aa8d8", "#f08a5a"][i % 5])); return [i % 2 ? 1 : -1, 0.5 + r() * 1.3, 1.6 + r() * 1.5, r() * 9, r() * 0.3, r() * 2 - 1.2]; });
  mesh.frustumCulled = false; mesh.count = 0;
  return { mesh, at(x, z) { from[0] = x; from[1] = z; }, set(s) { mesh.count = s > 0 && s < 3 ? n : 0; if (!mesh.count) return; l.forEach(([way, v, up, w, late, z], i) => { const t = Math.max(0, s - late), air = Math.min(t, 0.5 + t * 0.6); o.position.set(from[0] + way * (0.45 + v * air), Math.max(0.03, 0.3 + up * t - 2.2 * t * t), from[1] - 0.3 + z * Math.min(1, t)); o.rotation.set(w + t * 7, w * 2 + t * 5, w); o.scale.setScalar(t > 0 ? Math.min(1, t * 8) * (1 - Math.max(0, (s - 2.4) / 0.6)) : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; } };
}

// 頒獎台：第壹名在中間最高，第二名在左、第三名在右；第四、第五名站在兩邊的地上
export function makePodium() {
  const g = new Group(), gold = mat("brass"), cloth = mat("velvet", { color: "#a3222f" }), Z = 0.95, steps = [[0, 1.42, 1.02], [-1.3, 1.16, 0.7], [1.3, 1.16, 0.46]], faces = steps.map(([x, w, h], i) => {
    const o = new Group(), c = canvasOf(Math.round(w * 200), Math.round(h * 200), () => {}), t = texOf(c), body = box(w, h, Z, new MeshLambertMaterial({ color: "#7a4426" }), 0, h / 2, 0), top = box(w + 0.06, 0.07, Z + 0.06, gold, 0, h, 0), rug = box(w - 0.12, 0.03, Z - 0.08, cloth, 0, h + 0.045, 0), front = flat(w - 0.02, h - 0.04, new MeshLambertMaterial({ map: t, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.28 }), 0, h / 2, Z / 2 + 0.006);
    [body, top, rug].forEach(m => { m.castShadow = m.receiveShadow = true; }); o.add(body, top, rug, front); o.position.x = x; g.add(o); return [c, t, i]; });
  let told = "";
  g.userData.names = order => { const key = order.join(); if (key === told) return; told = key; faces.forEach(([c, t, i]) => { const q = c.getContext("2d"), w = c.width, h = c.height, l = q.createLinearGradient(0, 0, 0, h); l.addColorStop(0, "#f6d27a"); l.addColorStop(1, "#c08a30"); q.fillStyle = l; q.fillRect(0, 0, w, h); q.strokeStyle = "#8a5a1c"; q.lineWidth = 5; q.strokeRect(9, 9, w - 18, h - 18); q.fillStyle = "#3a1d0c"; q.textBaseline = "middle"; const n = Math.min(92, h * 0.62), m = n * 0.62, name = NAME[order[i]]; q.font = `900 ${n}px ${FONT}`; const a = n * 0.62, b = m * name.length, x = (w - a - b - 14) / 2; q.textAlign = "left"; q.fillText(String(i + 1), x, h / 2 + 2); q.font = `900 ${m}px ${FONT}`; q.fillText(name, x + a + 14, h / 2 + 4); t.needsUpdate = true; }); };
  g.userData.rise = k => { g.scale.y = Math.max(0.001, k); }; g.userData.spots = [[0, 1.08, 0.12, 1.5], [-1.3, 0.76, 0.12, 1.12], [1.3, 0.52, 0.12, 1.12], [-2.4, 0, 0.3, 0.92], [2.4, 0, 0.3, 0.92]]; return g;
}

export function makeRain(n) {
  const mesh = new InstancedMesh(new PlaneGeometry(0.09, 0.15), new MeshBasicMaterial({ side: DoubleSide }), n), o = new Object3D(), r = seeded(41), c = new Color(); let x0 = 0;
  const l = Array.from({ length: n }, (_, i) => { mesh.setColorAt(i, c.set(["#f3c33d", "#fff3d6", "#4fa86b", "#6aa8d8", "#f08a5a", "#e58aa0"][i % 6])); return [(r() - 0.5) * 13, -1.9 + r() * 3.6, 4.4 + r() * 1.2, r() * 1.7, 1.45 + r() * 0.55, r() * 9]; }); // 左右、前後、多高、晚幾秒、掉多快、怎麼轉
  mesh.frustumCulled = false; mesh.count = 0;
  return { mesh, at(x) { x0 = x; }, set(s, still) { mesh.count = s > 0 ? n : 0; if (!mesh.count) return; l.forEach(([x, z, y, late, v, w], i) => { const t = still ? 99 : s - late, down = y - Math.max(0, t) * v, land = down < 0.02, a = land ? y / v : Math.max(0, t); o.position.set(x0 + x + 0.16 * Math.sin(w + a * 3), land ? 0.02 + i * 0.0002 : down, z); o.rotation.set(land ? -Math.PI / 2 : w + a * 4, land ? 0 : w * 2 + a * 3, w); o.scale.setScalar(t > 0 ? 1 : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; } };
}
