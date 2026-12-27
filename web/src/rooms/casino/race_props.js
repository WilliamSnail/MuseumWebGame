// ================================================================
//  賽馬的零件和小東西（three.js，12-26，決定 0265）：race_3d.js 用。彩帶那些照跑道之間隔 GAP 做；第 0 條在最裡面。
//    floorAt、flat、box、many、onUv、tinted、weld、carpetOf、checkTex、signTex、artRatio、hangArt   做賽道的零件（race_course.js 用）
//    makeTape()                   衝線的彩帶；.userData.cut(0～1, 哪壹條跑道) 從哪裡斷、斷開多少
//    makeCushion(圖, 誰丟的, 好了)、makeBanana()   抱枕、香蕉皮
//    makePodium()                 頒獎台；.userData.names(名次) 換名字、.rise(0～1) 從地上升起來、.spots 五個人站哪 [x, 高, z, 多大]，照名次
//    makeDust(n)                  腳後面的灰塵 .put、爬坡甩出來的汗 .drop；合成壹次畫，.rest(畫幾個)
//    makeRain(n)                  頒獎的彩帶，從上面撒；.at(x)、.set(秒, 不演)，落地就躺著
//    makeConfetti(n)              紙片；.at(x, z)、.set(秒)，0 是收起來
// ================================================================
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, loadImg, seeded, texOf } from "../../fx/gl_stage.js";

export const GAP = 1.05, laneZ = p => (p - 2) * GAP;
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

// 只用圖的哪壹格（uv 左下右上）；整塊塗壹個顏色
export const onUv = (o, [a, b, c, d]) => { const q = o.geometry.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, a + (c - a) * q.getX(i), b + (d - b) * q.getY(i)); return o; };
export const tinted = (o, color) => { const c = new Color(color), n = o.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); o.geometry.setAttribute("color", new BufferAttribute(a, 3)); return o; };
// 不會動的東西：同壹種材質的合成壹塊，壹次畫完。只收 g 下面第壹層的；很多個壹樣的（many）和 stay 的不動
export function weld(g) {
  const sets = new Map(); g.children.filter(o => o.isMesh && !o.isInstancedMesh && !o.userData.stay).forEach(o => { const k = o.material.uuid + o.castShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); });
  for (const list of sets.values()) {
    if (list.length < 2) continue; const kinds = ["position", "normal", "uv", ...(list[0].geometry.attributes.uv1 ? ["uv1"] : []), ...(list[0].material.vertexColors ? ["color"] : [])], data = Object.fromEntries(kinds.map(k => [k, []])), idx = []; let from = 0;
    list.forEach(o => { o.updateMatrix(); const q = o.geometry, n = q.attributes.position.count; q.applyMatrix4(o.matrix); kinds.forEach(k => { const a = q.attributes[k].array; for (let i = 0; i < a.length; i++) data[k].push(a[i]); }); const ix = q.index.array; for (let i = 0; i < ix.length; i++) idx.push(ix[i] + from); from += n; q.dispose(); g.remove(o); });
    const geo = new BufferGeometry(); kinds.forEach(k => geo.setAttribute(k, new BufferAttribute(new Float32Array(data[k]), k.startsWith("uv") ? 2 : 3))); geo.setIndex(idx); const o = new Mesh(geo, list[0].material); o.castShadow = list[0].castShadow; o.receiveShadow = list[0].receiveShadow; o.renderOrder = list[0].renderOrder; g.add(o);
  }
}

