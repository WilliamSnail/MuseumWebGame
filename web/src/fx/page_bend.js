// ================================================================
//  書頁怎麼捲（01-02）：純計算，不碰畫面。畫在 page_3d.js，測試在 test/web/pageturn.test.cjs。
//  座標：x 從書背 0 到紙邊 W，y 中間是 0、往上是正的。抓的那點原來在 (W, ay)，現在到了 F。
//  折線在兩點中間、跟拉的方向垂直，折線外面的紙繞過壹根圓柱翻到背面。
// ================================================================
export const FAR = 900, PAGE_UP = 0.8; // 鏡頭多遠（gl_props.js）；紙平放時離底下多高
const SLOPE = 1.6, NX = 64, NV = 40; // 往書背拉 1 像素，能斜的量最多收幾像素（越小越早開始轉正）；限制的表有多細

// fat 圓柱多粗；lift 翹起來的高度打幾折；room 上下可以超出書幾像素（0：不管，手機上下都被別的東西蓋著）
export function pageBend(W, h, { fat, lift, room }) {
  const bend = ([fx, fy], ay) => { const D = Math.hypot(W - fx, ay - fy), R = Math.max(0.01, Math.min(fat, D * 0.27, (2 * W - D) * 0.27 + 0.5)); return { D, R, ux: D > 0.5 ? (W - fx) / D : 1, uy: D > 0.5 ? (ay - fy) / D : 0, half: Math.PI * R, edge: (D + Math.PI * R) / 2 }; };
  const roll = (s, { R, half }) => (s <= 0 ? [s, 0] : s < half ? [R * Math.sin(s / R), R * (1 - Math.cos(s / R))] : [half - s, 2 * R]); // 離折線 s 的紙捲到哪、多高
  // 上下兩邊最多超出書幾像素，靠近鏡頭會變大也算
  const over = (f, ay) => { const b = bend(f, ay); let m = 0; if (b.D < 1) return 0; for (const cy of [h / 2, -h / 2]) for (let i = 0; i <= 16; i++) { const s = (W * i / 16 - W) * b.ux + (cy - ay) * b.uy + b.edge, [to, z] = roll(s, b); m = Math.max(m, Math.abs(cy + (to - s) * b.uy) * FAR / (FAR - PAGE_UP - z * lift) - h / 2); } return m; };
  // 每個 x 最多能斜多少。斜折和直捲中間有壹段壹定會超出去，到了才擋會突然跳成直的：所以提早壹點壹點收，紙自己順順轉正
  const table = (ay, way) => {
    const top = h + room, lim = [];
    for (let i = 0; i <= NX; i++) { const x = -W + 2 * W * i / NX; let v = top; for (let j = 1; j <= NV; j++) if (over([x, ay + way * top * j / NV], ay) > room - 6) { v = top * (j - 1) / NV; break; } lim.push(v); }
    const step = 2 * W / NX * SLOPE; for (let i = 1; i <= NX; i++) lim[i] = Math.min(lim[i], lim[i - 1] + step); for (let i = NX - 1; i >= 0; i--) lim[i] = Math.min(lim[i], lim[i + 1] + step);
    return lim;
  };
  let kept = null;
  const tame = (f, ay) => {
    if (!room || Math.abs(f[1] - ay) < 1) return f; if (!kept || kept.ay !== ay) kept = { ay };
    const way = f[1] > ay ? 1 : -1, lim = kept[way] || (kept[way] = table(ay, way)), u = Math.max(0, Math.min(NX - 0.001, (f[0] + W) / (2 * W) * NX)), i = Math.floor(u), most = lim[i] + (lim[i + 1] - lim[i]) * (u - i);
    return Math.abs(f[1] - ay) > most ? [f[0], ay + way * most] : f;
  };
  return { bend, roll, over, tame };
}
