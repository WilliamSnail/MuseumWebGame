// 銀行「投資首頁」（翊文 12-20 照參考稿）：進銀行先看到的壹頁，六張卡：帳戶結餘、帳戶總值圖、重要通知、投資組合、市場指數、市場動向。
// 這裡是電腦版（3×2 一屏看完）；手機版在 bank_home_phone.js，用這裡 export 的算法。資料全是 bankHallView 的 v；v.netHist、v.econ.hist 沒有時照常畫（寫「從哪天開始記」）。
// 不 import ui_bank.js（不准繞圈）：acctRows、upDown、fp 由 ui_bank.js 用參數傳進來。
import { UI, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { addDays, todayStr } from "../../../../shared/core/logic.js";
import { DAY_START_HOUR, TZ_HOURS, daysBetween, nowMs } from "../../../../shared/core/logic_base.js";
import { stNm } from "./bank_emo.js";
import { priceText } from "./bank_usd.js";

export const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
export const sgn = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(Math.round(n)));
export const short = n => { const a = Math.abs(n), s = n < 0 ? "−" : ""; return a >= 1e8 ? `${s}${(a / 1e8).toFixed(2)} 億` : a >= 1e4 ? `${s}${a < 1e5 ? Number((a / 1e4).toFixed(1)) : fmt(Math.round(a / 1e4))} 萬` : `${s}${fmt(Math.round(a))}`; };
export const md = d => String(d).slice(5);
export const tone = n => (n > 0 ? "up" : n < 0 ? "down" : "");
export const arrow = n => (n > 0 ? "▲" : n < 0 ? "▼" : "－");
export const pctTxt = p => `${p >= 0 ? "+" : "−"}${Math.abs(p * 100).toFixed(2)}%`;
const withPct = (d, base) => (base > 0 ? `${sgn(d)} (${pctTxt(d / base)})` : sgn(d)); // 起點是 0 或負的，百分比沒有意義，只寫數字

// ---------- 小圖：面積折線（形狀用 preserveAspectRatio="none" 拉伸，字用 HTML 疊上去，不會變形） ----------
// pts：[{ x, y }]（x 是第幾天或第幾格）；o.gap：兩點之間隔了沒進館的日子就畫虛線
export function plot(pts, o = {}) {
  if (pts.length < 2) return null;
  const W = 300, H = 100, xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs);
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const X = x => 4 + (x1 === x0 ? 0 : (x - x0) / (x1 - x0)) * (W - 8), Y = y => 4 + (1 - (y - lo) / (hi - lo)) * (H - 8);
  const solid = [], dash = []; let cur = [];
  pts.forEach((p, i) => { if (i && o.gap && p.x - pts[i - 1].x > 1) { dash.push(`M${X(pts[i - 1].x).toFixed(1)} ${Y(pts[i - 1].y).toFixed(1)}L${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`); solid.push(cur); cur = []; } cur.push(p); });
  solid.push(cur);
  const line = seg => seg.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("");
  const last = pts[pts.length - 1], area = `${line(pts)}L${X(last.x).toFixed(1)} ${H}L${X(pts[0].x).toFixed(1)} ${H}Z`;
  const c = o.color || "#E8C778";
  return { lo, hi, svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${area}" fill="${c}" opacity=".16"/>${[.25, .5, .75].map(t => `<path d="M0 ${(H * t).toFixed(0)}H${W}" stroke="#A9B4C8" stroke-opacity=".22" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`).join("")}${solid.filter(s => s.length > 1).map(s => `<path d="${line(s)}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join("")}${dash.map(d => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="4 4" stroke-opacity=".7" vector-effect="non-scaling-stroke"/>`).join("")}</svg>` };
}
function chartBox(pts, o, xl) {
  const p = plot(pts, o);
  if (!p) return h("div", { class: "bank-hm-plotbox empty" }, h("p", null, o.empty || "資料還不夠，畫不出線。"));
  const ticks = [p.hi, (p.hi + p.lo) / 2, p.lo].map(short);
  return h("div", { class: "bank-hm-plotbox" }, h("div", { class: "bank-hm-plot", html: p.svg, role: "img", "aria-label": o.label || "走勢圖" }),
    h("div", { class: "bank-hm-yl", "aria-hidden": "true" }, ticks.map(t => h("span", null, t))),
    h("div", { class: "bank-hm-xl", "aria-hidden": "true" }, xl.map(t => h("span", null, t))));
}
export const seg = (items, cur, onPick, label) => h("div", { class: "bank-hm-seg", role: "tablist", "aria-label": label }, items.map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === cur), class: k === cur ? "on" : "", onClick: () => onPick(k) }, t)));
const card = (title, aside, cls, ...kids) => h("section", { class: "bank-hm-card " + (cls || "") }, h("header", null, h("h3", null, title), aside || null), ...kids);
const link = (t, on) => h("button", { type: "button", class: "bank-hm-link", onClick: on }, t, " →");

