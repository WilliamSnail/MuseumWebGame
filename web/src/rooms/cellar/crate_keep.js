// 一個人下地下，走到一半的那場：每走一步存在這台瀏覽器。重新整理、換新版本、手機把分頁收掉，當天回來都能接著走（12-24）。
//   存的是整場的樣子（board.js 的 s，骰子的種子也在裡面）：接回來骰的一樣，重新整理躲不掉受傷，也不能重骰。
//   「先上來」跟中途離開一樣結算。算過一次就刪掉；同一場的編號記在 P.cellar.paid，不會算兩次。
//   幾個人一起下去的不存這裡（伺服器有那一場）；試玩也不存。換一位參觀者、換日，就接不回來。
import { P, SAVE } from "../../core/ui_core.js";
import { NET } from "../../core/net_firebase.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

const KEY = "pm4_crate_run", who = () => `${NET.me ? NET.me.id : "local"}:${SAVE.current}:${P.visitor || 0}`;
export const dropRun = () => { try { localStorage.removeItem(KEY); } catch (e) { /* 存不了就算了 */ } };
// x：{ id 這場的編號, sc 場景, crew 帶的佩佩, s 走到哪, room 劇情的房間或試煉 { keys, trial } }
export const keepRun = x => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({ who: who(), day: todayStr() }, x))); } catch (e) { dropRun(); /* 存不下：不要留著舊的樣子 */ } };
export function readRun() {
  let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch (e) { x = null; }
  if (!x || !P || x.who !== who()) return null; // 別位參觀者的：留著，等他回來
  const ok = x.day === todayStr() && x.id && x.sc && x.s && Array.isArray(x.s.units) && Array.isArray(x.crew) && x.crew.every(it => it && (it.lent || (P.pepes || {})[it.key])) && !((P.cellar || {}).paid || []).includes(x.id);
  if (!ok) { dropRun(); return null; } return x;
}
