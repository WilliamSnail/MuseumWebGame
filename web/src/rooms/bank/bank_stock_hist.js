// 股票走勢圖的「1日／7日／30日」（翊文 12-15：「趨勢的那邊再多加一個一日、七日 30天」）。只有台股、美股（s.market 是 "tw"／"us"）和集團股（"grp"，12-27）；館內店不加。
// 資料：casino act "stockHist"，mk 是 "tw"、"us" 或 "grp"，回 days（每天的 [開, 高, 低, 收]，最多 60 天，不含今天）和 bars（最近 7 天的 [第幾根, 開, 高, 低, 收]）。
// 切到 7日／30日才去拿，拿過的同一個市場這次開頁面不重拿（UI.stockHist 放在記憶體，重新整理才清）。
// 7日：每天切成幾根（台股每根 60 分、美股 120 分），最後接今天（用 s.intraday 合成）。30日：日 K，最後一根是今天。走勢線：用每根的收盤連線。
import { refreshQuiet, rerender } from "../../core/ui_core.js"; import { UI, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { plotHtml, yAxis } from "./bank_chart_y.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

const RANGES = [["1d", "1日"], ["7d", "7日"], ["30d", "30日"]], W = 240, H = 56, PAD = 4, UP = "#FF8A78", DOWN = "#7FD39B", PER = { tw: 60, us: 120, grp: 16 }, MAX_SLOT = 60;
const box = () => UI.stockHist || (UI.stockHist = { got: {}, loading: {} });
export const rangeOn = s => !!s && (s.market === "tw" || s.market === "us" || s.market === "grp");
export const rangeOf = s => (rangeOn(s) && UI.stockRange === "7d" ? "7d" : rangeOn(s) && UI.stockRange === "30d" ? "30d" : "1d");

function load(mk) {
  const C = box(), old = C.got[mk];
  if (C.loading[mk] || (old && old.r && old.day === todayStr()) || (old && Date.now() - old.at < 30000) || !NET || !NET.loggedIn) return; // 拿到了就不再拿；失敗等 30 秒才再試
  C.loading[mk] = true;
  NET.call("casino", { act: "stockHist", mk })
    .then(r => { C.got[mk] = { at: Date.now(), day: todayStr(), r: r && r.ok !== false ? r : null }; })
    .catch(() => { C.got[mk] = { at: Date.now(), r: null }; })
    .finally(() => { C.loading[mk] = false; if (UI.screen === "bank") refreshQuiet(); });
}
// 別的地方要每天的收盤（館方基金的近 7 日）：沒拿過就去拿，拿到會重畫
export function histDays(mk) { load(mk); const g = box().got[mk]; return (g && g.r && g.r.days) || null; }
// 集團股分割、配股、分拆那天（s.marks ＝ { 日子: 字 }）：圖上畫一條金色虛線、上面的說明寫哪天。那天以前的價伺服器已經照比例除過
export function markNote(s, days) {
  const hit = Object.keys(s.marks || {}).filter(d => days.includes(d)).sort();
  return hit.length ? `${hit.map(d => `${d === todayStr() ? "今天" : d.slice(5)} ${s.marks[d]}`).join("、")}（之前的價照比例換算過）。` : "";
}
// 切換：1日／7日／30日（樣式跟 K 線／走勢線那組同一套）
export function rangeBar(s, tabs) { // tabs：K 線／走勢線那組（有的話放同一排右邊）
  const cur = rangeOf(s), pick = v => () => { UI.stockRange = v; rerender(); };
  return h("div", { class: "bank-chart-head range" }, h("div", { class: "bank-ctfs range", role: "tablist", "aria-label": "走勢圖看多久" },
    RANGES.map(([v, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(cur === v), class: "bank-ctf" + (cur === v ? " on" : ""), onClick: pick(v) }, t))), tabs || null);
}
// 今天盤中的價（每分鐘一個）合成幾根：per 分鐘一根；回 [{ o, h, l, c, k }]
function todayBars(s, per) {
  const a = s.intraday || [], off = s.intradayFrom || 0, rows = new Map();
  a.forEach((p, i) => { const b = Math.floor((off + i) / per), r = rows.get(b); if (!r) rows.set(b, { o: p, h: p, l: p, c: p }); else { r.c = p; if (p > r.h) r.h = p; if (p < r.l) r.l = p; } });
  return [...rows.values()];
}
const okRow = a => Array.isArray(a) && a.length >= 4 && a.slice(-4).every(Number.isFinite);
const stepDay = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
// 集團股：伺服器開始記以前的天，只有每天的收盤（s.hist，最後一個是昨天）：開 ＝ 前一天收盤，只畫實心、沒有上下影線，不編最高最低。
// 7 日沒有小 K 的天：昨天用 s.prev（昨天盤中的價）合，更早就一天一根。
function grpRows(s, r, today) {
  const id = s.id, days = Object.assign({}, r.days), bars = Object.assign({}, r.bars), hist = s.hist || [];
  const got = Object.keys(days).filter(d => d < today && okRow((days[d] || {})[id])).sort();
  let d = got.length ? got[0] : today;
  for (let i = hist.length - 1 - got.length; i > 0; i--) { const o = hist[i - 1], c = hist[i]; d = stepDay(d, -1); days[d] = Object.assign({}, days[d], { [id]: [o, Math.max(o, c), Math.min(o, c), c] }); }
  Object.keys(days).filter(x => x < today).sort().slice(-7).forEach(x => {
    const row = days[x][id];
    if (((bars[x] || {})[id] || []).length || !okRow(row)) return;
    const prev = s.prev && s.prev.day === x ? s.prev.ser || [] : [], rows = [];
    prev.forEach((p, i) => { const b = Math.floor(i / PER.grp), q = rows[b]; if (!q) rows[b] = [b, p, p, p, p]; else { q[2] = Math.max(q[2], p); q[3] = Math.min(q[3], p); q[4] = p; } });
    bars[x] = Object.assign({}, bars[x], { [id]: rows.length ? rows : [[0, ...row]] });
  });
  return { days, bars };
}
// 每根：{ o, h, l, c, day }，day 是日期（今天寫 "今天"），7日還有 gap（跟前一根不同天）
export function histBars(s, r, range) {
  if (!r) return [];
  const id = s.id, today = todayStr(), out = [], tb = todayBars(s, PER[s.market] || 60), room = tb.length ? 1 : 0; // 今天有價就占壹根，前面少拿壹天
  const grp = s.market === "grp", open = grp && s.open > 0 ? s.open : null; // 集團股：開盤價 ＝ 昨天收盤（第一個價已經走過一步了）
  if (grp) r = grpRows(s, r, today);
  if (open && tb.length) Object.assign(tb[0], { o: open, h: Math.max(open, tb[0].h), l: Math.min(open, tb[0].l) });
  if (range === "30d") {
    Object.keys(r.days || {}).filter(d => d < today).sort().slice(-(30 - room)).forEach(d => { const v = (r.days[d] || {})[id]; if (okRow(v)) out.push({ o: v[0], h: v[1], l: v[2], c: v[3], day: d }); });
    const t = s.intraday || [];
    const o = open || t[0];
    if (t.length) out.push({ o, h: Math.max(o, ...t), l: Math.min(o, ...t), c: t[t.length - 1], day: "今天" });
  } else {
    Object.keys(r.bars || {}).filter(d => d < today).sort().slice(-(7 - room)).forEach(d => {
      const day = r.bars[d] || {}, rows = (day[id] || []).filter(a => Array.isArray(a) && a.length >= 5 && a.slice(1, 5).every(Number.isFinite));
      rows.forEach((a, i) => out.push({ o: a[1], h: a[2], l: a[3], c: a[4], day: d, gap: i === 0 && out.length > 0 }));
    });
    tb.forEach((b, i) => out.push(Object.assign(b, { day: "今天", gap: i === 0 && out.length > 0 })));
  }
  return out;
}
// 畫 K 線或走勢線：回 svg 內容
function barsRange(bars) { return { lo: Math.min(...bars.map(b => b.l)), hi: Math.max(...bars.map(b => b.h)), base: bars[0].o }; }
function barsSvg(bars, line, marks) {
  const { lo, hi } = barsRange(bars), span = Math.max(1e-9, hi - lo), y = v => H - PAD - (v - lo) / span * (H - 2 * PAD);
  const n = bars.length, slot = Math.min(MAX_SLOT, (W - 2 * PAD) / n), x0 = PAD, bw = Math.max(1.6, Math.min(slot * 0.62, 9)), base = bars[0].o, last = bars[n - 1].c;
  const xs = i => x0 + slot * (i + 0.5);
  const oy = y(base).toFixed(1), bl = `<line x1="${PAD}" x2="${W - PAD}" y1="${oy}" y2="${oy}" stroke="#A9B4C8" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
  let seps = "";
  const dayOf = b => (b.day === "今天" ? todayStr() : b.day);
  bars.forEach((b, i) => { if (marks && marks[dayOf(b)] && (!i || bars[i - 1].day !== b.day)) seps += `<line x1="${(x0 + slot * i).toFixed(1)}" x2="${(x0 + slot * i).toFixed(1)}" y1="0" y2="${H}" stroke="#D6B25E" stroke-width="1.6" stroke-dasharray="4 2" vector-effect="non-scaling-stroke"/>`; });
  bars.forEach((b, i) => { if (b.gap) seps += `<line x1="${(x0 + slot * i).toFixed(1)}" x2="${(x0 + slot * i).toFixed(1)}" y1="0" y2="${H}" stroke="#A9B4C8" stroke-width="1" opacity=".22" vector-effect="non-scaling-stroke"/>`; });
  if (line) {
    const col = last >= base ? UP : DOWN, pts = bars.map((b, i) => `${xs(i).toFixed(1)},${y(b.c).toFixed(1)}`).join(" "), lx = xs(n - 1).toFixed(1), fx = xs(0).toFixed(1);
    return bl + seps + `<polygon points="${fx},${H} ${pts} ${lx},${H}" fill="${col}" opacity=".18"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${lx}" cy="${y(last).toFixed(1)}" r="3" fill="${col}"/>`;
  }
  let svg = bl + seps;
  bars.forEach((b, i) => {
    const x = xs(i), up = b.c >= b.o, col = up ? UP : DOWN, top = y(Math.max(b.o, b.c)), bot = y(Math.min(b.o, b.c));
    svg += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(b.h).toFixed(1)}" y2="${y(b.l).toFixed(1)}" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/><rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.2, bot - top).toFixed(1)}" fill="${col}"/>`;
  });
  return svg;
}
const md = d => (d === "今天" ? "今天" : d.slice(5));
const nextDay = () => { const t = new Date(todayStr() + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(5, 10); };
// 7日、30日的整塊圖（含上面的 K 線／走勢線切換）：chartTabs 由 ui_bank 傳進來，免得這支檔 import 它
export function histChart(s, ss, tabs) {
  const range = rangeOf(s), mk = s.market, C = box(), got = C.got[mk];
  load(mk);
  const bars = histBars(s, got && got.r, range), line = UI.stockChart === "line", per = PER[mk];
  const what = range === "7d" ? `近 7 天，每根${mk === "grp" ? " 4 小時" : ` ${per} 分`}。` : "近 30 天，每天壹根。";
  let note = null;
  if (!got || !got.r) note = C.loading[mk] || !got ? "讀取中…" : "這幾天的走勢讀不到，過幾分鐘再試。";
  else if (bars.length < 2) note = `從 ${nextDay()} 開始累積。`;
  const days = new Set(bars.map(b => b.day)).size, enough = range === "7d" ? 7 : 30;
  const label = note && !bars.length ? what : `${what.replace(/。$/, "")}${days < enough ? `（目前只有 ${days} 天）` : ""}。${markNote(s, bars.map(b => (b.day === "今天" ? todayStr() : b.day)))}`;
  const yax = bars.length > 1 ? yAxis(s, Object.assign({ H, pad: PAD }, barsRange(bars))) : null, geo = yax ? plotHtml(W, H, barsSvg(bars, line, s.marks), yax) : "";
  const axis = bars.length > 1 ? h("div", { class: "bank-axis" }, h("span", null, md(bars[0].day)), h("span", null, md(bars[Math.floor((bars.length - 1) / 2)].day)), h("span", null, md(bars[bars.length - 1].day))) : null;
  return h("div", { class: "bank-chartbox", style: yax ? { "--ylab-w": yax.w + "rem" } : null },
    h("div", { class: "bank-chart-head" }, h("p", { class: "bank-sess open" }, label)),
    rangeBar(s, bars.length > 1 ? tabs() : null),
    h("div", { class: "bank-chart", role: "img", "aria-label": `走勢，${label}`, html: geo }, geo ? null : h("p", { class: "bank-nochart" }, note || "")),
    axis);
}