// ---------- 資料整理 ----------
export function parts(v, rows) {
  const g = k => { const r = rows.find(x => x[0] === k); return r ? r[1] || 0 : 0; };
  const terms = (v.save && v.save.terms || []).reduce((n, t) => n + t.amt, 0);
  const bonds = v.bonds ? v.bonds.held.reduce((n, x) => n + x.amt, 0) + (v.bonds.iou || 0) : 0;
  const stock = g("持股市值") + g("集團股"), fund = g("基金"), fx = g("外幣（約）") + g("槓桿保證金（約）");
  const cashAll = (v.cash || 0) + (v.save ? v.save.save : 0) + terms + bonds, locked = v.lockedChips || 0;
  const owe = (v.loan ? v.loan.list.reduce((n, x) => n + x.owe, 0) : 0) + (v.stocks && v.stocks.margin ? v.stocks.margin.owe : 0);
  const gap = Math.round((v.net || 0) - (cashAll + locked + stock + fund + fx - owe)); // 館內股票的差額：淨值用當天開盤價算，持股市值用盤中價；併進股票，加起來才等於淨值（翊文 12-20：「併進投資部位」）
  return { stock: stock + gap, fund, fx, cashAll, locked, owe, deposit: cashAll - (v.cash || 0) };
}
export const histOf = v => (Array.isArray(v.netHist) ? v.netHist.filter(x => x && x.d && x.n != null) : []);
export function dayChange(v, hist) {
  const last = hist[hist.length - 1], prev = hist[hist.length - 2];
  if (!last || !prev) return null;
  const d = v.net - prev.n; return { d, base: prev.n, since: prev.d === addDays(last.d, -1) ? null : md(prev.d) };
}

