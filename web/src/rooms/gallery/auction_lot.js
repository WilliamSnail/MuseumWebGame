// ================================================================
//  公開喊價的壹場（決定 0230，翊文 12-24：「改成公開喊價」）：現在最高是誰、多少，還剩多久，快速加價的鈕，之前誰喊過。
//  ui_art.js 的 auctionPane 叫 pubLot；暗中出價的舊場照舊畫在那邊。欄位看 shared/casino/auction.js 的 casAucView。
//  tickLots(框)：剩不到壹小時的倒數每秒走；框不在畫面上就停。
// ================================================================
import { CAS_AUC } from "../../../../shared/casino/auction.js";
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h } from "../../core/ui_dom.js";
import { armTwice, disarm } from "../../core/ui_twice.js";

const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const clock = ms => { const t = new Date(ms + 8 * HOUR), p = n => String(n).padStart(2, "0"); return `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`; }, date = ms => { const t = new Date(ms + 8 * HOUR); return `${t.getUTCMonth() + 1}/${t.getUTCDate()}`; };
export function leftOf(closeAt, now = Date.now()) {
  const l = closeAt - now; if (l <= 0) return "收標中";
  const d = Math.floor(l / DAY), hh = Math.floor((l % DAY) / HOUR), m = Math.floor((l % HOUR) / MIN), s = Math.floor((l % MIN) / 1000);
  return d ? `還有 ${d} 天 ${hh} 小時` : hh ? `還有 ${hh} 小時 ${m} 分` : `還有 ${m} 分 ${String(s).padStart(2, "0")} 秒`;
}
// 三顆快速鈕喊多少：最少的壹口、多壹成、多兩成半（進位到 unit，不超過上限，壹樣的不重複）
export function quickAmts(next, ceil) {
  const u = NUM.auction.unit || 1000, up = p => Math.ceil(next * p / u - 1e-6) * u; // 減壹點點：90 萬 ×1.1 在電腦裡是 990000.0000000001，不減會多進壹格
  return [...new Set([next, up(1.1), up(1.25)].map(n => (ceil > 0 ? Math.min(n, ceil) : n)))];
}
const paint = e => { const at = Number(e.dataset.close), l = at - Date.now(); const t = leftOf(at); if (e.textContent !== t) e.textContent = t; e.classList.toggle("hot", l > 0 && l < NUM.auction.snipeMin * MIN); };
// due：畫面上有壹場的時間到了，還沒換成結果（開很久、手機時鐘不準）：叫外面重讀，5 秒、10 秒、20 秒……越等越久，最久 5 分鐘
export function tickLots(box, due) { let tried = 0, gap = 5000; const t = setInterval(() => { if (!box.isConnected) { clearInterval(t); return; } const now = Date.now(); let over = false; box.querySelectorAll("[data-close]").forEach(e => { paint(e); if (Number(e.dataset.close) < now - 2500) over = true; }); if (!over) gap = 5000; else if (due && now - tried > gap) { if (tried) gap = Math.min(gap * 2, 300000); tried = now; due(); } }, 1000); }

// 原價＝剛展出時架上的價（casArtShelfPrice：照稀有度的固定價，不含景氣）。現在的價比它高多少、低多少；差不到壹個百分點就只寫原價
const firstOf = l => (NUM.art.tiers.find(t => t.name === l.tierName) || {}).base || 0;
function diffText(l) {
  const first = firstOf(l), p = first ? Math.round(((l.top != null ? l.top : l.reserve) / first - 1) * 100) : 0;
  return p ? `${l.top != null ? "現在" : "底價"}比原價${p > 0 ? "高" : "低"} ${Math.abs(p)}%` : "";
}

