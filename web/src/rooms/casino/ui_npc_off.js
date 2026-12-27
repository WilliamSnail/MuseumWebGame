// 邀請名單下面灰色的那幾位：人在但現在邀不到，寫原因（決定 0256）。21 點、德州、地下共用
import { btn, h, icon } from "../../core/ui_dom.js";
import { NPC_MOVE_GAMES } from "../../../../shared/casino/npc_move.js";
import { npcFace } from "./ui_casino_seats.js";
import { npcWhoName } from "../../panels/ui_npc_card.js";

export const casOffList = off => (off && off.length ? h("ul", { class: "cas-ni cas-ni-list cas-ni-off", "aria-label": "現在邀不到的旅客" }, off.map(x => h("li", null, npcWhoName(x), h("small", null, String(x.why).split(/(?<=，)/).map(part => h("span", null, part)))))) : null);

// 在別桌的那一行
export const casWhere = x => h("small", { class: "cas-ni-w" }, `在${NPC_MOVE_GAMES[x.from] || "別"}桌，打完這手就過來`);
// 邀得動的那幾位：臉和名字；在別桌的多寫一行（決定 0278，x.from 是那桌是哪一種）
export function casWho(x) {
  const parts = npcWhoName(x);
  if (x.from !== undefined) parts[1].append(casWhere(x));
  return parts;
}
// 牌桌上：約的人佔壹個空位，直接寫在那個空位（不蓋到牌；坐滿了約定會取消，所以壹定有空位）
export const casWaitSeat = (spot, x, cancel) => h("div", { class: "seats-seat seats-empty seats-wait at-" + spot, title: `${x.name}打完這手就過來` },
  h("i", null, npcFace("npc:" + x.id, x.name)), h("b", null, x.name), h("small", null, "打完就來"), // 跟「邀人」同壹個骨架，排法和高度才會壹樣
  x.mine ? h("button", { type: "button", class: "seats-wait-x", "aria-label": `不等${x.name}了`, onClick: () => cancel(x.id) }, icon("close")) : null);
// 賽馬跑道上固定寫的：誰打完別桌那手就過來（自己約的可以取消）
export const casComing = (list, cancel) => (list && list.length ? h("div", { class: "seats-coming" }, list.map(x => h("p", { class: "seats-tip" }, icon("hourglass"), `${x.name}打完這手就過來`, x.mine ? btn([icon("close"), " 取消"], () => cancel(x.id), "small ghost") : null))) : null);
