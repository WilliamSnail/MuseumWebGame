// 集團股那一頁（決定 0121、掛單 0124）。12-11 從 ui_bank.js 拆出來，電腦版照一般股的排法（bank_stockdesk.js）。
// 不 import ui_bank.js（不准繞圈）：要用的小工具由 ui_bank.js 放在 K 傳進來。
import { UI, btn, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { actDone } from "../../panels/ui_story.js";
import { orderTicket } from "./bank_ticket.js";
import { tradesPanel } from "./bank_trades.js";
import { quickTicket, statCards, statStrip, stockHead } from "./bank_stockview.js";
import { stockDesk } from "./bank_stockdesk.js";
import { isWide } from "./bank_save.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const tone = n => (n > 0 ? "up" : n < 0 ? "down" : "");
const pct = n => (n > 0 ? "+" : "") + n + "%"; // 集團股的 chg 是百分比（0.09 ＝ 0.09%）

// 掛單：限價買、限價賣、停損賣；單當天有效，買單鎖籌碼、賣單鎖股數。op order／cancel（取消要帶 id 和 no）
function orderTrade(v, S, G, cur, K) {
  const f = K.form(), k = f.okind, halt = !!G.halt, fee = cur.fee != null ? cur.fee : S && S.fee != null ? S.fee : 0.005, free = cur.free != null ? cur.free : cur.mine;
  const { fp, KIND_TEXT } = K;
  if (f.opx === "" || f.opxFor !== cur.id + k) { f.opx = Math.max(0.01, Math.round(cur.price * (k === "buy" ? 0.98 : k === "sell" ? 1.02 : 0.97) * 100) / 100); f.opxFor = cur.id + k; f.on = f.on || 1; }
  const lockOf = (px, n) => Math.ceil(Math.ceil(px * n - 1e-9) * (1 + fee));
  const why = (px, n) => (halt ? "停盤中，等開盤再掛單。" : !(n > 0 && px > 0) ? "" : k === "sell" && px <= cur.price ? "賣的價要比現價（" + fp(cur.price) + "）高，現在就想賣請用「現股」。" : k !== "sell" && px >= cur.price ? (k === "buy" ? "買" : "停損") + "的價要比現價（" + fp(cur.price) + "）低，現在就想買請用「現股」。"
    : k === "buy" ? (lockOf(px, n) > v.cash ? "錢不夠鎖。" : "") : n > free ? "你沒有那麼多股可以鎖。" : "");
  return [
    K.seg([["buy", "限價買"], ["sell", "限價賣", !free], ["stop", "停損賣", !free]], k, x => { f.okind = x; f.opx = ""; rerender(); }, "kind bk-kinds bk-order"),
    orderTicket({ kind: k, state: f, price: cur.price, why, maxN: px => (k === "buy" ? (px > 0 ? Math.floor(v.cash / (px * (1 + fee))) : 0) : free),
      rows: (px, n) => [["現價", cur.price.toLocaleString("en-US")], [k === "buy" ? "會先鎖住（約）" : "會先鎖住", px && n ? (k === "buy" ? fmt(lockOf(px, n)) : fmt(n) + " 股") : "—", "total"], [k === "buy" ? "成交價照當時的價，多的退回" : "成交價照當時的價", "", "note"], ["有效", "當天收盤前", "note"]],
      onGo: (px, n) => K.confirmTrade("掛單：" + KIND_TEXT[k] + " " + cur.name, [["價格", fp(px)], ["股數", fmt(n) + " 股"], k === "buy" ? ["先鎖住（約）", fmt(lockOf(px, n)), "total"] : ["先鎖住", fmt(n) + " 股", "total"], ["有效", "當天，收盤沒成交就取消退回"]], "確認掛單", () => K.bankDo("stock", { op: "order", id: cur.id, kind: k, px, n })) }),
    h("p", { class: "bank-meta sm" }, "集團股的單當天有效，收盤沒成交就取消，退回鎖住的籌碼或股數。成交才收手續費；停盤時不能掛、不能取消。")];
}
function ordersPanel(G, K) {
  if (!G.orders) return null;
  const os = G.orders;
  return K.panel("掛著的單", os.length ? os.length + " 張" : "沒有掛單",
    os.length ? h("div", { class: "bank-orders" }, os.map(o => h("div", { class: "bank-order" },
      h("span", null, h("i", { class: "bank-kind " + o.kind }, o.kindName || K.KIND_TEXT[o.kind] || o.kind), h("b", null, o.name || o.id)),
      h("span", { class: "bank-order-d" }, (o.kind === "sell" ? "≥ " : "≤ ") + K.fp(o.px) + " × " + fmt(o.n) + " 股", h("small", null, "鎖 " + fmt(o.hold) + (o.kind === "buy" ? " 籌碼" : " 股") + "・" + String(o.day || "").slice(5).replace("-", () => "/") + " 收盤前有效")),
      btn("取消", () => K.bankDo("stock", { op: "cancel", id: o.id, no: o.no }), "small bank-btn", { disabled: G.halt ? true : null, "data-id": "集團取消" + o.id + o.no })))) : h("p", { class: "bank-empty-dark" }, "價格到了你設的數字才會成交，當天有效。"));
}
// 「持倉・部位・紀錄」分頁的持倉表
function holdTable(list, K) {
  const hs = list.filter(x => x.mine > 0), gain = x => x.value - x.cost;
  const money = n => h("span", { class: "bank-tab-num " + tone(n) }, (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n)));
  return K.panel("持倉", "", h("div", { class: "bank-book gs gs-mine", role: "table" },
    h("div", { class: "bank-bh", role: "row" }, ["名稱", "股數", "市值", "成本", "損益"].map(t => h("span", { role: "columnheader" }, t))),
    hs.length ? hs.map(x => h("button", { type: "button", class: "bank-row gs", role: "row", "data-id": `ghold-${x.id}`, onClick: () => { UI.bankDV = "trade"; UI.bankGs = list.indexOf(x); rerender(); } },
      h("span", null, h("b", null, x.name)), h("span", { class: "bank-tab-num" }, fmt(x.mine)), h("span", { class: "bank-tab-num" }, fmt(x.value)), h("span", { class: "bank-tab-num" }, fmt(x.cost)), money(gain(x))))
      : h("div", { class: "bank-row empty", role: "row" }, h("span", null, "你還沒有持股"), h("span", null, "—"))));
}

