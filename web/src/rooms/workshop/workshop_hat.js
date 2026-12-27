// ================================================================
//  手作坊的帽子說明（12-24 翊文）：點哪壹頂就寫哪壹頂——樣子、來歷、在地下會什麼、材料剩幾份、用掉以後怎麼再拿到。
//  鎖著的也看得到。電腦在抽屜右邊壹直開著；手機插在點的那壹排下面（css 的 dense 會把後面的往前補滿）。
//  上面的小展示窗只有那頂帽子，不畫佩佩（12-24 翊文）：能用立體的就放 hat_show_3d.js，會動；不能用、關掉動畫的放平面圖。
//    hatStage(卡, 帽子)  卡放進畫面以後叫，把立體的帽子放進窗子；hatStage(null) 收掉
//    hatOnlyPic(帽子)    格子上的平面圖：每頂看起來壹樣大
//  帽子的字在 shared/core/systems_text.js 的 LIMITED_TEXT、NEW_OPTION_TEXT、HAT_LORE；地下的本事讀 shared/cellar/crew.js 的 crewPartFx。
// ================================================================
import { LIMITED_ITEMS, NUM } from "../../../../shared/core/config.js";
import { HAT_LORE, LIMITED_TEXT, NEW_OPTION_TEXT } from "../../../../shared/core/systems_text.js";
import { isCapMat, isFree, unlockState } from "../../../../shared/core/logic.js";
import { cellarPartFx } from "../../../../shared/core/systems.js";
import { crewPartFx } from "../../../../shared/cellar/crew.js";
import { capProgress } from "../../../../shared/social/caps.js";
import { P } from "../../core/ui_core.js";
import { $, btn, h, icon, snd, stillMotion } from "../../core/ui_dom.js";
import { HAT_EVEN, hatSvg } from "../../core/ui_hat.js";
import { gpuOk } from "../../fx/gl_ok.js";
import { capsContext } from "../../panels/ui_caps.js";
import { missOf } from "./workshop_miss.js";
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
const fxRow = (ic, name, say, n, cost, onPlay) => { const row = [h("i", { class: "wb-fxi" }, icon(ic)), h("div", null, h("b", null, name), n ? h("em", null, `壹趟 ${n} 次`) : null, h("span", null, say))]; return h("li", { class: cost ? "cost" : null }, onPlay ? h("button", { type: "button", class: "wb-fxb", title: `看「${name}」的動作`, onClick: onPlay }, row, h("i", { class: "wb-play", "aria-hidden": "true" })) : h("div", { class: "wb-fxb" }, row)); };

// ---------- 小展示窗 ----------
// 本事 → 地下發動時演的那壹段（board_caps.js、board_hats.js）。沒寫到的沒有動作
export const FX_ACT = { 擋壹下: "cap", 全隊鼓勁: "rally", 放燈: "lamp", 再動壹次: "encore", 丟瓜子: "seeds", 大力推: "big", 真的嗎: "ask", 重擲: "reroll", 先開口: "blurt", 會反省: "sorry", 關不掉: "auto", 買越多: "bulk", 護著大家: "peak", 山不能倒: "quake", 肚子大: "heavy", 明年壹定: "ready", 還沒做好: "notyet" };
const can3d = () => gpuOk() && !stillMotion();
let show = null;
export const hatOnlyPic = name => (name === "沒有" ? h("img", { class: "wb-rack", src: "/cellar_board/prop-hat-stand.webp", alt: "", draggable: "false" }) : h("span", { class: "wb-flat", html: hatSvg(name, HAT_EVEN.w, HAT_EVEN.h, HAT_EVEN) }));
export function hatStage(card, name) {
  const box = card && $(".wb-hp", card);
  if (!box || name === "沒有" || !can3d()) { if (show) show.hatShowEnd(); return; }
  import("./hat_show_3d.js").then(m => { show = m; if (box.isConnected) return m.hatShow(box, name, { lock: card.classList.contains("lock") }); }).catch(() => {}); // 載不到：平面圖還在
}
const playHat = key => { if (show) { snd("click"); show.hatShowAct(key); } };
function hatWindow(name, open, key) {
  const bare = name === "沒有", tap = open && !bare && can3d(), inside = [bare ? hatOnlyPic(name) : [h("img", { class: "wb-plinth", src: "/workshop/hat-plinth.webp", alt: "", draggable: "false" }), h("span", { class: "wb-flat", html: hatSvg(name, 80, 70) })]];
  return tap ? h("button", { type: "button", class: "wb-hp", "aria-label": `看「${name}」動壹下`, onClick: () => playHat(key) }, inside) : h("div", { class: "wb-hp" + (bare ? " bare" : ""), "aria-hidden": "true" }, inside);
}

