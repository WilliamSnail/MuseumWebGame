// 基金的資料、動作和共用零件（決定 0169 跟單、0182 併帳基金）：跟伺服器拿資料、送動作、小視窗（申購、贖回、停損、撥錢）、館友證的開關、規則那壹頁。
// 銀行「基金」頁籤的畫面在 bank_fundpage.js（總覽、清單）和 bank_funddesk.js（每壹檔的明細和操作）。
// 資料和動作都走 casinoCopy（functions/casino/copy.js）；錢怎麼算在 shared/casino/copy.js，這裡只畫畫面。
// 在基金帳戶下單＝銀行最上面切到基金帳戶（bank_lead.js），這裡只管撥錢、拿回、開關。
// 不 import ui_bank.js（不准繞圈）：面板、數字欄這些由 ui_bank.js 傳進來（kit）；館友證用 ADDONS.copyPass 叫這裡。
import { ADDONS, closeOnOutside, miniLayer, navTo, refreshQuiet, rerender, setChips } from "../../core/ui_core.js"; import { UI, bankSay, btn, h, note, snd } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { bankSfx } from "../../fx/bank_sfx.js";
import { NUM } from "../../../../shared/core/config.js";
import { casNum, casPx } from "../../../../shared/casino/core.js";
import { CAS_ADVISOR } from "../../../../shared/bank/advisor.js";
import { CAS_FUND } from "../../../../shared/casino/copy_text.js";
import { casTradeView } from "../../../../shared/stock/lev.js";
import { OUT_STOCKS } from "../../../../shared/stock/text.js";
import { fxPair } from "../../../../shared/stock/fx.js";
import { stNm } from "./bank_emo.js";
import { putHall } from "./bank_hall.js";
import { sayLine } from "./bank_fund_say.js";
import { fundShort, holdsOf, pendNote, pendOf, profileBox, warnBox, fundWorth } from "./bank_fundinfo.js";
import { taipeiDay, todayStr } from "../../../../shared/core/logic_base.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const NAMES = Object.fromEntries(OUT_STOCKS.map(s => [s.id, s]));
export const nameOf = id => (NAMES[id] ? stNm(NAMES[id]) : fxPair(id) ? fxPair(id).name : id);
// 成交的數量和價：外匯是多少外幣、匯率；股票是股、股價
const COIN = { USD: "美元", JPY: "日圓", EUR: "歐元" };
const fillText = t => { const p = fxPair(t.id); return p ? `${fmt(t.n)} ${COIN[p.base]} × ${(t.price / p.scale).toFixed(Math.round(Math.log10(p.scale)))}` : `${Number(t.n).toLocaleString("en-US", { maximumFractionDigits: 4 })} 股 × ${t.cur === "USD" ? "$" : ""}${casPx(t.price)}`; };
export const moneyTone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
export const pct = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v || 0) * 100).toFixed(1)}%`;
export const share = f => `${(f * 100 >= 10 ? Math.round(f * 100) : Math.round(f * 1000) / 10)}%`; // 占比
const shares = n => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 })} 股`;
export const unitText = n => (n == null ? "—" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const sideText = p => `${p.side === "short" ? "放空" : "做多"} ${p.lev}×`;
const fundCfg = cfg => cfg.fund || {};
export const minFee = cfg => (fundCfg(cfg).minFeePct != null ? fundCfg(cfg).minFeePct : 0.1);
export const minSub = cfg => (fundCfg(cfg).minSub != null ? fundCfg(cfg).minSub : cfg.followMin);

// ---------- 資料 ----------
const box = () => UI.copy || (UI.copy = { r: null, err: null, at: 0, loading: false, busy: false, leadAt: 0, leadLoading: false });
export const copyBox = box;
export const loggedIn = () => !!(NET && NET.loggedIn);
let bankHallView = null; // 動錢之後銀行其他頁的帳也要換新：換格式的函式由 ui_bank.js 給（bank_fundpage.js 轉交）
export const setHallView = fn => { bankHallView = fn; };
let pass = null; // 開著的館友證（一次只會有一本）：資料回來要重畫它。只記一個：放一串的話，重畫時又登記新的，會跑不完
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName); }; // 打字中不重畫（游標會跑掉）
function paint() { if (UI.screen === "bank" && (UI.bankTab === "copy" || UI.bankLead || (UI.bankTab === "stock" && !typing()))) refreshQuiet(); if (pass) { if (pass.alive()) pass.redraw(); else pass = null; } }
function take(r) {
  const C = box();
  C.r = Object.assign({}, C.r, r);
  if (r.bankHall && bankHallView) { putHall(bankHallView(r.bankHall)); }
  if (r.wallet) setChips(r.wallet.chips);
  bankSay(r);
}
export async function load() {
  const C = box();
  if (C.loading || !loggedIn()) return;
  C.loading = true;
  try { const r = await NET.call("casinoCopy", { op: "list" }); if (r && r.ok !== false) { take(r); C.err = null; } else C.err = (r && r.reason) || "基金現在讀不到。"; }
  catch (e) { C.err = (e && e.message) || "連不上銀行"; }
  finally { C.loading = false; C.at = Date.now(); paint(); }
}
// 誰買了我的基金（op "holders"）：打開自己的管理頁才讀，20 秒內不重讀
export async function holdersLoad() {
  const C = box();
  if (C.holdersLoading || !loggedIn() || (C.holdersAt && Date.now() - C.holdersAt < 20000)) return;
  C.holdersLoading = true;
  try { const r = await NET.call("casinoCopy", { op: "holders" }); C.holdersErr = !r || r.ok === false; if (!C.holdersErr) take(r); }
  catch (e) { C.holdersErr = true; }
  finally { C.holdersLoading = false; C.holdersAt = Date.now(); paint(); }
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
export const stale = () => { const C = box(); return !C.loading && (!C.at || Date.now() - C.at > 20000); };
// 股票頁的「基金」和持倉要同壹份資料（bank_copy_stock.js）：舊了就再拿
export function copyNeed() { if (loggedIn() && stale()) load(); return box(); }
// 到「基金」頁、打開某壹檔（key：館友的 uid、"mf:館方基金"、"me" 我自己管的；不給就是清單）。理專、館友證、股票頁都走這裡
export function openFundPage(key) { setLead(false); UI.bankTab = "copy"; UI.fundSel = key || null; UI.fundCat = null; UI.fundAct = "sub"; if (UI.screen === "bank") rerender(); else navTo("bank"); }
// 做一件事（casinoCopy）。回傳有沒有成功。market：基金帳戶下單時是 stock 還是 fx（挑音效）
export async function send(data, market) {
  const C = box();
  if (C.busy) return false;
  C.busy = true;
  let ok = false;
  try {
    const r = await NET.call("casinoCopy", data);
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法", "bad"); }
    else { ok = true; take(r); const act = { sub: "sub", mfSub: "sub", red: "red", mfRed: "red", lvOpen: "lv" }[data.op]; if (act && UI.fundAmts) UI.fundAmts[`${data.f ? "mf:" + data.f : data.uid}|${act}`] = 0; /* 送出去了：金額框清掉，不會再按壹次 */ bankSfx(data.op === "trade" ? market || "stock" : "bank", Object.assign({}, data, { op: SFX[data.op] || data.act2 })); (r.lines || []).forEach(t => note(t, "good")); }
  } catch (e) { note((e && e.message) || "連不上銀行", "bad"); }
  finally { C.busy = false; }
  if (ok) C.holdersAt = 0; // 撥錢、拿回以後名單要重算
  if (ok && ["sub", "red", "cancel", "setStop", "lvOpen", "lvClose", "lvCancel", "follow", "add", "stop", "leadSet", "npcSet", "redeem", "redeemCancel"].includes(data.op)) { C.at = 0; await load(); } else paint(); // 持有人數、列表要重拿
  return ok;
}
const SFX = { mfSub: "put", mfRed: "take", leadPut: "put", sub: "put", follow: "put", add: "put", leadTake: "take", red: "take", redeem: "take" }; // 錢放進去、拿回來的聲音跟存款壹樣

// ---------- 共用小零件 ----------
export const holdList = hold => (hold.length ? h("ul", { class: "bank-cp-hold" }, hold.map(x => h("li", null, h("b", null, nameOf(x.id)), h("span", null, shares(x.n)), h("em", null, fmt(x.value))))) : null);
export const levList = lev => (lev.length ? h("ul", { class: "bank-cp-hold" }, lev.map(p => h("li", null, h("b", null, nameOf(p.id), h("i", { class: "bank-dir " + p.side }, sideText(p))), h("span", null, `保證金 ${fmt(p.margin)}`), h("em", { class: moneyTone(p.eq - p.margin) }, fmt(p.eq))))) : null);
export const bars = rows => h("ul", { class: "bank-cp-bars" }, rows.map(([name, f]) => h("li", null, h("span", null, name), h("i", { "aria-hidden": "true" }, h("u", { style: { width: Math.min(100, f * 100) + "%" } })), h("b", null, share(f)))));
// 基金的比例：現股照占比，再加現金
export const mix = x => x.spot.map(s => [nameOf(s.id), s.f]).concat(x.cash > 0.0005 ? [["現金", x.cash]] : []);
// 開關：兩邊（銀行、館友證）長一樣
export const switchBtn = (on, onClick, off, label = "開放申購") => h("button", { type: "button", role: "switch", "aria-checked": String(!!on), class: "bank-cp-switch" + (on ? " on" : ""), disabled: off ? true : null, onClick },
  h("i", { "aria-hidden": "true" }, h("u")), h("span", null, h("b", null, label), h("small", null, on ? "開著" : "關著")));
const badge = n => h("span", { class: "bank-cp-badge" }, `開放申購・${fmt(n)} 人持有`);

// 小視窗：幾行說明＋一顆確認
export function askFund(title, sub, lines, okText, onOk) {
  const m = miniLayer(title, sub);
  m.card.classList.add("bank-cp-pop");
  m.layer.classList.add("sp-top"); // 館友證（nb-layer）上面也要看得到
  m.card.append(h("div", { class: "bank-confirm" }, lines.filter(Boolean).map(([k, v, cls]) => h("p", { class: cls || null }, h("span", null, k), h("b", null, v)))),
    h("div", { class: "bank-cp-acts" }, btn(okText, () => { m.close(); onOk(); }, "big primary"), btn("取消", () => m.close(), "big")));
  closeOnOutside(m);
}
// 關掉基金：銀行和館友證用同一個確認
export function toggleLead(on) {
  if (on) { send({ op: "leadSet", on: true }); return; }
  const R = box().r, n = R.myFollowers || 0, m = (R.copy && R.copy.lead && R.copy.lead.npcN) || 0;
  askFund("關掉「開放申購」", n || m ? `持有你基金的${n ? ` ${n} 人` : ""}${n && m ? "和" : ""}${m ? ` ${m} 位旅客` : ""}會自動排贖回。` : "現在沒有人持有你的基金。",
    [["不收新申購", "馬上生效"], ["持有人", n || m ? `自動排贖回，開盤成交（${[n ? `${n} 人` : "", m ? `旅客 ${m} 位` : ""].filter(Boolean).join("、")}）` : "沒有"], ["績效費", n || m ? "贖回時壹起結" : "沒有要結的"], m ? ["旅客", `${NUM.casino.copy.npcFund.offDays} 天內不會再來`] : null, ["你的基金帳戶", "錢和股票都還在"]], "確認關掉", () => send({ op: "leadSet", on: false }));
}
// 收不收旅客的錢（決定 0250）：預設收
export function npcSwitch(L) {
  const on = L.npcOk !== false, days = NUM.casino.copy.npcFund.offDays;
  const flip = () => (on ? askFund("不收旅客的錢", L.npcN ? `手上有你基金的 ${L.npcN} 位旅客會全部贖回。` : "現在沒有旅客持有你的基金。", [["旅客的贖回", "開盤成交，不收進出費"], ["之後要再收", `${days} 天後旅客才會再來`]], "確認關掉", () => send({ op: "npcSet", on: false })) : send({ op: "npcSet", on: true }));
  // 哪天起旅客才會來：還沒到開始日，或關掉（停止帶單）不到幾天又打開
  const start = NUM.casino.copy.npcFund.from, from = [start, L.npcFrom].filter(d => d > taipeiDay(Date.now())).sort().pop();
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const text = !on ? "旅客不能申購。" : !from ? "旅客也能申購。" : from >= "9000" ? "旅客暫時不能申購。" : from === start ? `${md(from)} 起旅客才能申購。` : `${md(from)} 起旅客才再來。`;
  return h("div", { class: "bank-fg-sw" }, switchBtn(on, flip, false, "收旅客的錢"), h("small", null, text));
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
export function subForm(kit, v, cfg, x, f, amt) { // amt：外面已經填好的金額
  const first = firstSub(f), fee = minFee(cfg), min = minSub(cfg);
  const m = miniLayer(`申購 ${fundShort(x)}`, `你手上有 ${fmt(v.cash)} 籌碼。錢進同壹個基金，淨值就是申購價；經理人 ${x.nick} 只從你賺到創新高的部分抽 ${cfg.feePct}% 績效費。`);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  const st = { amt: amt > 0 ? Math.floor(amt) : "", stop: f && f.stop != null ? f.stop : cfg.stopPct, ack: false };
  const why = () => (v.cash < min ? `申購最少 ${fmt(min)}，你的籌碼不夠。` : st.amt === "" || st.amt < min ? `最少申購 ${fmt(min)}。` : st.amt > v.cash ? `籌碼不夠，最多 ${fmt(v.cash)}。` : !(st.stop >= 0 && st.stop <= 90) ? "停損填 0 到 90。" : first && !st.ack ? "第壹次申購要先勾「我已詳閱公開說明書」。" : "");
  const go = btn("申購", () => { if (why()) return; const d = { op: "sub", uid: x.uid, amt: st.amt }; if (first) { d.ack = true; d.stop = st.stop; } send(d).then(ok => { if (ok) { m.close(); rerender(); } }); }, "big bank-btn gold");
  const hint = h("p", { class: "bank-hint", role: "status" });
  const sync = () => { const w = why(); hint.textContent = w; go.disabled = !!w; go.textContent = !w ? `申購 ${fmt(st.amt)}` : "申購"; };
  const amtField = kit.numField("申購多少", st.amt, y => { st.amt = y === "" ? "" : Math.floor(y); sync(); }, { min, step: 1 });
  const set = n => { st.amt = n; amtField.querySelector("input").value = String(n); sync(); };
  const chips = [...new Set([min, 100000, 1000000, 5000000].filter(n => n <= v.cash))].map(n => [wan(n), n]);
  m.card.append(amtField, h("div", { class: "bank-cp-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, t))),
    first ? kit.numField("停損", st.stop, y => { st.stop = y === "" ? 0 : Math.floor(y); sync(); }, { min: 0, step: 5, unit: "%" }) : null,
    first ? h("p", { class: "bank-cp-note" }, "你在這檔基金的價值賠掉這麼多 %，就自動排全部贖回。填 0 ＝不設。") : null,
    h("ul", { class: "bank-cp-rules" }, [CAS_FUND.seen, `進場要付進出費，至少 ${fee}%（照基金現在的持股算，不會比 ${fee}% 少）。`, "不是馬上成交：要等基金持有的市場開盤，照開盤後的淨值買單位。成交前可以取消。", "買進的價就是成交那刻的淨值，不用另外付差價。"].map(t => h("li", null, t))),
    first ? h("div", { class: "bank-fd-ackbox" }, warnBox(cfg), h("label", { class: "bank-fd-ack" }, h("input", { type: "checkbox", onChange: e => { st.ack = !!e.target.checked; sync(); } }), h("span", null, "我已詳閱公開說明書，並了解投資風險"))) : null,
    hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}
const KIND = { buy: "買進", sell: "賣出", open: "開倉", close: "平倉" };
const BY = { sub: "系統：有人申購", red: "系統：有人贖回" }; // 不是經理人自己下的單
// 現在的比例：現股、現金，有槓桿單就另外壹組
export const mixBars = x => [bars(mix(x)), x.lev.length ? [h("h3", null, `槓桿・放空　${x.lev.length} 筆`), bars(x.lev.map(p => [`${nameOf(p.id)} ${sideText(p)}（保證金）`, p.f]))] : null];
export function tradeList(x) {
  const trades = casTradeView({ tl: x.tl || [] });
  return trades.length ? h("ul", { class: "bank-cp-tl" }, trades.map(t => h("li", null, h("small", null, mdText(t.day)), h("b", null, nameOf(t.id)), h("span", null, `${KIND[t.kind] || t.kind}${t.lev ? `${t.side === "short" ? "放空" : "做多"} ${t.mult}×` : ""}　${fillText(t)}`), t.by ? h("em", { class: "bank-cp-sys" }, BY[t.by]) : null))) : h("p", { class: "bank-cp-note" }, "還沒有買賣紀錄。");
}
export const detailBody = x => [h("h3", null, "現在的比例"), ...mixBars(x).flat(), h("h3", null, "最近的買賣"), tradeList(x)];
// 基金明細的本文（股票頁用）：小檔案（最上面）、淨值線、比例和買賣、警語（最下面）
export const fundSheet = (x, cfg) => [profileBox(x, cfg), sayLine(x), navChart(x), ...detailBody(x), warnBox(cfg)];

// ---------- 淨值線（開帳那天算 100；撥進撥出不影響） ----------
export const mdText = d => String(d || "").slice(5).split("-").join("/");
export const sinceText = x => (x.since ? `${mdText(x.since)} 起算` : "");
// 淨值：淨值線（陣列）的最後壹點；伺服器直接給壹個數字也行
export const navLast = x => (Array.isArray(x.nav) ? (x.nav.length ? +x.nav[x.nav.length - 1][1] : null) : x.nav != null ? +x.nav : null);
// 淨值線的點 [日子, 淨值]：別人的在 nav；自己的 nav 是現在的淨值，線另外放在 navs
export const navLine = x => (Array.isArray(x.nav) ? x.nav : x.navs || []).filter(p => Number.isFinite(+p[1]));
// 今天漲跌：線的最後壹點要是今天的，跟前壹點比。今天還沒有動過就是 0
export const dayChg = x => { const n = navLine(x), a = n[n.length - 2], b = n[n.length - 1]; return a && b[0] === todayStr() && +a[1] > 0 ? +b[1] / +a[1] - 1 : 0; };
// 我自己管的那檔，換成跟別人的基金壹樣的形狀（伺服器給的清單不含自己）。沒開過基金帳戶回 null
export function ownFund(R) {
  const L = R && R.copy && R.copy.lead;
  if (!L) return null;
  const part = n => (L.eq > 0 ? n / L.eq : 0), line = navLine(L);
  return { uid: "me", own: true, on: L.on, nick: (NET && NET.me && NET.me.nick) || "我", name: L.name, short: L.short || "我的基金", risk: L.risk, since: L.since, nav: line.length ? line : L.nav, ret30: L.ret30, retAll: L.retAll, dd: L.dd,
    followers: R.holders ? R.holders.rows.length : R.myFollowers || L.holders || 0, cash: part(L.chips), spot: L.hold.map(x => ({ id: x.id, f: part(x.value) })).sort((a, b) => b.f - a.f), lev: L.lev.map(p => Object.assign({}, p, { f: part(p.margin) })), tl: L.tl || [], say: L.say && L.say.text ? L.say : null,
    value: L.ownValue != null ? L.ownValue : L.eq, put: L.put || 0 };
}
export function navChart(x) {
  const pts = navLine(x).map(p => +p[1]);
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
  const toBank = key => { o.leave(); openFundPage(key); };
  const flip = () => {
    if (!on && !(L && L.eq >= cfg.leadMin)) { toBank("me"); note(`基金帳戶值 ${fmt(cfg.leadMin)} 以上才能打開。在這裡撥錢。`); return; }
    toggleLead(!on);
  };
  return wrap(h("div", { class: "bank-cp-swrow" }, switchBtn(on, flip), on ? badge(n) : null),
    h("p", { class: "sp-note" }, on ? `${L.name ? `${L.name}・` : ""}基金帳戶值 ${fmt(L.eq)}・全部報酬 ${pct(L.retAll)}。` : L && L.eq >= cfg.leadMin ? "打開之後，館友可以申購你的基金，也看得到報酬、持股比例和最近的買賣。" : `要先在銀行撥 ${fmt(cfg.leadMin)} 以上進基金帳戶。`),
    h("div", { class: "sp-go" }, btn(hs.length ? `我持有的基金（${hs.length}）→` : "銀行的基金 →", () => toBank(hs.length ? null : "me"), "small")));
};

// ---------- 規則與小提示的「基金」那一頁（ui_bank.js 的 helpSections 叫） ----------
export function copyHelp() {
  const K = NUM.casino.copy, M = NUM.casino.mf, LV = K.fund.lv;
  return [
    ["基金是什麼", [
      "館友開放自己的「基金帳戶」，別人拿籌碼申購，就變成同壹檔基金的持有人。大家的錢放在壹起，經理人買賣，持有人照單位分賺賠。名字叫「主動式 ○○ 避險基金」。",
      "每檔基金有淨值（開帳那天算 100）和單位數。你的市值 ＝ 你的單位 × 淨值。撥進、拿回基金帳戶不影響淨值。",
      "淨值不是你的成本：申購價就是申購那刻的淨值。113 買、100 買都壹樣，買進後跟著之後的漲跌走。",
      "每檔基金有風險等級：基金裡只有現股是 RR4；有槓桿單或外匯部位是 RR5。",
      "經理人和持有人在同壹檔裡賺賠壹樣，績效費另外算。基金裡有別人的錢時，經理人自己要留壹部分單位（至少 100 萬或基金的 5%，取大的），不能全拿走。",
      "有人申購、贖回時，系統會照持股比例買賣基金的持股；經理人會收到通知，最近買賣標「系統」。"]],
    ["基金頁怎麼看", [
      "最上面是你的基金總值，分成四格：我管的、館方、館友、做高放空。點壹格，下面的清單只留那壹類；再點壹次就看全部。",
      "「要注意的」：等開盤的單、還沒入帳的錢、快要強制平倉的部位、正在結束的基金。",
      "「全部的基金」照順序排：自己管的（紫色）、持有的、還沒買的。點壹檔就看它的明細，申購、贖回、做高・放空都在那裡。",
      "「今天」跟前壹天最後的淨值比；總賺賠是現在的市值減掉還放在裡面的本錢。",
      "自己管的基金只算你自己那幾單位，館友放進來的錢不算你的。投資首頁的「基金」還多算等成交的錢和還沒入帳的贖回，所以會比這裡多壹點。"]],
    ["怎麼申購、贖回", [
      `在股票頁的「基金」那組、或銀行「基金」頁籤，挑壹檔，最少申購 ${casNum(K.followMin)}。同時最多持有 ${K.maxFollow} 檔。帳號要開滿 ${K.ageDays} 天。`,
      "第壹次申購要先勾「我已詳閱公開說明書，並了解投資風險」，不勾不能按。",
      "申購、贖回都不是馬上成交：要等基金持有的市場開盤，照開盤後的淨值成交。休市（週末、假日）就排到下次開盤。成交前隨時可以取消，錢和單位原封不動。",
      "進出都要付進出費，單邊至少 0.1%，照基金現在的持股算；費留在基金裡，補基金買賣的成本。",
      "壹次最多贖回基金淨值的 25%，超過的照下單順序排到下壹個開盤。贖回可以壹部分，也可以全部。"]],
    ["館方基金", [
      "館方基金由館方管，持股固定，規則跟館友的不壹樣：市場開盤時下單馬上成交，收盤時才排到下次開盤。明細最上面有今天和近 7 日的漲跌。",
      `最少申購 ${casNum(M.minAmt)}，申購收 ${M.inPct}% 手續費${M.outPct ? `，贖回收 ${M.outPct}%` : "，贖回不收"}。贖回的錢在成交後下壹次 05:00 入帳。沒有停損，也沒有績效費。`]],
    ["做高・放空", [
      `不買基金，拿保證金賭館友那檔的淨值：做高賭漲、放空賭跌，可以開 1 到 ${LV.max} 倍，賺賠照倍數算。保證金最少 ${casNum(LV.minMargin)}。`,
      "開倉和平倉都要等基金持有的市場開盤，照那時的淨值成交。",
      `剩下的保證金掉到開倉時的 ${NUM.casino.fx.forcePct || 30}% 以下就強制平倉。淨值壹次跳太多，賠超過保證金的部分要自己補，不夠就記成借款。`,
      "留過夜每天收費：做高收利息，放空收借券費。"]],
    ["停損", [
      `申購時設停損（預設 ${K.stopPct}%，填 0 不設）：你在這檔的價值掉到投入的這麼多 %，就自動排壹筆全部贖回，開盤成交。所以停損價和成交價之間的跳空是你自己的。`,
      "之後在銀行「基金」點那壹檔，按「停損」那壹格改。"]],
    ["績效費", [
      `每週壹換日和贖回時結算：你的價值超過「最高水位」的部分，抽 ${K.feePct}% 給經理人。虧了不抽。`,
      "最高水位壹開始是你申購的錢，再申購就壹起加；抽完之後水位升到新的高點，賠掉的要先賺回來才會再抽。",
      "績效費用單位付：從你的單位轉壹點給經理人，不動現金、不賣股。館友之間搬東西，不會多出籌碼。"]],
    ["自己管基金", [
      `撥錢進基金帳戶，價值 ${casNum(K.leadMin)} 以上可以打開「開放申購」（銀行或館友證，同壹個開關）。`,
      "開過基金帳戶之後，銀行最上面多壹個開關「我的錢包／基金帳戶」。切到基金帳戶，整個銀行換成紫色，股票、外匯頁就是用基金帳戶的錢下單；重新整理會回到我的錢包。撥錢、拿回在「基金」頁籤裡你自己那壹檔（紫色的）。",
      "基金帳戶能買賣館外股（台股、美股）和外匯，信用等級跟你自己的壹樣；錢包欠錢時不能新開槓桿。",
      "關掉「開放申購」：不收新申購，所有持有人自動排贖回，成交完才算關。",
      "公開的只有這檔基金的報酬、最大回檔、持股比例、最近 20 筆買賣、幾人持有。你看不到別人排隊中的申購、贖回。列表照名字排，不排名次。"]],
    ["兩位專員", [
      "理財專員阿利（銀行標題列的「理專」）：每天介紹壹檔基金，還有屬性測驗和公開說明書。他只介紹，不排名，也不碰錢。",
      `${CAS_ADVISOR.title}${CAS_ADVISOR.who}：欠了不少錢才會出現在借款頁，談借款延期、賣股還債。基金的事不歸他。`]],
  ];
}