const WAIT = 800; // 別人剛喊完，鈕上的數字換了：這麼久之內不收，免得手指下面的價錢剛好變高
// 「某某喊到多少，超過你了」寫進那張卡，不要在上面另外多壹塊（手機會把最急著按的主鈕擠到第壹屏外）。記進 out（場次 id），回傳剩下要寫在上面的
export function takeOutbid(notes, open, out) {
  const tail = CAS_AUC.outbid.split("{n}")[1];
  return (notes || []).filter(t => { const l = t.endsWith(tail) && open.find(x => x.pub && !x.mineTop && x.top != null && !out[x.id] && t.startsWith(`「${x.title}」`)); if (l) out[l.id] = true; return !l; });
}
// o：{ busy, msg（這壹場剛剛喊的結果）, form（ui_art 的 aucForm：打到壹半的字、哪幾格開著）, bid(id, amt), cancel(id) }
export function pubLot(l, o) {
  const open = o.form.open || (o.form.open = {}), who = l.mineTop ? "你" : l.topName, dis = o.busy ? true : null;
  const left = h("b", { class: "gc-left", "data-close": String(l.closeAt) }); paint(left);
  const fold = (key, sum, ...kids) => h("details", { class: "gc-fold", open: open[l.id + key] ? "" : null, onToggle: e => { open[l.id + key] = e.target.open; } }, h("summary", null, sum), ...kids);
  const was = o.form.next || (o.form.next = {}), hold = o.form.hold || (o.form.hold = {}); if (was[l.id] != null && was[l.id] !== l.next) hold[l.id] = Date.now() + WAIT; was[l.id] = l.next;
  const outs = o.form.out || (o.form.out = {}); if (l.mineTop) delete outs[l.id]; const lost = !!outs[l.id];
  const now = l.top != null
    ? h("p", { class: "gc-now" + (l.mineTop ? " me" : lost ? " lost" : ""), role: lost ? "status" : null }, h("small", null, "現在最高"), h("b", null, casNum(l.top)), h("span", null, l.mineTop ? "是你" : [who, h("i", null, lost ? "超過你了" : "喊的")]))
    : h("p", { class: "gc-now none" }, h("small", null, CAS_AUC.noTop), h("b", null, casNum(l.reserve)), h("span", null, "起"));
  const first = firstOf(l), diff = diffText(l), was0 = first ? h("p", { class: "gc-meta gc-first" }, h("span", null, "原價 ", h("b", null, casNum(first))), diff ? h("span", null, diff) : null) : null;
  const meta = h("p", { class: "gc-meta" }, left, l.late ? h("span", { class: "gc-late" }, `有人搶，延到 ${clock(l.closeAt)}`, h("i", null, `最晚 ${clock(l.lastAt)}`)) : h("span", null, `${date(l.closeAt)} ${clock(l.closeAt)} 收標`), l.ceil > 0 ? h("span", null, `最多喊到 ${casNum(l.ceil)}`) : null); // 底價：沒人喊的時候就是上面那個數字，有人喊了寫在「誰喊過」最下面
  let act;
  if (l.mineSeller) act = h("div", { class: "gc-act" }, l.canCancel ? btn(CAS_AUC.cancel, () => o.cancel(l.id), "small gal-btn", { disabled: dis }) : h("p", { class: "gc-say" }, "你的畫，有人喊了，等收標"));
  else if (l.mineTop) act = h("div", { class: "gc-act" }, h("p", { class: "gc-say me" }, l.full ? "喊到上限了" : "等收標", h("small", null, l.full ? "沒有人能再超過你" : `鎖住 ${casNum(l.top)}，被超過會馬上退`)));
  else if (l.full) act = h("div", { class: "gc-act" }, h("p", { class: "gc-say" }, fill(CAS_AUC.ceilFull, { n: casNum(l.ceil) })));
  else {
    const [first, ...up] = quickAmts(l.next, l.ceil), more = l.top != null ? up : []; // 還沒人喊：多加只是白付，只留壹顆
    // 最少的壹口按壹下就喊；加價的兩顆第壹下變「再按壹次」，2 秒沒按、按別顆、有人喊了（整張重畫）都變回來
    const say = n => [h("span", null, "喊 ", h("b", null, casNum(n))), l.top != null ? h("small", null, `多 ${casNum(n - l.top)}`) : null], name = n => `喊 ${casNum(n)} 籌碼，買「${l.title}」`, arms = new Map();
    const look = (el, n, on) => { el.classList.toggle("armed", on); el.setAttribute("aria-label", (on ? "再按壹次，" : "") + name(n)); el.replaceChildren(...(on ? [h("span", null, h("b", null, "再按壹次")), h("small", null, `喊 ${casNum(n)}`)] : say(n)).filter(Boolean)); };
    const press = (el, n, once) => {
      if (Date.now() < (hold[l.id] || 0)) return;
      if (once) disarm(); else { if (!arms.has(n)) arms.set(n, armTwice(el, { ms: 2000, on: x => look(x, n, true), off: x => look(x, n, false) })); if (!arms.get(n).press()) return; }
      o.bid(l.id, n);
    };
    const cry = (n, cls) => btn(say(n), e => press(e.currentTarget, n, cls !== "small"), "gal-btn " + cls, { disabled: dis, "aria-label": name(n) });
    act = h("div", { class: "gc-act" + (hold[l.id] > Date.now() ? " gc-wait" : "") }, more.length ? h("div", { class: "gc-more" + (more.length < 2 ? " one" : "") }, more.map(n => cry(n, "small"))) : null, cry(first, "primary gc-main"), lost ? h("small", { class: "gc-back" }, "你剛剛喊的，籌碼退回來了") : null);
  }
  const inp = h("input", { type: "number", inputmode: "numeric", class: "gal-in", "data-lot": l.id, min: String(l.next), step: String(NUM.auction.unit || 1000), value: o.form.bid[l.id] != null ? String(o.form.bid[l.id]) : String(l.next), "aria-label": `自己打要喊多少，最少 ${casNum(l.next)}`, onInput: e => { o.form.bid[l.id] = e.target.value === "" ? "" : Number(e.target.value); } });
  const folds = h("div", { class: "gc-folds" },
    l.cries && l.cries.length ? fold("c", `之前誰喊過（${l.cries.length}）`, h("ol", { class: "gc-cries" }, l.cries.map(c => h("li", { class: c.mine ? "me" : null }, h("span", null, c.mine ? "你" : c.name), h("b", null, casNum(c.amt)), h("small", null, `${date(c.at)} ${clock(c.at)}`))), h("li", null, h("span", null, "底價"), h("b", null, casNum(l.reserve)), h("small", null, "開拍")))) : null,
    !l.mineSeller && !l.mineTop && !l.full ? fold("n", "自己打金額", h("div", { class: "gal-bid gc-own" }, inp, btn("喊這個價", () => { if (Date.now() >= (hold[l.id] || 0)) o.bid(l.id, Number(inp.value)); }, "small gal-btn", { disabled: dis }))) : null);
  return h("article", { class: "gal-lot gc-lot" + (l.mineTop ? " has-bid" : "") + (l.mineSeller ? " mine-seller" : "") },
    h("div", { class: "gal-easel", "aria-hidden": "true" }, h("div", { class: "gal-easel-art", html: o.art || "" })),
    h("div", { class: "gal-lot-info gc-info" }, h("p", { class: "gal-lot-t" }, h("b", null, l.title), h("i", { class: "gal-tier" }, l.tierName), h("i", { class: "gal-self" }, l.mineSeller ? "你的畫" : l.sellerName)), now, was0, meta, act, o.msg && !(l.mineTop && o.msg.tone === "good") ? h("p", { class: "gc-msg " + o.msg.tone, role: "status" }, o.msg.text) : null, folds));
}
