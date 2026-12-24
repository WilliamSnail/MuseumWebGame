// ================================================================
//  館友證「背包」裡的帽子（決定 0231，樣子是翊文選的掛吊牌）：帽布、帽扣各幾個、去哪裡拿、能做什麼；再來是手上的帽子，壹頂壹列。
//    hatsPane(H, { onMend, toCraft })
//      H ＝ passView 的 hats：{ cloth, clasp, make 做新的要剩多少, mend 修壹頂幾個, rows: [{ id, hat, d, on, never, last 只能再用壹次, again 還能花帽布再做壹隻 { cloth } }] 手上的, worn 幾頂戴在頭上, wornOut 其中幾頂壞了, fix 壞的裡面能修的是哪幾種, can 解開過能造的帽子沒有 }。沒打開是 null，這裡就什麼都不畫
//      onMend(row, pay) 修壹頂，pay 是 "cloth" 或 "button"；toCraft 去手作坊（戴在頭上的也在那裡修，圖鑑看不到剩幾 %）
//  吊牌、修好的鈕都是共用零件（web/src/core/ui_hat.js），不要在這裡另外畫。規則在 shared/social/hatcraft.js
// ================================================================
import { btn, cicon, h, icon, snd } from "../core/ui_dom.js";
import { HAT_FROM, hatRows } from "../core/ui_hat.js";
import { hatMendText } from "../../../shared/social/hatcraft.js";

export const HATS_FOLD = 6; // 先看得到幾頂，其他的按了才展開
const CLASP_FROM = "地下收藏庫開到好的寶箱而且走贏、每週任務全做完";
const NO_FIX = "手上和頭上的都壞了，再做到那件事就能再拿壹頂", NO_FIX_LAST = "手上和頭上的都壞了（這頂也算），再做到那件事就能再拿壹頂"; // 剩最後壹次的，規則已經當它壞了
const mat = (ic, name, n, from, use) => h("div", { class: "ph-mat" + (n ? "" : " none") }, h("span", { class: "ph-mat-i", "aria-hidden": "true" }, cicon(ic)),
  h("b", null, name, " ", h("strong", null, String(n))), h("small", null, `用來${use}`), h("small", null, `去哪裡拿：${from}`));
// 手機：卡片只放圖、名字、幾個，說明收成壹行，按了展開。哪壹種是 0，去哪裡拿直接寫出來
const MATS = H => [["hatCloth", "帽布", H.cloth, HAT_FROM, "造帽子、修帽子"], ["hatButton", "帽扣", H.clasp, CLASP_FROM, "造帽子，也能修帽子"]];
const how = (H, o) => h("div", { class: "ph-how" }, MATS(H).filter(m => !m[2] && !told).map(m => h("p", null, h("b", null, "沒有" + m[1] + "。"), "去哪裡拿：" + m[3])),
  h("button", { type: "button", "aria-expanded": String(told), onClick: () => { told = !told; snd("flip"); o.redraw(); } }, "能做什麼、去哪裡拿", icon("chevUp")),
  told ? MATS(H).map(m => h("p", null, h("b", null, m[1] + "："), "用來" + m[4] + "。去哪裡拿：" + m[3])) : null);
// 要處理的排前面：壞了、剩最後壹次、快壞了，然後才是滿的
const rank = r => (r.last ? 0.5 : r.d);
export const hatsOrder = rows => rows.slice().sort((a, b) => rank(a) - rank(b) || (a.hat < b.hat ? -1 : a.hat > b.hat ? 1 : a.id - b.id));

let told = false, open = false; // told 說明、open 其他的帽子， 展開了沒：修好壹頂會重畫，不要又收起來
export function hatsPane(H, o) {
  if (!H) return null;
  const all = hatsOrder(H.rows), show = open ? all : all.slice(0, HATS_FOLD), rest = all.length - HATS_FOLD;
  const row = r => ({ name: r.hat, pct: r.d, last: r.last, again: r.again && r.again.cloth, noFix: r.never ? (r.last ? NO_FIX_LAST : NO_FIX) : null, onFix: pay => o.onMend(r, pay) });
  return h("section", { class: "sp-sec ph-sec" }, h("h3", null, `帽子　手上 ${all.length} 頂`),
    h("div", { class: "ph-mats" }, MATS(H).map(m => mat(...m))), how(H, o),
    all.length ? hatRows(show.map(row), { cloth: H.cloth, button: H.clasp, cost: H.mend, make: H.make, named: true, bag: true })
      : h("p", { class: "sp-note ph-none" }, H.can ? "手上沒有帽子。去手作坊用帽布和帽扣造壹頂。" : "手上沒有帽子。先在手作坊解開壹種，再用帽布和帽扣造。棒球帽不用造。"),
    rest > 0 ? h("button", { type: "button", class: "ph-more", "aria-expanded": String(open), onClick: () => { open = !open; snd("flip"); o.redraw(); } }, open ? "收起來" : `再看 ${rest} 頂`) : null,
    H.worn ? h("p", { class: "sp-note" }, `還有 ${H.worn} 頂戴在佩佩頭上` + (H.wornOut ? `，其中 ${H.wornOut} 頂壞了。${H.fix.length ? `${H.fix.slice(0, 3).join("、")}${H.fix.length > 3 ? `等 ${H.fix.length} 種` : ""}：${hatMendText()}。` : ""}` : "。")) : null,
    h("div", { class: "sp-go" }, btn(["去手作坊造帽子、修帽子 ", h("span", { "aria-hidden": "true" }, "→")], o.toCraft, "small")));
}