// ---------- 六張卡 ----------
function balance(v, rows, o) {
  const P = parts(v, rows), hist = histOf(v), ch = dayChange(v, hist), c = v.stocks && v.stocks.credit;
  const net = h("div", { class: "bank-hm-net" },
    h("span", { class: "bank-hm-lab" }, "帳戶總淨值"), h("b", { class: "bank-hm-big" }, v.net < 0 ? "−" + fmt(-v.net) : fmt(v.net)),
    ch ? h("p", { class: "bank-hm-day " + tone(ch.d) }, h("small", null, ch.since ? `比 ${ch.since}` : "今日變動"), h("span", null, `${arrow(ch.d)} ${withPct(ch.d, ch.base)}`))
      : h("p", { class: "bank-hm-day" }, h("small", null, "今日變動"), h("span", null, hist.length ? "明天就看得到" : "還沒有昨天的紀錄")));
  const tiles = [["可動現金", v.cash], ["存款・館債", P.deposit], ["掛單鎖住", P.locked]];
  const rest = [["投資部位", P.stock + P.fund + P.fx], P.owe ? ["借款", -P.owe] : null].filter(Boolean);
  return card("帳戶結餘", h("span", { class: "bank-hm-pill" }, c ? `我的錢包・信用 ${c.level} 級` : "我的錢包"), "bal", net,
    h("ul", { class: "bank-hm-rows" }, tiles.concat(rest).map(([k, n]) => h("li", null, h("span", null, k), h("b", { class: n < 0 ? "down" : "" }, n < 0 ? "−" + fmt(-n) : fmt(n || 0))))),
    h("footer", null, h("span", null, v.loan ? `借款 ${P.owe ? short(P.owe) : "0"}・額度 ${short(v.loan.limit || 0)}` : ""), link("完整財報", () => o.go("report"))));
}
export const RANGES = [["7", "7天"], ["30", "30天"], ["all", "全部"]];
function worth(v, hist) {
  const r = UI.homeRange || "30", n = r === "all" ? 9999 : Number(r), last = hist.length ? hist[hist.length - 1].d : null;
  const cut = last ? addDays(last, -(n - 1)) : null, list = last ? hist.filter(x => x.d >= cut) : [];
  let body, sub;
  if (list.length < 2) {
    body = h("div", { class: "bank-hm-plotbox empty" }, h("p", null, list.length ? `從 ${md(list[0].d)} 開始記，明天起就有線。` : "還沒有紀錄，進館的每壹天都會記下淨值。"));
    sub = h("span", { class: "bank-hm-chg" }, "—");
  } else {
    const a = list[0], b = list[list.length - 1], d = v.net - a.n;
    const pts = list.map(x => ({ x: daysBetween(a.d, x.d), y: x.n })); pts[pts.length - 1].y = v.net;
    body = chartBox(pts, { gap: true, label: `淨值走勢，${md(a.d)} 到 ${md(b.d)}` }, [md(a.d), md(list[Math.floor(list.length / 2)].d), md(b.d)]);
    sub = h("span", { class: "bank-hm-chg " + tone(d) }, withPct(d, a.n));
  }
  const head = h("div", { class: "bank-hm-chead" }, h("span", null, list.length > 1 ? `${md(list[0].d)} – ${md(list[list.length - 1].d)}` : "淨值走勢"), seg(RANGES, r, k => { UI.homeRange = k; rerender(); }, "看幾天")); // 日期範圍在左、切換在右，同壹排
  return card("帳戶總值圖", null, "chart", h("div", { class: "bank-hm-worth" }, head, h("p", { class: "bank-hm-range" }, h("small", null, "這段期間"), sub), body));
}

