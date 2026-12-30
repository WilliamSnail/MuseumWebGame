// ================================================================
//  完全立體的佩佩（翊文 12-26：「完全立體的佩佩嗎，這樣可以有真的跑步動畫」；12-27 說可以換）。賽馬用（rooms/casino/race_troop.js）。
//  不用模型檔：身體、眼睛、手的大小位置照 core/art.js「站著」那組數字捏，跟紙板的是同壹隻。
//    makeTroop(whos, hats)   whos [[顏色, 心情], …]，hats [puffHat 做好的帽子和戴的位置 { hat, spot } 或 null, …]
//      .group                放進場景。壹隻是壹個網格（圖鼓起來的帽子另外壹個），跑出畫面的整隻不畫
//  省畫的：影子只畫有外框的大塊（身體、手腳、帽子），不畫眼珠、嘴、外框線。加零件時，小東西不要給 edge。
//      .put(i, x, y, z, yaw, size)   站哪、臉朝哪（0 朝 +z）
//      .act(i, 動作, t, more)        動作在 ACTS，t 是秒；more 是 { fast 跑多快, up 坡度, turn 往哪邊彎, look 臉多轉幾度, slow 原地小步（0～1）, long 壹步跨多大（1 是平路）, climb、top、tired 爬坡吃力／快到頂／多喘（0～1）, fall 下坡（0～1）, crest 到頂鬆壹口氣、land 到底踩穩（0～1）, oops [哪壹種, 演到哪 0～1]：0 絆倒、1 拍灰、2 甩頭， dash 衝（0～1）, chin 臉再抬多少（往鏡頭跑，帽簷才不蓋臉）, much 動多大（0～1）, hug 兩手抱著 }
//      .pose(i)                      剛擺好的樣子 [身體離地多高, 歪多少, 身體朝哪]；.tops 每隻多高（含帽子）
//      .free()
//    statueOf([顏色, 心情], cap)   站著不動的銅像：壹個形狀（沒有骨頭），顏色照亮暗換成金和古銅，亮的那塊直接寫在點的顏色裡，不用金屬材質。賽馬的展廳用（race_show.js）
//  壹隻八根骨頭：整隻、身體（臉和帽子跟著）、兩手、兩腿、兩腳掌。每個點只跟壹根骨頭。
// ================================================================
import { Bone, BufferAttribute, BufferGeometry, CanvasTexture, Color, FrontSide, Group, Matrix4, MeshDepthMaterial, MeshLambertMaterial, Skeleton, SkinnedMesh, Sphere, SphereGeometry, SRGBColorSpace } from "three";
import { ART } from "../core/art.js";

const U = 1.24 / 200, FLOOR = 189, BONES = 8, [ROOT, BODY, ARM_L, ARM_R, LEG_L, LEG_R, FOOT_L, FOOT_R] = [0, 1, 2, 3, 4, 5, 6, 7]; // 原圖 200 格＝紙板的 1.24
const B = { y: FLOOR - 112, rx: 54, ry: 50, rz: 45 }, REST = { [BODY]: [0, 32, 0], [ARM_L]: [-47, 86, 6], [ARM_R]: [47, 86, 6], [LEG_L]: [-20, 42, 0], [LEG_R]: [20, 42, 0], [FOOT_L]: [-21, 9, 0], [FOOT_R]: [21, 9, 0] };
const TALL = 11; // 腿比原圖長多少：跑起來才看得到腳
const SKIN = { 紅: ["#E8735F", "#A9473A"], 綠: ["#7DC35B", "#3F8F4A"], 黃: ["#F2CF4E", "#AD891C"], 黑: ["#73736F", "#2C2C2A"], 虹彩: ["#C9CCE0", "#62708F"] }, SUIT = "#3C4870", STRIPE = "#F4F2EC";
const RAINBOW = [[0, "#F6C2D6"], [0.45, "#A9DDD5"], [0.75, "#CFE3B4"], [1, "#F2D894"]];
const face = (x, y) => B.rz * Math.sqrt(Math.max(0, 1 - (x / B.rx) ** 2 - ((y - B.y) / B.ry) ** 2)); // 身體正面那壹點有多凸
const rainbow = (x, y) => { const t = Math.max(0, Math.min(1, ((x + 56) / 116 + (133 - y) / 128) / 2)), i = Math.max(1, RAINBOW.findIndex(s => t <= s[0])), [a, c] = RAINBOW[i - 1], [b, d] = RAINBOW[i]; return new Color(c).lerp(new Color(d), (t - a) / (b - a)); };

