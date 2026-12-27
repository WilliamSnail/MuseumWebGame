// 基金頁右邊（手機是整頁）：每壹檔的明細和操作。所有的基金都用這壹張：館友的、館方的、我自己管的（紫色）。
//  由上到下：名字和淨值 → 經理人的話 → 淨值線 → 四個數字 → 申購／贖回／做高・放空（同壹個金額框、同壹顆金鈕）→ 排隊中的單 → 持股比例／最近買賣／費用。
// 吃 bank_fundpage.js 整理好的 item（形狀寫在 fundItems）。動作、小視窗在 bank_copy.js；做高放空的表單在 bank_fund_lv.js。
import { rerender } from "../../core/ui_core.js"; import { $, UI, btn, h } from "../../core/ui_dom.js";
import { casFundPendWhy } from "../../../../shared/casino/fund.js";
import { shell } from "../../core/quiet_patch.js"; import { keepScroll } from "../../core/quiet_render.js";
import { OUT_STOCKS } from "../../../../shared/stock/text.js";
import { amountPop, askFund, bars, firstSub, holdList, levList, mdText, minFee, minSub, mixBars, nameOf, navLine, ownFund, pct, send, setLead, copyBox, holdersLoad, stopPop, subForm, switchBtn, toggleLead, npcSwitch, moneyTone, tradeList, unitText } from "./bank_copy.js";
import { yAxis } from "./bank_chart_y.js";
import { short } from "./bank_home.js";
import { isWide } from "./bank_save.js";
import { NUM } from "../../../../shared/core/config.js";
import { sayEditor, sayLine } from "./bank_fund_say.js";
import { lvForm, lvOn, lvRows } from "./bank_fund_lv.js";
import { pendOf, profileBox, waitText, warnBox } from "./bank_fundinfo.js";
import { histDays } from "./bank_stock_hist.js";
import { casMfWeek } from "../../../../shared/bank/house_fund.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
// 手機的四格放不下八位數：千萬以上寫「1,684 萬」
const fit = n => (!isWide() && Math.abs(n) >= 1e7 ? short(n) : fmt(n));
const fitSigned = n => (!isWide() && Math.abs(n) >= 1e7 ? (n > 0 ? "+" : "") + short(n) : signed(n));
const wan = n => (n >= 10000 ? `${Number((n / 10000).toFixed(n < 100000 ? 1 : 0)).toLocaleString("en-US")} 萬` : fmt(n));
const signed = n => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(Math.round(n)))}`;
const OUT = new Set(OUT_STOCKS.map(s => s.id));

// 換分頁、換選的東西：重畫，但捲動的位置和畫面都不跳
export function stay() { UI.quietDraw = true; try { keepScroll($("#room"), rerender); } finally { UI.quietDraw = false; } }

// 漲跌小字：▲ +1.2%
export const chgTag = (c, tail) => h("i", { class: "bank-fg-chg " + moneyTone(Math.round((c || 0) * 1000)) }, `${c >= 0.0005 ? "▲ +" : c <= -0.0005 ? "▼ −" : "－ "}${(Math.abs(c || 0) * 100).toFixed(1)}%${tail || ""}`);
// 圖的上下界：壹定包含開帳的 100；幾乎沒動的至少留 0.5，不然壹點點就畫成大起大落
const navRange = pts => { const lo = Math.min(100, ...pts), hi = Math.max(100, ...pts); return { lo, hi: Math.max(hi, lo + 0.5) }; };
// 淨值線：虛線是開帳的 100。area：大圖才鋪底色
export function navSvg(line, area) {
  const pts = line.map(p => +p[1]);
  if (pts.length < 2) return null;
  const { lo, hi } = navRange(pts), span = hi - lo, y = n => (37 - (n - lo) / span * 34).toFixed(2);
  const l = pts.map((n, i) => `${(i / (pts.length - 1) * 100).toFixed(2)},${y(n)}`).join(" ");
  return h("span", { class: "bank-fg-line " + (pts[pts.length - 1] >= 100 ? "up" : "down") + (area ? " area" : ""), "aria-hidden": "true", html: `<svg viewBox="0 0 100 40" preserveAspectRatio="none">${area ? `<polygon points="0,40 ${l} 100,40"/>` : ""}<line x1="0" x2="100" y1="${y(100)}" y2="${y(100)}"/><polyline points="${l}"/></svg>` });
}

// ---------- 上半：名字、線、四個數字 ----------
const head = (c, it, sub) => h("header", { class: "bank-fg-dh" },
  c.back ? h("button", { type: "button", class: "bank-fg-back", "aria-label": "回全部的基金", onClick: c.back }, "←") : null,
  h("div", { class: "bank-fg-name" }, h("h3", null, it.name, " ", it.tags), h("small", null, sub)),
  it.nav != null ? h("div", { class: "bank-fg-nav" }, h("b", null, h("small", null, "淨值 "), it.nav.toFixed(2)), it.day != null ? chgTag(it.day, " 今天") : null, it.week != null ? chgTag(it.week, " 近 7 日") : null) : null);
function chart(it, o) {
  const svg = navSvg(it.line, true);
  if (!svg) return h("p", { class: "bank-fg-hint" }, "這檔剛開始，明天起就有淨值線。");
  const yax = yAxis(null, Object.assign({ H: 40, pad: 3, base: 100 }, navRange(it.line.map(p => +p[1])))); // 左邊的淨值：最高、最低、開帳的 100（翊文 12-22：「基金看不到y軸的數據」），跟股票的走勢圖同壹支
  return h("figure", { class: "bank-fg-fig", style: { "--ylab-w": yax.w + "rem" }, role: "img", "aria-label": `淨值線：${mdText(o.since)} 起算是 100，現在 ${it.nav.toFixed(1)}` }, h("div", { class: "bank-fg-plot" }, h("div", { class: "bank-fg-y", html: yax.html }), svg),
    h("figcaption", null, h("span", null, `${mdText(o.since)} 起算`, h("i", { class: "n100" }, "（100）")), h("span", null, "近 30 天 ", h("i", { class: "bank-fg-chg " + moneyTone(o.ret30) }, pct(o.ret30)), `・最大回檔 ${(Math.abs(o.dd || 0) * 100).toFixed(1)}%`), h("span", null, "現在")));
}
const cell = (k, v, cls) => h("div", null, h("small", null, k), h("b", { class: cls || null }, v));
const stats = (...kids) => h("div", { class: "bank-fg-stats" }, kids);

// ---------- 操作：金額框、快填、分頁 ----------
const STEP = 100000;
// 金額框：大字＋加減。每壹檔、每個動作各記各的（UI.fundAmts），重畫不會不見。first：第壹次打開填多少
function amountBox(key, first) {
  const all = UI.fundAmts || (UI.fundAmts = {});
  return (act, label, onChange) => {
    const k = `${key}|${act}`; let amt = all[k] != null ? all[k] : Math.max(0, Math.floor(first[act] || 0));
    const input = h("input", { type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": label, placeholder: "0", value: amt ? fmt(amt) : "" });
    const emit = () => { all[k] = amt; onChange(amt); };
    const set = n => { amt = Math.max(0, Math.floor(n) || 0); input.value = amt ? fmt(amt) : ""; emit(); };
    input.addEventListener("input", () => { amt = Math.floor(Number(input.value.replace(/\D/g, "")) || 0); emit(); });
    input.addEventListener("change", () => set(amt));
    const step = (t, d, say) => h("button", { type: "button", "aria-label": say, onClick: () => set(amt + d) }, t);
    onChange(amt);
    return { el: h("div", { class: "bank-fg-amt" }, h("label", null, h("small", null, label), input), step("－", -STEP, "減十萬"), step("＋", STEP, "加十萬")), set };
  };
}
// 快填：不夠的那幾顆變灰，不消失（位置不會跳）
const chips = (box, list, min, max) => h("div", { class: "bank-fg-chips" }, list.map(([t, n]) => h("button", { type: "button", disabled: n < Math.max(1, min) || n > max ? true : null, onClick: () => box.set(n) }, t)));
const pendRow = (title, sub, cancel, no) => h("p", { class: "bank-fg-pend" }, h("span", null, h("b", null, title), h("small", null, sub)), cancel ? btn("取消", cancel, "bank-btn", { "data-id": "基金取消" + no }) : h("small", null, "自動"));
const goBtn = on => h("button", { type: "button", class: "bank-fg-go", onClick: on });
const hintLine = () => h("p", { class: "bank-fg-hint", role: "status" });

// 申購。o：{ min, why 不能買的原因, ok 可以買的時候的壹行說明, buy(金額) }
function buyForm(c, amount, o) {
  const cash = Math.max(0, c.v.cash), hint = hintLine(); let amt = 0;
  const why = () => o.why || (cash < o.min ? `最少申購 ${fmt(o.min)}，你的籌碼不夠。` : amt < o.min ? `最少申購 ${fmt(o.min)}。` : amt > cash ? `籌碼不夠，最多 ${fmt(cash)}。` : "");
  const go = goBtn(() => { if (!why()) o.buy(amt); });
  const box = amount("sub", `申購多少（手上有 ${fmt(cash)}）`, n => { amt = n; const w = why(); go.disabled = !!w; go.textContent = w ? "申購" : `申購 ${fmt(amt)}`; hint.textContent = w || o.ok; });
  return [box.el, chips(box, [["1 萬", 10000], ["10 萬", 100000], ["100 萬", 1000000], ["壹半", cash / 2], ["全部", cash]], o.min, cash), go, hint];
}
// 還能贖多少：排隊中的贖回已經鎖住那些單位（伺服器也只認沒鎖的）
export const freeWorth = (value, units, locked) => (units > 0 && units - locked > 1e-6 ? Math.floor(value * (units - locked) / units) : 0);
const lockedOf = (qs, key) => qs.reduce((a, p) => a + (p.k === "red" ? p[key] || 0 : 0), 0);
// 贖回。o：{ value 還能贖的市值, min, why, ok, sell(金額, 是不是全部) }
function sellForm(c, amount, o) {
  const max = o.value, hint = hintLine(); let amt = 0;
  const why = () => o.why || (max < 1 ? o.none || "你還沒有這檔基金。" : amt < Math.min(o.min, max) ? `最少贖回 ${fmt(Math.min(o.min, max))}。` : amt > max ? `最多贖回 ${fmt(max)}。` : "");
  const go = goBtn(() => { if (!why()) o.sell(amt, amt >= max); });
  const box = amount("red", `贖回多少（${o.cut ? "還能贖" : "市值"} ${fmt(max)}）`, n => { amt = n; const w = why(); go.disabled = !!w; go.textContent = w ? "贖回" : amt >= max ? "全部贖回" : `贖回 ${fmt(amt)}`; hint.textContent = amt ? w || o.ok : why() && max < 1 ? why() : "填金額，或按「全部」。"; });
  return [box.el, chips(box, [["10 萬", 100000], ["100 萬", 1000000], ["1/4", max / 4], ["壹半", max / 2], ["全部", max]], 1, max), go, hint];
}
// 分頁：tabs [[key, 名字, 角標]]，state 記在 UI[at]
function tabbed(tabs, at, cls, label, body) {
  const cur = tabs.some(t => t[0] === UI[at]) ? UI[at] : tabs[0][0];
  return h("div", { class: cls === "acts" ? "bank-fg-op" : "bank-fg-more" }, h("div", { class: "bank-fg-tabs " + cls, role: "tablist", "aria-label": label }, tabs.map(([k, t, n]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === cur), class: k === cur ? "on" : "", onClick: () => { UI[at] = k; stay(); } }, t, n ? h("i", null, n) : null))), body(cur));
}
const ACTS = [["sub", "申購"], ["red", "贖回"]];

// ---------- 館友的基金 ----------
function userDesk(c, it) {
  const { v, cfg, kit } = c, x = it.x, f = it.f, fee = minFee(cfg), min = minSub(cfg), has = !!f && (f.units || 0) > 0, one = f || x || it.lv; // 對方關掉、只剩做高放空：只有 lv
  const locked = f ? lockedOf(pendOf(f), "units") : 0, dead = it.end || (!x && !f); // dead：沒有能做的事了，只等開盤
  const full = !f && cfg.maxFollow && c.holds >= cfg.maxFollow, ending = "這檔正在結束，等開盤賣完。";
  const amount = amountBox(it.key, { sub: Math.min(500000, v.cash), red: 0, lv: Math.min(100000, v.cash) });
  const lvN = it.lv ? it.lv.pos.length + it.lv.pend.length : 0, acts = !x ? ACTS.slice(1) : lvOn(cfg) ? ACTS.concat([["lv", "做高・放空", lvN]]) : ACTS;
  const wait = `開盤後照那時的淨值成交；進出費至少 ${fee}%。`;
  const op = dead ? null : tabbed(acts, "fundAct", "acts", "要做什麼", k => {
    if (k === "lv") return lvForm({ v, cfg, uid: it.uid, name: it.name, send, ask: askFund, amountBox: amount, chips: c.back ? null : chips });
    if (k === "red") return sellForm(c, amount, { value: has ? freeWorth(it.value, f.units, locked) : 0, cut: locked > 0, none: has ? "已經排了全部贖回，等開盤成交。" : "", min: NUM.casino.copy.minTrade, ok: `${wait}賺到創新高的部分抽 ${cfg.feePct}% 績效費。`,
      sell: (n, all) => askFund(`贖回 ${it.name}`, `市值 ${fmt(it.value)}・${unitText(f.units)} 單位。`, [["贖回", all ? "全部" : fmt(n)], ["進出費至少", `${fee}%`], ["績效費", `賺到創新高的部分抽 ${cfg.feePct}%`]], "確認贖回", () => send(all ? { op: "red", uid: it.uid, all: true } : { op: "red", uid: it.uid, amt: n })) });
    return buyForm(c, amount, { min, why: full ? `館友基金最多同時持有 ${cfg.maxFollow} 檔，全部贖回壹檔才能再申購。` : "", ok: wait,
      buy: n => { if (firstSub(f)) { subForm(kit, v, cfg, one, f, n); return; } askFund(`申購 ${it.name}`, `你手上有 ${fmt(v.cash)} 籌碼。`, [["金額", fmt(n)], ["進出費至少", `${fee}%`], ["成交", "開盤後照淨值"], ["經理人看得到", "你的暱稱和買了多少"]], "確認申購", () => send({ op: "sub", uid: it.uid, amt: n })); } });
  });
  const pend = (f ? pendOf(f) : []).map(p => pendRow(p.k === "red" ? (p.want ? `贖回 ${fmt(p.want)}` : `贖回 ${unitText(p.units)} 單位`) : `申購 ${fmt(p.amt)}`, casFundPendWhy(p) === "held" ? "有股票暫停買賣，先等等" : casFundPendWhy(p) === "data" ? "等除權息資料（最久 65 分鐘）" : casFundPendWhy(p) === "open" ? `等${waitText(p.wait)}開盤` : "快成交了", p.auto ? null : () => send({ op: "cancel", uid: it.uid, no: p.no }), p.no));
  const more = tabbed(x ? [["mix", "持股比例"], ["tl", "最近買賣"], ["fee", "費用和說明書"]] : [["fee", "費用和說明書"]], "fundMore", "more", "看什麼", k => (k === "mix" ? mixBars(x) : k === "tl" ? tradeList(x) : [
    f ? stats(cell("申購總額", fmt(f.put)), cell("最高水位", fmt(f.hwm)), cell("付過績效費", fmt(f.paid))) : null,
    h("p", { class: "bank-fg-hint" }, `績效費只抽你賺到創新高的部分（${cfg.feePct}%），虧了不抽。壹次最多贖回基金的 ${(cfg.fund && cfg.fund.gatePct) || 25}%，超過的排到下壹個開盤。`), x ? profileBox(x, cfg) : null, warnBox(cfg)]));
  return [head(c, it, [`經理人 ${one.nick}`, x && x.mgrTag, x ? `${fmt(x.followers)} 人持有` : "不開放申購了"].filter(Boolean).join("・")),
    dead ? h("p", { class: "bank-fg-warn" }, it.end ? ending : "這檔不開放申購了，做高放空的部位等開盤平倉。") : null, x ? sayLine(x) : null, x ? chart(it, x) : null,
    has ? stats(cell("我的市值", fit(it.value)), cell("賺賠", fitSigned(it.gain), moneyTone(it.gain)), cell("單位", unitText(f.units)),
      h("button", { type: "button", "aria-label": `停損 ${f.stop ? f.stop + "%" : "不設"}，改`, disabled: it.end ? true : null, onClick: () => stopPop(kit, f) }, h("small", null, "停損"), h("b", null, f.stop ? `${f.stop}%` : "不設", h("u", null, "改"))))
      : x ? stats(cell("開帳到現在", pct(x.retAll), moneyTone(x.retAll)), cell("最少申購", wan(min)), cell("進出費", `${fee}% 起`), cell("績效費", `${cfg.feePct}%`)) : null,
    op, pend, lvRows(it.lv, send), more];
}

// ---------- 館方基金：開盤時下單馬上成交，收盤時排到下次開盤；沒有停損、沒有公開說明書 ----------
function houseDesk(c, it) {
  const { v, m } = c, f = it.mf, min = m.cfg.minAmt, has = !!f.hold, qs = m.q.filter(o => o.f === f.id), locked = lockedOf(qs, "u"), ids = (f.ids || []).filter(id => OUT.has(id));
  const when = f.open ? "現在，照目前淨值" : f.held ? "恢復買賣以後" : `排到${f.mkName}開盤`, ok = f.open ? "現在開盤中，按了馬上成交。" : f.held ? "裡面有股票暫停買賣，下單會先排著。" : `${f.mkName}現在沒開盤，下單會先排著。`;
  const amount = amountBox(it.key, { sub: Math.min(500000, v.cash), red: 0 });
  const op = tabbed(ACTS, "fundAct", "acts", "要做什麼", k => (k === "red"
    ? sellForm(c, amount, { value: has ? freeWorth(it.value, f.hold.units, locked) : 0, cut: locked > 0, none: has ? "已經排了全部贖回，等開盤成交。" : "", min, ok: `${ok}錢在下壹次 05:00 入帳。`, sell: (n, all) => askFund(`贖回 ${it.name}`, `市值 ${fmt(it.value)}。`, [["贖回", all ? "全部" : fmt(n)], ["成交", when], ["入帳", "成交後下壹次換日（05:00）"]], "確認贖回", () => send(all ? { op: "mfRed", f: f.id, all: true } : { op: "mfRed", f: f.id, amt: n })) })
    : buyForm(c, amount, { min, ok: `${ok}申購手續費 ${m.cfg.inPct}%。`, buy: n => askFund(`申購 ${it.name}`, `你手上有 ${fmt(v.cash)} 籌碼。`, [["金額", fmt(n)], ["申購手續費", `${m.cfg.inPct}%`], ["成交", when]], "確認申購", () => send({ op: "mfSub", f: f.id, amt: n })) })));
  const more = tabbed(ids.length ? [["mix", "持股比例"], ["fee", "費用和規則"]] : [["fee", "費用和規則"]], "fundMore", "more", "看什麼", k => (k === "mix" ? bars(ids.map(id => [nameOf(id), 1 / ids.length])) : h("p", { class: "bank-fg-hint" }, m.cfg.rule)));
  const days = histDays(f.mk), week = days ? casMfWeek(f, days, todayStr()) : null;
  return [head(c, Object.assign({ week }, it), `${f.kind}・${f.mkName}・館方管理`), h("p", { class: "bank-fg-desc" }, f.desc, "。"),
    has ? stats(cell("我的市值", fit(it.value)), cell("賺賠", fitSigned(it.gain), moneyTone(it.gain)), cell("單位", unitText(f.hold.units)), cell("投入", fit(f.hold.put)))
      : stats(cell("現在淨值", f.nav.toFixed(2)), cell("昨收", f.prev.toFixed(2)), cell(f.mkName, f.open ? "開盤中" : f.held ? "暫停" : "沒開盤"), cell("手續費", `${m.cfg.inPct}%`)),
    op, qs.map(o => pendRow(o.k === "red" ? `贖回 ${unitText(o.u)} 單位` : `申購 ${fmt(o.amt)}`, f.held ? "有股票暫停買賣，先等等" : `等${f.mkName}開盤`, () => send({ op: "mfCancel", no: o.no }), "m" + o.no)), more];
}

// ---------- 我自己管的 ----------
// 誰買了（只有經理人自己拿得到；版面是美術統籌的草稿）：暱稱、哪天開始、占幾成、現在值；「你自己」固定最下面，再下面是合計。做高放空另外一塊
const TOP = 10;
const whoName = x => [x.nick || "館友", x.kind === "npc" ? h("i", { class: "npc" }, "旅客") : null];
function holderPage(c, L) {
  const d = c.R.holders, C = copyBox(), say = (...k) => h("div", { class: "bank-fh" }, ...k);
  if (C.holdersErr && !d) return say(h("p", null, "現在讀不到，等壹下再試。"), btn("再試壹次", () => { C.holdersAt = 0; C.holdersErr = false; holdersLoad(); stay(); }, "bank-btn"));
  if (!d) return say(h("ul", { class: "wait", "aria-label": "名單讀取中" }, [1, 2, 3].map(() => h("li"))));
  // 每壹行照自己的值算百分比（四捨五入加起來不壹定剛好 100）；太小的寫「不到 1%」
  const raw = n => (d.total > 0 ? (n / d.total) * 100 : 0), others = d.rows.map(x => Math.round(raw(x.value))), rest = d.other > 0 ? Math.round(raw(d.other)) : 0;
  const mine = Math.round(raw(d.own));
  const row = (name, date, value, pct, cls) => h("li", { class: cls || null }, h("span", { class: "n" }, name), h("span", { class: "d" }, date ? `${mdText(date)} 起` : ""),
    h("span", { class: "p" }, h("i", { "aria-hidden": "true" }, h("u", { style: { width: Math.min(100, raw(value)) + "%" } })), h("em", null, pct < 1 && value > 0 ? "不到 1%" : [h("span", { class: "of" }, "占 "), pct + "%"])), h("b", { class: "v" }, fmt(value)));
  const shown = UI.fundWhoAll ? d.rows : d.rows.slice(0, TOP);
  return say(d.rows.length ? null : h("p", null, L.on ? "還沒有人買。" : "還沒有人買。打開「開放申購」，館友才買得到。"),
    h("div", { class: "bank-fh-cols", "aria-hidden": "true" }, ["暱稱", "開始買", "占基金", "現在值"].map(t => h("span", null, t))),
    h("ul", null, shown.map((x, i) => row(whoName(x), x.since, x.value, others[i])),
      d.rows.length > shown.length ? h("li", { class: "more" }, btn(`看全部 ${d.rows.length} 位`, () => { UI.fundWhoAll = true; stay(); }, "bank-btn")) : null,
      d.other > 0 ? row("剛成交、還沒列出的", null, d.other, rest) : null,
      row("你自己", L.since, d.own, mine, "me"),
      h("li", { class: "sum" }, h("span", { class: "n" }, "基金合計"), h("span", { class: "d" }), h("span", { class: "p" }, h("i"), h("em", null, "100%")), h("b", { class: "v" }, fmt(d.total)))),
    d.lv.length ? [h("h4", null, "做高、放空的", h("small", null, "不算在上面，保證金不在基金裡")),
      h("ul", { class: "lv" }, d.lv.map(x => h("li", null, h("span", { class: "n" }, whoName(x)), h("span", { class: "t " + x.side }, `${x.side === "short" ? "放空" : "做高"} ${x.lev} 倍`), h("b", { class: "v" }, fmt(x.value)))))] : null,
    h("p", null, "只有你看得到這份名單。排隊中的申購、贖回，成交以後才會算進來。"));
}
function ownDesk(c, it) {
  const { v, cfg, kit, R } = c, L = R.copy.lead, eq = L ? L.eq : 0, can = eq >= cfg.leadMin, on = !!(L && L.on), n = R.myFollowers || (L && L.holders) || 0;
  const put = () => amountPop(kit, "撥進基金帳戶", `從你的籌碼撥。手上有 ${fmt(v.cash)}。`, Math.max(0, v.cash), "撥進", amt => send({ op: "leadPut", amt }), [1000000, 5000000, 10000000]);
  const back = c.back ? h("button", { type: "button", class: "bank-fg-back", "aria-label": "回全部的基金", onClick: c.back }, "←") : null;
  if (!L) return [h("header", { class: "bank-fg-dh" }, back, h("div", { class: "bank-fg-name" }, h("h3", null, "開壹檔自己的基金"), h("small", null, "館友可以申購，你來操作"))),
    h("ul", { class: "bank-cp-rules" }, [`先撥錢進基金帳戶，值 ${fmt(cfg.leadMin)} 以上就能開放申購。`, "切到基金帳戶買賣館外股和外匯；有人申購、贖回時，系統會照持股比例替基金買賣。", `持有人賺到創新高的部分，週結時抽 ${cfg.feePct}% 績效費給你。`, "基金裡有別人的錢時，你自己要留壹部分單位，不能全拿走。"].map(t => h("li", null, t))),
    h("button", { type: "button", class: "bank-fg-go", onClick: put }, "撥錢進基金帳戶")];
  const x = ownFund(R), take = () => amountPop(kit, "從基金帳戶拿回", `只能拿現金，現在 ${fmt(L.chips)}。${L.minOwn ? `你自己至少要留 ${fmt(L.minOwn)}。` : ""}`, L.chips, "拿回", amt => send({ op: "leadTake", amt }), [1000000, 5000000, 10000000]);
  holdersLoad();
  const who = R.holders ? R.holders.rows.length : null; // 人數只算已經成交的
  const toWho = () => { UI.fundMoreMine = "who"; stay(); const el = document.querySelector(".bank-fg-desk.own .bank-fg-more"); if (el) el.scrollIntoView({ block: "start" }); };
  const more = tabbed([["who", "誰買了", who || null], ["mix", "持股比例"], ["tl", "最近買賣"], ["view", "館友看到的樣子"]], "fundMoreMine", "more", "看什麼", k => (k === "who" ? holderPage(c, L) : k === "tl" ? tradeList(x) : k === "view" ? [profileBox(x, cfg), sayLine(x), mixBars(x), h("p", { class: "bank-fg-hint" }, "館友看得到淨值線、持股比例、最近的買賣；看不到股數和你別的錢。")]
    : [L.hold.length || L.lev.length ? [holdList(L.hold), levList(L.lev)] : null, h("p", { class: "bank-fg-hint" }, L.hold.length || L.lev.length ? `現金 ${fmt(L.chips)}（${Math.round(x.cash * 100)}%）` : "基金裡還沒有股票，全是現金。")]));
  return [head(c, it, `${L.name || "我管的基金"}${who == null ? "" : `・${fmt(who)} 人持有`}`), chart(it, x),
    stats(cell("基金帳戶值", fit(eq)), cell("我自己的", fit(it.value)), cell("可用現金", fit(L.chips)), cell("收到績效費", fit(R.copy.earn))),
    h("button", { type: "button", class: "bank-fg-go", onClick: () => { setLead(true); UI.bankTab = "stock"; rerender(); } }, UI.bankLead ? "去股票頁下單 →" : "切到基金帳戶下單 →"),
    h("div", { class: "bank-fg-two three" }, h("button", { type: "button", onClick: put }, "撥錢進去"), h("button", { type: "button", disabled: L.chips > 0 ? null : true, onClick: take }, "拿回現金"), h("button", { type: "button", class: "who", onClick: toWho }, "誰買了 ", who == null ? null : h("b", null, `${who} 人`))),
    h("div", { class: "bank-fg-sw" }, switchBtn(on, () => toggleLead(!on), !on && !can), h("small", null, on ? "館友看得到淨值、持股比例、最近買賣；你別的錢看不到。" : can ? "打開之後館友可以申購。" : `基金帳戶值 ${fmt(cfg.leadMin)} 以上才能打開。`)),
    on ? npcSwitch(L) : null,
    L.units > 0 ? h("p", { class: "bank-fg-hint" }, `你有 ${unitText(L.own)} 單位，全部 ${unitText(L.units)} 單位${L.minOwn ? `・你至少要留 ${wan(L.minOwn)}` : ""}`) : null,
    sayEditor(L, send), more];
}

// c：{ v, kit, R, cfg, m 館方基金, holds 持有幾檔館友基金, back 手機的返回 }
export function fundDesk(c, it) {
  return shell(h("section", { class: "bank-fg-card bank-fg-desk" + (it.cat === "me" ? " own" : "") }, it.cat === "me" ? ownDesk(c, it) : it.cat === "mf" ? houseDesk(c, it) : userDesk(c, it)), "desk:" + it.key);
}
