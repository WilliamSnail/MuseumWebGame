// ================================================================
//  立體的材料庫（three.js，12-23，翊文：「我們可以做材料索引重複使用」）：皮革、桌布、木頭、銅……每種有名字，要用就叫名字，不要各檔自己調壹份。
//    mat("皮革的名字", { color, repeat: [橫, 直], rough, … })  回傳材質；color 是染上去的顏色，repeat 是花紋重複幾次
//    roomLight(renderer)  房間的反光（銅、亮光漆要有東西可以反射才像）：scene.environment = roomLight(st.ren)
//    有哪些、長怎樣：docs/素材/立體材質.md（樣本圖用 node tools/dev/shot/mats_sheet.cjs 重照）。加壹種：在 MATS 加壹條，再重照
//  花紋都是程式畫的，不用下載圖；每種只算壹次，大家共用。只有用 import() 載入的檔可以 import 它。
// ================================================================
import { BackSide, BoxGeometry, CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace } from "three";
import { canvasOf, seeded } from "./gl_stage.js";

// ---------- 花紋 ----------
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 接得起來的雜訊：cells 是壹邊幾格，x、y 是 0～1
function noise(cells, seed) {
  const r = seeded(seed), v = Float32Array.from({ length: cells * cells }, r), at = (i, j) => v[((j % cells) + cells) % cells * cells + ((i % cells) + cells) % cells];
  return (x, y) => { const a = x * cells, b = y * cells, i = Math.floor(a), j = Math.floor(b), u = step(0, 1, a - i), w = step(0, 1, b - j); return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), w); };
}
// 細胞狀的紋（皮革）：離最近兩顆點的距離差，靠近 0 就是皺摺
function cells(n, seed) {
  const r = seeded(seed), px = Float32Array.from({ length: n * n }, r), py = Float32Array.from({ length: n * n }, r);
  return (x, y) => { const a = x * n, b = y * n, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + n) % n) * n + (i + p + n) % n, d = Math.hypot(i + p + px[k] - a, j + q + py[k] - b); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return d2 - d1; };
}
// 壹點壹點算出來的圖：fn(x, y) 回 0～255 的灰，或 [紅, 綠, 藍]
const pixels = (w, h, fn) => canvasOf(w, h, g => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const c = fn(x / w, y / h); if (typeof c === "number") d[k] = d[k + 1] = d[k + 2] = c; else { d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; } d[k + 3] = 255; } g.putImageData(im, 0, 0); });
// 短短的毛：桌布、地毯
const fibers = (seed, n, len, base, lo, hi) => canvasOf(512, 512, g => { const r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, 512, 512); g.lineWidth = 1; for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, a = r() * 6.28, l = len * (0.5 + r()); g.strokeStyle = r() < 0.5 ? lo : hi; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.7) * l, y + Math.sin(a + 0.7) * l); g.stroke(); } });
const suits = c => { const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "92px serif"; ["♠", "♥", "♣", "♦"].forEach((s, i) => { g.fillStyle = i % 2 ? "#ffffff12" : "#00000012"; g.fillText(s + "\ufe0e", 128 + (i % 2) * 256, 128 + (i >> 1) * 256); }); return c; };
function grain() { // 木頭：每片板子壹組年輪，加上順著木紋的細孔
  const warp = noise(4, 21), fine = noise(32, 22), tone = noise(3, 23), c = pixels(512, 512, (x, y) => { const p = Math.floor(y * 3), ly = y * 3 - p, off = p * 0.37, w = warp(x + off, y) * 1.5 + warp(x * 2 + off, y * 2 + 0.3) * 0.3, ring = Math.abs(((ly * 9 + w) % 1) * 2 - 1), k = mix(0.8, 1, step(0, 1, ring)) * (0.8 + 0.2 * fine(x * 0.125, y * 4)) * (0.84 + 0.2 * tone(x + off, y)) * [1, 0.92, 1.05][p] * (ly < 0.012 || ly > 0.988 ? 0.35 : 1); return [k * 214, k * 160, k * 108]; });
  const g = c.getContext("2d"), r = seeded(24); for (let i = 0; i < 1500; i++) { const x = r() * 512, y = r() * 512, l = 8 + r() * 46; g.strokeStyle = i % 4 ? "#2a120630" : "#ffe2b01c"; g.lineWidth = 0.5 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 2); g.stroke(); } return c;
}
const hide = () => { const a = cells(26, 31), b = cells(58, 32), n = noise(8, 33); return pixels(512, 512, (x, y) => (0.5 + 0.38 * step(0.02, 0.3, a(x, y)) + 0.12 * step(0, 0.35, b(x, y)) - 0.12 * n(x, y)) * 255); };

// 每張圖只算壹次。color：看得到的顏色；其他（凹凸、粗細）是灰的
const made = new Map();
function pic(key, draw, color) { if (!made.has(key)) { const t = new CanvasTexture(draw()); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = SRGBColorSpace; made.set(key, t); } return made.get(key); }

