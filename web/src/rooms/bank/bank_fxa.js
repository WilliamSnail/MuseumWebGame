// 外資帳戶的畫面（docs/規劃/經濟/外資帳戶規劃.md 第八節；翊文 12-05）：帳戶頁（四種幣、換匯、排隊和掛單）、外匯的「現貨」下單、說明。
// 版面草稿：還沒接到銀行。數值平衡定好介面（casFxaView、動作、fxa_text.js）後，照它改欄位、把字搬過去，再登記進銀行。
// 不 import ui_bank.js（不准繞圈）：面板、頁籤、數字欄、確認框、送出由呼叫的檔傳進來（kit）。
import { UI, btn, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { ticketBox, unitRow } from "./bank_ticket.js";
import { fxFlags } from "./bank_fx_flags.js";

// 草稿假設的資料（v.fxa）：
//  { open, cash, limit, used（外幣值多少籌碼）, blocked（不能把台幣換成外幣的原因，可以就空字串）,
//    cur: [{ id:"USD", bal（最小單位）, px（1 單位值多少台幣）, spread（%，壹邊）, gain（比成本賺賠，籌碼）, stale }],
//    queue: [{ no, id, side:"buy"|"sell", amt, cancelling }], orders: [{ no, id, side, amt, px, exp, cancelling }] }
const CUR = { USD: { name: "美金", unit: 100, dec: 2, sign: "US$", pair: "fx_usdtwd", rd: 3 }, JPY: { name: "日圓", unit: 1, dec: 0, sign: "¥", pair: "fx_jpytwd", rd: 5 }, EUR: { name: "歐元", unit: 100, dec: 2, sign: "€", pair: "fx_eurusd", rd: 3 } };
const fmt = n => Math.round(Number(n) || 0).toLocaleString("en-US");
const money = (id, minor) => { const c = CUR[id]; return `${c.sign} ${((Number(minor) || 0) / c.unit).toLocaleString("en-US", { minimumFractionDigits: c.dec, maximumFractionDigits: c.dec })}`; };
const rate = (id, px) => (px > 0 ? px.toFixed(CUR[id].rd) : "—");
const twd = x => Math.floor((x.bal || 0) / CUR[x.id].unit * (x.px || 0)); // 值多少籌碼（約）
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const signed = n => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));

// 帳戶頁上按「換入／換回」：切到外匯的現貨，選好幣和方向
export function goSpot(id, side) {
  UI.bankTab = "fx"; UI.fxKind = "spot"; UI.fxaCur = id; UI.fxaSide = side; UI.fxView = "trade"; rerender();
}
// 外匯頁最上面的「現貨／槓桿」
export function fxKindTabs(kit) {
  return h("div", { class: "bank-fxa-kind" }, unitRow(kit.seg([["spot", [h("b", null, "現貨"), h("small", null, "換匯，1 倍")]], ["lev", [h("b", null, "槓桿"), h("small", null, "做多、放空")]]], UI.fxKind === "spot" ? "spot" : "lev", k => { UI.fxKind = k; rerender(); }, "unit")));
}

