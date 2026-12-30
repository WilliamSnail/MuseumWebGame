// 「存貸與館債」電腦版（翊文 12-10 照參考圖）：頁名那一條右邊放生息資產合計和信用；三個分頁各是兩欄卡。手機直拿：借款、館債用同樣的卡排成壹欄；存款是 savePhone（翊文 12-11 照手機參考圖）。
// 清單類的卡（定存、欠的錢、我持有的）直接用原本那三個畫法的右半邊，這裡只畫左邊的操作卡。
// 不 import ui_bank.js（不准繞圈）：面板、確認框、送出和原本的畫法由 ui_bank.js 傳進來（kit）。
import { UI, btn, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { keyBeep } from "../../fx/bank_sfx.js";
import { bankChip, bankName } from "./bank_mark.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n));
// 活存的利息：昨天（最近壹次 05:00 發的活存利息）和累計（開戶以來，含定存）。12-12 以前把累計寫成「昨天利息」。還沒記到昨天的先寫「—」
export const lastInt = s => ["昨天利息 ", h("b", { class: s.last > 0 ? "up" : "" }, s.last == null ? "—" : sign(s.last))];
export const allInt = s => h("p", { class: "bank-meta" }, "累計利息 ", h("b", { class: s.earned > 0 ? "up" : "" }, sign(s.earned)), "（開戶以來，含定存）");
export const INT_HINT = "利息由佩佩銀行付。銀行的準備金不夠的時候，利息會少給或停發，銀行通知會說。";
const pctText = p => `${+(p * 100).toFixed(3)}%`;
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const sum = (list, k) => (list || []).reduce((a, x) => a + (x[k] || 0), 0);

// 卡片最下面那排主要動作：壹顆，或存入／領回這種壹對
function mainActs(...btns) { btns.forEach(b => b.classList.add("main-act")); return h("div", { class: "bank-sw-acts" + (btns.length === 1 ? " one" : "") }, btns); }

export const isWide = () => window.innerWidth >= 761 && window.innerHeight >= 501;

export function saveHead(v) {
  const c = v.stocks && v.stocks.credit, s = v.save;
  const total = (s ? s.save + sum(s.terms, "amt") : 0) + ((v.bonds && v.bonds.issue && v.bonds.issue.mine) || 0);
  return h("div", { class: "bank-fx-head" }, h("p", null, h("span", null, "生息資產合計"), h("b", null, fmt(total))), c ? h("i", null, `信用 ${c.level} 級・信用點 ${c.pts}`) : null);
}

// 一欄金額：直接打，下面幾顆快選；改了只重算按鈕（不整頁重畫）
function amount(key, label, chips, sync) {
  const inp = h("input", { type: "number", inputmode: "numeric", class: "bank-in", min: "0", step: "1", value: UI[key] ? String(UI[key]) : "", placeholder: "0", "aria-label": label,
    onInput: e => { UI[key] = e.target.value === "" ? 0 : Math.max(0, Math.floor(Number(e.target.value))); sync(); },
    onKeydown: e => { if (/^[0-9]$/.test(e.key) || e.key === "Backspace") keyBeep(); } });
  const set = n => { UI[key] = n; inp.value = String(n); sync(); };
  return [h("label", { class: "bank-sw-amt" }, h("span", null, label), inp),
    chips.length ? h("div", { class: "bank-sw-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bk-chip", onClick: () => set(n) }, t))) : null];
}
// 活存餘額：電腦和手機同壹張金屬卡面（12-24）
const balance = n => h("div", { class: "bank-plate bal" }, bankName(), bankChip(), h("span", null, "目前活存餘額"), h("b", null, fmt(n)));
const stat = (label, value, note) => h("div", { class: "bank-sw-stat" }, h("span", null, label, note || null), h("b", null, value));

function depositCard(v, kit) {
  const s = v.save, amt = () => UI.saveAmt || 0;
  const put = btn("存入活存", () => kit.bankDo("bank", { op: "put", amt: amt() }), "bank-btn gold"), take = btn("領回錢包", () => kit.bankDo("bank", { op: "take", amt: amt() }), "bank-btn"), why = h("p", { class: "bank-why", role: "status" });
  const sync = () => {
    const n = amt();
    put.disabled = !(n >= s.min && n <= v.cash); take.disabled = !(n >= 1 && n <= s.save);
    why.textContent = n && put.disabled && take.disabled ? (n < s.min ? `最少存 ${fmt(s.min)}。` : "超過手上的籌碼和活存。") : "";
  };
  const chips = s.quick.map(n => [wan(n), n]).concat([["籌碼全部", Math.max(0, Math.floor(v.cash))], ["活存全部", s.save]]);
  const card = kit.panel("活期存款", "隨時可以領，每天 05:00 給利息",
    balance(s.save),
    h("p", { class: "bank-meta" }, "利率 ", h("b", null, `${pctText(s.savePct)}／天`), "　", lastInt(s)), allInt(s),
    amount("saveAmt", "操作金額（籌碼）", chips, sync),
    mainActs(put, take), why,
    h("p", { class: "bank-hint" }, INT_HINT));
  sync();
  return card;
}