// 壹隻的點：全部丟進 out
function shapeOf([color, mood], base, out, cap, fine = 1) { // fine：球切多細
  const [skin, dark] = SKIN[color] || SKIN.綠, suit = mood === "俄國8+9", tint = c => { const k = new Color(c); return () => k; }, body = color === "虹彩" ? rainbow : tint(skin), limb = suit ? tint(SUIT) : body;
  const add = (p, n, c, bone) => { out.pos.push(...p); out.nor.push(...n); out.col.push(c.r, c.g, c.b); out.bone.push(base + bone, 0, 0, 0); out.wei.push(1, 0, 0, 0); return out.pos.length / 3 - 1; };
  // 橢圓球；edge 是外框胖多少：整顆胖壹圈、面朝裡，從外面只看得到邊
  const ball = (x, y, z, rx, ry, rz, col, bone, { edge = 0, seg = 14, rot = 0, lid = null } = {}) => { // lid：只留朝那個方向的那壹半（眼皮）
    const g = new SphereGeometry(1, Math.max(5, Math.round(seg * fine)), Math.max(4, Math.ceil(seg * fine * 0.7))), P = g.getAttribute("position"), I = g.getIndex(), c = Math.cos(rot), s = Math.sin(rot);
    for (const e of edge ? [0, edge] : [0]) {
      const at = []; for (let i = 0; i < P.count; i++) { const [a, b, d] = [P.getX(i), P.getY(i), P.getZ(i)]; let nx = a / rx, ny = b / ry, nz = d / rz; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const px = a * rx + nx * e, py = b * ry + ny * e; const w = [x + px * c - py * s, y + px * s + py * c, z + d * rz + nz * e]; at.push(add(w, [nx * c - ny * s, nx * s + ny * c, nz], e ? new Color(dark) : col(w[0], w[1]), bone)); }
      for (let i = 0; i < I.count; i += 3) { const [p, q, r] = [at[I.getX(i)], at[I.getX(i + 1)], at[I.getX(i + 2)]]; if (lid && [0, 1, 2].some(k => { const n = I.getX(i + k); return P.getX(n) * lid[0] + P.getY(n) * lid[1] + P.getZ(n) * lid[2] < lid[3]; })) continue; (e ? out.rim : edge ? out.cast : out.idx).push(...(e ? [p, r, q] : [p, q, r])); }
    }
    g.dispose();
  };
  // 貼在身體正面的壹片：path(0～1) 是邊的 [x, y]，壹圈壹圈往中心縮，跟著身體彎
  const patch = (path, col, lift, n = 28, rings = 5) => {
    const pts = Array.from({ length: n }, (_, i) => path(i / n)); if (pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) pts.reverse(); /* 繞反了就翻過來，不然面朝裡看不到 */ const cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n, c = new Color(col);
    const at = (r, i) => { const x = cx + (pts[i][0] - cx) * r, y = cy + (pts[i][1] - cy) * r, z = face(x, y), k = [x / B.rx ** 2, (y - B.y) / B.ry ** 2, z / B.rz ** 2], l = Math.hypot(...k); return add([x + k[0] / l * lift, y + k[1] / l * lift, z + k[2] / l * lift], k.map(v => v / l), c, BODY); };
    const row = Array.from({ length: rings + 1 }, (_, r) => pts.map((_, i) => at(r / rings, i)));
    for (let r = 0; r < rings; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [row[r][i], row[r][j], row[r + 1][i], row[r + 1][j]]; out.idx.push(q[0], q[2], q[1], q[1], q[2], q[3]); }
  };
  const round = (x, y, rx, ry) => t => [x + Math.cos(t * Math.PI * 2) * rx, y + Math.sin(t * Math.PI * 2) * ry];
  ball(0, B.y, 0, B.rx, B.ry, B.rz, suit ? (x, y) => new Color(y > 88 ? skin : SUIT) : body, BODY, { edge: 2.4, seg: 24 });
  if (!suit) patch(round(0, B.y - 14, B.rx * 0.6, B.ry * 0.55), color === "虹彩" ? "#FFF7EF" : "#F6F1D6", 0.8, 24, 3);
  if (suit) { patch(t => [[-9, 71], [9, 71], [0, 55]][Math.floor(t * 3) % 3].map((v, k) => v + ([[9, 71], [0, 55], [-9, 71]][Math.floor(t * 3) % 3][k] - v) * (t * 3 % 1)), STRIPE, 2.2, 18, 3); for (let y = 53; y > 36; y -= 3) patch(round(0, y, 1.1, 2), "#AEB6CE", 1.2, 8, 1); } // 運動服的領口和拉鍊
  // 眼睛：綠色的鼓包、眼白、瞳孔、亮點。眼白往前上方凸，從上面看也看得到
  const angry = mood === "生氣" || suit;
  for (const s of [-1, 1]) {
    ball(s * 25, 117, 12, 18, 18, 18, body, BODY, { edge: 2.2 }); ball(s * 25.5, 119, 21, 12, 12, 11.5, tint("#ffffff"), BODY, { edge: 1.4 });
    const low = suit ? 4 : 0; ball(s * 25, 124 - low, 31 + low * 0.4, 5, 5, 2.8, tint("#1D1D1B"), BODY, { seg: 10 }); ball(s * 25 + 1.8, 126.4 - low, 32.6 + low * 0.4, 1.6, 1.6, 1, tint("#ffffff"), BODY, { seg: 5 });
    if (suit) ball(s * 25.5, 119, 21, 13.4, 13.4, 14.4, tint("#5B5B57"), BODY, { seg: 16, lid: [0, 0.9, -0.44, -0.2] }); // 半閉的眼皮，臉往上抬也蓋住上半
    if (!suit) patch(round(s * 38, 92, 6.5, 4), color === "紅" ? "#D9473A" : "#F0A08C", 0.7, 14, 2);
    if (suit) ball(s * 25, s > 0 ? 131.5 : 129.5, 27, 10, 2.2, 5, tint(dark), BODY, { seg: 10, rot: s > 0 ? 0.12 : -0.05 }); // 壹邊眉毛高壹點，不超過帽簷
    else if (angry) ball(s * 24, 131, 27, 12.5, 3.2, 4.5, tint(dark), BODY, { seg: 10, rot: s * 0.46 });
    // 手和腿比原圖長壹點點，跑起來才看得到
    ball(s * 53, 68, 7, 9.5, 20, 9.5, limb, s < 0 ? ARM_L : ARM_R, { edge: 2, seg: 10, rot: s * 0.22 }); ball(s * 57, 52, 8, 8.6, 8.6, 8.6, body, s < 0 ? ARM_L : ARM_R, { edge: 2, seg: 10 });
    ball(s * 20, 24 + TALL / 2, 0, 9.6, 17 + TALL / 2, 10, limb, s < 0 ? LEG_L : LEG_R, { edge: 2, seg: 10 }); ball(s * 21, 7, 7, 12, 6.8, 18, body, s < 0 ? FOOT_L : FOOT_R, { edge: 2, seg: 10 });
    if (suit) for (const d of [-2.6, 2.6]) { ball(s * 62 + d * 0.3, 70, 8 + d, 1.4, 15, 1.3, tint(STRIPE), s < 0 ? ARM_L : ARM_R, { seg: 8, rot: s * 0.22 }); ball(s * 29.4, 24 + TALL / 2, d, 1.2, 13 + TALL / 2, 1.3, tint(STRIPE), s < 0 ? LEG_L : LEG_R, { seg: 8 }); }
  }
  const curve = (w, up, down) => t => (t < 0.5 ? [-w + 4 * w * t, up] : (k => [w - 2 * w * k, up - down * 4 * k * (1 - k)])((t - 0.5) * 2));
  const box = (w, h, y, x = 0) => t => { const a = t * Math.PI * 2, q = v => Math.sign(v) * Math.abs(v) ** 0.35; return [x + q(Math.cos(a)) * w, y + q(Math.sin(a)) * h]; }, line = (w, y) => t => { const top = t < 0.5, u = top ? t * 2 : 2 - t * 2; return [-14 + 28 * u, y(u) + (top ? w : -w)]; };
  if (suit) { patch(line(1.7, u => 80 - 5 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 8 * u * u), dark, 1.4, 24, 1); ball(-17, 80, 40, 6, 2.6, 2.6, tint("#23231f"), BODY, { seg: 8, rot: -0.3 }); ball(-17.4, 80.6, 42.2, 4, 0.7, 0.8, tint("#E4E0D4"), BODY, { seg: 6, rot: -0.3 }); } // 歪嘴笑，嘴角叼瓜子
  else if (angry) { patch(box(19, 9, 80), dark, 1.2, 28, 3); patch(box(16.6, 6.8, 80), "#ffffff", 1.9, 28, 3); for (const x of [-8.4, 0, 8.4]) patch(box(0.9, 6.8, 80, x), dark, 2.4, 12, 1); patch(box(16.6, 0.8, 80), dark, 2.4, 28, 1); } // 咬牙
  else { patch(curve(18.5, 86, 14.5), dark, 1.2, 24, 3); patch(curve(15.5, 84.2, 10.6), "#8C2F39", 1.8, 24, 3); patch(round(0, 76.6, 7, 3), "#E8848C", 2.4, 16, 2); }
  // 圓的帽子：剖面 [半徑, 高] 轉壹圈，從哪邊看都是完整的。平面圖鼓起來的，上面會有縫、旁邊會多壹片
  const lathe = (list, c, { wave = 0, far = () => 0, n = 30 } = {}) => {
    n = Math.round(n * (fine < 1 ? 0.6 : 1));     const { spot } = cap, P = [], rows = list.map(([r, y], j) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, [more, drop] = far(a, j) || [0, 0], R = r * (1 + wave * Math.cos(a * 10)) + (more || 0); P.push([(Math.sin(a) * R) * spot.s, (y + (drop || 0)) * spot.s + FLOOR - spot.y + (spot.lift || 0), Math.cos(a) * R * spot.s + 2]); return P.length - 1; })), tri = [], N = P.map(() => [0, 0, 0]);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; tri.push([rows[j][i], rows[j][k], rows[j + 1][i]], [rows[j][k], rows[j + 1][k], rows[j + 1][i]]); }
    tri.forEach(t => { const [a, b, d] = t.map(i => P[i]), u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; t.forEach(i => x.forEach((v, q) => { N[i][q] += v; })); }); N.forEach(v => { const l = Math.hypot(...v) || 1; v.forEach((_, i) => { v[i] /= l; }); });
    const [main, rim] = c.map(x => new Color(x)); for (const e of [0, 1.8]) { const at = P.map((p, i) => add(p.map((v, q) => v + N[i][q] * e), N[i], e ? rim : main, BODY)); tri.forEach(([a, b, d]) => (e ? out.rim : out.cast).push(...(e ? [at[a], at[d], at[b]] : [at[a], at[b], at[d]]))); }
  };
  if (cap && cap.round === "廚師帽") { lathe([[27, -3], [28.5, 0], [28.5, 13], [27, 15]], ["#EFECE0", "#A9A595"]); lathe([[24, 13], [35, 18], [41, 27], [40, 36], [34, 43], [31, 50], [22, 57], [10, 60], [0.1, 60]], ["#FBFAF4", "#A9A595"], { wave: 0.035, n: 40 }); }
  if (cap && cap.round === "棒球帽") { lathe([[31, -2], [31, 8], [28, 19], [20, 27], [9, 31], [0.1, 32]], ["#D9473A", "#7E241C"]); const beak = a => Math.max(0, Math.cos(a - 0.95)) ** 0.7; lathe([[29, 1], [31, -1], [31.4, 1], [29, 4]], ["#B8362B", "#7E241C"], { far: (a, j) => (j === 1 || j === 2 ? [beak(a) * 22, beak(a) * 3] : [0, 0]) }); } // 只有銅像用：跑的那頂是圖鼓起來的。帽簷朝旁邊，不蓋眼睛
  if (cap && cap.round === "紳士帽") { lathe([[20, 0], [40, 1], [41, 2.6], [40, 4], [22, 4]], ["#3A3A3C", "#0E0E0E"]); lathe([[23.4, 3], [23, 14], [22.2, 15]], ["#9A2A38", "#5A1420"]); lathe([[22, 13], [21, 48], [19.5, 51], [0.1, 51.5]], ["#3A3A3C", "#0E0E0E"]); }
  if (cap && cap.round === "皇冠") {
    const tip = a => 1 - Math.abs(((a * 6 / TAU + 0.5) % 1) - 0.5) * 2, gem = (a, r, y, k, c) => { const { spot } = cap; ball(Math.sin(a) * r * spot.s, y * spot.s + FLOOR - spot.y + (spot.lift || 0), Math.cos(a) * r * spot.s + 2, k, k, k, tint(c), BODY, { seg: 6 }); };
    lathe([[27, 0], [27.6, 8], [28.6, 12], [26.8, 12], [25.4, 8], [25, 3], [0.1, 3]], ["#E7B93E", "#A57C14"], { n: 36, far: (a, j) => (j === 2 || j === 3 ? [tip(a) * 1.5, tip(a) * 17] : [0, 0]) });
    for (let i = 0; i < 6; i++) { gem(i * TAU / 6, 29.5, 30, 2.6, "#F2CF4E"); gem(i * TAU / 6, 28, 7, 2.9, i % 2 ? "#3B6FD6" : "#D9473A"); }
  }
  if (cap && cap.round === "黃雨帽") {
    lathe([[33, -2], [32.5, 8], [29, 19], [21, 28], [10, 33], [0.1, 34]], ["#F4C93A", "#94700E"]); const back = a => ((1 - Math.cos(a)) / 2) ** 2; // 帽簷：前面短、往上翹，不壓眼睛；後面長、往下垂
    const brim = a => { const k = back(a); return [k * 15, 3 - k * 14]; }; lathe([[31, 1], [40, -1], [41, 0.6], [31, 3]], ["#E5AE1E", "#94700E"], { far: (a, j) => (j === 1 || j === 2 ? brim(a) : [0, 0]) });
  }
}

