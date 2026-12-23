// ================================================================
//  手作坊的零件（12-23 整間重排）：左邊的展台、稀有度的範圍、不敢碰的說明、在地下的效果
//  workshop_ui.js（選零件）和 workshop_reveal.js（擲骰、揭曉）用同壹個展台，按「做」看起來就像沒有換畫面。
// ================================================================
import { NUM, RARITY_TABLE } from "../../../../shared/core/config.js";
import { FAILED, allOpts, baseOpts, blockedWhy, isBlocked, isUnlocked, quirkName } from "../../../../shared/core/logic.js";
import { CREW_POWER } from "../../../../shared/cellar/crew.js";
import { cellarOpen } from "../../../../shared/cellar/items.js";
import { cellarPickFx } from "../../../../shared/core/systems.js";
import { ADDONS, P, go, quirkCureText, quirkLeftNode, quirkLeftText, quirkProgText } from "../../core/ui_core.js";
import { UI, h, icon } from "../../core/ui_dom.js";

export const CAT_ICON = { 稀有度: "star", 心情: "heart", 顏色: "palette", 帽子: "hat", 姿勢: "frog", 背景: "gallery", 手上拿的東西: "hand" };

// 選零件和擲骰是同壹個版面：換過去不放進場動畫，看起來只有燈暗下來
export function quietGo(name, params) { UI.quietDraw = true; try { go(name, params); } finally { UI.quietDraw = false; } }

export function benchStage(label) {
  const flag = h("div", { class: "wb-flag" }), frog = h("div", { class: "wb-frog live" }), tools = h("div", { class: "wb-tool" }), plate = h("div", { class: "wb-name" });
  const el = h("section", { class: "wb-st", "aria-label": label }, h("div", { class: "wb-ped", "aria-hidden": "true" }), frog, flag, tools, plate);
  return { el, flag, frog, tools, plate };
}

export function rarityRanges() { // 最後壹列是失敗作（NUM.fumbleFrom–100）
  let lo = 1;
  const rs = RARITY_TABLE.map(t => { const to = Math.min(t.max, NUM.fumbleFrom - 1), r = { name: t.name, from: lo, to, pct: to - lo + 1 }; lo = t.max + 1; return r; });
  return rs.concat([{ name: FAILED, from: NUM.fumbleFrom, to: 100, pct: 101 - NUM.fumbleFrom, failed: true }]);
}

// 不敢碰的選項：說清楚為什麼、怎麼好（翊文 11-08：「看了一幅畫之後其他本來解開的就還不能點，看看是不是有問題」——
// 是看畫的理智檢定失敗得到的恐懼症，照規則擋住的，但原本只寫「不敢碰」，看起來像壞掉）
export function afraidText(cat, name, why) {
  if (why && why.kind === "bout") return `恐懼症發作：暫時不敢碰「${name}」，再 ${why.left} 個動作就好。`;
  if (why && why.kind === "quirk") { // 決定 0046：治法是得到時抽的那壹件，要做 2 個不同的日子，不然壹週後自己好
    const cure = quirkCureText(why.quirk), prog = quirkProgText(why.quirk);
    return `你有「${quirkName(why.quirk)}」，不敢碰「${name}」。${cure ? `治法：${cure}${prog}不然 ` : ""}${quirkLeftText(why.quirk, "n")}後自己好。`;
  }
  return `你不敢碰「${name}」。`;
}
// 這壹類有不敢碰的：選項上面壹行說明（不用點也看得到）
export function afraidBar(cat) {
  const blocked = allOpts(cat).filter(n => isUnlocked(P, cat, n) && isBlocked(P, cat, n));
  if (!blocked.length) return null;
  // 怪癖和發作分開說（同壹類兩種都有的時候，不要把暫時的發作說成怪癖）
  const byQuirk = blocked.filter(n => { const w = blockedWhy(P, cat, n); return w && w.kind === "quirk"; });
  const byBout = blocked.filter(n => !byQuirk.includes(n));
  const lines = [];
  // 同壹類可能有兩個恐懼症（整類的、單壹選項的），治法各自不同：壹個怪癖壹行（11-09，決定 0027）
  [...new Set(byQuirk.map(n => blockedWhy(P, cat, n).quirk))].forEach(q => {
    const mine = byQuirk.filter(n => blockedWhy(P, cat, n).quirk === q);
    const what = !q.opt ? `「${cat}」除了「${baseOpts(cat)[0]}」都不敢碰` : mine.map(n => `「${n}」`).join("、") + "不敢碰";
    const cure = quirkCureText(q);
    lines.push(h("span", null, h("b", null, what), `：這是看可怕的東西時理智檢定失敗留下的「${quirkName(q)}」。`, cure ? `治法：${cure}不然 ` : "", quirkLeftNode(q, "n"), "後自己消失。"));
  });
  if (byBout.length) lines.push(h("span", null, h("b", null, byBout.map(n => `「${n}」`).join("、") + "不敢碰"), `：恐懼症發作中，再 ${P.bout ? P.bout.left : 1} 個動作就好。`));
  return h("div", { class: "wb-afraid", role: "note" }, icon("eye"), h("div", null, lines));
}