const pipRow = (n, need) => h("span", { class: "wb-pips", role: "img", "aria-label": `現在 ${n}／${need}` }, need <= 10 ? Array.from({ length: need }, (_, i) => h("i", { class: i < n ? "on" : null })) : null, `${n}／${need}`);
// 還沒拿到的：怎麼拿、做到哪、這週有沒有（workshop_miss.js）
const missRow = x => h("div", { class: "wb-hm" }, icon("lock"), h("div", null, h("b", null, x.how ? "怎麼拿" : x.word), x.how ? h("small", null, x.how) : null, x.note ? h("small", null, h("em", null, x.note)) : null, x.n !== null && x.need > 1 ? pipRow(x.n, x.need) : null));
// 鴨舌帽：做壹隻就磨壹半，想衝稀有度的先做好再換（決定 0284）
const swapTip = () => h("p", { class: "hatnote wb-swaptip" }, "想要稀有的？先戴棒球帽做，做到了再按「換帽子」換上這頂，帽子不會磨。圖鑑室也能換。");

function matRow(m) {
  const pips = !m.note && m.n !== null && m.need > 1, more = m.note || "";
  return h("div", { class: "wb-hm" + (m.left ? "" : " out") }, icon("hat"), h("div", null,
    h("b", null, m.left ? `材料剩 ${m.left} 份，只夠做壹隻` : "材料用完了，現在不能做"),
    h("small", null, m.left ? "做成就用掉，做壞會拿回來。" : null, m.ready ? "下壹份也備好了，用掉就補上。" : ["再拿到：", h("em", null, m.how + "。"), more]),
    pips ? pipRow(m.n, m.need) : null));
}

// 打開以後的九頂：怎麼再拿到（手上和頭上的都壞了才能再拿，規則在 caps.js）
function againRow(name) {
  const m = capProgress(P, itemOf(name).id, capsContext()), pips = m && !m.note && m.n !== null && m.need > 1;
  return !m ? null : h("p", { class: "hatnote wb-again" }, "再拿到：", h("b", null, m.how + "。"), m.note || null, pips ? ` 現在 ${m.n}／${m.need}。` : null);
}

// o.pick：現在展台上那隻；o.onUnlock：按「解鎖」；o.redraw：造了、修了、挑了以後重畫
export function hatCard(name, o) {
  const st = unlockState(P, "帽子", name), open = st.state === "open", bare = name === "沒有", m = hatMat(name), stock = hatStock(name) ? stockBox(name, o) : giftBox(name, o), miss = missOf(name), hush = !!miss && !miss.how, lore = hush ? "" : hatLore(name); // hush：遊戲裡沒寫怎麼拿的，來歷和本事也不寫
  const fx = crewPartFx("帽子", name), home = cellarPartFx("帽子", name).filter(f => f.where === "館內"), keyOf = t => (open && can3d() ? FX_ACT[t.name] : null), first = fx.map(keyOf).find(Boolean), count = stock && $(".wb-sh", stock); // count：「手上幾頂」搬到窗子右邊，整張卡才不會變高
  return h("section", { class: "wb-hat" + (open ? "" : " lock"), "aria-live": "polite", "aria-label": bare ? "不戴帽子" : `${name}的說明` },
    hatWindow(name, open, first),
    h("div", { class: "wb-hh" }, h("b", null, bare ? "不戴帽子" : name),
      h("span", null, icon(open ? "check" : "lock"), !open ? "還沒解鎖" : o.pick.帽子 === name ? "現在戴著" : "可以戴")),
    count, stock, stock && open && isCapMat(name) ? againRow(name) : null,
    miss ? missRow(miss) : null, NUM.hats.open && !isFree(P) && isCapMat(name) ? swapTip() : null,
    lore ? h("p", { class: "wb-hl" }, lore) : bare ? h("p", { class: "wb-hl" }, "點壹頂帽子，看它的來歷和本事。") : null,
    hush ? null : fx.length || home.length ? h("div", { class: "wb-hx" }, h("p", { class: "wb-ht" }, h("span", null, "在地下")),
      h("ul", null, fx.map(t => fxRow(fxIcon(t), t.name, t.say, t.n, t.cost, keyOf(t) ? () => playHat(keyOf(t)) : null)), home.map(f => fxRow("lobby", "館內", f.text)))) : bare ? null : h("p", { class: "wb-hz" }, "只是好看，在地下沒有特別的本事。"),
    m ? matRow(m) : null,
    open || miss ? null : st.state === "buy" ? btn(st.ok ? `花 ${st.cost} 靈感解鎖` : `解鎖要 ${st.cost} 靈感，你有 ${P.insp}`, o.onUnlock, "small primary wb-hu", { disabled: !st.ok }) : h("p", { class: "wb-hk" }, icon("lock"), st.text));
}
