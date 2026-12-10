// 外匯的走勢圖（12-04 翊文：「外匯介面有像股票一樣有匯率線嗎?」「可以做k線嗎」）：今天的線、5／15／60 分 K、日 K。
// 資料是 casino act "fx" op "chart"（shared/stock/fx_trade.js 的 casFxChart，只讀、要看的時候才拿）。價是遊戲價，畫面寫匯率（÷ scale）。漲紅跌綠。
import { refreshQuiet, rerender } from "../../core/ui_core.js"; import { UI, h } from "../../core/ui_dom.js";

const TFS = [["line", "今天"], ["5", "5 分"], ["15", "15 分"], ["60", "60 分"], ["day", "日 K"]];
const W = 300, H = 120, PAD = 4;
const box = () => UI.fxChart || (UI.fxChart = { tf: "15", got: {}, loading: {} });

function load(NET, id, tf) {
  const C = box(), key = id + "|" + tf, old = C.got[key];
  if (C.loading[key] || (old && Date.now() - old.at < 60000) || !NET || !NET.loggedIn) return;
  C.loading[key] = true;
  NET.call("casino", { act: "fx", op: "chart", id, tf })
    .then(r => { C.got[key] = { at: Date.now(), r: r && r.ok !== false ? r : null }; })
    .catch(() => { C.got[key] = { at: Date.now(), r: null }; })
    .finally(() => { C.loading[key] = false; if (UI.screen === "bank") refreshQuiet(); });
}
// 圖本體：回 { svg, hi, lo, from, to, up }；沒東西回 null
export function fxChartShape(r) {
  const y = (v, lo, span) => H - PAD - (v - lo) / span * (H - 2 * PAD);
  if (r.tf === "line") {
    const a = r.line || [];
    if (a.length < 2) return null;
    const lo = Math.min(...a), hi = Math.max(...a), span = Math.max(1, hi - lo), up = a[a.length - 1] >= a[0];
    const pts = a.map((v, i) => `${(PAD + i / (a.length - 1) * (W - 2 * PAD)).toFixed(1)},${y(v, lo, span).toFixed(1)}`).join(" "), base = y(a[0], lo, span).toFixed(1);
    return { hi, lo, from: "開盤 05:00", to: "現在", up, svg: `<line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/><polyline class="${up ? "up" : "down"}" points="${pts}"/>` };
  }
  const c = r.candles || [];
  if (!c.length) return null;
  const lo = Math.min(...c.map(k => k[3])), hi = Math.max(...c.map(k => k[2])), span = Math.max(1, hi - lo);
  const show = c.slice(-60), slot = (W - 2 * PAD) / Math.max(show.length, 8), bw = Math.max(1.4, slot * 0.66);
  const svg = show.map((k, i) => {
    const x = PAD + slot * (i + 0.5), up = k[4] >= k[1], top = y(Math.max(k[1], k[4]), lo, span), bot = y(Math.min(k[1], k[4]), lo, span);
    return `<g class="${up ? "up" : "down"}"><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(k[2], lo, span).toFixed(1)}" y2="${y(k[3], lo, span).toFixed(1)}"/><rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, bot - top).toFixed(1)}"/></g>`;
  }).join("");
  const when = k => String(k[0]).slice(5).split("-").join("/");
  return { hi, lo, from: when(show[0]), to: when(show[show.length - 1]), up: show[show.length - 1][4] >= show[0][1], svg };
}
export function fxChartPanel(kit, F, p, NET) {
  const C = box(), tf = C.tf, key = p.id + "|" + tf;
  load(NET, p.id, tf);
  const got = C.got[key], shape = got && got.r ? fxChartShape(got.r) : null, dec = Math.max(0, Math.round(Math.log10(p.scale || 1))), rate = v => (v / p.scale).toFixed(dec);
  const tabs = h("div", { class: "bank-fx-tfs", role: "tablist" }, TFS.map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === tf), class: "bank-fx-tf" + (k === tf ? " on" : ""), onClick: () => { C.tf = k; rerender(); } }, t)));
  const body = shape
    ? [h("div", { class: "bank-fx-hilo" }, h("span", null, "高 ", h("b", null, rate(shape.hi))), h("span", null, "低 ", h("b", null, rate(shape.lo)))),
      h("div", { class: "bank-fx-chart", role: "img", "aria-label": `${p.name} 走勢，最高 ${rate(shape.hi)}，最低 ${rate(shape.lo)}`, html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${shape.svg}</svg>` }),
      h("div", { class: "bank-fx-axis" }, h("span", null, shape.from), h("span", null, shape.to))]
    : h("p", { class: "bank-empty-dark" }, !got ? "畫圖中……" : "這段時間還沒有夠畫圖的價。");
  return kit.panel("匯率走勢", p.name, tabs, body, tf === "day" ? h("p", { class: "bank-fx-note" }, "日 K 最多看 60 天。") : null);
}
