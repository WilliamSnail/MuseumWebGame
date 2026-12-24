// 股票交易卡的排法（翊文 12-10 參考圖）：名字和漲跌在左、大字價錢在右；三張小卡；現股的股數壹行加「買進」「賣出」兩顆鈕。
// 不 import ui_bank.js（不准繞圈）：要算的字和送出的函式由呼叫的檔傳進來。
import { isKeyBeep, keyBeep } from "../../fx/bank_sfx.js";
import { btn, h } from "../../core/ui_dom.js";
import { isUsd } from "./bank_usd.js";

const fmt = n => Number(n || 0).toLocaleString("en-US");
// 真實行情的價（12-11 從 ui_bank.js 搬來：12-10 股票卡重排時 realBit 搬過來卻沒帶它，台股的股票頁整頁畫不出來）
const realPx = (n, mk) => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${mk === "tw" ? "元" : "美元"}`;
// 外面那支股票的代號和名字：行情清單、個股標題都用這壹份。代號包在 .bank-code，被切掉 ui:check 會報（翊文 12-22：「美股的代號在新界面看不到了」）
export const symBit = c => h("b", null, h("span", { class: "bank-code" }, c.sym), c.name && c.name !== c.sym ? ` ${c.name}` : null);
// 個股標題旁邊的代號：有真實價的、還沒開過盤只有代號的都寫；館內店沒有
export const codeTag = s => (s.real || s.code ? h("small", { class: "bank-sv-code" }, symBit(s.real || s.code)) : null);
// noSym：標題已經寫了代號，這裡就不再寫
export function realBit(s, noSym) {
  const r = s.real;
  if (!r) return null;
  const c = typeof r.chg === "number" ? r.chg : null;
  return h("span", { class: "bank-real" }, h("i", { class: "bank-realtag", title: "真實：外面那支股票現在的行情。遊戲價＝真實價 × 倍數，每分鐘跟著真實行情更新，漲跌幅壹樣。" }, "真實"), noSym ? null : symBit(r), r.px != null && !isUsd(s) ? h("span", null, realPx(r.px, s.market)) : null,
    c != null ? h("em", { class: c > 0 ? "up" : c < 0 ? "down" : "" }, `${c > 0 ? "▲" : c < 0 ? "▼" : "－"} ${(Math.abs(c) * 100).toFixed(1)}%`) : null);
}
export function stockHead(name, line, priceEl, chgEl, ...extra) {
  return h("header", { class: "bank-sv-head" }, h("div", { class: "bank-sv-name" }, h("b", null, name), chgEl), h("div", { class: "bank-sv-price" }, priceEl, extra),
    line ? h("p", { class: "bank-sv-line" }, line) : null);
}
// cards：[[標題, 值, 小字]]；沒有的給 null
export const statCards = cards => h("dl", { class: "bank-sv-cards" }, cards.filter(Boolean).map(([t, v, s]) => h("div", null, h("dt", null, t), h("dd", null, v, s ? h("small", null, s) : null))));
// 兩排小卡包成壹塊：寬的電腦併成壹條細的（次要的數字不要跟下單搶眼，翊文 12-24），其他大小照舊兩排
export const statStrip = (...rows) => h("div", { class: "bank-sv-stats" }, rows);
// 現股按股數：－ 股數 ＋、快捷、買進／賣出。o = { state（{ v, all }）, one（壹股約要多少，字）, cost（壹股約要多少，數字；寬的電腦寫合計）, maxBuy, maxSell, whyBuy, whySell（不能做的原因，能做給空字串）, buy(n), sell(n, sendN) }
export function quickTicket(o) {
  const st = o.state, top = Math.max(o.maxBuy, o.maxSell);
  if (st.v == null || st.v === "") st.v = top > 0 ? Math.min(10, top) : "";
  const n = () => (Number.isInteger(Number(st.v)) && Number(st.v) > 0 ? Number(st.v) : 0);
  const inp = h("input", { type: "number", inputmode: "numeric", class: "bank-sv-n", min: "1", step: "1", "aria-label": "股數", value: String(st.v),
    onInput: e => { st.v = e.target.value === "" ? "" : Math.floor(Number(e.target.value)); st.all = false; paint(true); },
    onKeydown: e => { if (isKeyBeep(e)) keyBeep(); } });
  const why = h("p", { class: "bank-why" }), sum = h("b");
  const buy = btn("▲ 買進", () => { if (n() && n() <= o.maxBuy) o.buy(n()); }, "bk-go main-act side-buy bank-sv-go");
  const sell = btn("▼ 賣出", () => { if (n() && n() <= o.maxSell) o.sell(n(), st.all && n() === o.maxSell ? "max" : n()); }, "bk-go main-act side-sell bank-sv-go");
  const paint = typing => {
    if (!typing) inp.value = String(st.v);
    const k = n();
    buy.disabled = !k || k > o.maxBuy; sell.disabled = !k || k > o.maxSell;
    sum.textContent = k ? `約 ${fmt(Math.ceil(k * o.cost))}` : "—";
    why.textContent = o.maxBuy < 1 ? o.whyBuy : k > o.maxBuy ? `最多只能買 ${fmt(o.maxBuy)} 股。` : "";
    why.hidden = !why.textContent;
  };
  const set = (v, all) => { st.v = Math.max(0, Math.min(top, v)) || ""; st.all = !!all; paint(); };
  const step = (d, label) => h("button", { type: "button", class: "bank-sv-step", "aria-label": label, disabled: top > 0 ? null : true, onClick: () => { keyBeep(); set(n() + d); } }, d > 0 ? "＋" : "－");
  const chip = (text, v, all) => h("button", { type: "button", class: "bk-chip", disabled: v > 0 && v <= top ? null : true, onClick: () => set(v, all) }, text);
  const box = h("div", { class: "bank-sv-ticket" },
    h("div", { class: "bank-sv-row" }, h("div", null, h("b", null, "交易股數"), h("small", null, o.one)), step(-1, "少壹股"), inp, step(1, "多壹股")),
    h("div", { class: "bank-sv-chips" }, chip("10", 10), chip("100", 100), chip("買滿", o.maxBuy), o.maxSell > 0 ? chip("全賣", o.maxSell, true) : null),
    h("div", { class: "bank-sv-sum" }, h("p", null, "買進合計（含費）", sum), h("p", null, "每股（含費）", h("b", null, `約 ${fmt(Math.ceil(o.cost))}`)), h("p", null, "最多買", h("b", null, `${fmt(o.maxBuy)} 股`)), h("p", null, "手上能賣", h("b", null, `${fmt(o.maxSell)} 股`))),
    why);
  box.children[1].before(h("div", { class: "bank-sv-acts" }, buy, sell)); // 買賣緊接在股數下面，手機第壹屏看得到；快捷在更下面
  paint();
  return box;
}
// 第二排小卡（翊文 12-11：集團股看得到的比較多，股票也多給壹些）：昨收、今天最高最低、成本損益、館內股的市值。只放伺服器給的數字推得出來的
export function quoteCards(s, money) {
  const live = (s.intraday || []).length > 1, ser = live ? s.intraday : (s.lastSession && s.lastSession.ser) || s.hist || [], when = live ? "今天" : "上壹場";
  const prev = s.prevClose > 0 ? s.prevClose : typeof s.chg === "number" && s.chg > -1 && s.price > 0 ? s.price / (1 + s.chg) : null;
  const gain = s.pnl, sign = gain > 0 ? "+" : gain < 0 ? "−" : "";
  return statCards([prev ? ["昨收", money(Math.round(prev * 100) / 100), null] : null,
    ser.length > 1 ? [when + "最高", money(Math.max(...ser)), null] : null, ser.length > 1 ? [when + "最低", money(Math.min(...ser)), null] : null,
    s.mine > 0 && s.avgCost > 0 ? ["平均成本", money(s.avgCost), gain != null ? `損益 ${sign}${money(Math.abs(gain))}` : null] : null,
    s.cap ? ["市值", fmt(s.cap), `股本 ${fmt(s.shares)} 股`] : null]);
}
