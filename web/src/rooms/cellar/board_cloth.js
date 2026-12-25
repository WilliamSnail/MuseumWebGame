// 地下的白布：連在一起的格子是一整塊布（中間沒有格線），垂下來的邊、皺摺、亮邊只在最外圈。
// 站在裡面（前面還是布、沒有垂邊可擋）的，身邊另外圍一圈布，一樣只露出上半身。
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping } from "three";
import { canvasOf, texOf } from "./gl_kit.js";

const GLOW = "#66625a"; // 自己有一點亮：暗的格子是灰白色，不是藍紫色（燈下還是亮很多）
const UP = 0.36, IN = 0.47; // 垂邊多高；最外圈離格子中心多遠
const NEAR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// 布面：淡淡的皺褶，四邊接得起來
const topCanvas = () => canvasOf(256, 256, g => {
  g.fillStyle = "#d8d4c8"; g.fillRect(0, 0, 256, 256); g.lineCap = "round";
  const fold = (x, y, dx, dy, w, c) => { for (const i of [-256, 0, 256]) for (const j of [-256, 0, 256]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + i, y + j); g.quadraticCurveTo(x + i + dx / 2 - dy / 5, y + j + dy / 2 + dx / 5, x + i + dx, y + j + dy); g.stroke(); } };
  [[20, 30, 90, 50], [150, 10, 60, 80], [60, 150, 100, -30], [180, 130, 50, 70], [30, 220, 70, 20], [200, 220, 80, -60]].forEach(([x, y, dx, dy]) => { fold(x, y, dx, dy, 16, "rgba(130,122,140,.20)"); fold(x, y + 9, dx, dy, 7, "rgba(255,255,250,.75)"); });
});

export function clothMats(hangMap) {
  const top = texOf(topCanvas()); top.wrapS = top.wrapT = RepeatWrapping;
  const lam = (map, k) => new MeshLambertMaterial(Object.assign({ map, emissive: GLOW, emissiveMap: map, vertexColors: true, side: DoubleSide }, k));
  return { cloth: lam(top), drape: lam(hangMap, { transparent: true, alphaTest: 0.4 }), clothrim: new MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide }) };
}

// 鋪一格。same(dx,dy)：旁邊那格是不是同一塊布
export function layCloth({ F, DR, same, x, y, cx, cz, h, tag }) {
  const [W, E, B, Fr] = NEAR.map(([dx, dy]) => same(dx, dy));
  const l = cx - (W ? 0.5 : IN), r = cx + (E ? 0.5 : IN), back = cz - (B ? 0.5 : IN), fr = cz + (Fr ? 0.5 : IN), yy = h + 0.0187 /* 比木台（0.017）高、比地上的記號（0.0203 起）低：點和圈要畫得出來 */, top = h + UP;
  const uv = (a, b) => [a / 2, -b / 2], flat = (mat, a, b, c, d, up) => F.quad(mat, [[a, up, d], [b, up, d], [b, up, c], [a, up, c]], [0, 1, 0], mat === "cloth" ? [uv(a, d), uv(b, d), uv(b, c), uv(a, c)] : [[0, 0], [1, 0], [1, 1], [0, 1]], tag, 0.8);
  flat("cloth", l, r, back, fr, yy);
  // 最外圈一條淡淡的亮邊
  const rim = (a, b, c, d) => flat("clothrim", a, b, c, d, yy + 0.0004), T = 0.045;
  if (!W) rim(l, l + T, back, fr); if (!E) rim(r - T, r, back, fr); if (!B) rim(l, r, back, back + T); if (!Fr) rim(l, r, fr - T, fr);
  // 垂下來的片：前面的一直看得到；另外三面放在 DR，對著玩家的才畫
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]], quad = (Q, p, n) => Q.quad("drape", p, n, unit, tag, 0.95);
  const fz = cz + 0.4, bz = cz - 0.4, a = l + 0.07, c = r - 0.07;
  if (!Fr) quad(F, [[l, h, fz + 0.05], [r, h, fz + 0.05], [r, top, fz], [l, top, fz]], [0, 0.3, 1]);
  if (!B) quad(DR[0], [[r, h, bz - 0.05], [l, h, bz - 0.05], [l, top, bz], [r, top, bz]], [0, 0.3, -1]);
  if (!W) quad(DR[1], [[a - 0.05, h, back], [a - 0.05, h, fr], [a, top, fr], [a, top, back]], [-1, 0.3, 0]);
  if (!E) quad(DR[2], [[c + 0.05, h, fr], [c + 0.05, h, back], [c, top, back], [c, top, fr]], [1, 0.3, 0]);
}

// 站在布裡面的那幾隻：身邊圍一圈。list：[{ pos, big, tone }]
const ring = new CylinderGeometry(0.33, 0.42, UP - 0.04, 24, 1, true); ring.userData.keep = true;
export function makeWraps(map) {
  const g = new Group(), pool = [];
  g.userData.set = list => {
    while (pool.length < list.length) { const m = new Mesh(ring, new MeshLambertMaterial({ map, emissive: GLOW, emissiveMap: map, transparent: true, alphaTest: 0.4, side: DoubleSide })); pool.push(m); g.add(m); }
    pool.forEach((m, i) => { const u = list[i]; m.visible = !!u; if (!u) return; const k = u.big ? 1.6 : 1; m.scale.set(k, 1, k); m.position.copy(u.pos); m.position.y += (UP - 0.04) / 2; m.material.color.setRGB(...u.tone); });
  };
  return g;
}