function borrowCard(v, kit) {
  const l = v.loan;
  if (UI.loanAmt == null) UI.loanAmt = Math.max(0, Math.min(1000000, l.left));
  const amt = () => UI.loanAmt || 0;
  const go = btn("確認借款入帳", () => {
    const n = amt();
    kit.confirmTrade("確認借款", [["借", fmt(n)], ["利息", pctText(l.pct)], ["期限", `${l.days} 天內還`, "warn"]], "確認借款", () => kit.bankDo("borrow", { amt: n === l.left ? "max" : n }));
  }, "bank-btn gold");
  const why = h("p", { class: "bank-why", role: "status" });
  const sync = () => {
    const n = amt(), t = l.why || (l.left < l.min ? "額度用完了，先還掉壹些。" : n && n < l.min ? `最少借 ${fmt(l.min)}。` : n > l.left ? `最多還能借 ${fmt(l.left)}。` : "");
    why.textContent = t; go.disabled = !!t || !n;
  };
  const chips = l.why ? [] : l.quick.filter(q => q <= l.left).map(q => [wan(q), q]).concat(l.left >= l.min ? [["借滿", l.left]] : []);
  const card = kit.panel("申請博物館借款", `${l.days} 天內還，利息 ${pctText(l.pct)}`,
    stat("還可以借", fmt(l.left), h("small", null, `上限 ${fmt(l.limit)}`)),
    amount("loanAmt", "申請借款金額", chips, sync),
    mainActs(go), why,
    h("p", { class: "bank-hint" }, "借的錢從佩佩銀行出，到期沒還會被直接扣；借款利息比存款、館債都高。"));
  sync();
  return card;
}

function bondCard(v, kit) {
  const b = v.bonds, i = b.issue, used = 1 - i.left / i.cap, picks = [100000, 500000];
  const amt = picks.includes(UI.bondAmt) ? UI.bondAmt : picks[0];
  const no = i.young || v.cash < amt || i.left < amt;
  return kit.panel(i.name, `每週一期，到 ${i.due}`,
    h("p", { class: "bank-line" }, i.line),
    h("p", { class: "bank-meta" }, "這期利率 ", h("b", null, `${pctText(i.pct)}／週`), "　莊家", h("b", null, b.state || "健康")),
    h("div", { class: "bank-meter", role: "img", "aria-label": `已發 ${(used * 100).toFixed(0)}%` }, h("i", { style: { width: used * 100 + "%" } })),
    h("p", { class: "bank-meta" }, `還剩 ${fmt(i.left)} ／ 一共 ${fmt(i.cap)}`),
    stat("申購館債金額", fmt(amt)),
    h("div", { class: "bank-sw-chips" }, picks.map(n => h("button", { type: "button", class: "bk-chip" + (n === amt ? " on" : ""), "aria-pressed": String(n === amt), onClick: () => { UI.bondAmt = n; rerender(); } }, wan(n)))),
    mainActs(btn("立即申購館債", () => kit.bankDo("bank", { op: "bond", amt }), "bank-btn gold", { disabled: no ? true : null })),
    i.young ? h("p", { class: "bank-why" }, `帳號開了 3 天以上才能買（還要 ${i.young} 天）。`) : v.cash < amt ? h("p", { class: "bank-why" }, "籌碼不夠。") : null,
    h("p", { class: "bank-hint" }, "到期還本金加利息；" + (b.window ? "現在簽收窗口開著，可以到右邊「我持有的」提早贖回。" : "平常不能提早贖回、不能轉讓（簽收窗口開著的時候才可以）。")));
}

const cols = (left, right) => h("div", { class: "bank-cols bank-sw" }, h("div", { class: "bank-stack" }, left), h("div", { class: "bank-stack" }, right));

export function saveWide(v, kit) {
  const s = v.save, old = kit.savePane(v), terms = old.children[1];
  terms.querySelector(".bank-ph").after(stat("目前定存總額", fmt(sum(s.terms, "amt")), h("small", null, `${s.terms.length}／${s.termMax} 筆進行中・到期那天 +2 信用點`)));
  return cols(depositCard(v, kit), terms);
}
// 手機的存款：兩張小卡。按鈕直接拿 ui_bank.js 原本那兩張卡上的（按了做的事不變），這裡只重排
export function savePhone(v, kit) {
  const s = v.save, [liquid, terms] = kit.savePane(v).children, [put, take] = liquid.querySelectorAll(".bank-acts .btn");
  put.textContent = "存入"; take.textContent = "領回錢包";
  const rows = [...terms.querySelectorAll('[role="row"]:not(.empty)')].filter(r => r.querySelector(".btn"));
  const add = terms.querySelector('[role="row"].empty .btn');
  if (add) add.textContent = `開立新定存（${wan(s.termMin)}起）`;
  return h("div", { class: "bank-cols bank-sw" },
    kit.panel("活期存款", `${pctText(s.savePct)}／天`,
      balance(s.save),
      h("p", { class: "bank-meta" }, lastInt(s), "・每天 05:00 給"), allInt(s),
      mainActs(put, take)),
    kit.panel("定期存款（到期 +2 信用點）", fmt(sum(s.terms, "amt")),
      rows.length ? h("div", { class: "bank-sw-terms", role: "table" }, rows) : h("p", { class: "bank-meta" }, "目前沒有定存。3 天 1%、7 天 3%（隨景氣加減）。"),
      add ? mainActs(add) : h("div", { class: "bank-sw-acts one" }, h("p", { class: "bank-meta" }, `定存最多 ${s.termMax} 筆，都開滿了。`))));
}
export function loanWide(v, kit) {
  const c = v.stocks && v.stocks.credit, old = kit.loanPane(v);
  const credit = c ? kit.creditPanel(c) : null, debts = [...old.children[1].children];
  return cols(borrowCard(v, kit), isWide() ? [credit, ...debts] : [...debts, credit]);
}
export function bondWide(v, kit) {
  if (!v.bonds) return kit.bondPane(v);
  return cols(bondCard(v, kit), kit.bondPane(v).children[1]);
}