export const priorTag = { due: "到期", safe: "安全", settle: "結算", pay: "分紅", order: "委託" };
export const tagText = x => (x.bad && x.t === "safe" ? "危險" : priorTag[x.t]);
export function notices(v) {
  const out = [], today = todayStr();
  const dueTxt = d => (d < 0 ? "已經逾期" : d === 0 ? "今天到期" : d === 1 ? "明天到期" : ` ${d} 天後到期`);
  // 同一天到期的合成一則（翊文 12-20：「合在一起的一起通知比較有意義」）：寫幾筆、共多少；早到期的在前
  const byDay = (name, rows, tail, bad) => { const g = {}; rows.forEach(([d, n]) => { const x = g[Math.max(-1, d)] = g[Math.max(-1, d)] || { d, c: 0, n: 0 }; x.c++; x.n += n; }); Object.values(g).sort((p, q) => p.d - q.d).forEach(x => out.push({ t: "due", bad: bad && x.d <= 0, s: `${name}${dueTxt(x.d)}：${x.c > 1 ? `${x.c} 筆，共 ` : ""}${fmt(x.n)}${tail}` })); };
  const bondDays = iso0 => { const y = Number(today.slice(0, 4)); let iso = `${y}-${iso0}`; if (daysBetween(today, iso) < -180) iso = `${y + 1}-${iso0}`; return daysBetween(today, iso); };
  byDay("借款", (v.loan ? v.loan.list : []).filter(x => x.dueIso).map(x => [daysBetween(today, x.dueIso), x.owe]).filter(x => x[0] <= 3), "", true);
  byDay("館債", (v.bonds ? v.bonds.held : []).filter(x => x.due).map(x => [bondDays(x.due), x.amt]).filter(x => x[0] >= 0 && x[0] <= 3), " 加利息", false);
  const M = v.fxm;
  if (M && M.on && (M.positions || []).length) { const warn = M.danger === "warn"; out.push({ t: "safe", bad: warn, s: `外匯保證金維持率 ${M.ratio == null ? "—" : Math.round(M.ratio * 100) + "%"}${warn ? "，快被強平了" : ""}（可動 ${short(M.free || 0)}）` }); }
  const t = new Date(nowMs() + TZ_HOURS * 3600000), m = t.getUTCHours() * 60 + t.getUTCMinutes(); let left = DAY_START_HOUR * 60 - m; if (left <= 0) left += 1440;
  out.push({ t: "settle", s: `每日 ${String(DAY_START_HOUR).padStart(2, "0")}:00 結算，還有 ${Math.ceil(left / 60)} 小時換日` });
  const tk = ((v.cashflow && v.cashflow.list) || []).filter(x => x.k === "tickets" && x.i > 0).sort((a, b) => b.t - a.t)[0];
  if (tk) out.push({ t: "pay", s: `參觀者門票 ${sgn(tk.i)} 已入帳` });
  const n = [v.stocks && v.stocks.orders, v.fx && v.fx.orders, v.fxm && v.fxm.orders, v.fxa && v.fxa.orders, v.gs && v.gs.orders].reduce((a, x) => a + (Array.isArray(x) ? x.length : 0), 0);
  if (n) out.push({ t: "order", s: `${n} 筆掛單排隊等待成交` });
  return out.filter(x => x.bad).concat(out.filter(x => !x.bad)); // 有危險的排最前面
}
function notice(v, o) {
  const list = notices(v), e = v.econ, mood = e ? (e.idx > 0.3 ? "好" : e.idx < -0.3 ? "差" : "普通") : null;
  return card("重要通知", h("small", null, `${list.length} 則帳務提醒`), "note",
    h("ul", { class: "bank-hm-notes" }, list.slice(0, 7).map(x => h("li", { class: x.bad ? "bad" : "" }, h("em", { class: "bank-hm-tag " + x.t }, tagText(x)), h("span", null, x.s)))),
    h("footer", null, h("span", null, mood ? `昨日館內景氣：${mood}` : "館內景氣：今天的還沒出來"), link("查看金流", () => o.go("cash"))));
}