// 銅像的顏色：原本多亮就塗多亮的金；朝左上的面再亮壹塊，像拋光過
const METAL = [[0, "#3a2110"], [0.3, "#7d4f1e"], [0.62, "#bd8128"], [0.86, "#dda637"], [1, "#f6d376"]].map(([t, c]) => [t, new Color(c)]);
const GLINT = new Color("#fff0b8");
export function statueOf(who, cap) {
  const out = { pos: [], nor: [], col: [], bone: [], wei: [], cast: [], idx: [], rim: [] }, c = new Color(); shapeOf(who, 0, out, cap, 0.62);
  for (let i = 0; i < out.pos.length; i += 3) {
    const bone = out.bone[i / 3 * 4], nx = out.nor[i], ny = out.nor[i + 1], nz = out.nor[i + 2]; if (bone === BODY || bone === ARM_L || bone === ARM_R) out.pos[i + 1] += TALL; for (let k = 0; k < 3; k++) out.pos[i + k] *= U;
    const { r, g, b } = c.setRGB(out.col[i], out.col[i + 1], out.col[i + 2]).convertLinearToSRGB(), t = Math.min(1, 0.3 * r + 0.59 * g + 0.11 * b), n = Math.max(1, METAL.findIndex(m => t <= m[0])), [a, p] = METAL[n - 1], [z, q] = METAL[n]; c.copy(p).lerp(q, (t - a) / (z - a));
    const shine = Math.max(0, nx * -0.42 + ny * 0.68 + nz * 0.6) ** 7; c.multiplyScalar(0.74 + 0.3 * ny).lerp(GLINT, 0.6 * shine); out.col[i] = c.r; out.col[i + 1] = c.g; out.col[i + 2] = c.b;
  }
  // 外框線的點用不到，丟掉
  const used = new Map(), geo = new BufferGeometry(), idx = out.cast.concat(out.idx).map(i => { if (!used.has(i)) used.set(i, used.size); return used.get(i); }), take = a => { const v = new Float32Array(used.size * 3); used.forEach((n, i) => { for (let k = 0; k < 3; k++) v[n * 3 + k] = a[i * 3 + k]; }); return new BufferAttribute(v, 3); };
  geo.setAttribute("position", take(out.pos)); geo.setAttribute("normal", take(out.nor)); geo.setAttribute("color", take(out.col)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(used.size * 2), 2)); geo.setIndex(idx); return geo;
}

