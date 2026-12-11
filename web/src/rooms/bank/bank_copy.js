// 基金的畫面（決定 0169 跟單、0182 改成併帳基金；翊文 12-06「帶單改成併帳基金」）：銀行「基金」頁籤（找基金、我持有的、我管的）、館友證的開關和小牌、規則那一頁。
// 資料和動作都走 casinoCopy（functions/casino/copy.js）；錢怎麼算在 shared/casino/copy.js，這裡只畫畫面。
// 在基金帳戶下單＝銀行最上面切到基金帳戶（bank_lead.js），這裡只管撥錢、拿回、開關。
// 不 import ui_bank.js（不准繞圈）：面板、數字欄這些由 ui_bank.js 傳進來（kit）；館友證用 ADDONS.copyPass 叫這裡。
import { ADDONS, closeOnOutside, miniLayer, navTo, refreshQuiet, rerender, setChips } from "../../core/ui_core.js"; import { UI, bankSay, btn, h, note, snd } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { bankSfx } from "../../fx/bank_sfx.js";
import { NUM } from "../../../../shared/core/config.js";
import { casNum, casPx } from "../../../../shared/casino/core.js";
import { CAS_ADVISOR } from "../../../../shared/bank/advisor.js";
import { casTradeView } from "../../../../shared/stock/lev.js";
import { OUT_STOCKS } from "../../../../shared/stock/text.js";
import { fxPair } from "../../../../shared/stock/fx.js";
import { stNm } from "./bank_emo.js";
import { sayEditor, sayLine } from "./bank_fund_say.js";
import { lvButton, lvOn, lvPanel } from "./bank_fund_lv.js";
import { fundShort, holdsOf, pendNote, pendOf, profileBox, riskTag, warnBox, fundWorth } from "./bank_fundinfo.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const NAMES = Object.fromEntries(OUT_STOCKS.map(s => [s.id, s]));
const nameOf = id => (NAMES[id] ? stNm(NAMES[id]) : fxPair(id) ? fxPair(id).name : id);
// 成交的數量和價：外匯是多少外幣、匯率；股票是股、股價
const COIN = { USD: "美元", JPY: "日圓", EUR: "歐元" };
const fillText = t => { const p = fxPair(t.id); return p ? `${fmt(t.n)} ${COIN[p.base]} × ${(t.price / p.scale).toFixed(Math.round(Math.log10(p.scale)))}` : `${Number(t.n).toLocaleString("en-US", { maximumFractionDigits: 4 })} 股 × ${t.cur === "USD" ? "$" : ""}${casPx(t.price)}`; };
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const pct = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v || 0) * 100).toFixed(1)}%`;
const share = f => `${(f * 100 >= 10 ? Math.round(f * 100) : Math.round(f * 1000) / 10)}%`; // 占比
const shares = n => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 })} 股`;
const unitText = n => (n == null ? "—" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const sideText = p => `${p.side === "short" ? "放空" : "做多"} ${p.lev}×`;
const fundCfg = cfg => cfg.fund || {};
const minFee = cfg => (fundCfg(cfg).minFeePct != null ? fundCfg(cfg).minFeePct : 0.1);
const minSub = cfg => (fundCfg(cfg).minSub != null ? fundCfg(cfg).minSub : cfg.followMin);

// ---------- 資料 ----------
const box = () => UI.copy || (UI.copy = { r: null, err: null, at: 0, loading: false, busy: false, leadAt: 0, leadLoading: false });
export const copyBox = box;
const loggedIn = () => !!(NET && NET.loggedIn);
let bankHallView = null; // 動錢之後銀行其他頁的帳也要換新：換格式的函式由 ui_bank.js 給
let pass = null; // 開著的館友證（一次只會有一本）：資料回來要重畫它。只記一個：放一串的話，重畫時又登記新的，會跑不完
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName); }; // 打字中不重畫（游標會跑掉）
function paint() { if (UI.screen === "bank" && (UI.bankTab === "copy" || UI.bankLead || (UI.bankTab === "stock" && !typing()))) refreshQuiet(); if (pass) { if (pass.alive()) pass.redraw(); else pass = null; } }
function take(r) {
  const C = box();
  C.r = Object.assign({}, C.r, r);
  if (r.bankHall && bankHallView) { UI.bankHall = bankHallView(r.bankHall); UI.bankAt = Date.now(); }
  if (r.wallet) setChips(r.wallet.chips);
  bankSay(r);
}
async function load() {
  const C = box();
  if (C.loading || !loggedIn()) return;
  C.loading = true;
  try { const r = await NET.call("casinoCopy", { op: "list" }); if (r && r.ok !== false) { take(r); C.err = null; } else C.err = (r && r.reason) || "基金現在讀不到。"; }
  catch (e) { C.err = (e && e.message) || "連不上銀行"; }
  finally { C.loading = false; C.at = Date.now(); paint(); }
}
// 基金帳戶的畫面資料（op "lead"，比 list 輕）：銀行最上面的開關和切過去之後的股票、外匯頁用
export async function leadLoad() {
  const C = box();
  if (C.leadLoading || !loggedIn()) return;
  C.leadLoading = true;
  const had = !!(C.r && C.r.copy && C.r.copy.lead);
  try { const r = await NET.call("casinoCopy", { op: "lead" }); if (r && r.ok !== false) take(r); }
  catch (e) { /* 拿不到就不畫開關，下次進銀行再試 */ }
  finally { C.leadLoading = false; C.leadAt = Date.now(); if (UI.screen === "bank" && had !== !!(C.r && C.r.copy && C.r.copy.lead)) refreshQuiet(); else paint(); }
}
// 切到基金帳戶／切回我的錢包。兩邊選的股票分開記
export function setLead(on) {
  if (!!UI.bankLead === !!on) return;
  UI.bankLead = !!on;
  const keep = UI.bankStock;
  UI.bankStock = UI.bankStockOther || 0; UI.bankStockOther = keep;
  if (on) { UI.bankPV = "trade"; if (UI.bankTab !== "stock" && UI.bankTab !== "fx") UI.bankTab = "stock"; }
}
const stale = () => { const C = box(); return !C.loading && (!C.at || Date.now() - C.at > 20000); };
// 股票頁的「基金」和持倉要同壹份資料（bank_copy_stock.js）：舊了就再拿
export function copyNeed() { if (loggedIn() && stale()) load(); return box(); }
// 做一件事（casinoCopy）。回傳有沒有成功。market：基金帳戶下單時是 stock 還是 fx（挑音效）
export async function send(data, market) {
  const C = box();
  if (C.busy) return false;
  C.busy = true;
  let ok = false;
  try {
    const r = await NET.call("casinoCopy", data);
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法", "bad"); }
    else { ok = true; take(r); bankSfx(data.op === "trade" ? market || "stock" : "bank", Object.assign({}, data, { op: SFX[data.op] || data.act2 })); (r.lines || []).forEach(t => note(t, "good")); }
  } catch (e) { note((e && e.message) || "連不上銀行", "bad"); }
  finally { C.busy = false; }
  if (ok && ["sub", "red", "cancel", "setStop", "lvOpen", "lvClose", "lvCancel", "follow", "add", "stop", "leadSet", "redeem", "redeemCancel"].includes(data.op)) { C.at = 0; await load(); } else paint(); // 持有人數、列表要重拿
  return ok;
}
const SFX = { mfSub: "put", mfRed: "take", leadPut: "put", sub: "put", follow: "put", add: "put", leadTake: "take", red: "take", redeem: "take" }; // 錢放進去、拿回來的聲音跟存款壹樣