// 「在地下的效果」（翊文 11-14：「地下的帽子、姿勢等效果，在手作坊就可以顯示相對應數值，讓大家參考來製作」）
// 數字全部來自 shared/core/systems.js 的 cellarPickFx（跟地下實際算的同壹份）。opts.rarityKnown：做好的成品才有稀有度和完美，沒做之前不把稀有度算進去
// 新的地下打開以後（或這台裝置開了試玩）自己換成新的說明
export const nextCellar = () => cellarOpen() || !!(ADDONS.crateOpen && ADDONS.crateOpen());
export function cellarFxBox(pick, opts = {}) {
  const fx = cellarPickFx(pick, { ...opts, next: nextCellar() }), known = !!opts.rarityKnown;
  if (fx.next) return h("details", { class: "onescreen-card ws-fx next", open: known ? "" : null },
    h("summary", null, h("b", null, cellarOpen() ? "在地下會什麼" : "在新的地下會什麼（試玩）"), h("span", { class: "ws-fx-n" }, known ? `${fx.role}・力氣 ${fx.power}` : fx.role)),
    known ? null : h("p", { class: "ws-fx-pow" }, "力氣看稀有度，做出來才知道：" + ["普通", "稀有", "超稀有", "傳說級稀有"].map(k => `${k} ${CREW_POWER[k]}`).join("、") + "。"),
    h("ul", { class: "ws-fx-list" }, fx.lines.filter(f => f.where !== "力氣" || /失敗作/.test(f.name)).map(f => h("li", null, h("i", { class: "ws-fx-w" }, f.where), h("b", null, f.name), h("span", null, f.text)))));
  return h("details", { class: "onescreen-card ws-fx", open: known ? "" : null },
    h("summary", null, h("b", null, "在地下的效果"), h("span", { class: "ws-fx-n" }, known ? `強度 ${fx.power}` : `強度加成 +${fx.power}`)),
    h("p", { class: "ws-fx-pow" }, known ? `這壹隻自己的強度：${fx.power}（含稀有度）。房間或怪物的心情、顏色對上了還會再變。` : `顏色、姿勢帶來的強度加成：+${fx.power}。稀有度做出來才知道：普通 1、稀有 2、超稀有 3、傳說 5，完美作品再 +1。`),
    fx.lines.length ? h("ul", { class: "ws-fx-list" }, fx.lines.map(f => h("li", null, h("i", { class: "ws-fx-w" }, f.where), h("b", null, f.name), " ", f.text)))
      : h("p", { class: "ws-fx-none" }, "這壹隻的帽子和姿勢沒有地下的效果，只是好看。"));
}