const TAU = Math.PI * 2, ease = t => t * t * (3 - 2 * t), c01 = v => Math.max(0, Math.min(1, v)), span = (t, a, b) => ease(c01((t - a) / (b - a)));
// 這壹拍沒跑動：疊在原地小步上面，頭尾都回到跑步的樣子（u 0～1）。0 絆倒：往前撲、兩手亂揮、歪另壹邊、站穩；1 拍灰：蹲低，兩手輪流拍肚子；2 甩頭
function stumble(b, kind, u) {
  const arms = (k, f) => [[ARM_L, -1], [ARM_R, 1]].forEach(([a, w]) => { const r = b[a].rotation, [x, z] = f(w); r.x += (x - r.x) * k; r.z += (z - r.z) * k; });
  if (!kind) {
    const k = span(u, 0, 0.16) * (1 - span(u, 0.4, 0.72)), q = Math.sin(Math.PI * c01((u - 0.42) / 0.5)), m = Math.max(k, q * 0.8); b[ROOT].rotation.x += 1.15 * k - 0.3 * q; b[ROOT].rotation.z += 0.36 * k - 0.34 * q; b[ROOT].position.y += (6 * Math.sin(Math.PI * c01(u / 0.2)) - 4 * k) * U; b[BODY].rotation.x -= 0.3 * k; /* 臉要抬起來：朝鏡頭撲的時候，不抬只剩帽頂 */ b[LEG_L].rotation.x += 1.1 * k; b[LEG_R].rotation.x += 0.5 * k; b[BODY].position.y -= 9 * k; b[BODY].scale.y *= 1 - 0.1 * k * Math.abs(Math.sin(u * 14));
    arms(m, w => [-2.3 + 0.7 * w * Math.sin(u * 22), w * (0.75 + 0.55 * Math.cos(u * 22))]);
  } else {
    const k = span(u, 0, 0.2) * (1 - span(u, 0.76, 1));
    if (kind === 1) { const p = Math.sin(u * 22); b[ROOT].position.y -= 6 * k * U; b[BODY].position.y -= 13 * k; b[BODY].scale.y *= 1 - (0.2 + 0.05 * p) * k; b[BODY].scale.x *= 1 + 0.1 * k; b[ROOT].rotation.x += 0.1 * k; b[BODY].rotation.z += 0.26 * p * k; [[LEG_L, -1], [LEG_R, 1]].forEach(([l, w]) => { b[l].rotation.x *= 1 - k; b[l].rotation.z = 0.3 * w * k; }); arms(k, w => [-1.1 - 0.5 * w * p, w * (-0.5 + 0.9 * Math.max(0, w * p))]); }
    else { b[BODY].rotation.y += 0.95 * Math.sin(u * 25) * k; b[BODY].rotation.z += 0.24 * Math.sin(u * 25 + 1) * k; b[BODY].scale.y *= 1 + 0.08 * k; arms(k, w => [-0.1, w * (1.5 + 0.3 * Math.sin(u * 25))]); [LEG_L, LEG_R].forEach(l => { b[l].rotation.x *= 1 - 0.8 * k; }); }
  }
}

