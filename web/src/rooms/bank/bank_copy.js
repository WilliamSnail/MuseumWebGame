// 跟單的畫面（決定 0169、翊文 12-01「像 eToro 那樣玩家跟玩家跟單」）：銀行「跟單」頁籤（找人跟、我跟的、我帶單、在帶單帳戶買賣）、館友證的開關和小牌、規則那一頁。
// 資料和動作都走 casinoCopy（functions/casino/copy.js）；錢怎麼算在 shared/casino/copy.js，這裡只畫畫面。
// 不 import ui_bank.js（不准繞圈）：股票頁的下單單、部位卡、面板這些由 ui_bank.js 傳進來（kit）；館友證用 ADDONS.copyPass 叫這裡。
import { ADDONS, UI, bankSay, btn, closeOnOutside, h, miniLayer, navTo, note, rerender, setChips, snd } from "../../core/ui_core.js";
import { NET } from "../../core/net_firebase.js";
import { bankSfx } from "../../fx/bank_sfx.js";
import { NUM } from "../../../../shared/core/config.js";
import { casNum, casPx } from "../../../../shared/casino/core.js";
import { casLevPidNo, casTradeView } from "../../../../shared/casino/stock_lev.js";
import { OUT_STOCKS } from "../../../../shared/stock/text.js";
import { FX_IDS, FX_PAIRS, fxPair } from "../../../../shared/stock/fx.js";
import { fxPane } from "./bank_fx.js";
import { stNm } from "./bank_emo.js";
import { tradesPanel } from "./bank_trades.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const NAMES = Object.fromEntries(OUT_STOCKS.map(s => [s.id, s]));
const nameOf = id => (NAMES[id] ? stNm(NAMES[id]) : fxPair(id) ? fxPair(id).name : id);
// 成交的數量和價：外匯是多少外幣、匯率；股票是股、股價
const COIN = { USD: "美元", JPY: "日圓", EUR: "歐元" };
const fillText = t => { const p = fxPair(t.id); return p ? `${fmt(t.n)} ${COIN[p.base]} × ${(t.price / p.scale).toFixed(Math.round(Math.log10(p.scale)))}` : `${fmt(t.n)} 股 × ${casPx(t.price)}`; };
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const pct = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v || 0) * 100).toFixed(1)}%`;
const share = f => `${(f * 100 >= 10 ? Math.round(f * 100) : Math.round(f * 1000) / 10)}%`; // 占比
const shares = n => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 })} 股`;
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const sideText = p => `${p.side === "short" ? "放空" : "做多"} ${p.lev}×`;

// ---------- 資料 ----------
const box = () => UI.copy || (UI.copy = { r: null, err: null, at: 0, loading: false, busy: false });
const loggedIn = () => !!(NET && NET.loggedIn);
let bankHallView = null; // 動錢之後銀行其他頁的帳也要換新：換格式的函式由 ui_bank.js 給
let pass = null; // 開著的館友證（一次只會有一本）：資料回來要重畫它。只記一個：放一串的話，重畫時又登記新的，會跑不完
function paint() { if (UI.screen === "bank" && UI.bankTab === "copy") rerender(); if (pass) { if (pass.alive()) pass.redraw(); else pass = null; } }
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
  try { const r = await NET.call("casinoCopy", { op: "list" }); if (r && r.ok !== false) { take(r); C.err = null; } else C.err = (r && r.reason) || "跟單現在讀不到。"; }
  catch (e) { C.err = (e && e.message) || "連不上銀行"; }
  finally { C.loading = false; C.at = Date.now(); paint(); }
}
const stale = () => { const C = box(); return !C.loading && (!C.at || Date.now() - C.at > 20000); };
// 做一件事（casinoCopy）。回傳有沒有成功
async function send(data) {
  const C = box();
  if (C.busy) return false;
  C.busy = true;
  let ok = false;
  try {
    const r = await NET.call("casinoCopy", data);
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法", "bad"); }
    else { ok = true; take(r); bankSfx(data.op === "trade" ? "stock" : "bank", Object.assign({}, data, { op: SFX[data.op] || data.act2 })); (r.lines || []).forEach(t => note(t, "good")); }
  } catch (e) { note((e && e.message) || "連不上銀行", "bad"); }
  finally { C.busy = false; }
  if (ok && ["follow", "add", "stop", "leadSet"].includes(data.op)) { C.at = 0; await load(); } else paint(); // 跟的人數、列表要重拿
  return ok;
}
const SFX = { leadPut: "put", follow: "put", add: "put", leadTake: "take" }; // 錢放進去、拿回來的聲音跟存款壹樣

