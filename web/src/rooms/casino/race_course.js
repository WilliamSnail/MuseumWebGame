// ================================================================
//  賽馬的賽道（three.js，決定 0270）：照 shared/casino/race_track.js 做出來的那壹條長出走廊、橋、坡、欄杆、終點。race_3d.js 用。
//    makeCourse(v, { arts, small, ready })  v 讀 L、track、ver、wax；沒有 track 的（換版以前的場）當壹條直線
//      .userData.at(第幾格, 哪壹條)   那壹格在哪 { x, y, z, a 往哪個方向 }；哪壹條可以是小數，-0.7～4.7 是走廊的兩邊
//      .userData.gate(0～1)          閘門開多少
//      .userData.stage               頒獎的地方 { x, z }：賽道外面另外壹塊，自己有牆
//      .userData.track               賽道本身
//  跑道只比佩佩窄壹點點（美術統籌 12-26：太寬的話佩佩看起來很小，橋也會蓋住整群）；高度放大 HIGH 倍，帽子才不會穿過橋。
// ================================================================
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry } from "three";
import { casTrackMake } from "../../../../shared/casino/race_track.js";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, texOf } from "../../fx/gl_stage.js";
import { turnTrack } from "./race_turn.js";
import { FONT, FRAME, LANE, NAME, box, carpetOf, checkTex, flat, floorAt, hangArt, many, signTex } from "./race_props.js";

const HIGH = 1.5, LANE_W = 0.75; // LANE_W：race_track.js 的跑道間距
const straight = L => { const cell = 1.6, gap = 0.75, lane = (d, i) => ({ x: d * cell, y: (i - 2) * gap, h: 0, 方向角: 0 }); return { L, cells: new Array(L).fill("flat"), slopes: [], crossings: [], cellLen: cell, closed: false, lane, at: d => lane(d, 2) }; };
export const courseTrack = v => (v.track === undefined ? straight(v.L) : turnTrack(casTrackMake(v.track, { ver: v.ver, L: v.L })));

// 第 d 格、第 i 條在哪。急彎內側的路邊會超過轉彎的圓心、打折翻面，停在圓心前面壹點點
// 中線每個位置只算壹次：路面、金線、欄杆問的都是同壹批位置，不記起來的話手機要多卡半秒
export function placeOn(T) {
  const m = T.lane(0, 2), o = T.lane(0, 3), step = -(o.x - m.x) * Math.sin(m.方向角) + (o.y - m.y) * Math.cos(m.方向角), seen = new Map(); // step：往旁邊壹條是幾單位；有的賽道 0 號跑道在左邊、有的在右邊，所以有正有負
  const mid = d => {
    let q = seen.get(d); if (q) return q; const p = T.lane(d, 2); let bend = 0;
    if (d > 0 && d < T.L) { const l = Math.sin(p.方向角 - T.lane(d - 0.02, 2).方向角), r = Math.sin(T.lane(d + 0.02, 2).方向角 - p.方向角); bend = (Math.abs(l) > Math.abs(r) ? l : r) / (0.02 * T.cellLen); }
    q = { x: p.x, y: p.h * HIGH, z: p.y, a: p.方向角, sin: Math.sin(p.方向角), cos: Math.cos(p.方向角), most: 0.985 / Math.max(1e-6, Math.abs(bend)), side: Math.sign(bend) }; if (seen.size > 9000) seen.clear(); seen.set(d, q); return q;
  };
  return (d, i) => { const q = mid(d); let off = (i - 2) * step; if (off * q.side > q.most) off = q.side * q.most; return { x: q.x - q.sin * off, y: q.y, z: q.z + q.cos * off, a: q.a }; };
}