// ---------- 帳戶頁 ----------
function total(A) {
  const fx = A.cur.reduce((a, x) => a + twd(x), 0), pct = A.limit > 0 ? Math.min(100, A.used / A.limit * 100) : 0;
  return h("div", { class: "bank-fxa-total" },
    h("p", null, h("span", null, "全部約值"), h("b", null, fmt(A.cash + fx)), h("em", null, "籌碼")),
    h("dl", null, h("div", null, h("dt", null, "籌碼（台幣）"), h("dd", null, fmt(A.cash))), h("div", null, h("dt", null, "外幣合計（約）"), h("dd", null, fmt(fx)))),
    h("div", { class: "bank-fxa-cap" }, h("span", null, `外幣上限 ${fmt(A.used)}／${fmt(A.limit)}`), h("i", { role: "meter", "aria-valuenow": String(Math.round(pct)), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "外幣上限用了多少" }, h("s", { style: `width:${pct}%` }))));
}
function curCard(A, x) {
  const c = CUR[x.id], none = !(x.bal > 0);
  return h("article", { class: "bank-fxa-cur" + (none ? " none" : "") },
    h("header", null, fxFlags(c.pair), h("b", null, c.name), x.stale ? h("i", { class: "bank-stale-tag" }, "未更新") : null, h("small", null, `1 ${c.name}＝${rate(x.id, x.px)} 台幣`)),
    h("p", { class: "bank-fxa-bal" }, money(x.id, x.bal)),
    h("p", { class: "bank-fxa-worth" }, h("span", null, `約 ${fmt(twd(x))} 籌碼`), none ? null : h("span", { class: tone(x.gain) }, `匯差 ${signed(x.gain || 0)}`)),
    h("div", { class: "bank-fxa-acts" },
      btn(`買${c.name}`, () => goSpot(x.id, "buy"), "bank-btn gold", { disabled: A.blocked ? true : null }),
      btn("換回台幣", () => goSpot(x.id, "sell"), "bank-btn", { disabled: none ? true : null })));
}
function queueList(kit, A) {
  const word = o => (o.side === "buy" ? `台幣 ${fmt(o.amt)} → ${CUR[o.id].name}` : `${money(o.id, o.amt)} → 台幣`);
  const cancel = o => kit.confirmTrade("取消換匯", [["這張單", word(o)], ["什麼時候生效", "下一分鐘"], ["這之前成交", "照樣算數", "warn"]], "確認", () => kit.bankDo("fxa", { op: "cancel", no: o.no }));
  const row = (o, pend) => h("article", { class: "bank-fx-order bank-fxa-q" },
    h("header", null, fxFlags(CUR[o.id].pair), h("b", null, word(o))),
    h("p", null, pend ? h("span", null, "下一分鐘的新價成交") : h("span", null, `${o.side === "buy" ? "跌到" : "漲到"} `, h("b", null, rate(o.id, o.px)), "　到期 ", String(o.exp).slice(5).split("-").join("/"))),
    o.cancelling ? h("p", { class: "bank-fx-pend wide" }, "取消中：下一分鐘生效") : btn("取消", () => cancel(o), "bank-btn bank-fxa-x"));
  const n = (A.queue || []).length + (A.orders || []).length;
  return kit.panel("排隊和掛單", n ? `${n} 張` : "沒有",
    n ? h("div", { class: "bank-fx-list" }, (A.queue || []).map(o => row(o, true)), (A.orders || []).map(o => row(o, false))) : h("p", { class: "bank-empty-dark" }, "換匯排隊和掛單會列在這裡。"));
}
export function fxaPane(v, kit) {
  const A = v.fxa;
  const phone = window.innerWidth < 761, head = phone ? null : h("h2", { class: "bank-fx-title" }, "外資帳戶"); // 手機上頁籤已經寫了，省壹行
  const warn = A.blocked ? h("p", { class: "bank-fx-closed", role: "status" }, A.blocked) : !A.open ? h("p", { class: "bank-fx-closed", role: "status" }, "週末休市：看得到餘額和匯率，下週一開盤才能換匯。") : null;
  const wallet = kit.panel("我的錢", "外幣沒有利息", total(A), h("div", { class: "bank-fxa-curs" }, A.cur.map(x => curCard(A, x))));
  const side = h("div", { class: "bank-stack" }, queueList(kit, A), kit.panel("這個帳戶能做什麼", "", h("ul", { class: "bank-fxa-use" },
    h("li", null, h("b", null, "買美股"), "用美金付，馬上成交。"),
    h("li", null, h("b", null, "股利"), "美股股利直接進美金。"),
    h("li", null, h("b", null, "換匯"), "照下一分鐘的新價，收壹次價差。"))));
  return h("div", { class: "bank-cols bank-fxa" + (phone ? " phone" : "") }, head, h("div", { class: "bank-stack" }, warn, wallet), side);
}

