// 開發用：#hats 把帽子的共用零件（ui_hat.js）排成壹頁看，字和數字都是假的。#hats:swap 直接開換帽子的視窗，#hats:names 是要挑留哪個名字
import { NUM } from "../../../../shared/core/config.js";
import { pepeKey } from "../../../../shared/core/logic.js";
import { HAT_MATS, hatAdd, hatOfKey, isUsedHat, newHats } from "../../../../shared/social/hatcraft.js";
import { storyState } from "../../../../shared/story/state.js";
import { frogHTML } from "../ui_core.js";
import { h } from "../ui_dom.js";
import { hatCost, hatFix, hatFromTo, hatMats, hatOnce, hatPic, hatRows, hatTag, hatWorn, openHatSwap } from "../ui_hat.js";

const pick = 帽子 => ({ 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子, 姿勢: "站著" });
const swap = clash => openHatSwap({ who: "開心的紅佩佩", now: "皇冠", draw: n => frogHTML(pick(n)), onSwap: () => {}, hats: [["沒有"], ["棒球帽"], ["巫師帽", 100], ["巫師帽", 60], ["毛帽", 30], ["紳士帽", 100], ["神山帽", 0, true], ["皇冠", 0]].map(([name, pct, last], id) => ({ id, name, pct, last, free: pct == null, names: clash && name === "紳士帽" ? ["躺平代表", "很長很長的十二個字的名字"] : null })) });

// #pass:hats（三頂，壹頂壞了）、:hats0 沒有帽子、:hatsmany 很多頂、:hatsclasp 沒有帽布只剩帽扣：把帽子和素材真的放進存檔，背包讀的是真的 passView，修好會真的變
export function hatsFake(P, kind) {
  const R = { hats: [["皇冠", 100], ["巫師帽", 45], ["毛帽", 0]], hats0: [], hatsclasp: [["皇冠", 85], ["毛帽", 20], ["紳士帽", 0]], hatsmany: [["皇冠", 100], ["皇冠", 85], ["皇冠", 0], ["巫師帽", 60], ["毛帽", 30], ["毛帽", 100], ["紳士帽", 45], ["黃雨帽", 20], ["廚師帽", 100], ["神山帽", 0], ["買越多省越多帽", 1, "last"], ["神山帽", 45]] }[kind];
  NUM.hats.open = true; P.hats = newHats(); P.limited.stock = {}; Object.keys(P.pepes).filter(k => isUsedHat(hatOfKey(k))).forEach(k => { delete P.pepes[k]; }); // 只有這個測試頁打開
  if (!P.unlocked.帽子.includes("買越多省越多帽")) P.unlocked.帽子.push("買越多省越多帽"); P.caps = Object.assign(P.caps || {}, { base: { "cap-deal": 1e9 } }); // 測試大廳有假的持股，打開館友證會照規則送壹頂鴨舌帽：當作已經拿過
  const bag = storyState(P).bag, have = { hats: [5, 1], hats0: [0, 0], hatsmany: [12, 3], hatsclasp: [0, 2] }[kind];
  bag[HAT_MATS.cloth] = have[0]; bag[HAT_MATS.clasp] = have[1];
  R.forEach(([hat, d, last]) => { const id = hatAdd(P, hat, d).id; if (last) P.hats.list.find(x => x.id === id).last = 1; });
  if (kind !== "hats0") ["綠", "紅", "黃", "黑"].forEach((顏色, i) => { const on = pepeKey({ 稀有度: "普通", 心情: "開心", 顏色, 帽子: "皇冠", 姿勢: "站著" }); P.pepes[on] = { n: 1 }; P.hats.list.push({ id: ++P.hats.seq, hat: "皇冠", d: i || kind !== "hatsmany" ? 60 : 0, on }); }); // 四隻戴著，很多頂的那個有壹頂壞了
}
export const WORN_FAKE = { worn: [["皇冠", 95, 85], ["巫師帽", 40, 30], ["毛帽", 60, 50]], wornout: [["皇冠", 95, 85], ["巫師帽", 20, 0]], worn0: [], wornlast: [["皇冠", 95, 85], ["買越多省越多帽", null, 0, true, true], ["神山帽", 10, 0, false, true]] };