// ---------- 索引：名字 → 是什麼、適合做什麼、怎麼做 ----------
export const MATS = {
  leather: { name: "皮革", use: "扶手、沙發、箱子的把手", color: "#7a2c20", rough: 0.46, bump: ["hide", hide], map: ["hide-tone", () => { const n = noise(6, 34), a = cells(26, 31); return pixels(256, 256, (x, y) => (0.74 + 0.16 * n(x, y) + 0.1 * step(0.02, 0.25, a(x, y))) * 255); }], depth: 1.6 },
  felt: { name: "桌布", use: "賭桌、撞球桌、珠寶盒的內襯", color: "#23915a", rough: 1, bump: ["fiber", () => fibers(41, 26000, 7, "#808080", "#50505070", "#c8c8c870")], map: ["fiber-tone", () => fibers(42, 15000, 6, "#dcdcdc", "#a8a8a840", "#ffffff44")], depth: 0.9, env: 0.15 },
  suits: { name: "桌布（暗紋撲克花色）", use: "牌桌", color: "#23915a", rough: 1, bump: ["fiber", () => fibers(41, 26000, 7, "#808080", "#50505070", "#c8c8c870")], map: ["fiber-suits", () => suits(fibers(42, 15000, 6, "#dcdcdc", "#a8a8a840", "#ffffff44"))], depth: 0.9, env: 0.15 },
  wood: { name: "木頭（亮光漆）", use: "桌面、櫃台、輪盤的盆", color: "#a8683c", rough: 0.42, bump: ["grain", grain, true], map: ["grain", grain, true], depth: 0.4, env: 0.7 },
  dark: { name: "黑檀木", use: "發牌盒、棋盒、相框", color: "#4a2a1e", rough: 0.2, bump: ["grain", grain, true], map: ["grain", grain, true], depth: 0.3 },
  brass: { name: "黃銅", use: "釘子、邊條、把手、輪盤的頂", color: "#e3b04b", rough: 0.24, metal: 1, bump: ["brush", () => { const r = noise(128, 51), q = noise(12, 52); return pixels(256, 256, (x, y) => (0.5 + 0.3 * r(x * 0.06, y) + 0.2 * q(x, y)) * 255); }], depth: 0.25 },
  clay: { name: "籌碼的陶土", use: "籌碼、棋子、骰子", color: "#ffffff", rough: 0.55, bump: ["speck", () => { const n = noise(90, 61); return pixels(256, 256, (x, y) => (0.6 + 0.4 * n(x, y)) * 255); }], depth: 0.35 },
  linen: { name: "牌紙（布紋）", use: "撲克牌、邀請卡、票", color: "#ffffff", rough: 0.9, bump: ["weave", () => pixels(128, 128, (x, y) => (0.6 + 0.2 * Math.sin(x * 6.2832 * 32) + 0.2 * Math.sin(y * 6.2832 * 32)) * 255)], depth: 0.12, env: 0.12 },
  enamel: { name: "琺瑯", use: "按鍵、徽章、招牌", color: "#1f7a4a", rough: 0.22, map: ["glaze", () => { const n = noise(7, 81), f = noise(60, 82); return pixels(256, 256, (x, y) => (0.84 + 0.12 * n(x, y) + 0.04 * f(x, y)) * 255); }], depth: 0, env: 0.9 },
  velvet: { name: "絨毯", use: "地毯、布幕、禮物的緞帶", color: "#5a1c26", rough: 1, bump: ["pile", () => fibers(71, 30000, 4, "#707070", "#30303090", "#d0d0d080")], map: ["pile-tone", () => { const n = noise(5, 72); return pixels(256, 256, (x, y) => (0.7 + 0.3 * n(x, y)) * 255); }], depth: 2.2, env: 0.1 },
};
export function mat(id, { color, repeat = [1, 1], rough, map, bump, ...more } = {}) {
  const d = MATS[id]; if (!d) throw new Error("沒有這種材料：" + id + "（有的：" + Object.keys(MATS).join("、") + "）");
  const use = p => { const t = pic(p[0], p[1], p[2] || p === d.map).clone(); t.repeat.set(repeat[0], repeat[1]); return t; }; // 複製的只換重複幾次，圖還是同壹張
  return new MeshStandardMaterial({ color: color || d.color, roughness: rough == null ? d.rough : rough, metalness: d.metal || 0, map: map || (d.map ? use(d.map) : null), bumpMap: bump || (d.bump ? use(d.bump) : null), bumpScale: d.depth, envMapIntensity: d.env == null ? 1 : d.env, ...more });
}

// ---------- 反光 ----------
const rooms = new WeakMap();
export function roomLight(ren) { // 暗暗的房間、天花板三盞暖燈、旁邊壹扇窗：只拿來反射，畫面上看不到
  if (rooms.has(ren)) return rooms.get(ren); const sc = new Scene(), box = new BoxGeometry(1, 1, 1), put = (color, k, x, y, z, w, h, d, side) => { const m = new MeshBasicMaterial({ color }); m.color.multiplyScalar(k); if (side) m.side = side; const o = new Mesh(box, m); o.position.set(x, y, z); o.scale.set(w, h, d); sc.add(o); };
  put("#3a2418", 0.9, 0, 0, 0, 20, 20, 20, BackSide); put("#5a2c20", 0.8, 0, 0, -9.5, 19, 19, 0.5); [-5, 0, 5].forEach(x => put("#ffe0b0", 9, x, 3, 9, 2.4, 1.2, 0.2)); put("#ffd9a0", 3, 0, -5, 9, 9, 0.7, 0.2); put("#9fc4ff", 1.6, -9.4, 1, 2, 0.2, 5, 5);
  const pm = new PMREMGenerator(ren), t = pm.fromScene(sc, 0.03).texture; pm.dispose(); sc.traverse(o => { if (o.material) o.material.dispose(); }); box.dispose(); rooms.set(ren, t); return t;
}
