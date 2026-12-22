// 股票頁的基金（併帳基金，docs/規劃/經濟/帶單併帳基金規劃.md；翊文 12-06「跟股票排在同一張清單」「帶單改成基金」）：
// 開放申購的經理人各佔股票清單裡的一列（一組「基金」），點一列在右邊開基金明細：小檔案、風險等級、淨值線、警語。自己管的那檔排最前面（12-22）。
// 不排名次、不寫股數。資料和動作跟銀行「基金」頁籤是同一份（bank_copy.js 的 casinoCopy）。
// 不 import ui_bank.js（不准繞圈）：面板、數字欄由 ui_bank.js 傳進來（kit）。
import { rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { NUM } from "../../../../shared/core/config.js";
import { copyNeed, dayChg, firstSub, fundSheet, navLast, openFundPage, ownFund, pendBox, sellPop, sinceText, stopPop, subForm } from "./bank_copy.js";
import { fundShort, holdsOf, pendOf, riskTag, fundWorth } from "./bank_fundinfo.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const pct = v => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1)}%`);

// 股票頁要不要有基金：基金開著、登入了、不是在基金帳戶裡（基金帳戶不能申購別人的基金）
export const fundOn = v => !!(NUM.casino.copy.on && NET && NET.loggedIn && !v.lead && !v.demo);

const gain = f => fundWorth(f) - f.put;
const plCell = f => h("span", { class: "bank-tab-num" }, h("span", { class: "bank-pl " + tone(gain(f)) }, h("b", null, `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`), f.put > 0 ? h("small", null, pct(gain(f) / f.put)) : null));

// 清單：自己管的排最前面，再來是開著「開放申購」的經理人，加上我還持有、但對方已經關掉的。資料還沒回來（或沒有人）回 null
export function fundList(v) {
  if (!fundOn(v)) return null;
  const R = copyNeed().r;
  if (!R || !R.copy || !R.leads) return null;
  const seen = new Set(R.leads.map(x => x.uid)), hs = holdsOf(R);
  const me = ownFund(R), list = (me ? [me] : []).concat(R.leads, hs.filter(f => !seen.has(f.uid)).map(f => ({ uid: f.uid, nick: f.nick, name: f.name, short: f.short, risk: f.risk, gone: true })));
  return list.length ? { R, list, mine: new Map(hs.map(f => [f.uid, f])) } : null;
}
export const fundPicked = F => (F && UI.bankFund ? F.list.find(x => x.uid === UI.bankFund) || null : null);
export function openFund(uid) { UI.bankLeft = "market"; UI.bankPV = "trade"; UI.bankFund = uid; rerender(); }

const pendTag = f => (f && pendOf(f).length ? h("i", { class: "bank-stale-tag" }, "排隊中") : null);

// 行情表裡的壹組「基金」（接在 ui_bank.js 的 stockRows 後面）：標頭可以收起，跟股票的組壹樣。upDown：ui_bank.js 的漲跌小牌
export function fundRows(F, o) {
  const held = F.list.filter(x => F.mine.has(x.uid)).length, own = F.list.some(x => x.own), rows = [];
  rows.push(h("button", { type: "button", class: "bank-grp bank-grp-btn" + (o.shut ? " shut" : ""), "aria-expanded": String(!o.shut), title: o.shut ? "點開這壹組" : "收起這壹組", onClick: o.toggle },
    h("i", { class: "bank-grp-arrow", "aria-hidden": "true" }, o.shut ? "▸" : "▾"), h("span", null, "基金"),
    h("small", { class: "bank-grp-sum" }, `${F.list.length} 檔${own ? "・我管 1 檔" : ""}${held ? `・持有 ${held} 檔` : ""}${o.shut ? "・點開" : ""}`)));
  if (o.shut) return rows;
  for (const x of F.list) {
    const f = F.mine.get(x.uid), nav = navLast(x) != null ? navLast(x) : f && f.nav != null ? +f.nav : null, on = x.uid === UI.bankFund;
    rows.push(h("button", { type: "button", class: "bank-row stock bank-cp-fund" + (x.own ? " own" : "") + (on ? " on" : ""), role: "row", "aria-pressed": String(on), "aria-label": `${fundShort(x)}`, onClick: () => { UI.bankFund = x.uid; UI.bankPV = "trade"; rerender(); } },
      h("span", null, h("b", null, fundShort(x)), x.own ? h("i", { class: "bank-stale-tag" }, "我管") : [riskTag(x), pendTag(f)],
        h("small", { class: "ln" }, x.gone ? "已經不開放申購" : [sinceText(x), `${fmt(x.followers)} 人持有`].filter(Boolean).join("・"))),
      h("span", { class: "bank-tab-num" }, nav == null ? "—" : nav.toFixed(1), h("small", { class: "bank-usd-sm" }, "淨值")),
      o.upDown(x.gone ? 0 : dayChg(x), true),
      h("span", { class: "bank-tab-num" }, f ? fmt(fundWorth(f)) : x.own ? fmt(x.value) : "—", f || x.own ? h("small", { class: "bank-usd-sm" }, "市值") : null)));
  }
  return rows;
}

// 持倉頁下面那一塊：我持有的基金。寫市值、申購總額、損益
export function fundHold(v) {
  const F = fundList(v), fs = F && holdsOf(F.R);
  if (!fs || !fs.length) return null;
  return h("div", { class: "bank-book holdings bank-cp-fundhold", role: "table" },
    h("div", { class: "bank-bh", role: "row" }, ["基金", "市值", "申購總額", "損益"].map(t => h("span", { role: "columnheader" }, t))),
    fs.map(f => h("button", { type: "button", class: "bank-row holdings", role: "row", onClick: () => openFund(f.uid) },
      h("span", null, h("b", null, fundShort(f)), pendOf(f).length ? h("small", null, "排隊中") : f.end ? h("small", null, "正在結束") : null),
      h("span", { class: "bank-tab-num" }, fmt(fundWorth(f))), h("span", { class: "bank-tab-num" }, fmt(f.put)), plCell(f))));
}

// 我在這檔基金的持有：單位、淨值、市值、損益
function myBox(f) {
  const cell = (k, v, cls) => h("div", { class: "bank-cp-stat" }, h("span", null, k), h("b", { class: cls || null }, v));
  return h("div", { class: "bank-cp-mine" },
    h("p", { class: "bank-cp-minehead" }, h("b", null, "我的持有"), f.end ? h("small", { class: "bank-cp-ending" }, "正在結束，等開盤賣完") : null),
    h("div", { class: "bank-cp-stats" }, cell("單位", f.units == null ? "—" : Number(f.units).toLocaleString("en-US", { maximumFractionDigits: 2 })), cell("淨值", f.nav != null ? (+f.nav).toFixed(2) : "—"), cell("市值", fmt(fundWorth(f))), cell("損益", `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`, tone(gain(f)))),
    pendBox(f));
}

// 右邊的基金明細（點清單裡的那壹列）。phone：多壹顆「← 行情」回清單
export function fundDetail(kit, v, F, x, phone) {
  const R = F.R, cfg = R.copy.cfg, f = F.mine.get(x.uid), nav = navLast(x) != null ? navLast(x) : f && f.nav != null ? +f.nav : null, full = !f && cfg.maxFollow && holdsOf(R).length >= cfg.maxFollow;
  const buy = () => subForm(kit, v, cfg, f || x, f || null);
  return h("div", { class: "bank-stack" }, kit.panel(fundShort(x), x.gone ? "已經不開放申購" : `${fmt(x.followers)} 人持有`,
    nav == null && !phone ? null : h("div", { class: "bank-quote bank-cp-quote" }, nav == null ? null : [h("b", { class: "bank-num big" }, nav.toFixed(1)), h("small", { class: "bank-cur" }, "淨值"), riskTag(x), h("span", { class: "bank-chg " + tone(x.ret30) }, `近 30 天 ${pct(x.ret30)}`)],
      phone ? btn("← 行情", () => { UI.bankPV = "market"; rerender(); }, "bank-btn small bank-cp-back") : null),
    x.own ? h("div", { class: "bank-cp-acts" }, btn("去管理這檔 →", () => openFundPage("me"), "bank-btn gold")) : h("div", { class: "bank-cp-acts" }, btn(f ? "再申購" : "申購", buy, "bank-btn gold", { disabled: x.gone || full || (f && f.end) ? true : null }),
      btn("贖回", () => sellPop(kit, f, cfg), "bank-btn", { disabled: !f || f.end || !((f.units || 0) > 0) ? true : null }),
      f ? btn("停損", () => stopPop(kit, f), "bank-btn", { disabled: f.end ? true : null }) : null),
    full ? h("p", { class: "bank-why" }, `你已經持有 ${cfg.maxFollow} 檔，全部贖回壹檔才能再申購別檔。`) : null,
    f ? myBox(f) : null,
    x.gone ? null : fundSheet(x, cfg),
    x.own ? h("p", { class: "bank-hint" }, "這是你自己管的基金，館友看到的就是這樣。撥錢、開放申購在「基金」頁籤。") : h("p", { class: "bank-hint" }, `錢進同壹檔基金，淨值就是申購價；進出要付 ${(cfg.fund && cfg.fund.minFeePct != null ? cfg.fund.minFeePct : 0.1)}% 以上的進出費，要等基金持有的市場開盤才成交。經理人只從你賺到創新高的部分抽 ${cfg.feePct}% 績效費。${firstSub(f) ? "第壹次申購要勾「我已詳閱公開說明書」。" : ""}`)));
}
