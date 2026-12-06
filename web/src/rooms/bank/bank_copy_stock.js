// 股票頁的「帶單」區（帶單基金做法乙，docs/規劃/經濟/帶單基金規劃.md 4.1～4.3）：畫面像基金，裡面還是各人的跟單帳戶。
// 清單照名字排（伺服器排好的），不排名次、不寫股數。資料和動作跟銀行「跟單」頁籤是同一份（bank_copy.js 的 casinoCopy）。
// 不 import ui_bank.js（不准繞圈）：面板、小切換鈕、數字欄由 ui_bank.js 傳進來（kit）。
import { rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { NUM } from "../../../../shared/core/config.js";
import { amountPop, copyNeed, detailBody, followForm, navChart, navLast, rdNote, send, sellPop, sinceText } from "./bank_copy.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const pct = v => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1)}%`);
const ddText = v => (v == null ? "—" : `${(Math.abs(v) * 100).toFixed(1)}%`);

// 股票頁要不要有「帶單」：跟單開著、登入了、不是在帶單帳戶裡（帶單帳戶不能跟別人）
export const fundOn = v => !!(NUM.casino.copy.on && NET && NET.loggedIn && !v.lead && !v.demo);

const worth = f => (f.net != null ? f.net : f.eq); // 市值＝帳戶值扣掉欠的抽成
const gain = f => worth(f) - f.put;
const plCell = f => h("span", { class: "bank-tab-num" }, h("span", { class: "bank-pl " + tone(gain(f)) }, h("b", null, `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`), f.put > 0 ? h("small", null, pct(gain(f) / f.put)) : null));

// 清單：開著「讓人跟單」的人，加上我還在跟、但對方已經關掉的
function entries(R) {
  const leads = R.leads || [], seen = new Set(leads.map(x => x.uid));
  return leads.concat(R.copy.follows.filter(f => !seen.has(f.uid)).map(f => ({ uid: f.uid, nick: f.nick, gone: true })));
}

export function openFund(uid) { UI.bankLeft = "fund"; UI.bankPV = "fund"; UI.bankFund = uid; UI.bankFundOpen = true; rerender(); }

// 持倉頁下面那一塊：我跟的帶單。只寫市值、投入、損益（我的帳戶和帶單者的淨值不一樣，寫股數會對不起來）
export function fundHold(v) {
  if (!fundOn(v)) return null;
  const R = copyNeed().r, fs = R && R.copy ? R.copy.follows : null;
  if (!fs || !fs.length) return null;
  return h("div", { class: "bank-book holdings bank-cp-fundhold", role: "table" },
    h("div", { class: "bank-bh", role: "row" }, ["帶單", "市值", "投入", "損益"].map(t => h("span", { role: "columnheader" }, t))),
    fs.map(f => h("button", { type: "button", class: "bank-row holdings", role: "row", onClick: () => openFund(f.uid) },
      h("span", null, h("b", null, f.nick), f.rd ? h("small", null, "贖回中") : f.end ? h("small", null, "正在結束") : null),
      h("span", { class: "bank-tab-num" }, fmt(worth(f))), h("span", { class: "bank-tab-num" }, fmt(f.put)), plCell(f))));
}

function listPanel(kit, R, sel) {
  const mine = new Map(R.copy.follows.map(f => [f.uid, f])), list = entries(R);
  const row = x => {
    const f = mine.get(x.uid), nav = navLast(x);
    return h("button", { type: "button", class: "bank-row bank-cp-fund" + (sel === x.uid ? " on" : ""), role: "row", "aria-current": sel === x.uid ? "true" : null, onClick: () => { UI.bankFund = x.uid; UI.bankFundOpen = true; rerender(); } },
      h("span", null, h("b", null, x.nick), f ? h("i", { class: "bank-mk" }, "持有") : null, h("small", null, x.gone ? "已經不讓人跟" : [sinceText(x), `${fmt(x.followers)} 人跟`].filter(Boolean).join("・"))),
      h("span", { class: "bank-tab-num" }, h("b", null, nav == null ? "—" : nav.toFixed(1))),
      h("span", { class: "bank-tab-num" }, h("span", { class: "bank-chg " + tone(x.ret30) }, pct(x.ret30))),
      h("span", { class: "bank-tab-num" }, ddText(x.dd)));
  };
  return kit.panel("帶單", "照名字排・淨值開帳那天算 100",
    list.length ? h("div", { class: "bank-book bank-cp-funds", role: "table" }, h("div", { class: "bank-bh", role: "row" }, ["帶單者", "淨值", "近 30 天", "最大回檔"].map(t => h("span", { role: "columnheader" }, t))), list.map(row))
      : h("p", { class: "bank-empty-dark" }, "現在還沒有人開「讓人跟單」。要當第壹位，到「跟單」頁籤的「我帶單」。"),
    h("p", { class: "bank-meta sm" }, `最多同時持有 ${R.copy.cfg.maxFollow} 位。賺到創新高的部分抽 ${R.copy.cfg.feePct}% 給帶單者。`));
}

// 我在這位身上的持有
function myBox(f) {
  const cell = (k, v, cls) => h("div", { class: "bank-cp-stat" }, h("span", null, k), h("b", { class: cls || null }, v));
  return h("div", { class: "bank-cp-mine" },
    h("p", { class: "bank-cp-minehead" }, h("b", null, "我的持有"), f.k > 1 ? h("small", { class: "bank-cp-mult" }, `${f.k} 倍做多`) : null, f.end ? h("small", { class: "bank-cp-ending" }, "正在結束，等開盤賣完") : null),
    h("div", { class: "bank-cp-stats" }, cell("市值", fmt(worth(f))), cell("投入", fmt(f.put)), cell("損益", `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`, tone(gain(f)))),
    rdNote(f));
}

function detailPanel(kit, v, R, x, back) {
  const cfg = R.copy.cfg, f = R.copy.follows.find(y => y.uid === x.uid), nav = navLast(x), full = !f && R.copy.follows.length >= cfg.maxFollow;
  const buy = () => (f ? amountPop(kit, `再買 ${f.nick} 的帶單`, `你手上有 ${fmt(v.cash)} 籌碼。`, Math.max(0, v.cash), "買", n => send({ op: "add", uid: f.uid, amt: n })) : followForm(kit, v, cfg, x));
  return kit.panel(x.nick, x.gone ? "已經不讓人跟" : `${fmt(x.followers)} 人在跟`,
    nav == null && !back ? null : h("div", { class: "bank-quote bank-cp-quote" }, nav == null ? null : [h("b", { class: "bank-num big" }, nav.toFixed(1)), h("span", { class: "bank-chg " + tone(x.ret30) }, `近 30 天 ${pct(x.ret30)}`)],
      back ? btn("← 清單", () => { UI.bankFundOpen = false; rerender(); }, "bank-btn small bank-cp-back") : null),
    h("div", { class: "bank-cp-acts" }, btn("買", buy, "bank-btn gold", { disabled: x.gone || full || (f && (f.end || f.rd)) ? true : null }),
      btn("賣", () => sellPop(kit, f, cfg), "bank-btn", { disabled: !f || f.end || f.rd ? true : null })),
    full ? h("p", { class: "bank-why" }, `你已經持有 ${cfg.maxFollow} 位，全部賣掉壹位才能再買別人。`) : null,
    f ? myBox(f) : null,
    x.gone ? null : navChart(x),
    x.gone ? null : detailBody(x),
    h("p", { class: "bank-hint" }, `買進的錢進你自己的跟單帳戶，照帶單者的比例買賣，所以你的報酬跟淨值不會壹模壹樣。不能放空。`));
}

// 整個「帶單」畫面。top：最上面那排切換鈕（電腦放左欄上面，手機放最上面）
export function fundPane(v, kit, phone, top) {
  const C = copyNeed(), R = C.r;
  const wrap = (...kids) => h("div", { class: "bank-cols stocks" + (phone ? " phone" : ""), dataset: { pv: "fund", trade: "spot" } }, ...kids);
  if (!R || !R.copy || !R.leads) {
    const msg = kit.panel("帶單", "", h("p", { class: "bank-empty-dark" }, C.err || "正在拿帶單資料……"), C.err ? h("div", { class: "bank-cp-acts" }, btn("再試壹次", () => { C.at = 0; C.err = null; rerender(); }, "bank-btn gold")) : null);
    return wrap(phone ? [top, msg] : [h("div", { class: "bank-leftcol" }, top, msg), h("div", { class: "bank-stack" })]);
  }
  const list = entries(R), pick = list.find(x => x.uid === UI.bankFund);
  if (phone) return wrap(top, pick && UI.bankFundOpen ? h("div", { class: "bank-stack" }, detailPanel(kit, v, R, pick, true)) : listPanel(kit, R, null));
  const x = pick || list[0];
  return wrap(h("div", { class: "bank-leftcol" }, top, listPanel(kit, R, x && x.uid)), h("div", { class: "bank-stack" }, x ? detailPanel(kit, v, R, x, false) : null));
}
