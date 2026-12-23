// ================================================================
//  挑收藏的大格子（12-23，共用）：蓋在畫面上，好幾排、上面有篩選，點壹件就用。展廳、送佩佩在用；融合、委託之後也換成這個。
//  裡面就是同壹個 collectionStrip（ui_strip.js），只是排成好幾排，所以頁籤、篩選、排序都跟收藏列壹樣，不另外寫。樣式 css/core/pickgrid.css（字首 pg-）。
//  用法：pickGrid({ title(), lead(), top() 篩選上面那壹排（例：展台的縮圖）, word(item) 每件底下的字, strip: { …collectionStrip 的參數 }, used(item), onPick(item) })
//    要先確認才算數的（送佩佩）：foot() 底下那壹排放的東西（挑了誰、警告、確認鈕）、usedWord(item) 不能挑的寫為什麼、done 關掉那顆鈕的字；回傳的 m.refresh() 重畫格子和底下
//    onPick 回傳 false：這件不行，留著再挑；回傳 "done"：挑完了，關掉；其他：放好了，留著挑下壹件（title、lead 會重新問壹次）
//  畫面重畫（rerender）不會關掉它；換房間才會。
// ================================================================
import { closeOnOutside, itemTitle, miniLayer } from "./ui_core.js";
import { UI, btn, h } from "./ui_dom.js";
import { collectionStrip, stripStatFilters, stripStatSorts } from "./ui_strip.js";

let open = null;
export function pickGrid(o) {
  if (open) open.close();
  const m = miniLayer(o.title(), " "), head = m.card.querySelector("h2"), lead = m.card.querySelector(".sub"), at = [UI.screen, UI.params];
  m.card.classList.add("pg-card"); lead.className = "pg-lead"; lead.setAttribute("aria-live", "polite");
  const tell = () => { head.textContent = o.title(); lead.textContent = o.lead ? o.lead() : ""; if (top) top.replaceChildren(...o.top(tell)); foot.replaceChildren(...(o.foot ? o.foot() : []).filter(Boolean), bye); };
  const bye = btn(o.done || "好了", () => m.close(), o.foot ? "pg-bye" : "primary"), foot = h("div", { class: "pg-foot" + (o.foot ? " pg-ask" : "") });
  const top = o.top ? h("div", { class: "pg-top" }) : null;
  const used = it => !!o.used && o.used(it);
  const strip = collectionStrip({ filters: stripStatFilters(), sorts: stripStatSorts(), last: used, ...o.strip, grid: true, drag: false,
    meta: it => h("span", { class: "pg-t" + (used(it) ? " used" : "") }, used(it) ? (o.usedWord ? o.usedWord(it) : "展出中") : (o.word && o.word(it)) || (it.kind === "pillow" ? itemTitle(it) : it.pick.心情)),
    onPick: it => { const r = o.onPick(it); if (r === false) return; if (r === "done") { m.close(); return; } tell(); strip.refresh(); } });
  if (top) m.card.append(top);
  m.card.append(strip, foot);
  closeOnOutside(m);
  const close0 = m.close; m.close = () => { if (open !== m) return; open = null; close0(); };
  // 重畫會把 UI.cleanup 清空：還在同壹個畫面就再登記壹次，換房間才關
  const stay = () => UI.cleanup.push(() => setTimeout(() => { if (open !== m) return; if (UI.screen === at[0] && UI.params === at[1]) stay(); else m.close(); }, 0));
  m.refresh = () => { tell(); strip.refresh(); };
  open = m; stay(); tell();
  return m;
}
