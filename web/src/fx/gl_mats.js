// ================================================================
//  立體的材料庫（three.js，12-23，翊文：「我們可以做材料索引重複使用」）：皮革、桌布、木頭、銅……每種有名字，要用就叫名字，不要各檔自己調壹份。
//    matsReady()  圖讀好了（只讀壹次）。畫之前要先等它；讀不到的那張就沒有花紋，照樣能畫
//    mat("皮革的名字", { color, repeat: [橫, 直], rough, … })  回傳材質；color 是染上去的顏色，repeat 是花紋重複幾次
//    roomLight()  房間的反光（銅、亮光漆要有東西可以反射才像）：scene.environment = roomLight()
//    有哪些、長怎樣：docs/素材/立體材質.md。加壹種：花紋加在 tools/dev/shot/mats_bake.cjs、在 MATS 加壹條，跑 mats_bake.cjs，再跑 mats_sheet.cjs 重照樣本
//  花紋和反光都先算好存成圖（web/public/gl/）：在手機上現算要好幾秒，立體的畫面會晚出來（12-23）。只有用 import() 載入的檔可以 import 它。
// ================================================================
import { CubeTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture } from "three";

// ---------- 索引：名字 → 是什麼、適合做什麼、用哪張圖（bump 凹凸、map 顏色；檔名在 web/public/gl/）。env 現在沒有作用：反光強弱只看 scene.environmentIntensity ----------
export const MATS = {
  leather: { name: "皮革", use: "扶手、沙發、箱子的把手", color: "#7a2c20", rough: 0.46, bump: "hide", map: "hide-tone", depth: 1.6 },
  felt: { name: "桌布", use: "賭桌、撞球桌、珠寶盒的內襯", color: "#23915a", rough: 1, bump: "fiber", map: "fiber-tone", depth: 0.9, env: 0.15 },
  suits: { name: "桌布（暗紋撲克花色）", use: "牌桌", color: "#23915a", rough: 1, bump: "fiber", map: "fiber-suits", depth: 0.9, env: 0.15 },
  wood: { name: "木頭（亮光漆）", use: "桌面、櫃台、輪盤的盆", color: "#a8683c", rough: 0.42, bump: "grain", map: "grain", depth: 0.4, env: 0.7 },
  dark: { name: "黑檀木", use: "發牌盒、棋盒、相框", color: "#4a2a1e", rough: 0.2, bump: "grain", map: "grain", depth: 0.3 },
  brass: { name: "黃銅", use: "釘子、邊條、把手、輪盤的頂", color: "#e3b04b", rough: 0.24, metal: 1, bump: "brush", depth: 0.25 },
  clay: { name: "籌碼的陶土", use: "籌碼、棋子", color: "#ffffff", rough: 0.55, bump: "speck", depth: 0.35 },
  linen: { name: "牌紙（布紋）", use: "撲克牌、邀請卡、票", color: "#ffffff", rough: 0.9, bump: "weave", depth: 0.12, env: 0.12 },
  enamel: { name: "琺瑯", use: "按鍵、徽章、招牌", color: "#1f7a4a", rough: 0.22, map: "glaze", depth: 0, env: 0.9 },
  velvet: { name: "絨毯", use: "地毯、布幕、禮物的緞帶", color: "#5a1c26", rough: 1, bump: "pile", map: "pile-tone", depth: 2.2, env: 0.1 },
};

// ---------- 讀圖 ----------
const pics = new Map(); let ready = null, room = null;
const grab = async name => { const r = await fetch(`${import.meta.env.BASE_URL}gl/${name}`); if (!r.ok) throw new Error(name); return r.blob(); };
async function pic(name) { // 在旁邊解壓縮，不卡畫面
  const b = await grab(name + ".webp"), t = new Texture(await createImageBitmap(b, { imageOrientation: "flipY", colorSpaceConversion: "none" })); t.flipY = false; // 圖已經先翻好了：ImageBitmap 傳的時候不能翻
  t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; if (Object.values(MATS).some(d => d.map === name)) t.colorSpace = SRGBColorSpace; t.needsUpdate = true; pics.set(name, t);
}
export const matsReady = () => ready || (ready = Promise.all([...new Set(Object.values(MATS).flatMap(d => [d.map, d.bump]).filter(Boolean))].map(n => pic(n).catch(() => { /* 沒有花紋也能畫 */ })).concat(readRoom().catch(() => { /* 沒有反光也能畫 */ }))));
export function mat(id, { color, repeat = [1, 1], rough, map, bump, ...more } = {}) {
  const d = MATS[id]; if (!d) throw new Error("沒有這種材料：" + id + "（有的：" + Object.keys(MATS).join("、") + "）");
  const use = p => { const o = pics.get(p); if (!o) return null; const t = o.clone(); t.repeat.set(repeat[0], repeat[1]); return t; }; // 複製的只換重複幾次，圖還是同壹張
  return new MeshStandardMaterial({ color: color || d.color, roughness: rough == null ? d.rough : rough, metalness: d.metal || 0, map: map || (d.map ? use(d.map) : null), bumpMap: bump || (d.bump ? use(d.bump) : null), bumpScale: d.depth, envMapIntensity: d.env == null ? 1 : d.env, ...more });
}

// ---------- 反光 ----------
// room.png 是先算好的（mats_bake.cjs）：六面橫著排，五層由清楚到模糊往下排；亮度開三次方根存成 0～255，10 是最亮
async function readRoom() {
  const im = await createImageBitmap(await grab("room.png"), { colorSpaceConversion: "none", premultiplyAlpha: "none" }), g = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }).getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const half = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat((i / 255) ** 3 * 10)), one = DataUtils.toHalfFloat(1), px = n => new Uint16Array(n * n * 4), six = (n, f) => Array.from({ length: 6 }, (_, i) => new DataTexture(f(i), n, n));
  const levels = []; for (let lv = 1, y0 = 0; lv < 6; lv++) { const n = 256 >> lv, d = g.getImageData(0, y0, n * 6, n).data; levels.push(six(n, f => { const o = px(n); for (let y = 0, k = 0; y < n; y++) for (let x = 0, a = (y * n * 6 + f * n) * 4; x < n; x++, a += 4, k += 4) { o[k] = half[d[a]]; o[k + 1] = half[d[a + 1]]; o[k + 2] = half[d[a + 2]]; o[k + 3] = one; } return o; })); y0 += n; }
  const none = px(256), t = new CubeTexture(six(256, () => none)); t.type = HalfFloatType; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = false;
  // three.js 看 mipmaps 有幾個、第壹個多寬來選要讀哪壹層；最後多壹層 4×4 只是湊數，讀不到
  t.mipmaps = [...levels, six(4, () => px(4))].map((image, i) => ({ image, width: 256 >> i, height: 256 >> i })); t.isPMREMTexture = true; t.needsUpdate = true; room = t;
}
export const roomLight = () => room; // 暗暗的房間、天花板三盞暖燈、旁邊壹扇窗：只拿來反射，畫面上看不到
