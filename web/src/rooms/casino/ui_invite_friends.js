// ================================================================
//  邀人小視窗的「館友」那一段：誰在線、已經在場的不列、送出了、沒有人在線。新的玩法要邀館友就用這支
//  種類寫在 shared/social/invites.js。回傳要接進小視窗的兩個元素（標題、名單）
// ================================================================
import { inviteFriends } from "../../../../shared/social/invites.js";
import { NET } from "../../core/net_firebase.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { sendInvite } from "../../panels/ui_party.js";
import { faceEl } from "./ui_casino_seats.js";

// kind 邀請的種類、present 已經在場的帳號、sent 這次開窗已經邀過的（Set）、label 鈕上的字、redraw 重畫小視窗、before 送出前要先做的事（21 點要先開桌）
export function friendInvites({ kind, present, sent, label, redraw, before }) {
  const list = inviteFriends(NET.roster, present);
  const ask = async x => { sent.add(x.id); redraw(); if (before) await before(); if (!(await sendInvite(x, kind, true))) { sent.delete(x.id); redraw(); } };
  return [h("h4", { class: "cas-ni cas-ni-h" }, icon("users"), " 館友"),
    list.length ? h("ul", { class: "cas-ni cas-ni-list" }, list.map(x => h("li", null, faceEl(x.id), h("span", { class: "cas-ni-nick" }, x.nick), btn(sent.has(x.id) ? "邀請送出了" : label, () => ask(x), "small primary", { disabled: sent.has(x.id) ? true : null }))))
      : h("p", { class: "cas-ni cas-ni-empty" }, "現在沒有別的館友在線。")];
}