// ---------- 共用小零件 ----------
const stat = (label, value, cls, big) => h("div", { class: "bank-cp-stat" + (big ? " big" : "") }, h("span", null, label), h("b", { class: cls || null }, value));
const retStats = (ret30, retAll, dd) => [stat("近 30 天", pct(ret30), tone(ret30)), stat("全部", pct(retAll), tone(retAll)), stat("最大回檔", `${(Math.abs(dd || 0) * 100).toFixed(1)}%`)];
const holdList = (hold, empty) => (hold.length ? h("ul", { class: "bank-cp-hold" }, hold.map(x => h("li", null, h("b", null, nameOf(x.id)), h("span", null, shares(x.n)), h("em", null, fmt(x.value))))) : empty ? h("p", { class: "bank-meta sm" }, empty) : null);
const levList = lev => (lev.length ? h("ul", { class: "bank-cp-hold" }, lev.map(p => h("li", null, h("b", null, nameOf(p.id), h("i", { class: "bank-dir " + p.side }, sideText(p))), h("span", null, `保證金 ${fmt(p.margin)}`), h("em", { class: tone(p.eq - p.margin) }, fmt(p.eq))))) : null);
const bars = rows => h("ul", { class: "bank-cp-bars" }, rows.map(([name, f]) => h("li", null, h("span", null, name), h("i", { "aria-hidden": "true" }, h("u", { style: { width: Math.min(100, f * 100) + "%" } })), h("b", null, share(f)))));
// 帶單者的比例：現股照占比，再加現金
const mix = x => x.spot.map(s => [nameOf(s.id), s.f]).concat(x.cash > 0.0005 ? [["現金", x.cash]] : []);
// 開關：兩邊（銀行、館友證）長一樣
const switchBtn = (on, onClick, off) => h("button", { type: "button", role: "switch", "aria-checked": String(!!on), class: "bank-cp-switch" + (on ? " on" : ""), disabled: off ? true : null, onClick },
  h("i", { "aria-hidden": "true" }, h("u")), h("span", null, h("b", null, "讓人跟單"), h("small", null, on ? "開著" : "關著")));
const badge = n => h("span", { class: "bank-cp-badge" }, `帶單中・${fmt(n)} 人跟`);