// 動作：b 是八根骨頭（已經歸位），t 秒。往前是 +z，rotation.x 正的是往前倒
export const ACTS = {
  stand(b, t) { const k = Math.sin(t * 2.4); b[BODY].scale.set(1 - k * 0.012, 1 + k * 0.02, 1 - k * 0.012); b[ARM_L].rotation.z = -0.08 - k * 0.04; b[ARM_R].rotation.z = 0.08 + k * 0.04; },
  // 壹秒幾步照跑多快；腳著地的那壹下身體壓低，騰空的時候拉高
  run(b, t, { fast = 1, up = 0, turn = 0, step = null, long = 1, slow = 0, climb = 0, top = 0, tired = 0, fall = 0, crest = 0, land = 0, oops = null, dash = 0, chin = 0 } = {}) { // step：跨了幾步（照跑的距離給，腳才不會滑）
    const a0 = (step == null ? t * (1.7 + 0.9 * fast) : step) * TAU, a = a0 + 0.3 * climb * Math.sin(a0 * 2) /* 上坡：腳踩下去停壹下，再用力撐起來 */, s = Math.sin(a), air = Math.abs(Math.cos(a)), heavy = climb * (0.7 + 0.3 * tired) /* 快到頂不再更趴（美術統籌 12-27）：累靠步子更慢、汗更多 */, big = Math.min(1.6, (0.95 + 0.3 * fast) * long + 0.4 * fall + 0.2 * dash) * (1 - 0.5 * slow * (1 - 0.6 * climb)), low = 1 - air; // low：腳著地的那壹下
    b[ROOT].position.y += (air * 7 * (0.6 + 0.4 * fast) * (1 - 0.7 * climb + 2.4 * fall) * (1 - 0.4 * slow)) * U; b[ROOT].rotation.x = -up * (1 - 0.6 * climb) + 0.06 + 0.24 * dash + 0.54 * heavy - 0.42 * fall; b[ROOT].rotation.z = turn * 0.3 + s * 0.17 * heavy;
    b[BODY].rotation.set(-0.36 - chin + Math.max(0, up) * 0.9 + Math.min(0, up) * 0.4, /* 臉往上抬：鏡頭在上面，不抬只看得到帽子 */ -s * 0.16, s * 0.07); b[BODY].rotation.x += 0.16 * fall - 0.2 * heavy - 0.14 * climb * top /* 臉抬起來，眼睛才露得出來 */; const flat = 1 - (0.05 + 0.17 * low) * heavy - 0.12 * land + 0.05 * crest + 0.09 * air * fall; b[BODY].scale.set((1.035 - air * 0.05) / Math.sqrt(flat), (0.955 + air * 0.07) * flat, (1.035 - air * 0.05) / Math.sqrt(flat)); b[BODY].position.y -= (3 + 9 * low) * heavy + 8 * land;
    [[LEG_L, FOOT_L, s, Math.cos(a)], [LEG_R, FOOT_R, -s, -Math.cos(a)]].forEach(([leg, foot, q, v]) => { b[leg].rotation.x = -q * big - 0.1; const lift = Math.max(0, v); b[leg].position.y += lift * (6 + 7 * climb); b[leg].position.z += q * 4; b[leg].scale.y = 1 - lift * 0.22; b[foot].rotation.x = q < 0 ? -q * 0.75 : -q * 0.4; }); // 往前盪的那隻抬高、縮壹點，後面那隻腳尖點地
    const arm = (1.15 + 0.7 * heavy - 0.75 * fall) * (1 - 0.35 * slow) * (1 - 0.6 * crest), flap = 0.4 * Math.cos(a * 2) * fall, wide = 0.34 + 1.45 * fall + 0.5 * land; b[ARM_L].rotation.set(s * arm - 0.35 * (1 - fall), 0, -wide - flap); b[ARM_R].rotation.set(-s * arm - 0.35 * (1 - fall), 0, wide + flap); // 上坡用力前後擺；下坡張開像要飛
    if (dash) { b[BODY].rotation.x -= 0.16 * dash; [[ARM_L, -1], [ARM_R, 1]].forEach(([a, k]) => { const r = b[a].rotation; r.x += (1.25 - r.x) * dash; r.z += (k * 0.6 - r.z) * dash; }); } // 衝：整隻往前壓，手甩到後面
    if (oops) stumble(b, oops[0], oops[1]);
  },
  // 踩到香蕉皮：腳往前飛、人往後仰、屁股著地彈壹下、爬起來。1.3 秒
  // 想睡：身體慢慢歪，頭低低的，手舉起來揉眼睛，1.4 秒換壹隻手
  sleepy(b, t, { much = 1 } = {}) {
    const w = t % 2.8, l = span(w, 0, 0.25) * (1 - span(w, 1.15, 1.4)), r = span(w, 1.4, 1.65) * (1 - span(w, 2.55, 2.8)), rub = 0.16 * Math.sin(t * 13); b[BODY].rotation.set(0.12 * much, 0, 0.09 * Math.sin(t * 1.6) * much); b[BODY].scale.set(1, 1 - 0.02 * much, 1);
    [[ARM_L, l, 1], [ARM_R, r, -1]].forEach(([a, k, s]) => { k *= much; b[a].rotation.set((-2.25 + rub) * k, 0, s * (-0.08 + (0.62 + rub * 0.5) * k)); b[a].scale.y = 1 + 0.35 * k; });
  },
  // 精神好、準備起跑：小小地跳，手前後擺
  eager(b, t, { much = 1 } = {}) { const s = Math.sin(t * 5), up = Math.abs(s) * much; b[ROOT].position.y += up * 9 * U; b[BODY].scale.set(1.03 - up * 0.04, 0.965 + up * 0.055, 1.03 - up * 0.04); b[ARM_L].rotation.set(-0.5 * s * much, 0, -0.12 - 0.3 * up); b[ARM_R].rotation.set(0.5 * s * much, 0, 0.12 + 0.3 * up); b[FOOT_L].rotation.x = b[FOOT_R].rotation.x = 0.35 * up; },
  // 輸了：頭低下去、肩膀垮、手垂著，隔壹陣子搖搖頭
  sad(b, t, { much = 1 } = {}) { const k = much, sigh = Math.sin(t * 1.8), no = Math.sin(t * 7) * span(t % 3.2, 0.6, 0.9) * (1 - span(t % 3.2, 1.7, 2)); b[BODY].rotation.set(0.36 * k, 0.26 * no * k, 0); b[BODY].position.y -= 5 * k; b[BODY].scale.set(1 + 0.05 * k, 1 - (0.1 + 0.02 * sigh) * k, 1); b[ARM_L].rotation.set(-0.6 * k, 0, 0.16 * k); b[ARM_R].rotation.set(-0.6 * k, 0, -0.16 * k); },
  slip(b, t) {
    const fall = span(t, 0, 0.3), up = span(t, 0.85, 1.3), k = fall * (1 - up), hit = c01((t - 0.36) / 0.3), fly = Math.sin(Math.PI * c01(t / 0.36));
    b[ROOT].position.y += (fly * 26 - 20 * k * span(t, 0.2, 0.36) + 7 * Math.sin(Math.PI * hit) * (hit < 1 ? 1 : 0)) * U; b[ROOT].rotation.x = -0.62 * k; b[BODY].rotation.x = -0.1 * k; b[BODY].scale.y = 1 - 0.13 * Math.sin(Math.PI * c01((t - 0.34) / 0.16));
    const w = Math.sin(t * 26) * 0.3 * k; [[LEG_L, w], [LEG_R, -w]].forEach(([l, d]) => { b[l].rotation.x = -1.15 * k + d; }); b[ARM_L].rotation.set(-0.5 * k, 0, -1.7 * k + w); b[ARM_R].rotation.set(-0.5 * k, 0, 1.7 * k + w);
  },
  // 頒獎：蹲、跳、落地壓扁，壹下 0.9 秒
  jump(b, t, { much = 1 } = {}) {
    const q = (t % 0.9) / 0.9, down = much * span(q, 0, 0.18) * (1 - span(q, 0.18, 0.3)), air = c01((q - 0.22) / 0.52), y = much * 4 * air * (1 - air), land = much * Math.sin(Math.PI * c01((q - 0.74) / 0.26)), flat = 1 - 0.16 * down - 0.13 * land + 0.07 * y;
    b[ROOT].position.y += y * 62 * U; b[BODY].scale.set(1 / Math.sqrt(flat), flat, 1 / Math.sqrt(flat)); b[BODY].position.y -= (down + land) * 6; const w = 0.1 + much * (0.3 + 2.2 * Math.max(y, 0.25 * (1 - down)));
    b[ARM_L].rotation.set(-0.2, 0, -w); b[ARM_R].rotation.set(-0.2, 0, w); b[LEG_L].rotation.set(0.5 * y, 0, -0.3 * y); b[LEG_R].rotation.set(0.5 * y, 0, 0.3 * y); b[FOOT_L].rotation.x = b[FOOT_R].rotation.x = 0.7 * y;
  },
};