export const KINDS = [["stock", "股票・集團股", "#E8C778", "●"], ["fund", "基金", "#7F9FD1", "■"], ["fx", "外幣・保證金", "#B28DDB", "◆"], ["cash", "現金・存款・館債", "#C9D1DE", "▲"]];
function portfolio(v, rows, o) {
  const P = parts(v, rows), val = { stock: P.stock, fund: P.fund, fx: P.fx, cash: P.cashAll + P.locked }, total = KINDS.reduce((n, k) => n + Math.max(0, val[k[0]]), 0);
  let acc = 0;
  const arcs = total ? KINDS.map(([k, , c]) => { const p = Math.max(0, val[k]) / total * 100, gap = p > 0 && p < 100 ? 0.6 : 0, s = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${c}" stroke-width="6" stroke-dasharray="${Math.max(0, p - gap).toFixed(2)} ${(100 - p + gap).toFixed(2)}" stroke-dashoffset="${(25 - acc).toFixed(2)}"/>`; acc += p; return s; }).join("") : `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="#A9B4C8" stroke-opacity=".3" stroke-width="6"/>`;
  const donut = h("div", { class: "bank-hm-donut", role: "img", "aria-label": total ? "投資組合圓環，" + KINDS.map(k => `${k[1]} ${(Math.max(0, val[k[0]]) / total * 100).toFixed(1)}%`).join("、") : "還沒有資產" },
    h("div", { html: `<svg viewBox="0 0 42 42" aria-hidden="true">${arcs}</svg>` }), h("p", null, h("small", null, "總資產"), h("b", null, short(total))));
  const leg = h("ul", { class: "bank-hm-leg" }, KINDS.map(([k, name, c, mk]) => h("li", null, h("i", { style: `color:${c}`, "aria-hidden": "true" }, mk), h("span", null, name), h("em", null, short(Math.max(0, val[k]))), h("b", null, total ? `${(Math.max(0, val[k]) / total * 100).toFixed(1)}%` : "—"))));
  return card("投資組合", h("small", null, "資產配置比例"), "port", h("div", { class: "bank-hm-pbody" }, donut, leg),
    h("footer", null, h("span", null, P.owe ? `借款 −${short(P.owe)}（不算進圓環）` : "沒有借款"), link("調整持倉", () => o.goStock())));
}

const IDX = [["gdp", "館內GDP"], ["big", "全城"], ["night", "夜光"]];
export const IDX_ID = { big: "bigindex", night: "nightindex" };
function market(v, o) {
  const e = v.econ, list = (v.stocks && v.stocks.list) || [], find = k => list.find(s => s.id === IDX_ID[k]);
  const items = IDX.filter(([k]) => (k === "gdp" ? true : !!find(k)));
  let cur = UI.homeIdx || "gdp"; if (!items.some(x => x[0] === cur)) cur = "gdp";
  const pills = seg(items, cur, k => { UI.homeIdx = k; rerender(); }, "看哪個指數");
  let body, foot;
  if (cur === "gdp") {
    const hist = e && Array.isArray(e.hist) ? e.hist.filter(x => x && x.d && x.gdp != null) : [];
    if (!e) { body = h("div", { class: "bank-hm-idx empty" }, h("p", null, "館內的帳每天 05:00 結算昨天，今天的還沒出來。")); }
    else {
      const a = hist[0], pts = hist.map(x => ({ x: daysBetween(a.d, x.d), y: x.gdp })), pl = hist.length > 1 ? chartBox(pts, { gap: true, color: "#FF8A78", label: "館內GDP走勢" }, [md(a.d), md(hist[Math.floor(hist.length / 2)].d), md(hist[hist.length - 1].d)]) : h("div", { class: "bank-hm-plotbox empty" }, h("p", null, hist.length ? `從 ${md(hist[0].d)} 開始記。` : "走勢還沒開始記。"));
      body = h("div", { class: "bank-hm-idx" }, h("div", { class: "bank-hm-iv" }, h("b", null, fmt(e.gdp)), h("span", { class: tone(e.growth) }, `${arrow(e.growth)} ${pctTxt(e.growth)}`)), pl);
    }
    const pp = v.today && v.today.people;
    foot = h("footer", null, h("span", null, pp ? `有名字旅客 ${fmt(pp.npc)} 位・散客 ${fmt(pp.crowd)} 位` : "每天 05:00 結算"), link("看館內經濟", () => o.go("flow")));
  } else {
    const s = find(cur), ser = (s.intraday && s.intraday.length > 1 ? s.intraday : s.hist) || [], pts = ser.map((y, i) => ({ x: i, y }));
    body = h("div", { class: "bank-hm-idx" }, h("div", { class: "bank-hm-iv" }, h("b", null, o.fp(s.price)), h("span", { class: tone(s.chg) }, `${arrow(s.chg)} ${pctTxt(s.chg || 0)}`)),
      chartBox(pts, { color: s.chg < 0 ? "#7FD39B" : "#FF8A78", empty: "今天還沒有走勢。", label: `${s.name}走勢` }, [s.intraday && s.intraday.length > 1 ? "今天開盤" : "前幾天", "", s.halted ? "休市中" : "最新"]));
    foot = h("footer", null, h("span", null, s.halted ? "現在休市，價停在最後壹個價" : "盤中價每分鐘更新"), link("到股票行情", () => o.goStock(true)));
  }
  return card("市場指數", pills, "mkt", body, foot);
}

const MV = [["up", "漲幅榜"], ["down", "跌幅榜"], ["mine", "我的持股"]], WHERE = { tw: "台股", us: "美股", in: "館內" };
function movers(v, o) {
  const list = (v.stocks && v.stocks.list) || [], cur = UI.homeMv || "up", idx = s => list.indexOf(s);
  const live = list.filter(s => Math.abs(s.chg || 0) >= 0.0005); // 休市的也列（週末、收盤後不然整榜是空的），右邊寫「休市」；不到 0.05% 的畫出來是 0.0%，不列
  const pick = cur === "up" ? live.filter(s => s.chg > 0).sort((a, b) => b.chg - a.chg) : cur === "down" ? live.filter(s => s.chg < 0).sort((a, b) => a.chg - b.chg) : list.filter(s => s.mine > 0).sort((a, b) => (b.price * b.mine) - (a.price * a.mine));
  const rows = pick.slice(0, 4).map(s => h("li", null, h("button", { type: "button", onClick: () => o.openStock(idx(s)), "aria-label": `${stNm(s)}，去交易` },
    h("b", null, stNm(s)), h("span", { class: "bank-hm-px" }, priceText(s, o.fp)), o.upDown(s.chg || 0, true), h("small", null, cur === "mine" ? `持 ${fmt(s.mine)}${s.halted ? "・休市" : ""}` : (WHERE[s.market] || "館內") + (s.halted ? "・休市" : "")))));
  return card("市場動向", seg(MV, cur, k => { UI.homeMv = k; rerender(); }, "榜單"), "mv",
    rows.length ? h("ul", { class: "bank-hm-mv" }, rows) : h("p", { class: "bank-hm-empty" }, cur === "mine" ? "還沒有持股。去股票頁買壹張看看。" : cur === "up" ? "現在沒有上漲的。" : "現在沒有下跌的。"),
    h("footer", null, h("span", null, "點壹列直接去交易"), link("全部行情", () => o.goStock(true))));
}

// 整頁。o：{ acctRows, upDown, fp, go(tab), goStock(market), openStock(i) }（ui_bank.js 傳進來）
export function homePane(v, o) {
  const rows = o.acctRows(v);
  return h("div", { class: "bank-hm" }, balance(v, rows, o), worth(v, histOf(v)), notice(v, o), portfolio(v, rows, o), market(v, o), movers(v, o));
}

// 規則與小提示的「首頁」那一頁
export function homeHelp() {
  return [
    ["這一頁是什麼", ["進銀行先看到這頁：帳戶、通知、投資組合、行情壹次看完。要動錢，去上面其他頁籤。", "手機上的財報、經濟，用最上面那排「首頁、財報、經濟」切換，往下捲也看得到。", "手機上通知只露最要緊的壹則，點壹下看全部；每壹格都能點，點了去那壹頁。"]],
    ["數字怎麼來", ["帳戶總淨值＝現金＋存款＋館債＋股票＋基金＋外幣，扣掉借款。館內的股票照今天的「合理價」算（旅客心裡的價），不是現在的市價，跟股票頁的盤中價可能差不少。", "基金有四種：自己管的（只算自己那份）、持有館友的、館方的、做高放空的部位；等成交的錢和還沒入帳的贖回也算。", "今日變動＝現在的淨值減前壹次進館記下的淨值；中間隔了沒進館的日子，會寫「比 MM-DD」。", "總值圖每天記壹筆（只記你有進館的日子），沒進館的日子用虛線接起來。最多 90 天。"]],
    ["投資組合", ["四類：股票和集團股、基金、外幣和槓桿保證金、現金存款和館債。圓環不含借款，借款另外寫在下面。", "每壹類都有自己的形狀和百分比，不只看顏色。"]],
    ["重要通知", ["今天到期或逾期的借款、快被強平的外匯保證金排最前面，後面是 3 天內到期的借款和館債、結算、門票入帳、掛單。同壹天到期的合成壹則。"]],
    ["在基金帳戶", ["切到「基金帳戶」時首頁不能按：它講的是你自己的錢包。先切回我的錢包。"]],
  ];
}
