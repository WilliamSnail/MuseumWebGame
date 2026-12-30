// Yuga Bot 銀行標誌的線條（12-25，翊文挑的 A「鈔票紋」）：很多條線圍成壹個圓，中間空出來的是 Y。只有座標，沒有顏色。
// 誰在用：tools/assets/bank_mark.cjs（畫成圖）、bank_mark.js（載入中，線壹條壹條畫出來）
const N = n => +n.toFixed(2), DX = 193.22, DY = 173.97;
export const Y_R = 106; // 圓的半徑，超出去的要切掉
// 每壹條：{ d, k }，k 是離 Y 多遠（0 最近）。small 是縮小用：線比較粗、比較少
export function yLines(small) {
  const [w, x0, dx, y0, dy, v0, dv, n, m] = small ? [27, 24, 42, 10.69, 18.7, -32.3, -56.51, 2, 2] : [17, 18, 26, 8.01, 11.58, -24.22, -34.99, 4, 3], arm = [], vee = [];
  for (let k = 0; k < n; k++) for (const s of [1, -1]) { const x = x0 + dx * k, y = y0 + dy * k; arm.push({ k, d: `M${s * x},${Y_R + 4} V${N(y)} L${N(s * (x + DX))},${N(y - DY)}` }); }
  for (let k = 0; k < m; k++) { const y = v0 + dv * k; vee.push({ k, d: `M${-DX},${N(y - DY)} L0,${N(y)} L${DX},${N(y - DY)}` }); }
  return { w, arm, vee };
}