export function makeCourse(v, { arts, small, ready }) {
  const T = courseTrack(v), g = new Group(), { L } = T, brass = mat("brass"), rope = mat("velvet", { color: "#a3222f" });
  const at = placeOn(T), from = T.closed ? 0 : -3.6, to = T.closed ? L : L + 4;
  // 沿著路線鋪壹條帶子：左右各在哪（用跑道算），高多少，貼圖幾格重複壹次，每格什麼顏色
  const strip = (a, b, l, r, up, m, tint, every = 2) => {
    const n = Math.ceil((b - a) * 10), pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), col = new Float32Array((n + 1) * 6), idx = [], c = new Color();
    for (let k = 0; k <= n; k++) { const d = a + (b - a) * k / n, p = at(d, l), q = at(d, r); pos.set([p.x, p.y + up, p.z, q.x, q.y + up, q.z], k * 6); uv.set([d / every, 0, d / every, 1], k * 4); c.set(tint ? tint(d) : "#ffffff"); col.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6); if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); }
    const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setAttribute("color", new BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const o = new Mesh(geo, m); o.receiveShadow = true; g.add(o); return o;
  };
  // 橋的側面：從路面往下壹塊板子厚
  const skirt = (a, b, i, thick, m) => { const n = Math.ceil((b - a) * 10), pos = [], idx = []; for (let k = 0; k <= n; k++) { const p = at(a + (b - a) * k / n, i), low = Math.max(0, p.y - thick); pos.push(p.x, p.y, p.z, p.x, low, p.z); if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); } const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals(); const o = new Mesh(geo, m); g.add(o); return o; };
  const cellAt = d => T.cells[Math.max(0, Math.min(L - 1, Math.floor(d)))], tint = d => ({ up: "#ffd0a0", down: "#9a7c9c" }[d < 0 || d >= L ? "" : cellAt(d)] || "#ffffff");

  // 房間：木地板、後面壹整面牆
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let d = from; d <= to; d += 0.5) { const p = at(d, 2); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const W = x1 - x0 + 50, D = z1 - z0 + 40, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wood = floorAt(W, D, mat("wood", { color: v.wax ? "#c08a58" : "#a87850", rough: v.wax ? 0.14 : 0.75, repeat: [W / 5, D / 5] }), cx, -0.03, cz); wood.receiveShadow = true; g.add(wood);

  // 路面：底板、五條地毯、兩邊的金線
  const deck = new MeshLambertMaterial({ color: "#4a2418", side: DoubleSide }), edge = new MeshLambertMaterial({ color: "#7a4426", side: DoubleSide }), gold = new MeshLambertMaterial({ color: "#f2c04a", emissive: "#f2b030", emissiveIntensity: 0.45, side: DoubleSide });
  [[-0.72, -0.46], ...[0, 1, 2, 3].map(p => [p + 0.46, p + 0.54]), [4.46, 4.72]].forEach(([a, b]) => { strip(from, to, a, b, 0.002, deck).castShadow = true; }); // 只鋪縫：彎著上坡的路面是扭的，整片鋪在地毯下面會刺穿上來
  LANE.forEach((c, p) => { const t = carpetOf(c); t.offset.x = 0; strip(from, L, p - 0.46, p + 0.46, 0.004, new MeshLambertMaterial({ map: t, vertexColors: true, side: DoubleSide }), tint).castShadow = true; const k = checkTex(); strip(L, L + 0.5, p - 0.46, p + 0.46, 0.006, new MeshLambertMaterial({ map: k, side: DoubleSide }), null, 0.25); if (!T.closed) strip(L + 0.5, to, p - 0.46, p + 0.46, 0.004, new MeshLambertMaterial({ map: t, side: DoubleSide })); });
  // 離開地面的壹段壹段：側面、金邊、柱子
  const high = []; let run = null; for (let d = from; d <= to; d += 0.25) { if (at(d, 2).y > 0.04) { if (!run) high.push(run = [d, d]); run[1] = d; } else run = null; }
  const pillar = [], under = d => T.crossings.some(c => Math.abs(c.over - d) < 2.4);
  high.forEach(([a, b]) => { [-0.72, 4.72].forEach(i => { skirt(a, b, i, 0.24, edge); strip(a, b, i - 0.07, i + 0.07, 0.03, gold); }); for (let d = a + 0.6; d < b; d += 2) if (!under(d)) [-0.5, 4.5].forEach(i => { const p = at(d, i); if (p.y > 0.4) pillar.push(p); }); });
  if (pillar.length) g.add(many(new CylinderGeometry(0.1, 0.13, 1, 10), edge, pillar, (o, p) => { o.position.set(p.x, (p.y - 0.2) / 2, p.z); o.scale.y = p.y - 0.2; }));

  // 兩邊的矮欄杆：黃銅柱子、紅絨繩
  const post = [], sag = [], bar = new CylinderGeometry(0.024, 0.024, 1, 6); [-0.66, 4.66].forEach(i => { let was = null; for (let d = 1; d <= L - 0.6; d += 0.125) { const p = at(d, i); if (was && Math.hypot(p.x - was.x, p.z - was.z) < (Math.abs(Math.sin(2 * p.a)) > 0.02 ? 0.9 : 2)) continue; post.push(p); if (was) sag.push([was, p]); was = p; } });
  g.add(many(new CylinderGeometry(0.03, 0.04, 0.4, 8), brass, post, (o, p) => o.position.set(p.x, p.y + 0.2, p.z)), many(new SphereGeometry(0.055, 8, 6), brass, post, (o, p) => o.position.set(p.x, p.y + 0.42, p.z)), many(bar, rope, sag, (o, [p, q]) => { o.position.set((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.3, (p.z + q.z) / 2); o.up.set(0, 1, 0); const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); o.rotation.order = "YZX"; o.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x); o.rotation.z = Math.asin((q.y - p.y) / len) - Math.PI / 2; o.scale.y = len; }));

  // 地上的箭頭：平的淡淡的，每 4 格壹個；上坡、下坡每格壹條橫過五條跑道的
  const arrow = (color, w) => new MeshBasicMaterial({ map: texOf(canvasOf(64, 128, c => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.moveTo(18, 14); c.lineTo(46, 64); c.lineTo(18, 114); c.stroke(); })), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide });
  // 同壹種箭頭合成壹次畫（分開畫的話，坡長的賽道光箭頭就要多畫壹百多次）
  const lie = (list, w, h, m) => { if (!list.length) return; const o = many(new PlaneGeometry(w, h), m, list, (q, [d, i]) => { const p = at(d, i), n = at(d + 0.2, i); q.rotation.set(-Math.PI / 2, -p.a, Math.atan2(n.y - p.y, Math.hypot(n.x - p.x, n.z - p.z)), "YZX"); q.position.set(p.x, p.y + 0.02, p.z); }); g.add(o); };
  const soft = arrow("#fff3cfb0", 10), upM = arrow("#ffffff", 13), downM = arrow("#8fe0ff", 13);
  const calm = []; for (let d = 4; d < L - 2; d += 5) if (!["up", "down"].includes(cellAt(d))) calm.push([d + 0.5, 2]); lie(calm, 0.5, 0.9, soft);
  [[1, upM], [-1, downM]].forEach(([dir, m]) => lie(T.slopes.filter(s => (s.dir > 0 ? 1 : -1) === dir).flatMap(s => Array.from({ length: s.cells * 5 }, (_, n) => [s.from + Math.floor(n / 5) + 0.5, n % 5])), 0.5, 0.6, m));

  // 字：起點的名字、格子號碼、上坡下坡的牌子。字壹直是正的，不跟著路轉
  const words = (text, w, h, fg, bg) => new MeshLambertMaterial({ map: texOf(canvasOf(w, h, c => { if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 14); c.fill(); c.strokeStyle = "#ffe9bd"; c.lineWidth = 5; c.stroke(); } c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${Math.round(h * 0.62)}px ${FONT}`; c.fillText(text, w / 2, h / 2 + 3); })), transparent: true, side: DoubleSide, emissive: "#ffffff", emissiveIntensity: 0.12 });
  NAME.forEach((n, p) => { const q = at(1.05, p), k = Math.abs(Math.sin(q.a)) > 0.5 ? 0.82 : 1; g.add(floorAt(0.8 * k, 0.5 * k, words(n, 128, 80, "#fff3d6"), q.x, q.y + 0.03, q.z)); });
  const front = d => { const a = at(d, -1.05), b = at(d, 5.05); return Math.abs(a.z - b.z) > 1 ? (a.z > b.z ? a : b) : a.x > b.x ? a : b; }, back = d => { const a = at(d, -1.1), b = at(d, 5.1); return Math.abs(a.z - b.z) > 1 ? (a.z < b.z ? a : b) : a.x < b.x ? a : b; };
  for (let d = 5; d < L; d += 5) { const q = front(d - 0.5); g.add(floorAt(0.9, 0.57, words(String(d), 110, 70, "#f3d592"), q.x, q.y + 0.03, q.z)); }
  T.slopes.forEach(s => { const q = back(s.from + 0.2), m = flat(1.5, 0.62, words(s.dir > 0 ? "上坡 ↗" : "下坡 ↘", 190, 78, s.dir > 0 ? "#3a1d0c" : "#ffffff", s.dir > 0 ? "#ffd34d" : "#2f6f8f"), q.x, q.y + 0.75, q.z); m.rotation.x = -0.45; g.add(m, box(0.05, 0.6, 0.05, brass, q.x, q.y + 0.3, q.z - 0.05)); });
  if (v.wax) [3.5, L * 0.55].forEach(d => { const q = back(d), m = flat(0.6, 0.74, new MeshLambertMaterial({ map: signTex(), side: DoubleSide }), q.x, q.y + 0.36, q.z); m.rotation.x = -0.3; g.add(m); });

  // 畫：直的路後面有空地的地方，立壹塊矮矮的展示牆。後面有別段路的不放，不會擋到
  const wall = new MeshLambertMaterial({ color: "#a87a58" }), blank = new MeshLambertMaterial({ color: "#e9dcc0" }), wood3 = {}, samples = []; for (let d = from; d <= to; d += 0.5) samples.push([d, at(d, 2)]);
  const pics = arts.map(() => ({ list: [], show(map, a) { if (!g.parent) { map.dispose(); return; } const m = new MeshLambertMaterial({ map, color: "#c8bcb0" }); this.list.forEach(([f, p]) => { const w = Math.min(1.9, 1.2 * a), h = w / a; p.material = m; p.scale.set(w / 1.06, h / 1.06, 1); f.scale.set((w + 0.16) / 1.22, (h + 0.16) / 1.22, 1); }); } })); let hung = 0;
  const board = (x, y, z) => { const k = arts.length ? hung++ % arts.length : -1, fr = k < 0 ? "gold" : arts[k].frame || "gold", b = box(2.7, 1.9, 0.12, wall, x, y + 0.95, z), f = box(1.22, 1.22, 0.09, wood3[fr] || (wood3[fr] = new MeshLambertMaterial({ color: FRAME[fr] || FRAME.gold })), x, y + 1.02, z + 0.08), p = flat(1.06, 1.06, blank, x, y + 1.02, z + 0.135); b.castShadow = true; g.add(b, f, p, box(2.8, 0.07, 0.2, brass, x, y + 1.92, z)); if (k >= 0) pics[k].list.push([f, p]); };
  let last = -9; for (let d = 1.5; d < L - 1; d += 0.5) { const p = at(d, 2); if (d - last < 2.2 || Math.abs(Math.sin(p.a)) > 0.05 || p.y > 0.05) continue; const z = p.z - 2.9 * LANE_W - 0.7; if (samples.some(([, q]) => Math.abs(q.x - p.x) < 1.35 + 2.9 * LANE_W && q.z < z + 2.7 * LANE_W && q.z > z - 2.9 * LANE_W - 2.4)) continue; board(p.x, 0, z); last = d; }

  // 頒獎的地方：賽道下面另外壹塊，後面壹面牆
  const S = { x: cx, z: z1 + 60 }, floor2 = floorAt(40, 16, mat("wood", { color: "#7d5236", rough: 0.6, repeat: [8, 3] }), S.x, -0.02, S.z + 3), wall2 = flat(40, 12, new MeshLambertMaterial({ color: "#a87a58" }), S.x, 5, S.z - 2.4); floor2.receiveShadow = wall2.receiveShadow = true; g.add(floor2, wall2, box(40, 0.3, 0.1, mat("wood", { color: "#8f5a32", repeat: [12, 0.3] }), S.x, 0.15, S.z - 2.3)); [-6.4, -3.8, 3.8, 6.4].forEach(x => board(S.x + x, 0.15, S.z - 2.3));
  arts.forEach((a, k) => hangArt(pics[k], a, small).then(ready));

  // 起跑的閘門
  const doors = [], leaf = mat("enamel", { color: "#2c6b4a" }), g0 = at(0.2, 2); for (let k = 0; k <= 5; k++) { const q = at(0.2, k - 0.5); g.add(box(0.07, 0.62, 0.07, brass, q.x, q.y + 0.31, q.z)); }
  [0, 1, 2, 3, 4].forEach(p => [-1, 1].forEach(s => { const d = new Group(), b = box(0.04, 0.34, LANE_W * 0.44, leaf, 0, 0.3, -s * LANE_W * 0.22); b.castShadow = true; d.add(b); const q = at(0.2, p), o = new Group(); d.position.z = s * LANE_W * 0.46; o.add(d); o.position.set(q.x, q.y, q.z); o.rotation.y = -g0.a; g.add(o); doors.push([d, s]); }));
  g.userData = { at, track: T, stage: S, cell: T.cellLen, laneW: LANE_W, gate: k => doors.forEach(([d, s]) => { d.rotation.y = s * 1.5 * k; }) };
  return g;
}
