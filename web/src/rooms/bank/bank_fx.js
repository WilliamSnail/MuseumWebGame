// 外匯的畫面（決定 0171、翊文 12-04「能夠再加入外匯交易市場嗎」；規劃 docs/規劃/經濟/外匯規劃.md）：銀行「外匯」頁籤（四對報價、下單和掛單、部位、掛著的單）和規則那一頁。
// 資料是 bankHall.fx（shared/stock/fx_trade.js 的 casFxView）；動作是 casino act "fx"（open、close、levset、order、cancel）。帶單帳戶裡做外匯也用這一頁（bank_copy.js 傳自己的 bankDo）。
// 價的規則、算錢都在伺服器，這裡的部位、強平、價差只是下單前的估算。
// 畫面上的匯率寫「真實匯率」（遊戲價 ÷ scale）；送給伺服器的停損、停利、掛單價是遊戲價（整數）。
// 不 import ui_bank.js（不准繞圈）：面板、頁籤、確認框、下單單的零件、送出由 ui_bank.js 傳進來（kit）。
import { closeOnOutside, miniLayer, rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { fxChartPanel } from "./bank_fx_chart.js";
import { fxFlags } from "./bank_fx_flags.js";
import { fxGameDay, fxStaleText } from "../../../../shared/stock/fx.js";
import { money } from "./bank_fxa.js";
import { NUM } from "../../../../shared/core/config.js";
import { goChips, pickRow, ticketBox } from "./bank_ticket.js";
import { holdInfo, holdLines, holdPick, holdTag, nightFee } from "./bank_hold.js";
import { fxmBar, fxmMini, fxmOn, fxmPanel } from "./bank_fxm.js"; // 外匯保證金帳戶（決定 0179）：開著時新開的單走它

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const wan = n => (n >= 10000 && n % 10000 === 0 ? `${fmt(n / 10000)} 萬` : fmt(n));
const tone = v => (v > 0 ? "up" : v < 0 ? "down" : "");
const chgText = c => `${c > 0 ? "▲" : c < 0 ? "▼" : "－"} ${(Math.abs(c || 0) * 100).toFixed(2)}%`;
const signed = n => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(Math.round(n)))}`;
const COIN = { usd: "美元", twd: "台幣", jpy: "日圓", eur: "歐元" };
const baseCoin = p => COIN[String(p.base || String(p.id).slice(3, 6)).toLowerCase()] || "外幣"; // 部位用「多少單位的外幣」記
const dec = p => Math.max(0, Math.round(Math.log10(p.scale || 1)));
const rate = (p, px) => (px > 0 ? (px / p.scale).toFixed(dec(p)) : "—"); // 遊戲價 → 看得懂的匯率
const toPx = (p, r) => Math.round(Number(r) * p.scale);
const LEVS = [5, 10, 20, 30, 40, 50, 75, 100, 125, 150];

const forceOf = F => (F.force > 0 ? F.force : NUM.casino.stockLev.forcePct / 100); // 保證金剩幾成就強制平倉
const levNow = F => F.maxLev || (F.levels || []).reduce((a, [lv, m]) => (F.credit >= lv ? m : a), 0);
const levNext = F => (F.levels || []).find(([lv, m]) => lv > F.credit && m > levNow(F));
// 外匯的本金上限（開著的和排隊的保證金合計；0 級是 posLimit，信用越高越多，跟 stock_lev.js 壹樣的放大法）
const limitOf = F => (F.posLimit > 0 ? Math.floor(F.posLimit * (100 + NUM.casino.stockLev.stepPct * (F.credit || 0)) / 100) : Infinity);
const usedOf = F => (F.positions || []).reduce((a, x) => a + (x.margin || 0), 0);
const form = () => (UI.fxForm || (UI.fxForm = { side: "long", lev: 10, mode: "now", margin: 100000, stopOn: true, stop: 0.5, takeOn: false, take: 1, days: 3, at: "", atFor: "" }));

// 外匯頁籤右欄的信用卡：等級、點數照舊，倍數和本金換成外匯的（本來寫的是股票槓桿的上限，12-04 實測）
export function fxSide(v) {
  const F = v.fx, c = v.stocks && v.stocks.credit;
  if (!F || F.on === false || !c) return v;
  const nx = levNext(F), pts = nx ? Math.max(0, nx[0] * NUM.casino.stockLev.credit.ptsPerLevel - c.pts) : 0, limit = limitOf(F);
  const credit = Object.assign({}, c, { word: "外匯", maxLev: levNow(F), posUsed: usedOf(F), posLimit: Number.isFinite(limit) ? limit : 0,
    nextText: nx ? `再 ${pts} 點信用升到 ${nx[0]} 級，外匯就能開到 ${nx[1]}×。` : "外匯的倍數已經全部解鎖。" });
  return Object.assign({}, v, { stocks: Object.assign({}, v.stocks, { credit }) });
}

// 電腦版頁名那一條右邊：外幣和籌碼約值、信用幾級最高幾倍（翊文 12-10 參考圖；外匯頁電腦版不放右欄）
export function fxHead(v) {
  const A = v && v.fxa, F = v && v.fx, on = F && F.on !== false;
  return h("div", { class: "bank-fx-head" }, A ? h("p", null, h("span", null, "外幣與籌碼約值"), h("b", null, fmt(Math.floor((A.cash != null ? A.cash : v.cash) + (A.total || 0))))) : null,
    on ? h("i", null, `信用 ${F.credit || 0} 級・最高 ${levNow(F)}×`) : null);
}

// ---------- 報價 ----------
function quotes(F, cur, M) {
  return h("div", { class: "bank-fx-pairs", role: "group", "aria-label": "貨幣對" }, F.pairs.map(p => {
    const mine = (M || F).positions.filter(x => x.id === p.id).length;
    return h("button", { type: "button", class: "bank-fx-pair" + (p === cur ? " on" : ""), "aria-pressed": String(p === cur), onClick: () => { UI.fxPair = p.id; rerender(); } },
      h("span", { class: "bank-fx-name" }, fxFlags(p.id), h("b", null, p.name), p.stale ? h("i", { class: "bank-stale-tag" }, "未更新") : null, mine ? h("i", { class: "bank-fx-has", title: `持有 ${mine} 筆`, "aria-label": `持有 ${mine} 筆` }, `${mine} 筆`) : null),
      h("span", { class: "bank-fx-rate" }, rate(p, p.px)),
      h("span", { class: "bank-fx-chg " + tone(p.chg) }, p.chg == null ? "—" : chgText(p.chg)));
  }));
}

// ---------- 下單 ----------
const blocked = (F, p) => (!F.open ? "週末休市，下週一開盤才能下單。" : !(p.px > 0) || p.open === false ? "這一對還沒有報價，等一下。" : p.stale ? fxStaleText(fxGameDay(Date.now()), "這一對暫時抓不到新價，先不能下單。", "下單") : ""); // 壹檢查略過
function ticket(kit, v, F, p, M, wide) { // wide：要壹屏看得到下單鈕（電腦、手機都傳），說明併進標題、兩組切換排壹列
  const G = M || F, act = M ? "fxm" : "fx", f = form(), order = f.mode === "order", long = f.side === "long";
  const dayMax = p.maxLev || (M ? M.maxLev : levNow(F)), holdMax = G.holdLev > 0 ? G.holdLev : 0, hold = holdMax > 0 && !!f.hold; // 留倉最多 holdLev 倍
  const max = hold ? Math.min(dayMax, holdMax) : dayMax, lev = Math.max(1, Math.min(f.lev, max)), nx = levNext(F), rates = `做多、放空都是 ${G.nightPct}%`;
  const cv = +p.cv || 0, sp = +p.spread || 0, force = forceOf(F), liqGap = (1 - force) / lev; // liqGap：往不利的方向走這麼多比例就強平
  const limit = M ? M.limit.posLimit : limitOf(F), used = M ? M.limit.posUsed : usedOf(F), room = Math.max(0, limit - used), payable = Math.max(0, Math.floor((M ? M.free : v.cash) / (1 + lev * sp / 100))); // 成交時除了保證金還要付價差；保證金帳戶用「可以動的錢」
  const maxM = Math.min(payable, room), minM = G.minMargin || 1;
  const key = p.id + f.side;
  if (f.atFor !== key) { f.atFor = key; f.at = rate(p, p.px * (long ? 0.995 : 1.005)); } // 掛單價預設：現在的匯率往有利的方向 0.5%
  const entry = () => (order ? toPx(p, f.at) || 0 : p.px);
  const size = m => {
    const e = entry(), units = e > 0 && cv > 0 ? Math.floor(m * lev / (e * cv)) : 0, value = units * e * (cv || 0);
    return { e, units, value, fee: Math.ceil(value * sp / 100), liq: e * (long ? 1 - liqGap : 1 + liqGap) };
  };
  const stopPx = () => (f.stopOn && f.stop > 0 ? entry() * (long ? 1 - f.stop / 100 : 1 + f.stop / 100) : null);
  const takePx = () => (f.takeOn && f.take > 0 ? entry() * (long ? 1 + f.take / 100 : 1 - f.take / 100) : null);
  const priceBad = () => {
    if (!order) return "";
    const e = entry();
    if (!(e > 0)) return "先填掛單的匯率。";
    return long && e >= p.px ? `做多的掛單要比現在（${rate(p, p.px)}）低，現在就想買請選「現在下單」。` : !long && e <= p.px ? `放空的掛單要比現在（${rate(p, p.px)}）高，現在就想空請選「現在下單」。` : "";
  };
  const why = m => blocked(F, p) || priceBad() || (room < minM ? `外匯的本金上限 ${fmt(limit)} 滿了，先平掉壹些。` : payable < minM ? (M ? "帳戶裡可以動的錢不夠，先移入壹些。" : "籌碼不夠當保證金。") : m && m < minM ? `保證金最少 ${fmt(minM)}。` : m > payable ? `${M ? "帳戶可以動的錢" : "籌碼"}不夠（成交時還要付價差），保證金最多 ${fmt(payable)}。` : m > room ? `超過外匯的本金上限，最多再放 ${fmt(room)}。` :
    !M && f.stopOn && f.stop >= liqGap * 100 ? `停損要比強平更靠近現價：最多 ${(liqGap * 100 - 0.1).toFixed(1)}%。` : m && !size(m).units ? "保證金太小，連 1 單位都買不到。" : "");
  const send = m => {
    const x = size(m);
    const lines = [["貨幣對", p.name], ["方向", `${long ? "做多" : "放空"} ${lev}×`], ["保證金", fmt(m)], ["部位（約）", `${fmt(x.units)} ${baseCoin(p)}`],
      order ? ["掛單匯率", rate(p, x.e)] : ["成交價", "下一分鐘的新價", "warn"], order ? ["成交價", "碰到之後的下壹個新價", "warn"] : null, order ? ["有效", `${f.days} 個開盤日（週末不算），沒成交就取消`] : ["現在的匯率", rate(p, p.px)],
      sp > 0 ? ["價差（約，開倉收）", fmt(x.fee)] : null, M ? ["強平", "帳戶掉到強平線才強平，匯率看部位卡", "warn"] : ["強平匯率（約）", rate(p, x.liq), "warn"]];
    if (f.stopOn && f.stop > 0) lines.push(["停損", `虧 ${f.stop}% 匯率就平`]);
    if (f.takeOn && f.take > 0) lines.push(["停利", `賺 ${f.take}% 匯率就平`]);
    if (hold) lines.push(...holdLines(rates, nightFee(x.value, G.nightPct)));
    const oco = Object.assign({}, hold ? { hold: true } : null, f.stopOn && f.stop > 0 ? { stopPct: f.stop } : null, f.takeOn && f.take > 0 ? { takePct: f.take } : null);
    kit.confirmTrade((order ? "確認掛單" : "確認下單") + (hold ? "（留倉）" : ""), lines, "確認", () => kit.bankDo(act, Object.assign(order ? { op: "order", id: p.id, side: f.side, lev, margin: m, px: x.e, days: f.days } : { op: "open", id: p.id, side: f.side, lev, margin: m }, oco)));
  };
  let box = null; // 打字時只重算下單單，不整頁重畫（游標會跑掉）
  const check = (on, k, text, word) => [h("label", { class: "bank-check" }, h("input", { type: "checkbox", checked: f[on] ? "" : null, onChange: e => { f[on] = e.target.checked; rerender(); } }), text),
    f[on] ? kit.numField(word, f[k], x => { f[k] = x || 0; box.paint(); }, { unit: "% 就平", min: 0.1, step: 0.1 }) : null];
  const state = { get v() { return f.margin || ""; }, set v(x) { f.margin = x === "" ? 0 : x; } };
  box = ticketBox({
    side: long ? "buy" : "sell", state, unit: "籌碼", max: maxM, step: 100000, keepRows: true, label: M ? "用多少台幣值當保證金" : "保證金（自己拿出來的籌碼）",
    chips: [10000, 100000, 1000000].map(n => [wan(n), n]).concat([["全部", maxM]]),
    extra: h("div", { class: "bank-ocos" }, check("stopOn", "stop", "順便設停損", "虧"), check("takeOn", "take", "順便設停利", "賺")),
    why, rows: m => {
      const x = size(Math.min(m, maxM));
      return [["部位（約）", m && x.units ? `${fmt(x.units)} ${baseCoin(p)}` : "—", "total"], m && x.units ? [`值 ${fmt(Math.round(x.value))} 籌碼（${lev}×）`, "", "note"] : null,
        sp > 0 ? ["價差（約）", m ? fmt(x.fee) : "—"] : null, sp > 0 ? [`${sp}%，開倉、平倉各收壹次`, "", "note"] : null,
        hold ? ["每晚過夜費（約）", m && x.units ? fmt(nightFee(x.value, G.nightPct)) : "—"] : null,
        M ? ["帳戶可以動的錢", fmt(M.free), "note"] : ["強平匯率（約）", x.e > 0 ? rate(p, x.liq) : "—", "warn"], M ? null : [`匯率${long ? "跌" : "漲"} ${(liqGap * 100).toFixed(1)}% 就剩 ${Math.round(force * 100)}% 保證金`, "", "note"],
        stopPx() ? ["停損匯率（約）", rate(p, stopPx())] : null, takePx() ? ["停利匯率（約）", rate(p, takePx())] : null];
    },
    // 金額寫在鈕上：矮的視窗這顆黏在底部，會蓋住金額那格，按之前要看得到放多少（12-25）
    goText: m => (!F.open ? "週末休市" : blocked(F, p) ? "暫停中" : !m ? "先填保證金" : `${order ? "掛單" : ""}${long ? "做多" : "放空"} ${lev}×・${goChips(m)}`),
    goSub: () => (!F.open || blocked(F, p) ? "" : (hold ? "留倉・" : "") + (order ? "碰到你填的價才成交" : "下壹分鐘成交")),
    onGo: send,
  });
  const levList = (hold && !LEVS.includes(max) ? [max, ...LEVS].sort((a, b) => a - b) : LEVS).map(n => [n, n <= max ? "" : hold && n <= dayMax ? `留倉最多 ${holdMax} 倍` : `信用等級還沒到，現在最多 ${max} 倍`]);
  const atField = order ? kit.numField(long ? "跌到多少就買" : "漲到多少就空", f.at, x => { f.at = x; box.paint(); }, { min: 0, step: Math.pow(10, -dec(p)) }) : null;
  const near = pct => { f.at = rate(p, p.px * (1 + (long ? -pct : pct) / 100)); rerender(); };
  const modeSeg = kit.seg([["now", "現在下單"], ["order", "掛單"]], f.mode, k => { f.mode = k; rerender(); }, "kind bk-kinds");
  const hp = holdMax ? holdPick(kit.seg, hold, x => { f.hold = x; rerender(); }, rates) : null;
  const levNote = hold ? `留倉最多 ${max} 倍（當沖最多 ${dayMax} 倍）` : `信用 ${F.credit} 級最多 ${max} 倍`, capNote = Number.isFinite(limit) ? `本金 ${fmt(used)}／${fmt(limit)}` : "";
  return kit.panel(p.name, `1 ${baseCoin(p)}＝${rate(p, p.px)}`,
    kit.seg([["long", "做多"], ["short", "放空"]], f.side, k => { f.side = k; rerender(); }, "side"),
    wide ? h("div", { class: "bank-fx-duo" }, modeSeg, hp) : modeSeg,
    wide && !order ? null : h("p", { class: "bank-fx-note" }, order ? `匯率碰到你填的價之後，用下壹個新價成交，不用盯著。掛的時候先扣住保證金和價差，取消、到期沒成交會退回。` : "按下去先排隊，下一分鐘的新價出來才成交（不是現在看到的價），排了就不能反悔。"),
    order ? h("div", { class: "bank-fx-at" }, atField, h("div", { class: "bank-fx-chips" }, [0.5, 1, 2].map(n => h("button", { type: "button", class: "bk-chip", onClick: () => near(n) }, `${long ? "−" : "＋"}${n}%`)))) : null,
    order ? pickRow("有效幾個開盤日（週末不算）", Array.from({ length: F.orderDays || 7 }, (_, i) => [i + 1, ""]), f.days, n => { f.days = n; rerender(); }, n => `${n} 天`) : null,
    wide ? null : hp,
    pickRow(wide ? ["倍數", h("small", null, [levNote, capNote].filter(Boolean).join("・"))] : "倍數", levList, lev, n => { f.lev = n; rerender(); }, n => `${n}×`),
    wide ? null : h("p", { class: "bank-fx-note" }, hold ? `留倉最多 ${max} 倍（當沖最多 ${dayMax} 倍）。` : `信用 ${F.credit} 級最多 ${max} 倍。`, !hold && nx ? `升到 ${nx[0]} 級可以到 ${nx[1]} 倍。` : "", Number.isFinite(limit) ? `本金 ${fmt(used)}／${fmt(limit)}。` : ""),
    box,
    h("p", { class: "bank-fx-note" }, hold ? "留倉單隨時可以排平倉。" : "部位當天結束：每天 05:00 換日用最後的價自動平倉。", M ? "賺賠留在帳戶裡，是報價的那種幣，不會自動換成籌碼。" : "賺賠平倉時自動換回籌碼，不收換匯價差。"));
}

// ---------- 我的部位 ----------
const pendOf = x => (x.pending ? "open" : x.pend || (x.closing ? "close" : null)); // 等下一分鐘成交的是開倉還是平倉
function editOco(kit, F, p, x, act = "fx") {
  const long = x.side === "long", m = miniLayer("停損停利", `${p.name}${long ? "做多：停損比現在低、停利比現在高。" : "放空：停損比現在高、停利比現在低。"}`);
  m.card.classList.add("bank-loan-pop");
  const st = { stop: x.stop ? rate(p, x.stop) : "", take: x.take ? rate(p, x.take) : "" };
  const go = () => { m.close(); kit.bankDo(act, { op: "levset", no: x.no, stop: st.stop ? toPx(p, st.stop) : null, take: st.take ? toPx(p, st.take) : null }); };
  m.card.append(h("p", { class: "bank-hint" }, `現在 ${rate(p, x.px)}・強平 ${rate(p, x.liq)}。空著或寫 0 就是不設。`),
    kit.numField("停損匯率", st.stop, n => { st.stop = n; }, { min: 0, step: Math.pow(10, -dec(p)) }), kit.numField("停利匯率", st.take, n => { st.take = n; }, { min: 0, step: Math.pow(10, -dec(p)) }),
    h("div", { class: "bank-acts" }, btn("設定", go, "big bank-btn gold"), btn("取消", () => m.close(), "big bank-btn")));
  closeOnOutside(m);
}
// 保證金帳戶的部位賺賠留在報價幣（美元、日圓…）；旁邊小字約合籌碼
const signedCur = (c, n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(c, Math.abs(n))}`;
// 擔保品放的幣跟部位同一邊：美元當擔保品又做多美元，或放空的報價幣是美元，美元跌兩邊一起賠
const sameSide = (M, p, x) => { const c = String(x.side === "long" ? p.base : p.quote).toUpperCase(); return c !== "TWD" && (M.bal[c] || 0) > 0 ? c : null; };
function posCard(kit, F, x, M) {
  const p = F.pairs.find(y => y.id === x.id);
  if (!p) return null;
  const act = M ? "fxm" : "fx", base = M ? x.im : x.margin, pnlV = M ? x.pnlTwd : x.pnl, twice = M ? sameSide(M, p, x) : null;
  const long = x.side === "long", pend = pendOf(x), roi = base > 0 ? (pnlV || 0) / base * 100 : 0, toLiq = x.px > 0 && x.liq > 0 ? Math.abs(x.liq / x.px - 1) * 100 : null;
  const off = !F.open || !(p.px > 0) ? true : null; // 沒新價的時候照樣可以排平倉（伺服器准）
  const px = x.px > 0 ? x.px : p.px;
  // 還在等成交的開倉不能直接取消（看著行情取消等於免費反悔）：只能排壹張平倉，成交後馬上平
  const drop = () => kit.confirmTrade("成交後馬上平倉", [["貨幣對", p.name], ["能不能直接取消", "不能", "warn"], ["會怎樣", "照常開倉，再馬上排隊平掉"], ["費用", "開倉、平倉的價差照收"]], "確認", () => kit.bankDo(act, { op: "close", no: x.no }));
  const close = () => kit.confirmTrade("確認平倉", [["貨幣對", p.name], ["部位", `${long ? "做多" : "放空"} ${x.lev}×・${fmt(x.units)} ${baseCoin(p)}`], ["現在的損益（約）", M ? signedCur(x.quote, x.pnl || 0) : signed(x.pnl || 0)], ["成交價", "下一分鐘的新價", "warn"]], "確認", () => kit.bankDo(act, { op: "close", no: x.no }));
  return h("article", { class: "bank-fx-pos" + (pend ? " pend" : "") },
    h("header", null, fxFlags(p.id), h("b", null, p.name), h("i", { class: "bank-dir " + x.side }, `${long ? "做多" : "放空"} ${x.lev}×`), x.hold ? holdTag() : null,
      pend === "open" ? h("span", { class: "bank-fx-pend" }, "等待成交（下一分鐘）") : h("span", { class: "bank-fx-pnl " + tone(x.pnl) }, M ? signedCur(x.quote, x.pnl || 0) : signed(x.pnl || 0), h("small", null, M && x.quote !== "TWD" ? `約 ${signed(x.pnlTwd || 0)} 籌碼・` : "", `${roi > 0 ? "+" : roi < 0 ? "−" : ""}${Math.abs(roi).toFixed(1)}%`))),
    pend === "close" ? h("p", { class: "bank-fx-pend wide" }, "平倉排隊中：下一分鐘的新價成交") : null,
    h("dl", null, [[M ? "初始保證金" : "保證金", fmt(base)], ["部位", x.units ? `${fmt(x.units)} ${baseCoin(p)}` : "成交後才知道"], ["進場", pend === "open" ? "下一分鐘" : rate(p, x.entry)], ["現在", rate(p, px)],
      pend === "open" ? null : M ? ["帳戶強平的匯率", x.liq > 0 ? `${rate(p, x.liq)}（差 ${toLiq.toFixed(1)}%）` : "不會"] : ["強平", `${rate(p, x.liq)}${toLiq != null ? `（差 ${toLiq.toFixed(2)}%）` : ""}`], ["停損／停利", x.stop || x.take ? `${x.stop ? rate(p, x.stop) : "—"}／${x.take ? rate(p, x.take) : "—"}` : "沒有設"]]
      .filter(Boolean).map(([k, val]) => h("div", { class: k === "強平" || k === "帳戶強平的匯率" ? "warn" : null }, h("dt", null, k), h("dd", null, val)))),
    twice && pend !== "open" ? h("p", { class: "bank-fx-pend wide bank-fxm-twice" }, `帳戶裡的${COIN[twice.toLowerCase()] || twice}也是擔保品：${COIN[twice.toLowerCase()] || twice}跌的時候，兩邊壹起賠。`) : null,
    x.hold && pend !== "open" ? holdInfo(x) : null,
    pend === "open" ? (x.closing ? h("p", { class: "bank-fx-pend wide" }, "成交後會馬上平倉") : h("div", { class: "bank-fx-acts" }, btn("成交後馬上平倉", drop, "bank-btn", { disabled: F.open ? null : true, "data-id": act + "成交後平" + x.no }))) : pend ? null : h("div", { class: "bank-fx-acts" }, btn("改停損停利", () => editOco(kit, F, p, x, act), "bank-btn", { disabled: off, "data-id": act + "停損" + x.no }), btn("平倉（下一分鐘成交）", close, "bank-btn gold", { disabled: off, "data-id": act + "平倉" + x.no })));
}
function positions(kit, F, M, title) {
  const list = M ? M.positions : F.positions, total = M ? M.unreal : list.reduce((a, x) => a + (x.pnl || 0), 0);
  return kit.panel(title || "我的部位", list.length ? `${list.length} 筆・損益 ${signed(total)}${M ? " 籌碼" : ""}` : "沒有部位",
    list.length ? h("div", { class: "bank-fx-list" }, list.map(x => posCard(kit, M ? Object.assign({}, F, { pairs: M.pairs }) : F, x, M))) : h("p", { class: "bank-empty-dark" }, "目前沒有外匯部位。"));
}
function orders(kit, F, M) {
  const os = (M || F).orders || [], act = M ? "fxm" : "fx";
  return kit.panel("掛著的單", os.length ? `${os.length} 張` : "沒有掛單",
    os.length ? h("div", { class: "bank-fx-list" }, os.map(o => {
      const p = F.pairs.find(y => y.id === o.id) || { name: o.id, scale: 1 }, long = o.side === "long";
      return h("article", { class: "bank-fx-order" },
        h("header", null, fxFlags(p.id), h("b", null, p.name), h("i", { class: "bank-dir " + o.side }, `${long ? "做多" : "放空"} ${o.lev}×`), o.hold ? holdTag() : null),
        h("p", null, h("span", null, `${long ? "跌到" : "漲到"} `, h("b", null, rate(p, o.px)), p.px ? `（現在 ${rate(p, p.px)}）` : ""), h("span", null, `保證金 ${fmt(o.margin)}`), h("span", null, `到期 ${String(o.exp).slice(5).split("-").join("/")}`)),
        o.cancelling ? h("p", { class: "bank-fx-pend wide" }, "取消中：下一分鐘生效") : btn("取消掛單", () => kit.confirmTrade("取消掛單", [["貨幣對", p.name], ["什麼時候生效", "下一分鐘"], ["這之前碰到價", "照樣成交", "warn"], ["費用", "不收"]], "確認", () => kit.bankDo(act, { op: "cancel", no: o.no })), "bank-btn", { "data-id": act + "取消" + o.no }));
    })) : h("p", { class: "bank-empty-dark" }, "掛單：匯率碰到你填的價才成交，掛好就可以關掉遊戲。"));
}

