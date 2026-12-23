// ================================================================
//  手作坊的帽子說明（12-24 翊文）：點哪壹頂就寫哪壹頂——樣子、來歷、在地下會什麼、材料剩幾份、用掉以後怎麼再拿到。
//  鎖著的也看得到。電腦在抽屜右邊壹直開著；手機插在點的那壹排下面（css 的 dense 會把後面的往前補滿）。
//  帽子的字在 shared/core/systems_text.js 的 LIMITED_TEXT、NEW_OPTION_TEXT、HAT_LORE；地下的本事讀 shared/cellar/crew.js 的 crewPartFx。
// ================================================================
import { LIMITED_ITEMS } from "../../../../shared/core/config.js";
import { HAT_LORE, LIMITED_TEXT, NEW_OPTION_TEXT } from "../../../../shared/core/systems_text.js";
import { isCapMat, isFree, unlockState } from "../../../../shared/core/logic.js";
import { cellarPartFx } from "../../../../shared/core/systems.js";
import { crewPartFx } from "../../../../shared/cellar/crew.js";
import { capHow } from "../../../../shared/social/caps.js";
import { stockOf } from "../../../../shared/social/signin.js";
import { ART } from "../../core/art.js";
import { P, frogHTML } from "../../core/ui_core.js";
import { btn, h, icon } from "../../core/ui_dom.js";

const itemOf = name => LIMITED_ITEMS.find(x => x.cat === "帽子" && x.opt === name);
export const hatLore = name => { const it = itemOf(name); return (it && (LIMITED_TEXT[it.id] || {}).desc) || NEW_OPTION_TEXT[name] || HAT_LORE[name] || ""; };

// 材料：null＝這頂不用材料。only＝只有壹頂，用掉就沒有了
export function hatMat(name) {
  if (isFree(P) || !isCapMat(name) || unlockState(P, "帽子", name).state !== "open") return null;
  const it = itemOf(name), how = capHow(it.id, true);
  return { left: stockOf(P, name), how, only: it.deed === "date" };
}
export const hatMatShort = m => (!m.left ? "用完了" : m.only ? "只有壹頂" : `剩 ${m.left} 份`);

function matRow(m) {
  const head = !m.left ? (m.only ? "已經戴走了" : "材料用完了") : m.only ? "只有這壹頂" : `材料剩 ${m.left} 份，只夠做${m.left === 1 ? "壹" : " " + m.left + " "}隻`;
  const sub = m.only ? (m.left ? "做成佩佩就用掉，不會再有。做壞了會拿回來。" : "") : m.left ? `做成佩佩就用掉，做壞了會拿回來。用掉以後，${m.how}，就有下壹份。` : `${m.how}，就有下壹份。`;
  return h("div", { class: "wb-hm" + (m.left ? "" : " out") }, icon("hat"), h("div", null, h("b", null, head), sub ? h("small", null, sub) : null));
}

// o.pick：現在展台上那隻；o.onUnlock：按「解鎖」
export function hatCard(name, o) {
  const st = unlockState(P, "帽子", name), open = st.state === "open", bare = name === "沒有", m = hatMat(name), lore = hatLore(name);
  const look = Object.assign({}, o.pick, { 帽子: name });
  const fx = crewPartFx("帽子", name), home = cellarPartFx("帽子", name).filter(f => f.where === "館內");
  return h("section", { class: "wb-hat" + (open ? "" : " lock"), "aria-live": "polite", "aria-label": bare ? "不戴帽子" : `${name}的說明` },
    h("div", { class: "wb-hp", "aria-hidden": "true", html: open ? frogHTML(look) : ART.frog(look, { silhouette: true }) }),
    h("div", { class: "wb-hh" }, h("b", null, bare ? "不戴帽子" : name),
      h("span", null, !open ? [icon("lock"), "還沒解鎖"] : o.pick.帽子 === name ? "現在戴著" : "可以戴")),
    lore ? h("p", { class: "wb-hl" }, lore) : bare ? h("p", { class: "wb-hl" }, "點壹頂帽子，看它的來歷和本事。") : null,
    fx.length || home.length ? h("div", { class: "wb-hx" }, h("i", null, "在地下"),
      h("ul", null, fx.map(t => h("li", { class: t.cost ? "cost" : null }, h("b", null, t.name), h("span", null, t.say + (t.n ? `（壹趟 ${t.n} 次）` : "")))), home.map(f => h("li", null, h("b", null, "館內"), h("span", null, f.text))))) : bare ? null : h("p", { class: "wb-hz" }, "只是好看，在地下沒有特別的本事。"),
    m ? matRow(m) : null,
    open ? null : st.state === "buy" ? btn(st.ok ? `花 ${st.cost} 靈感解鎖` : `解鎖要 ${st.cost} 靈感，你有 ${P.insp}`, o.onUnlock, "small primary wb-hu", { disabled: !st.ok }) : h("p", { class: "wb-hk" }, icon("lock"), st.text));
}
