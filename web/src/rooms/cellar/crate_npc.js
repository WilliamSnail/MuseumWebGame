// ================================================================
//  地下的號碼機（交代人之壹，翊文 12-22：「號碼機好像在b1有看到，是不是能有些互動」）
//    crateNpc({ img })  → 壹顆蓋在他身上的鈕：名牌、有新話的小紅點，點了開他的卡（聊聊、送佩佩、臨時拜託；ui_giver_note.js）。回傳 { el, put(框) }
//  放的地方：入口剖面圖的 B1（crate_ui.js）；場景裡擺著號碼機的那幾張底圖（board_ui.js）。img：平面版沒有立牌，圖放在鈕裡。
//  不記回合、不影響那壹場：壹起下去的時候也能點，別人照走。
// ================================================================
import { SCENE_ART } from "../../../../shared/cellar/scene.js";
import { giverName } from "../../../../shared/story/core.js";
import { ADDONS } from "../../core/ui_core.js";
import { h, snd } from "../../core/ui_dom.js";

export const CRATE_NPC = { art: "machine", id: "number" }; // 擺設的圖 → 是哪位交代人
export const npcOpen = () => !!document.querySelector(".gv-open"); // 他的卡開著：底下的快捷鍵先不要動
export function crateNpc({ img = false } = {}) {
  const gv = ADDONS.roomGivers ? ADDONS.roomGivers("cellar") : null, dot = h("i", { class: "gv-dot", hidden: true }), name = giverName(CRATE_NPC.id);
  const el = h("button", { type: "button", class: "crate-npc" + (img ? " img" : ""), onClick: e => { e.stopPropagation(); snd("click"); if (gv) gv.seen(); paint(); if (ADDONS.giverOpen) ADDONS.giverOpen(CRATE_NPC.id); } }, img ? h("img", { src: "/" + SCENE_ART[CRATE_NPC.art], alt: "" }) : null, h("b", null, name, dot));
  const paint = () => { const on = !!(gv && gv.fresh()); dot.hidden = !on; el.setAttribute("aria-label", `${name}，點他說說話${on ? "。有新的話" : ""}`); return true; };
  if (gv) { el.paint = paint; gv.watch(el); }
  paint();
  return { el, put(b) { if (b.out && !el.querySelector("img")) el.prepend(h("img", { src: "/" + SCENE_ART[CRATE_NPC.art], alt: "" })); el.classList.toggle("out", !!b.out); Object.assign(el.style, { left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px" }); } };
}