// ---------- 銀行的「外匯」頁籤 ----------
export function fxPane(v, kit) {
  const F = v.fx;
  if (!F || F.on === false || !Array.isArray(F.pairs) || !F.pairs.length) return h("div", { class: "bank-cols" }, kit.panel("外匯（FX）", "即將開放", h("p", { class: "bank-empty-dark" }, "四對貨幣的市場正在準備，開放時館方公告會說。")));
  F.positions = F.positions || [];
  const cur = F.pairs.find(p => p.id === UI.fxPair) || F.pairs[0];
  const closed = F.open ? null : h("p", { class: "bank-fx-closed", role: "status" }, "週末休市：看得到價，不能下單、平倉、改停損停利。下週一開盤。");
  const phone = window.innerWidth < 761 || window.innerHeight < 501;
  const M = fxmOn(v) ? v.fxm : null; // 外匯保證金帳戶開著：新開的單走它，舊單留在最下面（決定 0179）
  if (M) { M.positions = M.positions || []; M.orders = M.orders || []; }
  const top = M ? (phone ? fxmMini(M) : h("div", { class: "bank-fxm-top" }, fxmBar(kit, v, M))) : null; // 手機：一行摘要，點開才看完整帳戶
  const old = M && (F.positions.length || (F.orders || []).length) ? [positions(kit, F, null, "舊單（照舊規則）"), (F.orders || []).length ? orders(kit, F, null) : null] : null;
  if (phone) {
    const n = (M || F).positions.length, m = (M || F).orders.length;
    // 參考圖（12-10）：三個子分頁。部位、掛單併進「保證金・部位」（舊的 pos、orders 也進這裡）
    const views = [["trade", "下單"], ["chart", "走勢"], ["acct", (M ? "保證金・部位" : "部位・掛單") + (n + m ? ` ${n + m}` : "")]];
    const want = ["pos", "orders"].includes(UI.fxView) ? "acct" : UI.fxView, view = views.some(x => x[0] === want) ? want : "trade";
    return h("div", { class: "bank-cols bank-fx phone" }, closed, kit.seg(views, view, k => { UI.fxView = k; rerender(); }, "kind bk-kinds"),
      view === "acct" ? [M ? fxmPanel(kit, v, M, true) : null, positions(kit, F, M), orders(kit, F, M), old] : [view === "trade" ? top : null, quotes(F, cur, M), view === "chart" ? fxChartPanel(kit, F, cur, NET) : ticket(kit, v, F, cur, M, true)]);
  }
  return h("div", { class: "bank-cols bank-fx wide" }, top,
    h("div", { class: "bank-stack" }, closed, kit.panel("貨幣對", "點壹下切換下單", quotes(F, cur, M)), fxChartPanel(kit, F, cur, NET), positions(kit, F, M), orders(kit, F, M), old),
    h("div", { class: "bank-stack" }, ticket(kit, v, F, cur, M, true)));
}

