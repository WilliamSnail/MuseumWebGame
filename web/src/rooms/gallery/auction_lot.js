// ================================================================
//  公開喊價的壹場（決定 0230，翊文 12-24：「改成公開喊價」）：現在最高是誰、多少，還剩多久，快速加價的鈕，之前誰喊過。
//  ui_art.js 的 auctionPane 叫 pubLot；暗中出價的舊場照舊畫在那邊。欄位看 shared/casino/auction.js 的 casAucView。
//  tickLots(框)：剩不到壹小時的倒數每秒走；框不在畫面上就停。
// ================================================================
import { CAS_AUC } from "../../../../shared/casino/auction.js";
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h } from "../../core/ui_dom.js";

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
  const u = NUM.auction.unit || 1000, up = p => Math.ceil(next * p / u) * u;
  return [...new Set([next, up(1.1), up(1.25)].map(n => (ceil > 0 ? Math.min(n, ceil) : n)))];
}
const paint = e => { const at = Number(e.dataset.close), l = at - Date.now(); const t = leftOf(at); if (e.textContent !== t) e.textContent = t; e.classList.toggle("hot", l > 0 && l < NUM.auction.snipeMin * MIN); };
export function tickLots(box) { const t = setInterval(() => { if (!box.isConnected) { clearInterval(t); return; } box.querySelectorAll("[data-close]").forEach(paint); }, 1000); }

// o：{ busy, form（ui_art 的 aucForm：打到壹半的字、哪幾格開著）, bid(id, amt), cancel(id) }
export function pubLot(l, o) {
  const open = o.form.open || (o.form.open = {}), who = l.mineTop ? "你" : l.topName, dis = o.busy ? true : null;
  const left = h("b", { class: "gc-left", "data-close": String(l.closeAt) }); paint(left);
  const fold = (key, sum, ...kids) => h("details", { class: "gc-fold", open: open[l.id + key] ? "" : null, onToggle: e => { open[l.id + key] = e.target.open; } }, h("summary", null, sum), ...kids);
  const now = l.top != null
    ? h("p", { class: "gc-now" + (l.mineTop ? " me" : "") }, h("small", null, "現在最高"), h("b", null, casNum(l.top)), h("span", null, l.mineTop ? "是你" : who))
    : h("p", { class: "gc-now none" }, h("small", null, CAS_AUC.noTop), h("b", null, casNum(l.reserve)), h("span", null, "起"));
  const meta = h("p", { class: "gc-meta" }, left, l.late ? h("span", { class: "gc-late" }, `延到 ${clock(l.closeAt)}，最晚 ${clock(l.lastAt)}`) : h("span", null, `${date(l.closeAt)} ${clock(l.closeAt)} 收標`), l.ceil > 0 ? h("span", null, `最多喊到 ${casNum(l.ceil)}`) : null); // 底價：沒人喊的時候就是上面那個數字，有人喊了寫在「誰喊過」最下面
  let act;
  if (l.mineSeller) act = h("div", { class: "gc-act" }, l.canCancel ? btn(CAS_AUC.cancel, () => o.cancel(l.id), "small gal-btn", { disabled: dis }) : h("p", { class: "gc-say" }, "你的畫，有人喊了，等收標"));
  else if (l.mineTop) act = h("div", { class: "gc-act" }, h("p", { class: "gc-say me" }, CAS_AUC.youTop, h("small", null, `鎖住 ${casNum(l.top)}，被超過會馬上退`)));
  else if (l.full) act = h("div", { class: "gc-act" }, h("p", { class: "gc-say" }, fill(CAS_AUC.ceilFull, { n: casNum(l.ceil) })));
  else {
    const [first, ...more] = quickAmts(l.next, l.ceil), cry = (n, cls) => btn(["喊 ", h("b", null, casNum(n))], () => o.bid(l.id, n), "gal-btn " + cls, { disabled: dis, "aria-label": `喊 ${casNum(n)} 籌碼，買「${l.title}」` });
    act = h("div", { class: "gc-act" }, more.length ? h("div", { class: "gc-more" }, more.map(n => cry(n, "small"))) : null, cry(first, "primary gc-main"));
  }
  const inp = h("input", { type: "number", inputmode: "numeric", class: "gal-in", "data-lot": l.id, min: String(l.next), step: String(NUM.auction.unit || 1000), value: o.form.bid[l.id] != null ? String(o.form.bid[l.id]) : String(l.next), "aria-label": `自己打要喊多少，最少 ${casNum(l.next)}`, onInput: e => { o.form.bid[l.id] = e.target.value === "" ? null : Number(e.target.value); } });
  const folds = h("div", { class: "gc-folds" },
    l.cries && l.cries.length ? fold("c", `之前誰喊過（${l.cries.length}）`, h("ol", { class: "gc-cries" }, l.cries.map(c => h("li", { class: c.mine ? "me" : null }, h("span", null, c.mine ? "你" : c.name), h("b", null, casNum(c.amt)), h("small", null, `${date(c.at)} ${clock(c.at)}`))), h("li", null, h("span", null, "底價"), h("b", null, casNum(l.reserve)), h("small", null, "開拍")))) : null,
    !l.mineSeller && !l.mineTop && !l.full ? fold("n", "自己打金額", h("div", { class: "gal-bid gc-own" }, inp, btn("喊這個價", () => o.bid(l.id, Number(inp.value)), "small gal-btn", { disabled: dis }))) : null);
  return h("article", { class: "gal-lot gc-lot" + (l.mineTop ? " has-bid" : "") + (l.mineSeller ? " mine-seller" : "") },
    h("div", { class: "gal-easel", "aria-hidden": "true" }, h("div", { class: "gal-easel-art", html: o.art || "" })),
    h("div", { class: "gal-lot-info gc-info" }, h("p", { class: "gal-lot-t" }, h("b", null, l.title), h("i", { class: "gal-tier" }, l.tierName), h("i", { class: "gal-self" }, l.mineSeller ? "你的畫" : l.sellerName)), now, meta, act, folds));
}