// ---------- 共用小零件 ----------
const stat = (label, value, cls, big) => h("div", { class: "bank-cp-stat" + (big ? " big" : "") }, h("span", null, label), h("b", { class: cls || null }, value));
const retStats = (ret30, retAll, dd) => [stat("近 30 天", pct(ret30), tone(ret30)), stat("全部", pct(retAll), tone(retAll)), stat("最大回檔", `${(Math.abs(dd || 0) * 100).toFixed(1)}%`)];
// 基金卡的頭：名字和小字在左，價值和報酬在右（翊文 12-10 參考圖）
const cardHead = (name, sub, value, ret, retLabel) => h("header", { class: "bank-fc-head" }, h("div", null, h("b", null, name), h("small", null, sub)),
  h("div", { class: "bank-fc-val" }, value != null ? h("b", null, value) : null, ret != null ? h("span", { class: tone(ret) }, `${retLabel || ""}${ret > 0 ? "▲" : ret < 0 ? "▼" : "－"} ${(Math.abs(ret) * 100).toFixed(1)}%`) : null));
const holdList = (hold, empty) => (hold.length ? h("ul", { class: "bank-cp-hold" }, hold.map(x => h("li", null, h("b", null, nameOf(x.id)), h("span", null, shares(x.n)), h("em", null, fmt(x.value))))) : empty ? h("p", { class: "bank-meta sm" }, empty) : null);
const levList = lev => (lev.length ? h("ul", { class: "bank-cp-hold" }, lev.map(p => h("li", null, h("b", null, nameOf(p.id), h("i", { class: "bank-dir " + p.side }, sideText(p))), h("span", null, `保證金 ${fmt(p.margin)}`), h("em", { class: tone(p.eq - p.margin) }, fmt(p.eq))))) : null);
const bars = rows => h("ul", { class: "bank-cp-bars" }, rows.map(([name, f]) => h("li", null, h("span", null, name), h("i", { "aria-hidden": "true" }, h("u", { style: { width: Math.min(100, f * 100) + "%" } })), h("b", null, share(f)))));
// 基金的比例：現股照占比，再加現金
const mix = x => x.spot.map(s => [nameOf(s.id), s.f]).concat(x.cash > 0.0005 ? [["現金", x.cash]] : []);
// 開關：兩邊（銀行、館友證）長一樣
const switchBtn = (on, onClick, off) => h("button", { type: "button", role: "switch", "aria-checked": String(!!on), class: "bank-cp-switch" + (on ? " on" : ""), disabled: off ? true : null, onClick },
  h("i", { "aria-hidden": "true" }, h("u")), h("span", null, h("b", null, "開放申購"), h("small", null, on ? "開著" : "關著")));
const badge = n => h("span", { class: "bank-cp-badge" }, `開放申購・${fmt(n)} 人持有`);