// ---------- 規則與小提示的「外匯」那一頁（ui_bank.js 的 helpSections 叫） ----------
export function fxHelp(v) {
  const F = v && v.fx, levels = (F && F.levels) || [[0, 20], [1, 30], [2, 40], [3, 50], [4, 75], [6, 100], [8, 125], [10, 150]];
  const holdLev = (F && F.holdLev) || NUM.casino.fx.holdLev, nightPct = (F && F.nightPct) || NUM.casino.fx.nightPct;
  const M = fxmOn(v) ? v.fxm : null;
  const acct = M ? [["保證金帳戶", [
    "新開的外匯單都走「外匯保證金帳戶」：壹個獨立的小帳戶，有籌碼、美元、日圓、歐元四種餘額。錢從錢包（外幣從外資帳戶）搬進來，用「移入」「移出」。",
    `擔保品：籌碼算 100%，外幣打 ${Math.round(M.haircut * 100)} 折。帳戶剩的錢 ＝ 擔保品加上全部部位的浮動賺賠。`,
    "開單不鎖錢，只記「初始保證金」；可以動的錢 ＝ 帳戶剩的錢扣掉初始保證金，開新單、移出都只能用這壹份。",
    `維持率 ＝ 帳戶剩的錢 ÷ 初始保證金。掉到 30% 開始強制平倉，平到回到 50% 以上才停。`,
    "賺賠留在報價的那種幣（歐元／美元賺美元），帳戶裡的外幣也可以拿去當擔保品，用「帳內換匯」換幣，換匯要收價差。",
    "壹筆爆倉，會連帳戶裡其他錢壹起賠。舊的壹筆壹筆各算的外匯單照舊規則，算到結束為止。"]]] : [];
  return [
    ...acct,
    ["怎麼玩", [
      "四對貨幣：美元／台幣、日圓／台幣、歐元／美元、美元／日圓，匯率照真實市場每分鐘更新。",
      "只能開槓桿：做多是賭匯率漲，放空是賭匯率跌。保證金、損益都用籌碼。賺賠平倉時自動換回籌碼，不收換匯價差。",
      `倍數看信用等級：${levels.map(([lv, m], i) => `${lv} 級${i === levels.length - 1 ? "以上" : ""} ${m} 倍`).join("、")}。倍數越高，匯率動壹點點保證金就差很多。`,
      `超過 ${NUM.casino.fx.holdLev} 倍只能當天平倉。150 倍時匯率反向不到 0.5% 就強制平倉，開加平的價差約占保證金 6%～12%。`]],
    ["為什麼下一分鐘才成交", [
      "開倉和平倉按下去都先排隊，用之後第壹個真的抓到的新價成交。休市前最後壹刻下的，等下壹個開盤日的第壹個價。",
      "排了隊的開倉不能直接取消；反悔只能排平倉，成交後馬上平，價差照收。",
      "匯率壹分鐘就會動，照畫面上的價成交，等於讓盯著真實行情的人先看答案。",
      "掛單、停損、停利、強制平倉照每分鐘的價檢查；碰到之後，用下壹個新價成交（可能比你設的差）。",
      "取消掛單要下一分鐘才生效，這之前碰到價照樣成交。"]],
    ["什麼時候能交易", [
      "週一到週五 24 小時，週末休市。",
      "當沖的部位每天 05:00 換日自動平倉；留倉的不會。",
      "抓不到新價的時候，那壹對先暫停新開和掛單，標「未更新」。晚上台幣有時會暫停。",
      "美元／台幣、日圓／台幣：週壹台北 09:00 前下的單、碰到的價，都等 09:00 之後第壹個新價才成交（週壹早上台幣還沒反映週末美元的走勢）。"]],
    ["留倉（過夜）", [
      `開倉、掛單時可以選「留倉」，最多 ${holdLev} 倍。已經開的當沖單不能改成留倉。`,
      `每過壹晚（05:00 換日）收過夜費：部位值的 ${nightPct}%，做多、放空壹樣，週末算 3 晚。籌碼不夠從保證金扣，扣到強平線就強制平倉。`,
      "週末休市後開盤的價可能跳很遠，穿過強平線、停損、停利就照那時的價平。跳空賠超過保證金的部分記成壹筆借款，照借款規則還；還清之前不能開新的留倉。",
      "不上線也會結算：有留倉的帳戶每 10 分鐘自動檢查壹次強平、停損停利和過夜費。"]],
    ["費用", [
      "買賣價差：開倉收壹次、平倉收壹次，進博物館資金。當沖沒有過夜費。",
      "下單、掛單時先扣住保證金和價差；取消、到期、沒成交都退回，不收費。",
      `保證金賠到剩 ${Math.round(forceOf(F || {}) * 100)}% 會強制平倉。`,
      `外匯的本金上限跟股票槓桿分開算：0 級 ${fmt((F && F.posLimit) || NUM.casino.fx.posLimit)}，信用每高壹級再多 ${NUM.casino.stockLev.stepPct}%。`]],
  ];
}