// 小視窗：幾行說明＋一顆確認
function ask(title, sub, lines, okText, onOk) {
  const m = miniLayer(title, sub);
  m.card.classList.add("bank-cp-pop");
  m.layer.classList.add("sp-top"); // 館友證（nb-layer）上面也要看得到
  m.card.append(h("div", { class: "bank-confirm" }, lines.filter(Boolean).map(([k, v, cls]) => h("p", { class: cls || null }, h("span", null, k), h("b", null, v)))),
    h("div", { class: "bank-cp-acts" }, btn(okText, () => { m.close(); onOk(); }, "big primary"), btn("取消", () => m.close(), "big")));
  closeOnOutside(m);
}
// 關掉帶單：銀行和館友證用同一個確認
function toggleLead(on) {
  if (on) { send({ op: "leadSet", on: true }); return; }
  const n = box().r.myFollowers || 0;
  ask("關掉「讓人跟單」", n ? `跟你的 ${n} 人會停止跟單。` : "現在沒有人跟你。",
    [["跟你的人", n ? `開盤時賣掉、停止跟單（${n} 人）` : "沒有"], ["抽成", n ? "先結壹次" : "沒有要結的"], ["你的帶單帳戶", "錢和股票都還在"]], "確認關掉", () => send({ op: "leadSet", on: false }));
}
// 輸入金額的小視窗（撥進、拿回、加錢）
function amountPop(kit, title, sub, max, verb, then, quick) {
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

// ---------- 找人跟 ----------
function followForm(kit, v, cfg, lead) {
  const m = miniLayer(`跟 ${lead.nick} 的單`, `你手上有 ${fmt(v.cash)} 籌碼。`);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  const st = { amt: "", stop: cfg.stopPct };
  const go = btn("開始跟單", () => { if (!why()) send({ op: "follow", uid: lead.uid, amt: st.amt, stop: st.stop }).then(ok => { if (ok) { UI.copyView = "mine"; m.close(); rerender(); } }); }, "big bank-btn gold");
  const why = () => (v.cash < cfg.followMin ? `跟單最少 ${fmt(cfg.followMin)}，你的籌碼不夠。` : st.amt === "" ? `最少撥 ${fmt(cfg.followMin)}。` : st.amt < cfg.followMin ? `最少撥 ${fmt(cfg.followMin)}。` : st.amt > v.cash ? `籌碼不夠，最多 ${fmt(v.cash)}。` : !(st.stop >= 0 && st.stop <= 90) ? "停損填 0 到 90。" : "");
  const hint = h("p", { class: "bank-hint", role: "status" });
  const sync = () => { const w = why(); hint.textContent = w; go.disabled = !!w; go.textContent = !w ? `開始跟單 ${fmt(st.amt)}` : "開始跟單"; };
  const amtField = kit.numField("撥多少", "", x => { st.amt = x === "" ? "" : Math.floor(x); sync(); }, { min: cfg.followMin, step: 1 });
  const stopField = kit.numField("停損", st.stop, x => { st.stop = x === "" ? 0 : Math.floor(x); sync(); }, { min: 0, step: 5, unit: "%" });
  const set = n => { st.amt = n; amtField.querySelector("input").value = String(n); sync(); };
  const chips = [...new Set([cfg.followMin, 100000, 1000000, 5000000].filter(n => n <= v.cash))].map(n => [wan(n), n]);
  m.card.append(amtField, h("div", { class: "bank-cp-chips" }, chips.map(([t, n]) => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, t))),
    stopField, h("p", { class: "bank-cp-note" }, `這筆錢賠掉這麼多 % 就自動全賣、停止。填 0 ＝不設。`),
    h("ul", { class: "bank-cp-rules" }, [`照 ${lead.nick} 的比例，自動買賣館外股、槓桿和外匯。`, "休市的股票等開盤才買賣。", `每週一結算：賺到創新高的部分，抽 ${cfg.feePct}% 給 ${lead.nick}。虧了不抽。`].map(t => h("li", null, t))),
    hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}
function leadDetail(kit, v, cfg, x, following) {
  const m = miniLayer(`${x.nick} 的帶單帳戶`, `${fmt(x.followers)} 人在跟。`);
  m.card.classList.add("bank-cp-pop", "bank-cp-detail");
  const trades = casTradeView({ tl: x.tl });
  const KIND = { buy: "買進", sell: "賣出", open: "開倉", close: "平倉" };
  m.card.append(h("div", { class: "bank-cp-stats" }, retStats(x.ret30, x.retAll, x.dd)),
    h("h3", null, "現在的比例"), bars(mix(x)),
    ...(x.lev.length ? [h("h3", null, `槓桿・放空　${x.lev.length} 筆`), bars(x.lev.map(p => [`${nameOf(p.id)} ${sideText(p)}（保證金）`, p.f]))] : []), // append 不會攤平陣列（12-04 翊文截圖：印出 [object HTMLHeadingElement]）
    h("h3", null, "最近的買賣"),
    trades.length ? h("ul", { class: "bank-cp-tl" }, trades.map(t => h("li", null, h("small", null, String(t.day || "").slice(5).split("-").join("/")), h("b", null, nameOf(t.id)), h("span", null, `${KIND[t.kind] || t.kind}${t.lev ? `${t.side === "short" ? "放空" : "做多"} ${t.mult}×` : ""}　${fillText(t)}`)))) : h("p", { class: "bank-cp-note" }, "還沒有買賣紀錄。"),
    h("div", { class: "bank-cp-acts" }, following ? null : btn("跟單", () => { m.close(); followForm(kit, v, cfg, x); }, "big primary"), btn("關閉", () => m.close(), "big")));
  closeOnOutside(m);
}
function findPane(kit, v, R) {
  const cfg = R.copy.cfg, leads = R.leads || [], mine = new Set(R.copy.follows.map(f => f.uid)), full = mine.size >= cfg.maxFollow;
  return kit.panel("跟誰的單", `照名字排・最多同時跟 ${cfg.maxFollow} 位`,
    leads.length ? h("div", { class: "bank-cp-leads" }, leads.map(x => {
      const on = mine.has(x.uid);
      return h("article", { class: "bank-cp-lead" },
        h("header", null, h("b", null, x.nick), h("small", null, `${fmt(x.followers)} 人在跟`)),
        h("div", { class: "bank-cp-stats" }, retStats(x.ret30, x.retAll, x.dd)),
        h("p", { class: "bank-cp-top" }, x.spot.length ? mix(x).slice(0, 3).map(([n, f]) => h("span", null, n, h("b", null, share(f)))) : h("span", null, "現在全是現金"), x.lev.length ? h("span", { class: "lev" }, `槓桿 ${x.lev.length} 筆`) : null),
        h("div", { class: "bank-cp-acts" }, btn("看明細 →", () => leadDetail(kit, v, cfg, x, on), "bank-btn"),
          on ? btn("已在跟 →", () => { UI.copyView = "mine"; rerender(); }, "bank-btn") : btn("跟單", () => followForm(kit, v, cfg, x), "bank-btn gold", { disabled: full ? true : null })));
    })) : h("p", { class: "bank-empty-dark" }, "現在還沒有人開「讓人跟單」。你可以到「我帶單」當第壹位。"),
    full ? h("p", { class: "bank-why" }, `你已經跟滿 ${cfg.maxFollow} 位，停掉壹位才能再跟。`) : null,
    h("p", { class: "bank-meta sm" }, `跟單賺到創新高的部分，每週一抽 ${cfg.feePct}% 給帶單者。虧了不抽。`));
}

// ---------- 我跟的單 ----------
function minePane(kit, v, R) {
  const cfg = R.copy.cfg, fs = R.copy.follows;
  return kit.panel("我跟的單", fs.length ? `${fs.length}／${cfg.maxFollow} 位` : "還沒有",
    fs.length ? h("div", { class: "bank-cp-leads" }, fs.map(f => h("article", { class: "bank-cp-follow" + (f.end ? " end" : "") },
      h("header", null, h("b", null, f.nick), f.end ? h("small", { class: "bank-cp-ending" }, "正在結束，等開盤賣完") : null),
      h("div", { class: "bank-cp-stats" }, stat("現在值", fmt(f.eq), null, true), stat("報酬", pct(f.ret), tone(f.ret), true)),
      h("div", { class: "bank-cp-stats small" }, stat("撥進", fmt(f.put)), stat("最高水位", fmt(f.hwm)), stat("付過抽成", fmt(f.paid)), stat("停損", f.stop ? `${f.stop}%` : "不設"), f.owe > 0 ? stat("欠的抽成", fmt(f.owe)) : null),
      f.owe > 0 ? h("p", { class: "bank-why" }, "帳戶現金不夠付抽成，系統會先賣壹點股票湊現金再付。") : null,
      holdList(f.hold, f.lev.length ? null : "還沒買進：開盤後照比例自動買。"), levList(f.lev),
      f.hold.length || f.lev.length ? h("p", { class: "bank-meta sm" }, `現金 ${fmt(f.chips)}`) : null,
      h("div", { class: "bank-cp-acts" }, btn("加錢", () => amountPop(kit, `跟 ${f.nick} 的單加錢`, `你手上有 ${fmt(v.cash)} 籌碼。`, Math.max(0, v.cash), "加錢", n => send({ op: "add", uid: f.uid, amt: n })), "bank-btn gold", { disabled: f.end ? true : null }),
        btn("停止跟單", () => ask(`停止跟 ${f.nick} 的單`, "股票和槓桿會全部賣掉，錢回到你手上。", [["現在值", fmt(f.eq)], ["什麼時候賣", "開盤時（休市的等開盤）"], ["抽成", `賺到創新高的部分抽 ${cfg.feePct}%`], f.owe > 0 ? ["欠的抽成", fmt(f.owe)] : null], "確認停止", () => send({ op: "stop", uid: f.uid })), "bank-btn", { disabled: f.end ? true : null }))))) :
      [h("p", { class: "bank-empty-dark" }, "挑壹位館友跟單，錢會照他的持股比例自動買賣。"), h("div", { class: "bank-cp-acts" }, btn("找人跟 →", () => { UI.copyView = "find"; rerender(); }, "bank-btn gold"))]);
}

// ---------- 我帶單 ----------
function leadPane(kit, v, R) {
  const cfg = R.copy.cfg, L = R.copy.lead, n = R.myFollowers || 0, eq = L ? L.eq : 0;
  const can = eq >= cfg.leadMin;
  const put = () => amountPop(kit, "撥進帶單帳戶", `從你的籌碼撥。手上有 ${fmt(v.cash)}。`, Math.max(0, v.cash), "撥進", amt => send({ op: "leadPut", amt }), [1000000, 5000000, 10000000]);
  return kit.panel("我的帶單帳戶", L && L.on ? "" : "還沒開放給人跟",
    h("div", { class: "bank-cp-swrow" }, switchBtn(L && L.on, () => toggleLead(!(L && L.on)), !(L && L.on) && !can), L && L.on ? badge(n) : null),
    L && L.on ? h("p", { class: "bank-meta sm" }, "館友看得到這個帳戶的報酬、持股比例、最近的買賣；你別的錢看不到。") : !can ? h("p", { class: "bank-why" }, `帳戶值 ${fmt(cfg.leadMin)} 以上才能打開（現在 ${fmt(eq)}）。`) : h("p", { class: "bank-meta sm" }, "打開之後館友看得到這個帳戶的報酬、持股比例、最近的買賣；你別的錢看不到。"),
    L ? [h("div", { class: "bank-cp-stats" }, stat("帳戶值", fmt(eq), null, true), stat("全部", pct(L.retAll), tone(L.retAll), true)),
      h("div", { class: "bank-cp-acts" }, btn("在帳戶裡買賣 →", () => { UI.copyTrade = true; rerender(); }, "bank-btn gold bank-cp-main"), btn("撥進", put, "bank-btn"),
        btn("拿回", () => amountPop(kit, "從帶單帳戶拿回", `只能拿現金。現在 ${fmt(L.chips)}。`, L.chips, "拿回", amt => send({ op: "leadTake", amt }), [1000000, 5000000, 10000000]), "bank-btn", { disabled: L.chips > 0 ? null : true })),
      h("div", { class: "bank-cp-stats small" }, stat("現金", fmt(L.chips)), stat("近 30 天", pct(L.ret30), tone(L.ret30)), stat("最大回檔", `${(L.dd * 100).toFixed(1)}%`), stat("收到的抽成", fmt(R.copy.earn))),
      holdList(L.hold, L.lev.length ? null : "帳戶裡還沒有股票。"), levList(L.lev)]
      : [h("div", { class: "bank-cp-acts" }, btn("撥錢進帶單帳戶", put, "bank-btn gold bank-cp-main")),
        h("ul", { class: "bank-cp-rules" }, ["在帳戶裡買賣館外股和槓桿，跟你的人照比例跟著做。", `跟你的人賺到創新高的部分，每週一抽 ${cfg.feePct}% 給你。`].map(t => h("li", null, t)))]);
}

// ---------- 在帶單帳戶裡買賣（沿用股票頁的下單單、部位卡；只有館外股，不能掛單） ----------
// 帶單帳戶的外匯：跟銀行外匯頁同一套，只是動作送到帶單帳戶（掛單、取消的名字不一樣）
const FX_ACT = { order: "fxOrder", cancel: "fxCancel" };
function tradeView(kit, v, R) {
  const L = R.copy.lead, S = R.leadStocks, back = () => { UI.copyTrade = false; rerender(); };
  const market = S.fx && UI.copyMarket === "fx" ? "fx" : "stk";
  const markets = S.fx ? kit.seg([["stk", "館外股"], ["fx", "外匯"]], market, k => { UI.copyMarket = k; rerender(); }, "kind bk-kinds") : null;
  const top = [h("div", { class: "bank-cp-back" }, btn("← 回帶單帳戶", back, "bank-btn small")), L.on ? h("p", { class: "bank-meta sm" }, `跟你的 ${R.myFollowers || 0} 人會照比例跟著做。`) : null, markets];
  if (market === "fx") {
    const fxAct = (a, data) => { const { op, ...rest } = data; return send(Object.assign(rest, { op: "trade", act2: FX_ACT[op] || op })); };
    return h("div", { class: "bank-cp-fx" }, kit.panel("在帶單帳戶買賣", `帳戶現金 ${fmt(L.chips)}`, ...top),
      fxPane({ cash: L.chips, fx: S.fx }, { panel: kit.panel, seg: kit.seg, numField: kit.numField, confirmTrade: kit.confirmTrade, bankDo: fxAct }),
      tradesPanel((S.trades || []).filter(t => FX_IDS.includes(t.id)), "std"));
  }
  const list = S.list.filter(s => s.kind === "out");
  list.forEach(s => { s.session = kit.twSess(S, s); s.tk = "lead:"; });
  const held = s => s.mine > 0 || s.frac > 0 || (S.positions || []).some(p => p.sid === s.id);
  const cur = list.find(s => s.id === UI.copyStock) || list.find(held) || list.find(s => !s.halted) || list[0];
  const act = (a, data) => { const { op, pid, ...rest } = data; if (pid != null) rest.no = casLevPidNo(pid); return send(Object.assign(rest, { op: "trade", act2: op })); };
  const sess = s => (s.halted ? "・休市" : "");
  const opt = s => h("option", { value: s.id, selected: s === cur ? true : null }, `${s.name}　${casPx(s.price)}${held(s) ? "　●持有" : ""}${sess(s)}`);
  const groups = [["持有中", list.filter(held)], ["台股", list.filter(s => s.market === "tw" && !held(s))], ["美股", list.filter(s => s.market !== "tw" && !held(s))]].filter(g => g[1].length);
  const sel = h("select", { class: "bank-cp-sel", "aria-label": "選股票", onChange: e => { UI.copyStock = e.target.value; rerender(); } }, groups.map(([t, g]) => h("optgroup", { label: t }, g.map(opt))));
  const tabs = [["spot", "現股"]].concat(S.lev ? [["lev", "槓桿・放空"]] : []), tab = tabs.some(t => t[0] === UI.copyTab) ? UI.copyTab : "spot";
  const vL = { cash: L.chips, demo: false, stocks: S };
  const own = cur.mine > 0 || cur.frac > 0;
  const positions = S.positions || [];
  return h("div", { class: "bank-cols bank-cp-trading" },
    h("div", { class: "bank-stack" }, kit.panel("在帶單帳戶買賣", `帳戶現金 ${fmt(L.chips)}`,
      ...top,
      h("label", { class: "bank-cp-pick" }, h("span", null, "股票"), sel),
      h("div", { class: "bank-quote" }, h("b", { class: "bank-num big" }, casPx(cur.price)), h("span", { class: "bank-chg " + tone(cur.chg) }, `${cur.chg > 0 ? "▲" : cur.chg < 0 ? "▼" : "－"} ${(Math.abs(cur.chg) * 100).toFixed(1)}%`)),
      h("p", { class: "bank-meta" }, own ? ["帳戶裡有 ", h("b", null, shares((cur.mine || 0) + (cur.frac || 0)))] : "帳戶裡還沒有這支。"),
      tabs.length > 1 ? kit.seg(tabs, tab, k => { UI.copyTab = k; rerender(); }, "kind bk-kinds") : null,
      tab === "lev" ? kit.levTrade(vL, S, cur, act) : kit.spotTrade(vL, S, cur, act),
      kit.chart(cur))),
    h("div", { class: "bank-stack" },
      positions.length ? kit.panel("帳戶的部位", `${positions.length} 筆・當天壹定平倉`, h("div", { class: "bank-poslist" }, positions.map(p => kit.positionCard(S, p, S.list, act)))) : null,
      kit.panel("帳戶的持股", `值 ${fmt(L.eq)}`, holdList(L.hold, "還沒有股票。")),
      tradesPanel(S.trades, "std")));
}

// ---------- 銀行的「跟單」頁籤 ----------
export function copyPane(v, kit) {
  bankHallView = kit.bankHallView;
  const msg = (t, again) => h("div", { class: "bank-cols" }, kit.panel("跟單", "", h("p", { class: "bank-empty-dark" }, t), again ? h("div", { class: "bank-cp-acts" }, btn("再試壹次", () => { box().at = 0; box().err = null; load(); rerender(); }, "bank-btn gold")) : null));
  if (!loggedIn()) return msg("登入之後才看得到跟單。");
  const C = box();
  if (stale()) load();
  const R = C.r;
  if (!R || !R.copy || !R.leads) return msg(C.err || "正在拿跟單資料……", !!C.err);
  if (UI.copyTrade && R.copy.lead && R.leadStocks) return tradeView(kit, v, R);
  const n = R.copy.follows.length;
  const phone = window.innerWidth < 761 || window.innerHeight < 501;
  const views = (phone ? [["find", "找人跟"]] : []).concat([["mine", n ? `我跟的 ${n}` : "我跟的"], ["lead", R.copy.lead && R.copy.lead.on ? "我帶單中" : "我帶單"]]);
  const def = phone ? (n ? "mine" : "find") : n || !R.copy.lead ? "mine" : "lead";
  const cur = views.some(x => x[0] === UI.copyView) ? UI.copyView : def;
  const sw = kit.seg(views, cur, k => { UI.copyView = k; rerender(); }, "kind bk-kinds bank-cp-views");
  const pane = cur === "find" ? findPane(kit, v, R) : cur === "lead" ? leadPane(kit, v, R) : minePane(kit, v, R);
  if (phone) return h("div", { class: "bank-cols bank-cp phone" }, sw, pane);
  return h("div", { class: "bank-cols bank-cp" }, h("div", { class: "bank-stack" }, findPane(kit, v, R)), h("div", { class: "bank-stack" }, sw, pane));
}

// ---------- 館友證：同一個開關＋「帶單中・N 人跟」 ----------
// o = { redraw（資料回來重畫館友證）, alive()（館友證還開著嗎）, leave()（關掉館友證）}
ADDONS.copyPass = o => {
  if (!NUM.casino.copy.on || !loggedIn()) return null;
  pass = o;
  const C = box();
  if (stale()) load();
  const R = C.r;
  const wrap = (...kids) => h("section", { class: "sp-sec bank-cp-pass" }, h("h3", null, "跟單"), ...kids);
  if (!R || !R.copy) return wrap(h("p", { class: "sp-note" }, C.err || "讀取中……"));
  const cfg = R.copy.cfg, L = R.copy.lead, on = !!(L && L.on), n = R.myFollowers || 0;
  const toBank = view => { o.leave(); UI.bankTab = "copy"; UI.copyView = view; UI.copyTrade = false; navTo("bank"); };
  const flip = () => {
    if (!on && !(L && L.eq >= cfg.leadMin)) { toBank("lead"); note(`帶單帳戶值 ${fmt(cfg.leadMin)} 以上才能打開。在這裡撥錢。`); return; }
    toggleLead(!on);
  };
  return wrap(h("div", { class: "bank-cp-swrow" }, switchBtn(on, flip), on ? badge(n) : null),
    h("p", { class: "sp-note" }, on ? `帶單帳戶值 ${fmt(L.eq)}・全部報酬 ${pct(L.retAll)}。` : L && L.eq >= cfg.leadMin ? "打開之後，館友看得到帶單帳戶的報酬、持股比例和最近的買賣。" : `要先在銀行撥 ${fmt(cfg.leadMin)} 以上進帶單帳戶。`),
    h("div", { class: "sp-go" }, btn(R.copy.follows.length ? `我跟的單（${R.copy.follows.length}）→` : "銀行的跟單 →", () => toBank(R.copy.follows.length ? "mine" : "lead"), "small")));
};

// ---------- 規則與小提示的「跟單」那一頁（ui_bank.js 的 helpSections 叫） ----------
export function copyHelp() {
  const K = NUM.casino.copy;
  return [
    ["怎麼跟", [
      `在「跟單」頁籤挑壹位館友，撥一筆籌碼（最少 ${casNum(K.followMin)}）。壹個人最多同時跟 ${K.maxFollow} 位。帳號要開滿 ${K.ageDays} 天。`,
      "照那位館友帶單帳戶的持股比例，自動買賣館外股、槓桿和外匯。跟的是比例，不是股數，成交價照你跟到那時的價。",
      `差不到 ${K.driftPct}% 或不到 ${casNum(K.minTrade)} 籌碼的調整先不做。休市的股票等開盤。`,
      "槓桿倍數超過你的信用等級，就用你能開的最高倍；現金不夠付保證金會縮小。你的錢包欠錢時，不會幫你新開槓桿。",
      "每一筆跟單是自己的帳戶，跟你錢包裡的持股分開。可以隨時加錢。"]],
    ["停損和停止", [
      `開跟單時設停損（預設 ${K.stopPct}%，填 0 不設）：帳戶比撥進去的錢少這麼多，就自動全賣、停止。`,
      "按「停止跟單」，開盤時把股票和槓桿全部賣掉，結壹次抽成，錢回到你手上。帶單者關掉「讓人跟單」也壹樣。"]],
    ["抽成怎麼算", [
      `每週一換日和停止時結算。跟單帳戶的價值超過「最高水位」的部分，抽 ${K.feePct}% 給帶單者。虧了不抽。`,
      "最高水位一開始是你撥進去的錢，加錢就壹起加。抽完之後水位升到新的高點；賠掉的要先賺回來才會再抽。",
      "抽成從跟單帳戶的現金付；不夠的記成「欠的抽成」，系統先賣股票湊現金再付。",
      "抽成是館友之間搬錢，不會多出籌碼。"]],
    ["自己帶單", [
      `撥錢進帶單帳戶，價值 ${casNum(K.leadMin)} 以上可以打開「讓人跟單」（銀行或館友證，同壹個開關）。`,
      "帶單帳戶能買賣館外股（台股、美股，可以開槓桿、放空，不能掛單）和外匯（可以掛單，跟單的人只跟成交的部位）。信用等級跟你自己的壹樣；錢包欠錢時不能新開槓桿。",
      "報酬照每單位淨值算，撥進、拿回不會改變報酬率。",
      "公開的只有這個帳戶的報酬、最大回檔、持股比例、最近 20 筆買賣、幾人在跟。拿回錢只能拿現金。",
      "列表照名字排，不排名次。"]],
  ];
}
