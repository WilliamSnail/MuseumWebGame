// 外資帳戶的畫面（決定 0177；docs/規劃/經濟/外資帳戶規劃.md 第八節、第十一節）：「外資帳戶」頁籤（四種錢、排隊和掛單、紀錄）、外匯頁的「現貨」下單、說明。
// 資料是 bankHall.fxa（沒有 ＝ 還沒開，什麼都不畫）；動作是 casino act "fxa"（swap、order、cancel）。外幣金額是整數單位（不是美分），顯示成 $12.34、¥1,500、€8.50；籌碼是整數。
// 不 import ui_bank.js（不准繞圈）：面板、頁籤、數字欄、確認框、送出由呼叫的檔傳進來（kit）。
import { UI, btn, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { NET } from "../../core/net_firebase.js";
import { CAS_FXA, CAS_FXA_CURS, CAS_FXA_UI } from "../../../../shared/stock/fxa_text.js";
import { NUM } from "../../../../shared/core/config.js";
import { goChips, pickRow, ticketBox, unitRow } from "./bank_ticket.js";
import { fxFlags } from "./bank_fx_flags.js";
import { fxGameDay, fxStaleText } from "../../../../shared/stock/fx.js";
import { fxChartPanel } from "./bank_fx_chart.js";

const CUR = Object.fromEntries(CAS_FXA_CURS.map(c => [c.id, c]));
const SIGN = { USD: "$", JPY: "¥", EUR: "€" }; // 符號在前（翊文 12-05）；CAS_FXA_CURS 有 sym 就照它
const nm = id => CUR[id].name;
const dpOf = id => CUR[id].dp;
const num = (v, dp) => (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const fmt = n => num(Math.floor(Number(n) || 0), 0);
export const money = (id, v) => (id === "TWD" ? `${fmt(v)} 籌碼` : `${CUR[id].sym || SIGN[id]}${num(v, dpOf(id))}`);
const floorTo = (v, dp) => Math.floor(v * 10 ** dp + 1e-6) / 10 ** dp;
const rateDp = r => (r >= 10 ? 3 : r >= 1 ? 4 : 5);
const rate = r => (r > 0 ? Number(r).toFixed(rateDp(r)) : "—");
const signed = n => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const rough = n => (n >= 1e8 ? `${(Math.floor(n / 1e6) / 100).toFixed(2)} 億` : n >= 1e4 ? `${fmt(n / 1e4)} 萬` : fmt(n)); // 大概的數：4.06 億、731 萬（前面要寫「約」）
const mmdd = d => String(d || "").slice(5).split("-").join("/");
const fill = (t, o) => Object.keys(o).reduce((s, k) => s.split(`{${k}}`).join(o[k]), t);
const isPhone = () => window.innerWidth < 761 || window.innerHeight < 501;
const flagsOf = id => fxFlags("fx_" + id.toLowerCase() + "twd");

// 六組匯率裡找這兩種錢的那壹組
export const pairOf = (A, a, b) => (A.pairs || []).find(p => (p.base === a && p.quote === b) || (p.base === b && p.quote === a));
// 付 amt 的 from，大約拿到多少 to（at 是掛單匯率，照那壹組的方向）
export function estimate(A, from, to, amt, at) {
  const p = pairOf(A, from, to);
  if (!p || !(amt > 0)) return 0;
  const r = at > 0 ? at : p.rate;
  if (!(r > 0)) return 0;
  const sp = !(at > 0) && p.quiet > 0 ? p.quiet : p.spread || 0; // 現在換、匯率沒有新報價：照最後的匯率、價差比較大（決定 0188）；掛單照平常
  return floorTo((to === p.base ? amt / r : amt * r) * (1 - sp / 100), dpOf(to));
}
const pairText = p => `1 ${nm(p.base)}＝${rate(p.rate)} ${nm(p.quote)}`;

// 按「買／換回」：選好兩邊，捲到下單那張卡（現貨就是這頁，12-10 併頁）
export function goSpot(from, to) {
  UI.bankTab = "fxa"; UI.fxaFrom = from; UI.fxaTo = to; rerender();
  requestAnimationFrame(() => { const t = document.querySelector(".bank-fxa-ticket"); if (t) t.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
}
// ---------- 帳戶頁 ----------
function total(A, cash) {
  const cap = A.cap || {}, pct = cap.limit > 0 ? Math.min(100, cap.used / cap.limit * 100) : 0;
  return h("div", { class: "bank-fxa-total" },
    h("p", null, h("span", null, "全部約值"), h("b", null, fmt(cash + (A.total || 0))), h("em", null, "籌碼")),
    h("dl", null, h("div", null, h("dt", null, "籌碼（台幣）"), h("dd", null, fmt(cash))), h("div", null, h("dt", null, CAS_FXA_UI.total), h("dd", null, fmt(A.total))),
      h("div", null, h("dt", null, CAS_FXA_UI.gain), h("dd", { class: tone(A.gain) }, signed(A.gain || 0)))),
    !(cap.limit > 0) ? null : h("div", { class: "bank-fxa-cap" }, h("span", null, `外幣上限 ${fmt(cap.used)}／${fmt(cap.limit)}`), h("i", { role: "meter", "aria-valuenow": String(Math.round(pct)), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "外幣上限用了多少" }, h("s", { style: `width:${pct}%` }))));
}
function curCard(A, x, chg, short) { // short：手機一種錢一橫列，鈕上的字短一點
  const none = !(x.bal > 0), empty = none && !(x.locked > 0);
  return h("article", { class: "bank-fxa-cur" + (empty ? " none" : "") },
    h("header", null, flagsOf(x.id), h("b", null, x.name), x.stale ? h("i", { class: "bank-stale-tag" }, "未更新") : null, h("small", null, `1 ${x.name}＝${rate(x.rate)} 台幣`), chg == null ? null : h("em", { class: "bank-fxa-chg " + tone(chg) }, `${chg > 0 ? "▲" : chg < 0 ? "▼" : "－"}${(Math.abs(chg) * 100).toFixed(2)}%`)),
    h("p", { class: "bank-fxa-bal" }, money(x.id, x.bal), x.locked > 0 ? h("small", null, `另外 ${money(x.id, x.locked)} 鎖在單子裡`) : null),
    h("p", { class: "bank-fxa-worth" }, h("span", null, fill(CAS_FXA_UI.approx, { n: fmt(x.twd) })), empty ? null : h("span", { class: tone(x.pnl) }, `匯差 ${signed(x.pnl || 0)}`)),
    h("div", { class: "bank-fxa-acts" },
      btn(`買${x.name}`, () => goSpot("TWD", x.id), "bank-btn gold", { disabled: A.blocked ? true : null }),
      btn(short ? "換回" : "換回台幣", () => goSpot(x.id, "TWD"), "bank-btn", { disabled: none ? true : null })));
}
const queueWord = q => (q.kind === "buy" ? `籌碼買 ${q.name}${q.n ? ` ${fmt(q.n)} 股` : ""}` : q.kind === "sellBack" ? `賣 ${q.name}，換回台幣` : `${nm(q.from)} → ${nm(q.to)}`);
function queueList(kit, A) {
  const cancel = o => kit.confirmTrade("取消掛單", [["這張單", `${money(o.from, o.amt)} → ${nm(o.to)}`], ["什麼時候生效", "下一分鐘"], ["這之前碰到價", "照樣成交", "warn"], ["費用", "不收"]], "確認", () => kit.bankDo("fxa", { op: "cancel", no: o.no }));
  const queued = q => h("article", { class: "bank-fx-order bank-fxa-q" },
    h("header", null, flagsOf(q.from === "TWD" ? q.to : q.from), h("b", null, queueWord(q))),
    h("p", null, h("span", null, `付 ${money(q.from, q.amt)}`)),
    h("i", { class: "bank-fx-pend bank-fxa-x" }, CAS_FXA_UI.queue));
  const order = o => {
    const p = pairOf(A, o.from, o.to), down = p && o.to === p.base;
    return h("article", { class: "bank-fx-order bank-fxa-q" },
      h("header", null, flagsOf(o.from === "TWD" ? o.to : o.from), h("b", null, `${money(o.from, o.amt)} → ${nm(o.to)}`)),
      h("p", null, h("span", null, p ? `${nm(p.base)}／${nm(p.quote)} ${down ? "跌到" : "漲到"} ` : "掛單匯率 ", h("b", null, rate(o.rate)), `　到期 ${mmdd(o.exp)}`)),
      o.cancelling ? h("p", { class: "bank-fx-pend wide" }, "取消中：下一分鐘生效") : btn("取消", () => cancel(o), "bank-btn bank-fxa-x", { "data-id": "fxa取消" + o.no }));
  };
  const q = A.queue || [], os = A.orders || [], n = q.length + os.length;
  return kit.panel(`${CAS_FXA_UI.queue}和${CAS_FXA_UI.order}`, n ? `${n} 筆` : "沒有",
    n ? h("div", { class: "bank-fx-list" }, q.map(queued), os.map(order)) : h("p", { class: "bank-empty-dark" }, "換匯排隊和掛單會列在這裡。"));
}
function history(kit, A) {
  const rows = A.hist || [];
  return kit.panel(CAS_FXA_UI.hist, rows.length ? `最近 ${rows.length} 筆` : "還沒有",
    rows.length ? h("ul", { class: "bank-fxa-hist" }, rows.map(r => h("li", null, h("small", null, `${mmdd(r.day)} ${r.time}`), h("span", null, `${money(r.from, r.paid)} → `, h("b", null, money(r.to, r.got)))))) : h("p", { class: "bank-empty-dark" }, "換過的匯會記在這裡。"));
}
// 電腦版（翊文 12-10 照參考圖）：錢包卡＝兩格數字＋三張幣卡排一列；右邊是換匯卡和「等成交與換匯紀錄」
function wideWallet(kit, v, A, F) {
  const cash = A.cash != null ? A.cash : v.cash, cap = A.cap || {}, pct = cap.limit > 0 ? Math.min(100, cap.used / cap.limit * 100) : 0;
  const stat = (label, val, cls) => h("div", null, h("span", null, label), h("b", { class: cls || null }, val));
  const chg = id => { const p = F && (F.pairs || []).find(x => x.id === `fx_${id.toLowerCase()}twd`); return p ? p.chg : null; };
  return kit.panel("我的錢", "外幣沒有利息",
    h("div", { class: "bank-fxa-stats" }, stat("籌碼（台幣）", fmt(cash)), stat(CAS_FXA_UI.total, fmt(A.total)), stat(CAS_FXA_UI.gain, signed(A.gain || 0), tone(A.gain))),
    !(cap.limit > 0) ? null : h("div", { class: "bank-fxa-cap" }, h("span", null, `外幣上限 ${fmt(cap.used)}／${fmt(cap.limit)}`), h("i", { role: "meter", "aria-valuenow": String(Math.round(pct)), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "外幣上限用了多少" }, h("s", { style: `width:${pct}%` }))),
    h("div", { class: "bank-fxa-curs" }, (A.curs || []).map(x => curCard(A, x, chg(x.id)))));
}
const banner = A => (A.blocked ? h("p", { class: "bank-fx-closed", role: "status" }, A.blocked) : !A.open ? h("p", { class: "bank-fx-closed", role: "status" }, `${CAS_FXA.halt}看得到餘額和匯率。`) : null);
export function fxaPane(v, kit) {
  const A = v.fxa;
  if (!A) return h("div", { class: "bank-cols" }, kit.panel(CAS_FXA_UI.tab, "", h("p", { class: "bank-empty-dark" }, CAS_FXA.off)));
  const notes = (A.notes || []).length ? h("ul", { class: "bank-fxa-notes" }, A.notes.map(t => h("li", null, t))) : null;
  const phone = isPhone();
  const [from, to] = sides(), p = pairOf(A, from, to), F = v.fx;
  const chartPair = F && p ? (F.pairs || []).find(x => x.id === "fx_" + (p.base + p.quote).toLowerCase()) : null;
  const ticket = h("div", { class: "bank-fxa-ticket" }, spotTicket(kit, v, A)), chart = chartPair ? fxChartPanel(kit, F, chartPair, NET) : null;
  const none = !(A.queue || []).length && !(A.orders || []).length && !(A.hist || []).length;
  const records = none ? [kit.panel("等成交與換匯紀錄", "目前沒有紀錄", h("p", { class: "bank-empty-dark" }, "換匯排隊、掛單和換過的匯會列在這裡。"))] : [queueList(kit, A), history(kit, A)];
  if (phone) { // 參考圖（12-10）：總值、三種錢各一橫列、換匯、紀錄；走勢放最後
    const chg = id => { const x = F && (F.pairs || []).find(y => y.id === `fx_${id.toLowerCase()}twd`); return x ? x.chg : null; };
    const wallet = kit.panel("我的錢", "外幣沒有利息", total(A, A.cash != null ? A.cash : v.cash), h("div", { class: "bank-fxa-curs" }, (A.curs || []).map(x => curCard(A, x, chg(x.id), true))));
    return h("div", { class: "bank-cols bank-fxa phone" }, h("div", { class: "bank-stack" }, banner(A), notes, wallet, ticket, records, chart));
  }
  return h("div", { class: "bank-cols bank-fxa wide" },
    h("div", { class: "bank-stack" }, banner(A), notes, wideWallet(kit, v, A, F), chart),
    h("div", { class: "bank-stack" }, ticket, records));
}

// ---------- 現貨換匯的下單卡 ----------
const form = () => (UI.fxaForm || (UI.fxaForm = { mode: "now", days: 3, at: "", atFor: "", amt: {} }));
const sides = () => {
  const from = CUR[UI.fxaFrom] ? UI.fxaFrom : "TWD", to = CUR[UI.fxaTo] && UI.fxaTo !== from ? UI.fxaTo : from === "USD" ? "TWD" : "USD";
  return [from, to];
};
const balOf = (A, cash, id) => (id === "TWD" ? cash : ((A.curs || []).find(x => x.id === id) || {}).bal || 0);
// 拿什麼換成什麼：兩排大鈕；選到另壹排正在用的那種，兩邊就對調
function sidePick(from, to) {
  const set = (a, b) => { UI.fxaFrom = a; UI.fxaTo = b; rerender(); };
  const row = (label, cur, other, onPick) => h("div", { class: "bank-fxa-side" }, h("span", null, label),
    h("div", { role: "group", "aria-label": label }, CAS_FXA_CURS.map(c => h("button", { type: "button", class: "bk-chip" + (c.id === cur ? " on" : ""), "aria-pressed": String(c.id === cur), onClick: () => onPick(c.id, other) }, c.name))));
  return h("div", { class: "bank-fxa-sides" },
    row("付出", from, to, (id, o) => set(id, id === o ? from : o)),
    row("換成", to, from, (id, o) => set(id === o ? to : o, id)));
}
function spotTicket(kit, v, A) {
  const f = form(), [from, to] = sides(), p = pairOf(A, from, to), order = f.mode === "order";
  const cash = A.cash != null ? A.cash : v.cash, have = balOf(A, cash, from), cap = A.cap || {};
  const capped = from === "TWD"; // 上限只擋台幣換外幣
  const dec = capped ? 0 : CUR[from].dp, max = Math.max(0, capped && cap.limit > 0 ? Math.floor(Math.min(have, cap.left)) : have);
  const down = !!p && to === p.base; // 拿 base 的要掛比現在低
  const key = from + to;
  if (p && f.atFor !== key) { f.atFor = key; f.at = rate(p.rate * (down ? 0.995 : 1.005)); }
  const at = () => (order ? Number(f.at) || 0 : 0);
  const got = n => estimate(A, from, to, n, at());
  const minOk = n => n * ((A.rates || {})[from] || 0) >= (A.minTwd || 0);
  const quiet = p && !order && p.quiet > 0 ? p.quiet : 0; // 沒有新報價：現在換照最後的匯率、收這個價差；掛單要等新報價
  const halted = !p ? CAS_FXA.bad : !A.open || p.open === false ? CAS_FXA.halt : p.stale || (order && p.quiet > 0) ? fxStaleText(fxGameDay(Date.now()), CAS_FXA.stale, "換匯") : "";
  const why = (n, all) => halted || (A.blocked && to !== "TWD" ? A.blocked : "") ||
    (order && !(at() > 0) ? CAS_FXA.rateBad : order && (down ? at() >= p.rate : at() <= p.rate) ? CAS_FXA.rateSide :
      n > have ? (from === "TWD" ? fill(CAS_FXA.poorTwd, { n: fmt(have) }) : fill(CAS_FXA.poorFx, { cur: nm(from), n: money(from, have) })) :
        capped && cap.limit > 0 && n > cap.left ? fill(CAS_FXA.cap, { limit: fmt(cap.limit), left: fmt(cap.left) }) :
          n && !minOk(all ? have : n) ? fill(CAS_FXA.min, { n: fmt(A.minTwd) }) : "");
  const state = f.amt[key] || (f.amt[key] = {});
  // 按「全部」：現在換就送 "max"（伺服器自己算剩多少）；掛單要數字
  const exact = (n, all) => (all && !capped ? have : n);
  const send = (n, all) => {
    const amt = exact(n, all);
    const lines = [["換匯", `${nm(from)} → ${nm(to)}`], ["付出", money(from, amt)], ["拿到（約）", money(to, got(amt))],
      order ? ["掛單匯率", `${rate(at())}（${nm(p.base)}／${nm(p.quote)}）`] : ["現在的匯率", pairText(p)],
      ["成交價", order ? "碰到之後的下壹個新價" : quiet ? `沒有新報價：照最後的匯率，價差 ${quiet}%` : "下一分鐘的新價", "warn"], order ? ["有效", `${f.days} 個開盤日，沒成交就退回`] : null];
    kit.confirmTrade(order ? "確認掛單" : "確認換匯", lines, "確認", () => kit.bankDo("fxa", order ? { op: "order", from, to, amt, rate: at(), days: f.days } : { op: "swap", from, to, amt: all ? "max" : amt }));
  };
  const box = ticketBox({
    side: "buy", state, unit: CUR[from].unit, dec, max, step: from === "TWD" ? 100000 : from === "JPY" ? 10000 : 100, keepRows: true, label: `付出多少${nm(from)}`,
    chips: from === "TWD" ? [100000, 1000000, 10000000].map(n => [wan(n), n]).concat([["全部", max, true]]) : [["¼", Math.floor(max / 4)], ["½", Math.floor(max / 2)], ["全部", max, true]],
    why: n => why(n, !!state.all),
    rows: n => {
      const amt = n ? exact(n, !!state.all) : 0;
      return [["拿到（約）", amt ? money(to, got(amt)) : "—", "total"], p ? ["價差（算在拿到的量裡）", quiet ? `${quiet}%（平常 ${p.spread}%）` : `${p.spread}%`] : null, [`手上的${nm(from)}`, money(from, have), "note"], capped && cap.limit > 0 ? [CAS_FXA_UI.cap, `${fmt(cap.left)} 籌碼`, "note"] : null];
    },
    goText: n => (halted ? "現在不能換" : !n ? "先填金額" : `${from === "TWD" ? goChips(n) : `${n.toLocaleString("en-US", { maximumFractionDigits: dec })} ${nm(from)}`} → ${to === "TWD" ? "籌碼" : nm(to)}`),
    goSub: () => (halted ? "" : order ? "掛單・碰到你填的價才成交" : "下壹分鐘成交"),
    onGo: send,
  });
  const atField = order && p ? h("div", { class: "bank-fx-at" }, kit.numField(`${nm(p.base)}／${nm(p.quote)} ${down ? "跌到" : "漲到"}多少就換`, f.at, x => { f.at = x; box.paint(); }, { min: 0, step: Math.pow(10, -rateDp(p.rate)) })) : null;
  return kit.panel(`${nm(from)} → ${nm(to)}`, p ? pairText(p) : "",
    h("p", { class: "bank-fxa-fact" }, CAS_FXA_UI.spotNote),
    sidePick(from, to),
    kit.seg([["now", `現在${CAS_FXA_UI.swap}`], ["order", CAS_FXA_UI.order]], f.mode, k => { f.mode = k; rerender(); }, "kind bk-kinds"),
    atField,
    order ? pickRow("有效幾個開盤日（週末不算）", Array.from({ length: A.orderDays || 7 }, (_, i) => [i + 1, ""]), f.days, n => { f.days = n; rerender(); }, n => `${n} 天`) : null,
    box,
    quiet ? h("p", { class: "bank-stale" }, CAS_FXA.quietHint.split("{pct}").join(quiet).split("{norm}").join(p.spread)) : null,
    h("p", { class: "bank-fx-note" }, "排了隊的換匯不能取消；掛單的取消要下一分鐘才生效。"));
}
// ---------- 規則與小提示的「外資帳戶」那一頁 ----------
const QUIET = { spread: +NUM.casino.fxa.quietSpread || 0, min: NUM.casino.fx.staleMin };
export function fxaHelp(v) {
  const A = v && v.fxa, spreads = ((A && A.pairs) || []).map(p => `${nm(p.base)}／${nm(p.quote)} ${p.spread}%`).join("、");
  return [
    ["這是什麼", ["放美金、日圓、歐元的帳戶。籌碼就是台幣。", "外幣是資產，值多少籌碼跟著匯率動；沒有利息。", "館友之間不能轉外幣。"]],
    ["換匯", ["在「外匯與外幣」的「現貨」換。四種錢之間都能直接換。", `按下去先排隊，照下壹分鐘抓到的新匯率成交，不是畫面上現在看到的價；大約壹到兩分鐘。排了就不能取消。`,
      "可以掛單：匯率碰到你填的價，用下壹個新價換。掛的時候先鎖住要付的錢。", "週末休市，不能換。"]],
    ...(QUIET.spread > 0 ? [["匯率沒有新報價的時候", [`美元和台幣的匯率在台灣時間清晨 6 點到 9 點常常沒有新報價。清晨 5 點到 9 點半，超過 ${QUIET.min} 分鐘沒有新報價，台幣和美金之間照最後的匯率換，價差改收 ${QUIET.spread}%。`,
      "用籌碼買美股、用籌碼付美股槓桿的保證金、賣了換回籌碼，都算。下單前會提醒。不想付比較大的價差：先用美金買賣，等有新報價再換。",
      "掛單、限價單碰到價之後的換匯、基金帳戶賣股、股利，照舊等新報價、收平常的價差。日圓、歐元沒有新報價就先暫停。",
      "其他時間沒有新報價就先暫停，等匯率更新。週末、週壹早上 9 點以前也不換。"]]] : []),
    [A && A.cap && A.cap.limit > 0 ? "費用和上限" : "費用", [spreads ? `每換壹次收壹次價差：${spreads}。進博物館資金。` : "每換壹次收壹次價差，進博物館資金。",
      A && A.cap && A.cap.limit > 0 ? `外幣持有上限值 ${fmt(A.cap.limit)} 籌碼（照信用等級）。只擋台幣換外幣；換回台幣永遠可以。` : "外幣持有沒有上限，換多少都可以；換回台幣也永遠可以。",
      "有逾期借款或錢包是負的，不能換外幣。"]],
    ["美股用美金", ["美股的價錢寫美金。匯率不進股價，真實股市漲 1%，這裡也漲 1%。",
      "買的時候選「用美金付」或「用籌碼付」。用美金付馬上成交；用籌碼付先排隊換匯，大約壹到兩分鐘。等的時候收盤或停盤，這張單取消、退回、不收費。",
      "賣美股、平美股槓桿的時候，選「換回籌碼」或「留美金」。沒選過的話是換回籌碼；選留美金，錢放在外資帳戶，籌碼不會增加。",
      "掛單：用美金付的鎖美金；用籌碼付的鎖籌碼（多鎖 1%），成交時換匯，多的退回、不夠就少買。",
      "股利扣稅後直接進美金。持有成本先扣美金，不夠再扣籌碼。賣股還債的時候，美金自動換回籌碼再還。"]],
    ["美股槓桿用美金", ["保證金、賺賠、費用都是美金，匯率不進賺賠。也可以用籌碼付保證金（先排隊換匯）。",
      "本金上限、壹天淨賺上限照匯率換成籌碼算。",
      "跳空賠超過保證金：先扣美金餘額，還不夠的照結算時的匯率記成籌碼借款。",
      "改制前開的美股單，用籌碼算到平掉。基金帳戶裡的美股槓桿還是用籌碼。"]],
  ];
}
