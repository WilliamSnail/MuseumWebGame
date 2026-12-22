// ================================================================
//  新的地下：別人留下來的（翊文 12-22「看有什麼遺漏的」：這四樣原本在舊的房間裡，換成新的以後不見了）
//    marksIn(stage, sc)       走進去的時候：偶爾有館友的佩佩半透明走過去；讚最多的那塊牌子回傳給名牌那層畫（Promise → { text, nick } 或 null）
//    marksAfter(sc, o)        結果卡最下面：遇到在地下打工的參觀者、撿到招領單（壹層每次開館最多各遇到壹次）、館友的牌子和影子；過了才能自己留壹塊。o ＝ { win, keys }
//    marksZero(sc)            理智在這裡用完了：留壹個影子
//  規則和伺服器都是原本的：ui_trace.js（牌子、影子、幽影）、ui_work.js（打工的參觀者）、ui_lost.js（招領單）。沒登入、自由模式：什麼都沒有，照玩。
// ================================================================
import { signText } from "../../../../shared/coop/trace.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, P } from "../../core/ui_core.js";
import { UI, h } from "../../core/ui_dom.js";
import { isFree } from "../../../../shared/core/logic.js";
import { traceBox, traceWisp } from "../ui_trace.js";

const on = () => !!(UI.net && NET.loggedIn && NET.me && P && !isFree(P));
export async function marksIn(stage, sc) {
  if (!on()) return null; traceWisp(stage, sc.floor || 1).catch(() => {});
  try { const v = await NET.read(`traces/rooms/${sc.id}/signs`), l = Object.values(v || {}).sort((a, b) => (b.likes || 0) - (a.likes || 0) || (b.at || 0) - (a.at || 0)), s = l.find(x => signText(x.tpl, x.word)); return s ? { text: signText(s.tpl, s.word), nick: s.nick } : null; } catch (e) { return null; }
}
export function marksAfter(sc, o = {}) {
  if (!on()) return null; const room = { id: sc.id }, floor = sc.floor || 1;
  if (o.win && ADDONS.cellarFloorDone) ADDONS.cellarFloorDone(floor, o.keys || []);
  const box = h("div", { class: "crate-marks" }, ADDONS.cellarLost ? ADDONS.cellarLost(room, floor) : null, ADDONS.cellarMeet ? ADDONS.cellarMeet(room, floor) : null, sc.room ? null : traceBox(sc.id, { canSign: !!o.win }));
  return box;
}
export function marksZero(sc) { if (on() && !sc.room && ADDONS.cellarZero) ADDONS.cellarZero({ id: sc.id }, null); }
