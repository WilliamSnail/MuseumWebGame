// ================================================================
//  多人牌桌的座位（12-23，翊文：「跟別人開壹桌也要加進來」「德州也要改成立體的」）：同桌 21 點先用，德州接著用同壹套。
//    六個位子：top 上、lu 左上、ru 右上、ll 左下、rl 右下、me 下（永遠是自己）。21 點的 top 是莊家、ru 是發牌盒。
//  只畫畫面，不算規則、不碰伺服器。樣式在 css/rooms/casino/seats.css（前綴 seats-）。
//  立體的桌子照網頁元件的位置放東西，認這幾個：位子 .cas-seat（自己加 .me、莊家加 .dealer，data-uid 是誰）、牌 .cas-card、下注圈 .blackjack-ring、籌碼 .blackjack-disc、發牌盒 .blackjack-shoe。
//    位子不可以用 transform 擺：立體的照 offsetLeft 量，量不到 transform。
// ================================================================

import { BASE_TOTAL, codexPick, fromKey } from "../../../../shared/core/logic.js";
import { passPhoto } from "../../../../shared/social/pass.js";
import { P, frogHTML } from "../../core/ui_core.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { markEl } from "./casino_mark.js";
import { keep, swapKids } from "./casino_keep.js";

export const hashOf = s => [...String(s)].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);
// 頭像：自己是館友證那隻；別人的頭像伺服器沒有給，照他的 id 挑壹隻，同壹個人每次都壹樣
const faces = new Map();
function frogOf(uid, you) {
  const key = you ? passPhoto(P) : ""; if (key) return frogHTML(fromKey(key));
  if (!faces.has(uid)) faces.set(uid, frogHTML(codexPick(hashOf(uid) % BASE_TOTAL)));
  return faces.get(uid);
}
export const faceEl = (uid, you) => h("span", { class: "seats-face", "aria-hidden": "true", html: frogOf(uid, you) });

// 壹個位子。o：{ spot, uid, you, name, tag, line 名字下面那行（節點）, face, cards 牌（節點，沒有就留空位）, n 幾張, score, state, tone, bet, bub, turn, dim, label }
export function seatEl(o) {
  return h("div", { class: ["seats-seat", "cas-seat", "at-" + o.spot, o.you && "me", o.spot === "top" && o.dealer && "dealer", o.turn && "turn", o.dim && "dim"].filter(Boolean).join(" "), role: "group", "aria-label": o.label || null, dataset: { uid: o.uid || "" } },
    h("div", { class: "seats-cards", style: `--n:${Math.max(2, o.n || 0)}` }, o.cards || h("div", { class: "cas-hand blackjack-slots", "aria-hidden": "true" }, h("span"), h("span"))),
    o.score || null,
    h("div", { class: "seats-plate" }, o.face || faceEl(o.uid, o.you), h("b", { class: "seats-name" + (o.line ? "" : " alone") }, o.name), o.line ? h("small", { class: "seats-line" }, o.line) : null, o.tag ? h("i", { class: "seats-tag" }, o.tag) : null),
    o.state ? h("small", { class: "seats-state" + (o.tone ? " k-" + o.tone : "") }, o.state) : null,
    o.bet || null,
    o.bub ? h("p", { class: "seats-bub", role: "status" }, o.bub) : null);
}
// 空位：按了邀人。why 有字就是現在邀不動，按了說原因
export const emptySeat = (spot, n, why, go) => h("button", { type: "button", class: "seats-seat seats-empty at-" + spot + (why ? " off" : ""), "aria-label": "空位：邀人壹起玩", title: why || "邀在線的館友，或館裡的旅客", onClick: go }, h("i", { "aria-hidden": "true" }, "＋"), h("b", null, "邀人"), h("small", null, n ? `${n} 位可邀` : "空位"));

// 整張桌子。外框做壹次就留著，之後只換有變的位子（casino_keep.js）
export function seatsRoom(onSkip) {
  const area = h("div", { class: "seats-area" }), rail = h("div", { class: "seats-rail" }), side = h("div", { class: "seats-side" });
  const table = h("div", { class: "seats cas-felt" }, h("div", { class: "seats-felt", "aria-hidden": "true" }), markEl("seats-print"), markEl("seats-print tall", true), area, rail);
  table.addEventListener("click", e => { if (!e.target.closest("button, input")) onSkip(); });
  const el = h("div", { class: "seats-room" }, table, side);
  const put = (box, list, data) => { const now = [...box.children]; swapKids(box, list.filter(Boolean).map((n, i) => keep(now[i], n, data))); };
  return { el, table, area, rail, side, put };
}
// 右欄（窄的畫面是從下面拉上來的壹頁）：上面兩個頁籤
export const sideTabs = (list, cur, go, onClose) => h("div", { class: "seats-tabs", role: "tablist" }, list.map(([id, name, ic]) => h("button", { type: "button", role: "tab", class: "nb-tab" + (id === cur ? " on" : ""), "aria-selected": String(id === cur), onClick: () => go(id) }, icon(ic), " ", name)), btn("收起來", onClose, "small seats-fold"));
