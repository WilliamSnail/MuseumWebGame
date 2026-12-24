// ================================================================
//  圖鑑主題頁（乙，12-24）：一頁 8 種指定的長相，湊滿按鈕領。規則在 shared/core/codex_themes.js，樣式 css/rooms/codex_wall.css（字首 cxt-，格子沿用牆的 cxw-c）
//    viewToggle(view, onView)：牆和主題頁共用的「全部｜主題」兩顆鈕
//    codexThemeView({ toggle, show, peek, claim }) → { el, start }
//  排法照美術統籌：沒湊滿又不用先解開的打開（差最少的在上）；可以領的排最上面；收滿、要先解開的收成一行，點了才打開
// ================================================================
import { CODEX_THEMES, themePages } from "../../../shared/core/codex_themes.js";
import { ROLLED, hatWord, isFree, usable } from "../../../shared/core/logic.js";
import { LOOK_CATS, STARS, lookKey, madeLooks } from "../../../shared/core/codex.js";
import { NUM } from "../../../shared/core/config.js";
import { ART } from "../core/art.js";
import { P, RCOLOR, frogHTML } from "../core/ui_core.js";
import { $, $$, UI, btn, h } from "../core/ui_dom.js";

export function viewToggle(view, onView) {
  const ready = themePages(P).filter(p => p.ready).length; // 可以領的頁數寫在鈕上，停在「全部」也看得到
  return h("div", { class: "cxw-view", role: "group", "aria-label": "圖鑑看法" }, [["all", "全部"], ["theme", ready ? `主題 ●${ready}` : "主題"]].map(([v, t]) =>
    h("button", { type: "button", class: "cxw-vb" + (view === v ? " on" : ""), "aria-pressed": String(view === v), onClick: () => { if (view !== v) onView(v); } }, t)));
}
export const themePrize = () => `靈感 ${NUM.codexTheme.insp}${NUM.hats.open ? `、帽布 ${NUM.codexTheme.cloth}` : ""}`;

export function codexThemeView({ toggle, show, peek, claim }) {
  const pages = themePages(P), made = madeLooks(P), done = pages.filter(p => p.claimed).length;
  const need = pick => (isFree(P) ? [] : LOOK_CATS.filter(c => !usable(P, c).includes(pick[c])).map(c => pick[c])); // 還沒解開的選項
  pages.forEach(p => { p.locks = [...new Set(p.looks.filter(l => !l.done).flatMap(l => need(l.pick)))]; });
  const rank = p => (p.ready ? 0 : p.full || p.claimed ? 3 : p.locks.length ? 2 : 1);
  const order = pages.slice().sort((a, b) => rank(a) - rank(b) || b.n - a.n);
  const open = UI.codexThemeOpen || (UI.codexThemeOpen = {});
  const shownPick = l => { const m = made.get(lookKey(l.pick)); return Object.assign({}, l.pick, { [ROLLED]: m ? m.best : STARS[0] }); };

  const cell = l => {
    const e = made.get(lookKey(l.pick)), r = e ? e.best : null, have = l.done || l.plain;
    const state = l.done ? "做過了" : l.plain ? "只有普通的，要稀有以上" : "還沒做";
    return `<button type="button" class="cxw-c${l.done ? " own" : l.plain ? " cxt-plain" : ""}"${l.done ? ` data-r="${r}" style="--r:${RCOLOR[r]}"` : ""} data-id="${lookKey(l.pick)}" aria-label="${l.pick.心情}的${l.pick.顏色}佩佩，${hatWord(l.pick.帽子)}，${l.pick.姿勢}：${state}">`
      + `<span class="cxw-pic">${have ? frogHTML(shownPick(l)) : ART.frog(l.pick, { silhouette: true })}</span>${l.done ? `<b class="cxw-star">${r[0]}</b>` : l.plain ? '<b class="cxt-need">要稀有</b>' : ""}${!have && need(l.pick).length ? `<span class="cxw-lock">${ART.icon("lock")}</span>` : ""}</button>`;
  };
  const card = p => {
    const ready = p.ready, fold = !ready && (p.claimed || p.full || p.locks.length > 0), opened = !fold || !!open[p.id];
    const state = p.claimed ? "✓ 領過了" : p.full && !ready ? "✓ 湊滿了" : p.locks.length ? `要先解開：${p.locks.join("、")}` : p.rare ? "要稀有以上" : "";
    const title = [h("b", null, p.name), h("span", { class: "cxt-n" }, `${p.n}／${p.looks.length}`), state ? h("small", { class: "cxt-s" }, state) : null];
    const left = p.looks.filter(l => !l.done); // 只差一兩隻：直接寫缺哪隻，不用一格格點
    const lack = !fold && left.length > 0 && left.length <= 2 ? `還差 ${left.length} 隻：${left.map(l => [l.pick.心情, l.pick.顏色, hatWord(l.pick.帽子), l.pick.姿勢].join("・")).join("、")}` : "";
    let box = null;
    const hd = fold ? h("button", { type: "button", class: "cxt-h", "aria-expanded": String(opened), onClick: () => { open[p.id] = !open[p.id]; const nu = card(p); box.replaceWith(nu); $("button.cxt-h", nu).focus(); } }, title) : h("div", { class: "cxt-h" }, title);
    box = h("div", { class: `cxt-card${ready ? " ready" : ""}${fold ? " fold" : ""}` }, hd,
      opened ? h("div", { class: "cxt-g", html: p.looks.map(cell).join("") }) : null,
      lack ? h("small", { class: "cxt-s" }, lack) : null,
      ready ? btn(`領獎：${themePrize()}`, () => claim(p.id), "primary cxt-claim") : null);
    return box;
  };
  const list = h("div", { class: "cxt-list" }, order.map(card));
  const lookOf = id => pages.flatMap(p => p.looks).find(l => lookKey(l.pick) === id);
  list.addEventListener("click", e => {
    const b = e.target.closest(".cxw-c"); if (!b) return;
    const again = b.classList.contains("sel"); $$(".sel", list).forEach(x => x.classList.remove("sel")); b.classList.add("sel");
    show(shownPick(lookOf(b.dataset.id)));
    peek(b, again);
  });
  const el = h("div", { class: "cxw cxt" },
    h("div", { class: "cxw-n" }, h("div", { class: "cxw-num" }, h("b", null, `主題 ${done}`, h("small", null, `／${CODEX_THEMES.length}`)), isFree(P) ? null : h("small", { class: "cxt-rule" }, `壹頁${themePrize()}・全領拿`, h("span", { class: "cxt-nw" }, "「策展助理」"))), toggle), list);
  const start = () => { const f = $(".cxw-c.own", list) || $(".cxw-c", list); if (f) { f.classList.add("sel"); show(shownPick(lookOf(f.dataset.id))); } };
  return { el, start };
}
