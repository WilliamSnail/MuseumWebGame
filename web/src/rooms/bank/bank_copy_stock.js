// 股票頁的帶單（帶單基金做法乙，docs/規劃/經濟/帶單基金規劃.md 4.1～4.3；翊文 12-06「跟股票排在同一張清單」）：
// 開放跟單的帶單者各佔股票清單裡的一列（一組「帶單」），點一列在右邊開帶單明細；畫面像基金，裡面還是各人的跟單帳戶。
// 不排名次、不寫股數。資料和動作跟銀行「跟單」頁籤是同一份（bank_copy.js 的 casinoCopy）。
// 不 import ui_bank.js（不准繞圈）：面板、數字欄由 ui_bank.js 傳進來（kit）。
import { rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { NUM } from "../../../../shared/core/config.js";
import { amountPop, copyNeed, detailBody, followForm, navChart, navLast, rdNote, send, sellPop, sinceText } from "./bank_copy.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const pct = v => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1)}%`);

// 股票頁要不要有帶單：跟單開著、登入了、不是在帶單帳戶裡（帶單帳戶不能跟別人）
export const fundOn = v => !!(NUM.casino.copy.on && NET && NET.loggedIn && !v.lead && !v.demo);

const worth = f => (f.net != null ? f.net : f.eq); // 市值＝帳戶值扣掉欠的抽成
const gain = f => worth(f) - f.put;
const plCell = f => h("span", { class: "bank-tab-num" }, h("span", { class: "bank-pl " + tone(gain(f)) }, h("b", null, `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`), f.put > 0 ? h("small", null, pct(gain(f) / f.put)) : null));

// 清單：開著「讓人跟單」的人，加上我還在跟、但對方已經關掉的。資料還沒回來（或沒有人）回 null
export function fundList(v) {
  if (!fundOn(v)) return null;
  const R = copyNeed().r;
  if (!R || !R.copy || !R.leads) return null;
  const seen = new Set(R.leads.map(x => x.uid));
  const list = R.leads.concat(R.copy.follows.filter(f => !seen.has(f.uid)).map(f => ({ uid: f.uid, nick: f.nick, gone: true })));
  return list.length ? { R, list, mine: new Map(R.copy.follows.map(f => [f.uid, f])) } : null;
}
export const fundPicked = F => (F && UI.bankFund ? F.list.find(x => x.uid === UI.bankFund) || null : null);
export function openFund(uid) { UI.bankLeft = "market"; UI.bankPV = "trade"; UI.bankFund = uid; rerender(); }

// 今天漲跌：淨值線最後兩點。只有壹點就不寫
const dayChg = x => { const n = x.nav || []; return n.length >= 2 && +n[n.length - 2][1] > 0 ? +n[n.length - 1][1] / +n[n.length - 2][1] - 1 : 0; };

// 行情表裡的壹組「帶單」（接在 ui_bank.js 的 stockRows 後面）：標頭可以收起，跟股票的組壹樣。upDown：ui_bank.js 的漲跌小牌
export function fundRows(F, o) {
  const held = F.list.filter(x => F.mine.has(x.uid)).length, rows = [];
  rows.push(h("button", { type: "button", class: "bank-grp bank-grp-btn" + (o.shut ? " shut" : ""), "aria-expanded": String(!o.shut), title: o.shut ? "點開這壹組" : "收起這壹組", onClick: o.toggle },
    h("i", { class: "bank-grp-arrow", "aria-hidden": "true" }, o.shut ? "▸" : "▾"), h("span", null, "帶單"),
    h("small", { class: "bank-grp-sum" }, `${F.list.length} 位${held ? `・持有 ${held} 位` : ""}${o.shut ? "・點開" : ""}`)));
  if (o.shut) return rows;
  for (const x of F.list) {
    const f = F.mine.get(x.uid), nav = navLast(x), on = x.uid === UI.bankFund;
    rows.push(h("button", { type: "button", class: "bank-row stock bank-cp-fund" + (on ? " on" : ""), role: "row", "aria-pressed": String(on), "aria-label": `${x.nick} 帶單`, onClick: () => { UI.bankFund = x.uid; UI.bankPV = "trade"; rerender(); } },
      h("span", null, h("b", null, x.nick), h("i", { class: "bank-mk bank-cp-tag" }, "帶單"), f && f.rd ? h("i", { class: "bank-stale-tag" }, "贖回中") : null,
        h("small", { class: "ln" }, x.gone ? "已經不讓人跟" : [sinceText(x), `${fmt(x.followers)} 人跟`].filter(Boolean).join("・"))),
      h("span", { class: "bank-tab-num" }, nav == null ? "—" : nav.toFixed(1), h("small", { class: "bank-usd-sm" }, "淨值")),
      o.upDown(x.gone ? 0 : dayChg(x), true),
      h("span", { class: "bank-tab-num" }, f ? fmt(worth(f)) : "—", f ? h("small", { class: "bank-usd-sm" }, "市值") : null)));
  }
  return rows;
}

// 持倉頁下面那一塊：我跟的帶單。只寫市值、投入、損益（我的帳戶和帶單者的淨值不一樣，寫股數會對不起來）
export function fundHold(v) {
  const F = fundList(v), fs = F && F.R.copy.follows;
  if (!fs || !fs.length) return null;
  return h("div", { class: "bank-book holdings bank-cp-fundhold", role: "table" },
    h("div", { class: "bank-bh", role: "row" }, ["帶單", "市值", "投入", "損益"].map(t => h("span", { role: "columnheader" }, t))),
    fs.map(f => h("button", { type: "button", class: "bank-row holdings", role: "row", onClick: () => openFund(f.uid) },
      h("span", null, h("b", null, f.nick), f.rd ? h("small", null, "贖回中") : f.end ? h("small", null, "正在結束") : null),
      h("span", { class: "bank-tab-num" }, fmt(worth(f))), h("span", { class: "bank-tab-num" }, fmt(f.put)), plCell(f))));
}

// 我在這位身上的持有
function myBox(f, maxMult) {
  const cell = (k, v, cls) => h("div", { class: "bank-cp-stat" }, h("span", null, k), h("b", { class: cls || null }, v));
  return h("div", { class: "bank-cp-mine" },
    h("p", { class: "bank-cp-minehead" }, h("b", null, "我的持有"), h("small", { class: "bank-cp-mult" }, f.k > 1 ? `${f.k} 倍做多` : "1 倍・照原樣跟"), f.end ? h("small", { class: "bank-cp-ending" }, "正在結束，等開盤賣完") : null),
    h("div", { class: "bank-cp-stats" }, cell("市值", fmt(worth(f))), cell("投入", fmt(f.put)), cell("損益", `${gain(f) > 0 ? "+" : gain(f) < 0 ? "−" : ""}${fmt(Math.abs(gain(f)))}`, tone(gain(f)))),
    maxMult > 1 ? h("p", { class: "bank-why" }, `倍數買進時就定了，再買照 ${Math.max(1, f.k || 1)} 倍加錢。要改成${f.k > 1 ? "別的倍數" : ` 2～${maxMult} 倍`}：全部賣掉，再買時選。`) : null,
    rdNote(f));
}

// 右邊的帶單明細（點清單裡的那壹列）。phone：多壹顆「← 行情」回清單
export function fundDetail(kit, v, F, x, phone) {
  const R = F.R, cfg = R.copy.cfg, f = F.mine.get(x.uid), nav = navLast(x), full = !f && R.copy.follows.length >= cfg.maxFollow;
  const buy = () => (f ? amountPop(kit, `再買 ${f.nick} 的帶單`, `你手上有 ${fmt(v.cash)} 籌碼。照你原來的 ${Math.max(1, f.k || 1)} 倍加錢。`, Math.max(0, v.cash), "買", n => send({ op: "add", uid: f.uid, amt: n })) : followForm(kit, v, cfg, x));
  return h("div", { class: "bank-stack" }, kit.panel(`${x.nick} 帶單`, x.gone ? "已經不讓人跟" : `${fmt(x.followers)} 人在跟`,
    nav == null && !phone ? null : h("div", { class: "bank-quote bank-cp-quote" }, nav == null ? null : [h("b", { class: "bank-num big" }, nav.toFixed(1)), h("small", { class: "bank-cur" }, "淨值"), h("span", { class: "bank-chg " + tone(x.ret30) }, `近 30 天 ${pct(x.ret30)}`)],
      phone ? btn("← 行情", () => { UI.bankPV = "market"; rerender(); }, "bank-btn small bank-cp-back") : null),
    h("div", { class: "bank-cp-acts" }, btn("買", buy, "bank-btn gold", { disabled: x.gone || full || (f && (f.end || f.rd)) ? true : null }),
      btn("賣", () => sellPop(kit, f, cfg), "bank-btn", { disabled: !f || f.end || f.rd ? true : null })),
    full ? h("p", { class: "bank-why" }, `你已經持有 ${cfg.maxFollow} 位，全部賣掉壹位才能再買別人。`) : null,
    f ? myBox(f, cfg.maxMult || 1) : null,
    x.gone ? null : navChart(x),
    x.gone ? null : detailBody(x),
    h("p", { class: "bank-hint" }, `買進的錢放在你自己的跟單帳戶，照帶單者的比例去市場買賣；帶單者只從你賺到創新高的部分抽 ${cfg.feePct}%。淨值不是買進價，所以你的報酬跟淨值不會壹模壹樣。不能放空。`)));
}
