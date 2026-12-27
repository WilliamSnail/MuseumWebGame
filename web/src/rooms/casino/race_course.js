// ================================================================
//  賽馬的賽道（three.js，決定 0270）：照 shared/casino/race_track.js 做出來的那壹條長出展廳、橋、坡、欄杆、終點。race_3d.js 用。
//    makeCourse(v, { arts, small, ready })  v 讀 L、track、ver、wax、until；沒有 track 的（換版以前的場）當壹條直線
//      .userData.at(第幾格, 哪壹條)   那壹格在哪 { x, y, z, a 往哪個方向 }；哪壹條可以是小數，-0.7～4.7 是走廊的兩邊
//      .userData.gate(0～1)          閘門開多少
//      .userData.stage               頒獎的地方 { x, z }：賽道外面另外壹塊，自己有牆
//      .userData.track               賽道本身
//      .userData.peek                橋底下的佩佩看得到（race_peek.js）
//      .userData.signs               上坡下坡的牌子立在哪；null 是沒地方立、鋪在地上（.laid 鋪在哪、多大）
//      .userData.spots               展品放哪（race_show.js）
//      .userData.sky                 這壹場的顏色和燈（race_hall.js 的 SKY）
//  跑道只比佩佩窄壹點點（美術統籌 12-26：太寬的話佩佩看起來很小，橋也會蓋住整群）；高度放大 HIGH 倍，帽子才不會穿過橋。
//  整條賽道大約 13 次畫完：路面壹張圖、字和箭頭壹張圖、畫壹張圖，其他照材質合起來（weld）。加東西時不要每個都開新的材質。
//  整片地板和路佔滿畫面，每壹點多讀壹次圖就會慢：路讀圖取 2 份、牆 1 份（anisotropy），光圈不要在 shader 裡壹圈壹圈算。
// ================================================================
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SphereGeometry } from "three";
import { casTrackMake } from "../../../../shared/casino/race_track.js";
import { mat } from "../../fx/gl_mats.js";
import { canvasOf, texOf } from "../../fx/gl_stage.js";
import { turnTrack } from "./race_turn.js";
import { LAMP, SKY, STONE, TILE, poolLight, selfLit, skyOf, stoneMat, tileMat } from "./race_hall.js";
import { putShow, spotsOf } from "./race_show.js";
import { makePeek } from "./race_peek.js";
import { FONT, FRAME, LANE, NAME, artRatio, box, carpetOf, checkTex, flat, floorAt, hangArt, many, onUv, signTex, tinted, weld } from "./race_props.js";

export const HIGH = 3; const LANE_W = 0.75; // LANE_W：race_track.js 的跑道間距
const WOOD = "#4a2c1c"; // 掛畫的牆和橫條的深木頭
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

// 壹張大圖裡的壹格壹格：add(寬, 高, 畫法) 回那壹格的 uv
function sheetOf(W, H) {
  const c = canvasOf(W, H, () => {}), g = c.getContext("2d"); let x = 0, y = 0, row = 0;
  return { c, tex: texOf(c), add(w, h, draw) { if (x + w + 4 > W) { x = 0; y += row + 4; row = 0; } const X = x, Y = y; x += w + 4; row = Math.max(row, h); g.save(); g.translate(X, Y); draw(g, w, h); g.restore(); return { x: X, y: Y, w, h, uv: [(X + 1) / W, 1 - (Y + h - 1) / H, (X + w - 1) / W, 1 - (Y + 1) / H] }; } };
}
const ROWS = 8, DECK = 5, GOLD = 6, CHECK = 7; // 路面那張圖從上到下：五條地毯、縫、金線、終點的格子