export function showHatDemo(arg, names) {
  const cloth = 5, button = 12, make = 50, box = (t, ...kids) => h("section", null, h("h3", null, t), ...kids), row = (...kids) => h("p", null, ...kids);
  const page = h("div", { class: "hatdemo", role: "dialog", "aria-modal": "true", "aria-label": "帽子的共用零件" },
    box("吊牌", row([100, 85, 45, 30, 0].map(p => hatTag(p))), row([85, 20, 0].map(p => hatTag(p, { right: true, short: true }))), row([30, 0].map(p => hatTag(p, { stack: true }))), row(hatTag(0, { last: true }), hatTag(0, { last: true, right: true }), hatTag(0, { last: true, stack: true }))),
    box("做新的、造壹頂", row(hatFromTo(85, 35)), row(hatFromTo(50, 0)), row(hatCost(2, 1)), row(hatMats({ cloth, button }))),
    box("同壹種有三頂", hatRows([{ name: "皇冠", pct: 100 }, { name: "皇冠", pct: 45, who: "開心的綠佩佩", onOff: () => {} }, { name: "皇冠", pct: 0 }], { cloth, button, make })),
    box("鴨舌帽不能修", hatRows([{ name: "神山帽", pct: 20, again: 1, noFix: "手上和頭上的都壞了，再做到那件事就能再拿壹頂" }], { cloth, button, make })),
    box("鴨舌帽的最後壹次", hatOnce({ pct: 45, cost: 1, cloth }), hatOnce({ pct: 20, cost: 1, cloth: 0 }), hatRows([{ name: "神山帽", pct: 45, again: 1, noFix: "手上和頭上的都壞了，再做到那件事就能再拿壹頂" }, { name: "神山帽", pct: 0, last: true, who: "開心的綠佩佩", onOff: () => {}, noFix: "手上和頭上的都壞了，再做到那件事就能再拿壹頂" }], { cloth, button, make })),
    box("送禮、收藏那壹行", hatRows([{ name: "毛帽", pct: 60, who: "傷心的黑佩佩", onOff: () => {} }], { cloth, button, make, named: true })),
    box("修好", row(hatFix({ cloth, button }), hatFix({ n: 2, cloth, button }), hatFix({ cloth: 0, button: 2 }), hatFix({ n: 2, cloth: 1, button: 0 }))),
    box("只剩帽扣", hatRows([{ name: "皇冠", pct: 0 }], { cloth: 0, button: 2, make })),
    box("都沒有了", hatRows([{ name: "皇冠", pct: 0 }], { cloth: 0, button: 0, make })),
    box("走完壹場", hatWorn([{ name: "皇冠", from: 95, to: 85 }, { name: "巫師帽", from: 20, to: 0 }, { name: "神山帽", to: 0, last: true }])),
    box("每壹頂單獨畫", h("div", { class: "hatdemo-all" }, names.map(n => h("span", null, hatPic(n), n)))));
  const st = h("style", null, `.hatdemo { position: fixed; inset: 0; z-index: 79; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(330px, 100%), 1fr)); align-content: start; gap: 12px; padding: 12px; box-sizing: border-box; background: #3a2a1c; color: #3a2510; } .hatdemo section { padding: 10px 12px; border-radius: 6px; background: #f5e9cd; } .hatdemo section:last-of-type { grid-column: 1 / -1; } .hatdemo h3 { margin: 0 0 6px; font-size: 1rem; } .hatdemo section > p { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 8px; } .hatdemo .hatonce { margin-bottom: 8px; } .hatdemo-all { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; } .hatdemo-all > span { display: grid; justify-items: center; font-size: .75rem; text-align: center; } .hatdemo-all .hatpic { width: 60px; height: 60px; outline: 1px dotted #0003; }`);
  document.body.append(st, page); if (arg === "swap" || arg === "names") swap(arg === "names");
  if (arg === "names") document.querySelectorAll(".hatswap-t")[5].click();
}