// 小視窗：幾行說明＋一顆確認
function ask(title, sub, lines, okText, onOk) {
  const m = miniLayer(title, sub);
  m.card.classList.add("bank-cp-pop");
  m.layer.classList.add("sp-top"); // 館友證（nb-layer）上面也要看得到
  m.card.append(h("div", { class: "bank-confirm" }, lines.filter(Boolean).map(([k, v, cls]) => h("p", { class: cls || null }, h("span", null, k), h("b", null, v)))),
    h("div", { class: "bank-cp-acts" }, btn(okText, () => { m.close(); onOk(); }, "big primary"), btn("取消", () => m.close(), "big")));
  closeOnOutside(m);
}
// 關掉基金：銀行和館友證用同一個確認
function toggleLead(on) {
  if (on) { send({ op: "leadSet", on: true }); return; }
  const n = box().r.myFollowers || 0;
  ask("關掉「開放申購」", n ? `持有你基金的 ${n} 人會自動排贖回。` : "現在沒有人持有你的基金。",
    [["不收新申購", "馬上生效"], ["持有人", n ? `自動排贖回，開盤成交（${n} 人）` : "沒有"], ["績效費", n ? "贖回時壹起結" : "沒有要結的"], ["你的基金帳戶", "錢和股票都還在"]], "確認關掉", () => send({ op: "leadSet", on: false }));
}
// 輸入金額的小視窗（撥進、拿回）
export function amountPop(kit, title, sub, max, verb, then, quick) {
  const m = miniLayer(title, sub);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  let amt = "";
  const ok = () => Number.isFinite(amt) && amt >= 1 && amt <= max;
  const go = btn(verb, () => { if (ok()) { m.close(); then(Math.floor(amt)); } }, "big bank-btn gold", { disabled: true });
  const hint = h("p", { class: "bank-hint" });
  const sync = () => { go.disabled = !ok(); go.textContent = ok() ? `${verb} ${fmt(Math.floor(amt))}` : verb; hint.textContent = max < 1 ? "現在沒有可以用的錢。" : amt === "" ? `最多 ${fmt(max)}。` : ok() ? "" : `要在 1 到 ${fmt(max)} 之間。`; };
  const field = kit.numField("金額", "", x => { amt = x === "" ? "" : Math.floor(x); sync(); }, { min: 1, step: 1 });
  const set = n => { amt = n; field.querySelector("input").value = String(n); sync(); };
  const chips = [...new Set((quick || [100000, 1000000, 5000000]).filter(n => n < max))].map(n => [wan(n), n]).concat(max > 0 ? [["全部", max]] : []);
  m.card.append(field, h("div", { class: "bank-cp-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, t))), hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}

// ---------- 申購（f：我已經有的持有，沒有就是 null） ----------
// 對這檔基金還沒有單位、也沒有排隊中的申購，第壹次要勾「我已詳閱公開說明書，並了解投資風險」（送 ack: true，伺服器也檢查）
export const firstSub = f => !f || !((f.units || 0) > 0 || pendOf(f).some(p => p.k === "sub"));
export function subForm(kit, v, cfg, x, f) {
  const first = firstSub(f), fee = minFee(cfg), min = minSub(cfg);
  const m = miniLayer(`申購 ${fundShort(x)}`, `你手上有 ${fmt(v.cash)} 籌碼。錢進同壹個基金，淨值就是申購價；經理人 ${x.nick} 只從你賺到創新高的部分抽 ${cfg.feePct}% 績效費。`);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  const st = { amt: "", stop: f && f.stop != null ? f.stop : cfg.stopPct, ack: false };
  const why = () => (v.cash < min ? `申購最少 ${fmt(min)}，你的籌碼不夠。` : st.amt === "" || st.amt < min ? `最少申購 ${fmt(min)}。` : st.amt > v.cash ? `籌碼不夠，最多 ${fmt(v.cash)}。` : !(st.stop >= 0 && st.stop <= 90) ? "停損填 0 到 90。" : first && !st.ack ? "第壹次申購要先勾「我已詳閱公開說明書」。" : "");
  const go = btn("申購", () => { if (why()) return; const d = { op: "sub", uid: x.uid, amt: st.amt }; if (first) { d.ack = true; d.stop = st.stop; } send(d).then(ok => { if (ok) { m.close(); rerender(); } }); }, "big bank-btn gold");
  const hint = h("p", { class: "bank-hint", role: "status" });
  const sync = () => { const w = why(); hint.textContent = w; go.disabled = !!w; go.textContent = !w ? `申購 ${fmt(st.amt)}` : "申購"; };
  const amtField = kit.numField("申購多少", "", y => { st.amt = y === "" ? "" : Math.floor(y); sync(); }, { min, step: 1 });
  const set = n => { st.amt = n; amtField.querySelector("input").value = String(n); sync(); };
  const chips = [...new Set([min, 100000, 1000000, 5000000].filter(n => n <= v.cash))].map(n => [wan(n), n]);
  m.card.append(amtField, h("div", { class: "bank-cp-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, t))),
    first ? kit.numField("停損", st.stop, y => { st.stop = y === "" ? 0 : Math.floor(y); sync(); }, { min: 0, step: 5, unit: "%" }) : null,
    first ? h("p", { class: "bank-cp-note" }, "你在這檔基金的價值賠掉這麼多 %，就自動排全部贖回。填 0 ＝不設。") : null,
    h("ul", { class: "bank-cp-rules" }, [`進場要付進出費，至少 ${fee}%（照基金現在的持股算，不會比 ${fee}% 少）。`, "不是馬上成交：要等基金持有的市場開盤，照開盤後的淨值買單位。成交前可以取消。", "買進的價就是成交那刻的淨值，不用另外付差價。"].map(t => h("li", null, t))),
    first ? h("div", { class: "bank-fd-ackbox" }, warnBox(cfg), h("label", { class: "bank-fd-ack" }, h("input", { type: "checkbox", onChange: e => { st.ack = !!e.target.checked; sync(); } }), h("span", null, "我已詳閱公開說明書，並了解投資風險"))) : null,
    hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}
const KIND = { buy: "買進", sell: "賣出", open: "開倉", close: "平倉" };
export function detailBody(x) {
  const trades = casTradeView({ tl: x.tl });
  return [h("h3", null, "現在的比例"), bars(mix(x)),
    x.lev.length ? [h("h3", null, `槓桿・放空　${x.lev.length} 筆`), bars(x.lev.map(p => [`${nameOf(p.id)} ${sideText(p)}（保證金）`, p.f]))] : null,
    h("h3", null, "最近的買賣"),
    trades.length ? h("ul", { class: "bank-cp-tl" }, trades.map(t => h("li", null, h("small", null, mdText(t.day)), h("b", null, nameOf(t.id)), h("span", null, `${KIND[t.kind] || t.kind}${t.lev ? `${t.side === "short" ? "放空" : "做多"} ${t.mult}×` : ""}　${fillText(t)}`)))) : h("p", { class: "bank-cp-note" }, "還沒有買賣紀錄。")];
}
// 基金明細的本文：小檔案（最上面）、淨值線、比例和買賣、警語（最下面）
export const fundSheet = (x, cfg) => [profileBox(x, cfg), sayLine(x), navChart(x), ...detailBody(x).flat(), warnBox(cfg)];
function leadDetail(kit, v, cfg, x, f) {
  const m = miniLayer(fundShort(x), `${fmt(x.followers)} 人持有。`);
  m.card.classList.add("bank-cp-pop", "bank-cp-detail");
  m.card.append(h("div", { class: "bank-cp-stats" }, retStats(x.ret30, x.retAll, x.dd)));
  for (const n of fundSheet(x, cfg)) if (n) m.card.append(n); // append 不會攤平陣列、null 會印成字（12-04 翊文截圖）
  m.card.append(h("div", { class: "bank-cp-acts" }, btn(f ? "再申購" : "申購", () => { m.close(); subForm(kit, v, cfg, x, f); }, "big primary"), lvButton(kit, v, cfg, x, d => { m.close(); return send(d); }, "big"), btn("關閉", () => m.close(), "big")));
  closeOnOutside(m);
}

// ---------- 淨值線（開帳那天算 100；撥進撥出不影響） ----------
const mdText = d => String(d || "").slice(5).split("-").join("/");
export const sinceText = x => (x.since ? `${mdText(x.since)} 起算` : "");
// 淨值：淨值線（陣列）的最後壹點；伺服器直接給壹個數字也行
export const navLast = x => (Array.isArray(x.nav) ? (x.nav.length ? +x.nav[x.nav.length - 1][1] : null) : x.nav != null ? +x.nav : null);
export function navChart(x) {
  const pts = (Array.isArray(x.nav) ? x.nav : x.navs || []).map(p => +p[1]).filter(Number.isFinite);
  if (pts.length < 2) return x.since ? h("p", { class: "bank-meta sm bank-cp-note" }, `${sinceText(x)}，淨值線明天才畫得出來。`) : null;
  const lo = Math.min(100, ...pts), hi = Math.max(100, ...pts), span = Math.max(0.5, hi - lo);
  const y = n => (36 - (n - lo) / span * 32).toFixed(2), line = pts.map((n, i) => `${(i / (pts.length - 1) * 100).toFixed(2)},${y(n)}`).join(" ");
  const up = pts[pts.length - 1] >= 100;
  return h("figure", { class: "bank-cp-nav" },
    h("div", { class: "bank-cp-navline " + (up ? "up" : "down"), role: "img", "aria-label": `淨值線：${sinceText(x)}是 100，現在 ${pts[pts.length - 1].toFixed(1)}`, html: `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="${y(100)}" y2="${y(100)}" stroke-dasharray="3 3" class="base" vector-effect="non-scaling-stroke"/><polyline points="${line}" fill="none" vector-effect="non-scaling-stroke"/></svg>` }),
    h("figcaption", null, h("span", null, sinceText(x) || "開帳起"), h("span", null, `低 ${Math.min(...pts).toFixed(1)}・高 ${Math.max(...pts).toFixed(1)}`), h("span", null, "現在")));
}

// ---------- 贖回、停損、排隊中的單 ----------
// 排隊中的申購、贖回（還沒成交）＋取消
export const pendBox = f => pendNote(f, p => send({ op: "cancel", uid: f.uid, no: p.no }));
// 贖回：壹部分或全部（amt 是要拿回的市值）。全部按「全部」，送 all: true
export function sellPop(kit, f, cfg) {
  const worth = fundWorth(f), fee = minFee(cfg);
  const m = miniLayer(`贖回 ${fundShort(f)}`, `市值 ${fmt(worth)}・${unitText(f.units)} 單位。要等基金持有的市場開盤才成交。`);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  let amt = "", all = false;
  const why = () => (all ? "" : amt === "" || amt < 1 ? "填金額，或按「全部」。" : amt > worth ? `最多 ${fmt(worth)}。` : "");
  const out = h("div", { class: "bank-confirm", role: "status" }), hint = h("p", { class: "bank-hint" });
  const go = btn("贖回", () => { if (why()) return; const d = all ? { op: "red", uid: f.uid, all: true } : { op: "red", uid: f.uid, amt }; m.close(); send(d); }, "big bank-btn gold");
  const sync = () => {
    const w = why(), n = w ? 0 : all ? worth : amt;
    hint.textContent = w || `進出費至少 ${fee}%，開盤成交時照淨值算；賺到創新高的部分抽 ${cfg.feePct}% 績效費。`;
    go.disabled = !!w; go.textContent = w ? "贖回" : all ? "全部贖回" : `贖回 ${fmt(amt)}`;
    out.replaceChildren(...[["約拿回（扣進出費前）", w ? "—" : fmt(n)], ["進出費至少", w ? "—" : fmt(Math.ceil(n * fee / 100))]].map(([k, t]) => h("p", null, h("span", null, k), h("b", null, t))));
  };
  const field = kit.numField("贖回多少", "", x => { all = false; amt = x === "" ? "" : Math.floor(x); sync(); }, { min: 1, step: 1 });
  const set = n => { all = false; amt = n; field.querySelector("input").value = String(n); sync(); };
  const chips = [["四分之壹", Math.floor(worth / 4)], ["壹半", Math.floor(worth / 2)]].filter(([, n]) => n >= 1 && n < worth);
  m.card.append(field, h("div", { class: "bank-cp-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, t)), h("button", { type: "button", class: "bank-cp-chip", onClick: () => { all = true; amt = worth; field.querySelector("input").value = String(worth); sync(); } }, "全部")), out, hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}
// 改停損（setStop）
export function stopPop(kit, f) {
  const m = miniLayer(`${fundShort(f)} 的停損`, "你在這檔基金的價值賠掉這麼多 %，就自動排全部贖回，開盤成交。填 0 ＝不設。");
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  let s = f.stop || 0;
  const bad = () => !(s >= 0 && s <= 90);
  const go = btn("改好了", () => { if (bad()) return; m.close(); send({ op: "setStop", uid: f.uid, stop: s }); }, "big bank-btn gold");
  const field = kit.numField("停損", s, x => { s = x === "" ? 0 : Math.floor(x); go.disabled = bad(); }, { min: 0, step: 5, unit: "%" });
  m.card.append(field, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  closeOnOutside(m);
}
// 找基金
function findPane(kit, v, R) {
  const cfg = R.copy.cfg, leads = R.leads || [], hs = holdsOf(R), mine = new Map(hs.map(f => [f.uid, f])), full = cfg.maxFollow && mine.size >= cfg.maxFollow;
  const m = mfOn(R);
  return kit.panel("選基金", `${m ? "館方的排前面・館友的" : ""}照名字排${cfg.maxFollow ? `・館友基金最多同時持有 ${cfg.maxFollow} 檔` : ""}`,
    leads.length || m ? h("div", { class: "bank-cp-leads" }, (m ? m.funds.map(mfCard) : []).concat(leads.map(x => {
      const f = mine.get(x.uid), nav = navLast(x);
      return h("article", { class: "bank-cp-lead" },
        cardHead([fundShort(x), " ", fundTags(fundView(x), riskTag(x))], `${fmt(x.followers)} 人持有${nav != null ? `・淨值 ${nav.toFixed(1)}` : ""}・最大回檔 ${(Math.abs(x.dd || 0) * 100).toFixed(1)}%`, null, x.retAll, "全部 "),
        x.desc ? h("p", { class: "bank-fp-desc" }, x.desc) : null,
        h("p", { class: "bank-fc-30" }, "近 30 天 ", h("b", { class: tone(x.ret30) }, pct(x.ret30))),
        h("p", { class: "bank-cp-top" }, x.spot.length ? mix(x).slice(0, 3).map(([n, p]) => h("span", null, n, h("b", null, share(p)))) : h("span", null, "現在全是現金"), x.lev.length ? h("span", { class: "lev" }, `槓桿 ${x.lev.length} 筆`) : null),
        h("div", { class: "bank-cp-acts" + (lvOn(cfg) ? " three" : "") }, btn("看明細 →", () => leadDetail(kit, v, cfg, x, f), "bank-btn"), lvButton(kit, v, cfg, x, send, "bank-btn", "做高・放空"),
          f ? btn("已持有 →", () => { UI.copyView = "mine"; rerender(); }, "bank-btn") : btn("立即申購", () => subForm(kit, v, cfg, x, null), "bank-btn gold", { disabled: full ? true : null })));
    }))) : h("p", { class: "bank-empty-dark" }, "現在還沒有人開「開放申購」。你可以到「我管的基金」當第壹位。"),
    full ? h("p", { class: "bank-why" }, `你已經持有 ${cfg.maxFollow} 檔，全部贖回壹檔才能再申購別檔。`) : null,
    h("p", { class: "bank-meta sm" }, `館友基金賺到創新高的部分，週結時抽 ${cfg.feePct}% 績效費給經理人。虧了不抽。`));
}

// ---------- 我持有的基金（翊文 12-10 參考圖：左列表、右操作卡） ----------
// 列和操作卡只吃 { key, name, house, kind, desc, value, chg } 這個形狀：館友基金、館方基金（mf，shared/bank/house_fund.js）都包成這樣
const fundView = f => ({ key: f.uid, name: fundShort(f), house: false, kind: null, desc: "", value: fundWorth(f), chg: f.ret, f });
const mfView = f => ({ key: "mf:" + f.id, name: f.name, house: true, kind: f.kind || null, desc: f.desc || "", value: f.hold ? f.hold.value : 0, chg: f.hold ? f.hold.ret : null, mf: f });
const mfOn = R => (R.mf && R.mf.on ? R.mf : null);
const mfMine = m => (m ? m.funds.filter(f => f.hold || m.q.some(o => o.f === f.id)) : []); // 持有的，或還排著單的
const fundTags = (x, risk) => [x.house ? h("em", { class: "bank-fp-tag house" }, "館方") : null, x.kind ? h("em", { class: "bank-fp-tag" }, x.kind) : risk];
const chgTag = chg => (chg == null ? null : h("span", { class: "bank-fp-chg " + (tone(chg) || "") }, `${chg > 0 ? "▲ +" : chg < 0 ? "▼ −" : "－ "}${(Math.abs(chg) * 100).toFixed(1)}%`));
// 市場裡的館方基金卡：按下去到「我的基金」，右邊就是它的申購卡
const mfCard = f => h("article", { class: "bank-cp-lead house" },
  cardHead([f.name, " ", fundTags(mfView(f), null)], `${f.mkName}・淨值 ${f.nav.toFixed(1)}`, null, f.chg, "比昨收 "),
  h("p", { class: "bank-fp-desc" }, f.desc),
  f.hold ? h("p", { class: "bank-fc-30" }, "持有 ", h("b", null, fmt(f.hold.value))) : null,
  h("div", { class: "bank-cp-acts" }, btn(f.hold ? "申購／贖回" : "立即申購", () => { UI.fundSel = "mf:" + f.id; UI.copyView = "mine"; rerender(); }, "bank-btn gold")));
// extra：這壹列旁邊的鈕（館友基金的「做高・放空」；翊文 12-11：入口藏太深，玩家找不到）
function fundRow(x, on, pick, extra) {
  const f = x.f, end = !!(f && f.end);
  return h("li", extra ? { class: "lv" } : null, h("button", { type: "button", class: "bank-fp-row" + (on ? " on" : "") + (end ? " end" : ""), "aria-pressed": String(on), onClick: pick },
    h("span", { class: "bank-fp-who" }, h("b", null, x.name, " ", fundTags(x, f ? riskTag(f) : null)), h("small", null, end ? "正在結束，等開盤賣完" : x.desc || (f && f.stop ? `停損 ${f.stop}%` : "沒有設停損"))),
    h("span", { class: "bank-fp-val" }, h("b", null, x.mf && !x.mf.hold ? "還沒持有" : fmt(x.value)), chgTag(x.chg)),
    h("span", { class: "bank-fp-go" }, "申購／贖回")), extra);
}
const STEP = 100000;
// 金額框：大字＋加減。onChange(金額) 在每次改的時候叫
function amountBox(onChange) {
  let amt = Number.isFinite(UI.fundAmt) ? UI.fundAmt : 500000;
  const input = h("input", { type: "text", inputmode: "numeric", class: "bank-fp-input", "aria-label": "申購或贖回的金額（籌碼）", value: fmt(amt) });
  const emit = () => { UI.fundAmt = amt; onChange(amt); };
  const set = n => { amt = Math.max(0, Math.floor(n) || 0); input.value = fmt(amt); emit(); };
  input.addEventListener("input", () => { amt = Math.floor(Number(input.value.replace(/\D/g, "")) || 0); emit(); });
  input.addEventListener("change", () => set(amt));
  const step = (t, d, label) => h("button", { type: "button", class: "bank-fp-step", "aria-label": label, onClick: () => set(amt + d) }, t);
  return { el: h("div", { class: "bank-fp-amt" }, h("label", null, h("span", null, "申購／贖回金額（籌碼）"), input), step("－", -STEP, "減十萬"), step("＋", STEP, "加十萬")), set, emit, get: () => amt };
}
const quickChips = (box, min, value) => h("div", { class: "bank-cp-chips" }, [["最少", min], value > 0 ? ["持有的壹半", value / 2] : null, value > 0 ? ["全部持有", value] : null].filter(Boolean).map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => box.set(n) }, t)));
const opShell = (x, ...kids) => h("section", { class: "bank-fp-op" }, h("header", null, h("b", null, x.name), h("small", null, `持有 ${fmt(x.value)}`)), ...kids);
function opCard(kit, v, cfg, f) {
  const x = fundView(f), min = minSub(cfg), fee = minFee(cfg), has = (f.units || 0) > 0;
  const hint = h("p", { class: "bank-hint", role: "status" });
  let buy = null, sell = null;
  const box = amountBox(amt => {
    buy.disabled = !!(f.end || amt < min || amt > v.cash); sell.disabled = !!(f.end || !has || amt < 1);
    hint.textContent = f.end ? "這檔正在結束，不能再申購、贖回。" : amt < min ? `最少申購 ${fmt(min)}。` : amt > v.cash ? `籌碼不夠申購，最多 ${fmt(v.cash)}。` : amt >= x.value && has ? "按贖回就是全部贖回。" : "";
  });
  buy = btn("單筆申購", () => {
    if (firstSub(f)) { subForm(kit, v, cfg, f, f); return; }
    const n = box.get();
    ask(`申購 ${x.name}`, `你手上有 ${fmt(v.cash)} 籌碼。`, [["金額", fmt(n)], ["進出費至少", `${fee}%`], ["成交", "開盤後照淨值"]], "確認申購", () => send({ op: "sub", uid: f.uid, amt: n }));
  }, "bank-btn gold");
  sell = btn("申請贖回", () => {
    const n = box.get(), all = n >= x.value;
    ask(`贖回 ${x.name}`, `市值 ${fmt(x.value)}・${unitText(f.units)} 單位。`, [["贖回", all ? "全部" : fmt(n)], ["進出費至少", `${fee}%`], ["績效費", `賺到創新高的部分抽 ${cfg.feePct}%`]], "確認贖回", () => send(all ? { op: "red", uid: f.uid, all: true } : { op: "red", uid: f.uid, amt: n }));
  }, "bank-btn");
  box.emit();
  return opShell(x, box.el, quickChips(box, min, has ? x.value : 0), h("div", { class: "bank-fp-acts" }, buy, sell), hint, pendBox(f),
    h("div", { class: "bank-fp-more" }, h("details", { class: "bank-fc-more" }, h("summary", null, "明細"), h("div", { class: "bank-cp-stats small" }, stat("單位", unitText(f.units)), stat("淨值", f.nav != null ? (+f.nav).toFixed(2) : "—"), stat("申購總額", fmt(f.put)), stat("最高水位", fmt(f.hwm)), stat("付過績效費", fmt(f.paid)), stat("停損", f.stop ? `${f.stop}%` : "不設"))),
      h("button", { type: "button", class: "bank-cp-chip", disabled: f.end ? true : null, onClick: () => stopPop(kit, f) }, f.stop ? `停損 ${f.stop}%` : "設停損")));
}
// 館方基金：開盤時下單馬上成交，收盤時排到下次開盤；沒有停損、沒有公開說明書
function mfOpCard(v, m, f) {
  const x = mfView(f), min = m.cfg.minAmt, has = !!f.hold, qs = m.q.filter(o => o.f === f.id);
  const when = f.open ? "現在，照目前淨值" : `排到${f.mkName}開盤`;
  const hint = h("p", { class: "bank-hint", role: "status" });
  let buy = null, sell = null;
  const box = amountBox(amt => {
    buy.disabled = amt < min || amt > v.cash; sell.disabled = !has || amt < min;
    hint.textContent = amt < min ? `最少 ${fmt(min)}。` : amt > v.cash ? `籌碼不夠申購，最多 ${fmt(v.cash)}。` : amt >= x.value && has ? "按贖回就是全部贖回。" : f.open ? "" : `${f.mkName}現在沒開盤，下單會先排著。`;
  });
  buy = btn("單筆申購", () => { const n = box.get(); ask(`申購 ${x.name}`, `你手上有 ${fmt(v.cash)} 籌碼。`, [["金額", fmt(n)], ["申購手續費", `${m.cfg.inPct}%`], ["成交", when]], "確認申購", () => send({ op: "mfSub", f: f.id, amt: n })); }, "bank-btn gold");
  sell = btn("申請贖回", () => { const n = box.get(), all = n >= x.value; ask(`贖回 ${x.name}`, `市值 ${fmt(x.value)}。`, [["贖回", all ? "全部" : fmt(n)], ["成交", when], ["入帳", "成交後下壹次換日（05:00）"]], "確認贖回", () => send(all ? { op: "mfRed", f: f.id, all: true } : { op: "mfRed", f: f.id, amt: n })); }, "bank-btn");
  box.emit();
  return opShell(x, box.el, quickChips(box, min, has ? x.value : 0), h("div", { class: "bank-fp-acts" }, buy, sell), hint,
    qs.length ? h("div", { class: "bank-fd-pend", role: "status" }, qs.map(o => h("p", null,
      h("span", null, h("b", null, o.k === "red" ? `贖回 ${unitText(o.u)} 單位` : `申購 ${fmt(o.amt)}`), h("small", null, `排到${f.mkName}開盤成交`)),
      btn("取消", () => send({ op: "mfCancel", no: o.no }), "bank-btn")))) : null,
    h("details", { class: "bank-fc-more" }, h("summary", null, "明細"), h("div", { class: "bank-cp-stats small" }, stat("淨值", f.nav.toFixed(2)), stat("昨收", f.prev.toFixed(2)), stat("單位", has ? unitText(f.hold.units) : "—"), stat("投入（含手續費）", has ? fmt(f.hold.put) : "—"))));
}
const rulesCard = (sub, text) => h("section", { class: "bank-fp-rules" }, h("header", null, h("b", null, "申贖手續費與規則"), h("small", null, sub)), h("p", null, text));
function minePane(kit, v, R) {
  const cfg = R.copy.cfg, m = mfOn(R), items = mfMine(m).map(mfView).concat(holdsOf(R).map(fundView));
  const picked = m && m.funds.find(f => "mf:" + f.id === UI.fundSel); // 從市場按進來、還沒買的那檔
  if (picked && !items.some(x => x.key === UI.fundSel)) items.unshift(mfView(picked));
  const sel = items.find(x => x.key === UI.fundSel) || items[0];
  const due = m ? m.due.reduce((a, d) => a + d.amt, 0) : 0;
  const list = kit.panel("目前持有基金", "開盤時照淨值成交",
    items.length ? h("ul", { class: "bank-fp-list" }, items.map(x => fundRow(x, x.key === sel.key, () => { UI.fundSel = x.key; rerender(); }, x.f && !x.f.end ? lvButton(kit, v, cfg, x.f, send, "bank-btn bank-fp-lv", "做高・放空") : null)))
      : [h("p", { class: "bank-empty-dark" }, "還沒有基金。到基金市場挑壹檔申購。"), h("div", { class: "bank-cp-acts" }, btn("到基金市場 →", () => { UI.copyView = "find"; rerender(); }, "bank-btn gold"))],
    due ? h("p", { class: "bank-meta sm" }, `贖回的 ${fmt(due)} 籌碼，下壹次換日（05:00）入帳。`) : null);
  const lv = lvPanel(kit, R, send);
  return h("div", { class: "bank-fp-two" }, lv ? h("div", { class: "bank-fp-side" }, list, lv) : list, h("div", { class: "bank-fp-side" },
    sel && sel.mf ? mfOpCard(v, m, sel.mf) : sel ? opCard(kit, v, cfg, sel.f) : null,
    sel && sel.mf ? rulesCard(`申購手續費 ${m.cfg.inPct}%`, m.cfg.rule) : rulesCard(`進出費至少 ${minFee(cfg)}%・績效費 ${cfg.feePct}%`, "績效費只抽你賺到創新高的部分。不是馬上成交：等基金持有的市場開盤，照開盤後的淨值成交，成交前可以取消。")));
}

// ---------- 我管的基金 ----------
function leadPane(kit, v, R) {
  const cfg = R.copy.cfg, L = R.copy.lead, n = R.myFollowers || (L && L.holders) || 0, eq = L ? L.eq : 0;
  const can = eq >= cfg.leadMin;
  const put = () => amountPop(kit, "撥進基金帳戶", `從你的籌碼撥。手上有 ${fmt(v.cash)}。`, Math.max(0, v.cash), "撥進", amt => send({ op: "leadPut", amt }), [1000000, 5000000, 10000000]);
  return kit.panel(L && L.name ? L.name : "我管的基金", L && L.on ? "" : "還沒開放申購",
    h("div", { class: "bank-cp-swrow" }, switchBtn(L && L.on, () => toggleLead(!(L && L.on)), !(L && L.on) && !can), L && L.on ? badge(n) : null, L ? riskTag(L) : null),
    L && L.on ? h("p", { class: "bank-meta sm" }, "館友看得到這檔基金的報酬、持股比例、最近的買賣；你別的錢看不到。") : !can ? h("p", { class: "bank-why" }, `基金帳戶值 ${fmt(cfg.leadMin)} 以上才能打開（現在 ${fmt(eq)}）。`) : h("p", { class: "bank-meta sm" }, "打開之後館友可以申購，也看得到這檔基金的報酬、持股比例、最近的買賣；你別的錢看不到。"),
    L ? [h("div", { class: "bank-cp-stats" }, stat("基金帳戶值", fmt(eq), null, true), stat("全部", pct(L.retAll), tone(L.retAll), true)),
      L.nav != null || L.units != null ? h("div", { class: "bank-cp-stats small" }, stat("淨值", navLast(L) != null ? navLast(L).toFixed(2) : "—"), stat("總單位", unitText(L.units)), stat("我自己的單位", L.own != null ? `${unitText(L.own)}（${fmt(L.ownValue)}）` : "—"), stat("最少要留", L.minOwn != null ? fmt(L.minOwn) : "—"), stat("持有人", `${fmt(n)} 人`)) : null,
      navChart(L), sayEditor(L, send),
      h("div", { class: "bank-cp-acts" }, btn("切到基金帳戶下單 →", () => { setLead(true); rerender(); }, "bank-btn gold bank-cp-main"), btn("撥進", put, "bank-btn"),
        btn("拿回", () => amountPop(kit, "從基金帳戶拿回", `只能拿現金。現在 ${fmt(L.chips)}。`, L.chips, "拿回", amt => send({ op: "leadTake", amt }), [1000000, 5000000, 10000000]), "bank-btn", { disabled: L.chips > 0 ? null : true })),
      h("div", { class: "bank-cp-stats small" }, stat("現金", fmt(L.chips)), stat("近 30 天", pct(L.ret30), tone(L.ret30)), stat("最大回檔", `${(L.dd * 100).toFixed(1)}%`), stat("收到的績效費", fmt(R.copy.earn))),
      holdList(L.hold, L.lev.length ? null : "基金裡還沒有股票。"), levList(L.lev)]
      : [h("div", { class: "bank-cp-acts" }, btn("撥錢進基金帳戶", put, "bank-btn gold bank-cp-main")),
        h("ul", { class: "bank-cp-rules" }, ["切到基金帳戶買賣館外股和外匯，申購你基金的人，錢照比例跟著動。", `持有人賺到創新高的部分，週結時抽 ${cfg.feePct}% 績效費給你。`, "基金裡有別人的錢時，你自己要留壹部分單位，不能全拿走。"].map(t => h("li", null, t)))]);
}

// ---------- 銀行的「基金」頁籤 ----------
export function copyPane(v, kit) {
  bankHallView = kit.bankHallView;
  const msg = (t, again) => h("div", { class: "bank-cols" }, kit.panel("基金", "", h("p", { class: "bank-empty-dark" }, t), again ? h("div", { class: "bank-cp-acts" }, btn("再試壹次", () => { box().at = 0; box().err = null; load(); rerender(); }, "bank-btn gold")) : null));
  if (!loggedIn()) return msg("登入之後才看得到基金。");
  const C = box();
  if (stale()) load();
  const R = C.r;
  if (!R || !R.copy || !R.leads) return msg(C.err || "正在拿基金資料……", !!C.err);
  const hs = holdsOf(R), m = mfOn(R), held = m ? m.funds.filter(f => f.hold) : [], n = hs.length + held.length;
  const views = [["mine", n ? `我的基金（${n} 檔）` : "我的基金"], ["find", "基金市場"], ["lead", "我管的"]];
  const def = n || mfMine(m).length ? "mine" : R.copy.lead && R.copy.lead.on ? "lead" : "find";
  const cur = views.some(x => x[0] === UI.copyView) ? UI.copyView : def;
  const sw = kit.seg(views, cur, k => { UI.copyView = k; rerender(); }, "kind bk-kinds bank-cp-views");
  const worth = hs.reduce((a, f) => a + fundWorth(f), 0) + held.reduce((a, f) => a + f.hold.value, 0);
  const base = hs.reduce((a, f) => a + (1 + (f.ret || 0) > 0 ? fundWorth(f) / (1 + (f.ret || 0)) : 0), 0) + held.reduce((a, f) => a + f.hold.put, 0);
  const head = h("div", { class: "bank-fp-head" }, h("h3", null, "基金投資"), sw,
    n ? h("p", { class: "bank-fp-total" }, h("span", null, "持有基金總值"), h("b", null, fmt(worth)), chgTag(base > 0 ? worth / base - 1 : 0)) : null);
  const pane = cur === "find" ? h("div", { class: "bank-fp-market" }, findPane(kit, v, R)) : cur === "lead" ? leadPane(kit, v, R) : minePane(kit, v, R);
  return h("div", { class: "bank-cols bank-cp bank-fp" }, head, pane);
}

// ---------- 館友證：同一個開關＋「開放申購・N 人持有」 ----------
// o = { redraw（資料回來重畫館友證）, alive()（館友證還開著嗎）, leave()（關掉館友證）}
ADDONS.copyPass = o => {
  if (!NUM.casino.copy.on || !loggedIn()) return null;
  pass = o;
  const C = box();
  if (stale()) load();
  const R = C.r;
  const wrap = (...kids) => h("section", { class: "sp-sec bank-cp-pass" }, h("h3", null, "基金"), ...kids);
  if (!R || !R.copy) return wrap(h("p", { class: "sp-note" }, C.err || "讀取中……"));
  const cfg = R.copy.cfg, L = R.copy.lead, on = !!(L && L.on), n = R.myFollowers || 0, hs = holdsOf(R);
  const toBank = view => { o.leave(); UI.bankTab = "copy"; UI.copyView = view; setLead(false); UI.bankTab = "copy"; navTo("bank"); };
  const flip = () => {
    if (!on && !(L && L.eq >= cfg.leadMin)) { toBank("lead"); note(`基金帳戶值 ${fmt(cfg.leadMin)} 以上才能打開。在這裡撥錢。`); return; }
    toggleLead(!on);
  };
  return wrap(h("div", { class: "bank-cp-swrow" }, switchBtn(on, flip), on ? badge(n) : null),
    h("p", { class: "sp-note" }, on ? `${L.name ? `${L.name}・` : ""}基金帳戶值 ${fmt(L.eq)}・全部報酬 ${pct(L.retAll)}。` : L && L.eq >= cfg.leadMin ? "打開之後，館友可以申購你的基金，也看得到報酬、持股比例和最近的買賣。" : `要先在銀行撥 ${fmt(cfg.leadMin)} 以上進基金帳戶。`),
    h("div", { class: "sp-go" }, btn(hs.length ? `我持有的基金（${hs.length}）→` : "銀行的基金 →", () => toBank(hs.length ? "mine" : "lead"), "small")));
};

// ---------- 規則與小提示的「基金」那一頁（ui_bank.js 的 helpSections 叫） ----------
export function copyHelp() {
  const K = NUM.casino.copy;
  return [
    ["基金是什麼", [
      "館友開放自己的「基金帳戶」，別人拿籌碼申購，就變成同壹檔基金的持有人。大家的錢放在壹起，經理人買賣，持有人照單位分賺賠。名字叫「主動式 ○○ 避險基金」。",
      "每檔基金有淨值（開帳那天算 100）和單位數。你的市值 ＝ 你的單位 × 淨值。撥進、拿回基金帳戶不影響淨值。",
      "淨值不是你的成本：申購價就是申購那刻的淨值。113 買、100 買都壹樣，買進後跟著之後的漲跌走。",
      "每檔基金有風險等級：基金裡只有現股是 RR4；有槓桿單或外匯部位是 RR5。",
      "經理人和持有人在同壹檔裡賺賠壹樣，績效費另外算。基金裡有別人的錢時，經理人自己要留壹部分單位（至少 100 萬或基金的 5%，取大的），不能全拿走。"]],
    ["怎麼申購、贖回", [
      `在股票頁的「基金」那組、或銀行「基金」頁籤，挑壹檔，最少申購 ${casNum(K.followMin)}。同時最多持有 ${K.maxFollow} 檔。帳號要開滿 ${K.ageDays} 天。`,
      "第壹次申購要先勾「我已詳閱公開說明書，並了解投資風險」，不勾不能按。",
      "申購、贖回都不是馬上成交：要等基金持有的市場開盤，照開盤後的淨值成交。休市（週末、假日）就排到下次開盤。成交前隨時可以取消，錢和單位原封不動。",
      "進出都要付進出費，單邊至少 0.1%，照基金現在的持股算；費留在基金裡，補基金買賣的成本。",
      "壹次最多贖回基金淨值的 25%，超過的照下單順序排到下壹個開盤。贖回可以壹部分，也可以全部。"]],
    ["停損", [
      `申購時設停損（預設 ${K.stopPct}%，填 0 不設）：你在這檔的價值掉到投入的這麼多 %，就自動排壹筆全部贖回，開盤成交。所以停損價和成交價之間的跳空是你自己的。`,
      "之後可以在「我的基金」選那檔，按「停損」改。"]],
    ["績效費", [
      `每週壹換日和贖回時結算：你的價值超過「最高水位」的部分，抽 ${K.feePct}% 給經理人。虧了不抽。`,
      "最高水位壹開始是你申購的錢，再申購就壹起加；抽完之後水位升到新的高點，賠掉的要先賺回來才會再抽。",
      "績效費用單位付：從你的單位轉壹點給經理人，不動現金、不賣股。館友之間搬東西，不會多出籌碼。"]],
    ["自己管基金", [
      `撥錢進基金帳戶，價值 ${casNum(K.leadMin)} 以上可以打開「開放申購」（銀行或館友證，同壹個開關）。`,
      "開過基金帳戶之後，銀行最上面多壹個開關「我的錢包／基金帳戶」。切到基金帳戶，整個銀行換成紫色，股票、外匯頁就是用基金帳戶的錢下單；重新整理會回到我的錢包。撥錢、拿回在「基金」頁籤。",
      "基金帳戶能買賣館外股（台股、美股）和外匯，信用等級跟你自己的壹樣；錢包欠錢時不能新開槓桿。",
      "關掉「開放申購」：不收新申購，所有持有人自動排贖回，成交完才算關。",
      "公開的只有這檔基金的報酬、最大回檔、持股比例、最近 20 筆買賣、幾人持有。你看不到別人排隊中的申購、贖回。列表照名字排，不排名次。"]],
    ["兩位專員", [
      "理財專員阿利（銀行標題列的「理專」）：每天介紹壹檔基金，還有屬性測驗和公開說明書。他只介紹，不排名，也不碰錢。",
      `${CAS_ADVISOR.title}${CAS_ADVISOR.who}：欠了不少錢才會出現在借款頁，談借款延期、賣股還債。基金的事不歸他。`]],
  ];
}
