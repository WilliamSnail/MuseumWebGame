// 銀行「投資首頁」的手機版（翊文 12-22：「重新規劃讓手機好一次看得懂全部事項」）：375×740 壹屏放完，不是把電腦的六張卡排成直的。
// 由上到下四塊：總淨值和走勢 → 最要緊的壹則通知（點開看全部）→ 錢放在哪 → 市場。每壹格都能點，點了去那壹頁看細的。
// 數字的算法全用 bank_home.js 的，這裡只管怎麼排。
import { UI, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { addDays } from "../../../../shared/core/logic.js";
import { daysBetween } from "../../../../shared/core/logic_base.js";
import { IDX_ID, KINDS, RANGES, arrow, dayChange, fmt, histOf, md, notices, parts, pctTxt, plot, priorTag, seg, sgn, short, tone } from "./bank_home.js";

const pct1 = p => `${Math.abs((p || 0) * 100).toFixed(1)}%`;
const chg = (n, txt) => h("span", { class: "bank-hp-chg " + tone(n) }, `${arrow(n)} ${txt}`);

// 總淨值：數字最大，右上切換看幾天，走勢圖鋪滿卡片的寬
function hero(v) {
  const hist = histOf(v), day = dayChange(v, hist), r = UI.homeRange || "30", last = hist.length ? hist[hist.length - 1].d : null;
  const cut = last ? addDays(last, 1 - (r === "all" ? 9999 : Number(r))) : null, list = last ? hist.filter(x => x.d >= cut) : [];
  const pts = list.map(x => ({ x: daysBetween(list[0].d, x.d), y: x.n })); if (pts.length) pts[pts.length - 1].y = v.net;
  const p = plot(pts, { gap: true }), a = list[0], d = a ? v.net - a.n : 0;
  const cell = (k, body) => h("p", null, h("small", null, k), body);
  return h("section", { class: "bank-hp-card hero" },
    h("header", null, h("h3", null, "帳戶總淨值"), seg(RANGES, r, k => { UI.homeRange = k; rerender(); }, "看幾天")),
    h("b", { class: "bank-hp-net" }, v.net < 0 ? "−" + fmt(-v.net) : fmt(v.net)),
    h("div", { class: "bank-hp-delta" },
      cell(day && day.since ? `比 ${day.since}` : "今日", day ? chg(day.d, `${sgn(day.d)}${day.base > 0 ? ` (${pct1(day.d / day.base)})` : ""}`) : h("span", { class: "bank-hp-chg" }, hist.length ? "明天就看得到" : "還沒有紀錄")),
      p ? cell(r === "all" ? "全部" : `${r} 天`, chg(d, a.n > 0 && v.net > 0 ? pct1(d / a.n) : short(d))) : null),
    p ? h("div", { class: "bank-hp-chart" }, h("div", { class: "bank-hp-plot", html: p.svg, role: "img", "aria-label": `淨值走勢，${md(a.d)} 到 ${md(last)}` }))
      : h("p", { class: "bank-hp-nochart" }, list.length ? `從 ${md(a.d)} 開始記，明天起就有線。` : "進館的每壹天都會記下淨值，兩天就有走勢。"));
}

// 通知：平常只露最要緊的一則（出事的排最前面，其他照 notices 的順序）。點一下，全部的蓋在下面的卡片上，不推版面；點旁邊也會收起
function alerts(v) {
  const all = notices(v), list = all.filter(x => x.bad).concat(all.filter(x => !x.bad)), more = list.length - 1, open = !!UI.homeNote && more > 0, show = open ? list : list.slice(0, 1);
  const flip = () => { UI.homeNote = !open && more > 0; rerender(); };
  return [open ? h("div", { class: "bank-hp-scrim", "aria-hidden": "true", onClick: flip }) : null, h("div", { class: "bank-hp-notebox" }, h("button", { type: "button", class: "bank-hp-card bank-hp-note" + (open ? " open" : ""), "aria-expanded": String(open), onClick: flip },
    h("span", { class: "bank-hp-nl" }, show.map(x => h("span", { class: "bank-hp-n" + (x.bad ? " bad" : "") }, h("em", { class: "bank-hm-tag " + x.t }, x.bad && x.t === "safe" ? "危險" : priorTag[x.t]), h("span", null, x.s)))),
    more > 0 ? h("span", { class: "bank-hp-more" }, open ? "收起 ▴" : `還有 ${more} 則 ▾`) : null))];
}

// 錢放在哪：壹條比例＋四格，格子點了去那壹頁
const TO = { stock: o => o.goStock(), fund: o => o.go("copy"), fx: o => o.go("fx"), cash: o => o.go("save") }, NAME = { stock: "股票", fund: "基金", fx: "外幣", cash: "現金" };
function assets(v, o) {
  const P = parts(v, o.acctRows(v)), val = { stock: P.stock, fund: P.fund, fx: P.fx, cash: P.cashAll + P.locked }, total = KINDS.reduce((n, k) => n + Math.max(0, val[k[0]]), 0);
  const share = k => (total ? Math.max(0, val[k]) / total * 100 : 0);
  return h("section", { class: "bank-hp-card" },
    h("header", null, h("h3", null, "錢放在哪"), P.owe ? h("button", { type: "button", class: "bank-hm-link bank-hp-owe", onClick: () => o.go("loan") }, `借款 −${short(P.owe)}・去還 →`)
      : h("small", null, `可動現金 ${short(v.cash || 0)}`, P.locked ? `・掛單鎖住 ${short(P.locked)}` : "")),
    h("div", { class: "bank-hp-bar", "aria-hidden": "true" }, KINDS.filter(([k]) => share(k) > 0).map(([k, , c]) => h("i", { style: `flex-grow:${share(k).toFixed(2)};background:${c}` }))),
    h("div", { class: "bank-hp-grid four" }, KINDS.map(([k, , c, mk]) => h("button", { type: "button", class: "bank-hp-tile", "aria-label": `${NAME[k]} ${short(val[k])}，去看`, onClick: () => TO[k](o) },
      h("small", null, h("i", { style: `color:${c}`, "aria-hidden": "true" }, mk), NAME[k], h("em", null, total ? `${Math.round(share(k))}%` : "—")), h("b", null, short(val[k]))))));
}

// 市場：上排三個指數，下排今天漲最多、跌最多、我的持股裡動最大的。格子窄，股票名不放 emoji（最長 6 個字，剛好放得下）；休市寫在標題旁邊
const MKT = { tw: "台股", us: "美股" };
function market(v, o) {
  const e = v.econ, all = (v.stocks && v.stocks.list) || [], ids = Object.values(IDX_ID), list = all.filter(s => !ids.includes(s.id) && Math.abs(s.chg || 0) >= 0.0005);
  const tile = (k, main, n, on, off) => h("button", { type: "button", class: "bank-hp-tile", onClick: on }, h("small", null, k, n == null ? h("em", null, "—") : chg(n, pct1(n))), h("b", null, main, off ? h("i", null, "休市") : null));
  const idx = (k, name) => { const s = all.find(x => x.id === IDX_ID[k]); return s ? tile(name, fmt(Math.round(s.price)), s.chg || 0, () => o.openStock(all.indexOf(s)), s.halted) : null; };
  const st = (k, s, none) => (s ? tile(k, s.name, s.chg, () => o.openStock(all.indexOf(s))) : h("div", { class: "bank-hp-tile none" }, h("small", null, k), h("span", null, none)));
  const own = all.some(s => s.mine > 0), shut = Object.keys(MKT).filter(m => { const l = all.filter(s => s.market === m && !ids.includes(s.id)); return l.length && l.every(s => s.halted); }).map(m => MKT[m]);
  const best = (l, f) => l.reduce((m, s) => (!m || f(s) > f(m) ? s : m), null);
  return h("section", { class: "bank-hp-card" },
    h("header", null, h("h3", null, "市場", shut.length ? h("small", null, shut.join("、") + "休市中") : null), h("button", { type: "button", class: "bank-hm-link", onClick: () => o.goStock(true) }, "全部行情 →")),
    h("div", { class: "bank-hp-grid" }, tile("GDP", e ? short(e.gdp) : "還沒結算", e ? e.growth : null, () => o.go("flow")), idx("big", "全城"), idx("night", "夜光")),
    h("div", { class: "bank-hp-grid" }, st("漲最多", best(list.filter(s => s.chg > 0), s => s.chg), "沒有上漲的"), st("跌最多", best(list.filter(s => s.chg < 0), s => -s.chg), "沒有下跌的"),
      own ? st("持股", best(list.filter(s => s.mine > 0), s => Math.abs(s.chg)), "今天沒動") : h("button", { type: "button", class: "bank-hp-tile none", onClick: () => o.goStock(true) }, h("small", null, "還沒有持股"), h("span", null, "去看看 →"))));
}

export const homePhone = (v, o) => h("div", { class: "bank-hp" }, hero(v), alerts(v), assets(v, o), market(v, o));
