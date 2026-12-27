// ================================================================
//  地下收藏庫：牆上的卷軸「地下的規矩」（翊文 12-22：「頁面舊的不是有個遊戲規矩嗎還有卷軸，新的怎麼不見了」）
//    rulesHang(onOpen)   牆上掛著的那捲：電腦看得到三種過法，手機是標題旁的小卷軸。整捲都能按
//    openRules(host, { team })  打開的那壹張；team 是這次帶的（收藏的那幾筆），有帶到的長相打勾
//  說明都讀規則那邊的字，不另外寫壹份：三種過法、長相的小標讀 CELLAR_HOW（設定頁的「怎麼玩」同壹份），長相讀 crew.js 的 crewPartFx，地上的記號讀 bdTip，獎勵讀 NUM.cellarPay，名字跟結果卡同壹份（BD_TEXT.got.why）。
// ================================================================
import { BD_TEXT, CELLAR_HOW, bdTip } from "../../../../shared/cellar/board_text.js";
import { CREW_MOOD, HAT_ACTS, HAT_WEAR, crewPartFx, crewRole } from "../../../../shared/cellar/crew.js";
import { NUM, PEPE_PARTS } from "../../../../shared/core/config.js";
import { DEFAULT_PICK, isUnlocked } from "../../../../shared/core/logic_base.js";
import { P, itemHTML } from "../../core/ui_core.js";
import { h, snd } from "../../core/ui_dom.js";
import { canSpin } from "./board_spin.js";
import { gotMedal } from "./crate_got.js";
import { itemPic } from "../casino/holdem_item_fx.js";
import { hatMatIcon } from "../../core/ui_hat.js";
import { HAT_MATS, hatMendText } from "../../../../shared/social/hatcraft.js";
import { crateIcon, hatMark } from "./board_icons.js";

const ACTS = [["push", "站到牠旁邊推，力氣大推得多"], ["shove", "把牠推退壹格，撞到東西會痛"], ["look", "看牠怕什麼、缺什麼"], ["talk", "看懂了，才問得出口"], ["see", "翻翻旁邊的東西"], ["use", "把牠缺的拿給牠"], ["help", "蹲著不動的隊友站起來"]];
const MARKS = ["touch", "hit", "stare", "high", "water", "wax", "cloth", "frame", "shelf", "fall", "dark", "lamp"];

export const rulesHang = onOpen => h("button", { type: "button", class: "crate-rules", "aria-label": "地下的規矩：打開來看", onClick: () => { snd("flip"); onOpen(); } },
  h("b", null, h("span", null, "地下的"), "規矩"), h("span", { class: "crate-rules-in" }, h("small", null, "三種過法，選壹種就好"), CELLAR_HOW.ways.map(([k, t]) => h("span", null, crateIcon(k), t)), h("em", null, "打開來看")));

