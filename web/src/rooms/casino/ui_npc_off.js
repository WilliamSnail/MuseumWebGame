// 邀請名單下面灰色的那幾位：人在但現在邀不到，寫原因（決定 0256）。21 點、德州、地下共用
import { h } from "../../core/ui_dom.js";
import { npcWhoName } from "../../panels/ui_npc_card.js";

export const casOffList = off => (off && off.length ? h("ul", { class: "cas-ni cas-ni-list cas-ni-off", "aria-label": "現在邀不到的旅客" }, off.map(x => h("li", null, npcWhoName(x), h("small", null, String(x.why).split(/(?<=，)/).map(part => h("span", null, part)))))) : null);
