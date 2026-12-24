// ================================================================
//  手作坊的帽子說明（12-24 翊文）：點哪壹頂就寫哪壹頂——樣子、來歷、在地下會什麼、材料剩幾份、用掉以後怎麼再拿到。
//  鎖著的也看得到。電腦在抽屜右邊壹直開著；手機插在點的那壹排下面（css 的 dense 會把後面的往前補滿）。
//  帽子的字在 shared/core/systems_text.js 的 LIMITED_TEXT、NEW_OPTION_TEXT、HAT_LORE；地下的本事讀 shared/cellar/crew.js 的 crewPartFx。
// ================================================================
import { LIMITED_ITEMS, NUM } from "../../../../shared/core/config.js";
import { HAT_LORE, LIMITED_TEXT, NEW_OPTION_TEXT } from "../../../../shared/core/systems_text.js";
import { isCapMat, isFree, unlockState } from "../../../../shared/core/logic.js";
import { cellarPartFx } from "../../../../shared/core/systems.js";
import { crewPartFx } from "../../../../shared/cellar/crew.js";
import { capProgress } from "../../../../shared/social/caps.js";
import { ART } from "../../core/art.js";
import { P, frogHTML } from "../../core/ui_core.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { capsContext } from "../../panels/ui_caps.js";
import { giftBox, hatStock, stockBox } from "./workshop_stock.js";

const itemOf = name => LIMITED_ITEMS.find(x => x.cat === "帽子" && x.opt === name);
export const hatLore = name => { const it = itemOf(name); return (it && (LIMITED_TEXT[it.id] || {}).desc) || NEW_OPTION_TEXT[name] || HAT_LORE[name] || ""; };

// 帽子的總開關打開以後不看這個，看 workshop_stock.js 的 hatStock。
// 材料：null＝這頂不用材料。手上最多壹份，用掉要再拿到（決定 0226），規則在 shared/social/caps.js
export function hatMat(name) {
  if (NUM.hats.open || isFree(P) || !isCapMat(name) || unlockState(P, "帽子", name).state !== "open") return null;
  return capProgress(P, itemOf(name).id, capsContext());
}
export const hatMatShort = m => (m.left ? `剩 ${m.left} 份` : "用完了");

// 本事的小圖示：照名字配（shared/cellar/crew.js 的名字）；沒寫到的用星星，壞處用減號
const FX_ICON = {
  shield: "擋壹下 護著大家", users: "全隊鼓勁 粉紅隊長", lamp: "放燈 頭燈", refresh: "再動壹次 關不掉 真的關不掉", hand: "丟瓜子 大力推", eye: "真的嗎", dice: "重擲 別太相信", food: "帶點心",
  talk: "會說話 好聲好氣 先開口", magnifier: "看得遠", heart: "沉得住氣 肚子大", mute: "聽不見", moon: "歇口氣 大家歇 催你去睡 再睡壹下", drop: "防水", undo: "會反省", chevUp: "下次改進 有底", bag: "買越多",
  calendar: "明年壹定", hammer: "還沒做好", hourglass: "講太快 懶得動", flag: "撐住", peak: "山不能倒",
};
const fxIcon = t => Object.keys(FX_ICON).find(k => FX_ICON[k].split(" ").includes(t.name)) || (t.cost ? "minus" : "sparkle");
const fxRow = (ic, name, say, n, cost) => h("li", { class: cost ? "cost" : null }, h("i", { class: "wb-fxi" }, icon(ic)),
  h("div", null, h("b", null, name), n ? h("em", null, `壹趟 ${n} 次`) : null, h("span", null, say)));

function matRow(m) {
  const pips = !m.note && m.n !== null && m.need > 1, more = m.note || "";
  return h("div", { class: "wb-hm" + (m.left ? "" : " out") }, icon("hat"), h("div", null,
    h("b", null, m.left ? `材料剩 ${m.left} 份，只夠做壹隻` : "材料用完了，現在不能做"),
    h("small", null, m.left ? "做成就用掉，做壞會拿回來。" : null, m.ready ? "下壹份也備好了，用掉就補上。" : ["再拿到：", h("em", null, m.how + "。"), more]),
    pips ? h("span", { class: "wb-pips", role: "img", "aria-label": `現在 ${m.n}／${m.need}` }, m.need <= 10 ? Array.from({ length: m.need }, (_, i) => h("i", { class: i < m.n ? "on" : null })) : null, `${m.n}／${m.need}`) : null));
}

// 打開以後的九頂：怎麼再拿到（手上和頭上的都壞了才能再拿，規則在 caps.js）
function againRow(name) {
  const m = capProgress(P, itemOf(name).id, capsContext()), pips = m && !m.note && m.n !== null && m.need > 1;
  return !m ? null : h("p", { class: "hatnote wb-again" }, "再拿到：", h("b", null, m.how + "。"), m.note || null, pips ? ` 現在 ${m.n}／${m.need}。` : null);
}

// o.pick：現在展台上那隻；o.onUnlock：按「解鎖」；o.redraw：造了、修了、挑了以後重畫
export function hatCard(name, o) {
  const st = unlockState(P, "帽子", name), open = st.state === "open", bare = name === "沒有", m = hatMat(name), stock = hatStock(name) ? stockBox(name, o) : giftBox(name, o), lore = hatLore(name);
  const look = Object.assign({}, o.pick, { 帽子: name });
  const fx = crewPartFx("帽子", name), home = cellarPartFx("帽子", name).filter(f => f.where === "館內");
  return h("section", { class: "wb-hat" + (open ? "" : " lock"), "aria-live": "polite", "aria-label": bare ? "不戴帽子" : `${name}的說明` },
    h("div", { class: "wb-hp", "aria-hidden": "true", html: open ? frogHTML(look) : ART.frog(look, { silhouette: true }) }),
    h("div", { class: "wb-hh" }, h("b", null, bare ? "不戴帽子" : name),
      h("span", null, icon(open ? "check" : "lock"), !open ? "還沒解鎖" : o.pick.帽子 === name ? "現在戴著" : "可以戴")),
    stock, stock && open && isCapMat(name) ? againRow(name) : null,
    lore ? h("p", { class: "wb-hl" }, lore) : bare ? h("p", { class: "wb-hl" }, "點壹頂帽子，看它的來歷和本事。") : null,
    fx.length || home.length ? h("div", { class: "wb-hx" }, h("p", { class: "wb-ht" }, h("span", null, "在地下")),
      h("ul", null, fx.map(t => fxRow(fxIcon(t), t.name, t.say, t.n, t.cost)), home.map(f => fxRow("lobby", "館內", f.text)))) : bare ? null : h("p", { class: "wb-hz" }, "只是好看，在地下沒有特別的本事。"),
    m ? matRow(m) : null,
    open ? null : st.state === "buy" ? btn(st.ok ? `花 ${st.cost} 靈感解鎖` : `解鎖要 ${st.cost} 靈感，你有 ${P.insp}`, o.onUnlock, "small primary wb-hu", { disabled: !st.ok }) : h("p", { class: "wb-hk" }, icon("lock"), st.text));
}
