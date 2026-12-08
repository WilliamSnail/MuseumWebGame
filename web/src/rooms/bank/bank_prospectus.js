// 基金的「公開說明書」（翊文 12-06 第 6 件）：明細頁最下面的警語旁邊、第壹次申購的勾選旁邊、理專的卡裡，都有「看公開說明書」鈕，打開這壹頁長長的細則。
// 內容在 shared/casino/prospectus.js（數字讀 NUM、規則照 fund.js）；這裡只畫畫面。上面壹排小標籤可以跳到哪壹條。不 import ui_bank.js。
import { closeOnOutside, miniLayer } from "../../core/ui_core.js"; import { btn, h } from "../../core/ui_dom.js";
import { FUND_PROSPECTUS_SUB, FUND_PROSPECTUS_TITLE, casFundProspectus } from "../../../../shared/casino/prospectus.js";

export function openProspectus(from) {
  const secs = casFundProspectus();
  const m = miniLayer(FUND_PROSPECTUS_TITLE, FUND_PROSPECTUS_SUB);
  m.card.classList.add("bank-help", "bank-psp");
  const body = h("div", { class: "bank-help-body bank-psp-body", tabindex: "0" });
  const els = secs.map(s => h("section", { class: "bank-help-sec bank-psp-sec", id: "psp-" + s.id }, h("h3", null, s.title), h("ul", null, s.items.map(t => h("li", null, t)))));
  body.append(...els);
  const chips = h("div", { class: "bank-help-tabs bank-psp-toc", role: "navigation", "aria-label": "跳到哪壹條" }, secs.map((s, i) => h("button", { type: "button", class: "bank-help-chip", onClick: () => { body.scrollTo({ top: els[i].offsetTop - body.offsetTop, behavior: "auto" }); } }, s.title.split("　")[1] || s.title)));
  m.card.append(chips, body, h("div", { class: "bank-acts" }, btn("看完了", () => m.close(), "big bank-btn gold")));
  closeOnOutside(m);
  if (from && els[secs.findIndex(s => s.id === from)]) { const i = secs.findIndex(s => s.id === from); requestAnimationFrame(() => { body.scrollTop = els[i].offsetTop - body.offsetTop; }); }
}
// 一顆「看公開說明書」的連結鈕（給警語旁邊、理專的卡用）
export const prospectusBtn = (cls = "bank-btn small") => btn("看公開說明書", () => openProspectus(), cls, { title: "打開基金的公開說明書（申購、贖回、費用、停損、擠兌的細則）" });
