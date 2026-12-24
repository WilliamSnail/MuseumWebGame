// 小房間後面的畫面：鏡頭怎麼對（純算術，測試在 test/web/walk_view.test.cjs）
// size 圖的寬高；box 想讓人看到的那塊 [x, y, 寬, 高]（圖的座標）；W 畫面寬；A 字上面剩多高；F 圖至少要蓋到哪裡
export function place(size, box, W, A, F) {
  const [w, h] = size, [x, y, bw, bh] = box;
  const k = Math.max(W / w, F / h, Math.min(W * .96 / bw, A * .96 / bh)); // 先蓋滿，再盡量靠近
  const clamp = (v, lo) => Math.min(0, Math.max(lo, v)); // 不要露出圖的外面
  return { k, x: clamp(W / 2 - (x + bw / 2) * k, W - w * k), y: clamp(A / 2 - (y + bh / 2) * k, F - h * k) };
}