// ---------- 外匯的「現貨」下單 ----------
const form = () => (UI.fxaForm || (UI.fxaForm = { mode: "now", days: 3, at: "", atFor: "", amt: {} }));
export function spotTicket(kit, v) {
  const A = v.fxa, f = form(), id = UI.fxaCur && CUR[UI.fxaCur] ? UI.fxaCur : "USD", c = CUR[id], x = A.cur.find(y => y.id === id) || A.cur[0];
  const buy = UI.fxaSide !== "sell", order = f.mode === "order", sp = +x.spread || 0;
  const key = id + buy;
  if (f.atFor !== key) { f.atFor = key; f.at = rate(id, x.px * (buy ? 0.995 : 1.005)); }
  const px = () => (order ? Number(f.at) || 0 : x.px), deal = () => px() * (buy ? 1 + sp / 100 : 1 - sp / 100);
  const room = Math.max(0, A.limit - A.used);
  const max = buy ? Math.max(0, Math.min(A.cash, room)) : Math.floor((x.bal || 0) / c.unit);
  const get = n => (n && deal() > 0 ? (buy ? Math.floor(n / deal() * c.unit) : Math.floor(n * deal())) : 0);
  const why = n => (!A.open ? "週末休市，下週一開盤才能換匯。" : x.stale ? "這個匯率暫時抓不到新價，先不能換。" : buy && A.blocked ? A.blocked : order && !(px() > 0) ? "先填掛單的匯率。" : order && (buy ? px() >= x.px : px() <= x.px) ? `掛單要比現在（${rate(id, x.px)}）${buy ? "低" : "高"}，現在就想換請選「現在換」。` : n > max ? (buy ? `最多只能換 ${fmt(max)} 籌碼。` : `最多只有 ${money(id, x.bal)}。`) : n && !get(n) ? "金額太小，換不到。" : "");
  const send = (n, all) => {
    const lines = [["換匯", buy ? `台幣 → ${c.name}` : `${c.name} → 台幣`], ["拿出", buy ? `${fmt(n)} 籌碼` : money(id, all ? x.bal : n * c.unit)], ["拿到（約）", buy ? money(id, get(n)) : `${fmt(get(n))} 籌碼`],
      order ? ["掛單匯率", rate(id, px())] : ["現在的匯率", rate(id, x.px)], ["成交價", order ? "碰到之後的下壹個新價" : "下一分鐘的新價", "warn"], order ? ["有效", `${f.days} 個開盤日，沒成交就退回`] : null];
    kit.confirmTrade(order ? "確認掛單" : "確認換匯", lines, "確認", () => kit.bankDo("fxa", Object.assign({ op: order ? "order" : "change", id, side: buy ? "buy" : "sell", amt: buy ? n : all ? "max" : n * c.unit }, order ? { px: px(), days: f.days } : null)));
  };
  let box = null;
  const slot = key, state = f.amt[slot] || (f.amt[slot] = {});
  box = ticketBox({
    side: buy ? "buy" : "sell", state, unit: buy ? "籌碼" : c.name, max, step: buy ? 100000 : 100, keepRows: true, label: buy ? "拿多少台幣換" : `拿多少${c.name}換回`,
    chips: buy ? [100000, 1000000, 10000000].map(n => [wan(n), n]).concat([["全部", max, true]]) : [["¼", Math.floor(max / 4)], ["½", Math.floor(max / 2)], ["全部", max, true]],
    why, rows: n => [["拿到（約）", n ? (buy ? money(id, get(n)) : `${fmt(get(n))} 籌碼`) : "—", "total"], ["價差", `${sp}%（算在匯率裡）`], ["換匯匯率（約）", rate(id, deal())], [buy ? "手上的籌碼" : `手上的${c.name}`, buy ? fmt(A.cash) : money(id, x.bal), "note"]],
    goText: n => (!A.open ? "週末休市" : !n ? "先填金額" : order ? "掛單換匯" : "換匯（下壹分鐘成交）"),
    onGo: send,
  });
  const curs = h("div", { class: "bank-fxa-pick", role: "group", "aria-label": "幣別" }, A.cur.map(y => h("button", { type: "button", class: "bank-fx-pair" + (y.id === id ? " on" : ""), "aria-pressed": String(y.id === id), onClick: () => { UI.fxaCur = y.id; rerender(); } },
    h("span", { class: "bank-fx-name" }, fxFlags(CUR[y.id].pair), h("b", null, CUR[y.id].name)), h("span", { class: "bank-fx-rate" }, rate(y.id, y.px)))));
  const atField = order ? h("div", { class: "bank-fx-at" }, kit.numField(buy ? "匯率跌到多少就換" : "匯率漲到多少就換", f.at, n => { f.at = n; box.paint(); }, { min: 0, step: Math.pow(10, -c.rd) })) : null;
  return [curs, kit.panel(`${c.name}現貨`, `1 ${c.name}＝${rate(id, x.px)} 台幣`,
    h("ul", { class: "bank-fxa-facts" }, h("li", null, "1 倍"), h("li", null, "沒有過夜費"), h("li", null, "約 1～2 分鐘成交")),
    kit.seg([["buy", `買${c.name}`], ["sell", `賣${c.name}`]], buy ? "buy" : "sell", k => { UI.fxaSide = k; rerender(); }, "side"),
    kit.seg([["now", "現在換"], ["order", "掛單"]], f.mode, k => { f.mode = k; rerender(); }, "kind bk-kinds"),
    atField, box,
    h("p", { class: "bank-fx-note" }, "排了隊的換匯不能反悔；取消掛單要下一分鐘才生效。"))];
}

// ---------- 規則與小提示的「外資帳戶」那一頁 ----------
export function fxaHelp() {
  return [
    ["這是什麼", ["放美金、日圓、歐元的帳戶。外幣是資產，值多少籌碼跟著匯率動；沒有利息。", "只能台幣和外幣互換；美金換日圓要先換回台幣。"]],
    ["換匯", ["照下一分鐘抓到的新匯率成交，不是畫面上現在看到的價。", "每換壹次收壹次價差。可以掛單，匯率碰到你填的價才換。", "外幣合計有上限（跟外匯本金上限壹樣）。只擋換進，換回台幣永遠可以。", "有逾期借款或錢包是負的，不能把台幣換成外幣。", "週末休市。"]],
    ["美股", ["美股用美金計價。用美金付馬上成交；用籌碼付要排隊換匯，大約 1～2 分鐘。", "賣出預設把美金留在帳戶，也可以開「賣了換回籌碼」。"]],
  ];
}
