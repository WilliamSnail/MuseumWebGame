// 股票走勢圖的 Y 軸價格（翊文 12-17：「這個Y軸都沒有顯示價格」）：最高、最低，加上虛線（1日是昨收，7日、30日是第一根的開）。
// 價寫在圖左邊留出來的一條窄欄裡（HTML，不寫進 SVG，免得被拉伸變形），所以不會蓋到右邊最新的幾根。
// 1日（ui_bank.js 的 chart）、7日和30日（bank_stock_hist.js）共用這一支。單位跟畫面上的價一樣：美股是美金、台股和其他是籌碼。
import { usd } from "./bank_usd.js";

const num = (v, dp) => (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
// 軸上的價：美股 $312.50；籌碼 ≥ 1,000 寫整數（10,301），比較小的寫兩位小數
export const axisPx = (s, v) => (s && s.cur === "USD" ? usd(v) : Math.abs(v) >= 1000 ? num(Math.round(v), 0) : num(v, 2));
// 回 { html, w }：html 是左邊那條欄（裡面每個價用 top% 定位），w 是欄寬（rem，給底下的時間軸讓位）；geo ＝ { H, pad, lo, hi, base }
export function yAxis(s, geo) {
  const { H, pad, lo, hi, base } = geo, span = Math.max(1e-9, hi - lo), y = v => H - pad - (v - lo) / span * (H - 2 * pad);
  const items = [[hi, "hi"], [lo, "lo"]];
  if (base != null && base > lo && base < hi && Math.min(y(lo) - y(base), y(base) - y(hi)) > H * 0.26) items.push([base, "base"]); // 虛線太靠近最高、最低就不標，免得疊住
  const texts = items.map(([v, k]) => [axisPx(s, v), k, y(v)]), n = Math.max(...texts.map(t => t[0].length));
  const w = +(n * 0.46 + 0.5).toFixed(2); // 每個字約 .46rem（11px 的字）再加一點空隙
  return { w, html: `<div class="bank-ylab" style="width:${w}rem" aria-hidden="true">${texts.map(([t, k, yy]) => `<span class="${k}" style="top:${(yy / H * 100).toFixed(1)}%">${t}</span>`).join("")}</div>` };
}
// 把 svg 和左邊的價包成壹塊（給 .bank-chart 的 html 用）
export const plotHtml = (W, H, inner, yax) => `<div class="bank-plot">${yax ? yax.html : ""}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${inner}</svg></div>`;
