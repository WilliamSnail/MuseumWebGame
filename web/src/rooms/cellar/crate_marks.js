// ================================================================
//  新的地下：別人留下來的（翊文 12-22「看有什麼遺漏的」：這四樣原本在舊的房間裡，換成新的以後不見了）
//    marksIn(stage, sc)       走進去的時候：偶爾有館友的佩佩半透明走過去；讚最多的那塊牌子回傳給名牌那層畫（Promise → { text, nick } 或 null）
//    marksAfter(sc, o)        結果卡最下面：遇到在地下打工的參觀者、撿到招領單（壹層每次開館最多各遇到壹次）、館友的牌子和影子；過了才能自己留壹塊。o ＝ { win, keys, lent 借了誰的哪隻 { id, key } }
//    marksZero(sc)            理智在這裡用完了：留壹個影子
//    marksLent()              走到木箱的時候：上次來以後，有誰借過我的佩佩（決定 0224）
//  規則和伺服器都是原本的：ui_trace.js（牌子、影子、幽影）、ui_work.js（打工的參觀者）、ui_lost.js（招領單）。沒登入、自由模式：什麼都沒有，照玩。
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { lentNews, signText, traceRoomKey } from "../../../../shared/coop/trace.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, P } from "../../core/ui_core.js";
import { UI, h, note } from "../../core/ui_dom.js";
import { describePepe, fromKey, isFree, nowMs } from "../../../../shared/core/logic.js";
import { traceBox, traceWisp } from "../ui_trace.js";

const on = () => !!(UI.net && NET.loggedIn && NET.me && P && !isFree(P));
export async function marksIn(stage, sc) {
  if (!on()) return null; traceWisp(stage, sc.floor || 1).catch(() => {});
  try { const v = await NET.read(`traces/rooms/${traceRoomKey(sc.id)}/signs`), l = Object.values(v || {}).sort((a, b) => (b.likes || 0) - (a.likes || 0) || (b.at || 0) - (a.at || 0)), s = l.find(x => signText(x.tpl, x.word)); return s ? { text: signText(s.tpl, s.word), nick: s.nick } : null; } catch (e) { return null; }
}
export function marksAfter(sc, o = {}) {
  if (!on()) return null; const room = { id: sc.id }, floor = sc.floor || 1;
  if (o.win && ADDONS.cellarFloorDone) ADDONS.cellarFloorDone(floor, o.keys || [], o.lent);
  const box = h("div", { class: "crate-marks" }, ADDONS.cellarLost ? ADDONS.cellarLost(room, floor) : null, ADDONS.cellarMeet ? ADDONS.cellarMeet(room, floor) : null, sc.room ? null : traceBox(sc.id, { canSign: !!o.win }));
  return box;
}
// 主人這邊叫得出是哪壹隻：取過名字的用名字，沒有就寫全名
export const lentName = key => ((P.pepes || {})[key] || {}).nm || describePepe(fromKey(key)).title;
export const lentHow = x => BD_TEXT.lend.how[x.how] || "";
const LENT_KEY = "pm4_lent_seen", fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t);
export async function marksLent() {
  if (!on()) return;
  try {
    const l = lentNews(await NET.read(`traces/lent/${NET.me.id}`), nowMs()).filter(x => x.at > (+localStorage.getItem(LENT_KEY) || 0)); if (!l.length) return;
    localStorage.setItem(LENT_KEY, String(l[0].at)); const T = BD_TEXT.lend; note(fill(T.news, { nick: l[0].nick, t: lentName(l[0].key), floor: l[0].floor, how: lentHow(l[0]) }) + (l.length > 1 ? fill(T.more, { n: l.length - 1 }) : ""), "good");
  } catch (e) { /* 下次再說 */ }
}
export function marksZero(sc) { if (on() && !sc.room && ADDONS.cellarZero) ADDONS.cellarZero({ id: sc.id }, null); }
