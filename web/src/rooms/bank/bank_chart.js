// 股票的走勢圖：K 線（預設）和走勢線兩種（翊文 12-08：「所有顯示股票都改成預設是 K 線」）。
// 資料只有「每個時段一個價」（台股、美股每分鐘，館內店 15 分鐘）：K 線是把幾個價合成一根（開＝第一個、收＝最後一個、高低＝這段的最高最低）。
// 沒有每天的開高低收（莊家每天只記一個價），所以不做日 K，也不編。時間軸照伺服器給的 slots，不寫死分鐘數（美股夜盤會把壹天拉長）。
import { rerender } from "../../core/ui_core.js"; import { UI, h } from "../../core/ui_dom.js";

const MINS = [5, 15, 30, 60, 120, 240], MAX_K = 60, UP = "#FF8A78", DOWN = "#7FD39B";
export const stockKOn = hasSes => !!hasSes && UI.stockChart !== "line"; // 有時段資料才畫 K；其他（只有每天壹個價）只能畫線
// 每根 K 幾分鐘：至少含 2 個價，全天最多 60 根
export function kMinutes(slots, step) { const st = Math.max(1, step || 1); return MINS.find(m => m >= 2 * st && slots * st / m <= MAX_K) || MINS[MINS.length - 1]; }
// 回 { svg, mins }；geo ＝ { W, H, pad, lo, span }；pts ＝ 每個時段的價，第 i 個在第 off+i 格
export function candleSvg(pts, off, slots, step, geo) {
  const st = Math.max(1, step || 1), mins = kMinutes(slots, st), per = Math.max(1, Math.round(mins / st)), { W, H, pad, lo, span } = geo;
  const y = v => H - pad - (v - lo) / span * (H - 2 * pad), nb = Math.ceil(slots / per), slot = (W - 2 * pad) / Math.max(1, nb), bw = Math.max(1.6, slot * 0.62);
  const rows = new Map();
  pts.forEach((p, i) => { const b = Math.floor((off + i) / per), r = rows.get(b); if (!r) rows.set(b, { o: p, c: p, hi: p, lo: p }); else { r.c = p; if (p > r.hi) r.hi = p; if (p < r.lo) r.lo = p; } });
  let svg = "";
  for (const [b, r] of rows) {
    const x = pad + slot * (b + 0.5), up = r.c >= r.o, col = up ? UP : DOWN, top = y(Math.max(r.o, r.c)), bot = y(Math.min(r.o, r.c));
    svg += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(r.hi).toFixed(1)}" y2="${y(r.lo).toFixed(1)}" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/><rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.2, bot - top).toFixed(1)}" fill="${col}"/>`;
  }
  return { svg, mins };
}
// 切換：K 線（預設）／走勢線
export function chartTabs() {
  const on = UI.stockChart !== "line", pick = v => () => { UI.stockChart = v; rerender(); };
  return h("div", { class: "bank-ctfs", role: "tablist", "aria-label": "走勢圖畫法" },
    h("button", { type: "button", role: "tab", "aria-selected": String(on), class: "bank-ctf" + (on ? " on" : ""), onClick: pick("k") }, "K 線"),
    h("button", { type: "button", role: "tab", "aria-selected": String(!on), class: "bank-ctf" + (on ? "" : " on"), onClick: pick("line") }, "走勢線"));
}