// 資料 v.gs ＝ { list: [{ id, name, unit, price, open, chg, shares, mcap, nav, pb, mine, value, cost, limit }], index: { v }, halt, rule, notes }；動作 bankDo("stock", { op: "buy"|"sell", id, n })
export function gstockPane(v, K) {
  const G = v.gs; if (!G || !G.list || !G.list.length) return K.soon("集團股", "世界集團的股票正在準備，開放時館方公告會說。");
  const wide = isWide(), list = G.list, cur = list[Math.min(UI.bankGs || 0, list.length - 1)];
  actDone("stockLook", "g:" + cur.id); // 每日任務：看股票的走勢（決定 0146；11-24 起壹般股頁 stockPane 也算，翊文）。換壹支看才再算壹次（補做用，12-11）
  const chgEl = x => K.upDown(x.chg / 100, true) || h("span", { class: "bank-tab-num" }, "0%");
  const rows = list.map((x, i) => h("button", { type: "button", class: "bank-row gs" + (x === cur ? " on" : ""), role: "row", "data-id": `gs-${x.id}`, onClick: () => { UI.bankGs = i; rerender(); } },
    h("span", null, h("b", null, x.name), Math.abs(x.econ || 0) >= 0.5 ? h("small", { class: "bank-mk-tr" }, " 拚經濟 " + (x.econ > 0 ? "+" : "−") + Math.abs(x.econ) + "%") : null), h("span", { class: "bank-tab-num" }, fmt(x.price)), h("span", null, chgEl(x)), h("span", { class: "bank-tab-num" }, x.pb != null ? "×" + x.pb : "—"), h("span", { class: "bank-tab-num" + (x.mine ? " held" : "") }, x.mine ? fmt(x.mine) + " 股" : "—")));
  const S0 = v.stocks, S = S0 ? Object.assign({}, S0, { halt: !!G.halt, positions: (S0.positions || []).filter(p => p.market === "grp") }) : null, curL = Object.assign({}, cur, { market: "grp" }); // 槓桿用股票頁籤那套（市場 grp），停盤照集團股的
  const gtabs = [["spot", "現股"]].concat(S && S.lev ? [["lev", "槓桿・放空"]] : [], G.orders ? [["order", "掛單"]] : []), gtab = gtabs.some(t => t[0] === UI.bankGsTrade) ? UI.bankGsTrade : "spot";
  // 現股：跟一般股同一種下單單（股數、買進、賣出）
  const cost = Math.max(1, cur.price * 1.01), maxBuy = G.halt ? 0 : Math.max(0, Math.min(Math.floor((v.cash || 0) / cost), cur.limit != null ? cur.limit - cur.mine : Infinity)), maxSell = G.halt ? 0 : cur.mine || 0;
  const go = (buy, n, sendN) => K.confirmTrade((buy ? "買進 " : "賣出 ") + cur.name, [["股數", fmt(n) + " 股"], ["股價（約）", fmt(cur.price)]], buy ? "確認買進" : "確認賣出", () => K.bankDo("stock", { op: buy ? "buy" : "sell", id: cur.id, n: sendN }));
  const q = (UI.bankGsQuick || (UI.bankGsQuick = {})), qs = q[cur.id] || (q[cur.id] = {});
  const spot = () => [quickTicket({ state: qs, one: `1 股約 ${fmt(Math.ceil(cost))}（含費）`, cost, maxBuy, maxSell, whyBuy: maxBuy < 1 ? (G.halt ? "停盤中，等開盤再買。" : cur.limit != null && cur.mine >= cur.limit ? "這支已經買到上限。" : "錢不夠買 1 股。") : "", whySell: "", buy: n => go(true, n, n), sell: (n, sendN) => go(false, n, sendN) })];
  const market = K.panel(wide ? "集團股" : "世界集團的股票", G.index && G.index.v ? `集團指數 ${G.index.v}` : "",
    h("div", { class: "bank-book gs", role: "table" }, h("div", { class: "bank-bh", role: "row" }, ["名稱", "股價", "今天", "淨值比", "持股"].map(t => h("span", { role: "columnheader" }, t))), ...rows),
    wide ? null : h("p", { class: "bank-meta sm" }, G.rule || ""));
  const notes = G.notes || [];
  const card = h("section", { class: "bank-panel bank-sv" },
    stockHead(cur.name, `${cur.unit}・${G.halt ? "休市" : "營業中"}${cur.econ ? "・拚經濟 " + (cur.econ > 0 ? "+" : "−") + Math.abs(cur.econ) + "%" : ""}`, h("b", { class: "bank-num big" }, fmt(cur.price)), chgEl(cur)),
    statStrip(statCards([["目前持有", cur.mine ? fmt(cur.mine) + " 股" : "沒有", cur.mine ? `值 ${fmt(cur.value)}・成本 ${fmt(cur.cost)}` : null], ["市值", fmt(cur.mcap), `股本 ${fmt(cur.shares)} 股`], ["每股淨值", fmt(cur.nav), cur.pb != null ? `股價淨值比 ×${cur.pb}` : null]])),
    cur.hist && cur.hist.length > 1 ? h("div", { class: "bank-chartbox" }, h("div", { class: "bank-chart-head" }, h("p", { class: "bank-sess" }, `近 ${cur.hist.length} 天收盤（最低 ${fmt(Math.min(...cur.hist))}・最高 ${fmt(Math.max(...cur.hist))}）`)), K.spark(cur.hist)) : null,
    gtabs.length > 1 ? K.seg(gtabs, gtab, k => { UI.bankGsTrade = k; rerender(); }, "kind bk-kinds") : null,
    ...(gtab === "lev" ? K.levTrade(v, S, curL) : gtab === "order" ? orderTrade(v, S0, G, cur, K) : spot()),
    wide ? [G.rule ? h("p", { class: "bank-hint" }, G.rule) : null, notes.map(t => h("p", { class: "bank-hint" }, t))] : notes.length ? h("ul", { class: "bank-who" }, notes.map(t => h("li", null, t))) : null);
  const pos = S && S.lev ? K.positionsPanel(S) : null, orders = ordersPanel(G, K), trades = tradesPanel(S0 && S0.trades, "grp");
  const stack = h("div", { class: "bank-stack" }, card, pos, orders, trades);
  if (!wide) return h("div", { class: "bank-cols stocks phone" }, v.grpsw ? h("div", { class: "bank-swrow" }, v.grpsw) : null, h("div", { class: "bank-stack" }, market), stack);
  stack.dataset.trade = gtab;
  return stockDesk({ grpsw: v.grpsw, market, stack, hold: () => holdTable(list, K), fund: null, trades: ((S0 && S0.trades) || []).filter(r => r.market === "grp"), listTitle: "集團股行情總覽", keepSub: true });
}
