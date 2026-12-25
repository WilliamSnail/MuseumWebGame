// ================================================================
//  轉台轉之前的預告（樣圖，還沒接規則；規劃 docs/規劃/玩法/地下大機關.md〈轉台〉）：看得出整塊往哪邊轉、轉完誰站到哪壹格
//    makeDeckLook({ view }) → { show(look, style), free() }
//      look ＝ { at: [x, y] 左上角, moves: [{ id 或 lamp, side: "us"／"foe", from, to }], after: 轉完以後會被打到的格子 [[x, y], …] }
//      style "floor" 畫在地上：大家不動，地上的箭頭畫誰往哪走，要去的那格旁邊掛壹個圓牌，畫著誰會來
//            "ghost" 先淡淡演壹次：分身順著木台滑到新的那格停住，原本的變淡。紅格子換成轉完以後的，由外面用 preview.danger 給
// ================================================================
import { DoubleSide, Group, Mesh, MeshBasicMaterial } from "three";
import { canvasOf, freeAll, plane, texOf } from "./gl_kit.js";

const US = "#ffd257", FOE = "#ff8a70", INK = "#1c0d06", LOOP = 3.2; // LOOP：分身走壹輪幾秒（走 0.9，停住，再來）
const board = (draw, px, order) => { const m = new Mesh(plane, new MeshBasicMaterial({ map: texOf(canvasOf(px, px, draw)), transparent: true, depthWrite: false, side: DoubleSide })); m.renderOrder = order; return m; };
// 在四格的哪個角：順時針 0 左上、1 右上、2 右下、3 左下
const corner = ([x, y], [ax, ay]) => (y === ay ? (x === ax ? 0 : 1) : x === ax ? 3 : 2);
// 順時針的弧線箭頭：畫在木台外面那壹圈，站在上面的才不會蓋住它
function sweep(g, from, color) {
  const a = (from * 90 - 135) * Math.PI / 180, r = 214, path = () => { g.beginPath(); g.arc(256, 256, r, a + 0.3, a + 1.08); };
  const head = grow => { const t = a + 1.08, x = 256 + Math.cos(t) * r, y = 256 + Math.sin(t) * r; g.save(); g.translate(x, y); g.rotate(t + Math.PI / 2 + 0.1); g.beginPath(); g.moveTo(-8 - grow, -34 - grow * 1.3); g.lineTo(42 + grow * 1.6, 0); g.lineTo(-8 - grow, 34 + grow * 1.3); g.closePath(); g.fill(); g.restore(); };
  g.lineCap = "round"; [[INK, 38, 8], [color, 23, 0]].forEach(([c, w, grow]) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; path(); g.stroke(); head(grow); });
}
// 圓牌：從那壹隻的圖裡切出頭（去掉空白以後，上面那塊正方形）
function badge(im, color) {
  const w = im.width, h = im.height, d = canvasOf(w, h, g => g.drawImage(im, 0, 0)).getContext("2d").getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const n = Math.min(x1 - x0, y1 - y0) * 0.92, cx = (x0 + x1) / 2;
  return g => { g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(128, 128, 108, 0, 7); g.fillStyle = color; g.fill(); g.save(); g.beginPath(); g.arc(128, 128, 90, 0, 7); g.fillStyle = "#3a2a3c"; g.fill(); g.clip(); g.drawImage(im, cx - n / 2, y0, n, n, 40, 46, 176, 176); g.restore(); };
}
const dashed = g => { g.fillStyle = "rgba(255, 90, 60, .2)"; g.fillRect(8, 8, 112, 112); g.setLineDash([22, 13]); [["#170202", 15], ["#ff7a5c", 8]].forEach(([c, w]) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(13, 13, 102, 102); }); };

export function makeDeckLook({ view }) {
  const root = new Group(), faded = []; let step = null; view.props.add(root);
  const flat = (m, p, size, up) => { m.position.copy(p); m.position.y += up; m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1); root.add(m); return m; };
  const clear = () => { if (step) view.alive.delete(step); step = null; root.children.slice().forEach(m => { if (m.userData.keepMap) { m.material.dispose(); root.remove(m); } else freeAll(m); }); faded.splice(0).forEach(([m, o, a]) => { m.opacity = o; m.alphaTest = a; }); };
  function show(look, style) {
    clear(); const [ax, ay] = look.at, mid = view.spot(ax, ay).add(view.spot(ax + 1, ay + 1)).multiplyScalar(0.5), ghost = style === "ghost";
    flat(board(g => look.moves.forEach(m => sweep(g, corner(m.from, look.at), m.side === "foe" ? FOE : US)), 512, 6), mid, 3, 0.05);
    if (!ghost) {
      look.after.forEach(([x, y]) => flat(board(dashed, 128, 3), view.spot(x, y), 0.96, 0.04));
      look.moves.forEach(m => { const g = view.pieces.get(m.id); if (!g) return; const [x, y] = m.to, p = view.spot(x, y), c = board(badge(g.userData.pic.material.map.image, m.side === "foe" ? FOE : US), 256, 20); c.material.depthTest = false; c.position.set(p.x + (x === ax ? -0.62 : 0.62), p.y + 0.24, p.z + (y === ay ? -0.34 : 0.5)); c.rotation.x = -0.72; c.scale.setScalar(0.74); root.add(c); });
      return;
    }
    const run = look.moves.map(m => {
      const g = view.pieces.get(m.id); if (!g) return null; const { pic, k } = g.userData, o = new Mesh(plane, new MeshBasicMaterial({ map: pic.material.map, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide }));
      o.material.color.setRGB(1.75, 1.9, 2.1); /* 不吃燈光，自己調亮，帶壹點藍，跟真的人分得開 */ o.scale.copy(pic.scale); o.rotation.x = -0.42; o.renderOrder = 18 + m.to[1]; o.userData.keepMap = true; root.add(o); faded.push([pic.material, pic.material.opacity, pic.material.alphaTest]); pic.material.opacity = 0.13; pic.material.alphaTest = 0.02; const p = view.spot(...m.from); return { o, up: k * 0.46, x: p.x - mid.x, z: p.z - mid.z };
    }).filter(Boolean);
    const put = (turn, dim) => run.forEach(({ o, up, x, z }) => { const cs = Math.cos(turn * Math.PI / 2), sn = Math.sin(turn * Math.PI / 2); o.position.set(mid.x + x * cs - z * sn, mid.y + up, mid.z + x * sn + z * cs + 0.02); o.material.opacity = dim; });
    let from = null; step = t => { if (from === null) from = t; const u = ((t - from) % LOOP) / 0.9, e = Math.min(1, u); put(e * e * (3 - 2 * e), 0.9); }; put(1, 0.9); if (!look.still) view.alive.add(step);
  }
  return { show, free() { clear(); view.props.remove(root); } };
}