// 牆上的畫：圖照原本的長寬放進框裡
export const artRatio = art => { const b = ((art.svg.match(/<svg[^>]*viewBox="([^"]+)"/) || [])[1] || "0 0 1 1").split(/[\s,]+/).map(Number); return b[2] / b[3] || 1; };
export async function hangArt(pic, art, small) {
  const a = artRatio(art), im = await loadImg(art.svg.replace(/<svg[^>]*>/, t => t.replace(/\s(width|height)="[^"]*"/g, () => "")));
  if (!im) return; const W = a > 1 ? 256 : 256 * a, H = a > 1 ? 256 / a : 256, s = (small ? 160 : 256) / 256; pic.show(texOf(canvasOf(Math.round(W * s), Math.round(H * s), (g, w, h) => { g.fillStyle = "#efe3c8"; g.fillRect(0, 0, w, h); g.drawImage(im, (256 - W) / 2 * (im.width / 256), (256 - H) / 2 * (im.height / 256), W * (im.width / 256), H * (im.height / 256), 0, 0, w, h); })), a);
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
  if (svg) loadImg(svg).then(im => { if (!im || !g.parent) return; const t = texOf(canvasOf(192, 192, c => c.drawImage(im, 0, 0, 192, 192))), top = flat(0.86, 0.86, new MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.3, side: DoubleSide, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.3 }), 0, 0.34, -0.02); top.rotation.x = -0.5; top.castShadow = true; m.visible = false; g.userData.pic = true; g.add(top); ready(); }); // 館友自己做的那壹個：靠著放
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

// 衝壹下的灰塵：從腳後面壹團壹團冒出來，變大、飄高、散掉。put(第幾團, 位置, 冒出來多久 0～1, 往哪邊)；用不到的叫 rest(從第幾團)
// 左半灰塵、右半汗滴，每個自己說用哪半（kind）
const wetTex = () => texOf(canvasOf(128, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, "#f3e3c0f0"); r.addColorStop(0.55, "#f3e3c090"); r.addColorStop(1, "#f3e3c000"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.beginPath(); g.moveTo(96, 4); g.quadraticCurveTo(116, 32, 114, 42); g.arc(96, 42, 18, 0, Math.PI); g.quadraticCurveTo(76, 32, 96, 4); g.closePath(); g.fillStyle = "#7fd0ff"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#22507a"; g.stroke(); g.fillStyle = "#ffffff"; g.beginPath(); g.arc(90, 42, 5, 0, 7); g.fill(); }));
export function makeDust(n) {
  const kind = new InstancedBufferAttribute(new Float32Array(n), 1), geo = new PlaneGeometry(1, 1).setAttribute("kind", kind), m = new MeshBasicMaterial({ map: wetTex(), transparent: true, depthWrite: false }); m.customProgramCacheKey = () => "race-dust"; m.onBeforeCompile = sh => { sh.vertexShader = "attribute float kind;\n" + sh.vertexShader.replace("#include <uv_vertex>", () => "#include <uv_vertex>\nvMapUv.x = (vMapUv.x + kind) * 0.5;"); };
  const mesh = new InstancedMesh(geo, m, n), d = new Object3D(), set = (i, k) => { d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); kind.array[i] = k; }; mesh.frustumCulled = false; mesh.visible = false;
  return { mesh, n, drop(i, { x, y, z }, u, side) { d.position.set(x + side * (0.3 + 0.55 * u), y + 0.7 * u - 1.4 * u * u, z + 0.2); d.scale.set(0.21, 0.28, 1).multiplyScalar(1 - Math.max(0, u - 0.75) / 0.25); set(i, 1); },
    put(i, { x, y, z }, u, back, size = 1) { const w = Math.sin(i * 7.3), k = 1 - (1 - u) ** 2; d.position.set(x - back * (0.3 + 0.35 * k) + 0.12 * w, y + 0.12 + 0.34 * k + 0.06 * w, z + 0.08 + 0.1 * Math.cos(i * 4.1)); d.scale.setScalar(size * (0.35 + 0.65 * k) * (1 - Math.max(0, u - 0.55) / 0.45) * (0.85 + 0.25 * w)); set(i, 0); },
    rest(i) { mesh.count = i; mesh.visible = i > 0; mesh.instanceMatrix.needsUpdate = kind.needsUpdate = true; } };
}
export function makeRain(n) {
  const mesh = new InstancedMesh(new PlaneGeometry(0.09, 0.15), new MeshBasicMaterial({ side: DoubleSide }), n), o = new Object3D(), r = seeded(41), c = new Color(); let x0 = 0;
  const l = Array.from({ length: n }, (_, i) => { mesh.setColorAt(i, c.set(["#f3c33d", "#fff3d6", "#4fa86b", "#6aa8d8", "#f08a5a", "#e58aa0"][i % 6])); return [(r() - 0.5) * 13, -1.9 + r() * 3.6, 4.4 + r() * 1.2, r() * 1.7, 1.45 + r() * 0.55, r() * 9]; }); // 左右、前後、多高、晚幾秒、掉多快、怎麼轉
  mesh.frustumCulled = false; mesh.count = 0;
  return { mesh, at(x) { x0 = x; }, set(s, still) { mesh.count = s > 0 ? n : 0; if (!mesh.count) return; l.forEach(([x, z, y, late, v, w], i) => { const t = still ? 99 : s - late, down = y - Math.max(0, t) * v, land = down < 0.02, a = land ? y / v : Math.max(0, t); o.position.set(x0 + x + 0.16 * Math.sin(w + a * 3), land ? 0.02 + i * 0.0002 : down, z); o.rotation.set(land ? -Math.PI / 2 : w + a * 4, land ? 0 : w * 2 + a * 3, w); o.scale.setScalar(t > 0 ? 1 : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; } };
}