const head = (t, s) => h("h3", null, t, s ? h("small", null, s) : null);
// 每個選項壹張小佩佩：只換那壹樣，其他都是最普通的。底用白佩佩，才不會跟「顏色」那區搞混（翊文 12-22）
const face = (cat, name) => h("i", { class: "pic", "aria-hidden": "true", html: itemHTML({ kind: "pepe", key: "", pick: Object.assign({}, DEFAULT_PICK, { 顏色: "白" }, { [cat]: name }) }, { noBg: true }) });
// 帽子會磨多少（好不好玩審查 12-24：不知道代價，會不敢按）。哪幾招最重讀 HAT_WEAR，數字讀 NUM.hats
function hatWear() {
  const N = NUM.hats; if (!N.open) return null;
  const big = Object.values(HAT_ACTS).filter(([k]) => HAT_WEAR[k] === "big").map(x => x[1]).join("、");
  return h("div", { class: "crate-rl-wear" }, h("p", null, h("b", null, "帽子會磨"), `走完壹場，${N.wearOdds}% 的機會磨到，只磨最重的那壹樣。中途上去，開打過或按過招，也可能磨到。`),
    h("ul", null, [["用了" + big, N.wear.big], ["用了別的招", N.wear.small], ["沒用招，本事壹直有", N.wear.always]].map(([t, n]) => h("li", null, h("b", null, "−" + n + "%"), h("span", null, t)))),
    h("p", null, `到 0% 就沒有本事。${hatMendText()}。${N.free.filter(x => x !== "沒有").join("、")}不會磨，九頂鴨舌帽不能修。`));
}
function parts(team) {
  return h("div", { class: "crate-rl-parts" }, CELLAR_HOW.parts.map(([cat, what], i) => {
    const mine = n => team.some(it => it.pick && it.pick[cat] === n), seen = new Set();
    // 特別的款（限定、禁忌、要送才有的、融合出來的）：解開了或這次有帶才列，不然會破梗
    const l = PEPE_PARTS.find(p => p.name === cat).options.filter(o => mine(o.name) || (cat !== "顏色" && isUnlocked(P, cat, o.name)) || !(o.limited || o.gift || o.mutant || o.forbidden)).map(o => { const fx = crewPartFx(cat, o.name); return { n: o.name, fx: fx[0], say: fx.flatMap((x, i) => [i ? "，" : "", x.cost ? h("i", { class: "cost" }, x.say) : x.say]), mine: mine(o.name) }; }).filter(x => x.fx).map(x => Object.assign(x, { t: x.fx.name === "很壯" && !x.mine ? "其他顏色" : x.n })).filter(x => !seen.has(x.t) && seen.add(x.t));
    return h("section", { class: "p" + i }, h("h4", null, h("b", null, cat === "帽子" ? hatMark() : null, cat), what), cat === "帽子" ? hatWear() : null, h("ul", null, l.map(x => h("li", { class: x.mine ? "mine" : "" }, face(cat, x.n), h("b", null, x.t, cat === "心情" ? h("em", null, crateIcon(crewRole({ gift: CREW_MOOD[x.n] }).icon), x.fx.name) : null, x.fx.n ? h("em", null, x.fx.n + " 次") : null),
      cat === "稀有度" ? h("span", { class: "pips", "aria-label": "力氣 " + x.fx.say }, [1, 2, 3, 4].map(k => h("i", { class: k <= +x.fx.say ? "on" : "" }))) : h("span", null, x.say)))));
  }));
}
export function openRules(host, o = {}) {
  const N = NUM.cellarPay, W = BD_TEXT.got.why, team = o.team || [], close = () => { veil.remove(); snd("flip"); };
  const veil = h("div", { class: "crate-veil crate-rl", onClick: e => { if (e.target === veil) close(); } }, h("div", { class: "crate-rl-roll", role: "dialog", "aria-modal": "true", "aria-label": "地下的規矩" },
    h("h2", { class: "crate-plate" }, "地下的規矩"), h("div", { class: "crate-rl-in", tabindex: "0" },
      h("section", { class: "a" }, head("怎麼算過", "三種都算，選壹種就好"), h("ol", null, CELLAR_HOW.ways.map(([k, t, s]) => h("li", null, crateIcon(k), h("b", null, t), h("p", null, s))))),
      h("div", { class: "l" }, h("section", { class: "b" }, head("動作", "點地上的圓點就走過去"), h("ul", { class: "crate-rl-acts" }, ACTS.map(([k, s]) => h("li", null, crateIcon(k), h("b", null, BD_TEXT.acts[k]), h("span", null, s)))), canSpin() ? h("p", { class: "crate-rl-spin" }, BD_TEXT.ui.spin + "。佩佩和牠永遠面對你；快按兩下右鍵轉回來。") : null),
      h("section", { class: "c" }, head("地上的記號"), h("ul", { class: "crate-rl-marks" }, MARKS.map(k => { const [t, s] = bdTip(k).split("："); return h("li", null, h("i", { class: "m-" + k, "aria-hidden": "true" }), h("span", null, h("b", null, t.replace("▲ ", () => "")), s)); })))),
      h("section", { class: "d" }, head("佩佩的長相有什麼用", team.length ? "打勾的這次有帶" : ""), parts(team)),
      h("section", { class: "e" }, head("拿得到什麼", NUM.hats.open ? "沒寫的都是靈感" : "都是靈感"), h("ul", null, [[W.first, N.first], [W.way, N.way], [W.today, N.today, "壹天壹次"], [W.again, N.again, `壹天 ${N.againDay} 次`], [W.mate, N.mate, "每多壹個"], [W.chest, NUM.cellarMap.chestInsp, "壹天壹次，另外有壹樣道具"]].map(([t, n, s]) => h("li", null, gotMedal("insp"), h("b", null, "+" + n), h("span", null, t, s ? h("small", null, s) : null))).concat(NUM.hats.open ? [["cloth", "帽布", "第壹次走贏、怪的寶箱，各", NUM.hats.give.win], ["clasp", "帽扣", "開到好的寶箱", NUM.hats.give.chest]].map(([k, name, t, n]) => h("li", null, hatMatIcon(HAT_MATS[k]), h("b", null, "+" + n), h("span", null, name, h("small", null, t.endsWith("各") ? t + "壹天壹次" : t + "，壹天壹次")))) : []).concat(h("li", null, h("img", { class: "crate-rl-box", src: "/cellar_board/prop-bundle.webp", alt: "" }), h("b", null, "+1"), h("span", null, BD_TEXT.parcel.head.slice(0, 2), h("small", null, BD_TEXT.parcel.rule)))), h("li", { style: { gridColumn: "1 / -1" } }, Object.assign(itemPic("choco")(), { className: "crate-rl-box" }), h("b", null, "+1"), h("span", null, "牌桌道具", h("small", null, `寶箱、小寶箱有時候有。每個箱子壹天試壹次，壹天最多試 ${NUM.casino.holdem.items.chest.perDay} 個`)))))),
    h("button", { type: "button", class: "crate-rl-x", onClick: close }, "捲起來")));
  host.append(veil); return veil;
}