export function makeCourse(v, { arts, small, ready }) {
  const T = courseTrack(v), g = new Group(), { L } = T, time = skyOf(v), sky = SKY[time], brass = mat("brass"), rope = mat("velvet", { color: "#a3222f" }), paint = new MeshLambertMaterial({ vertexColors: true }), cast = o => { o.castShadow = true; return o; };
  const at = placeOn(T), from = T.closed ? 0 : -3.6, to = T.closed ? L : L + 4, cellAt = d => T.cells[Math.max(0, Math.min(L - 1, Math.floor(d)))], white = new Color("#ffffff");
  // 坡畫成壹階壹階的樓梯：每壹格靠高的那邊壹條亮邊，過了邊是暗的；整段越高越亮。只是顏色，路還是平滑的，腳不會陷進去。朝鏡頭或背對鏡頭的直坡只看得到路面，整段壹個顏色的話像平的（翊文 12-27）
  const LOW = { up: new Color("#8a4a5c"), down: new Color("#54506e") }, TOP = { up: new Color("#ffe2ac"), down: new Color("#d9c4d8") }, mix = new Color();
  const slopeAt = d => { const s = T.slopes.find(q => d >= q.from && d <= q.from + q.cells); if (!s) return white; const up = s.dir > 0, k = up ? (d - s.from) / s.cells : 1 - (d - s.from) / s.cells, key = up ? "up" : "down"; mix.copy(LOW[key]).lerp(TOP[key], k); const u = (d - s.from) % 1, w = up ? u : 1 - u; mix.multiplyScalar(w > 0.88 ? 1.5 : 0.56 + 0.54 * Math.min(1, w / 0.4)); const flat = 1 - k * s.cells / 2; return flat > 0 ? mix.lerp(white, flat * flat * (3 - 2 * flat)) : mix; }; // 最底兩階慢慢變回平路的顏色，不然接到平路像又往上壹階
  const edges = T.slopes.flatMap(s => Array.from({ length: s.cells + 1 }, (_, k) => s.from + k)); // 每壹階的邊：前後各多放壹排點，邊才利
  const lamp = d => 1 + sky.lamp * (Math.cos(d * Math.PI / LAMP) ** 6 - 0.3), bricks = stoneMat(time); // 每隔幾格壹盞燈，照到的地方比較亮、比較黃；白天淡

  // 沿著路切幾段：彎的、有坡的每格 10 段，直的平路隔 0.5 格就好（少畫很多三角形，看起來壹樣）
  const cuts = (a, b) => { const n = Math.ceil((b - a) * 10), ds = [a]; let last = at(a, 2); for (let k = 1; k <= n; k++) { const d = a + (b - a) * k / n, p = at(d, 2), next = at(Math.min(b, d + (b - a) / n), 2); if (k === n || d - ds[ds.length - 1] > 0.45 || Math.abs(Math.sin(next.a - last.a)) > 0.01 || Math.abs(next.y - last.y) > 0.004) { ds.push(d); last = p; } } return ds; };
  // 路面：全部的帶子合成壹塊，壹張圖
  const road = { pos: [], uv: [], col: [], idx: [] };
  const strip = (a, b, l, r, up, row, bright = 1, every = 2, tint = false) => {
    const ds = cuts(a, b); if (tint) { edges.forEach(e => { if (e > a && e < b) ds.push(e - 0.004, e + 0.004); }); ds.sort((x, y) => x - y); } const n = ds.length - 1, base = road.pos.length / 3, v0 = 1 - (row + 0.985) / ROWS, v1 = 1 - (row + 0.015) / ROWS;
    for (let k = 0; k <= n; k++) { const d = ds[k], p = at(d, l), q = at(d, r), c = tint ? slopeAt(d) : white, lit = lamp(d), m = bright * lit * (1 + 0.09 * p.y), cool = lit > 1 ? 1 - (lit - 1) * 0.45 : 1; road.pos.push(p.x, p.y + up, p.z, q.x, q.y + up, q.z); road.uv.push(d / every, v0, d / every, v1); for (let i = 0; i < 2; i++) road.col.push(c.r * m, c.g * m * (1 + cool) / 2, c.b * m * cool); if (k < n) { const i = base + k * 2; road.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } }
  };
  [[-0.72, -0.46], ...[0, 1, 2, 3].map(p => [p + 0.46, p + 0.54]), [4.46, 4.72]].forEach(([a, b]) => strip(from, to, a, b, 0.002, DECK)); // 只鋪縫：彎著上坡的路面是扭的，整片鋪在地毯下面會刺穿上來
  LANE.forEach((_, p) => { strip(from, L, p - 0.46, p + 0.46, 0.004, p, 1, 2, true); strip(L, L + 0.5, p - 0.46, p + 0.46, 0.006, CHECK, 1, 0.5); if (!T.closed) strip(L + 0.5, to, p - 0.46, p + 0.46, 0.004, p); });

  // 離開地面的：兩邊是石牆，高的地方有拱門；交叉的地方下面有路，只留壹塊板子
  const wall = { pos: [], uv: [], col: [], idx: [] }, STEP = 1.3, SLAB = 0.26, under = d => T.crossings.some(c => Math.abs(c.over - d) < 2.4), high = []; let run = null;
  for (let d = from; d <= to; d += 0.25) { if (at(d, 2).y > 0.04) { if (!run) high.push(run = [d, d]); run[1] = d; } else run = null; }
  const face = (list, uvOf) => { const base = wall.pos.length / 3; list.forEach(([p, low], k) => { wall.pos.push(p.x, p.y, p.z, p.x, low, p.z); wall.uv.push(...uvOf(p, p.y, k), ...uvOf(p, low, k)); const dark = 0.72 + 0.28 * Math.min(1, low / 0.6); wall.col.push(1.06, 1.06, 1.06, dark, dark, dark); if (k < list.length - 1) { const i = base + k * 2; wall.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } }); };
  const brick = (far, y) => [far / STONE, 0.5 + Math.min(1, y / STONE) * 0.5], across = d => { const p = at(d, -0.72), q = at(d, 4.72), wide = Math.hypot(p.x - q.x, p.z - q.z); face([[p, 0], [q, 0]], (_, y, k) => brick(k * wide, y)); };
  high.forEach(([a, b]) => {
    [-0.72, 4.72].forEach(i => strip(a, b, i - 0.07, i + 0.07, 0.03, GOLD, sky.edge));
    const n = Math.max(1, Math.round((b - a) / STEP)); let was = null;
    for (let k = 0; k < n; k++) {
      const d0 = a + (b - a) * k / n, d1 = a + (b - a) * (k + 1) / n, ds = Array.from({ length: 14 }, (_, j) => d0 + (d1 - d0) * j / 13), open = ds.some(under), low = Math.min(...ds.map(d => at(d, 2).y));
      if (was !== null && was !== open) across(d0); was = open;
      [-0.72, 4.72].forEach(i => { let far = 0, last = null; const list = ds.map(d => { const p = at(d, i); if (last) far += Math.hypot(p.x - last.x, p.z - last.z); last = p; p.far = far; return [p, open ? Math.max(0, p.y - SLAB) : 0]; });
        face(list, !open && low > 1 && far > 1.1 ? (p, y) => [p.far / far, y / p.y * 0.5] : (p, y) => brick(p.far + d0 * T.cellLen, y)); });
      // 板子底下：影子從這裡來。路面自己不投影，不然亮的地方會有壹條壹條的網紋
      if (low > SLAB) { const base = wall.pos.length / 3; ds.forEach((d, k2) => { [-0.72, 4.72].forEach(i => { const p = at(d, i); wall.pos.push(p.x, p.y - SLAB, p.z); wall.uv.push(d, 0.75); wall.col.push(sky.under, sky.under, sky.under); }); if (k2 < 13) { const j = base + k2 * 2; wall.idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }); }
    }
  });
  const solid = ({ pos, uv, col, idx }, m) => { const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute("color", new BufferAttribute(new Float32Array(col), 3)); geo.setIndex(idx); geo.computeVertexNormals(); const o = new Mesh(geo, m); o.receiveShadow = true; g.add(o); return o; };
  const roadTex = texOf(canvasOf(128, 128 * ROWS, c => { LANE.forEach((color, p) => c.drawImage(carpetOf(color).image, 0, p * 128)); c.fillStyle = "#4a2418"; c.fillRect(0, DECK * 128, 128, 128); c.fillStyle = "#e0a82e"; c.fillRect(0, GOLD * 128, 128, 128); const k = checkTex().image; for (let i = 0; i < 4; i++) c.drawImage(k, (i % 2) * 64, CHECK * 128 + (i >> 1) * 64, 64, 64); }), true); roadTex.anisotropy = 2; bricks.map.anisotropy = 1; // 斜著看清楚的程度：每多壹級，沒有顯示卡的機器每壹點要多讀好幾次圖（12-27 量過，從 4 關到 1，路面省約 12%、石牆約 9%）
  const roadMat = selfLit(new MeshLambertMaterial({ map: roadTex, vertexColors: true, side: DoubleSide }), sky.track); solid(road, roadMat).renderOrder = 1; // 先畫佩佩和小東西，再畫路、牆，地板最後：被擋住的地方就不用算

  // 地板、頒獎的地方（賽道下面另外壹塊，後面壹面石牆）
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const samples = []; for (let d = from; d <= to; d += 0.5) { const p = at(d, 2); samples.push([d, p]); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, S = { x: cx, z: z1 + 60 }, tile = tileMat(time, v.wax), floors = [];
  [[x1 - x0 + 50, z1 - z0 + 40, cx, -0.03, cz], [40, 16, S.x, -0.02, S.z + 3]].forEach(([w, h, x, y, z]) => { const o = floorAt(w, h, tile, x, y, z), q = o.geometry.attributes.uv; floors.push({ mesh: o, x, z, w, h }); for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * w / TILE, q.getY(i) * h / TILE); o.receiveShadow = true; o.renderOrder = 3; g.add(o); });
  for (let y = 0; y < 12; y += STONE) { const base = wall.pos.length / 3, z = S.z - 2.4; [[-20, y], [20, y], [-20, y + STONE], [20, y + STONE]].forEach(([x, h]) => { wall.pos.push(S.x + x, h, z); wall.uv.push(x / STONE, h > y ? 1 : 0.5); wall.col.push(0.9, 0.9, 0.9); }); wall.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); }
  cast(solid(wall, bricks)).renderOrder = 2; g.add(tinted(box(40, 0.3, 0.1, paint, S.x, 0.15, S.z - 2.3), sky.wall), tinted(box(40, 0.32, 0.18, paint, S.x, small ? 5.7 : 3.55, S.z - 2.3), WOOD));

  // 兩邊的矮欄杆：黃銅柱子、紅絨繩
  const post = [], sag = [], bar = new CylinderGeometry(0.024, 0.024, 1, 6); [-0.66, 4.66].forEach(i => { let was = null; for (let d = 1; d <= L - 0.6; d += 0.125) { const p = at(d, i); if (was && Math.hypot(p.x - was.x, p.z - was.z) < (Math.abs(Math.sin(2 * p.a)) > 0.02 ? 0.9 : 2)) continue; post.push(p); if (was) sag.push([was, p]); was = p; } });
  const pin = new Group(), stick = new Mesh(new CylinderGeometry(0.03, 0.04, 0.4, 8), brass), knob = new Mesh(new SphereGeometry(0.055, 8, 6), brass); stick.position.y = 0.2; knob.position.y = 0.42; pin.add(stick, knob); weld(pin);
  g.add(many(pin.children[0].geometry, brass, post, (o, p) => o.position.set(p.x, p.y, p.z)), many(bar, rope, sag, (o, [p, q]) => { o.position.set((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.3, (p.z + q.z) / 2); o.up.set(0, 1, 0); const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); o.rotation.order = "YZX"; o.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x); o.rotation.z = Math.asin((q.y - p.y) / len) - Math.PI / 2; o.scale.y = len; }));

  // 地上的箭頭和字：同壹張圖、壹次畫完。晚上也要讀得到，所以不吃燈
  const sheet = sheetOf(1024, 512), ink = new MeshBasicMaterial({ map: sheet.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide }), stick2 = (o, cell) => { o.renderOrder = -1; g.add(onUv(o, cell.uv)); return o; };
  const arrow = (color, w) => sheet.add(64, 128, c => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.moveTo(18, 14); c.lineTo(46, 64); c.lineTo(18, 114); c.stroke(); });
  const lie = (list, w, h, cell) => list.forEach(([d, i]) => { const p = at(d, i), n = at(d + 0.2, i), q = flat(w, h, ink, p.x, p.y + 0.02, p.z); q.rotation.set(-Math.PI / 2, -p.a, Math.atan2(n.y - p.y, Math.hypot(n.x - p.x, n.z - p.z)), "YZX"); stick2(q, cell); });
  const soft = arrow("#fff3cfb0", 10), upM = arrow("#ffffff", 13), downM = arrow("#8fe0ff", 13), calm = []; for (let d = 4; d < L - 2; d += 5) if (!["up", "down"].includes(cellAt(d))) calm.push([d + 0.5, 2]); lie(calm, 0.5, 0.9, soft);
  [[1, upM], [-1, downM]].forEach(([dir, m]) => lie(T.slopes.filter(s => (s.dir > 0 ? 1 : -1) === dir).flatMap(s => Array.from({ length: s.cells * 5 }, (_, n) => [s.from + Math.floor(n / 5) + 0.5, n % 5])), 0.5, 0.6, m));
  // 起點的名字、格子號碼、上坡下坡的牌子。字壹直是正的，不跟著路轉
  const words = (text, w, h, fg, bg) => sheet.add(w, h, c => { if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 14); c.fill(); c.strokeStyle = "#ffe9bd"; c.lineWidth = 5; c.stroke(); } c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${Math.round(h * 0.62)}px ${FONT}`; if (!bg) { c.lineJoin = "round"; c.lineWidth = 9; c.strokeStyle = "#3a1d0ce0"; c.strokeText(text, w / 2, h / 2 + 3); } c.fillStyle = fg; c.fillText(text, w / 2, h / 2 + 3); });
  NAME.forEach((n, p) => { const q = at(1.05, p), k = Math.abs(Math.sin(q.a)) > 0.5 ? 0.82 : 1; stick2(floorAt(0.8 * k, 0.5 * k, ink, q.x, q.y + 0.03, q.z), words(n, 128, 80, "#fff3d6")); });
  const front = d => { const a = at(d, -1.05), b = at(d, 5.05); return Math.abs(a.z - b.z) > 1 ? (a.z > b.z ? a : b) : a.x > b.x ? a : b; }, back = d => { const a = at(d, -1.1), b = at(d, 5.1); return Math.abs(a.z - b.z) > 1 ? (a.z < b.z ? a : b) : a.x < b.x ? a : b; };
  for (let d = 5; d < L; d += 5) { const q = front(d - 0.5); stick2(floorAt(0.9, 0.57, ink, q.x, q.y + 0.03, q.z), words(String(d), 110, 70, "#ffe6a8")); }
  // 牌子放路邊，兩邊、前後幾格都試，挑蓋到最少路的：從鏡頭看，牌子會蓋到它後面那段路和上面的佩佩
  const lanes = []; for (let d = 0; d < L; d += 0.5) for (let i = -0.4; i < 4.5; i += 0.8) lanes.push(at(d, i)); for (let d = 5; d < L; d += 5) { const q = front(d - 0.5); lanes.push(q, q, q); } /* 格子號碼也不蓋 */ const see = p => p.y * 0.65 - p.z * 0.76; // 在畫面上多高
  const cover = q => { const low = see(q) + 0.24, top = low + 0.75; return lanes.reduce((n, p) => { const u = see(p); return n + (p.z < q.z && Math.abs(p.x - q.x) < 1.05 && u < top && u + 0.8 > low ? 1 : 0); }, 0); };
  const beside = s => { if (small && Math.abs(Math.sin(at(s.from, 2).a)) > 0.5) return null; /* 手機上直的路，路邊放不下，會被畫面切掉 */ let best = null, least = 1e9; for (const go of [0.2, -0.6, 1, -1.4, 1.8]) for (const i of [-1.1, 5.1, -1.8, 5.8]) { const q = at(s.from + go, i), n = cover(q) + Math.abs(go - 0.2) * 0.4 + (i < -1.2 || i > 5.2 ? 0.3 : 0); if (n < least) { least = n; best = q; } } return least < 2 ? best : null; }; // null 是哪裡都會蓋到（夾在兩段路中間）：平鋪在起坡前面的地毯上，佩佩踩過去
  // 平鋪的要避開橋底下：往前挪，挪不開就不放（箭頭還在）
  const roofed = d => (T.crossings || []).some(c => { const o = at(c.over, 2), p = at(d, 2); return Math.abs(c.under - d) < 3 && Math.hypot(o.x - p.x, o.z - p.z) < 3.2; }), layAt = s => [0.7, 1.2, 1.7, 2.2, 2.7].map(b => Math.max(1.6, s.from - b)).find(d => !roofed(d));
  const signs = {}, laid = [], stood = T.slopes.map(beside); T.slopes.forEach((s, n) => { const up = s.dir > 0, q = stood[n], d0 = layAt(s), p = at(d0 == null ? s.from : d0, 2); if (!q && d0 == null) return; const m = q ? flat(1.5, 0.62, ink, q.x, q.y + 0.75, q.z) : floorAt(1.7, 0.9, ink, p.x, p.y + 0.03, p.z); if (q) m.rotation.x = -0.45; else laid.push({ x: p.x, y: p.y, z: p.z, w: 1.7, h: 0.9, d: d0 }); stick2(m, signs[up] || (signs[up] = up ? words("上坡 ↗", 190, 78, "#3a1d0c", "#ffd34d") : words("下坡 ↘", 190, 78, "#ffffff", "#2f6f8f"))); if (q) g.add(box(0.05, 0.6, 0.05, brass, q.x, q.y + 0.3, q.z - 0.05)); });
  if (v.wax) { const wet = sheet.add(128, 160, c => c.drawImage(signTex().image, 0, 0)); [3.5, L * 0.55].forEach(d => { const q = back(d), m = flat(0.6, 0.74, ink, q.x, q.y + 0.36, q.z); m.rotation.x = -0.3; stick2(m, wet); }); }

  // 畫：直的路後面有空地的地方，立壹塊矮矮的展示牆。後面有別段路的不放，不會擋到。全部的畫壹張圖
  const big = small ? 160 : 256, album = sheetOf((big + 4) * 4, (big + 4) * 2), art = new MeshLambertMaterial({ map: album.tex, color: "#c8bcb0" }), page = (arts.length ? arts : [null]).map(() => album.add(big, big, (c, w, h) => { c.fillStyle = "#e9dcc0"; c.fillRect(0, 0, w, h); })); let hung = 0;
  const hang = (x, y, z, most) => { const k = hung++ % page.length, a = arts[k] ? artRatio(arts[k]) : 1, w = arts[k] ? Math.min(most, 1.2 * a) : 1.06, h = w / a, color = FRAME[(arts[k] || {}).frame] || FRAME.gold; g.add(cast(tinted(box(w + 0.16, h + 0.16, 0.09, paint, x, y, z), color)), onUv(flat(w, h, art, x, y, z + 0.055), page[k].uv)); };
  const board = (x, y, z) => { hang(x, y + 1.02, z + 0.09, 1.9); g.add(cast(tinted(box(2.7, 1.9, 0.12, paint, x, y + 0.95, z), WOOD)), cast(tinted(onUv(flat(2.44, 1.64, bricks, x, y + 0.95, z + 0.065), [0, 0.5, 2.44 / STONE, 0.5 + 0.82 / STONE]), "#ffffff")), box(2.8, 0.07, 0.2, brass, x, y + 1.92, z)); };
  const boards = []; let last = -9; for (let d = 1.5; d < L - 1; d += 0.5) { const p = at(d, 2); if (d - last < 2.2 || Math.abs(Math.sin(p.a)) > 0.05 || p.y > 0.05) continue; const z = p.z - 2.9 * LANE_W - 0.7; if (samples.some(([, q]) => Math.abs(q.x - p.x) < 1.35 + 2.9 * LANE_W && q.z < z + 2.7 * LANE_W && q.z > z - 2.9 * LANE_W - 2.4)) continue; board(p.x, 0, z); boards.push([p.x, z]); last = d; }
  [-6.4, -3.8, 3.8, 6.4].forEach(x => board(S.x + x, 0.15, S.z - 2.3));
  if (small) [-0.95, 0.95].forEach(x => hang(S.x + x, 4.5, S.z - 2.36, 1.5)); // 手機的頒獎台上面空壹大塊：掛兩幅這週的畫
  arts.forEach((a, k) => hangArt({ show(map) { if (!g.parent) return; const { x, y, w, h } = page[k]; album.c.getContext("2d").drawImage(map.image, x, y, w, h); album.tex.needsUpdate = true; } }, a, small).then(ready));

  // 空地上的展品
  const spots = spotsOf({ track: v.track, samples, boards, small }); putShow(g, spots, { track: v.track, brass, night: time === "night", small, ready });

  // 燈照在地上的光圈：整個地板排成格子、隔排錯開，離路太遠的不放；展品和頒獎台前面也有
  const lamps = []; for (let r = 0, z = z0 - 6; z <= z1 + 6; z += LAMP * 0.8, r++) for (let x = x0 - 9 + (r % 2) * LAMP / 2; x <= x1 + 9; x += LAMP) if (samples.some(([, p]) => Math.hypot(p.x - x, p.z - z) < 10) && !spots.some(q => Math.hypot(q.x - x, q.z - z) < 3.5)) lamps.push([x, z, 7]);
  const pools = lamps.concat(spots.map(q => [q.x, q.z, q.r * 5]), [[S.x, S.z + 1, 11], [S.x - 5, S.z + 0.6, 6], [S.x + 5, S.z + 0.6, 6]]); poolLight(tile, time, floors, pools);

  // 起跑的閘門：柱子合進銅的那塊，十扇門壹次畫
  const doors = [], g0 = at(0.2, 2); for (let k = 0; k <= 5; k++) { const q = at(0.2, k - 0.5); g.add(box(0.07, 0.62, 0.07, brass, q.x, q.y + 0.31, q.z)); }
  [0, 1, 2, 3, 4].forEach(p => [-1, 1].forEach(s => { const o = new Object3D(), d = new Object3D(), q = at(0.2, p); o.position.set(q.x, q.y, q.z); o.rotation.y = -g0.a; d.position.set(0, 0.3, s * LANE_W * 0.46); o.add(d); o.updateMatrix(); doors.push([o, d, s]); }));
  const leaf = cast(new InstancedMesh(box(0.04, 0.34, LANE_W * 0.44, brass, 0, 0, 0).geometry, mat("enamel", { color: "#2c6b4a" }), 10)), off = new Matrix4(); leaf.frustumCulled = false; leaf.instanceMatrix.setUsage(DynamicDrawUsage); g.add(leaf); let was = null;
  const gate = k => { if (k === was) return; was = k; doors.forEach(([o, d, s], i) => { d.rotation.y = s * 1.5 * k; o.updateMatrixWorld(true); off.makeTranslation(0, 0, -s * LANE_W * 0.22); leaf.setMatrixAt(i, off.premultiply(d.matrixWorld)); }); leaf.instanceMatrix.needsUpdate = true; }; gate(0);
  sheet.tex.needsUpdate = album.tex.needsUpdate = true; weld(g); const peek = makePeek(at, from, to); peek.pair(g, [roadMat, bricks, ink]); g.userData = { at, peek, signs: stood, laid, track: T, stage: S, cell: T.cellLen, laneW: LANE_W, gate, sky, spots };
  return g;
}
