// ================================================================
//  收藏列的數值和篩選（collectionStrip，公用，11-15）、視線（trackGaze）。
//  12-05 從 ui_core.js 拆出來（資料夾整理 H：單檔不超過 1,200 行），內容沒改。ui_core 自己不用這兩段；這支 import ui_core，ui_core 不 import 這支。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { FX } from "../fx/fx.js";
import { FAILED, ROLLED, allOpts, parsePillowKey } from "../../../shared/core/logic.js";
import { memberPower } from "../../../shared/core/systems.js";
import { crewUnit } from "../../../shared/cellar/crew.js";
import { P, itemHTML, itemTitle, rdot, holdItem, typeOf, collectionItems } from "./ui_core.js"; import { UI, h, $, btn } from "./ui_dom.js"; import { foilOf } from "./ui_foil.js";

// ---------- 收藏列的數值和篩選（公用，11-15，翊文：「收藏裡的佩佩能不能也寫數值，還有 FILTER，做一個公用的」）----------
// 用法：collectionStrip({ ..., stats: true })：每隻佩佩下面蓋壹條「強度・稀有度」，上面多稀有度、強度、心情、顏色、帽子、姿勢的篩選，排序多「強度高的先」「稀有度高的先」。
// 想自己換篩選或排序就給 o.filters、o.sorts（地下收藏庫挑隊員就是自己給的）。
const RAR_ORDER = ["普通", "稀有", "超稀有", "傳說級稀有", "不可名狀"];
const RAR_SHORT = { 普通: "普通", 稀有: "稀有", 超稀有: "超稀", 傳說級稀有: "傳說", 不可名狀: "不可名" };
export function stripPick(it) { return it.kind === "pillow" ? ((parsePillowKey(it.key).print || {}).pick || null) : it.pick || null; }
export function stripRarity(it) { const p = stripPick(it); return p && p[ROLLED] ? p[ROLLED] : ""; }
// 強度：只有佩佩有（跟地下收藏庫算的同壹份）。新的地下打開以後叫力氣，1～4
export function stripPower(it) { return it.kind === "pepe" && it.pick ? crewUnit(it).pw : ""; }
const powerWord = () => "力氣";
export function stripStatFilters() {
  const f = g => it => (stripPick(it) || {})[g];
  return [["稀有度", stripRarity], [powerWord(), stripPower], ["心情", f("心情")], ["顏色", f("顏色")], ["帽子", f("帽子")], ["姿勢", f("姿勢")]];
}
export function stripStatSorts() {
  const rk = it => RAR_ORDER.indexOf(stripRarity(it));
  return [["new", "照收藏順序", null], ["power", powerWord() + "大的先", (a, b) => (Number(stripPower(b)) || 0) - (Number(stripPower(a)) || 0)], ["rar", "稀有度高的先", (a, b) => rk(b) - rk(a)]];
}
export function stripStatChip(it) {
  const pw = stripPower(it), rr = stripRarity(it);
  if (pw === "" && !rr) return null;
  return h("span", { class: "si-stat", title: [pw !== "" ? powerWord() + " " + pw : "", rr].filter(Boolean).join("・") }, pw !== "" ? h("b", null, powerWord()[0] + pw) : null, rr ? h("i", null, RAR_SHORT[rr] || rr) : null);
}
// o.last(item)：這些排到最後面（展廳：展出中的）。o.only：{ label, test(item), clear() }，只看合條件的，標題旁邊多壹顆可以拿掉的牌子（沒給 clear 就不能拿掉）；頁籤的數字也只算合的。
// o.grid：排成好幾排（ui_pickgrid.js 的大格子用），滾輪照平常往下捲。
export function collectionStrip(o) {
  const tabs = o.tabs || ["pepe", "failed", "pillow"];
  const names = { pepe: "佩佩", failed: "失敗作", pillow: "抱枕", repaired: "修復品" };
  let cur = o.start || tabs[0];
  let limit = 40;
  if (o.stats && !o.sorts) o = { ...o, sorts: stripStatSorts() };
  let sortBy = o.sorts ? o.sorts[0][0] : null; // o.sorts：[[id, 名字, 比較函式]]
  const pickOf = it => it.kind === "pillow" ? ((parsePillowKey(it.key).print || {}).pick || null) : it.pick;
  // 收藏列的篩選（翊文 11-08：顏色、姿勢）：空字串 ＝ 全部。o.filters：[[名字, 取值函式]]，地下收藏庫挑隊員用「強度、心情、帽子、姿勢」（翊文 11-13：「應該要能篩選 pepe 的能力，這樣才好選擇」）
  const fdefs = o.filters || (o.stats ? stripStatFilters() : null) || [["顏色", it => (pickOf(it) || {}).顏色], ["姿勢", it => (pickOf(it) || {}).姿勢]];
  // o.filterKey：篩選記在 UI 裡，挑了壹隻、畫面重畫之後還在（地下收藏庫挑隊員：選了「帽子：巫師帽」再挑幾隻，不會被洗掉）
  const saved = o.filterKey ? ((UI.stripFilt || (UI.stripFilt = {}))[o.filterKey] || (UI.stripFilt[o.filterKey] = {})) : null;
  const filt = Object.fromEntries(fdefs.map(([n]) => [n, (saved && saved[n]) || ""]));
  const anyFilt = () => Object.values(filt).some(Boolean);
  const pool = k => { const a = collectionItems(k); return o.only ? a.filter(o.only.test) : a; };
  const wrap = h("div", { class: "strip-wrap" + (o.grid ? " strip-grid" : "") });
  const head = h("div", { class: "strip-head" });
  const strip = h("div", { class: "strip", role: "list" });
  const fillStrip = () => {
    if (o.only && !pool(cur).length) cur = tabs.find(t => pool(t).length) || cur; // 這壹頁合的放完了，換到還有的那頁
    const all = pool(cur);
    let items = all.filter(it => fdefs.every(([c, g]) => !filt[c] || String(g(it)) === filt[c]));
    // 顏色、姿勢的下拉選單：只列出這個頁籤裡有的
    const filterSel = ([c, g]) => {
      const have = new Set(all.map(it => g(it)).filter(v => v !== undefined && v !== null && v !== "").map(String));
      if (have.size < 2 && !filt[c]) return null;
      const known = o.filters || o.stats ? [] : allOpts(c);
      let opts = known.filter(n => have.has(n)).concat([...have].filter(n => !known.includes(n)).sort((a, b) => (isNaN(a) || isNaN(b) ? 0 : b - a))); // 數字（強度）大的在前
      if (c === "稀有度") opts = RAR_ORDER.filter(n => have.has(n)); // 稀有度照普通到不可名狀排
      const sel = h("select", { class: "strip-filter" + (filt[c] ? " on" : ""), "aria-label": "篩選" + c },
        h("option", { value: "" }, o.grid ? c : `${c}：全部`), ...opts.map(n => h("option", { value: n }, o.grid && c !== powerWord() ? n : `${c}：${n}`)));
      sel.value = filt[c];
      sel.addEventListener("change", () => { filt[c] = sel.value; if (saved) saved[c] = sel.value; limit = 40; fillStrip(); });
      return sel;
    };
    const srt = o.sorts && o.sorts.find(s => s[0] === sortBy);
    if (srt && srt[2]) items = items.slice().sort(srt[2]);
    if (o.last) items = items.filter(it => !o.last(it)).concat(items.filter(o.last));
    head.replaceChildren(
      h("span", { class: "strip-title" }, (o.titles && o.titles[cur]) || o.title || "你的收藏"), // o.titles：每個頁籤自己的標題（11-08，抱枕工作台）
      o.only ? h(o.only.clear ? "button" : "span", { type: o.only.clear ? "button" : null, class: "strip-only", "aria-label": o.only.clear ? `只看${o.only.label}，按壹下看全部` : null, onClick: o.only.clear || null }, `只看${o.only.label}`, o.only.clear ? h("i", { "aria-hidden": "true" }, "✕") : null) : null,
      tabs.length > 1 ? h("div", { class: "seg" }, tabs.map(t => h("button", { type: "button", class: "seg-btn" + (t === cur ? " on" : ""), onClick: () => { cur = t; limit = 40; fillStrip(); } }, `${names[t]} ${pool(t).length}`))) : null,
      o.sorts ? h("div", { class: "seg strip-sort" }, o.sorts.map(([id, label]) => h("button", { type: "button", class: "seg-btn" + (id === sortBy ? " on" : ""), onClick: () => { sortBy = id; fillStrip(); } }, label))) : null,
      h("div", { class: "strip-filters" }, ...fdefs.map(filterSel), anyFilt() ? h("span", { class: "strip-count" }, `符合 ${items.length} 件`) : null),
      (o.hints && o.hints[cur]) || o.hint ? h("span", { class: "strip-hint" }, (o.hints && o.hints[cur]) || o.hint) : null);
    if (!items.length && all.length) { strip.replaceChildren(h("p", { class: "empty" }, "沒有符合篩選的。把上面的篩選改回「全部」看看。")); return; }
    if (!items.length && o.only) { strip.replaceChildren(h("p", { class: "empty" }, `收藏裡沒有別的合${o.only.label}的了。`)); return; }
    if (!items.length) {
      strip.replaceChildren(h("p", { class: "empty" }, cur === "pillow" ? "還沒有抱枕，去抱枕工作台做一個。" : cur === "failed" ? `還沒有失敗作（擲出 ${NUM.fumbleFrom}–100 才會有）。` : "還沒有佩佩，去手作坊做一隻。"));
      return;
    }
    const els = items.slice(0, limit).map(item => {
      const rr = item.kind === "pillow" ? (parsePillowKey(item.key).print ? parsePillowKey(item.key).print.pick[ROLLED] : "普通") : item.kind === "failed" ? FAILED : item.kind === "repaired" ? "修復品" : item.pick[ROLLED];
      const hurt = item.kind === "pepe" && P.injured && P.injured[item.key];
      const el = h("button", { type: "button", class: "strip-item" + (o.selected && o.selected(item) ? " on" : "") + (item.perfect ? " perfect" : "") + (hurt ? " hurt" : "") + (o.meta ? " has-meta" : "") + foilOf(rr), role: "listitem", "aria-label": itemTitle(item), title: itemTitle(item), dataset: { r: rr } },
        h("span", { class: "si-art", html: itemHTML(item) }),
        o.meta ? o.meta(item) : null, // 每隻底下的小卡（地下收藏庫挑隊員用）
        item.kind !== "pillow" ? rdot(rr) : null, o.stats ? stripStatChip(item) : null, o.badge ? o.badge(item) : null, hurt ? h("span", { class: "si-hurt", title: "受傷了" }, "傷") : null);
      const pickIt = () => o.onPick ? o.onPick(item, el) : holdItem(item, el);
      if (o.drag) {
        UI.cleanup.push(FX.makeDraggable(el, { type: typeOf(item), data: item, panX: true, onTap: pickIt }));
        el.addEventListener("click", e => { if (e.detail === 0) pickIt(); }); // 鍵盤 Enter／空白鍵
      } else el.addEventListener("click", () => o.onPick && o.onPick(item, el));
      return el;
    });
    if (items.length > limit) els.push(h("button", { type: "button", class: "strip-more", onClick: () => { limit += 60; fillStrip(); } }, `還有 ${items.length - limit} 件`));
    strip.replaceChildren(...els);
  };
  if (!o.grid) strip.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  fillStrip();
  wrap.append(head, strip);
  wrap.refresh = fillStrip;
  return wrap;
}

// ---------- 視線（理智低、偏執時，展品轉頭看你） ----------
// 熄燈時手電筒照在哪。只放在熄燈那壹層：放在整頁上，每動壹下滑鼠整頁的樣式都要重算（圖鑑量到壹格 25 毫秒，12-24）
export function lightAt(x, y) { const el = document.getElementById("lights"); if (el) { el.style.setProperty("--mx", x + "px"); el.style.setProperty("--my", y + "px"); } }
export function trackGaze(e) {
  const x = e.clientX, y = e.clientY;
  lightAt(x, y);
  if (!document.body.classList.contains("watching")) return;
  const root = document.documentElement;
  root.style.setProperty("--gx", ((x / innerWidth - 0.5) * 2).toFixed(2));
  root.style.setProperty("--gy", ((y / innerHeight - 0.5) * 2).toFixed(2));
}
