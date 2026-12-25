// 外匯保證金帳戶的畫面（決定 0179；規劃 docs/規劃/經濟/外匯槓桿用外幣規劃.md 第九節）：外匯「槓桿」頁上面的壹塊。
// 帳戶剩的錢、初始保證金、維持率、離強平多遠；四種錢的餘額，每種有「移入」「移出」；帳內換匯；壹句警語。
// 資料是 bankHall.fxm（沒有 ＝ 還沒開，外匯頁照舊）；動作是 casino act "fxm"（xfer、swap；開倉、平倉在 bank_fx.js）。
// 不 import ui_bank.js、bank_fx.js（不准繞圈）：面板、數字欄、送出由呼叫的檔傳進來（kit）。
import { closeOnOutside, miniLayer, rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { CAS_FXA_CURS } from "../../../../shared/stock/fxa_text.js";
import { money } from "./bank_fxa.js";
import { fxGameDay, fxStaleText } from "../../../../shared/stock/fx.js";

const fmt = n => (n == null ? "—" : Number(Math.floor(Number(n) || 0)).toLocaleString("en-US"));
const NAME = Object.assign({ TWD: "籌碼" }, Object.fromEntries(CAS_FXA_CURS.map(c => [c.id, c.name])));
const DP = Object.assign({ TWD: 0 }, Object.fromEntries(CAS_FXA_CURS.map(c => [c.id, c.dp])));
const STEP = { TWD: 100000, USD: 1000, JPY: 100000, EUR: 1000 };
export const fxmOn = v => !!(v && v.fxm && v.fxm.on);
export const fxmWarn = "一筆爆倉，會連帳戶裡其他錢壹起賠。";
const pctText = r => (r == null ? "沒有部位" : `${Math.round(r * 100)}%`);
const floorTo = (n, dp) => Math.floor(n * 10 ** dp + 1e-6) / 10 ** dp;

// 這種錢在帳戶裡值多少台幣（打折前）
export const worthOf = (M, c) => (c === "TWD" ? M.bal.TWD : M.bal[c] * (M.rate[c] || 0));

// 一個小視窗：標題、說明、body、按鈕。can() 回空字串才能按
function pop(title, sub, body, goText, can, go) {
  const m = miniLayer(title, sub);
  m.card.classList.add("bank-loan-pop");
  const why = h("p", { class: "bank-why" }), ok = btn(goText, () => { if (!can()) { m.close(); go(); } }, "big bank-btn gold", { disabled: true });
  const sync = () => { const t = can(); why.textContent = t || ""; ok.disabled = !!t; };
  m.card.append(...body(sync, m), why, h("div", { class: "bank-acts" }, ok, btn("取消", () => m.close(), "big bank-btn")));
  sync(); closeOnOutside(m);
  return m;
}
// 移入、移出：錢包（外幣是外資帳戶）↔ 保證金帳戶
function xferPop(kit, v, M, dir, cur) {
  const into = dir === "in", dp = DP[cur], A = v.fxa;
  const have = into ? (cur === "TWD" ? v.cash : ((A && A.curs) || []).find(x => x.id === cur)?.bal || 0)
    : Math.min(Math.max(0, M.bal[cur] - ((M.reserved || {})[cur] || 0)), cur === "TWD" ? M.free : M.free / ((M.rate[cur] || 1) * M.haircut)); // 移出：只能拿「可以動的」那一份
  const max = Math.max(0, floorTo(have, dp));
  let amt = "";
  const num = () => Number(amt) || 0;
  const stale = !into && cur !== "TWD" && !!(M.stale && M.stale[cur]);
  const can = () => (stale ? fxStaleText(fxGameDay(Date.now()), "匯率過期，外幣暫時不能移出。", "移出") : !(num() > 0) ? "先填金額。" : num() > max ? `最多 ${money(cur, max)}。` : "");
  const sub = into ? (cur === "TWD" ? "從你的籌碼搬進來；搬進來的錢拿去當保證金。" : `從外資帳戶搬進來；外幣當擔保品打 ${Math.round(M.haircut * 100)} 折。`)
    : `搬回你的${cur === "TWD" ? "籌碼" : "外資帳戶"}；只能搬「可以動的錢」${money("TWD", M.free)}以內，不然會被強平。`;
  pop(`${into ? "移入" : "移出"}${NAME[cur]}`, sub, sync => [
    kit.numField(`${NAME[cur]}（${cur === "TWD" ? "籌碼" : "主要單位"}）`, "", x => { amt = x; sync(); }, { min: 0, step: STEP[cur] }),
    h("p", { class: "bank-hint" }, `${into ? "可以搬進來" : "可以搬出去"}：${money(cur, max)}`)], into ? "移入" : "移出", can,
  () => kit.bankDo("fxm", { op: "xfer", dir, cur, amt: floorTo(num(), dp) }));
}

// 帳內換匯：排隊，用下一個新價成交，收價差
function swapPop(kit, M) {
  const st = { from: "TWD", to: "USD", amt: "" };
  const spread = (a, b) => (M.swapSpread && (M.swapSpread[`${a}-${b}`] != null ? M.swapSpread[`${a}-${b}`] : M.swapSpread[`${b}-${a}`])) || 0;
  const m = miniLayer("帳內換匯", "帳戶裡的錢換成別種幣；按下去排隊，下一分鐘的新價成交。");
  m.card.classList.add("bank-loan-pop");
  const body = h("div", null), why = h("p", { class: "bank-why" });
  const ok = btn("排隊換匯", () => { if (!can()) { m.close(); kit.bankDo("fxm", { op: "swap", from: st.from, to: st.to, amt: floorTo(Number(st.amt), DP[st.from]) }); } }, "big bank-btn gold", { disabled: true });
  const have = () => M.bal[st.from] || 0, can = () => (st.from === st.to ? "兩邊要不壹樣。" : !(Number(st.amt) > 0) ? "先填金額。" : Number(st.amt) > have() ? `最多 ${money(st.from, have())}。` : "");
  const paint = () => {
    const t = can(); why.textContent = t || ""; ok.disabled = !!t;
    const sp = spread(st.from, st.to);
    note.textContent = `帳戶裡的${NAME[st.from]}：${money(st.from, have())}。換匯價差 ${sp}%（算在拿到的錢裡）。`;
  };
  const note = h("p", { class: "bank-hint" });
  const row = (label, key, other) => h("div", { class: "bank-fxa-side" }, h("span", null, label), h("div", { role: "group", "aria-label": label },
    M.cur.map(c => h("button", { type: "button", class: "bk-chip" + (c === st[key] ? " on" : ""), "aria-pressed": String(c === st[key]), onClick: ev => {
      if (c === st[other]) st[other] = st[key];
      st[key] = c; st.amt = ""; body.replaceChildren(...draw()); paint(); ev.stopPropagation();
    } }, NAME[c]))));
  const draw = () => [h("div", { class: "bank-fxa-sides" }, row("付出", "from", "to"), row("換成", "to", "from")),
    kit.numField(`付出多少${NAME[st.from]}`, "", x => { st.amt = x; paint(); }, { min: 0, step: STEP[st.from] }), note];
  body.replaceChildren(...draw());
  m.card.append(body, why, h("div", { class: "bank-acts" }, ok, btn("取消", () => m.close(), "big bank-btn")));
  paint(); closeOnOutside(m);
}

// 一眼看到的：帳戶剩的錢、初始保證金、維持率、離強平多遠
function summary(M) {
  const warn = M.danger === "warn", r = M.ratio, w = r == null ? 100 : Math.max(2, Math.min(100, r / 2 * 100)), forceX = 15; // 刻度 0～200%；強平線在初始保證金的 30%
  const gap = Math.max(0, M.equity - M.forceAt);
  return h("div", { class: "bank-fxm-sum" + (warn ? " warn" : "") },
    h("p", { class: "bank-fxm-eq" }, h("span", null, "帳戶剩的錢"), h("b", null, fmt(M.equity)), h("em", null, "籌碼")),
    h("dl", null,
      h("div", null, h("dt", null, "初始保證金"), h("dd", null, fmt(M.im))),
      h("div", { class: warn ? "warn" : null }, h("dt", null, "維持率"), h("dd", null, pctText(r))),
      h("div", null, h("dt", null, "可以動的錢"), h("dd", null, fmt(M.free)))),
    h("div", { class: "bank-fxm-meter", role: "meter", "aria-valuenow": String(r == null ? 0 : Math.round(r * 100)), "aria-valuemin": "0", "aria-valuemax": "200", "aria-label": "維持率" },
      h("s", { style: `width:${w}%` }), h("i", { style: `left:${forceX}%`, title: "強平線" })),
    h("p", { class: "bank-fxm-gap" }, r == null ? "沒有部位，不會被強平。" : warn ? `快被強平了：離強平線只剩 ${fmt(gap)}。` : `離強平線還有 ${fmt(gap)}（強平線 ${fmt(M.forceAt)}，掉到那裡就開始強平）。`));
}
function curCard(kit, v, M, c) {
  const stale = c !== "TWD" && !!(M.stale && M.stale[c]), bal = M.bal[c] || 0, worth = Math.floor(worthOf(M, c)), cut = c === "TWD" ? worth : Math.floor(worth * M.haircut);
  return h("article", { class: "bank-fxm-cur" + (bal > 0 ? "" : " none") },
    h("header", null, h("b", null, NAME[c])),
    h("p", { class: "bank-fxm-bal" }, money(c, bal)),
    (M.reserved && M.reserved[c] > 0) ? h("p", { class: "bank-fxm-worth" }, h("span", null, `另外 ${money(c, M.reserved[c])} 鎖在排隊的單裡`)) : null,
    h("p", { class: "bank-fxm-worth" }, c === "TWD" ? h("span", null, "擔保品 100%") : [h("span", null, `約 ${fmt(worth)} 籌碼`), h("span", null, `打 ${Math.round(M.haircut * 100)} 折 ${fmt(cut)}`)]),
    stale ? h("p", { class: "bank-fxm-worth" }, h("span", null, fxStaleText(fxGameDay(Date.now()), "匯率過期，暫時不能移出", "移出"))) : null,
    h("div", { class: "bank-fxa-acts" }, btn("移入", () => xferPop(kit, v, M, "in", c), "bank-btn gold"), btn("移出", () => xferPop(kit, v, M, "out", c), "bank-btn", { disabled: bal > 0 && M.free > 0 && !stale ? null : true })));
}

// 外匯「槓桿」頁最上面那一塊
export function fxmPanel(kit, v, M, phone) {
  const sw = M.swaps || [];
  return kit.panel("外匯保證金帳戶", `擔保品 ${fmt(M.collateral)}・浮動賺賠 ${M.unreal > 0 ? "+" : M.unreal < 0 ? "−" : ""}${fmt(Math.abs(M.unreal))}`,
    h("p", { class: "bank-fxm-warnline", role: "note" }, h("b", null, "小心："), fxmWarn),
    summary(M),
    h("div", { class: "bank-fxm-curs" + (phone ? " phone" : "") }, M.cur.map(c => curCard(kit, v, M, c))),
    h("div", { class: "bank-fxm-foot" },
      btn("帳內換匯", () => swapPop(kit, M), "bank-btn"),
      sw.length ? h("span", { class: "bank-fxm-swaps" }, `換匯排隊中：${sw.map(x => `${money(x.from, x.amt)} → ${NAME[x.to]}`).join("、")}`) : null),
    M.legacy > 0 ? h("p", { class: "bank-hint" }, `還有 ${M.legacy} 張舊的外匯單，照舊規則算到結束為止，列在最下面的「舊單」。新開的單都走保證金帳戶。`) : null,
    (M.notes || []).length ? h("ul", { class: "bank-fxa-notes" }, M.notes.map(t => h("li", null, t))) : null);
}

// 電腦版（翊文 12-10 照參考圖）：壹條帳戶列＋「移入／移出擔保品」打開四種錢的抽屜
export function fxmBar(kit, v, M) {
  const warn = M.danger === "warn", sw = M.swaps || [], open = !!UI.fxmOpen, gap = Math.max(0, M.equity - M.forceAt);
  const item = (label, val, cls) => h("div", { class: cls || null }, h("span", null, label), h("b", null, val));
  return h("section", { class: "bank-fxm-bar" + (warn ? " warn" : ""), "aria-label": "外匯保證金帳戶" },
    h("div", { class: "bank-fxm-line" },
      item("帳戶剩的錢", `${fmt(M.equity)} 籌碼`), item("初始保證金", fmt(M.im)), item("維持率", pctText(M.ratio), warn ? "warn" : null), item("可以動的錢", fmt(M.free)),
      h("p", { class: "bank-fxm-warnline", role: "note" }, h("b", null, "小心："), fxmWarn),
      btn("移入／移出擔保品", () => { UI.fxmOpen = !open; rerender(); }, "bank-btn gold"), btn("帳內換匯", () => swapPop(kit, M), "bank-btn")),
    h("p", { class: "bank-fxm-gap" }, M.ratio == null ? "沒有部位，不會被強平。" : warn ? `快被強平了：離強平線只剩 ${fmt(gap)}。` : `離強平線還有 ${fmt(gap)}（強平線 ${fmt(M.forceAt)}，掉到那裡就開始強平）。`,
      `擔保品 ${fmt(M.collateral)}・浮動賺賠 `, h("b", { class: M.unreal > 0 ? "up" : M.unreal < 0 ? "down" : null }, `${M.unreal > 0 ? "+" : M.unreal < 0 ? "−" : ""}${fmt(Math.abs(M.unreal))}`),
      sw.length ? `・換匯排隊 ${sw.map(x => `${money(x.from, x.amt)} → ${NAME[x.to]}`).join("、")}` : "", M.legacy > 0 ? `・舊單 ${M.legacy} 張（照舊規則，列在下面）` : ""),
    open ? h("div", { class: "bank-fxm-curs" }, M.cur.map(c => curCard(kit, v, M, c))) : null,
    (M.notes || []).length ? h("ul", { class: "bank-fxa-notes" }, M.notes.map(t => h("li", null, t))) : null);
}

// 手機：一行摘要（點了到「帳戶」那一頁）
export function fxmMini(M) {
  const warn = M.danger === "warn";
  return h("button", { type: "button", class: "bank-fxm-mini" + (warn ? " warn" : ""), onClick: () => { UI.fxView = "acct"; rerender(); } },
    h("span", null, "維持率", h("b", null, pctText(M.ratio))), h("span", null, "可動", h("b", null, fmt(M.free))), h("i", null, "帳戶 ›"));
}
