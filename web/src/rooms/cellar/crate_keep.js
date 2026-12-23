// 一個人下地下，走到一半的那場：每走一步存在這台瀏覽器。重新整理、換新版本、手機把分頁收掉，當天回來都能接著走（12-24）。
//   存的是整場的樣子（board.js 的 s，骰子的種子也在裡面）：接回來骰的一樣，重新整理躲不掉受傷，也不能重骰。
//   「先上來」跟中途離開一樣結算。算過的不在這裡刪，看 P.cellar.paid 有沒有這場的編號：存檔晚幾秒才送到伺服器，先刪的話，那幾秒重新整理就兩頭都沒了。
//   每位參觀者各存各的（換人、切自由模式都不會蓋掉別人的）。幾個人一起下去的不存這裡（伺服器有那一場）；試玩也不存。過了換日就不算了，說一聲。
import { P, SAVE } from "../../core/ui_core.js";
import { note } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { todayStr } from "../../../../shared/core/logic_base.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";

const key = () => `pm4_crate_run:${NET.me ? NET.me.id : "local"}:${SAVE.current}:${P.visitor || 0}`;
export const dropRun = () => { try { localStorage.removeItem(key()); } catch (e) { /* 存不了就算了 */ } };
// x：{ id 這場的編號, sc 場景, crew 帶的佩佩, s 走到哪, room 劇情的房間或試煉 { keys, trial } }
export const keepRun = x => { try { localStorage.setItem(key(), JSON.stringify(Object.assign({ day: todayStr() }, x))); } catch (e) { dropRun(); /* 存不下：不要留著舊的樣子 */ } };
export function readRun() {
  if (!P) return null; let x = null; try { x = JSON.parse(localStorage.getItem(key())); } catch (e) { x = null; } if (!x) return null;
  if (((P.cellar || {}).paid || []).includes(x.id)) return null; // 算過了
  const ok = x.id && x.sc && x.s && Array.isArray(x.s.units) && Array.isArray(x.crew) && x.crew.every(Boolean); if (ok && x.day === todayStr()) return x; // 帶下去的佩佩後來送人了也照樣接：不然送掉一隻就整場不算
  dropRun(); if (ok) note(BD_TEXT.keep.old); return null;
}
