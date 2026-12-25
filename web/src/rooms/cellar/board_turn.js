// ================================================================
//  地下的地圖可以轉（翊文 12-24：「按住右鍵可以左右動直接旋轉地圖」「佩佩等等的sprite還有敵人…永遠面向同一個地方」）。這裡只有算的，不碰 three.js，測試直接跑。
//  做法：鏡頭和燈都不動，轉的是地圖。站著的東西本來就對著鏡頭，只要換位置，不用轉身；招式、帽子的動作也照舊。
//    makeTurn()      → { a（現在轉了幾度，弧度）, set(a), go(x, z) 地圖上的點轉到哪, back(x, z) 倒過來 }
//    wallK(a)        後面的牆多高（1 ＝原本，轉到前面就矮成 LOW_K，不擋到人）
//    sideK(a, 左邊的)  斜角中間那截高的側牆多高
//    wide(a)         離原本的角度多遠（0～1），畫面大小照這個慢慢換，整圈都同樣大
//    quarter(a)      寫著字的記號要轉幾個直角，字才不會倒著
//    lens(…)         鏡頭放哪、要裝得下多寬多高（鏡頭本來就偏 6 度，手機不偏）
//    order、cellAt    從最前面的格子開始找，點到哪壹格
// ================================================================
export const LV = 0.6, DIP = 0.2; // 高壹階有多高、水面比地板低多少
export const LOW_K = 0.336, FULL = Math.PI * 2; // LOW_K：1.25 高的牆剩 0.42，跟地圖中間的矮牆壹樣高
const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
export const wrap = a => { a %= FULL; return a > Math.PI ? a - FULL : a <= -Math.PI ? a + FULL : a; }; // 收成 −180～180 度
export const wallK = a => LOW_K + (1 - LOW_K) * smooth((Math.cos(a) - 0.05) / 0.4);
// 斜角中間那截高的側牆：left ＝在場地左邊。轉到前面會擋到人，比後牆早變矮
export const sideK = (a, left) => Math.min(wallK(a), LOW_K + (1 - LOW_K) * smooth((0.64 - Math.sin(a) * (left ? 1 : -1)) / 0.38));
export const wide = a => smooth(Math.abs(wrap(a)) / 0.7);
export const quarter = a => { const q = Math.round(wrap(a) / (Math.PI / 2)); return q === -2 ? 2 : q; };
// 電腦上地圖轉壹點點，看得到架子的側面，高低才分得出來（翊文 12-24：「稍微一點點點的轉個角度」）；手機格子小，不轉
const TILT = 6 * Math.PI / 180;
export function lens(a, W, H, phone) {
  const t = phone ? 0 : TILT, sn = Math.sin(t), cs = Math.cos(t), b = wide(a), mix = (p, q) => p * (1 - b) + q * b; // 轉開以後看對角線：轉到哪都裝得下，也不會忽大忽小
  return { from: [11.66 * sn, 13, 11.66 * cs], z: mix(-0.5, -0.1), need: mix((W + 0.42) * cs + (H - 0.6) * sn, Math.hypot(W, H) * 0.98), tall: mix(8.1 * (cs + 0.55 * sn), 10.3) };
}
export function makeTurn() {
  let a = 0, c = 1, s = 0;
  return { get a() { return a; }, set(v) { a = wrap(v); if (Math.abs(a) < 1e-6) a = 0; c = Math.cos(a); s = Math.sin(a); }, go: (x, z) => [x * c + z * s, z * c - x * s], back: (x, z) => [x * c - z * s, z * c + x * s] };
}
// 所有格子，最靠近玩家的排前面。沒轉的時候＝從最下面那排、由左到右
export function order(W, H, go) { const l = []; for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) l.push([x, y, Math.round(go(x - (W - 1) / 2, y - (H - 1) / 2)[1] * 1000)]); return l.sort((a, b) => b[2] - a[2]); }
// at(x, y)：那壹格中間在畫面上的位置；ex、ez：往右壹格、往前壹格在畫面上是多少
export function cellAt(px, py, { list, at, ex, ez, skip }) {
  const det = ex[0] * ez[1] - ex[1] * ez[0];
  for (const [x, y] of list) { if (skip(x, y)) continue; const [cx, cy] = at(x, y), dx = px - cx, dy = py - cy; if (Math.abs((dx * ez[1] - dy * ez[0]) / det) <= 0.5 && Math.abs((ex[0] * dy - ex[1] * dx) / det) <= 0.5) return { x, y }; }
  return null;
}
// 點在牠的身體上，算不算點到牠。dx、up：離牠腳下往旁邊、往上多遠；k：牠多大；cw、ch：壹格多寬、多高
//   free：點到的那格走得到。牠只留身體中間那條（格子寬的壹半、到身高的四分之三），兩邊和頭頂讓給後面那格，不然正後面那格整個點不到（12-25 量 82 張圖，34 張有）
export function onBody(dx, up, k, cw, ch, free) {
  const tall = k * ch * 1.2; if (up < -6) return false;
  return free ? Math.abs(dx) <= cw * 0.25 && up <= tall * 0.75 : Math.abs(dx) <= k * cw * 0.36 + 4 && up <= tall;
}
// v 在 u 的正前方幾格（從玩家看過去）：0 不是，1 緊貼著，2 隔壹格
export function ahead(go, u, v) { const [dx, dz] = go(v.x - u.x, v.y - u.y); return Math.abs(dx) > 0.5 || dz < 0.6 ? 0 : dz < 1.5 ? 1 : dz < 2.4 ? 2 : 0; }
