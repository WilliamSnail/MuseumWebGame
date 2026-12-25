// ================================================================
//  旅客自己的頭像（12-22 地下先用，12-25 牌桌也用）：線條剪影，壹個人認壹樣東西（老鍾的目鏡、阿茶的燈…），照 content/npc 的 story 畫。
//    npcBust(id, name, cls)  回傳壹個圓牌；還沒畫的人放壹個字（npcInitial），不放佩佩。cls 是圓牌的樣式：地下 crate-ring、牌桌 seats-face seats-npc、小卡和留言 npc-face（大小寫 --face）、底色寫在 --bust-bg。
//    圖都在 npc_bust_art.js；加人也在那邊加。
// ================================================================
import { h } from "../core/ui_dom.js";
import { BUST } from "./npc_bust_art.js";

// 旅客的短名：只留最後那段（博物館的警衛 → 警衛），小牌子才放得下。玩家取的名字不要用這個
export const npcShort = n => { const t = String(n || "").split("的").pop(); return t.length > 1 ? t : String(n || ""); };
// 還沒畫的人放哪個字：很多人叫阿○、小○、老○，只放第壹個字會全部壹樣，這三種放第二個字。括號裡的不算
export const npcInitial = n => { const t = npcShort(String(n || "").replace(/[（(].*$/, "").trim()); return (/^[阿小老]./.test(t) ? t.slice(1) : t).slice(0, 1) || "？"; };
export const npcBust = (id, name, cls = "crate-ring") => h("span", { class: cls, "aria-hidden": "true" }, BUST[id] ? h("span", { html: `<svg viewBox="0 0 48 48" aria-hidden="true">${BUST[id]}</svg>` }) : h("b", null, npcInitial(name)));
