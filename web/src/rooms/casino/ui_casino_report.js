// ================================================================
//  Yuga Bot 日報的畫面（11-13，數值平衡；規則和文字 shared/casino/report.js，數字是伺服器算的 act report）
//  放在賭場的「拚經濟」頁籤最下面。這個檔只畫伺服器給的、結算過的數字，什麼都不算。
//  沒登入、連不上就寫「要連上伺服器才看得到」。介面上的字用「壹」。
// ================================================================
import { NET } from "../../core/net_firebase.js";
import { UI, h } from "../../core/ui_dom.js";
import { CAS_REPORT_ROWS, casShort } from "../../../../shared/casino/report_cards.js";

export const CAS_RPT = { view: null, at: 0, busy: false, failed: false };
// 向伺服器要日報。10 分鐘內拿過就直接用（日報壹天才換壹份）。回傳 view 或 null（不丟錯）
export async function loadReport() {
  if (!UI.net || !NET.loggedIn) return null;
  if (CAS_RPT.view && performance.now() - CAS_RPT.at < 600000) return CAS_RPT.view;
  if (CAS_RPT.busy) return null;
  CAS_RPT.busy = true;
  try {
    const r = await NET.call("casino", { act: "report" });
    if (r && r.ok && r.report) { CAS_RPT.view = r.report; CAS_RPT.at = performance.now(); CAS_RPT.failed = false; }
    else CAS_RPT.failed = true;
  } catch (e) { CAS_RPT.failed = true; }
  CAS_RPT.busy = false;
  return CAS_RPT.view;
}
// ---------- 版面（12-24 翊文：「有點擠在一起分不太清楚寫什麼」）：壹張報紙＝四個大數字、館內近況、壹張張點得開的小卡 ----------
const OPEN = new Set(); // 點開的小卡；賭場重畫時照舊開著
const N0 = n => Math.abs(n).toLocaleString("en-US");
const tone = n => (n > 0 ? " m-up-ink" : n < 0 ? " m-down-ink" : "");
// 這段時間變多少：▲ 1.2 萬
const delta = d => (d == null ? null : d === 0 ? h("small", { class: "rpt-d" }, "沒有變") : h("small", { class: "rpt-d" + tone(d), title: `這段時間 ${d > 0 ? "＋" : "－"}${N0(d)}` }, (d > 0 ? "▲ " : "▼ ") + casShort(Math.abs(d))));
const fold = (id, cls, head, ...body) => h("details", { class: cls, open: OPEN.has(id) ? true : null, onToggle: e => { if (e.target.open) OPEN.add(id); else OPEN.delete(id); } }, head, ...body);
// 名字後面括號裡的補充寫小壹點
const nameEl = t => { const m = /^(.+?)（(.+)）$/.exec(t); return h("span", { class: "rpt-nm" }, m ? [m[1], h("small", null, m[2])] : t); };
const rowEl = (r, plain) => h("li", null, nameEl(r.name), h("b", { class: "rpt-n" + (plain ? "" : tone(r.n)) }, (plain ? (r.n < 0 ? "－" : "") : r.n > 0 ? "＋" : r.n < 0 ? "－" : "") + N0(r.n), r.u ? h("small", null, r.u) : null));
function groupEl(id, g) {
  const all = g.rows.length <= CAS_REPORT_ROWS + 1 ? g.rows : g.rows.slice(0, CAS_REPORT_ROWS), rest = g.rows.slice(all.length), list = rows => h("ul", { class: "rpt-rows" }, rows.map(r => rowEl(r, g.plain)));
  return h("div", { class: "rpt-g" }, h("h5", null, g.t), list(all), rest.length ? fold(id + "+" + g.t, "rpt-rest", h("summary", null, `還有 ${rest.length} 筆`), list(rest)) : null);
}
function cardEl(c) {
  const big = c.n == null ? c.big : (c.sign && c.n > 0 ? "＋" : "") + casShort(c.n);
  return fold(c.id, "rpt-card", h("summary", null, h("span", { class: "rpt-t" }, c.t), big ? h("b", { class: "rpt-big", title: c.n == null ? null : N0(c.n) + " 籌碼" }, big) : null, c.note ? h("small", { class: "rpt-d" }, c.note) : delta(c.d)),
    h("div", { class: "rpt-in" }, c.lead ? h("p", { class: "rpt-lead" }, c.lead) : null, c.groups.map(g => groupEl(c.id, g)), c.lines.map(l => h("p", null, l)), c.fine.map(l => h("p", { class: "rpt-fine" }, l)),
      !c.lead && !c.lines.length && !c.groups.length && !c.fine.length ? h("p", null, "這段時間沒有別的事。") : null));
}
// 日報整塊（自己帶框，不用再包 sec）
export function reportEl() {
  const v = CAS_RPT.view, head = (...x) => h("header", { class: "rpt-head" }, h("h3", null, "Yuga Bot 日報"), ...x);
  if (!v) return h("section", { class: "rpt" }, head(), h("p", { class: "rpt-wait" }, CAS_RPT.busy ? "Yuga Bot 在算帳……" : "日報要連上伺服器才看得到。"));
  const w = v.view || { top: [], news: [], cards: v.secs.map((s, i) => ({ id: "s" + i, t: s.t, groups: [], lines: s.lines, fine: [] })) }; // 伺服器還是舊版的那幾分鐘：照舊的段落放進小卡
  const half = Math.ceil(w.cards.length / 2);
  return h("section", { class: "rpt" },
    head(h("small", null, v.stamp)),
    !w.top.length ? null : h("div", { class: "rpt-top" }, w.top.map(t => h("div", { class: "rpt-cell" }, h("span", null, t.t), h("b", { title: t.v == null ? null : N0(t.v) + " 籌碼" }, t.big || casShort(t.v)), t.note ? h("small", { class: "rpt-d" }, t.note) : delta(t.d)))),
    w.news.length ? h("div", { class: "rpt-news" }, h("h4", null, "館內近況"), h("ul", null, w.news.map(l => h("li", null, l)))) : null,
    h("div", { class: "rpt-cols" }, h("div", null, w.cards.slice(0, half).map(cardEl)), h("div", null, w.cards.slice(half).map(cardEl))),
    h("p", { class: "rpt-foot" }, v.intro, h("br"), v.gag || null));
}