// 每個點只跟壹根骨頭，預設的寫法壹個點算四根（讀十六次）。改成只算壹根，畫出來壹樣；影子也是
const ONE = { skinbase: "mat4 boneMatX = getBoneMatrix( skinIndex.x );", skinnormal: "objectNormal = mat3( boneMatX ) * objectNormal;", skinning: "transformed = ( boneMatX * vec4( transformed, 1.0 ) ).xyz;" };
const oneBone = s => { for (const k of Object.keys(ONE)) s.vertexShader = s.vertexShader.replace(`#include <${k}_vertex>`, () => `#ifdef USE_SKINNING\n${ONE[k]}\n#endif`); };
const shade = map => { const m = new MeshDepthMaterial(); m.onBeforeCompile = oneBone; m.customProgramCacheKey = () => "pepeShade" + !!map; return m; };
const glow = (m, k, map) => { m.onBeforeCompile = s => { oneBone(s); s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", () => `totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); }; m.customProgramCacheKey = () => "pepe" + k + !!map; return m; };
export function makeTroop(whos, hats = []) {
  const group = new Group(), bones = [], sets = [], tops = [], geos = [], ball = whos.map(() => new Sphere());
  whos.forEach((w, i) => {
    const b = Array.from({ length: BONES }, () => new Bone()); b[ROOT].add(b[BODY], b[LEG_L], b[LEG_R]); b[BODY].add(b[ARM_L], b[ARM_R]); b[LEG_L].add(b[FOOT_L]); b[LEG_R].add(b[FOOT_R]);
    const up = { [ARM_L]: BODY, [ARM_R]: BODY, [FOOT_L]: LEG_L, [FOOT_R]: LEG_R }, home = b.map((_, k) => { const r = REST[k] || [0, 0, 0], q = REST[up[k]] || [0, 0, 0]; return r.map((v, j) => v - q[j]); });
    b.forEach((x, k) => x.position.set(...home[k])); b[ROOT].updateMatrixWorld(true); bones.push(...b); sets.push({ b, home, at: [0, 0, 0, 0, 1] }); const geo = { pos: [], nor: [], col: [], bone: [], wei: [], cast: [], idx: [], rim: [] }; shapeOf(w, i * BONES, geo, hats[i]); geo.big = geo.cast.length; geo.idx = geo.cast.concat(geo.idx, geo.rim); geos.push(geo); let top = 0; for (let k = 1; k < geo.pos.length; k += 3) top = Math.max(top, geo.pos[k]); tops.push((top + TALL) * U);
  });
  const skel = new Skeleton(bones); sets.forEach(s => { s.home[BODY][1] += TALL; }); // 身體照原圖的高度捏好，再整個墊高
  const build = (d, mat, i, dark) => { const g = new BufferGeometry(); [["position", d.pos, 3], ["normal", d.nor, 3], ["skinWeight", d.wei, 4]].concat(d.col.length ? [["color", d.col, 3]] : [], d.uv ? [["uv", d.uv, 2]] : []).forEach(([n, a, s]) => g.setAttribute(n, new BufferAttribute(new Float32Array(a), s))); g.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(d.bone), 4)); g.setIndex(d.idx); const m = new SkinnedMesh(g, mat); m.bindMode = "detached"; m.bind(skel, new Matrix4()); m.boundingSphere = ball[i]; /* 站到哪跟著改（act），不用每次重算 */ m.castShadow = true; m.customDepthMaterial = dark; if (d.big) { m.onBeforeShadow = () => g.setDrawRange(0, d.big); m.onAfterShadow = () => g.setDrawRange(0, Infinity); } group.add(m); return m; };
  const skinMat = glow(new MeshLambertMaterial({ vertexColors: true, shadowSide: FrontSide /* 沒有外框線擋著，記背光那面的話影子中間會破洞 */ }), 0.38), skinDark = shade(), all = geos.map((g, i) => build(g, skinMat, i, skinDark));
  // 圖鼓起來的帽子：形狀接在身體上。前後鼓厚壹點，才像戴在圓的頭上
  const on = hats.map((h, i) => h && !h.round && [h, i]).filter(Boolean);
  on.forEach(one => {
    const S = 304, on = [one], cv = document.createElement("canvas"); cv.width = S; cv.height = S; const d = { pos: [], nor: [], col: [], bone: [], wei: [], idx: [], uv: [] };
    on.forEach(([{ hat, spot }, i], n) => { cv.getContext("2d").drawImage(hat.tex.image, n * S, 0, S, S); const g = hat.body, mid = 100 - 24, inn = v => (Math.abs(v) < 0.01 ? 7 : Math.abs(v) < 12 ? 4 : 0) / 152, P = g.getAttribute("position"), N = g.getAttribute("normal"), T = g.getAttribute("uv"), C = g.getAttribute("color"), base = d.pos.length / 3, s = spot.s; for (let k = 0; k < P.count; k++) { d.pos.push(P.getX(k) * s + spot.x - 100, P.getY(k) * s + FLOOR - spot.y + (spot.lift || 0), P.getZ(k) * s * 1.25 + 2); d.nor.push(N.getX(k), N.getY(k), N.getZ(k)); d.col.push(...Array(3).fill(Math.max(0.94, C.getX(k)))); { const u = T.getX(k), v = T.getY(k), a = mid / 152 - u, b = 0.62 - v, l = Math.hypot(a, b) || 1, m = inn(P.getZ(k)); d.uv.push((u + a / l * m + n) / on.length, v + b / l * m); } /* 邊上的點往裡面取色：原圖的外框線不要拉長蓋滿側面 */  d.bone.push(i * BONES + BODY, 0, 0, 0); d.wei.push(1, 0, 0, 0); } for (const v of g.getIndex().array) d.idx.push(base + v); });
    on.forEach(([, i]) => { for (let k = 0; k * 4 < d.bone.length; k++) if (Math.floor(d.bone[k * 4] / BONES) === i) tops[i] = Math.max(tops[i], (d.pos[k * 3 + 1] + TALL) * U); }); const tex = new CanvasTexture(cv); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4; all.push(build(d, glow(new MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.4 }), 0.38, true), one[1], shade(true)));
  });
  sets.forEach(s => group.add(s.b[ROOT]));
  const hold = whos.map((_, i) => { const g = new Group(); g.position.set(0, 15, 45); g.rotation.x = Math.PI / 2 - 0.12; sets[i].b[BODY].add(g); return g; }); // 抱著的東西放這裡（單位是原圖的格）
  return { group, hold, tops, tris: all.reduce((n, m) => n + m.geometry.getIndex().count / 3, 0),
    put(i, x, y, z, yaw = 0, size = 1) { sets[i].at = [x, y, z, yaw, size]; },
    act(i, name, t, more) { const { b, home, at } = sets[i]; b.forEach((x, k) => { x.position.set(...home[k]); x.rotation.set(0, 0, 0); x.scale.set(1, 1, 1); }); b[ROOT].position.set(at[0], at[1], at[2]); b[ROOT].rotation.order = "YXZ"; (ACTS[name] || ACTS.stand)(b, t, more); if (more && more.hug) { b[ARM_L].rotation.set(-1.12, 0, 0.72); b[ARM_R].rotation.set(-1.12, 0, -0.72); b[ARM_L].scale.y = b[ARM_R].scale.y = 1.3; } if (more && more.look) b[BODY].rotation.y += more.look; b[ROOT].rotation.y += at[3]; b[ROOT].scale.setScalar(U * at[4]); ball[i].center.copy(b[ROOT].position); ball[i].center.y += 0.6 * at[4]; ball[i].radius = 1.35 * at[4]; },
    pose(i) { const { b, at } = sets[i]; return [(b[ROOT].position.y - at[1]) / at[4], b[ROOT].rotation.z + b[BODY].rotation.z, b[ROOT].rotation.y + b[BODY].rotation.y]; },
    free() { skel.dispose(); all.forEach(m => { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); }); } };
}
export const hatSpotOf = pick => ART.hatSpot(pick, {});
