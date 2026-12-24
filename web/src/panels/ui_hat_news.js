// ================================================================
//  帽子打開那天的說明卡（決定 0231）：舊玩家第一次進館跳壹次，新玩家不跳。送了幾頂、看過沒有記在存檔（shared/social/hatcraft.js 的 hatGift）
//    PANELS.autoHats()  進館時叫（ui_rooms_main.js 的 afterEnter），在公佈欄前面，關了才往下。跳過這張的那次，公佈欄不自己打開（說的是同壹件事），有數字提醒
//  文字是草稿，Yuga 可以改。看樣子：#hats:news
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { hatGift, hatGiftSeen, isCapMat, isUsedHat } from "../../../shared/social/hatcraft.js";
import { DEFAULT_PICK } from "../../../shared/core/logic_base.js";
import { P, PANELS, go, itemHTML, persist } from "../core/ui_core.js";
import { UI, btn, cicon, covered, h, snd, wait } from "../core/ui_dom.js";
import { hatPic, hatTag } from "../core/ui_hat.js";
import { overlay } from "./ui_board.js";

// 「帽子 → 沒戴帽子的佩佩」：美術統籌 12-24 說交換的圖示是細黑線，跟旁邊有顏色的不像同壹套
const toHead = hat => h("span", { class: "hatnews-to" }, hatPic(hat), h("b", null, "→"), h("i", { html: itemHTML({ kind: "pepe", key: "", pick: Object.assign({}, DEFAULT_PICK, { 帽子: "沒有" }) }, { noBg: true }) }));
const SHOW = 5; // 畫幾頂，其他的寫「還有幾頂」
export function openHatNews(n, onClose) {
  const hats = P.unlocked.帽子.filter(x => isUsedHat(x) && !isCapMat(x)), more = hats.length - SHOW;
  const m = overlay("nb-account hatnews", "帽子的新規則", "帽子的新規則", "hat", onClose), row = (pic, ...t) => h("li", null, h("span", { class: "hatnews-i", "aria-hidden": "true" }, pic), h("p", null, ...t));
  m.surface.replaceChildren(h("article", { class: "nb-sheet na-sheet hatnews-p" }, h("i", { class: "nb-pin l", "aria-hidden": "true" }), h("i", { class: "nb-pin r", "aria-hidden": "true" }),
    h("h3", null, "帽子變成壹頂壹頂的了"),
    h("div", { class: "hatnews-g" }, h("div", { class: "hatnews-h", "aria-hidden": "true" }, hats.slice(0, SHOW).map(x => hatPic(x)), more > 0 ? h("i", null, `還有 ${more} 頂`) : null),
      h("p", null, h("b", null, `送你 ${n} 頂`), h("span", null, `解開過的都在。鴨舌帽以外，每種送 ${NUM.hats.start} 頂`))),
    h("ul", null,
      row(hatTag(45, { short: true }), `做壹隻磨 ${NUM.hats.make}%，下地下也會磨。自己造的壞了`, h("b", null, "不會不見"), "，用帽布修好。"),
      row(toHead(hats[0]), "佩佩頭上的可以拿下來，換給別隻戴。"),
      row(cicon("hatCloth"), "簽到、任務、地下收藏庫拿得到帽布和帽扣。")),
    h("div", { class: "nb-cta mn-cta" }, btn("去手作坊看看", () => { m.close(); go("workshop", { tab: "帽子" }); }, "primary"), btn("知道了", () => m.close(), "small"))));
  snd("bell");
}
PANELS.hatNews = () => openHatNews(hatGift(P), () => hatGiftSeen(P)); // 開發用的 #hats:news
PANELS.autoHats = async function autoHats() {
  const n = P ? hatGift(P) : 0;
  if (!n || window.__PM_NODOOR__) return;
  for (let i = 0; i < 10 && (UI.busy || covered()); i++) await wait(500);
  if (UI.busy || covered() || UI.screen !== "lobby") return; // 下次進大廳再說
  UI.hatNews = true; UI.autoPopups = (UI.autoPopups || 0) + 1;
  await new Promise(done => openHatNews(n, () => { hatGiftSeen(P); persist(); done(); }));
};
