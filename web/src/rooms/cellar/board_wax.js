// 打過蠟的地板（翊文 12-22：「打蠟好像不夠明顯或看的出來」）：那壹層原本的地板，整條連成壹片，擦得很亮。
//   makeWax({ s, W, H, imFloor, n, light, wx, wz, topOf }) → 沒有打蠟的格子就回 null
//     .base      地板的圖（整張地圖壹張，照格子取 uv）　.gloss 亮邊、反光、滑過的痕跡（不吃燈，暗處也看得到）
//     .uv(x, y)  那壹格在圖上的位置
//     .reflect(物件們)   要倒映的紙板；倒影畫在地板下面，旁邊壹般的地板會擋住，所以只有打蠟的格子看得到
//     .step()    畫之前叫壹次：倒影跟著本人走
//   倒影怎麼來的：地板畫了但不寫深度，倒影比地板晚畫、比旁邊的地板深，不用另外畫壹次整個畫面，手機不會變慢。
import { AdditiveBlending, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial } from "three";
import { bdTile } from "../../../../shared/cellar/board.js";
import { canvasOf, plane, seeded, texOf } from "./gl_kit.js";

const PX = 112;
export function makeWax({ s, W, H, imFloor, n = 3, light = false, wx, wz, topOf, turn = (x, z) => [x, z] }) {
  const wax = (x, y) => x >= 0 && y >= 0 && x < W && y < H && bdTile(s, x, y) === "=", cells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (wax(x, y)) cells.push([x, y]);
  if (!cells.length) return null;
  const r = seeded(W * 91 + cells.length * 7 + cells[0][0]), h0 = topOf(...cells[0]);
  const base = canvasOf(W * PX, H * PX, g => {
    for (const [x, y] of cells) {
      if (imFloor) { const k = imFloor.width / n; g.drawImage(imFloor, (x % n) * k, (y % n) * k, k, k, x * PX, y * PX, PX + 1, PX + 1); } else { g.fillStyle = "#6b4a30"; g.fillRect(x * PX, y * PX, PX, PX); }
    }
    g.globalCompositeOperation = "source-atop"; // 擦過的地板比旁邊深壹點，白的反光才看得出來（白地板在燈下會整片白掉）
    g.fillStyle = light ? "rgba(104,102,108,.5)" : "rgba(96,50,22,.3)"; g.fillRect(0, 0, W * PX, H * PX);
  });
  const gloss = canvasOf(W * PX, H * PX, g => {
    g.save(); g.beginPath(); cells.forEach(([x, y]) => g.rect(x * PX, y * PX, PX, PX)); g.clip();
    // 每壹條直的（或橫的）連在壹起的格子，算壹道
    const runs = [], seen = new Set();
    for (const [dx, dy] of [[1, 0], [0, 1]]) for (const [x, y] of cells) { if (wax(x - dx, y - dy)) continue; let len = 1; while (wax(x + dx * len, y + dy * len)) len++; if (len > 1) { runs.push([x, y, dx, dy, len]); for (let i = 0; i < len; i++) seen.add((x + dx * i) + "," + (y + dy * i)); } }
    cells.forEach(([x, y]) => { if (!seen.has(x + "," + y)) runs.push([x, y, 1, 0, 1]); });
    for (const [x, y, dx, , len] of runs) {
      g.save(); g.translate((x + (dx ? 0 : 1)) * PX, y * PX); if (!dx) g.rotate(Math.PI / 2); const L = len * PX; // 轉成都是往右的
      const band = g.createLinearGradient(0, 0, 0, PX); band.addColorStop(0.1, "#fff0"); band.addColorStop(0.24, `rgba(255,250,232,${light ? 0.5 : 0.3})`); band.addColorStop(0.36, "#fff0"); g.fillStyle = band; g.fillRect(0, 0, L, PX); // 順著走道的長反光
      g.lineCap = "round"; // 滑過的痕跡：兩道長長的，尾巴淡掉
      for (const [y0, a] of [[0.6, 0.8], [0.76, 0.62]]) { const x0 = PX * (0.3 + r() * 0.15), x1 = L - PX * (0.3 + r() * 0.15), q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, "#fff0"); q.addColorStop(0.2, `rgba(255,252,240,${a})`); q.addColorStop(1, "#fff0"); g.strokeStyle = q; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0 * PX); g.bezierCurveTo(x0 + (x1 - x0) * 0.3, (y0 - 0.05) * PX, x0 + (x1 - x0) * 0.7, (y0 + 0.06) * PX, x1, y0 * PX); g.stroke(); }
      g.restore();
    }
    g.restore();
    // 亮邊：柔柔的，往裡面淡掉，只在整片的外圍（硬的框會像壹片玻璃）
    for (const [x, y] of cells) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (wax(x + dx, y + dy)) continue; const w = PX * 0.2, a = x * PX, b = y * PX, q = dx ? g.createLinearGradient(dx < 0 ? a : a + PX, 0, dx < 0 ? a + w : a + PX - w, 0) : g.createLinearGradient(0, dy < 0 ? b : b + PX, 0, dy < 0 ? b + w : b + PX - w);
      q.addColorStop(0, light ? "rgba(255,255,255,1)" : "rgba(255,226,160,.95)"); q.addColorStop(0.16, light ? "rgba(255,255,255,.75)" : "rgba(255,214,140,.6)"); q.addColorStop(1, "rgba(255,220,150,0)"); g.fillStyle = q; g.fillRect(dx > 0 ? a + PX - w : a, dy > 0 ? b + PX - w : b, dx ? w : PX, dy ? w : PX);
    }
    if (light) { g.strokeStyle = "rgba(58,54,60,.8)"; g.lineWidth = 4; g.beginPath(); for (const [x, y] of cells) { const a = x * PX, b = y * PX, e = a + PX, d = b + PX; [[x, y - 1, a, b + 2, e, b + 2], [x, y + 1, a, d - 2, e, d - 2], [x - 1, y, a + 2, b, a + 2, d], [x + 1, y, e - 2, b, e - 2, d]].forEach(([u, v, p, q, m, n1]) => { if (!wax(u, v)) { g.moveTo(p, q); g.lineTo(m, n1); } }); } g.stroke(); } // 白地板：外圍再壹條細的深線
    // 閃亮的小星星：隔壹格壹顆
    cells.forEach(([x, y], i) => { if (i % 2) return; const cx = (x + 0.76) * PX, cy = (y + 0.25) * PX, R = PX * (0.15 + r() * 0.04); g.fillStyle = "#fffdf2"; g.shadowColor = "#fff3c0"; g.shadowBlur = 10; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? R * 0.2 : R; g[k ? "lineTo" : "moveTo"](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); g.fill(); g.shadowBlur = 0; });
  });
  // ---------- 倒影 ----------
  const group = new Group(), pairs = new Map(), flip = new Matrix4().makeScale(1, -1, 1); flip.elements[13] = 2 * h0; group.matrixWorldAutoUpdate = false; group.name = "wax";
  const beam = texOf(canvasOf(32, 128, g => { const v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, "#ffd58a"); v.addColorStop(0.35, "#c98a3a"); v.addColorStop(1, "#000"); g.fillStyle = v; g.fillRect(0, 0, 32, 128); const q = g.createLinearGradient(0, 0, 32, 0); q.addColorStop(0, "#000"); q.addColorStop(0.5, "#fff"); q.addColorStop(1, "#000"); g.globalCompositeOperation = "multiply"; g.fillStyle = q; g.fillRect(0, 0, 32, 128); })), beams = new Map();
  const near = o => cells.some(([x, y]) => { const [a, b] = turn(wx(x), wz(y)); return Math.abs(o.x - a) < 1.3 && o.z - b < 0.8 && o.z - b > -2.2; }); // turn：地圖轉了，格子跑到哪
  return {
    base: texOf(base), gloss: texOf(gloss), group,
    uv: (x, y) => [[x / W, 1 - (y + 1) / H], [(x + 1) / W, 1 - (y + 1) / H], [(x + 1) / W, 1 - y / H], [x / W, 1 - y / H]],
    reflect(list, alpha = 0.62) {
      for (const o of list) { if (pairs.has(o)) continue; const m = new Mesh(o.geometry || plane, new MeshBasicMaterial({ map: o.material.map, transparent: true, opacity: alpha, alphaTest: 0.02, depthWrite: false, side: DoubleSide, vertexColors: !!o.material.vertexColors })); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.renderOrder = o.userData.wide ? -4 : -3; if (o.userData.wide) m.material.color.setScalar(1.25); m.frustumCulled = false; group.add(m); pairs.set(o, m);
        if (o.userData.lamp) { const b = new Mesh(plane, new MeshBasicMaterial({ map: beam, transparent: true, blending: AdditiveBlending, opacity: light ? 0.45 : 1, depthWrite: false, side: DoubleSide })); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.renderOrder = -2; b.frustumCulled = false; group.add(b); beams.set(o, b); } } // 燈的光在地上拉長壹條
    },
    step() {
      pairs.forEach((m, o) => {
        let p = o, on = o.visible; while (p.parent) { p = p.parent; on = on && p.visible; }
        if (!p.isScene) { group.remove(m); m.material.dispose(); pairs.delete(o); const b = beams.get(o); if (b) { group.remove(b); b.material.dispose(); beams.delete(o); } return; } // 本人不在了，倒影也拿掉
        m.matrixWorld.multiplyMatrices(flip, o.matrixWorld); const e = o.matrixWorld.elements; m.visible = on && (o.userData.wide || near({ x: e[12], z: e[14] })); m.material.map = o.material.map; if (!o.userData.wide) m.material.color.copy(o.material.color); const b = beams.get(o); if (b) { b.visible = m.visible; b.matrixWorld.makeScale(0.55, 1.9, 1).setPosition(e[12], h0 - 0.98, e[14]); }
      });
    },
    free() { pairs.forEach(m => m.material.dispose()); pairs.clear(); beams.forEach(b => b.material.dispose()); beams.clear(); beam.dispose(); },
  };
}
